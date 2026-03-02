import React from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Lock,
  Clock,
  AlertCircle,
  ArrowRight,
  ChevronRight,
  FileText,
  Shield,
  Database,
  ClipboardCheck,
  FileWarning,
  Award,
  Activity,
  Sparkles,
  Server,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useSystem, useGatesStatus, useLatestSnapshot } from '@/hooks/useSystems';
import { Skeleton } from '@/components/ui/skeleton';
import type { RmfSystem, RmfState, GatesApiResponse } from '@/api';
import { WorkflowLoadingCard } from '@/components/ui/loading-overlay';

interface StepConfig {
  id: string;
  title: string;
  description: string;
  icon: React.ElementType;
  route?: string;
  lockRequired?: boolean;
}

const RMF_STEPS: StepConfig[] = [
  { id: 'prepare', title: 'Prepare', description: 'System created', icon: FileText },
  { id: 'categorize', title: 'Categorize', description: 'Information types & CIA impact', icon: Shield, route: 'categorization', lockRequired: true },
  { id: 'select', title: 'Select', description: 'FedRAMP baseline selection', icon: Database, route: 'baseline', lockRequired: true },
  { id: 'ingestion', title: 'Ingestion', description: 'Connect sources & ingest artifacts', icon: Database, route: 'ingestion' },
  { id: 'oscal', title: 'OSCAL Hub', description: 'Generate compliance artifacts', icon: FileText, route: 'oscal' },
  { id: 'assess', title: 'Assess', description: 'Run compliance assessment', icon: ClipboardCheck, route: 'assess' },
  { id: 'poam', title: 'POA&M', description: 'Plan of Action & Milestones', icon: FileWarning, route: 'poam' },
  { id: 'authorize', title: 'Authorize', description: 'Authorization decision', icon: Award, route: 'authorize' },
  { id: 'monitor', title: 'Monitor', description: 'Continuous monitoring', icon: Activity, route: 'monitor' },
];

type StepStatus = 'complete' | 'locked' | 'in_progress' | 'blocked' | 'pending';

interface StepState {
  status: StepStatus;
  statusText: string;
  blockedBy?: string;
}

// States where categorization is locked (Gate 1 passed)
const CATEGORIZATION_LOCKED_STATES: RmfState[] = [
  'categorization_locked', 'baseline_selected', 'baseline_locked',
  'sources_connected', 'artifacts_ingested', 'cd_generation_in_progress',
  'cd_generated', 'ssp_generation_in_progress', 'ssp_generated',
  'sap_generation_in_progress', 'sap_generated', 'assessment_ready',
  'assessment_in_progress', 'assessment_complete', 'sar_generated',
  'poam_generated', 'authorization_pending', 'authorized', 'continuous_monitoring'
];

// States where baseline is locked (Gate 2 passed)
const BASELINE_LOCKED_STATES: RmfState[] = [
  'baseline_locked', 'sources_connected', 'artifacts_ingested',
  'cd_generation_in_progress', 'cd_generated', 'ssp_generation_in_progress',
  'ssp_generated', 'sap_generation_in_progress', 'sap_generated',
  'assessment_ready', 'assessment_in_progress', 'assessment_complete',
  'sar_generated', 'poam_generated', 'authorization_pending',
  'authorized', 'continuous_monitoring'
];

// States where ingestion/sources are connected
const INGESTION_COMPLETE_STATES: RmfState[] = [
  'artifacts_ingested', 'cd_generation_in_progress', 'cd_generated',
  'ssp_generation_in_progress', 'ssp_generated', 'sap_generation_in_progress',
  'sap_generated', 'assessment_ready', 'assessment_in_progress',
  'assessment_complete', 'sar_generated', 'poam_generated',
  'authorization_pending', 'authorized', 'continuous_monitoring'
];

// States where OSCAL artifacts are generated
const OSCAL_COMPLETE_STATES: RmfState[] = [
  'ssp_generated', 'sap_generation_in_progress', 'sap_generated',
  'assessment_ready', 'assessment_in_progress', 'assessment_complete',
  'sar_generated', 'poam_generated', 'authorization_pending',
  'authorized', 'continuous_monitoring'
];

// States where assessment is complete
const ASSESSMENT_COMPLETE_STATES: RmfState[] = [
  'assessment_complete', 'sar_generated', 'poam_generated',
  'authorization_pending', 'authorized', 'continuous_monitoring'
];

// States where POA&M is generated
const POAM_COMPLETE_STATES: RmfState[] = [
  'poam_generated', 'authorization_pending', 'authorized', 'continuous_monitoring'
];

