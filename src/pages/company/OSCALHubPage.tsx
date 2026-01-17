import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  FileText,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Shield,
  FileCode,
  ClipboardList,
  Lock,
  Download,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { useSystem, useGatesStatus, useBaseline } from '@/hooks/useSystems';
import { rmfSystemsApi } from '@/api';
import { Skeleton } from '@/components/ui/skeleton';
import { parseApiError } from '@/lib/api-error';

interface GeneratedArtifact {
  id: string;
  type: 'component-definition' | 'ssp' | 'sap';
  name: string;
  status: 'pending' | 'generating' | 'complete' | 'error';
  artifactId?: string;
  generatedAt?: string;
  error?: string;
}

const ARTIFACT_CONFIG = [
  {
    type: 'component-definition' as const,
    name: 'Component Definition',
    description: 'Defines system components and their security capabilities',
    icon: FileCode,
    order: 1,
  },
  {
    type: 'ssp' as const,
    name: 'System Security Plan (SSP)',
    description: 'Documents how security controls are implemented',
    icon: Shield,
    order: 2,
    requires: ['component-definition'],
  },
  {
    type: 'sap' as const,
    name: 'Security Assessment Plan (SAP)',
    description: 'Defines the assessment methodology and scope',
    icon: ClipboardList,
    order: 3,
    requires: ['ssp'],
  },
];

const OSCALHubPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const { data: system, isLoading: loadingSystem } = useSystem(id || '');
  const { data: gatesData } = useGatesStatus(id || '');
  const { data: baseline } = useBaseline(id || '');

  const [artifacts, setArtifacts] = useState<GeneratedArtifact[]>(
    ARTIFACT_CONFIG.map(c => ({
      id: c.type,
      type: c.type,
      name: c.name,
      status: 'pending',
    }))
  );
  const [snapshot, setSnapshot] = useState<{ snapshot_id: string; snapshot_hash: string } | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  const gates = gatesData?.gates;
  const baselineLocked = gates?.baseline?.status === 'passed' || gates?.baseline?.locked === true;
  const currentState = system?.workflow?.current_state || system?.current_state || '';

  // Check if ingestion is complete (state should be artifacts_ingested or later)
  const INGESTION_COMPLETE_STATES = [
    'artifacts_ingested', 'cd_generated', 'ssp_generated', 'sap_generated',
    'assessment_in_progress', 'assessment_complete', 'sar_generated', 'poam_generated',
    'authorization_pending', 'authorized', 'not_authorized', 'continuous_monitoring'
  ];
  const ingestionComplete = INGESTION_COMPLETE_STATES.includes(currentState);

  // Fetch ControlHub snapshot on mount
  useEffect(() => {
    const fetchSnapshot = async () => {
      try {
        const snap = await rmfSystemsApi.getLatestSnapshot();
        setSnapshot(snap);
      } catch (err) {
        console.error('Failed to fetch snapshot:', err);
      }
    };
    if (baselineLocked) {
      fetchSnapshot();
    }
  }, [baselineLocked]);

  const updateArtifact = (type: string, updates: Partial<GeneratedArtifact>) => {
    setArtifacts(prev => prev.map(a => a.type === type ? { ...a, ...updates } : a));
  };

  const generateAllArtifacts = async () => {
    if (!id || !snapshot || !baseline) return;

    setIsGenerating(true);
    const baselineLevel = baseline.baseline || 'MODERATE';

    try {
      // Step 1: Generate Component Definition
      setCurrentStep(1);
      updateArtifact('component-definition', { status: 'generating' });

      const cdResult = await rmfSystemsApi.generateComponentDefinition(id, {
        controlhub_snapshot_id: snapshot.snapshot_id,
        controlhub_snapshot_hash: snapshot.snapshot_hash,
        include_inventory: true,
        include_dependencies: true,
      });

      updateArtifact('component-definition', {
        status: 'complete',
        artifactId: cdResult.artifact_id,
        generatedAt: new Date().toISOString(),
      });

      // Step 2: Generate SSP
      setCurrentStep(2);
      updateArtifact('ssp', { status: 'generating' });

      const sspResult = await rmfSystemsApi.generateSSP(id, {
        baseline: baselineLevel,
        controlhub_snapshot_id: snapshot.snapshot_id,
        controlhub_snapshot_hash: snapshot.snapshot_hash,
        component_definition_id: cdResult.artifact_id,
      });

      updateArtifact('ssp', {
        status: 'complete',
        artifactId: sspResult.artifact_id,
        generatedAt: new Date().toISOString(),
      });

      // Step 3: Generate SAP
      setCurrentStep(3);
      updateArtifact('sap', { status: 'generating' });

      const sapResult = await rmfSystemsApi.generateSAP(id, {
        baseline: baselineLevel,
        controlhub_snapshot_id: snapshot.snapshot_id,
        controlhub_snapshot_hash: snapshot.snapshot_hash,
        ssp_id: sspResult.artifact_id,
        assessment_scope: { include_all_controls: true, sampling: 'none' },
      });

      updateArtifact('sap', {
        status: 'complete',
        artifactId: sapResult.artifact_id,
        generatedAt: new Date().toISOString(),
      });

      // Store artifact IDs for next steps
      localStorage.setItem(`system_${id}_artifacts`, JSON.stringify({
        cd_id: cdResult.artifact_id,
        ssp_id: sspResult.artifact_id,
        sap_id: sapResult.artifact_id,
      }));

      toast({
        title: 'OSCAL Artifacts Generated ✓',
        description: 'Component Definition, SSP, and SAP created successfully.',
      });

      setCurrentStep(4);
    } catch (error: unknown) {
      const errorMessage = parseApiError(error);
      const currentArtifact = ARTIFACT_CONFIG[currentStep - 1];
      if (currentArtifact) {
        updateArtifact(currentArtifact.type, {
          status: 'error',
          error: errorMessage,
        });
      }
      toast({
        title: 'Generation Failed',
        description: errorMessage,
        variant: 'destructive',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const allComplete = artifacts.every(a => a.status === 'complete');
  const progress = (artifacts.filter(a => a.status === 'complete').length / artifacts.length) * 100;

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
            Baseline must be locked before generating OSCAL artifacts.
            <Link to={`/company/systems/${id}/baseline`} className="ml-2 underline">
              Go to Baseline Selection →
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
        <span className="font-medium">OSCAL Hub</span>
      </div>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FileText className="h-6 w-6" />
            OSCAL Document Generation
          </h1>
          <p className="text-muted-foreground mt-1">
            Generate OSCAL compliance artifacts for {system?.name}
          </p>
        </div>
        <Badge variant={allComplete ? 'default' : 'secondary'} className="text-sm">
          {allComplete ? 'Complete' : `${Math.round(progress)}% Complete`}
        </Badge>
      </div>

      {/* ControlHub Snapshot Info */}
      {snapshot && (
        <Card className="border-blue-200 bg-blue-50/50">
          <CardContent className="pt-4">
            <div className="flex items-center gap-3">
              <Lock className="h-5 w-5 text-blue-600" />
              <div>
                <p className="font-medium text-blue-900">ControlHub Snapshot Verified</p>
                <p className="text-sm text-blue-700">
                  ID: {snapshot.snapshot_id.substring(0, 12)}... | Hash: {snapshot.snapshot_hash.substring(0, 12)}...
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Progress Bar */}
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span>Generation Progress</span>
          <span>{artifacts.filter(a => a.status === 'complete').length}/{artifacts.length} artifacts</span>
        </div>
        <Progress value={progress} className="h-2" />
      </div>

      {/* Artifact Cards */}
      <div className="space-y-4">
        {ARTIFACT_CONFIG.map((config, index) => {
          const artifact = artifacts.find(a => a.type === config.type)!;
          const Icon = config.icon;
          const isCurrentlyGenerating = isGenerating && currentStep === index + 1;

          return (
            <Card
              key={config.type}
              className={`transition-all ${
                artifact.status === 'complete' ? 'border-green-200 bg-green-50/50' :
                artifact.status === 'generating' ? 'border-blue-200 bg-blue-50/50' :
                artifact.status === 'error' ? 'border-red-200 bg-red-50/50' :
                'border-gray-200'
              }`}
            >
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${
                      artifact.status === 'complete' ? 'bg-green-100' :
                      artifact.status === 'generating' ? 'bg-blue-100' :
                      artifact.status === 'error' ? 'bg-red-100' :
                      'bg-gray-100'
                    }`}>
                      <Icon className={`h-5 w-5 ${
                        artifact.status === 'complete' ? 'text-green-600' :
                        artifact.status === 'generating' ? 'text-blue-600' :
                        artifact.status === 'error' ? 'text-red-600' :
                        'text-gray-600'
                      }`} />
                    </div>
                    <div>
                      <CardTitle className="text-lg">{config.name}</CardTitle>
                      <CardDescription>{config.description}</CardDescription>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {artifact.status === 'complete' && (
                      <>
                        <Badge variant="outline" className="bg-green-100 text-green-700 border-green-300">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          Generated
                        </Badge>
                        <Button variant="ghost" size="sm">
                          <Download className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                    {artifact.status === 'generating' && (
                      <Badge variant="outline" className="bg-blue-100 text-blue-700 border-blue-300">
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                        Generating...
                      </Badge>
                    )}
                    {artifact.status === 'error' && (
                      <Badge variant="outline" className="bg-red-100 text-red-700 border-red-300">
                        <AlertCircle className="h-3 w-3 mr-1" />
                        Failed
                      </Badge>
                    )}
                    {artifact.status === 'pending' && (
                      <Badge variant="outline">Pending</Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              {(artifact.artifactId || artifact.error) && (
                <CardContent className="pt-0">
                  {artifact.artifactId && (
                    <p className="text-sm text-muted-foreground">
                      Artifact ID: <code className="bg-muted px-1 rounded">{artifact.artifactId.substring(0, 20)}...</code>
                    </p>
                  )}
                  {artifact.error && (
                    <p className="text-sm text-red-600">{artifact.error}</p>
                  )}
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>

      {/* Actions */}
      <div className="flex justify-between pt-4">
        <Button variant="outline" onClick={() => navigate(`/company/systems/${id}/ingestion`)}>
          ← Back to Ingestion
        </Button>
        <div className="flex gap-3">
          {!allComplete && (
            <Button
              onClick={generateAllArtifacts}
              disabled={isGenerating || !snapshot}
              className="min-w-[180px]"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generating...
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4 mr-2" />
                  Generate All Artifacts
                </>
              )}
            </Button>
          )}
          {allComplete && (
            <Button onClick={() => navigate(`/company/systems/${id}/assess`)}>
              Proceed to Assessment →
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default OSCALHubPage;
