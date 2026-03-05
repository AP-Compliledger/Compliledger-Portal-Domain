import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, AlertCircle } from 'lucide-react';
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
    <div className="max-w-2xl mx-auto">
      <Button variant="ghost" onClick={() => navigate('/company/systems')} className="mb-4">
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to Systems
      </Button>

      <div className="mb-8">
        <h1 className="text-2xl font-bold">Create System</h1>
        <p className="text-muted-foreground">Set up a new system workspace for Compliance Engine compliance</p>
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
            <div className="grid grid-cols-2 gap-4">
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
            <div className="grid grid-cols-2 gap-4">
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
            <div className="flex justify-end pt-4">
              <Button onClick={() => setStep(2)} disabled={!canProceedStep1}>
                Next
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Step 3: Review & Create */}
      {step === 2 && (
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
              <div className="flex justify-between py-2 border-b">
                <span className="text-muted-foreground">Environment</span>
                <span className="font-medium capitalize">{environment}</span>
              </div>
              <div className="flex justify-between py-2 border-b">
                <span className="text-muted-foreground">Owner</span>
                <span className="font-medium">{owner}</span>
              </div>
            </div>

            <Alert>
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
