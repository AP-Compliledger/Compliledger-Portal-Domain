import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Shield,
  FileCheck,
  Download,
  ExternalLink,
  Copy,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Loader2,
  Share2,
  FileText,
  ClipboardList,
  BarChart3,
  Filter,
  Search,
  Plus,
  X,
  Calendar,
  User,
  History
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { oscalApi, OSCAL_BASE_URL, type OscalFinding, type OscalSarResponse, type OscalPoamDetail, type OscalPoamListItem } from '@/lib/api';
import { exportAsJson, exportAsPdf, exportAsZip, type ExportOptions, type ExportData } from '@/lib/oscal-export';

// ============================================================================
// Types
// ============================================================================

interface OscalAssessmentPanelProps {
  artifactId: string;
  sarArtifactId?: string; // For POA&M creation - should be the SAR artifact ID
  artifactHash?: string | null;
  artifactTitle?: string;
  onAssessmentComplete?: (assessmentId: string, results: OscalSarResponse) => void;
}

type AssessmentStage = 'idle' | 'triggering' | 'running' | 'completed' | 'failed';
type ResultsTab = 'overview' | 'risk' | 'findings' | 'compliance' | 'export';

interface RiskItem {
  risk: string;
  severity: 'high' | 'medium' | 'low';
  relatedControls?: string[];
  impact?: string;
}

// ============================================================================
// Severity Helpers
// ============================================================================

const getSeverityColor = (severity: string) => {
  const s = severity?.toLowerCase();
  switch (s) {
    case 'critical':
    case 'high':
      return { bg: 'bg-red-500/10', border: 'border-red-500/30', text: 'text-red-600', badge: 'destructive' as const };
    case 'medium':
      return { bg: 'bg-amber-500/10', border: 'border-amber-500/30', text: 'text-amber-600', badge: 'secondary' as const };
    case 'low':
      return { bg: 'bg-green-500/10', border: 'border-green-500/30', text: 'text-green-600', badge: 'outline' as const };
    default:
      return { bg: 'bg-gray-500/10', border: 'border-gray-500/30', text: 'text-gray-600', badge: 'outline' as const };
  }
};

const getSeverityIcon = (severity: string) => {
  const s = severity?.toLowerCase();
  switch (s) {
    case 'critical':
    case 'high':
      return <XCircle className="h-4 w-4 text-red-500" />;
    case 'medium':
      return <AlertTriangle className="h-4 w-4 text-amber-500" />;
    case 'low':
      return <CheckCircle2 className="h-4 w-4 text-green-500" />;
    default:
      return <Clock className="h-4 w-4 text-gray-500" />;
  }
};

// ============================================================================
// Main Component
// ============================================================================

