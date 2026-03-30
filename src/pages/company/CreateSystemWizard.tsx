import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, AlertCircle, Server } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { rmfSystemsApi } from '@/api';
import { systemsKeys } from '@/hooks/useSystems';

const STEPS = [
  { id: 1, title: 'System Context', description: 'Basic information about your system' },
  { id: 2, title: 'Review & Create', description: 'Confirm and create your system' },
];

const CreateSystemWizard: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: System Context
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [environment, setEnvironment] = useState<string>('');
  const [owner, setOwner] = useState('');
  const [systemBoundary, setSystemBoundary] = useState('');
  const [dataTypes, setDataTypes] = useState('');
  const [userTypes, setUserTypes] = useState('');
  const [interconnections, setInterconnections] = useState('');
  const [expectedSources, setExpectedSources] = useState('');

  const canProceedStep1 = name.trim().length > 0 && environment.trim().length > 0 && owner.trim().length > 0;

  const parseCsvList = (value: string): string[] | undefined => {
    const items = value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return items.length > 0 ? items : undefined;
  };

  const handleCreate = async () => {
    if (!canProceedStep1) return;

    setIsSubmitting(true);

    try {
      const backendSystem = await rmfSystemsApi.create({
        name: name.trim(),
        description: description.trim() || undefined,
        deployment_model: environment as 'cloud' | 'on-prem' | 'hybrid',
        owner_name: owner.trim(),
      });

      try {
        await rmfSystemsApi.submitSystemContext(backendSystem.system_id, {
          description: description.trim() || undefined,
          system_boundary: systemBoundary.trim() || undefined,
          deployment_model: environment || undefined,
          data_types: parseCsvList(dataTypes),
          user_types: parseCsvList(userTypes),
          interconnections: parseCsvList(interconnections),
          artifact_sources_expected: parseCsvList(expectedSources),
        });
      } catch (e: any) {
        toast({
          title: 'System created (context pending)',
          description: e?.message || 'System context could not be submitted yet. You can retry later.',
          variant: 'destructive',
        });
      }

      toast({ title: 'System created', description: `${backendSystem.name} is ready for Compliance Engine workflow` });
      queryClient.invalidateQueries({ queryKey: systemsKeys.lists() });
      navigate(`/company/systems/${backendSystem.system_id}/overview`);
    } catch (e: any) {
      toast({ title: 'Creation failed', description: e?.message || 'Could not create system', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card className="border-border/50 bg-gradient-to-br from-card via-card to-card/70 backdrop-blur-sm">
        <CardContent className="p-5 md:p-6">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
            <div className="space-y-3">
              <Button variant="ghost" onClick={() => navigate('/company/systems')} className="-ml-3 w-fit text-muted-foreground hover:text-foreground">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to systems
              </Button>
              <div className="flex items-start gap-4">
                <div className="rounded-xl border border-primary/20 bg-primary/10 p-3">
                  <Server className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                    System onboarding
                  </p>
                  <h1 className="text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
                    Create system
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                    Create a new system workspace with the minimum information required to start the RMF workflow.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border/60 bg-background/30 p-4 xl:w-[320px]">
              <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                Workflow step
              </p>
              <div className="mt-3 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                  {step}
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{STEPS[step - 1].title}</p>
                  <p className="text-xs text-muted-foreground">{STEPS[step - 1].description}</p>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stepper */}
      <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
        <CardContent className="p-5">
          <div className="grid gap-3 md:grid-cols-2">
            {STEPS.map((s) => {
              const isComplete = step > s.id;
              const isActive = step === s.id;

              return (
                <div
                  key={s.id}
                  className={`rounded-2xl border p-4 ${
                    isComplete
                      ? 'border-green-500/20 bg-green-500/5'
                      : isActive
                        ? 'border-primary/20 bg-primary/5'
                        : 'border-border/60 bg-background/25'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`flex h-9 w-9 items-center justify-center rounded-xl border text-sm font-medium ${
                      isComplete
                        ? 'border-green-500/30 bg-green-500/10 text-green-600'
                        : isActive
                          ? 'border-primary/30 bg-primary/10 text-primary'
                          : 'border-border/60 bg-background/40 text-muted-foreground'
                    }`}>
                      {isComplete ? <Check className="h-4 w-4" /> : s.id}
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{s.title}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Step 1: System Context */}
      {step === 1 && (
        <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
          <CardHeader>
            <CardTitle>System Context</CardTitle>
            <CardDescription>Provide the primary ownership, deployment, and boundary details for this workspace.</CardDescription>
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
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="environment">Environment *</Label>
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
                <Label htmlFor="owner">Owner / Team *</Label>
                <Input
                  id="owner"
                  placeholder="e.g., Platform Team"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="systemBoundary">System Boundary</Label>
              <Textarea
                id="systemBoundary"
                placeholder="Describe the system boundary (tiers, components, CI/CD, external dependencies)"
                value={systemBoundary}
                onChange={(e) => setSystemBoundary(e.target.value)}
                rows={2}
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="dataTypes">Data Types (comma-separated)</Label>
                <Input
                  id="dataTypes"
                  placeholder="e.g., PII, financial, operational"
                  value={dataTypes}
                  onChange={(e) => setDataTypes(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="userTypes">User Types (comma-separated)</Label>
                <Input
                  id="userTypes"
                  placeholder="e.g., federal_employees, contractors"
                  value={userTypes}
                  onChange={(e) => setUserTypes(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="interconnections">Interconnections (comma-separated)</Label>
                <Input
                  id="interconnections"
                  placeholder="e.g., Login.gov, Treasury"
                  value={interconnections}
                  onChange={(e) => setInterconnections(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="expectedSources">Expected Sources (comma-separated)</Label>
                <Input
                  id="expectedSources"
                  placeholder="e.g., sbom, github, iac, policies"
                  value={expectedSources}
                  onChange={(e) => setExpectedSources(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <Button onClick={() => setStep(2)} disabled={!canProceedStep1}>
                Review details
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Review & Create */}
      {step === 2 && (
        <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
          <CardHeader>
            <CardTitle>Review & Create</CardTitle>
            <CardDescription>Confirm the workspace details before creation.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-border/60 bg-background/25 p-4">
                <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">System name</p>
                <p className="mt-2 text-lg font-semibold text-foreground">{name}</p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-background/25 p-4">
                <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Environment</p>
                <p className="mt-2 text-lg font-semibold capitalize text-foreground">{environment}</p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-background/25 p-4">
                <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Owner</p>
                <p className="mt-2 text-lg font-semibold text-foreground">{owner}</p>
              </div>
              <div className="rounded-2xl border border-border/60 bg-background/25 p-4">
                <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">Description</p>
                <p className="mt-2 text-sm text-muted-foreground">{description || 'No description provided.'}</p>
              </div>
            </div>

            <Alert className="border-border/60 bg-background/25">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                After creation, you'll proceed through the Compliance Engine workflow: Categorization → Baseline → Ingestion → Assessment.
              </AlertDescription>
            </Alert>

            <div className="flex justify-between pt-4">
              <Button variant="outline" onClick={() => setStep(1)}>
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
