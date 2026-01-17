import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Upload, Github, FileText, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { artifactsApi } from '@/lib/api';
import { rmfSystemsApi } from '@/api';

const STEPS = [
  { id: 1, title: 'System Context', description: 'Basic information about your system' },
  { id: 2, title: 'Connect Sources', description: 'Register artifacts for documentation' },
  { id: 3, title: 'Review & Create', description: 'Confirm and create your system' },
];

interface SourceUpload {
  id: string;
  type: 'sbom' | 'smart_contract' | 'oscal' | 'policy' | 'iac';
  artifactId?: string;
  filename: string;
  source: 'file' | 'paste' | 'github';
  createdAt: string;
}

const CreateSystemWizard: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: System Context
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [environment, setEnvironment] = useState<string>('');
  const [owner, setOwner] = useState('');

  // Step 2: Sources
  const [sources, setSources] = useState<SourceUpload[]>([]);
  const [uploading, setUploading] = useState(false);

  const canProceedStep1 = name.trim().length > 0;
  const canProceedStep2 = true; // Sources are optional

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>, type: SourceUpload['type']) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const res = await artifactsApi.upload(file);
      const newSource: SourceUpload = {
        id: crypto.randomUUID(),
        type,
        artifactId: res.artifact_id,
        filename: file.name,
        source: 'file',
        createdAt: new Date().toISOString(),
      };
      setSources((prev) => [...prev, newSource]);
      toast({ title: 'Source registered', description: `${file.name} connected successfully` });
    } catch (e: any) {
      toast({ title: 'Upload failed', description: e?.message || 'Could not upload file', variant: 'destructive' });
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const removeSource = (id: string) => {
    setSources((prev) => prev.filter((s) => s.id !== id));
  };

  const handleCreate = async () => {
    if (!canProceedStep1) return;

    setIsSubmitting(true);

    try {
      const backendSystem = await rmfSystemsApi.create({
        name: name.trim(),
        description: description.trim() || undefined,
        deployment_model: environment as 'cloud' | 'on-prem' | 'hybrid' | undefined,
        owner_name: owner.trim() || undefined,
      });

      toast({ title: 'System created', description: `${backendSystem.name} is ready for RMF workflow` });
      navigate(`/company/systems/${backendSystem.system_id}/overview`);
    } catch (e: any) {
      toast({ title: 'Creation failed', description: e?.message || 'Could not create system', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <Button variant="ghost" onClick={() => navigate('/company/systems')} className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to Systems
      </Button>

      <div className="mb-8">
        <h1 className="text-2xl font-bold">Create System</h1>
        <p className="text-muted-foreground">Set up a new system workspace for RMF compliance</p>
      </div>

      {/* Stepper */}
      <div className="flex items-center justify-between mb-8">
        {STEPS.map((s, i) => (
          <React.Fragment key={s.id}>
            <div className="flex items-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                  step > s.id
                    ? 'bg-primary text-primary-foreground'
                    : step === s.id
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                {step > s.id ? <Check className="h-4 w-4" /> : s.id}
              </div>
              <div className="ml-2 hidden sm:block">
                <div className="text-sm font-medium">{s.title}</div>
              </div>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`flex-1 h-0.5 mx-4 ${step > s.id ? 'bg-primary' : 'bg-muted'}`} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* Step 1: System Context */}
      {step === 1 && (
        <Card>
          <CardHeader>
            <CardTitle>System Context</CardTitle>
            <CardDescription>Provide basic information about your system</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">System Name *</Label>
              <Input
                id="name"
                placeholder="e.g., Customer Portal, Payment Service"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                placeholder="Brief description of the system and its purpose"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="environment">Environment</Label>
                <Select value={environment} onValueChange={setEnvironment}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select environment" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cloud">Cloud</SelectItem>
                    <SelectItem value="on-prem">On-Premises</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="owner">Owner / Team</Label>
                <Input
                  id="owner"
                  placeholder="e.g., Platform Team"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end pt-4">
              <Button onClick={() => setStep(2)} disabled={!canProceedStep1}>
                Next
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Connect Sources */}
      {step === 2 && (
        <Card>
          <CardHeader>
            <CardTitle>Connect Sources</CardTitle>
            <CardDescription>Register artifacts for documentation and traceability</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                Sources are connected for documentation and traceability.
                <strong> Compliance evaluation happens only during Assessment.</strong>
              </AlertDescription>
            </Alert>

            <div className="grid gap-4">
              <div className="space-y-2">
                <Label>Upload SBOM</Label>
                <div className="flex gap-2">
                  <Input
                    type="file"
                    accept=".json,.xml"
                    onChange={(e) => handleFileUpload(e, 'sbom')}
                    disabled={uploading}
                    className="flex-1"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Upload Smart Contract</Label>
                <div className="flex gap-2">
                  <Input
                    type="file"
                    accept=".sol,.txt,.json"
                    onChange={(e) => handleFileUpload(e, 'smart_contract')}
                    disabled={uploading}
                    className="flex-1"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Upload OSCAL Document</Label>
                <div className="flex gap-2">
                  <Input
                    type="file"
                    accept=".json"
                    onChange={(e) => handleFileUpload(e, 'oscal')}
                    disabled={uploading}
                    className="flex-1"
                  />
                </div>
              </div>
            </div>

            {sources.length > 0 && (
              <div className="space-y-2 pt-4">
                <Label>Registered Sources</Label>
                <div className="space-y-2">
                  {sources.map((source) => (
                    <div
                      key={source.id}
                      className="flex items-center justify-between p-3 rounded-md border bg-muted/40"
                    >
                      <div className="flex items-center gap-3">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <div className="text-sm font-medium">{source.filename}</div>
                          <div className="text-xs text-muted-foreground">
                            {source.type.toUpperCase()} • Connected (Not Evaluated Yet)
                          </div>
                        </div>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => removeSource(source.id)}>
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-between pt-4">
              <Button variant="outline" onClick={() => setStep(1)}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Button>
              <Button onClick={() => setStep(3)} disabled={!canProceedStep2}>
                Next
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Review & Create */}
      {step === 3 && (
        <Card>
          <CardHeader>
            <CardTitle>Review & Create</CardTitle>
            <CardDescription>Confirm your system details</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex justify-between py-2 border-b">
                <span className="text-muted-foreground">System Name</span>
                <span className="font-medium">{name}</span>
              </div>
              {description && (
                <div className="flex justify-between py-2 border-b">
                  <span className="text-muted-foreground">Description</span>
                  <span className="font-medium text-right max-w-[60%]">{description}</span>
                </div>
              )}
              {environment && (
                <div className="flex justify-between py-2 border-b">
                  <span className="text-muted-foreground">Environment</span>
                  <span className="font-medium capitalize">{environment}</span>
                </div>
              )}
              {owner && (
                <div className="flex justify-between py-2 border-b">
                  <span className="text-muted-foreground">Owner</span>
                  <span className="font-medium">{owner}</span>
                </div>
              )}
              <div className="flex justify-between py-2 border-b">
                <span className="text-muted-foreground">Sources Registered</span>
                <span className="font-medium">{sources.length} file(s)</span>
              </div>
            </div>

            {sources.length > 0 && (
              <div className="space-y-2">
                <Label className="text-muted-foreground">Connected Sources</Label>
                <div className="flex flex-wrap gap-2">
                  {sources.map((source) => (
                    <Badge key={source.id} variant="secondary">
                      {source.filename}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                After creation, you'll proceed through the RMF workflow: Categorization → Baseline → Ingestion → Assessment.
              </AlertDescription>
            </Alert>

            <div className="flex justify-between pt-4">
              <Button variant="outline" onClick={() => setStep(2)}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Button>
              <Button onClick={handleCreate} disabled={isSubmitting}>
                {isSubmitting ? 'Creating...' : 'Create System'}
                <Check className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default CreateSystemWizard;
