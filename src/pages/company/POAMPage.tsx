import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ListChecks,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileText,
  Calendar,
  AlertTriangle,
  Clock,
  Download,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { useSystem, useGatesStatus, useBaseline } from '@/hooks/useSystems';
import { rmfSystemsApi } from '@/api';
import { Skeleton } from '@/components/ui/skeleton';
import { parseApiError } from '@/lib/api-error';
import { OscalArtifactViewerDialog } from '@/components/rmf/OscalArtifactViewerDialog';
import { getCachedOscalJson, setCachedOscalJson } from '@/lib/oscal-artifact-cache';
import { generateOscalArtifactPDF } from '@/lib/oscal-pdf-generator';
import WorkflowPageHeader from '@/components/company/WorkflowPageHeader';

interface POAMItem {
  id: string;
  controlId: string;
  finding: string;
  risk: 'low' | 'moderate' | 'high';
  milestone: string;
  targetDate: string;
  status: 'open' | 'in_progress' | 'complete';
}

const parsePoamItemsFromOscal = (oscalJson: any): POAMItem[] => {
  const poam = oscalJson?.['plan-of-action-and-milestones'];
  const items = poam?.['poam-items'];
  if (!Array.isArray(items)) return [];

  return items.map((it: any, idx: number) => {
    const id = String(it?.uuid || it?.id || idx);

    const props = Array.isArray(it?.props) ? it.props : [];
    const propMap = new Map<string, string>();
    props.forEach((p: any) => {
      const k = String(p?.name || '');
      const v = String(p?.value || '');
      if (k) propMap.set(k, v);
    });

    const controlId = propMap.get('control-id') || 'UNKNOWN';
    const finding = String(it?.description || it?.['description'] || it?.title || it?.['title'] || 'No description provided by backend');

    const rawRisk = String(propMap.get('severity') || '').toLowerCase();
    const risk: POAMItem['risk'] = rawRisk.includes('high') ? 'high' : rawRisk.includes('medium') || rawRisk.includes('moderate') ? 'moderate' : 'low';

    const milestones = Array.isArray(it?.milestones) ? it.milestones : [];
    const firstMilestone = milestones[0];
    const milestone = String(firstMilestone?.title || '');
    const targetDate = String(firstMilestone?.schedule?.['task-date'] || firstMilestone?.schedule?.task_date || '');

    const rawStatus = String(propMap.get('status') || '').toLowerCase();
    const status: POAMItem['status'] = rawStatus.includes('progress') ? 'in_progress' : rawStatus.includes('complete') ? 'complete' : 'open';

    return {
      id,
      controlId,
      finding,
      risk,
      milestone,
      targetDate,
      status,
    };
  });
};

const POAMPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const { data: system, isLoading: loadingSystem } = useSystem(id || '');
  const { data: gatesData } = useGatesStatus(id || '');
  const { data: baseline } = useBaseline(id || '');

  const [isGenerating, setIsGenerating] = useState(false);
  const [poamId, setPoamId] = useState<string | null>(null);
  const [poamItems, setPoamItems] = useState<POAMItem[]>([]);
  const [poamLoadError, setPoamLoadError] = useState<string | null>(null);
  const [storedArtifacts, setStoredArtifacts] = useState<{ ssp_id?: string; sar_id?: string } | null>(null);
  const [poamJson, setPoamJson] = useState<Record<string, unknown> | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const gates = gatesData?.gates;
  const baselineLocked = gates?.baseline?.status === 'passed' || gates?.baseline?.locked === true;

  // Load stored artifact IDs
  useEffect(() => {
    if (id) {
      const stored = localStorage.getItem(`system_${id}_artifacts`);
      if (stored) {
        const parsed = JSON.parse(stored);
        setStoredArtifacts(parsed);
        if (parsed.poam_id) {
          setPoamId(parsed.poam_id);
        }
      }
    }
  }, [id]);

  useEffect(() => {
    const loadPoam = async () => {
      if (!poamId) return;
      setPoamLoadError(null);

      const cached = getCachedOscalJson(poamId);
      if (cached) {
        setPoamJson(cached);
        const items = parsePoamItemsFromOscal(cached);
        setPoamItems(items);
        if (items.length === 0) {
          setPoamLoadError('Backend returned a POA&M artifact, but it contains 0 poam-items.');
        }
        return;
      }

      try {
        const artifact = await rmfSystemsApi.getArtifact(poamId);
        const json = (artifact.oscal_json as Record<string, unknown>) || (artifact as unknown as Record<string, unknown>);
        setPoamJson(json);
        setCachedOscalJson(poamId, json);
        const items = parsePoamItemsFromOscal(json);
        setPoamItems(items);
        if (items.length === 0) {
          setPoamLoadError('Backend returned a POA&M artifact, but it contains 0 poam-items.');
        }
      } catch (error: unknown) {
        setPoamItems([]);
        setPoamJson(null);
        setPoamLoadError(parseApiError(error));
      }
    };

    loadPoam();
  }, [poamId]);

  const hasRequiredArtifacts = storedArtifacts?.ssp_id && storedArtifacts?.sar_id;

  const handleDownloadArtifact = async (artifactId: string, artifactType: string) => {
    try {
      const artifact = await rmfSystemsApi.getArtifact(artifactId);
      const blob = new Blob([JSON.stringify(artifact, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${artifactType}-${artifactId.substring(0, 8)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({
        title: 'Download Started',
        description: `${artifactType.toUpperCase()} artifact downloaded successfully.`,
      });
    } catch (error: unknown) {
      toast({
        title: 'Download Failed',
        description: parseApiError(error),
        variant: 'destructive',
      });
    }
  };

  const downloadPoamJson = async () => {
    if (!poamId) return;
    try {
      const json = poamJson || getCachedOscalJson(poamId) || (await rmfSystemsApi.getArtifact(poamId)).oscal_json;
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `poam-${poamId.substring(0, 8)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({
        title: 'Download Started',
        description: 'POA&M downloaded as JSON.',
      });
    } catch (error: unknown) {
      toast({
        title: 'Download Failed',
        description: parseApiError(error),
        variant: 'destructive',
      });
    }
  };

  const downloadPoamPdf = async () => {
    if (!poamId) return;
    setIsDownloadingPdf(true);
    try {
      let json = poamJson || getCachedOscalJson(poamId);
      if (!json) {
        const artifact = await rmfSystemsApi.getArtifact(poamId);
        json = (artifact.oscal_json as Record<string, unknown>) || (artifact as unknown as Record<string, unknown>);
        setPoamJson(json);
        setCachedOscalJson(poamId, json);
      }

      await generateOscalArtifactPDF(
        {
          title: 'Plan of Action & Milestones (POA&M)',
          artifactLabel: 'POA&M',
          artifactId: poamId,
          systemName: system?.name || undefined,
          oscalJson: json,
        },
        'download'
      );

      toast({
        title: 'Download Started',
        description: 'POA&M downloaded as PDF.',
      });
    } catch (error: unknown) {
      toast({
        title: 'PDF Download Failed',
        description: parseApiError(error),
        variant: 'destructive',
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const generatePOAM = async () => {
    if (!id || !storedArtifacts?.ssp_id || !storedArtifacts?.sar_id) return;

    setIsGenerating(true);

    // Get baseline level from baseline data or default to MODERATE
    const baselineLevel = baseline?.baseline || 'MODERATE';

    try {
      const result = await rmfSystemsApi.generatePOAM(id, {
        sar_id: storedArtifacts.sar_id,
        ssp_id: storedArtifacts.ssp_id,
        baseline: baselineLevel.toUpperCase(),
      });

      setPoamId(result.artifact_id);
      setPoamItems([]);

      // Store POA&M ID
      localStorage.setItem(`system_${id}_artifacts`, JSON.stringify({
        ...storedArtifacts,
        poam_id: result.artifact_id,
      }));

      toast({
        title: 'POA&M Generated ✓',
        description: 'Plan of Action & Milestones created successfully.',
      });
    } catch (error: unknown) {
      toast({
        title: 'POA&M Generation Failed',
        description: parseApiError(error),
        variant: 'destructive',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  useEffect(() => {
    if (!id) return;
    if (!baselineLocked) return;
    if (!hasRequiredArtifacts) return;
    if (poamId) return;
    if (isGenerating) return;

    const attemptedKey = `system_${id}_poam_autogen_attempted`;
    if (localStorage.getItem(attemptedKey)) return;

    try {
      localStorage.setItem(attemptedKey, 'true');
    } catch {
    }

    generatePOAM();
  }, [id, baselineLocked, hasRequiredArtifacts, poamId, isGenerating]);

  const getRiskBadge = (risk: string) => {
    switch (risk) {
      case 'high':
        return <Badge variant="destructive">High Risk</Badge>;
      case 'moderate':
        return <Badge variant="secondary" className="bg-amber-100 text-amber-800">Moderate</Badge>;
      case 'low':
        return <Badge variant="outline">Low</Badge>;
      default:
        return <Badge variant="outline">{risk}</Badge>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'complete':
        return <Badge className="bg-green-100 text-green-800"><CheckCircle2 className="h-3 w-3 mr-1" />Complete</Badge>;
      case 'in_progress':
        return <Badge className="bg-blue-100 text-blue-800"><Clock className="h-3 w-3 mr-1" />In Progress</Badge>;
      case 'open':
        return <Badge variant="outline"><AlertCircle className="h-3 w-3 mr-1" />Open</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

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
            Baseline must be locked before generating POA&M.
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
            Assessment must be completed and SAR generated before creating POA&M.
            <Link to={`/company/systems/${id}/assess`} className="ml-2 underline">
              Go to Assessment →
            </Link>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <WorkflowPageHeader
        systemHref={`/company/systems/${id}`}
        systemName={system?.name || 'System'}
        stepLabel="POA&M"
        eyebrow="RMF gate 6"
        title="Plan of action & milestones"
        description={`Review remediation items, milestones, and document status for ${system?.name}.`}
        icon={ListChecks}
        summaryItems={[
          {
            label: 'Document',
            value: poamId ? 'Generated' : 'Pending',
            detail: poamId ? 'The OSCAL POA&M artifact is available.' : 'Generate the POA&M after assessment is complete.',
          },
          {
            label: 'Items',
            value: poamItems.length,
            detail: poamLoadError ? 'Item loading failed.' : 'Open remediation items parsed from the artifact.',
          },
          {
            label: 'High risk',
            value: poamItems.filter(i => i.risk === 'high').length,
            detail: 'High-severity findings requiring prioritized attention.',
          },
        ]}
      />

      {/* Generate POA&M or Show Items */}
      {!poamId ? (
        <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Generate POA&M Document
            </CardTitle>
            <CardDescription>
              Create a Plan of Action & Milestones based on assessment findings
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                The POA&M will document all findings from the Security Assessment Report (SAR)
                and track remediation milestones for each control deficiency.
              </AlertDescription>
            </Alert>
            <Button
              onClick={generatePOAM}
              disabled={isGenerating}
              className="w-full"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generating POA&M...
                </>
              ) : (
                <>
                  <FileText className="h-4 w-4 mr-2" />
                  Generate POA&M
                </>
              )}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* POA&M Artifact Info */}
          <Card className="border-green-500/20 bg-green-500/5">
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                <div className="flex-1">
                  <p className="font-medium text-green-900">POA&M Document Generated</p>
                  <p className="text-sm text-green-700">
                    Artifact ID: <code className="bg-green-100 px-1 rounded">{poamId.substring(0, 20)}...</code>
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setViewerOpen(true)}
                    className="text-green-700 border-green-300 hover:bg-green-100"
                  >
                    View
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={downloadPoamJson}
                    className="text-green-700 border-green-300 hover:bg-green-100"
                  >
                    <Download className="h-4 w-4 mr-1" />
                    JSON
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={downloadPoamPdf}
                    disabled={isDownloadingPdf}
                    className="text-green-700 border-green-300 hover:bg-green-100"
                  >
                    <Download className="h-4 w-4 mr-1" />
                    {isDownloadingPdf ? 'PDF...' : 'PDF'}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Summary Stats */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
              <CardContent className="pt-4 text-center">
                <p className="text-3xl font-bold">{poamItems.length}</p>
                <p className="text-sm text-muted-foreground">Total Items</p>
              </CardContent>
            </Card>
            <Card className="border-red-500/20 bg-red-500/5">
              <CardContent className="pt-4 text-center">
                <p className="text-3xl font-bold text-red-600">
                  {poamItems.filter(i => i.risk === 'high').length}
                </p>
                <p className="text-sm text-red-700">High Risk</p>
              </CardContent>
            </Card>
            <Card className="border-amber-500/20 bg-amber-500/5">
              <CardContent className="pt-4 text-center">
                <p className="text-3xl font-bold text-amber-600">
                  {poamItems.filter(i => i.risk === 'moderate').length}
                </p>
                <p className="text-sm text-amber-700">Moderate Risk</p>
              </CardContent>
            </Card>
            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="pt-4 text-center">
                <p className="text-3xl font-bold text-blue-600">
                  {poamItems.filter(i => i.status === 'in_progress').length}
                </p>
                <p className="text-sm text-blue-700">In Progress</p>
              </CardContent>
            </Card>
          </div>

          {/* POA&M Items Table */}
          <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
            <CardHeader>
              <CardTitle>POA&M Items</CardTitle>
              <CardDescription>Remediation tasks and milestones</CardDescription>
            </CardHeader>
            <CardContent>
              {poamLoadError && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    Failed to load POA&M items: {poamLoadError}
                  </AlertDescription>
                </Alert>
              )}

              {!poamLoadError && poamItems.length === 0 && (
                <div className="text-sm text-muted-foreground">
                  No POA&M items returned by backend.
                </div>
              )}

              {poamItems.length > 0 && (
                <div className="space-y-4">
                  {poamItems.map(item => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between rounded-2xl border border-border/60 bg-background/25 p-4 transition-colors hover:bg-muted/30"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="font-mono">{item.controlId}</Badge>
                          {getRiskBadge(item.risk)}
                          {getStatusBadge(item.status)}
                        </div>
                        <p className="font-medium">{item.finding}</p>
                        {item.milestone && (
                          <p className="text-sm text-muted-foreground">
                            <strong>Milestone:</strong> {item.milestone}
                          </p>
                        )}
                      </div>
                      {item.targetDate && (
                        <div className="text-right text-sm text-muted-foreground flex items-center gap-1">
                          <Calendar className="h-4 w-4" />
                          {item.targetDate}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Actions */}
      <div className="flex justify-between pt-4">
        <Button variant="outline" className="border-border/70 bg-background/30" onClick={() => navigate(`/company/systems/${id}/assess`)}>
          ← Back to Assessment
        </Button>
        {poamId && (
          <Button onClick={() => navigate(`/company/systems/${id}/authorize`)}>
            Proceed to Authorization →
          </Button>
        )}
      </div>

      <OscalArtifactViewerDialog
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        artifactId={poamId}
        title="Plan of Action & Milestones (POA&M)"
      />
    </div>
  );
};

export default POAMPage;