// States where authorization is complete
const AUTHORIZED_STATES: RmfState[] = ['authorized', 'continuous_monitoring'];

// Get step states based on gates status and current state
function getStepStatesFromGates(
  currentState: RmfState,
  categorizationLocked: boolean,
  baselineLocked: boolean
): Record<string, StepState> {
  const ingestionComplete = INGESTION_COMPLETE_STATES.includes(currentState);
  const oscalComplete = OSCAL_COMPLETE_STATES.includes(currentState);
  const assessmentComplete = ASSESSMENT_COMPLETE_STATES.includes(currentState);
  const poamComplete = POAM_COMPLETE_STATES.includes(currentState);
  const authorized = AUTHORIZED_STATES.includes(currentState);
  const monitoring = currentState === 'continuous_monitoring';

  return {
    prepare: {
      status: 'complete',
      statusText: 'Complete',
    },
    categorize: {
      status: categorizationLocked ? 'locked' : 'in_progress',
      statusText: categorizationLocked ? 'Locked ✓' : 'Action Required',
    },
    select: {
      status: baselineLocked ? 'locked' : (categorizationLocked ? 'in_progress' : 'blocked'),
      statusText: baselineLocked ? 'Locked ✓' : (categorizationLocked ? 'Action Required' : 'Blocked'),
      blockedBy: !categorizationLocked ? 'Lock categorization first' : undefined,
    },
    ingestion: {
      status: ingestionComplete ? 'complete' : (baselineLocked ? 'in_progress' : 'blocked'),
      statusText: ingestionComplete ? 'Complete' : (baselineLocked ? 'Ready' : 'Blocked'),
      blockedBy: !baselineLocked ? 'Lock baseline first' : undefined,
    },
    oscal: {
      status: oscalComplete ? 'complete' : (ingestionComplete ? 'in_progress' : 'blocked'),
      statusText: oscalComplete ? 'Complete' : (ingestionComplete ? 'Ready' : 'Blocked'),
      blockedBy: !ingestionComplete ? 'Complete ingestion first' : undefined,
    },
    assess: {
      status: assessmentComplete ? 'complete' : (oscalComplete ? 'in_progress' : 'blocked'),
      statusText: assessmentComplete ? 'Complete' : (oscalComplete ? 'Ready' : 'Blocked'),
      blockedBy: !oscalComplete ? 'Generate OSCAL artifacts first' : undefined,
    },
    poam: {
      status: poamComplete ? 'complete' : (assessmentComplete ? 'in_progress' : 'blocked'),
      statusText: poamComplete ? 'Complete' : (assessmentComplete ? 'Ready' : 'Blocked'),
      blockedBy: !assessmentComplete ? 'Complete assessment first' : undefined,
    },
    authorize: {
      status: authorized ? 'complete' : (poamComplete ? 'in_progress' : 'blocked'),
      statusText: authorized ? 'Authorized ✓' : (poamComplete ? 'Ready for Review' : 'Blocked'),
      blockedBy: !poamComplete ? 'Complete POA&M first' : undefined,
    },
    monitor: {
      status: monitoring ? 'in_progress' : (authorized ? 'pending' : 'blocked'),
      statusText: monitoring ? 'Active' : (authorized ? 'Ready' : 'Blocked'),
      blockedBy: !authorized ? 'Authorization required first' : undefined,
    },
  };
}

// Get overall status badge text from backend state
function getOverallStatusFromState(currentState: RmfState): string {
  if (currentState === 'continuous_monitoring') return 'Monitoring';
  if (AUTHORIZED_STATES.includes(currentState)) return 'Authorized';
  if (POAM_COMPLETE_STATES.includes(currentState)) return 'POA&M Complete';
  if (ASSESSMENT_COMPLETE_STATES.includes(currentState)) return 'Assessed';
  if (OSCAL_COMPLETE_STATES.includes(currentState)) return 'OSCAL Generated';
  if (INGESTION_COMPLETE_STATES.includes(currentState)) return 'Artifacts Ingested';
  if (BASELINE_LOCKED_STATES.includes(currentState)) return 'Baseline Locked';
  if (CATEGORIZATION_LOCKED_STATES.includes(currentState)) return 'Categorized';
  return 'In Progress';
}

function getStatusIcon(status: StepStatus) {
  switch (status) {
    case 'complete':
      return <CheckCircle2 className="h-5 w-5 text-green-500" />;
    case 'locked':
      return <Lock className="h-5 w-5 text-green-500" />;
    case 'in_progress':
      return <Clock className="h-5 w-5 text-yellow-500" />;
    case 'blocked':
      return <AlertCircle className="h-5 w-5 text-muted-foreground" />;
    case 'pending':
      return <Clock className="h-5 w-5 text-blue-500" />;
    default:
      return <Clock className="h-5 w-5 text-muted-foreground" />;
  }
}