export const OscalAssessmentPanel: React.FC<OscalAssessmentPanelProps> = ({
  artifactId,
  sarArtifactId,
  artifactHash,
  artifactTitle,
  onAssessmentComplete,
}) => {
  const { toast } = useToast();

  // Assessment state
  const [stage, setStage] = useState<AssessmentStage>('idle');
  const [framework, setFramework] = useState<string>('NIST-800-53');
  const [assessmentId, setAssessmentId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [progressMessage, setProgressMessage] = useState('Initializing...');
  const [findingsCount, setFindingsCount] = useState(0);

  // SAR Results state
  const [sarResults, setSarResults] = useState<OscalSarResponse | null>(null);
  const [findings, setFindings] = useState<OscalFinding[]>([]);
  const [activeTab, setActiveTab] = useState<ResultsTab>('overview');
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFindings, setExpandedFindings] = useState<Set<string>>(new Set());

  // Track the actual SAR artifact ID from assessment response
  const [actualSarArtifactId, setActualSarArtifactId] = useState<string | null>(sarArtifactId || null);

  // POA&M state
  const [poamModalOpen, setPoamModalOpen] = useState(false);
  const [selectedFinding, setSelectedFinding] = useState<OscalFinding | null>(null);
  const [poamList, setPoamList] = useState<OscalPoamListItem[]>([]);
  const [poamDetailOpen, setPoamDetailOpen] = useState(false);
  const [selectedPoam, setSelectedPoam] = useState<OscalPoamDetail | null>(null);
  const [poamFormData, setPoamFormData] = useState({
    title: '',
    description: '',
    severity: 'high' as 'high' | 'medium' | 'low',
    risk_level: 'high' as 'high' | 'medium' | 'low',
    due_date: '',
    remediation_plan: '',
  });

  // Share state
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [shareExpiry, setShareExpiry] = useState(7);

  // Export options state
  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    assessmentSummary: true,
    riskAnalysis: true,
    detailedFindings: true,
    complianceStatus: true,
    recommendations: true,
  });
  const [isExporting, setIsExporting] = useState(false);

  // Polling ref
  const pollRef = useRef<number | null>(null);

  // Smooth progress animation refs
  const targetProgressRef = useRef<number>(0);
  const progressIntervalRef = useRef<number | null>(null);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pollRef.current) {
        window.clearTimeout(pollRef.current);
      }
      if (progressIntervalRef.current) {
        window.clearInterval(progressIntervalRef.current);
      }
    };
  }, []);

  // Smooth progress animation effect
  useEffect(() => {
    if (stage === 'running' || stage === 'triggering') {
      // Start smooth progress animation
      progressIntervalRef.current = window.setInterval(() => {
        setProgress((prev) => {
          const target = targetProgressRef.current;
          // Smoothly animate towards target, but don't exceed it
          if (prev < target) {
            // Move 1-3% closer to target each tick
            const step = Math.max(1, Math.min(3, (target - prev) * 0.15));
            return Math.min(target, prev + step);
          }
          // If no target yet, slowly increment to show activity (max 15% without API update)
          if (target === 0 && prev < 15) {
            return prev + 0.5;
          }
          return prev;
        });
      }, 150);

      return () => {
        if (progressIntervalRef.current) {
          window.clearInterval(progressIntervalRef.current);
        }
      };
    }
  }, [stage]);

  // ============================================================================
  // Assessment Flow
  // ============================================================================

  const progressMessages = [
    'Initializing assessment...',
    'Analyzing security controls...',
    'Evaluating compliance status...',
    'Identifying vulnerabilities...',
    'Generating recommendations...',
    'Finalizing assessment report...',
  ];

  const startAssessment = async () => {
    if (!artifactId) {
      toast({ title: 'Missing artifact', description: 'Please upload an artifact first.', variant: 'destructive' });
      return;
    }

    setStage('triggering');
    setProgress(0);
    setProgressMessage(progressMessages[0]);

    try {
      const response = await oscalApi.assess({ artifact_id: artifactId, framework });
      const id = response.assessment_id;

      if (!id) {
        throw new Error('No assessment ID returned');
      }

      setAssessmentId(id);
      setStage('running');

      // Start polling
      pollAssessmentStatus(id);

      toast({ title: 'Assessment started', description: 'AI-powered security assessment is now running.' });
    } catch (error: any) {
      setStage('failed');
      toast({
        title: 'Assessment failed to start',
        description: error?.message || 'Could not initiate the assessment.',
        variant: 'destructive'
      });
    }
  };

  const pollAssessmentStatus = useCallback(async (id: string) => {
    try {
      const status = await oscalApi.assessmentStatus(id);
      const prog = typeof status.progress === 'number' ? status.progress : 0;

      // Set target progress for smooth animation
      // If API returns 0 or low progress, simulate gradual progress based on time
      const apiProgress = Math.min(100, Math.max(0, prog));
      if (apiProgress > 0) {
        targetProgressRef.current = apiProgress;
      } else {
        // Simulate progress if API doesn't provide it
        const currentTarget = targetProgressRef.current;
        if (currentTarget < 85) {
          targetProgressRef.current = Math.min(85, currentTarget + 10 + Math.random() * 5);
        }
      }

      setFindingsCount(status.findings_count || 0);

      // Update progress message based on target progress
      const msgIndex = Math.min(Math.floor(targetProgressRef.current / 17), progressMessages.length - 1);
      setProgressMessage(progressMessages[msgIndex]);

      const s = status.status?.toLowerCase();

      if (s === 'completed') {
        // Set to 100% immediately on completion
        targetProgressRef.current = 100;
        setProgress(100);
        setStage('completed');
        await loadSarResults(id);
        toast({ title: 'Assessment completed', description: 'Security assessment results are ready.' });
        return;
      }

      if (s === 'failed' || s === 'error') {
        setStage('failed');
        toast({ title: 'Assessment failed', description: 'The assessment encountered an error.', variant: 'destructive' });
        return;
      }

      // Continue polling
      pollRef.current = window.setTimeout(() => pollAssessmentStatus(id), 2500);
    } catch (error) {
      // On error, still increment progress slightly to show activity
      const currentTarget = targetProgressRef.current;
      if (currentTarget < 85) {
        targetProgressRef.current = Math.min(85, currentTarget + 3);
      }
      // Retry on transient errors
      pollRef.current = window.setTimeout(() => pollAssessmentStatus(id), 3000);
    }
  }, []);

  const loadSarResults = async (id: string) => {
    try {
      const sar = await oscalApi.sar(id);
      setSarResults(sar);

      // Store the artifact_id from SAR response for POA&M creation
      if (sar.artifact_id) {
        setActualSarArtifactId(sar.artifact_id);
      }

      // Load findings
      const findingsResponse = await oscalApi.sarFindings(id);
      setFindings(findingsResponse.findings || []);

      // Load POA&M list
      await loadPoamList();

      if (onAssessmentComplete) {
        onAssessmentComplete(id, sar);
      }
    } catch (error) {
      console.error('Failed to load SAR results:', error);
    }
  };

  // ============================================================================
  // POA&M Functions
  // ============================================================================

  const loadPoamList = async () => {
    try {
      // Filter POA&M items by the current artifact ID
      const currentArtifactId = actualSarArtifactId || sarArtifactId || artifactId;
      const response = await oscalApi.listPoam({ artifact_id: currentArtifactId });

      // Additional client-side filter as fallback if API doesn't support artifact_id filter
      const filteredItems = (response.items || []).filter(item =>
        !item.artifact_id || item.artifact_id === currentArtifactId
      );

      setPoamList(filteredItems);
    } catch (error) {
      console.error('Failed to load POA&M list:', error);
    }
  };

  const openPoamModal = (finding: OscalFinding) => {
    setSelectedFinding(finding);
    setPoamFormData({
      title: `Remediate ${finding.control_id}: ${finding.description?.slice(0, 50)}...`,
      description: finding.description || '',
      severity: finding.severity || 'high',
      risk_level: finding.severity || 'high',
      due_date: '',
      remediation_plan: finding.recommendation || '',
    });
    setPoamModalOpen(true);
  };

  const createPoam = async () => {
    if (!selectedFinding) return;

    // Use SAR artifact ID for POA&M creation (from props or from SAR response)
    const poamArtifactId = actualSarArtifactId || sarArtifactId || artifactId;

    if (!poamArtifactId) {
      toast({ title: 'Missing artifact', description: 'No artifact ID available for POA&M creation.', variant: 'destructive' });
      return;
    }

    try {
      const response = await oscalApi.createPoam({
        artifact_id: poamArtifactId,
        finding_id: selectedFinding.control_id,
        title: poamFormData.title,
        description: poamFormData.description,
        risk_level: poamFormData.risk_level,
        severity: poamFormData.severity,
      });

      toast({ title: 'POA&M created', description: `Item ${response.poam_id} created successfully.` });
      setPoamModalOpen(false);
      await loadPoamList();
    } catch (error: any) {
      toast({
        title: 'Failed to create POA&M',
        description: error?.message || 'Could not create the POA&M item.',
        variant: 'destructive'
      });
    }
  };

  const openPoamDetail = async (poamId: string) => {
    try {
      const detail = await oscalApi.getPoam(poamId);
      setSelectedPoam(detail);
      setPoamDetailOpen(true);
    } catch (error) {
      toast({ title: 'Failed to load POA&M', description: 'Could not load POA&M details.', variant: 'destructive' });
    }
  };

  const updatePoamStatus = async (poamId: string, status: 'open' | 'in_progress' | 'closed', completion: number, remediationPlan?: string) => {
    try {
      const updateData: { status: 'open' | 'in_progress' | 'closed'; completion_percentage: number; remediation_plan?: string } = {
        status,
        completion_percentage: completion
      };
      if (remediationPlan) {
        updateData.remediation_plan = remediationPlan;
      }
      await oscalApi.updatePoam(poamId, updateData);
      toast({ title: 'POA&M updated', description: `Status: ${status}, Progress: ${completion}%` });
      await loadPoamList();
      if (selectedPoam?.id === poamId) {
        const updated = await oscalApi.getPoam(poamId);
        setSelectedPoam(updated);
      }
    } catch (error) {
      toast({ title: 'Update failed', description: 'Could not update POA&M status.', variant: 'destructive' });
    }
  };

  // Quick progress update helper
  const quickUpdateProgress = async (poamId: string, newProgress: number) => {
    const newStatus = newProgress === 100 ? 'closed' : newProgress > 0 ? 'in_progress' : 'open';
    await updatePoamStatus(poamId, newStatus, newProgress);
  };

  // Navigate to findings tab and expand specific finding
  const viewDetailedFinding = (controlId: string) => {
    setActiveTab('findings');
    setSeverityFilter('all');
    setSearchQuery('');
    setExpandedFindings(new Set([controlId]));
  };

  // ============================================================================
  // Share Functions
  // ============================================================================

  const generateShareLink = async () => {
    try {
      const response = await oscalApi.share(artifactId, {
        expiration_days: shareExpiry,
        permissions: 'read'
      });
      setShareLink(response.share_url);
      toast({ title: 'Share link generated', description: `Link expires in ${shareExpiry} days.` });
    } catch (error) {
      toast({ title: 'Failed to generate link', description: 'Could not create share link.', variant: 'destructive' });
    }
  };

  const copyShareLink = async () => {
    if (shareLink) {
      await navigator.clipboard.writeText(`${OSCAL_BASE_URL}${shareLink}`);
      toast({ title: 'Copied', description: 'Share link copied to clipboard.' });
    }
  };

  // ============================================================================
  // Export Functions
  // ============================================================================

  // Build export data object
  const buildExportData = (): ExportData => ({
    artifactId,
    artifactTitle,
    artifactHash: artifactHash || undefined,
    assessmentId: assessmentId || undefined,
    framework,
    sarResults,
    findings,
    poamList,
    complianceScore,
    passedControls,
    failedControls,
    highRiskCount,
    mediumRiskCount,
    lowRiskCount,
  });

  // Export as JSON with comprehensive data
  const handleExportJson = async () => {
    setIsExporting(true);
    try {
      exportAsJson(buildExportData(), exportOptions);
      toast({ title: 'Export complete', description: 'Assessment report downloaded as JSON.' });
    } catch (error) {
      toast({ title: 'Export failed', description: 'Could not export the assessment.', variant: 'destructive' });
    } finally {
      setIsExporting(false);
    }
  };

  // Export as PDF with attractive formatting
  const handleExportPdf = async () => {
    setIsExporting(true);
    try {
      await exportAsPdf(buildExportData(), exportOptions);
      toast({ title: 'Export complete', description: 'Assessment report downloaded as PDF.' });
    } catch (error) {
      console.error('PDF export error:', error);
      toast({ title: 'Export failed', description: 'Could not generate PDF report.', variant: 'destructive' });
    } finally {
      setIsExporting(false);
    }
  };

  // Export as ZIP bundle
  const handleExportZip = async (format: 'json' | 'pdf' | 'both') => {
    setIsExporting(true);
    try {
      await exportAsZip(buildExportData(), exportOptions, format);
      toast({
        title: 'Export complete',
        description: format === 'both'
          ? 'Assessment bundle (JSON + PDF) downloaded.'
          : `Assessment ${format.toUpperCase()} bundle downloaded.`
      });
    } catch (error) {
      toast({ title: 'Export failed', description: 'Could not create export bundle.', variant: 'destructive' });
    } finally {
      setIsExporting(false);
    }
  };

  // Legacy export for raw OSCAL artifact (kept for compatibility)
  const exportArtifact = async (format: 'json' | 'xml' | 'yaml') => {
    try {
      const response = await oscalApi.exportArtifact(artifactId, format);
      const blob = new Blob([JSON.stringify(response.content, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `oscal-export-${artifactId.slice(0, 8)}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({ title: 'Export complete', description: `Downloaded as ${format.toUpperCase()}.` });
    } catch (error) {
      toast({ title: 'Export failed', description: 'Could not export the artifact.', variant: 'destructive' });
    }
  };

  // ============================================================================
  // Filtered Findings
  // ============================================================================

  const filteredFindings = findings.filter((f) => {
    if (severityFilter !== 'all' && f.severity?.toLowerCase() !== severityFilter) {
      return false;
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        f.control_id?.toLowerCase().includes(q) ||
        f.description?.toLowerCase().includes(q) ||
        f.recommendation?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const toggleFindingExpanded = (controlId: string) => {
    setExpandedFindings((prev) => {
      const next = new Set(prev);
      if (next.has(controlId)) {
        next.delete(controlId);
      } else {
        next.add(controlId);
      }
      return next;
    });
  };

  // ============================================================================
  // Computed Values
  // ============================================================================

  const complianceStatus = sarResults?.results?.compliance_status || {};
  const passedControls = Object.values(complianceStatus).filter((v) => v === 'pass').length;
  const failedControls = Object.values(complianceStatus).filter((v) => v === 'fail').length;
  const totalControls = passedControls + failedControls;
  const complianceScore = totalControls > 0 ? Math.round((passedControls / totalControls) * 100) : 0;

  const riskItems: RiskItem[] = (sarResults?.results?.risk_assessment || []).map((r) => ({
    risk: r.risk,
    severity: r.severity,
  }));

  // Use findings for consistent counts across all tabs
  const highRiskCount = findings.filter((f) => f.severity?.toLowerCase() === 'high').length;
  const mediumRiskCount = findings.filter((f) => f.severity?.toLowerCase() === 'medium').length;
  const lowRiskCount = findings.filter((f) => f.severity?.toLowerCase() === 'low').length;

  // ============================================================================
  // Render: Idle State (Assessment Trigger)
  // ============================================================================

  if (stage === 'idle') {
    return (
      <Card className="border-2 border-dashed border-primary/30 bg-gradient-to-br from-primary/5 to-primary/10">
        <CardContent className="p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-primary/10">
              <Shield className="h-6 w-6 text-primary" />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-lg">Advanced Security Assessment</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Run a comprehensive AI-powered assessment against NIST 800-53 security controls
                to identify gaps and generate detailed remediation guidance.
              </p>
            </div>
          </div>

          <div className="space-y-2 text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Assessment includes:</p>
            <ul className="space-y-1 ml-4">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3 w-3 text-green-500" />
                Risk analysis across all security controls
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3 w-3 text-green-500" />
                Detailed findings with severity ratings
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3 w-3 text-green-500" />
                Specific implementation recommendations
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-3 w-3 text-green-500" />
                Auto-generated Plan of Action & Milestones
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">Framework</label>
            <Select value={framework} onValueChange={setFramework}>
              <SelectTrigger>
                <SelectValue placeholder="Select framework" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NIST-800-53">NIST 800-53</SelectItem>
                <SelectItem value="FedRAMP">FedRAMP</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button onClick={startAssessment} className="w-full" size="lg">
            <Shield className="h-4 w-4 mr-2" />
            Run Security Assessment
          </Button>
        </CardContent>
      </Card>
    );
  }

  // ============================================================================
  // Render: Running State (Progress Tracking)
  // ============================================================================

  if (stage === 'triggering' || stage === 'running') {
    const stageIndex = stage === 'triggering' ? 0 : Math.min(Math.floor(progress / 33) + 1, 2);

    return (
      <Card>
        <CardContent className="p-6 space-y-6">
          <div className="flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <h3 className="font-semibold">Security Assessment in Progress</h3>
          </div>

          {assessmentId && (
            <p className="text-xs text-muted-foreground font-mono">
              Assessment ID: {assessmentId}
            </p>
          )}

          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span>{progressMessage}</span>
              <span className="font-medium tabular-nums">{Math.round(progress)}%</span>
            </div>
            <div className="relative">
              <Progress value={progress} className="h-3 transition-all duration-300" />
              {/* Animated pulse effect on progress bar */}
              <div
                className="absolute top-0 left-0 h-3 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-pulse rounded-full"
                style={{ width: `${Math.min(progress, 100)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            {['Initialized', 'Analyzing', 'Generating Report'].map((label, idx) => {
              const isComplete = idx < stageIndex;
              const isCurrent = idx === stageIndex;
              return (
                <div key={label} className="text-center">
                  <div className={`flex items-center justify-center gap-2 text-sm ${
                    isComplete ? 'text-green-600' : isCurrent ? 'text-primary' : 'text-muted-foreground'
                  }`}>
                    {isComplete ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : isCurrent ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Clock className="h-4 w-4" />
                    )}
                    <span className="font-medium">{label}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {findingsCount > 0 && (
            <p className="text-sm text-muted-foreground text-center">
              {findingsCount} findings identified so far...
            </p>
          )}

          <div className="text-xs text-muted-foreground space-y-1">
            <p>This assessment will:</p>
            <ul className="list-disc ml-4 space-y-0.5">
              <li>Evaluate 40+ NIST 800-53 controls</li>
              <li>Identify compliance gaps and risks</li>
              <li>Generate remediation recommendations</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    );
  }

  // ============================================================================
  // Render: Failed State
  // ============================================================================

  if (stage === 'failed') {
    return (
      <Card className="border-red-500/30">
        <CardContent className="p-6 space-y-4">
          <div className="flex items-center gap-3 text-red-600">
            <XCircle className="h-5 w-5" />
            <h3 className="font-semibold">Assessment Failed</h3>
          </div>
          <p className="text-sm text-muted-foreground">
            The security assessment encountered an error. Please try again.
          </p>
          <Button onClick={() => setStage('idle')} variant="outline">
            Try Again
          </Button>
        </CardContent>
      </Card>
    );
  }

  // ============================================================================
  // Render: Completed State (SAR Dashboard)
  // ============================================================================

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card className="bg-green-500/5 border-green-500/20">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              <div>
                <h3 className="font-semibold text-green-700">Security Assessment Completed</h3>
                <p className="text-xs text-muted-foreground">
                  Framework: {sarResults?.framework || framework} • Assessment ID: {assessmentId?.slice(0, 8)}...
                </p>
              </div>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <a href="#" target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" />
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as ResultsTab)}>
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="overview" className="gap-2">
            <BarChart3 className="h-4 w-4" />
            Overview
          </TabsTrigger>
          <TabsTrigger value="risk" className="gap-2">
            <AlertTriangle className="h-4 w-4" />
            Risk Analysis
          </TabsTrigger>
          <TabsTrigger value="findings" className="gap-2">
            <FileText className="h-4 w-4" />
            Findings
          </TabsTrigger>
          <TabsTrigger value="compliance" className="gap-2">
            <CheckCircle2 className="h-4 w-4" />
            Compliance
          </TabsTrigger>
          <TabsTrigger value="export" className="gap-2">
            <Download className="h-4 w-4" />
            Export
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-6 mt-6">
          {/* Assessment Info Header */}
          {sarResults && (
            <Card className="bg-muted/30">
              <CardContent className="p-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground text-xs">Framework</p>
                    <p className="font-medium">{sarResults.framework || framework}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs">Assessment ID</p>
                    <p className="font-mono text-xs">{assessmentId?.slice(0, 12)}...</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs">Artifact ID</p>
                    <p className="font-mono text-xs">{sarResults.artifact_id?.slice(0, 12)}...</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs">Status</p>
                    <Badge variant="outline" className="text-green-600">{sarResults.status || 'completed'}</Badge>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Overall Risk Rating */}
          <Card className={`${
            highRiskCount > 2 ? 'bg-red-500/5 border-red-500/20' :
            highRiskCount > 0 ? 'bg-amber-500/5 border-amber-500/20' :
            'bg-green-500/5 border-green-500/20'
          }`}>
            <CardContent className="p-6 text-center">
              <p className="text-sm text-muted-foreground mb-2">Overall Risk Rating</p>
              <div className={`text-3xl font-bold ${
                highRiskCount > 2 ? 'text-red-600' : highRiskCount > 0 ? 'text-amber-600' : 'text-green-600'
              }`}>
                {highRiskCount > 2 ? '⚠️ HIGH RISK' : highRiskCount > 0 ? '⚠️ MEDIUM-HIGH' : '✓ LOW RISK'}
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Based on {findings.length} findings across {totalControls} security controls
              </p>
            </CardContent>
          </Card>

          {/* Metrics Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="bg-red-500/5 border-red-500/20 cursor-pointer hover:bg-red-500/10 transition-colors" onClick={() => { setSeverityFilter('high'); setActiveTab('risk'); }}>
              <CardContent className="p-4 text-center">
                <div className="text-3xl font-bold text-red-600">{highRiskCount}</div>
                <p className="text-xs text-muted-foreground">🔴 High Severity</p>
                <p className="text-[10px] text-red-600/70 mt-1">Click to view</p>
              </CardContent>
            </Card>
            <Card className="bg-amber-500/5 border-amber-500/20 cursor-pointer hover:bg-amber-500/10 transition-colors" onClick={() => { setSeverityFilter('medium'); setActiveTab('risk'); }}>
              <CardContent className="p-4 text-center">
                <div className="text-3xl font-bold text-amber-600">{mediumRiskCount}</div>
                <p className="text-xs text-muted-foreground">🟡 Medium Severity</p>
                <p className="text-[10px] text-amber-600/70 mt-1">Click to view</p>
              </CardContent>
            </Card>
            <Card className="bg-green-500/5 border-green-500/20 cursor-pointer hover:bg-green-500/10 transition-colors" onClick={() => { setSeverityFilter('low'); setActiveTab('risk'); }}>
              <CardContent className="p-4 text-center">
                <div className="text-3xl font-bold text-green-600">{lowRiskCount}</div>
                <p className="text-xs text-muted-foreground">🟢 Low Severity</p>
                <p className="text-[10px] text-green-600/70 mt-1">Click to view</p>
              </CardContent>
            </Card>
            <Card className="cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => setActiveTab('findings')}>
              <CardContent className="p-4 text-center">
                <div className="text-3xl font-bold text-primary">{findings.length}</div>
                <p className="text-xs text-muted-foreground">📊 Total Findings</p>
                <p className="text-[10px] text-primary/70 mt-1">Click to view all</p>
              </CardContent>
            </Card>
          </div>

          {/* Compliance Overview */}
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold">Compliance Status</h4>
                <div className="text-2xl font-bold text-primary">{complianceScore}%</div>
              </div>
              <div className="space-y-2">
                <Progress value={complianceScore} className="h-4" />
                <div className="flex justify-between text-sm">
                  <span className="text-green-600 flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Pass: {passedControls} controls
                  </span>
                  <span className="text-red-600 flex items-center gap-1">
                    <XCircle className="h-3 w-3" /> Fail: {failedControls} controls
                  </span>
                </div>
              </div>

              {/* Control Status Grid */}
              {Object.keys(complianceStatus).length > 0 && (
                <div className="pt-4 border-t">
                  <p className="text-xs text-muted-foreground mb-2">Control Status:</p>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(complianceStatus).map(([control, status]) => (
                      <Badge
                        key={control}
                        variant={status === 'pass' ? 'outline' : 'destructive'}
                        className={`text-xs ${status === 'pass' ? 'border-green-500/50 text-green-600' : ''}`}
                      >
                        {control}: {status === 'pass' ? '✓' : '✗'}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recommendations */}
          {sarResults?.results?.recommendations && sarResults.results.recommendations.length > 0 && (
            <Card>
              <CardContent className="p-6 space-y-3">
                <h4 className="font-semibold flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  Key Recommendations
                </h4>
                <div className="space-y-3">
                  {sarResults.results.recommendations.slice(0, 4).map((rec: string, idx: number) => (
                    <div key={idx} className="flex items-start gap-3 p-3 bg-muted/50 rounded-md">
                      <span className="text-primary font-bold text-sm">{idx + 1}.</span>
                      <p className="text-sm">{rec}</p>
                    </div>
                  ))}
                </div>
                {sarResults.results.recommendations.length > 4 && (
                  <Button variant="link" size="sm" onClick={() => setActiveTab('findings')}>
                    View all {sarResults.results.recommendations.length} recommendations →
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          {/* Priority Actions */}
          {findings.filter((f) => f.severity?.toLowerCase() === 'high').length > 0 && (
            <Card className="border-red-500/30">
              <CardContent className="p-6 space-y-3">
                <h4 className="font-semibold text-red-600 flex items-center gap-2">
                  <XCircle className="h-4 w-4" />
                  Priority Actions Required
                </h4>
                <div className="space-y-2">
                  {findings.filter((f) => f.severity?.toLowerCase() === 'high').slice(0, 3).map((finding, idx) => (
                    <div
                      key={finding.control_id || idx}
                      className="flex items-start gap-3 p-3 bg-red-500/5 rounded-md border border-red-500/20 cursor-pointer hover:bg-red-500/10"
                      onClick={() => viewDetailedFinding(finding.control_id)}
                    >
                      <Badge variant="destructive" className="text-[10px] shrink-0">{finding.control_id}</Badge>
                      <p className="text-sm">{finding.description?.slice(0, 120)}{(finding.description?.length || 0) > 120 ? '...' : ''}</p>
                    </div>
                  ))}
                </div>
                <Button variant="outline" className="border-red-500/30 text-red-600 hover:bg-red-500/10" onClick={() => { setSeverityFilter('high'); setActiveTab('risk'); }}>
                  View All High Severity Findings →
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-3">
            <Button onClick={handleExportPdf} disabled={isExporting} className="bg-red-600 hover:bg-red-700">
              {isExporting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
              Download PDF Report
            </Button>
            <Button variant="outline" onClick={handleExportJson} disabled={isExporting}>
              {isExporting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <FileText className="h-4 w-4 mr-2" />}
              Download JSON
            </Button>
            <Button variant="outline" onClick={() => setActiveTab('findings')}>
              <ClipboardList className="h-4 w-4 mr-2" />
              Create POA&M
            </Button>
            <Button variant="outline" onClick={() => setActiveTab('export')}>
              <Share2 className="h-4 w-4 mr-2" />
              More Export Options
            </Button>
          </div>
        </TabsContent>

        {/* Risk Analysis Tab */}
        <TabsContent value="risk" className="space-y-4 mt-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-3">
            <Card className="bg-red-500/10 border-red-500/30">
              <CardContent className="p-4 text-center">
                <div className="text-3xl font-bold text-red-600">{highRiskCount}</div>
                <p className="text-xs text-muted-foreground mt-1">High Severity</p>
                <p className="text-[10px] text-red-600/70">Immediate action required</p>
              </CardContent>
            </Card>
            <Card className="bg-amber-500/10 border-amber-500/30">
              <CardContent className="p-4 text-center">
                <div className="text-3xl font-bold text-amber-600">{mediumRiskCount}</div>
                <p className="text-xs text-muted-foreground mt-1">Medium Severity</p>
                <p className="text-[10px] text-amber-600/70">Plan remediation</p>
              </CardContent>
            </Card>
            <Card className="bg-green-500/10 border-green-500/30">
              <CardContent className="p-4 text-center">
                <div className="text-3xl font-bold text-green-600">{lowRiskCount}</div>
                <p className="text-xs text-muted-foreground mt-1">Low Severity</p>
                <p className="text-[10px] text-green-600/70">Monitor & review</p>
              </CardContent>
            </Card>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-sm font-medium">Filter:</span>
            <div className="flex gap-2">
              {['all', 'high', 'medium', 'low'].map((sev) => (
                <Button
                  key={sev}
                  variant={severityFilter === sev ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSeverityFilter(sev)}
                >
                  {sev === 'all' ? 'All' : sev === 'high' ? '🔴 High' : sev === 'medium' ? '🟡 Medium' : '🟢 Low'}
                </Button>
              ))}
            </div>
          </div>

          {/* Risk Items - Now linked to actual findings */}
          <div className="space-y-4">
            {findings
              .filter((f) => severityFilter === 'all' || f.severity?.toLowerCase() === severityFilter)
              .map((finding, idx) => {
                const colors = getSeverityColor(finding.severity);
                // Find matching risk description from risk_assessment
                const matchingRisk = riskItems.find(r => r.severity === finding.severity);

                return (
                  <Card key={finding.control_id || idx} className={`${colors.bg} ${colors.border} border-l-4`}>
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          {getSeverityIcon(finding.severity)}
                          <Badge variant={colors.badge} className="uppercase">
                            {finding.severity} Severity
                          </Badge>
                          <span className="font-mono text-xs bg-muted px-2 py-0.5 rounded">{finding.control_id}</span>
                        </div>
                      </div>

                      {/* Risk Description */}
                      <div className="space-y-2">
                        <p className="text-sm font-medium">{finding.description}</p>
                        {matchingRisk && matchingRisk.risk !== finding.description && (
                          <p className="text-xs text-muted-foreground italic">
                            Risk: {matchingRisk.risk}
                          </p>
                        )}
                      </div>

                      {/* Recommendation Preview */}
                      {finding.recommendation && (
                        <div className="bg-muted/50 rounded-md p-3">
                          <p className="text-xs font-medium text-muted-foreground mb-1">Recommendation:</p>
                          <p className="text-sm">{finding.recommendation.slice(0, 150)}{finding.recommendation.length > 150 ? '...' : ''}</p>
                        </div>
                      )}

                      <div className="flex gap-2 pt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => viewDetailedFinding(finding.control_id)}
                        >
                          <FileText className="h-3 w-3 mr-1" />
                          View Details
                        </Button>
                        <Button
                          variant="default"
                          size="sm"
                          onClick={() => openPoamModal(finding)}
                        >
                          <Plus className="h-3 w-3 mr-1" />
                          Create POA&M
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
          </div>

          <p className="text-sm text-muted-foreground text-center">
            Showing {findings.filter((f) => severityFilter === 'all' || f.severity?.toLowerCase() === severityFilter).length} of {findings.length} findings
          </p>
        </TabsContent>

        {/* Findings Tab */}
        <TabsContent value="findings" className="space-y-4 mt-6">
          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <Select value={severityFilter} onValueChange={setSeverityFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="All Severities" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Severities</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="low">Low</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search findings..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <p className="text-sm text-muted-foreground">
            Showing {filteredFindings.length} findings • Sort by: Severity
          </p>

          {/* Findings Accordion */}
          <div className="space-y-2">
            {filteredFindings.map((finding) => {
              const isExpanded = expandedFindings.has(finding.control_id);
              const colors = getSeverityColor(finding.severity);

              return (
                <Card key={finding.control_id} className={`${colors.border} border-l-4`}>
                  <button
                    className="w-full p-4 flex items-center justify-between text-left hover:bg-muted/50 transition-colors"
                    onClick={() => toggleFindingExpanded(finding.control_id)}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-medium">{finding.control_id}</span>
                      <span className="text-sm text-muted-foreground hidden sm:inline">
                        {finding.description?.slice(0, 50)}...
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={colors.badge} className="uppercase text-xs">
                        {finding.severity}
                      </Badge>
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <CardContent className="pt-0 pb-4 px-4 space-y-4 border-t">
                      <div>
                        <h5 className="font-medium text-sm mb-1">Description</h5>
                        <p className="text-sm text-muted-foreground">{finding.description}</p>
                      </div>

                      <div>
                        <h5 className="font-medium text-sm mb-1">Recommendation</h5>
                        <p className="text-sm text-muted-foreground">{finding.recommendation}</p>
                      </div>

                      <div className="bg-muted/50 rounded-md p-3">
                        <h5 className="font-medium text-sm mb-2">Implementation Checklist</h5>
                        <div className="space-y-1 text-sm">
                          <label className="flex items-center gap-2">
                            <input type="checkbox" className="rounded" />
                            <span>Review current implementation status</span>
                          </label>
                          <label className="flex items-center gap-2">
                            <input type="checkbox" className="rounded" />
                            <span>Develop remediation plan</span>
                          </label>
                          <label className="flex items-center gap-2">
                            <input type="checkbox" className="rounded" />
                            <span>Implement required changes</span>
                          </label>
                          <label className="flex items-center gap-2">
                            <input type="checkbox" className="rounded" />
                            <span>Validate and document</span>
                          </label>
                        </div>
                      </div>

                      <div className="text-xs text-muted-foreground">
                        <p>NIST 800-53 Reference: {finding.control_id}</p>
                      </div>

                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => openPoamModal(finding)}>
                          <Plus className="h-3 w-3 mr-1" />
                          Create POA&M
                        </Button>
                        <Button variant="outline" size="sm">
                          View Control Details
                        </Button>
                      </div>
                    </CardContent>
                  )}
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* Compliance Tab */}
        <TabsContent value="compliance" className="space-y-4 mt-6">
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="text-center">
                <div className="text-4xl font-bold text-primary">{complianceScore}%</div>
                <p className="text-sm text-muted-foreground">Overall Compliance Score</p>
              </div>
              <Progress value={complianceScore} className="h-4" />
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 gap-4">
            {Object.entries(complianceStatus).map(([control, status]) => (
              <Card key={control} className={status === 'pass' ? 'border-green-500/30' : 'border-red-500/30'}>
                <CardContent className="p-3 flex items-center justify-between">
                  <span className="font-mono text-sm">{control}</span>
                  <Badge variant={status === 'pass' ? 'outline' : 'destructive'}>
                    {status === 'pass' ? '✓ Pass' : '✗ Fail'}
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Export Tab */}
        <TabsContent value="export" className="space-y-6 mt-6">
          {/* Export Options */}
          <Card>
            <CardContent className="p-6 space-y-5">
              <div className="flex items-center gap-2">
                <Download className="h-5 w-5 text-primary" />
                <h4 className="font-semibold">Export Assessment Report</h4>
              </div>

              <p className="text-sm text-muted-foreground">
                Generate a comprehensive report with your selected content:
              </p>

              {/* Export Content Selection */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: 'assessmentSummary', label: 'Assessment Summary', desc: 'Overview & risk rating' },
                  { key: 'riskAnalysis', label: 'Risk Analysis', desc: 'Detailed risk breakdown' },
                  { key: 'detailedFindings', label: 'Detailed Findings', desc: 'All security findings' },
                  { key: 'complianceStatus', label: 'Compliance Status', desc: 'Control pass/fail status' },
                  { key: 'recommendations', label: 'Recommendations', desc: 'Remediation guidance' },
                ].map((item) => (
                  <label
                    key={item.key}
                    className={`flex items-start gap-3 p-3 border rounded-lg cursor-pointer transition-colors ${
                      exportOptions[item.key as keyof ExportOptions]
                        ? 'border-primary/50 bg-primary/5'
                        : 'border-border hover:border-primary/30'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={exportOptions[item.key as keyof ExportOptions]}
                      onChange={(e) => setExportOptions({
                        ...exportOptions,
                        [item.key]: e.target.checked
                      })}
                      className="mt-0.5 rounded border-primary text-primary focus:ring-primary"
                    />
                    <div>
                      <span className="text-sm font-medium">{item.label}</span>
                      <p className="text-xs text-muted-foreground">{item.desc}</p>
                    </div>
                  </label>
                ))}
              </div>

              {/* Export Format Buttons */}
              <div className="space-y-3 pt-2">
                <p className="text-sm font-medium">Download Format:</p>

                {/* Primary Export Options */}
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    onClick={handleExportJson}
                    disabled={isExporting}
                    className="h-auto py-3 flex flex-col items-center gap-1"
                  >
                    {isExporting ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileText className="h-5 w-5" />}
                    <span className="font-medium">JSON Report</span>
                    <span className="text-xs opacity-80">Structured data format</span>
                  </Button>

                  <Button
                    onClick={handleExportPdf}
                    disabled={isExporting}
                    variant="default"
                    className="h-auto py-3 flex flex-col items-center gap-1 bg-red-600 hover:bg-red-700"
                  >
                    {isExporting ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileText className="h-5 w-5" />}
                    <span className="font-medium">PDF Report</span>
                    <span className="text-xs opacity-80">Professional document</span>
                  </Button>
                </div>

                {/* ZIP Bundle Options */}
                <div className="pt-2 border-t">
                  <p className="text-xs text-muted-foreground mb-2">Download as ZIP bundle:</p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleExportZip('json')}
                      disabled={isExporting}
                    >
                      {isExporting ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Download className="h-3 w-3 mr-1" />}
                      JSON Bundle
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleExportZip('pdf')}
                      disabled={isExporting}
                    >
                      {isExporting ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Download className="h-3 w-3 mr-1" />}
                      PDF Bundle
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleExportZip('both')}
                      disabled={isExporting}
                    >
                      {isExporting ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Download className="h-3 w-3 mr-1" />}
                      Complete Bundle
                    </Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Share */}
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Share2 className="h-5 w-5" />
                <h4 className="font-semibold">Share Assessment</h4>
              </div>
              <p className="text-sm text-muted-foreground">
                Generate a secure link to share this assessment
              </p>
              <div className="flex gap-3 items-center">
                <Select value={String(shareExpiry)} onValueChange={(v) => setShareExpiry(Number(v))}>
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 day</SelectItem>
                    <SelectItem value="7">7 days</SelectItem>
                    <SelectItem value="30">30 days</SelectItem>
                  </SelectContent>
                </Select>
                <Button onClick={generateShareLink}>Generate Share Link</Button>
              </div>
              {shareLink && (
                <div className="flex items-center gap-2 p-3 bg-muted rounded-md">
                  <code className="text-xs flex-1 truncate">{OSCAL_BASE_URL}{shareLink}</code>
                  <Button variant="ghost" size="sm" onClick={copyShareLink}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* POA&M List - Filtered for current artifact */}
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-5 w-5" />
                  <div>
                    <h4 className="font-semibold">Plan of Action & Milestones</h4>
                    <p className="text-xs text-muted-foreground">For this artifact only</p>
                  </div>
                </div>
                <Badge variant="outline">{poamList.length} {poamList.length === 1 ? 'item' : 'items'}</Badge>
              </div>

              {poamList.length === 0 ? (
                <div className="text-center py-6 text-muted-foreground">
                  <ClipboardList className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No POA&M items for this artifact</p>
                  <p className="text-xs">Create POA&M items from findings to track remediation</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {poamList.map((item) => {
                    const colors = getSeverityColor(item.severity);
                    return (
                      <div
                        key={item.id}
                        className={`p-4 border rounded-lg ${colors.border} border-l-4 space-y-3`}
                      >
                        {/* Header */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              {getSeverityIcon(item.severity)}
                              <Badge variant={colors.badge} className="uppercase text-[10px]">
                                {item.severity}
                              </Badge>
                              <Badge
                                variant={item.status === 'closed' ? 'outline' : item.status === 'in_progress' ? 'secondary' : 'destructive'}
                                className="text-[10px]"
                              >
                                {item.status.replace('_', ' ')}
                              </Badge>
                            </div>
                            <p className="text-sm font-medium line-clamp-2">{item.title}</p>
                          </div>
                          <Button variant="ghost" size="sm" onClick={() => openPoamDetail(item.id)}>
                            <ExternalLink className="h-3 w-3" />
                          </Button>
                        </div>

                        {/* Progress Bar */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-muted-foreground">Progress</span>
                            <span className="font-medium">{item.completion_percentage}%</span>
                          </div>
                          <Progress value={item.completion_percentage} className="h-2" />
                        </div>

                        {/* Quick Progress Buttons */}
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">Quick update:</span>
                          <div className="flex gap-1">
                            {[0, 25, 50, 75, 100].map((pct) => (
                              <Button
                                key={pct}
                                variant={item.completion_percentage === pct ? 'default' : 'outline'}
                                size="sm"
                                className="h-6 px-2 text-xs"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  quickUpdateProgress(item.id, pct);
                                }}
                              >
                                {pct}%
                              </Button>
                            ))}
                          </div>
                        </div>

                        {/* Due Date */}
                        {item.due_date && (
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Calendar className="h-3 w-3" />
                            Due: {new Date(item.due_date).toLocaleDateString()}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* POA&M Creation Modal */}
      <Dialog open={poamModalOpen} onOpenChange={setPoamModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Plan of Action & Milestones</DialogTitle>
            <DialogDescription>
              {selectedFinding && (
                <span className="flex items-center gap-2 mt-2">
                  Finding: {selectedFinding.control_id}
                  <Badge variant={getSeverityColor(selectedFinding.severity).badge}>
                    {selectedFinding.severity}
                  </Badge>
                </span>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Title *</label>
              <Input
                value={poamFormData.title}
                onChange={(e) => setPoamFormData({ ...poamFormData, title: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Description *</label>
              <Textarea
                value={poamFormData.description}
                onChange={(e) => setPoamFormData({ ...poamFormData, description: e.target.value })}
                rows={3}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Severity *</label>
                <Select
                  value={poamFormData.severity}
                  onValueChange={(v) => setPoamFormData({ ...poamFormData, severity: v as any })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Risk Level *</label>
                <Select
                  value={poamFormData.risk_level}
                  onValueChange={(v) => setPoamFormData({ ...poamFormData, risk_level: v as any })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Remediation Plan</label>
              <Textarea
                value={poamFormData.remediation_plan}
                onChange={(e) => setPoamFormData({ ...poamFormData, remediation_plan: e.target.value })}
                rows={4}
                placeholder="Describe the steps to remediate this finding..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setPoamModalOpen(false)}>Cancel</Button>
            <Button onClick={createPoam}>Create POA&M</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* POA&M Detail Modal */}
      <Dialog open={poamDetailOpen} onOpenChange={setPoamDetailOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedPoam && getSeverityIcon(selectedPoam.severity)}
              POA&M Details
            </DialogTitle>
            <DialogDescription>
              {selectedPoam?.title}
            </DialogDescription>
          </DialogHeader>

          {selectedPoam && (
            <div className="space-y-6">
              {/* Status & Progress Section */}
              <Card className="bg-muted/30">
                <CardContent className="p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge variant={getSeverityColor(selectedPoam.severity).badge} className="uppercase">
                        {selectedPoam.severity}
                      </Badge>
                      <Badge
                        variant={selectedPoam.status === 'closed' ? 'outline' : selectedPoam.status === 'in_progress' ? 'secondary' : 'destructive'}
                      >
                        {selectedPoam.status.replace('_', ' ')}
                      </Badge>
                    </div>
                    <span className="text-2xl font-bold">{selectedPoam.completion_percentage}%</span>
                  </div>

                  <Progress value={selectedPoam.completion_percentage} className="h-3" />

                  {/* Quick Progress Buttons */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-muted-foreground">Quick update:</span>
                    {[0, 25, 50, 75, 100].map((pct) => (
                      <Button
                        key={pct}
                        variant={selectedPoam.completion_percentage === pct ? 'default' : 'outline'}
                        size="sm"
                        className="h-7 px-3"
                        onClick={() => quickUpdateProgress(selectedPoam.id, pct)}
                      >
                        {pct}%
                      </Button>
                    ))}
                  </div>

                  {/* Status Selector */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Status:</span>
                    <Select
                      value={selectedPoam.status}
                      onValueChange={(v) => updatePoamStatus(selectedPoam.id, v as any, selectedPoam.completion_percentage)}
                    >
                      <SelectTrigger className="w-40 h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="in_progress">In Progress</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>

              {/* Details Grid */}
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="space-y-1">
                  <span className="text-muted-foreground text-xs">POA&M ID</span>
                  <p className="font-mono text-xs bg-muted px-2 py-1 rounded">{selectedPoam.id}</p>
                </div>
                <div className="space-y-1">
                  <span className="text-muted-foreground text-xs">Finding ID</span>
                  <p className="font-mono text-xs bg-muted px-2 py-1 rounded">{selectedPoam.finding_id || 'N/A'}</p>
                </div>
                <div className="space-y-1">
                  <span className="text-muted-foreground text-xs">Created</span>
                  <p>{new Date(selectedPoam.created_at).toLocaleDateString()} at {new Date(selectedPoam.created_at).toLocaleTimeString()}</p>
                </div>
                <div className="space-y-1">
                  <span className="text-muted-foreground text-xs">Due Date</span>
                  <p className={selectedPoam.due_date ? '' : 'text-muted-foreground'}>
                    {selectedPoam.due_date ? new Date(selectedPoam.due_date).toLocaleDateString() : 'Not set'}
                  </p>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-2">
                <h5 className="font-medium text-sm">Description</h5>
                <div className="p-3 bg-muted/50 rounded-md">
                  <p className="text-sm">{selectedPoam.description}</p>
                </div>
              </div>

              {/* Remediation Plan */}
              <div className="space-y-2">
                <h5 className="font-medium text-sm flex items-center gap-2">
                  <ClipboardList className="h-4 w-4" />
                  Remediation Plan
                </h5>
                <div className="p-3 bg-muted/50 rounded-md">
                  <p className="text-sm whitespace-pre-wrap">
                    {selectedPoam.remediation_plan || 'No remediation plan specified.'}
                  </p>
                </div>
              </div>

              {/* History */}
              {selectedPoam.history && selectedPoam.history.length > 0 && (
                <div className="space-y-2">
                  <h5 className="font-medium text-sm flex items-center gap-2">
                    <History className="h-4 w-4" />
                    Activity History ({selectedPoam.history.length} events)
                  </h5>
                  <div className="border rounded-md divide-y max-h-48 overflow-y-auto">
                    {selectedPoam.history.map((item, idx) => (
                      <div key={idx} className="flex items-start gap-3 p-3 text-sm">
                        <div className={`w-2 h-2 rounded-full mt-1.5 ${
                          item.action === 'created' ? 'bg-green-500' :
                          item.action === 'status_updated' ? 'bg-blue-500' :
                          'bg-primary'
                        }`} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm">{item.details}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant="outline" className="text-[10px]">{item.action.replace('_', ' ')}</Badge>
                            <span className="text-xs text-muted-foreground">
                              {new Date(item.timestamp).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPoamDetailOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default OscalAssessmentPanel;
