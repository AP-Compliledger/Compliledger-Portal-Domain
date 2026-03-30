import React, { useState, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Upload,
  FileText,
  Database,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  FolderOpen,
  Link as LinkIcon,
  Cloud,
  Server,
  Trash2,
  Github,
  Webhook,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useSystem, useGatesStatus } from '@/hooks/useSystems';
import { rmfSystemsApi } from '@/api';
import { Skeleton } from '@/components/ui/skeleton';
import { parseApiError } from '@/lib/api-error';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { UploadedFileViewerDialog } from '@/components/rmf/UploadedFileViewerDialog';
import WorkflowPageHeader from '@/components/company/WorkflowPageHeader';

interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  status: 'uploading' | 'processing' | 'complete' | 'error';
  progress: number;
  uploadedAt?: string;
  fileObj?: File;
}

interface ConnectedSource {
  id: string;
  name: string;
  type: 'cloud' | 'repository' | 'api' | 'manual';
  status: 'connected' | 'syncing' | 'error';
  lastSync?: string;
  artifactCount: number;
}

type IngestedArtifact = {
  type: string;
  status?: string;
  artifact_id: string;
  normalized?: boolean;
};

const IngestionPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  // Backend API hooks
  const { data: system, isLoading: loadingSystem, refetch: refetchSystem } = useSystem(id || '');
  const { data: gatesData } = useGatesStatus(id || '');

  // Local state
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [connectedSources, setConnectedSources] = useState<ConnectedSource[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [isRefreshingStatus, setIsRefreshingStatus] = useState(false);
  const [ingestedArtifacts, setIngestedArtifacts] = useState<IngestedArtifact[]>([]);

  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerFile, setViewerFile] = useState<UploadedFile | null>(null);

  // GitHub connection state
  const [showGitHubDialog, setShowGitHubDialog] = useState(false);
  const [isConnectingGitHub, setIsConnectingGitHub] = useState(false);
  const [gitHubForm, setGitHubForm] = useState({
    repoUrl: '',
    branch: 'main',
    enableWebhook: true,
    scanSbom: true,
    scanIac: true,
    scanPolicies: true,
  });

  // Check gates status
  const gates = gatesData?.gates;
  const categorizationLocked = gates?.categorization?.status === 'passed' || gates?.categorization?.locked === true;
  const baselineLocked = gates?.baseline?.status === 'passed' || gates?.baseline?.locked === true;

  const currentState = system?.workflow?.current_state || system?.current_state || '';
  const INGESTION_COMPLETE_STATES = [
    'artifacts_ingested', 'cd_generation_in_progress', 'cd_generated',
    'ssp_generation_in_progress', 'ssp_generated', 'sap_generation_in_progress',
    'sap_generated', 'assessment_ready', 'assessment_in_progress',
    'assessment_complete', 'sar_generated', 'poam_generated',
    'authorization_pending', 'authorized', 'not_authorized', 'continuous_monitoring',
  ];
  const ingestionComplete = INGESTION_COMPLETE_STATES.includes(currentState);

  const refreshStatus = async () => {
    setIsRefreshingStatus(true);
    try {
      await refetchSystem();
    } finally {
      setIsRefreshingStatus(false);
    }
  };

  React.useEffect(() => {
    if (!id) return;
    const stored = localStorage.getItem(`system_${id}_ingested_artifacts`);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setIngestedArtifacts(parsed);
        }
      } catch {
        // ignore
      }
    }
  }, [id]);

  // Handle file drop
  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(Array.from(e.dataTransfer.files));
    }
  }, []);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(Array.from(e.target.files));
    }
  };

  const classifyEvidenceType = (file: File): Array<'sbom' | 'iac' | 'policy_docs' | 'pipeline'> => {
    const name = (file.name || '').toLowerCase();
    const ext = name.includes('.') ? name.split('.').pop() || '' : '';

    if (name.includes('sbom') || name.includes('cyclonedx') || name.includes('spdx') || ext === 'cdx' || name.endsWith('.cdx.json')) {
      return ['sbom'];
    }
    if (ext === 'tf' || ext === 'tfvars' || name.includes('terraform') || name.includes('cloudformation') || name.includes('cfn')) {
      return ['iac'];
    }
    if (ext === 'rego' || name.includes('policy') || name.includes('opa') || name.includes('rego')) {
      return ['policy_docs'];
    }
    if (ext === 'pdf' || ext === 'docx' || ext === 'doc') {
      return ['policy_docs'];
    }
    if (name.includes('pipeline') || name.includes('.github/workflows') || name.includes('ci') || name.includes('cd')) {
      return ['pipeline'];
    }

    return [];
  };

  const guessArtifactTypeForUpload = (file: File): string => {
    const t = classifyEvidenceType(file);
    if (t.includes('sbom')) return 'sbom';
    if (t.includes('iac')) return 'iac';
    if (t.includes('policy_docs')) return 'policy';
    if (t.includes('pipeline')) return 'other';

    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.sol') || name.endsWith('.move')) return 'smart_contract';
    if (name.endsWith('.pdf') || name.endsWith('.doc') || name.endsWith('.docx')) return 'policy';
    return 'other';
  };

  const handleFiles = async (files: File[]) => {
    setIsUploading(true);
    const evidenceTypes = new Set<string>();
    const uploadedArtifactIds: string[] = [];

    for (const file of files) {
      const fileId = `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

      // Add file to list with uploading status
      const newFile: UploadedFile = {
        id: fileId,
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        status: 'uploading',
        progress: 0,
        fileObj: file,
      };

      setUploadedFiles(prev => [...prev, newFile]);

      try {
        const lower = (file.name || '').toLowerCase();
        if (lower.endsWith('.doc')) {
          throw new Error('DOC format is not supported. Please upload .docx or PDF instead.');
        }

        classifyEvidenceType(file).forEach(t => evidenceTypes.add(t));

        // Show progress while uploading
        setUploadedFiles(prev =>
          prev.map(f => f.id === fileId ? { ...f, progress: 30 } : f)
        );

        // Actually upload to backend: POST /api/v1/artifacts/upload
        const response = await rmfSystemsApi.uploadArtifact(
          file,
          `Artifact for ${system?.name || 'system'}`,
          guessArtifactTypeForUpload(file)
        );

        uploadedArtifactIds.push(response.artifact_id);

        setUploadedFiles(prev =>
          prev.map(f => f.id === fileId ? { ...f, progress: 80, status: 'processing' } : f)
        );

        // Mark as complete with backend data
        setUploadedFiles(prev =>
          prev.map(f => f.id === fileId ? {
            ...f,
            id: response.artifact_id, // Use real artifact ID from backend
            status: 'complete',
            progress: 100,
            uploadedAt: new Date().toISOString(),
          } : f)
        );

        toast({
          title: 'File uploaded',
          description: `${file.name} uploaded successfully. Artifact ID: ${response.artifact_id.substring(0, 8)}...`,
        });
      } catch (error: any) {
        // Mark as error
        setUploadedFiles(prev =>
          prev.map(f => f.id === fileId ? { ...f, status: 'error', progress: 0 } : f)
        );

        const rawMsg = parseApiError(error);
        const friendly = /utf-8|codec can't decode|invalid continuation byte/i.test(rawMsg)
          ? 'Backend failed to process this document due to an encoding/decoding error. Try a different file (or format) and check backend logs for the exact parser failure.'
          : rawMsg;

        toast({
          title: 'Upload failed',
          description: friendly,
          variant: 'destructive',
        });
      }
    }

    // After uploads, connect+ingest known evidence types (backend uses type-based ingestion)
    if (id && (evidenceTypes.size > 0 || uploadedArtifactIds.length > 0)) {
      try {
        const expectedArtifacts = Array.from(evidenceTypes);

        if (uploadedArtifactIds.length > 0) {
          await rmfSystemsApi.attachEvidenceUploads(id, { artifact_ids: uploadedArtifactIds });
        }

        const connectSourcesPayload: Array<{ type: string; mode: string; repo?: string; path?: string }> = [];
        if (expectedArtifacts.includes('sbom')) connectSourcesPayload.push({ type: 'sbom', mode: 'upload' });
        if (expectedArtifacts.includes('iac')) connectSourcesPayload.push({ type: 'iac', mode: 'upload' });
        if (expectedArtifacts.includes('policy_docs')) connectSourcesPayload.push({ type: 'policies', mode: 'upload' });
        if (expectedArtifacts.includes('pipeline')) connectSourcesPayload.push({ type: 'pipeline', mode: 'upload' });

        if (connectSourcesPayload.length > 0) {
          await rmfSystemsApi.connectSources(id, { sources: connectSourcesPayload });
        }

        const ingestResult = await rmfSystemsApi.ingestSources(id, {
          ingestion_mode: 'async',
          normalize: true,
          expected_artifacts: expectedArtifacts,
          artifact_ids: uploadedArtifactIds,
        });

        const next = (ingestResult.artifacts || []) as IngestedArtifact[];
        setIngestedArtifacts(next);
        localStorage.setItem(`system_${id}_ingested_artifacts`, JSON.stringify(next));

        await refetchSystem();

        toast({
          title: 'Ingestion Triggered',
          description: `${next.length} artifacts reported by backend ingestion.`,
        });
      } catch (error: any) {
        console.error('Ingestion failed:', error);
        toast({
          title: 'Ingestion Failed',
          description: parseApiError(error),
          variant: 'destructive',
        });
      }
    }

    setIsUploading(false);
  };

  const removeFile = (fileId: string) => {
    setUploadedFiles(prev => prev.filter(f => f.id !== fileId));
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleProceedToOSCAL = () => {
    if (!system) return;

    if (!ingestionComplete) {
      toast({
        title: 'Ingestion still processing',
        description: 'Wait for ingestion to complete, then proceed to OSCAL generation.',
        variant: 'destructive',
      });
      return;
    }

    toast({
      title: 'Ingestion Complete',
      description: 'Proceeding to OSCAL artifact generation.',
    });
    navigate(`/company/systems/${system.system_id}/oscal`);
  };

  const handleConnectGitHub = async () => {
    if (!id || !gitHubForm.repoUrl) return;

    setIsConnectingGitHub(true);

    try {
      // Parse repo URL to extract owner/repo
      const repoMatch = gitHubForm.repoUrl.match(/github\.com[\/:]([^\/]+)\/([^\/\.]+)/);
      const repoPath = repoMatch ? `${repoMatch[1]}/${repoMatch[2]}` : gitHubForm.repoUrl;

      // Connect the source
      const connectSourcesPayload: Array<{ type: string; mode: string; repo?: string; branch?: string }> = [];
      if (gitHubForm.scanSbom) connectSourcesPayload.push({ type: 'sbom', mode: 'github', repo: repoPath, branch: gitHubForm.branch });
      if (gitHubForm.scanIac) connectSourcesPayload.push({ type: 'iac', mode: 'github', repo: repoPath, branch: gitHubForm.branch });
      if (gitHubForm.scanPolicies) connectSourcesPayload.push({ type: 'policies', mode: 'github', repo: repoPath, branch: gitHubForm.branch });

      const result = await rmfSystemsApi.connectSources(id, {
        sources: connectSourcesPayload.length > 0
          ? connectSourcesPayload
          : [{ type: 'github', mode: 'github', repo: repoPath, branch: gitHubForm.branch }],
      });

      // Add to connected sources
      const newSource: ConnectedSource = {
        id: result.connections?.[0]?.source_id || result.connections?.[0]?.connection_id || crypto.randomUUID(),
        name: repoPath,
        type: 'repository',
        status: 'connected',
        lastSync: new Date().toISOString(),
        artifactCount: 0,
      };
      setConnectedSources(prev => [...prev, newSource]);

      // Trigger ingestion
      await rmfSystemsApi.ingestSources(id, {
        ingestion_mode: 'async',
        normalize: true,
        expected_artifacts: [
          ...(gitHubForm.scanSbom ? ['sbom'] : []),
          ...(gitHubForm.scanIac ? ['iac'] : []),
          ...(gitHubForm.scanPolicies ? ['policies'] : []),
        ],
      });

      await refetchSystem();

      setShowGitHubDialog(false);
      setGitHubForm({
        repoUrl: '',
        branch: 'main',
        enableWebhook: true,
        scanSbom: true,
        scanIac: true,
        scanPolicies: true,
      });

      toast({
        title: 'GitHub Repository Connected ✓',
        description: gitHubForm.enableWebhook
          ? `Connected to ${repoPath} with webhook enabled for continuous monitoring.`
          : `Connected to ${repoPath}. Manual syncs required.`,
      });
    } catch (error: unknown) {
      toast({
        title: 'Connection Failed',
        description: parseApiError(error),
        variant: 'destructive',
      });
    } finally {
      setIsConnectingGitHub(false);
    }
  };

  // Loading state
  if (loadingSystem) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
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

  // Check if baseline is locked (prerequisite for ingestion)
  if (!baselineLocked) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-2 text-sm">
          <Link to="/company/systems" className="text-muted-foreground hover:text-foreground">
            Systems
          </Link>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
          <Link to={`/company/systems/${system.system_id}/overview`} className="text-muted-foreground hover:text-foreground">
            {system.name}
          </Link>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">Ingestion</span>
        </div>

        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="flex items-center justify-between w-full">
            <div>
              <strong>Baseline Required</strong>
              <p className="text-sm mt-1">
                You must complete and lock the baseline selection before ingesting artifacts.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate(`/company/systems/${system.system_id}/baseline`)}>
              Go to Baseline
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  const completedFiles = uploadedFiles.filter(f => f.status === 'complete').length;
  const totalArtifacts = ingestedArtifacts.length || (completedFiles + connectedSources.reduce((sum, s) => sum + s.artifactCount, 0));
  const ingestionStatusLabel = ingestionComplete ? 'Ready for OSCAL' : totalArtifacts > 0 ? 'Processing' : 'Awaiting evidence';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <WorkflowPageHeader
        systemHref={`/company/systems/${system.system_id}/overview`}
        systemName={system.name}
        stepLabel="Ingestion"
        eyebrow="RMF gate 3"
        title="Connect sources & ingest artifacts"
        description={`Upload evidence, attach external sources, and normalize compliance artifacts for ${system.name}.`}
        icon={Database}
        summaryItems={[
          {
            label: 'Artifacts',
            value: totalArtifacts,
            detail: `${completedFiles} uploaded file${completedFiles !== 1 ? 's' : ''} completed locally.`,
          },
          {
            label: 'Status',
            value: ingestionStatusLabel,
            detail: ingestionComplete ? 'Artifacts are ready for OSCAL generation.' : 'Refresh status as ingestion progresses.',
          },
          {
            label: 'Sources',
            value: connectedSources.length,
            detail: connectedSources.length > 0 ? 'Connected evidence sources are available.' : 'No persistent source connections yet.',
          },
        ]}
      />

      {/* Progress Card */}
      {totalArtifacts > 0 && (
        <Card className={ingestionComplete ? 'border-green-500/20 bg-green-500/5' : 'border-border/50 bg-gradient-to-br from-card to-card/70'}>
          <CardContent className="py-4">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex items-center gap-3">
                {ingestionComplete
                  ? <CheckCircle2 className="h-5 w-5 text-green-600" />
                  : <Loader2 className="h-5 w-5 text-blue-600 animate-spin" />
                }
                <div>
                  <p className={ingestionComplete ? 'font-medium text-green-600' : 'font-medium text-blue-600'}>
                    {ingestionComplete ? 'Ingestion Complete' : 'Ingestion In Progress'}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {ingestionComplete
                      ? `${totalArtifacts} artifact${totalArtifacts !== 1 ? 's' : ''} ready for OSCAL generation`
                      : 'Processing sources and normalizing artifacts...'}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                {!ingestionComplete && (
                  <Button variant="outline" onClick={refreshStatus} disabled={isRefreshingStatus}>
                    {isRefreshingStatus ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Refreshing...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Refresh Status
                      </>
                    )}
                  </Button>
                )}
                <Button onClick={handleProceedToOSCAL} disabled={!ingestionComplete}>
                  Proceed to OSCAL Hub →
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Content Tabs */}
      <Tabs defaultValue="upload" className="space-y-4">
        <TabsList className="grid w-full grid-cols-3 bg-background/40">
          <TabsTrigger value="upload" className="flex items-center gap-2">
            <Upload className="h-4 w-4" />
            Upload Files
          </TabsTrigger>
          <TabsTrigger value="sources" className="flex items-center gap-2">
            <Database className="h-4 w-4" />
            Connect Sources
          </TabsTrigger>
          <TabsTrigger value="history" className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Ingestion History
          </TabsTrigger>
        </TabsList>

        {/* Upload Tab */}
        <TabsContent value="upload" className="space-y-4">
          <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
            <CardHeader>
              <CardTitle className="text-lg">Upload Compliance Artifacts</CardTitle>
              <CardDescription>
                Upload evidence artifacts (SBOM, IaC, policies, smart contracts, configs, logs, and other compliance evidence)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Drop Zone */}
              <div
                className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
                  dragActive
                    ? 'border-primary bg-primary/5'
                    : 'border-muted-foreground/25 hover:border-muted-foreground/50'
                }`}
                onDragEnter={handleDrag}
                onDragLeave={handleDrag}
                onDragOver={handleDrag}
                onDrop={handleDrop}
              >
                <input
                  type="file"
                  id="file-upload"
                  className="hidden"
                  multiple
                  onChange={handleFileInput}
                  accept=".pdf,.docx,.json,.xml,.yaml,.yml,.txt,.md,.xlsx,.xls,.csv,.sol,.move,.rs,.ts,.js,.py,.go,.java,.kt,.c,.cpp,.h,.tf,.tfvars,.rego,.zip"
                />
                <FolderOpen className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-lg font-medium mb-2">
                  Drag and drop files here
                </p>
                <p className="text-sm text-muted-foreground mb-4">
                  or click to browse
                </p>
                <Button asChild variant="outline">
                  <label htmlFor="file-upload" className="cursor-pointer">
                    Select Files
                  </label>
                </Button>
                <p className="text-xs text-muted-foreground mt-4">
                  Supported: documents, configs, code, SBOMs, IaC, policies, and archives
                </p>
              </div>

              {/* Uploaded Files List */}
              {uploadedFiles.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-medium text-sm">Uploaded Files</h4>
                  {uploadedFiles.map(file => (
                    <div
                      key={file.id}
                      className="flex items-center gap-3 rounded-xl border border-border/60 bg-background/25 p-3"
                    >
                      <FileText className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <button
                          type="button"
                          className="text-left font-medium text-sm truncate hover:underline"
                          onClick={() => {
                            setViewerFile(file);
                            setViewerOpen(true);
                          }}
                        >
                          {file.name}
                        </button>
                        <p className="text-xs text-muted-foreground">
                          {formatFileSize(file.size)}
                        </p>
                        {file.status === 'uploading' && (
                          <Progress value={file.progress} className="h-1 mt-1" />
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {file.status === 'uploading' && (
                          <Badge variant="outline" className="text-xs">
                            <Loader2 className="h-3 w-3 animate-spin mr-1" />
                            Uploading
                          </Badge>
                        )}
                        {file.status === 'processing' && (
                          <Badge variant="outline" className="text-xs">
                            <Loader2 className="h-3 w-3 animate-spin mr-1" />
                            Processing
                          </Badge>
                        )}
                        {file.status === 'complete' && (
                          <Badge variant="default" className="text-xs bg-green-600">
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            Complete
                          </Badge>
                        )}
                        {file.status === 'error' && (
                          <Badge variant="destructive" className="text-xs">
                            Error
                          </Badge>
                        )}
                        {file.status === 'complete' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => removeFile(file.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Connect Sources Tab */}
        <TabsContent value="sources" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="border-border/50 bg-gradient-to-br from-card to-card/70 transition-colors hover:border-primary/30">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-blue-500/10">
                    <Cloud className="h-5 w-5 text-blue-600" />
                  </div>
                  <div>
                    <CardTitle className="text-base">Cloud Provider</CardTitle>
                    <CardDescription className="text-xs">
                      AWS, Azure, GCP
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-3">
                  Connect to your cloud provider to automatically import configuration and compliance data.
                </p>
                <Button variant="outline" size="sm" className="w-full">
                  Connect Cloud
                </Button>
              </CardContent>
            </Card>

            <Card className="border-border/50 bg-gradient-to-br from-card to-card/70 transition-colors hover:border-primary/30">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-purple-500/10">
                    <Github className="h-5 w-5 text-purple-600" />
                  </div>
                  <div>
                    <CardTitle className="text-base">GitHub Repository</CardTitle>
                    <CardDescription className="text-xs">
                      Connect with webhook for continuous monitoring
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-3">
                  Connect your GitHub repository to scan for SBOM, IaC configs, and policies. Enable webhooks for automatic reauthorization triggers.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => setShowGitHubDialog(true)}
                >
                  <Github className="h-4 w-4 mr-2" />
                  Connect GitHub
                </Button>
              </CardContent>
            </Card>

            <Card className="border-border/50 bg-gradient-to-br from-card to-card/70 transition-colors hover:border-primary/30">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-orange-500/10">
                    <LinkIcon className="h-5 w-5 text-orange-600" />
                  </div>
                  <div>
                    <CardTitle className="text-base">API Integration</CardTitle>
                    <CardDescription className="text-xs">
                      Custom REST/GraphQL
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-3">
                  Connect to external APIs to import compliance data from other tools.
                </p>
                <Button variant="outline" size="sm" className="w-full">
                  Configure API
                </Button>
              </CardContent>
            </Card>

            <Card className="border-border/50 bg-gradient-to-br from-card to-card/70 transition-colors hover:border-primary/30">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-green-500/10">
                    <Database className="h-5 w-5 text-green-600" />
                  </div>
                  <div>
                    <CardTitle className="text-base">SIEM / Log Source</CardTitle>
                    <CardDescription className="text-xs">
                      Splunk, ELK, Datadog
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground mb-3">
                  Connect to your SIEM or logging platform for audit evidence collection.
                </p>
                <Button variant="outline" size="sm" className="w-full">
                  Connect SIEM
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Connected Sources List */}
          {connectedSources.length > 0 && (
            <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
              <CardHeader>
                <CardTitle className="text-lg">Connected Sources</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {connectedSources.map(source => (
                    <div key={source.id} className="flex items-center justify-between rounded-xl border border-border/60 bg-background/25 p-3">
                      <div className="flex items-center gap-3">
                        {source.type === 'cloud' && <Cloud className="h-5 w-5" />}
                        {source.type === 'repository' && <Server className="h-5 w-5" />}
                        {source.type === 'api' && <LinkIcon className="h-5 w-5" />}
                        <div>
                          <p className="font-medium">{source.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {source.artifactCount} artifacts • Last sync: {source.lastSync || 'Never'}
                          </p>
                        </div>
                      </div>
                      <Badge variant={source.status === 'connected' ? 'default' : 'outline'}>
                        {source.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* History Tab */}
        <TabsContent value="history" className="space-y-4">
          <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
            <CardHeader>
              <CardTitle className="text-lg">Ingestion History</CardTitle>
              <CardDescription>
                View all ingested artifacts and their processing status
              </CardDescription>
            </CardHeader>
            <CardContent>
              {uploadedFiles.filter(f => f.status === 'complete').length === 0 && ingestedArtifacts.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No artifacts ingested yet</p>
                  <p className="text-sm">Upload files or connect sources to get started</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {ingestedArtifacts.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-medium text-sm">Backend Ingestion Results</h4>
                      {ingestedArtifacts.map(a => (
                        <div key={a.artifact_id} className="flex items-center justify-between rounded-xl border border-border/60 bg-background/25 p-3">
                          <div className="flex items-center gap-3">
                            <Database className="h-5 w-5 text-muted-foreground" />
                            <div>
                              <p className="font-medium text-sm">{a.type}</p>
                              <p className="text-xs text-muted-foreground">
                                Artifact ID: <code className="bg-muted px-1 rounded">{a.artifact_id.substring(0, 20)}...</code>
                              </p>
                            </div>
                          </div>
                          <Badge variant={a.status === 'ingested' ? 'default' : 'outline'} className={a.status === 'ingested' ? 'bg-green-600' : ''}>
                            {a.status || 'unknown'}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}

                  {uploadedFiles.filter(f => f.status === 'complete').length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-medium text-sm">Uploaded Evidence Artifacts</h4>
                      {uploadedFiles
                        .filter(f => f.status === 'complete')
                        .map(file => (
                          <div key={file.id} className="flex items-center justify-between rounded-xl border border-border/60 bg-background/25 p-3">
                            <div className="flex items-center gap-3">
                              <FileText className="h-5 w-5 text-muted-foreground" />
                              <div>
                                <p className="font-medium text-sm">{file.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {formatFileSize(file.size)} • Uploaded {file.uploadedAt ? new Date(file.uploadedAt).toLocaleString() : 'Unknown'}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Artifact ID: <code className="bg-muted px-1 rounded">{file.id.substring(0, 20)}...</code>
                                </p>
                              </div>
                            </div>
                            <Badge variant="default" className="bg-green-600">
                              Uploaded
                            </Badge>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* GitHub Connection Dialog */}
      <Dialog open={showGitHubDialog} onOpenChange={setShowGitHubDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Github className="h-5 w-5" />
              Connect GitHub Repository
            </DialogTitle>
            <DialogDescription>
              Connect your repository to scan for compliance artifacts and enable webhook-based continuous monitoring.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="repoUrl">Repository URL *</Label>
              <Input
                id="repoUrl"
                placeholder="https://github.com/owner/repo"
                value={gitHubForm.repoUrl}
                onChange={(e) => setGitHubForm(prev => ({ ...prev, repoUrl: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Enter the full GitHub URL or owner/repo format
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="branch">Branch</Label>
              <Input
                id="branch"
                placeholder="main"
                value={gitHubForm.branch}
                onChange={(e) => setGitHubForm(prev => ({ ...prev, branch: e.target.value }))}
              />
            </div>

            <div className="space-y-3 pt-2">
              <Label>Scanning Options</Label>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="scanSbom"
                  checked={gitHubForm.scanSbom}
                  onCheckedChange={(checked) => setGitHubForm(prev => ({ ...prev, scanSbom: checked as boolean }))}
                />
                <Label htmlFor="scanSbom" className="text-sm font-normal cursor-pointer">
                  Scan for SBOM (package.json, requirements.txt, etc.)
                </Label>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="scanIac"
                  checked={gitHubForm.scanIac}
                  onCheckedChange={(checked) => setGitHubForm(prev => ({ ...prev, scanIac: checked as boolean }))}
                />
                <Label htmlFor="scanIac" className="text-sm font-normal cursor-pointer">
                  Scan for IaC configs (Terraform, CloudFormation)
                </Label>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="scanPolicies"
                  checked={gitHubForm.scanPolicies}
                  onCheckedChange={(checked) => setGitHubForm(prev => ({ ...prev, scanPolicies: checked as boolean }))}
                />
                <Label htmlFor="scanPolicies" className="text-sm font-normal cursor-pointer">
                  Scan for policy files (Rego/OPA)
                </Label>
              </div>
            </div>

            <div className="flex items-start space-x-2 p-3 rounded-lg bg-muted/50 border">
              <Checkbox
                id="enableWebhook"
                checked={gitHubForm.enableWebhook}
                onCheckedChange={(checked) => setGitHubForm(prev => ({ ...prev, enableWebhook: checked as boolean }))}
              />
              <div className="grid gap-1.5 leading-none">
                <Label htmlFor="enableWebhook" className="text-sm font-medium cursor-pointer flex items-center gap-2">
                  <Webhook className="h-4 w-4" />
                  Enable GitHub Webhook
                </Label>
                <p className="text-xs text-muted-foreground">
                  Automatically trigger reauthorization checks when code changes are pushed
                </p>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowGitHubDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleConnectGitHub}
              disabled={isConnectingGitHub || !gitHubForm.repoUrl}
            >
              {isConnectingGitHub ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Connecting...
                </>
              ) : (
                <>
                  <Github className="h-4 w-4 mr-2" />
                  Connect Repository
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UploadedFileViewerDialog
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        file={viewerFile?.fileObj || null}
        title={viewerFile?.name || 'File'}
      />
    </div>
  );
};

export default IngestionPage;
