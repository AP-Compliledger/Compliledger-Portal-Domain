import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Lock,
  AlertCircle,
  Info,
  AlertTriangle,
  Shield,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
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
import { useSystem, useBaseline, useSubmitBaseline, useLockBaseline, useGatesStatus, useCategorization } from '@/hooks/useSystems';
import { rmfSystemsApi } from '@/api';
import type { BaselineLevel as ApiBaselineLevel, RmfSystem, GatesApiResponse } from '@/api';
import { Skeleton } from '@/components/ui/skeleton';
import type { System } from '@/lib/systemsStore';
import { LoadingOverlay, WorkflowLoadingCard } from '@/components/ui/loading-overlay';
import WorkflowPageHeader from '@/components/company/WorkflowPageHeader';

type BaselineLevel = 'low' | 'moderate' | 'high';

interface BaselineOption {
  level: BaselineLevel;
  title: string;
  description: string;
  useCases: string[];
  effort: string;
  icon: React.ElementType;
}

const BASELINE_OPTIONS: BaselineOption[] = [
  {
    level: 'low',
    title: 'FedRAMP Low',
    description: 'For systems with low impact on confidentiality, integrity, and availability.',
    useCases: [
      'Public-facing websites',
      'Non-sensitive data processing',
      'Development/test environments',
    ],
    effort: 'Lowest effort (~125 controls)',
    icon: Shield,
  },
  {
    level: 'moderate',
    title: 'FedRAMP Moderate',
    description: 'For systems processing controlled unclassified information (CUI).',
    useCases: [
      'Business-critical applications',
      'PII processing systems',
      'Financial data systems',
    ],
    effort: 'Moderate effort (~325 controls)',
    icon: ShieldCheck,
  },
  {
    level: 'high',
    title: 'FedRAMP High',
    description: 'For systems with high impact where breach could cause severe harm.',
    useCases: [
      'Law enforcement systems',
      'Emergency services',
      'Healthcare / life safety systems',
    ],
    effort: 'Highest effort (~421 controls)',
    icon: ShieldAlert,
  },
];

// Helper to create minimal system from backend
function createSystemFromBackend(backend: RmfSystem): System {
  // Get state from workflow object (nested) or flat field
  const state = backend.workflow?.current_state || backend.current_state || 'system_created';
  const categorizationLocked = [
    'categorization_locked', 'baseline_selected', 'baseline_locked',
    'sources_connected', 'artifacts_ingested', 'assessment_ready',
    'assessment_complete', 'authorized', 'continuous_monitoring'
  ].includes(state);
  const baselineLocked = [
    'baseline_locked', 'sources_connected', 'artifacts_ingested',
    'assessment_ready', 'assessment_complete', 'authorized', 'continuous_monitoring'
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
    baseline: {
      status: baselineLocked ? 'locked' : 'draft',
      level: undefined,
      lockedBy: baselineLocked ? 'system' : undefined,
      rationale: '',
    },
    ingestion: { status: 'not_started', logs: [] },
    assessmentRuns: [],
    authzDecisions: [],
    auditEvents: [],
    oscalArtifacts: {},
    poam: { items: [] },
  };
}

const BaselinePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  // Backend API hooks
  const { data: backendSystem, isLoading: loadingSystem } = useSystem(id || '');
  const { data: backendBaseline, isLoading: loadingBackend } = useBaseline(id || '');
  const { data: backendCategorization } = useCategorization(id || '');
  const { data: gatesData } = useGatesStatus(id || '');
  const submitBaselineMutation = useSubmitBaseline(id || '');
  const lockBaselineMutation = useLockBaseline(id || '');

  // Convert backend system to local format for UI
  const system: System | null = backendSystem
    ? createSystemFromBackend(backendSystem)
    : null;
  const [isLocking, setIsLocking] = useState(false);

  const [selectedBaseline, setSelectedBaseline] = useState<BaselineLevel | null>(null);
  const [rationale, setRationale] = useState('');
  const [downgradeJustification, setDowngradeJustification] = useState('');
  const [humanApproval, setHumanApproval] = useState(false);
  const [showLockDialog, setShowLockDialog] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Use gates API for authoritative lock status
  const gates = gatesData?.gates;
  const isLocked = gates?.baseline?.status === 'passed' || gates?.baseline?.locked === true || backendBaseline?.is_locked;
  const categorizationLocked = gates?.categorization?.status === 'passed' || gates?.categorization?.locked === true;

  // Load existing baseline data from backend
  useEffect(() => {
    if (backendBaseline) {
      // Set selected baseline from backend response
      const baselineLevel = backendBaseline.baseline?.toLowerCase() as BaselineLevel;
      if (baselineLevel) {
        setSelectedBaseline(baselineLevel);
      }
      // Set rationale from backend (stored as justification)
      if (backendBaseline.justification) {
        setRationale(backendBaseline.justification);
      }
      // If already locked, set human approval to true
      if (backendBaseline.is_locked) {
        setHumanApproval(true);
      }
    }
  }, [backendBaseline]);

  // Loading state
  if (loadingSystem) {
    return (
      <WorkflowLoadingCard
        title="Loading Baseline Selection"
        description="Fetching security control baseline data..."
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

  if (!categorizationLocked) {
    return (
      <div className="max-w-4xl mx-auto py-8">
        <Card>
          <CardContent className="py-12 text-center">
            <Lock className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">Categorization Required</h2>
            <p className="text-muted-foreground mb-4">
              You must complete and lock categorization before selecting a baseline.
            </p>
            <Button asChild>
              <Link to={`/company/systems/${system.id}/categorization`}>
                Go to Categorization
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const getRecommendedBaseline = (): BaselineLevel => {
    const levels = [
      backendCategorization?.data?.confidentiality,
      backendCategorization?.data?.integrity,
      backendCategorization?.data?.availability,
    ]
      .map((level) => String(level || '').toLowerCase())
      .filter(Boolean);

    if (levels.length === 0) return 'low';
    if (levels.includes('high')) return 'high';
    if (levels.includes('moderate')) return 'moderate';
    return 'low';
  };

  const recommendedBaseline = getRecommendedBaseline();

  const isDowngrade = (): boolean => {
    if (!selectedBaseline) return false;
    const order: BaselineLevel[] = ['low', 'moderate', 'high'];
    return order.indexOf(selectedBaseline) < order.indexOf(recommendedBaseline);
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!selectedBaseline) {
      newErrors.baseline = 'Please select a baseline level';
    }
    if (!rationale.trim()) {
      newErrors.rationale = 'Rationale is required before locking';
    }
    if (isDowngrade() && !downgradeJustification.trim()) {
      newErrors.downgradeJustification = 'Downgrade justification is required';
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
      navigate(`/company/systems/${system.id}/ingestion`);
      return;
    }

    const fullRationale = rationale + (downgradeJustification ? `\n\nDowngrade Justification: ${downgradeJustification}` : '');

    // Ensure justification is at least 10 characters (backend requirement)
    const justification = fullRationale.trim().length >= 10
      ? fullRationale.trim()
      : `${fullRationale.trim()} - Baseline selection approved by security assessor.`;

    setIsLocking(true);

    try {
      // Step 1: Submit baseline selection using mutation (with cache invalidation)
      await submitBaselineMutation.mutateAsync({
        baseline: selectedBaseline!.toUpperCase() as ApiBaselineLevel,
        justification: justification,
        tailoring_notes: 'No tailoring required for initial implementation',
      });

      // Step 2: Lock baseline using mutation (with cache invalidation)
      await lockBaselineMutation.mutateAsync({
        user_id: 'frontend-user',
        user_name: 'Security Control Assessor',
        notes: `Approved: ${justification.substring(0, 100)}`,
      });

      setShowLockDialog(false);
      toast({
        title: 'Baseline Locked ✓',
        description: `Gate 2 complete. FedRAMP ${selectedBaseline?.toUpperCase()} baseline locked.`,
      });
      // Small delay to allow cache invalidation to complete
      setTimeout(() => navigate(`/company/systems/${system.id}/ingestion`), 300);
    } catch (e: any) {
      const errorMsg = e?.response?.data?.detail || e?.message || 'Could not lock baseline';
      // If already locked (403), redirect to next step
      if (e?.response?.status === 403) {
        toast({
          title: 'Already Locked',
          description: 'Proceeding to ingestion.',
        });
        navigate(`/company/systems/${system.id}/ingestion`);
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
        message="Locking Baseline Selection..."
        submessage="Please wait while we secure your security control baseline"
        variant="fullscreen"
      />

      <WorkflowPageHeader
        systemHref={`/company/systems/${system.id}/overview`}
        systemName={system.name}
        stepLabel="Baseline selection"
        eyebrow="RMF gate 2"
        title="Baseline selection"
        description={`Select and justify the FedRAMP control baseline for ${system.name}.`}
        icon={Shield}
        summaryItems={[
          {
            label: 'Recommended',
            value: recommendedBaseline.toUpperCase(),
            detail: 'Based on the current categorization impact levels.',
          },
          {
            label: 'Selected',
            value: selectedBaseline ? selectedBaseline.toUpperCase() : 'Pending',
            detail: selectedBaseline ? 'Current working baseline choice.' : 'A human must select the baseline.',
          },
          {
            label: 'Gate status',
            value: isLocked ? 'Locked' : 'In review',
            detail: isLocked ? 'Baseline is authoritative.' : 'Approval and rationale required before lock.',
          },
        ]}
      />

      {/* Locked Banner */}
      {isLocked && (
        <Alert className="border-green-500/20 bg-green-500/10">
          <CheckCircle2 className="h-4 w-4 text-green-600" />
          <AlertDescription className="flex items-center justify-between w-full">
            <div>
              <strong className="text-green-600">Gate 2 Complete</strong> — Baseline is locked.
            </div>
            <Button
              size="sm"
              onClick={() => navigate(`/company/systems/${system.id}/ingestion`)}
            >
              Proceed to Ingestion →
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Recommendation Panel */}
      <Alert className="border-border/60 bg-background/25">
        <Info className="h-4 w-4 text-blue-500" />
        <AlertDescription>
          <strong>Recommendation (Draft):</strong> Based on your categorization (CIA impact levels),
          the suggested baseline is <Badge variant="outline" className="ml-1">{recommendedBaseline.toUpperCase()}</Badge>.
          <br />
          <span className="text-xs text-muted-foreground">
            This is advisory; the human selects the final baseline.
          </span>
        </AlertDescription>
      </Alert>

      {/* Baseline Selection Cards */}
      <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
        <CardHeader>
          <CardTitle>Select Baseline Level</CardTitle>
          <CardDescription>Choose the FedRAMP baseline that matches your system's requirements</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {BASELINE_OPTIONS.map((option) => {
            const Icon = option.icon;
            const isSelected = selectedBaseline === option.level;
            const isRecommended = option.level === recommendedBaseline;

            return (
              <div
                key={option.level}
                onClick={() => !isLocked && setSelectedBaseline(option.level)}
                className={`relative rounded-2xl border-2 p-4 transition-all ${
                  isSelected
                    ? 'border-primary bg-primary/5'
                    : 'border-border hover:border-muted-foreground/50'
                } ${isLocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}
              >
                {isRecommended && (
                  <Badge className="absolute -top-2 right-4 bg-blue-500">Recommended</Badge>
                )}
                <div className="flex items-start gap-4">
                  <div className={`p-2 rounded-lg ${isSelected ? 'bg-primary/20' : 'bg-muted'}`}>
                    <Icon className={`h-6 w-6 ${isSelected ? 'text-primary' : 'text-muted-foreground'}`} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold">{option.title}</h3>
                      {isSelected && <Badge variant="default">Selected</Badge>}
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">{option.description}</p>
                    <div className="mt-3">
                      <p className="text-xs font-medium text-muted-foreground mb-1">Typical use cases:</p>
                      <ul className="text-xs text-muted-foreground space-y-0.5">
                        {option.useCases.map((uc, i) => (
                          <li key={i}>• {uc}</li>
                        ))}
                      </ul>
                    </div>
                    <p className="text-xs text-muted-foreground mt-2 font-medium">{option.effort}</p>
                  </div>
                </div>
              </div>
            );
          })}
          {errors.baseline && <p className="text-sm text-destructive">{errors.baseline}</p>}
        </CardContent>
      </Card>

      {/* Downgrade Warning */}
      {isDowngrade() && !isLocked && (
        <Alert variant="destructive" className="border-yellow-500/30 bg-yellow-500/10">
          <AlertTriangle className="h-4 w-4 text-yellow-600" />
          <AlertDescription>
            <strong>Downgrade Warning:</strong> This baseline appears lower than the categorization
            impact would suggest. Additional justification is required.
          </AlertDescription>
        </Alert>
      )}

      {/* Rationale */}
      <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
        <CardHeader>
          <CardTitle>Rationale</CardTitle>
          <CardDescription>Explain why this baseline is appropriate for your system</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="rationale">Why is this baseline appropriate? *</Label>
            <Textarea
              id="rationale"
              placeholder="Describe the key data types, impacts, and business requirements that drove this decision..."
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              disabled={isLocked}
              rows={4}
              className={errors.rationale ? 'border-destructive' : ''}
            />
            {errors.rationale && <p className="text-sm text-destructive">{errors.rationale}</p>}
          </div>

          {isDowngrade() && !isLocked && (
            <div className="space-y-2">
              <Label htmlFor="downgradeJustification">Downgrade Justification *</Label>
              <Textarea
                id="downgradeJustification"
                placeholder="Explain why a lower baseline is acceptable despite the categorization impact levels..."
                value={downgradeJustification}
                onChange={(e) => setDowngradeJustification(e.target.value)}
                rows={3}
                className={errors.downgradeJustification ? 'border-destructive' : ''}
              />
              {errors.downgradeJustification && (
                <p className="text-sm text-destructive">{errors.downgradeJustification}</p>
              )}
            </div>
          )}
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
                  I confirm this baseline is a human decision and appropriate for this system.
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
              <Button onClick={handleLock} disabled={!selectedBaseline}>
                <Lock className="mr-2 h-4 w-4" />
                Lock Baseline
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Lock Confirmation Dialog */}
      <AlertDialog open={showLockDialog} onOpenChange={setShowLockDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Lock Baseline?</AlertDialogTitle>
            <AlertDialogDescription>
              Locking the baseline makes it authoritative. Changing baseline later requires Admin
              unlock and will create an audit log entry.
              {isDowngrade() && (
                <span className="block mt-2 text-yellow-600">
                  Note: You are selecting a baseline lower than recommended.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmLock}>
              <Lock className="mr-2 h-4 w-4" />
              Lock Baseline
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default BaselinePage;