const SystemOverview: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  // Backend API - fetch system and gates status
  const { data: system, isLoading } = useSystem(id || '');
  const { data: gatesData } = useGatesStatus(id || '');

  // Fetch control hub snapshot for context
  const { data: controlSnapshot } = useLatestSnapshot();

  // Loading state
  if (isLoading) {
    return (
      <WorkflowLoadingCard
        title="Loading System Overview"
        description="Fetching system details and workflow status..."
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
            <p className="text-muted-foreground mb-4">The system you're looking for doesn't exist.</p>
            <Button asChild>
              <Link to="/company/systems">Back to Systems</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Get current state from workflow object (nested) or fallback to flat field
  const currentState: RmfState = system.workflow?.current_state || system.current_state || 'system_created';

  // Use gates API for authoritative lock status (more reliable than state name matching)
  const gates = gatesData?.gates;
  const categorizationLocked = gates?.categorization?.status === 'passed'
    || gates?.categorization?.locked === true
    || CATEGORIZATION_LOCKED_STATES.includes(currentState);
  const baselineLocked = gates?.baseline?.status === 'passed'
    || gates?.baseline?.locked === true
    || BASELINE_LOCKED_STATES.includes(currentState);

  const stepStates = getStepStatesFromGates(currentState, categorizationLocked, baselineLocked);
  const overallStatus = getOverallStatusFromState(currentState);

  // Determine next action based on backend state
  const getNextAction = () => {
    if (!categorizationLocked) {
      return {
        title: 'Complete Categorization',
        description: 'Define information types and CIA impact levels, then lock to proceed.',
        route: `/company/systems/${system.system_id}/categorization`,
        reason: 'Categorization is required before selecting a baseline.',
      };
    }
    if (!baselineLocked) {
      return {
        title: 'Select & Lock Baseline',
        description: 'Choose the appropriate FedRAMP baseline for your system.',
        route: `/company/systems/${system.system_id}/baseline`,
        reason: 'Baseline selection is required before ingestion can begin.',
      };
    }
    if (!INGESTION_COMPLETE_STATES.includes(currentState)) {
      return {
        title: 'Connect Sources & Ingest',
        description: 'Connect data sources and ingest artifacts.',
        route: `/company/systems/${system.system_id}/ingestion`,
        reason: 'Ingestion prepares your system for OSCAL artifact generation.',
      };
    }
    if (!OSCAL_COMPLETE_STATES.includes(currentState)) {
      return {
        title: 'Generate OSCAL Artifacts',
        description: 'Generate SSP and other compliance artifacts.',
        route: `/company/systems/${system.system_id}/oscal`,
        reason: 'OSCAL artifacts are required for assessment.',
      };
    }
    return {
      title: 'Continue Workflow',
      description: system.next_action_required || 'Continue to next step.',
      route: `/company/systems/${system.system_id}/overview`,
      reason: 'Follow the workflow to completion.',
    };
  };

  const nextAction = getNextAction();

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Premium Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm mb-3">
            <Link to="/company/systems" className="text-muted-foreground hover:text-primary transition-colors">
              Systems
            </Link>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium text-foreground">{system.name}</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="p-3 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20">
              <Server className="h-7 w-7 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-foreground via-foreground to-foreground/70 bg-clip-text text-transparent">
                {system.name}
              </h1>
              {system.description && (
                <p className="text-muted-foreground mt-1">{system.description}</p>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Badge
            variant={overallStatus === 'Draft' ? 'outline' : 'default'}
            className={overallStatus === 'Authorized' ? 'bg-green-500/20 text-green-600 border-green-500/30' : ''}
          >
            {overallStatus}
          </Badge>
          {controlSnapshot && (
            <div className="text-xs text-muted-foreground flex items-center gap-1">
              <Shield className="h-3 w-3" />
              {controlSnapshot.baseline} ({controlSnapshot.control_count} controls)
            </div>
          )}
        </div>
      </div>

      {/* Premium Next Action Card */}
      <Card className="group relative overflow-hidden border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent hover:shadow-lg hover:shadow-primary/10 transition-all duration-300">
        <div className="absolute inset-0 bg-gradient-to-r from-primary/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/20 animate-pulse">
              <Zap className="h-5 w-5 text-primary" />
            </div>
            <span className="bg-gradient-to-r from-primary to-primary/70 bg-clip-text text-transparent font-bold">
              Next Action
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <h3 className="font-semibold text-xl">{nextAction.title}</h3>
              <p className="text-muted-foreground text-sm mt-1">{nextAction.description}</p>
              <p className="text-xs text-muted-foreground mt-2 flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-primary" />
                <strong>Why:</strong> {nextAction.reason}
              </p>
            </div>
            <Button
              onClick={() => navigate(nextAction.route)}
              className="shadow-lg shadow-primary/20 hover:shadow-primary/30 hover:scale-105 transition-all"
            >
              {nextAction.title.split(' ')[0]}
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Premium RMF Stepper */}
      <Card className="border-border/50 bg-gradient-to-br from-card to-card/50 backdrop-blur-sm">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20">
              <Activity className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle>Compliance Engine Workflow Progress</CardTitle>
              <CardDescription>Track your system through the Risk Management Framework steps</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-1">
            {RMF_STEPS.map((step, index) => {
              const state = stepStates[step.id];
              const Icon = step.icon;
              const isClickable = step.route && state.status !== 'blocked';
              const isComplete = state.status === 'complete' || state.status === 'locked';
              const isInProgress = state.status === 'in_progress';

              return (
                <div key={step.id}>
                  <div
                    className={`group flex items-center gap-4 p-4 rounded-xl transition-all duration-300 ${
                      isClickable ? 'hover:bg-gradient-to-r hover:from-primary/10 hover:to-transparent cursor-pointer hover:shadow-md hover:shadow-primary/5' : ''
                    } ${state.status === 'blocked' ? 'opacity-50' : ''} ${isComplete ? 'bg-green-500/5 border border-green-500/20' : ''} ${isInProgress ? 'bg-primary/5 border border-primary/20' : ''}`}
                    onClick={() => isClickable && step.route && navigate(`/company/systems/${system.system_id}/${step.route}`)}
                  >
                    <div className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-300 group-hover:scale-110 ${
                      isComplete ? 'bg-gradient-to-br from-green-500/20 to-green-500/5 border border-green-500/30' :
                      isInProgress ? 'bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/30' :
                      'bg-muted'
                    }`}>
                      <Icon className={`h-5 w-5 ${isComplete ? 'text-green-600' : isInProgress ? 'text-primary' : 'text-muted-foreground'}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`font-semibold ${isComplete ? 'text-green-600' : isInProgress ? 'text-primary' : ''}`}>{step.title}</span>
                        {step.lockRequired && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 border border-amber-500/20">
                            Gate
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground truncate">{step.description}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="flex items-center gap-2">
                          {getStatusIcon(state.status)}
                          <span className={`text-sm font-medium ${isComplete ? 'text-green-600' : isInProgress ? 'text-primary' : ''}`}>{state.statusText}</span>
                        </div>
                        {state.blockedBy && (
                          <p className="text-xs text-muted-foreground">{state.blockedBy}</p>
                        )}
                      </div>
                      {isClickable && <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />}
                    </div>
                  </div>
                  {index < RMF_STEPS.length - 1 && (
                    <div className={`ml-[1.75rem] h-4 border-l-2 border-dashed ${isComplete ? 'border-green-500/30' : 'border-muted'}`} />
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* System Snapshot */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">System Snapshot</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Categorization</span>
              <div className="text-right">
                <Badge variant={categorizationLocked ? 'default' : 'outline'}>
                  {categorizationLocked ? 'Locked ✓' : 'Pending'}
                </Badge>
              </div>
            </div>
            <Separator />
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Baseline</span>
              <div className="text-right">
                <Badge variant={baselineLocked ? 'default' : 'outline'}>
                  {baselineLocked ? 'Locked ✓' : (categorizationLocked ? 'Pending' : 'Blocked')}
                </Badge>
              </div>
            </div>
            <Separator />
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Current State</span>
              <span className="font-medium text-sm">{(currentState || 'system_created').replace(/_/g, ' ')}</span>
            </div>
            <Separator />
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Next Action</span>
              <span className="font-medium text-sm">{system.next_action_required || 'None'}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">System Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Owner</span>
              <span className="font-medium text-sm">{system.owner_name || 'Not set'}</span>
            </div>
            <Separator />
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Deployment</span>
              <span className="font-medium text-sm">{system.deployment_model || 'Not set'}</span>
            </div>
            <Separator />
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Created</span>
              <span className="font-medium text-sm">{new Date(system.created_at).toLocaleDateString()}</span>
            </div>
            <Separator />
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Updated</span>
              <span className="font-medium text-sm">{new Date(system.updated_at).toLocaleDateString()}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default SystemOverview;
