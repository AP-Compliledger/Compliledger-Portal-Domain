import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ClipboardCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Play,
  FileText,
  BarChart3,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { useSystem, useGatesStatus } from '@/hooks/useSystems';
import { rmfSystemsApi } from '@/api';
import { Skeleton } from '@/components/ui/skeleton';
import { parseApiError } from '@/lib/api-error';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { OscalArtifactViewerDialog } from '@/components/rmf/OscalArtifactViewerDialog';
import { getCachedOscalJson, setCachedOscalJson } from '@/lib/oscal-artifact-cache';
import { generateOscalArtifactPDF } from '@/lib/oscal-pdf-generator';
import WorkflowPageHeader from '@/components/company/WorkflowPageHeader';

interface AssessmentResult {
  assessmentId: string;
  status: 'pending' | 'running' | 'complete' | 'failed';
  totalControls?: number;
  passedControls?: number;
  failedControls?: number;
  passRate?: number;
  findings?: number;
  sarId?: string;
}

const EVIDENCE_SOURCES = [
  { id: 'sbom', label: 'SBOM (Software Bill of Materials)', description: 'Analyze software dependencies' },
  { id: 'github', label: 'GitHub Repository', description: 'Scan code repositories for compliance' },
  { id: 'iac', label: 'Infrastructure as Code', description: 'Terraform, CloudFormation configs' },
  { id: 'policies', label: 'Policy Documents', description: 'Rego/OPA policy files' },
  { id: 'siem', label: 'SIEM / Logs', description: 'Ingest runtime/security events for evidence' },
];

const AssessmentPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const { data: system, isLoading: loadingSystem } = useSystem(id || '');
  const { data: gatesData } = useGatesStatus(id || '');

  const [availableSources, setAvailableSources] = useState<string[]>(['sbom', 'github', 'iac', 'policies', 'siem']);
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [assessmentResult, setAssessmentResult] = useState<AssessmentResult | null>(null);
  const [isGeneratingSAR, setIsGeneratingSAR] = useState(false);
  const [storedArtifacts, setStoredArtifacts] = useState<{ ssp_id?: string; sap_id?: string } | null>(null);
  const [evidenceLoadError, setEvidenceLoadError] = useState<string | null>(null);
  const [isDownloadingSar, setIsDownloadingSar] = useState(false);
  const [sarViewerOpen, setSarViewerOpen] = useState(false);
  const [isDownloadingSarPdf, setIsDownloadingSarPdf] = useState(false);

  const gates = gatesData?.gates;
  const baselineLocked = gates?.baseline?.status === 'passed' || gates?.baseline?.locked === true;

  // Load stored artifact IDs
  useEffect(() => {
    if (id) {
      const stored = localStorage.getItem(`system_${id}_artifacts`);
      if (stored) {
        setStoredArtifacts(JSON.parse(stored));
      }

      try {
        const summaryRaw = localStorage.getItem(`system_${id}_assessment_summary`);
        if (summaryRaw) {
          const parsed = JSON.parse(summaryRaw);
          const next: AssessmentResult = {
            assessmentId: String(parsed?.assessmentId || parsed?.assessment_id || ''),
            status: (parsed?.status as AssessmentResult['status']) || 'complete',
            totalControls: typeof parsed?.totalControls === 'number' ? parsed.totalControls : undefined,
            passedControls: typeof parsed?.passedControls === 'number' ? parsed.passedControls : undefined,
            failedControls: typeof parsed?.failedControls === 'number' ? parsed.failedControls : undefined,
            passRate: typeof parsed?.passRate === 'number' ? parsed.passRate : undefined,
            findings: typeof parsed?.findings === 'number' ? parsed.findings : undefined,
            sarId: typeof parsed?.sarId === 'string' ? parsed.sarId : undefined,
          };
          if (next.assessmentId) {
            setAssessmentResult(next);
          }
        }
      } catch {
        // ignore
      }

      const ingested = localStorage.getItem(`system_${id}_ingested_artifacts`);
      if (ingested) {
        try {
          const parsed = JSON.parse(ingested);
          if (Array.isArray(parsed)) {
            const types = new Set<string>();
            parsed.forEach((a: any) => {
              const t = String(a?.type || '').toLowerCase();
              if (t) types.add(t);
            });

            // Map backend ingest types to assess evidence source ids
            const mapped = new Set<string>();
            if (types.has('sbom')) mapped.add('sbom');
            if (types.has('iac')) mapped.add('iac');
            if (types.has('policy_docs')) mapped.add('policies');
            if (types.has('siem_events') || types.has('siem')) mapped.add('siem');
            // github evidence is a connection, not necessarily in ingested list, keep if user wants

            const nextAvailable = Array.from(new Set(['github', ...Array.from(mapped)])).filter(Boolean);
            setAvailableSources(nextAvailable);
            setSelectedSources(nextAvailable);
          }
        } catch (e: any) {
          setEvidenceLoadError(e?.message || 'Failed to parse ingested artifacts from storage');
          setSelectedSources(['github']);
          setAvailableSources(['github']);
        }
      } else {
        // If we cannot detect ingestion, do not fabricate evidence. Allow user to choose.
        setSelectedSources(['github']);
        setAvailableSources(['github']);
      }
    }
  }, [id]);

  useEffect(() => {
    if (!id || !assessmentResult) return;
    try {
      localStorage.setItem(`system_${id}_assessment_summary`, JSON.stringify(assessmentResult));
    } catch {
      // ignore
    }
  }, [id, assessmentResult]);

  const hasRequiredArtifacts = storedArtifacts?.ssp_id && storedArtifacts?.sap_id;

  const toggleSource = (sourceId: string) => {
    setSelectedSources(prev =>
      prev.includes(sourceId)
        ? prev.filter(s => s !== sourceId)
        : [...prev, sourceId]
    );
  };

  const downloadSar = async () => {
    const sarId = assessmentResult?.sarId;
    if (!sarId) return;

    setIsDownloadingSar(true);
    try {
      const cached = getCachedOscalJson(sarId);
      const json = cached || (await rmfSystemsApi.getArtifact(sarId)).oscal_json;
      if (!cached) {
        setCachedOscalJson(sarId, json as Record<string, unknown>);
      }
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sar-${sarId.substring(0, 8)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      toast({
        title: 'SAR download failed',
        description: parseApiError(error),
        variant: 'destructive',
      });
    } finally {
      setIsDownloadingSar(false);
    }
  };

  useEffect(() => {
    if (!id) return;
    if (!baselineLocked) return;
    if (!hasRequiredArtifacts) return;
    if (!assessmentResult?.assessmentId) return;
    if (assessmentResult?.status !== 'complete') return;
    if (assessmentResult?.sarId) return;
    if (isGeneratingSAR) return;

    const attemptedKey = `system_${id}_sar_autogen_attempted`;
    if (localStorage.getItem(attemptedKey)) return;

    try {
      localStorage.setItem(attemptedKey, 'true');
    } catch {
    }

    generateSAR();
  }, [id, baselineLocked, hasRequiredArtifacts, assessmentResult, isGeneratingSAR]);

  const downloadSarPdf = async () => {
    const sarId = assessmentResult?.sarId;
    if (!sarId) return;

    setIsDownloadingSarPdf(true);
    try {
      let json = getCachedOscalJson(sarId);
      if (!json) {
        const artifact = await rmfSystemsApi.getArtifact(sarId);
        json = (artifact.oscal_json as Record<string, unknown>) || (artifact as unknown as Record<string, unknown>);
        setCachedOscalJson(sarId, json);
      }

      await generateOscalArtifactPDF(
        {
          title: 'Security Assessment Report (SAR)',
          artifactLabel: 'SAR',
          artifactId: sarId,
          systemName: system?.name || undefined,
          oscalJson: json,
        },
        'download'
      );
    } catch (error: unknown) {
      toast({
        title: 'SAR PDF download failed',
        description: parseApiError(error),
        variant: 'destructive',
      });
    } finally {
      setIsDownloadingSarPdf(false);
    }
  };

  const runAssessment = async () => {
    if (!id || !storedArtifacts?.sap_id) return;

    setIsRunning(true);
    setAssessmentResult({
      assessmentId: '',
      status: 'running',
      totalControls: undefined,
      passedControls: undefined,
      failedControls: undefined,
      passRate: undefined,
      findings: undefined,
    });

    try {
      const result = await rmfSystemsApi.runAssessment(id, {
        sap_id: storedArtifacts.sap_id,
        execution_mode: 'automated',
        evidence_sources: selectedSources,
      });

      const passRate = typeof result.pass_rate === 'number' ? result.pass_rate : undefined;
      const findingsCount = typeof result.findings_count === 'number' ? result.findings_count : undefined;
      const totalControls = typeof result.total_controls === 'number' ? result.total_controls : undefined;
      const passedControls = typeof result.passed_controls === 'number' ? result.passed_controls : undefined;
      const failedControls = typeof result.failed_controls === 'number' ? result.failed_controls : undefined;

      const backendStatus = String(result.status || '').toLowerCase();
      const status: AssessmentResult['status'] =
        backendStatus === 'completed' || backendStatus === 'complete'
          ? 'complete'
          : backendStatus === 'running'
            ? 'running'
            : backendStatus === 'failed'
              ? 'failed'
              : 'pending';

      setAssessmentResult({
        assessmentId: result.assessment_id,
        status,
        totalControls,
        passedControls,
        failedControls,
        passRate: typeof passRate === 'number' ? passRate * 100 : undefined,
        findings: findingsCount,
      });

      // Store assessment ID
      localStorage.setItem(`system_${id}_artifacts`, JSON.stringify({
        ...storedArtifacts,
        assessment_id: result.assessment_id,
      }));

      toast({
        title: 'Assessment Complete ✓',
        description: typeof passRate === 'number'
          ? `Pass rate: ${Math.round(passRate * 100)}%`
          : 'Assessment completed (backend did not provide pass rate)',
      });
    } catch (error: unknown) {
      setAssessmentResult(prev => prev ? { ...prev, status: 'failed' } : null);
      toast({
        title: 'Assessment Failed',
        description: parseApiError(error),
        variant: 'destructive',
      });
    } finally {
      setIsRunning(false);
    }
  };

  async function generateSAR() {
    if (!id || !assessmentResult?.assessmentId || !storedArtifacts) return;

    setIsGeneratingSAR(true);

    try {
      const sarResult = await rmfSystemsApi.generateSAR(id, {
        assessment_id: assessmentResult.assessmentId,
        ssp_id: storedArtifacts.ssp_id!,
        sap_id: storedArtifacts.sap_id!,
      });

      setAssessmentResult(prev => prev ? { ...prev, sarId: sarResult.artifact_id } : null);

      // Store SAR ID
      localStorage.setItem(`system_${id}_artifacts`, JSON.stringify({
        ...storedArtifacts,
        assessment_id: assessmentResult.assessmentId,
        sar_id: sarResult.artifact_id,
      }));

      toast({
        title: 'SAR Generated ✓',
        description: 'Security Assessment Report created successfully.',
      });
    } catch (error: unknown) {
      toast({
        title: 'SAR Generation Failed',
        description: parseApiError(error),
        variant: 'destructive',
      });
    } finally {
      setIsGeneratingSAR(false);
    }
  }

  if (loadingSystem) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!baselineLocked) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Baseline must be locked before running assessments.
            <Link to={`/company/systems/${id}/baseline`} className="ml-2 underline">
              Go to Baseline Selection →
            </Link>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (!hasRequiredArtifacts) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            OSCAL artifacts (SSP, SAP) must be generated before running assessments.
            <Link to={`/company/systems/${id}/oscal`} className="ml-2 underline">
              Go to OSCAL Hub →
            </Link>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const assessmentStatusLabel = assessmentResult?.status === 'complete'
    ? 'Completed'
    : assessmentResult?.status === 'running'
      ? 'Running'
      : assessmentResult?.status === 'failed'
        ? 'Failed'
        : 'Not started';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <WorkflowPageHeader
        systemHref={`/company/systems/${id}`}
        systemName={system?.name || 'System'}
        stepLabel="Assessment"
        eyebrow="RMF gate 5"
        title="Security assessment"
        description={`Run the automated assessment set and review the resulting control coverage for ${system?.name}.`}
        icon={ClipboardCheck}
        summaryItems={[
          {
            label: 'Evidence sources',
            value: selectedSources.length,
            detail: `${availableSources.length} source${availableSources.length !== 1 ? 's' : ''} available for this run.`,
          },
          {
            label: 'Assessment',
            value: assessmentStatusLabel,
            detail: assessmentResult?.status === 'complete' ? 'The latest run is available below.' : 'Run an assessment to generate results.',
          },
          {
            label: 'SAR',
            value: assessmentResult?.sarId ? 'Generated' : 'Pending',
            detail: assessmentResult?.sarId ? 'Security Assessment Report is ready.' : 'SAR becomes available after a successful run.',
          },
        ]}
      />

      {/* Evidence Sources Selection */}
      {!assessmentResult && (
        <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
          <CardHeader>
            <CardTitle>Evidence Sources</CardTitle>
            <CardDescription>Select the evidence sources to include in the assessment</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {evidenceLoadError && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  Could not determine ingested evidence sources: {evidenceLoadError}
                </AlertDescription>
              </Alert>
            )}

            {EVIDENCE_SOURCES.filter(s => availableSources.includes(s.id)).map(source => (
              <div key={source.id} className="flex items-start space-x-3">
                <Checkbox
                  id={source.id}
                  checked={selectedSources.includes(source.id)}
                  onCheckedChange={() => toggleSource(source.id)}
                />
                <div className="grid gap-1.5 leading-none">
                  <Label htmlFor={source.id} className="font-medium cursor-pointer">
                    {source.label}
                  </Label>
                  <p className="text-sm text-muted-foreground">{source.description}</p>
                </div>
              </div>
            ))}

            {EVIDENCE_SOURCES.filter(s => !availableSources.includes(s.id)).length > 0 && (
              <div className="text-sm text-muted-foreground">
                Some evidence sources are hidden because no ingested artifacts were detected for them.
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Assessment Results */}
      {assessmentResult && (
        <div className="space-y-4">
          {/* Summary Card */}
          <Card className={assessmentResult.status === 'complete' ? 'border-green-500/20 bg-green-500/5' : 'border-border/50 bg-gradient-to-br from-card to-card/70'}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Assessment Results
                </CardTitle>
                {assessmentResult.status === 'running' && (
                  <Badge variant="secondary">
                    <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                    Running...
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {assessmentResult.status === 'running' ? (
                <div className="space-y-4">
                  <Progress value={45} className="h-2" />
                  <p className="text-sm text-muted-foreground text-center">
                    Analyzing controls and evidence...
                  </p>
                </div>
              ) : assessmentResult.status === 'complete' ? (
                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  <div className="rounded-2xl border border-border/60 bg-background/25 p-4 text-center">
                    <p className="text-3xl font-bold">{assessmentResult.totalControls ?? '—'}</p>
                    <p className="text-sm text-muted-foreground">Total Controls</p>
                  </div>
                  <div className="rounded-2xl border border-green-500/20 bg-green-500/5 p-4 text-center">
                    <p className="text-3xl font-bold text-green-600">{assessmentResult.passedControls ?? '—'}</p>
                    <p className="text-sm text-green-700">Passed</p>
                  </div>
                  <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-4 text-center">
                    <p className="text-3xl font-bold text-red-600">{assessmentResult.failedControls ?? '—'}</p>
                    <p className="text-sm text-red-700">Failed</p>
                  </div>
                  <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 text-center">
                    <p className="text-3xl font-bold text-blue-600">
                      {typeof assessmentResult.passRate === 'number' ? `${Math.round(assessmentResult.passRate)}%` : '—'}
                    </p>
                    <p className="text-sm text-blue-700">Pass Rate</p>
                  </div>
                </div>
              ) : (
                <Alert variant="destructive">
                  <XCircle className="h-4 w-4" />
                  <AlertDescription>Assessment failed. Please try again.</AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          {/* Findings Summary */}
          {assessmentResult.status === 'complete' && assessmentResult.findings > 0 && (
            <Card className="border-amber-500/20 bg-amber-500/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-amber-800">
                  <AlertTriangle className="h-5 w-5" />
                  {assessmentResult.findings} Findings Identified
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-amber-700">
                  These findings will be documented in the Security Assessment Report (SAR)
                  and addressed in the Plan of Action & Milestones (POA&M).
                </p>
              </CardContent>
            </Card>
          )}

          {assessmentResult.status === 'complete' && (assessmentResult.findings === undefined) && (
            <Card className="border-amber-500/20 bg-amber-500/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-amber-800">
                  <AlertTriangle className="h-5 w-5" />
                  Findings count not provided
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-amber-700">
                  Backend did not provide `findings_count` for this assessment run.
                </p>
              </CardContent>
            </Card>
          )}

          {/* SAR Generation */}
          {assessmentResult.status === 'complete' && (
            <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5" />
                  Security Assessment Report (SAR)
                </CardTitle>
                <CardDescription>
                  Generate the official assessment report documenting findings
                </CardDescription>
              </CardHeader>
              <CardContent>
                {assessmentResult.sarId ? (
                  <div className="flex items-center gap-3 rounded-2xl border border-green-500/20 bg-green-500/5 p-4">
                    <CheckCircle2 className="h-5 w-5 text-green-600" />
                    <div>
                      <p className="font-medium text-green-800">SAR Generated Successfully</p>
                      <p className="text-sm text-green-700">
                        Artifact ID:{' '}
                        <button
                          type="button"
                          className="underline"
                          onClick={() => setSarViewerOpen(true)}
                        >
                          <code className="bg-green-100 px-1 rounded">{assessmentResult.sarId.substring(0, 20)}...</code>
                        </button>
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => setSarViewerOpen(true)}>
                      View
                    </Button>
                    <Button variant="outline" size="sm" onClick={downloadSar} disabled={isDownloadingSar}>
                      {isDownloadingSar ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Downloading...
                        </>
                      ) : (
                        'JSON'
                      )}
                    </Button>
                    <Button variant="outline" size="sm" onClick={downloadSarPdf} disabled={isDownloadingSarPdf}>
                      {isDownloadingSarPdf ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          PDF...
                        </>
                      ) : (
                        'PDF'
                      )}
                    </Button>
                  </div>
                ) : (
                  <Button
                    onClick={generateSAR}
                    disabled={isGeneratingSAR}
                    className="w-full"
                  >
                    {isGeneratingSAR ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Generating SAR...
                      </>
                    ) : (
                      <>
                        <FileText className="h-4 w-4 mr-2" />
                        Generate SAR
                      </>
                    )}
                  </Button>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex justify-between pt-4">
        <Button variant="outline" className="border-border/70 bg-background/30" onClick={() => navigate(`/company/systems/${id}/oscal`)}>
          ← Back to OSCAL Hub
        </Button>
        <div className="flex gap-3">
          {!assessmentResult && (
            <Button
              onClick={runAssessment}
              disabled={isRunning || selectedSources.length === 0}
              className="min-w-[180px]"
            >
              {isRunning ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Running...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 mr-2" />
                  Run Assessment
                </>
              )}
            </Button>
          )}
          {assessmentResult?.sarId && (
            <Button onClick={() => navigate(`/company/systems/${id}/poam`)}>
              Proceed to POA&M →
            </Button>
          )}
        </div>
      </div>

      <OscalArtifactViewerDialog
        open={sarViewerOpen}
        onOpenChange={setSarViewerOpen}
        artifactId={assessmentResult?.sarId || null}
        title="Security Assessment Report (SAR)"
      />
    </div>
  );
};

export default AssessmentPage;
