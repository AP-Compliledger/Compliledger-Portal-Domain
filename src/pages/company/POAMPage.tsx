import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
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

interface POAMItem {
  id: string;
  controlId: string;
  finding: string;
  risk: 'low' | 'moderate' | 'high';
  milestone: string;
  targetDate: string;
  status: 'open' | 'in_progress' | 'complete';
}

const SAMPLE_POAM_ITEMS: POAMItem[] = [
  {
    id: '1',
    controlId: 'AC-2',
    finding: 'Account management procedures need documentation updates',
    risk: 'moderate',
    milestone: 'Update account management SOP',
    targetDate: '2026-02-15',
    status: 'open',
  },
  {
    id: '2',
    controlId: 'AU-6',
    finding: 'Audit log review frequency below requirement',
    risk: 'high',
    milestone: 'Implement automated log analysis',
    targetDate: '2026-02-28',
    status: 'in_progress',
  },
  {
    id: '3',
    controlId: 'CM-6',
    finding: 'Configuration baseline needs update',
    risk: 'low',
    milestone: 'Update configuration baseline documentation',
    targetDate: '2026-03-15',
    status: 'open',
  },
  {
    id: '4',
    controlId: 'IA-5',
    finding: 'Password complexity requirements need enforcement',
    risk: 'high',
    milestone: 'Deploy password policy enforcement',
    targetDate: '2026-02-01',
    status: 'in_progress',
  },
  {
    id: '5',
    controlId: 'SC-8',
    finding: 'Transmission confidentiality gaps identified',
    risk: 'moderate',
    milestone: 'Enable TLS 1.3 on all endpoints',
    targetDate: '2026-02-20',
    status: 'open',
  },
];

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
  const [storedArtifacts, setStoredArtifacts] = useState<{ ssp_id?: string; sar_id?: string } | null>(null);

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
          setPoamItems(SAMPLE_POAM_ITEMS);
        }
      }
    }
  }, [id]);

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
      setPoamItems(SAMPLE_POAM_ITEMS);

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
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <Link to="/company/systems" className="text-muted-foreground hover:text-foreground">
          Systems
        </Link>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
        <Link to={`/company/systems/${id}`} className="text-muted-foreground hover:text-foreground">
          {system?.name || 'System'}
        </Link>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
        <span className="font-medium">POA&M</span>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ListChecks className="h-6 w-6" />
            Plan of Action & Milestones
          </h1>
          <p className="text-muted-foreground mt-1">
            Track remediation activities for {system?.name}
          </p>
        </div>
        {poamId && (
          <Badge variant="default" className="text-sm bg-green-600">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            POA&M Generated
          </Badge>
        )}
      </div>

      {/* Generate POA&M or Show Items */}
      {!poamId ? (
        <Card>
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
          <Card className="border-green-200 bg-green-50/50">
            <CardContent className="pt-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                <div className="flex-1">
                  <p className="font-medium text-green-900">POA&M Document Generated</p>
                  <p className="text-sm text-green-700">
                    Artifact ID: <code className="bg-green-100 px-1 rounded">{poamId.substring(0, 20)}...</code>
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownloadArtifact(poamId, 'poam')}
                  className="text-green-700 border-green-300 hover:bg-green-100"
                >
                  <Download className="h-4 w-4 mr-1" />
                  Download
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Summary Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-4 text-center">
                <p className="text-3xl font-bold">{poamItems.length}</p>
                <p className="text-sm text-muted-foreground">Total Items</p>
              </CardContent>
            </Card>
            <Card className="border-red-200">
              <CardContent className="pt-4 text-center">
                <p className="text-3xl font-bold text-red-600">
                  {poamItems.filter(i => i.risk === 'high').length}
                </p>
                <p className="text-sm text-red-700">High Risk</p>
              </CardContent>
            </Card>
            <Card className="border-amber-200">
              <CardContent className="pt-4 text-center">
                <p className="text-3xl font-bold text-amber-600">
                  {poamItems.filter(i => i.risk === 'moderate').length}
                </p>
                <p className="text-sm text-amber-700">Moderate Risk</p>
              </CardContent>
            </Card>
            <Card className="border-blue-200">
              <CardContent className="pt-4 text-center">
                <p className="text-3xl font-bold text-blue-600">
                  {poamItems.filter(i => i.status === 'in_progress').length}
                </p>
                <p className="text-sm text-blue-700">In Progress</p>
              </CardContent>
            </Card>
          </div>

          {/* POA&M Items Table */}
          <Card>
            <CardHeader>
              <CardTitle>POA&M Items</CardTitle>
              <CardDescription>Remediation tasks and milestones</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {poamItems.map(item => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono">{item.controlId}</Badge>
                        {getRiskBadge(item.risk)}
                        {getStatusBadge(item.status)}
                      </div>
                      <p className="font-medium">{item.finding}</p>
                      <p className="text-sm text-muted-foreground">
                        <strong>Milestone:</strong> {item.milestone}
                      </p>
                    </div>
                    <div className="text-right text-sm text-muted-foreground flex items-center gap-1">
                      <Calendar className="h-4 w-4" />
                      {item.targetDate}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Actions */}
      <div className="flex justify-between pt-4">
        <Button variant="outline" onClick={() => navigate(`/company/systems/${id}/assess`)}>
          ← Back to Assessment
        </Button>
        {poamId && (
          <Button onClick={() => navigate(`/company/systems/${id}/authorize`)}>
            Proceed to Authorization →
          </Button>
        )}
      </div>
    </div>
  );
};

export default POAMPage;
