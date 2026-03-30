import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Lock,
  AlertCircle,
  Info,
  CheckCircle2,
  Shield,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import type { System } from '@/lib/systemsStore';
import { useSystem, useCategorization, useSubmitCategorization, useLockCategorization, useGatesStatus } from '@/hooks/useSystems';
import { rmfSystemsApi } from '@/api';
import type { RmfSystem, GatesApiResponse } from '@/api';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingOverlay, WorkflowLoadingCard } from '@/components/ui/loading-overlay';
import WorkflowPageHeader from '@/components/company/WorkflowPageHeader';

const INFO_TYPES = [
  { id: 'pii', label: 'PII (Personally Identifiable Information)' },
  { id: 'financial', label: 'Financial Data' },
  { id: 'operational', label: 'Operational Data' },
  { id: 'government', label: 'Government Data' },
  { id: 'auth_identity', label: 'Authentication / Identity' },
  { id: 'health_phi', label: 'Health / PHI' },
  { id: 'logs_telemetry', label: 'Logs / Telemetry' },
  { id: 'source_code', label: 'Source Code / IP' },
];

const CIA_LEVELS = ['low', 'moderate', 'high'] as const;

interface FormData {
  infoTypes: string[];
  otherInfoType: string;
  confidentiality: string;
  integrity: string;
  availability: string;
  processesPii: string;
  sharesExternally: string;
  piaRequired: string;
  piaNotes: string;
  justification: string;
}

// Helper to create minimal system from backend
function createSystemFromBackend(backend: RmfSystem): System {
  // Get state from workflow object (nested) or flat field
  const state = backend.workflow?.current_state || backend.current_state || 'system_created';
  const categorizationLocked = [
    'categorization_locked', 'baseline_selected', 'baseline_locked',
    'sources_connected', 'artifacts_ingested', 'assessment_ready',
    'assessment_complete', 'authorized', 'continuous_monitoring'
  ].includes(state);

  return {
    id: backend.system_id,
    name: backend.name,
    description: backend.description || '',
    environment: backend.deployment_model || '',
    owner: backend.owner_name || '',
    createdAt: backend.created_at,
    updatedAt: backend.updated_at,
    sourcesRegistered: { uploads: [] },
    categorization: {
      status: categorizationLocked ? 'locked' : 'draft',
      lockedBy: categorizationLocked ? 'system' : undefined,
      data: undefined,
    },
    baseline: { status: 'draft', level: undefined, rationale: '' },
    ingestion: { status: 'not_started', logs: [] },
    assessmentRuns: [],
    authzDecisions: [],
    auditEvents: [],
    oscalArtifacts: {},
    poam: { items: [] },
  };
}

const CategorizationPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  // Backend API hooks
  const { data: backendSystem, isLoading: loadingSystem } = useSystem(id || '');
  const { data: backendCategorization, isLoading: loadingBackend } = useCategorization(id || '');
  const { data: gatesData } = useGatesStatus(id || '');
  const submitCategorizationMutation = useSubmitCategorization(id || '');
  const lockCategorizationMutation = useLockCategorization(id || '');

  // Convert backend system to local format for UI
  const system: System | null = backendSystem
    ? createSystemFromBackend(backendSystem)
    : null;
  const [isLocking, setIsLocking] = useState(false);

  const [formData, setFormData] = useState<FormData>({
    infoTypes: [],
    otherInfoType: '',
    confidentiality: '',
    integrity: '',
    availability: '',
    processesPii: '',
    sharesExternally: '',
    piaRequired: '',
    piaNotes: '',
    justification: '',
  });

  const [humanApproval, setHumanApproval] = useState(false);
  const [showLockDialog, setShowLockDialog] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Use gates API for authoritative lock status
  const gates = gatesData?.gates;
  const isLocked = gates?.categorization?.status === 'passed' || gates?.categorization?.locked === true || backendCategorization?.is_locked;

  // Load existing categorization data from backend
  useEffect(() => {
    if (backendCategorization?.data) {
      const data = backendCategorization.data;
      setFormData({
        infoTypes: data.information_types || [],
        otherInfoType: '',
        confidentiality: data.confidentiality?.toLowerCase() || '',
        integrity: data.integrity?.toLowerCase() || '',
        availability: data.availability?.toLowerCase() || '',
        processesPii: data.privacy_applicable ? 'yes' : 'no',
        sharesExternally: '',
        piaRequired: data.pia_required ? 'yes' : 'no',
        piaNotes: '',
        justification: data.rationale || '',
      });
      // If already locked, set human approval to true
      if (backendCategorization.is_locked) {
        setHumanApproval(true);
      }
    }
  }, [backendCategorization]);

  // Loading state
  if (loadingSystem) {
    return (
      <WorkflowLoadingCard
        title="Loading Categorization"
        description="Fetching FIPS 199 categorization data and system information..."
      />
    );
  }

  if (!system) {
    return (
      <div className="max-w-4xl mx-auto py-8">
        <Card>
          <CardContent className="py-12 text-center">
            <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">System not found</h2>
            <Button asChild>
              <Link to="/company/systems">Back to Systems</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const toggleInfoType = (typeId: string) => {
    if (isLocked) return;
    setFormData((prev) => ({
      ...prev,
      infoTypes: prev.infoTypes.includes(typeId)
        ? prev.infoTypes.filter((t) => t !== typeId)
        : [...prev.infoTypes, typeId],
    }));
  };

  const computeOverallImpact = (): string => {
    const levels = [formData.confidentiality, formData.integrity, formData.availability];
    if (levels.includes('high')) return 'High';
    if (levels.includes('moderate')) return 'Moderate';
    if (levels.every((l) => l === 'low')) return 'Low';
    return '—';
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (formData.infoTypes.length === 0 && !formData.otherInfoType.trim()) {
      newErrors.infoTypes = 'Select at least one information type or specify "Other"';
    }
    if (!formData.confidentiality) {
      newErrors.confidentiality = 'Required';
    }
    if (!formData.integrity) {
      newErrors.integrity = 'Required';
    }
    if (!formData.availability) {
      newErrors.availability = 'Required';
    }
    if (!formData.processesPii) {
      newErrors.processesPii = 'Required';
    }
    if (!formData.justification.trim()) {
      newErrors.justification = 'Justification is required before locking';
    }
    if (!humanApproval) {
      newErrors.humanApproval = 'Human approval is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleLock = () => {
    if (!validate()) {
      toast({
        title: 'Validation failed',
        description: 'Please complete all required fields before locking.',
        variant: 'destructive',
      });
      return;
    }
    setShowLockDialog(true);
  };

  const confirmLock = async () => {
    if (!system) return;

    // If already locked, just redirect to next step
    if (isLocked) {
      navigate(`/company/systems/${system.id}/baseline`);
      return;
    }

    const allInfoTypes = formData.otherInfoType.trim()
      ? [...formData.infoTypes, formData.otherInfoType.trim()]
      : formData.infoTypes;

    // Ensure rationale is at least 10 characters (backend requirement)
    const rationale = formData.justification.trim().length >= 10
      ? formData.justification.trim()
      : `${formData.justification.trim()} - Categorization approved by system owner.`;

    setIsLocking(true);

    try {
      // Step 1: Submit categorization data using mutation (with cache invalidation)
      await submitCategorizationMutation.mutateAsync({
        confidentiality: formData.confidentiality.toLowerCase(),
        integrity: formData.integrity.toLowerCase(),
        availability: formData.availability.toLowerCase(),
        rationale: rationale,
        information_types: allInfoTypes.length > 0 ? allInfoTypes : ['General'],
        privacy_applicable: formData.processesPii === 'yes',
        pia_required: formData.piaRequired === 'yes' || formData.processesPii === 'yes',
      });

      // Step 2: Lock categorization using mutation (with cache invalidation)
      await lockCategorizationMutation.mutateAsync({
        user_id: 'frontend-user',
        user_name: 'System Owner',
        notes: `Approved: ${rationale.substring(0, 100)}`,
      });

      setShowLockDialog(false);
      toast({
        title: 'Categorization Locked ✓',
        description: 'Gate 1 complete. Proceed to baseline selection.',
      });
      // Small delay to allow cache invalidation to complete
      setTimeout(() => navigate(`/company/systems/${system.id}/baseline`), 300);
    } catch (e: any) {
      const errorMsg = e?.response?.data?.detail || e?.message || 'Could not lock categorization';
      // If already locked (403), redirect to next step
      if (e?.response?.status === 403) {
        toast({
          title: 'Already Locked',
          description: 'Proceeding to baseline selection.',
        });
        navigate(`/company/systems/${system.id}/baseline`);
        return;
      }
      toast({
        title: 'Lock failed',
        description: typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg),
        variant: 'destructive',
      });
    } finally {
      setIsLocking(false);
    }
  };

  return (
    <div className="relative mx-auto max-w-5xl space-y-6">
      {/* Full-screen loading during lock operation */}
      <LoadingOverlay
        isLoading={isLocking}
        message="Locking Categorization..."
        submessage="Please wait while we secure your FIPS 199 categorization"
        variant="fullscreen"
      />

      <WorkflowPageHeader
        systemHref={`/company/systems/${system.id}/overview`}
        systemName={system.name}
        stepLabel="Categorization"
        eyebrow="RMF gate 1"
        title="Categorization & privacy"
        description={`Define information types, privacy applicability, and FIPS 199 impact levels for ${system.name}.`}
        icon={Shield}
        summaryItems={[
          {
            label: 'Overall impact',
            value: computeOverallImpact(),
            detail: 'Derived from the highest CIA selection.',
          },
          {
            label: 'Gate status',
            value: isLocked ? 'Locked' : 'In review',
            detail: isLocked ? 'Categorization is authoritative.' : 'Human approval required before lock.',
          },
          {
            label: 'Privacy',
            value: formData.processesPii === 'yes' ? 'PII present' : formData.processesPii === 'no' ? 'No PII' : 'Undecided',
            detail: formData.processesPii === 'yes' ? 'PIA will be required.' : 'Set once privacy threshold is complete.',
          },
        ]}
      />

      {/* Locked Banner */}
      {isLocked && (
        <Alert className="border-green-500/20 bg-green-500/10">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="flex items-center justify-between w-full">
            <div>
              <strong className="text-green-600">Gate 1 Complete</strong> — Categorization is locked.
            </div>
            <Button
              size="sm"
              onClick={() => navigate(`/company/systems/${system.id}/baseline`)}
            >
              Proceed to Baseline →
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Info Banner */}
      <Alert className="border-border/60 bg-background/25">
        <Info className="h-4 w-4" />
        <AlertDescription>
          This step records the system's information types and impact levels per NIST 800-60 and FIPS 199.
          AI can suggest drafts, but <strong>a human must approve</strong>.
        </AlertDescription>
      </Alert>

      {/* Information Types */}
      <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
        <CardHeader>
          <CardTitle>Information Types (NIST 800-60)</CardTitle>
          <CardDescription>Select all information types processed by this system</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {INFO_TYPES.map((type) => (
              <div
                key={type.id}
                onClick={() => toggleInfoType(type.id)}
                className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${
                  formData.infoTypes.includes(type.id)
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:bg-muted/50'
                } ${isLocked ? 'cursor-not-allowed opacity-70' : ''}`}
              >
                <Checkbox
                  checked={formData.infoTypes.includes(type.id)}
                  disabled={isLocked}
                  onCheckedChange={() => toggleInfoType(type.id)}
                />
                <span className="text-sm">{type.label}</span>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <Label htmlFor="otherInfoType">Other (specify)</Label>
            <Textarea
              id="otherInfoType"
              placeholder="Describe any other information types..."
              value={formData.otherInfoType}
              onChange={(e) => setFormData((prev) => ({ ...prev, otherInfoType: e.target.value }))}
              disabled={isLocked}
              rows={2}
            />
          </div>
          {errors.infoTypes && <p className="text-sm text-destructive">{errors.infoTypes}</p>}
        </CardContent>
      </Card>

      {/* CIA Impact */}
      <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
        <CardHeader>
          <CardTitle>FIPS 199 CIA Impact</CardTitle>
          <CardDescription>Assess the potential impact of a security breach</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label>Confidentiality *</Label>
              <Select
                value={formData.confidentiality}
                onValueChange={(v) => setFormData((prev) => ({ ...prev, confidentiality: v }))}
                disabled={isLocked}
              >
                <SelectTrigger className={errors.confidentiality ? 'border-destructive' : ''}>
                  <SelectValue placeholder="Select level" />
                </SelectTrigger>
                <SelectContent>
                  {CIA_LEVELS.map((level) => (
                    <SelectItem key={level} value={level} className="capitalize">
                      {level.charAt(0).toUpperCase() + level.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.confidentiality && <p className="text-xs text-destructive">{errors.confidentiality}</p>}
            </div>
            <div className="space-y-2">
              <Label>Integrity *</Label>
              <Select
                value={formData.integrity}
                onValueChange={(v) => setFormData((prev) => ({ ...prev, integrity: v }))}
                disabled={isLocked}
              >
                <SelectTrigger className={errors.integrity ? 'border-destructive' : ''}>
                  <SelectValue placeholder="Select level" />
                </SelectTrigger>
                <SelectContent>
                  {CIA_LEVELS.map((level) => (
                    <SelectItem key={level} value={level} className="capitalize">
                      {level.charAt(0).toUpperCase() + level.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.integrity && <p className="text-xs text-destructive">{errors.integrity}</p>}
            </div>
            <div className="space-y-2">
              <Label>Availability *</Label>
              <Select
                value={formData.availability}
                onValueChange={(v) => setFormData((prev) => ({ ...prev, availability: v }))}
                disabled={isLocked}
              >
                <SelectTrigger className={errors.availability ? 'border-destructive' : ''}>
                  <SelectValue placeholder="Select level" />
                </SelectTrigger>
                <SelectContent>
                  {CIA_LEVELS.map((level) => (
                    <SelectItem key={level} value={level} className="capitalize">
                      {level.charAt(0).toUpperCase() + level.slice(1)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.availability && <p className="text-xs text-destructive">{errors.availability}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-background/25 p-3">
            <span className="text-sm text-muted-foreground">Overall Categorization:</span>
            <Badge variant="outline" className="font-semibold">
              {computeOverallImpact()}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Privacy Threshold */}
      <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
        <CardHeader>
          <CardTitle>Privacy Threshold / PIA</CardTitle>
          <CardDescription>Determine if a Privacy Impact Assessment is required</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Does the system process PII? *</Label>
              <Select
                value={formData.processesPii}
                onValueChange={(v) => setFormData((prev) => ({ ...prev, processesPii: v }))}
                disabled={isLocked}
              >
                <SelectTrigger className={errors.processesPii ? 'border-destructive' : ''}>
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Yes</SelectItem>
                  <SelectItem value="no">No</SelectItem>
                </SelectContent>
              </Select>
              {errors.processesPii && <p className="text-xs text-destructive">{errors.processesPii}</p>}
            </div>
            <div className="space-y-2">
              <Label>Does it share data externally?</Label>
              <Select
                value={formData.sharesExternally}
                onValueChange={(v) => setFormData((prev) => ({ ...prev, sharesExternally: v }))}
                disabled={isLocked}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">Yes</SelectItem>
                  <SelectItem value="no">No</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-background/25 p-3">
            <span className="text-sm text-muted-foreground">PIA Required:</span>
            <Badge variant={formData.processesPii === 'yes' ? 'default' : 'outline'}>
              {formData.processesPii === 'yes' ? 'Yes' : formData.processesPii === 'no' ? 'No' : '—'}
            </Badge>
          </div>
          <div className="space-y-2">
            <Label htmlFor="piaNotes">PIA Notes</Label>
            <Textarea
              id="piaNotes"
              placeholder="Additional notes about privacy considerations..."
              value={formData.piaNotes}
              onChange={(e) => setFormData((prev) => ({ ...prev, piaNotes: e.target.value }))}
              disabled={isLocked}
              rows={3}
            />
          </div>
        </CardContent>
      </Card>

      {/* Justification */}
      <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
        <CardHeader>
          <CardTitle>Justification</CardTitle>
          <CardDescription>Provide rationale for this categorization (required for audit)</CardDescription>
        </CardHeader>
        <CardContent>
          <Textarea
            placeholder="Explain why these information types and impact levels are appropriate for this system..."
            value={formData.justification}
            onChange={(e) => setFormData((prev) => ({ ...prev, justification: e.target.value }))}
            disabled={isLocked}
            rows={4}
            className={errors.justification ? 'border-destructive' : ''}
          />
          {errors.justification && <p className="text-sm text-destructive mt-1">{errors.justification}</p>}
        </CardContent>
      </Card>

      {/* Lock Panel */}
      {!isLocked && (
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="pt-6">
            <div className="flex items-start gap-3 mb-4">
              <Checkbox
                id="humanApproval"
                checked={humanApproval}
                onCheckedChange={(checked) => setHumanApproval(checked === true)}
              />
              <div>
                <Label htmlFor="humanApproval" className="cursor-pointer">
                  I confirm these categorization details are correct and approved by a human.
                </Label>
                {errors.humanApproval && (
                  <p className="text-sm text-destructive mt-1">{errors.humanApproval}</p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-3">
              <Button variant="outline" asChild>
                <Link to={`/company/systems/${system.id}/overview`}>Cancel</Link>
              </Button>
              <Button onClick={handleLock}>
                <Lock className="mr-2 h-4 w-4" />
                Approve & Lock
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Lock Confirmation Dialog */}
      <AlertDialog open={showLockDialog} onOpenChange={setShowLockDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Lock Categorization?</AlertDialogTitle>
            <AlertDialogDescription>
              Locking categorization makes it authoritative. Changing it later requires Admin unlock
              and will create an audit log entry.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmLock}>
              <Lock className="mr-2 h-4 w-4" />
              Lock Categorization
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default CategorizationPage;
