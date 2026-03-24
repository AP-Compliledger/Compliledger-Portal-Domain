import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Layers3,
  Plus,
  Radar,
  Server,
  Shield,
  Zap,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, XAxis } from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { useAllSystems } from '@/hooks/useSystems';
import { rmfSystemsApi } from '@/api';
import type { RmfSystemListItem } from '@/api';

interface SystemStats {
  total: number;
  authorized: number;
  inProgress: number;
  pendingAction: number;
}

interface ControlSnapshot {
  snapshot_id: string;
  baseline: string;
  control_count: number;
  created_at: string;
}

const portfolioChartConfig = {
  value: {
    label: 'Systems',
    color: 'hsl(var(--primary))',
  },
} satisfies ChartConfig;

const CompanyDashboard: React.FC = () => {
  const { data: systemsData, isLoading: loadingSystems } = useAllSystems();
  const [controlSnapshot, setControlSnapshot] = useState<ControlSnapshot | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(true);

  const systems: RmfSystemListItem[] = systemsData?.items || [];
  const authorizedStates = ['authorized', 'continuous_monitoring'];
  const pendingStates = ['system_created', 'system_context_draft', 'categorization_pending'];
  const reviewQueueStates = [
    'assessment_ready',
    'assessment_in_progress',
    'assessment_complete',
    'sar_generated',
    'poam_generated',
    'authorization_pending',
  ];

  const stats: SystemStats = {
    total: systems.length,
    authorized: systems.filter((system) => authorizedStates.includes(system.current_state || '')).length,
    inProgress: systems.filter((system) => {
      const state = system.current_state || '';
      return state && !authorizedStates.includes(state) && !pendingStates.includes(state);
    }).length,
    pendingAction: systems.filter((system) => pendingStates.includes(system.current_state || 'system_created')).length,
  };

  useEffect(() => {
    const fetchSnapshot = async () => {
      try {
        const snapshot = await rmfSystemsApi.getLatestSnapshot();
        setControlSnapshot(snapshot);
      } catch (err) {
        console.error('Failed to fetch control snapshot:', err);
      } finally {
        setLoadingSnapshot(false);
      }
    };

    fetchSnapshot();
  }, []);

  const recentSystems = [...systems]
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 5);

  const getWorkflowProgress = (system: RmfSystemListItem) => {
    const state = system.current_state || 'system_created';
    const stateOrder = [
      'system_created',
      'system_context_draft',
      'categorization_pending',
      'categorization_locked',
      'baseline_selected',
      'baseline_locked',
      'sources_connected',
      'artifacts_ingested',
      'cd_generation_in_progress',
      'cd_generated',
      'ssp_generation_in_progress',
      'ssp_generated',
      'sap_generation_in_progress',
      'sap_generated',
      'assessment_ready',
      'assessment_in_progress',
      'assessment_complete',
      'sar_generated',
      'poam_generated',
      'authorization_pending',
      'authorized',
      'continuous_monitoring',
    ];
    const index = stateOrder.indexOf(state);
    return Math.round(((Math.max(index, 0) + 1) / stateOrder.length) * 100);
  };

  const authorizationRate = stats.total > 0 ? Math.round((stats.authorized / stats.total) * 100) : 0;
  const monitoringCount = systems.filter((system) => system.current_state === 'continuous_monitoring').length;
  const reviewQueueCount = systems.filter((system) => reviewQueueStates.includes(system.current_state || '')).length;
  const averageProgress =
    systems.length > 0
      ? Math.round(systems.reduce((sum, system) => sum + getWorkflowProgress(system), 0) / systems.length)
      : 0;
  const latestUpdate = recentSystems[0]?.updated_at;
  const recentlyUpdatedCount = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

    return systems.filter((system) => {
      const updatedAt = new Date(system.updated_at).getTime();
      return Number.isFinite(updatedAt) && updatedAt >= sevenDaysAgo;
    }).length;
  }, [systems]);

  const deploymentMix = useMemo(
    () => [
      {
        label: 'Cloud',
        value: systems.filter((system) => system.deployment_model === 'cloud').length,
      },
      {
        label: 'Hybrid',
        value: systems.filter((system) => system.deployment_model === 'hybrid').length,
      },
      {
        label: 'On-prem',
        value: systems.filter((system) => system.deployment_model === 'on-prem').length,
      },
    ],
    [systems]
  );

  const distributionData = useMemo(
    () => [
      {
        name: 'Needs setup',
        value: stats.pendingAction,
        fill: 'rgba(245, 158, 11, 0.75)',
      },
      {
        name: 'In motion',
        value: Math.max(stats.inProgress - reviewQueueCount, 0),
        fill: 'rgba(96, 165, 250, 0.8)',
      },
      {
        name: 'Review queue',
        value: reviewQueueCount,
        fill: 'rgba(168, 85, 247, 0.8)',
      },
      {
        name: 'Steady state',
        value: stats.authorized,
        fill: 'rgba(74, 222, 128, 0.8)',
      },
    ],
    [reviewQueueCount, stats.authorized, stats.inProgress, stats.pendingAction]
  );

  const posture =
    stats.total === 0
      ? 'No portfolio activity yet'
      : authorizationRate >= 60
        ? 'Portfolio is trending stable'
        : reviewQueueCount > stats.authorized
          ? 'Portfolio is moving through review'
          : 'Portfolio is building toward authorization';

  const summaryText =
    stats.total === 0
      ? 'Portfolio visibility will appear here once the first workspace is created.'
      : `${stats.authorized} of ${stats.total} workspaces are authorized or in continuous monitoring, and ${reviewQueueCount} are currently in review or awaiting approval.`;

  const latestUpdateLabel = latestUpdate
    ? new Date(latestUpdate).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'No recent updates';

  const focusItems = useMemo(
    () => [
      {
        label: 'Needs setup',
        value: stats.pendingAction,
        detail: 'Early-stage workspaces pending setup.',
        accent: 'bg-amber-500/80',
      },
      {
        label: 'Review queue',
        value: reviewQueueCount,
        detail: 'Workspaces currently in approval flow.',
        accent: 'bg-violet-500/80',
      },
      {
        label: 'Steady state',
        value: monitoringCount,
        detail: 'Workspaces already under continuous monitoring.',
        accent: 'bg-green-500/80',
      },
    ],
    [monitoringCount, reviewQueueCount, stats.pendingAction]
  );

  const activeFocusItems = focusItems.filter((item) => item.value > 0);

  return (
    <div className="mx-auto max-w-7xl">
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card className="self-start overflow-hidden border-border/50 bg-gradient-to-br from-card via-card to-card/70 backdrop-blur-sm">
            <CardContent className="p-5 md:p-6">
              <div className="flex flex-col gap-5">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                  <div className="max-w-3xl space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl border border-primary/20 bg-primary/10 p-3">
                        <BarChart3 className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                          Company dashboard
                        </p>
                        <h1 className="text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
                          Portfolio overview
                        </h1>
                      </div>
                    </div>
                    <p className="max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
                      {summaryText}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3 xl:justify-end">
                    <Button asChild className="shadow-lg shadow-primary/15 transition-all hover:shadow-primary/25">
                      <Link to="/company/systems/new">
                        <Plus className="mr-2 h-4 w-4" />
                        Create workspace
                      </Link>
                    </Button>
                    <Button asChild variant="outline" className="border-border/70 bg-background/30 hover:border-primary/30 hover:bg-primary/5 hover:text-primary">
                      <Link to="/company/systems">
                        Review systems
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-2xl border border-border/60 bg-background/35 p-4">
                    <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                      Authorization coverage
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-foreground">{authorizationRate}%</p>
                    <p className="mt-2 text-xs text-muted-foreground">{posture}</p>
                  </div>

                  <div className="rounded-2xl border border-border/60 bg-background/35 p-4">
                    <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                      Latest activity
                    </p>
                    <p className="mt-3 text-3xl font-semibold text-foreground">{recentlyUpdatedCount}</p>
                    <p className="mt-2 text-xs text-muted-foreground">Updated in the last 7 days · latest {latestUpdateLabel}</p>
                  </div>

                  <div className="rounded-2xl border border-border/60 bg-background/35 p-4">
                    <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                      Control baseline
                    </p>
                    {loadingSnapshot ? (
                      <div className="mt-3 space-y-2">
                        <Skeleton className="h-7 w-24" />
                        <Skeleton className="h-4 w-40" />
                      </div>
                    ) : controlSnapshot ? (
                      <>
                        <div className="mt-3 flex items-end gap-2">
                          <p className="text-3xl font-semibold text-foreground">{controlSnapshot.control_count}</p>
                          <p className="pb-1 text-sm text-muted-foreground">controls</p>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">
                          {controlSnapshot.baseline} baseline · updated {new Date(controlSnapshot.created_at).toLocaleDateString()}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="mt-3 text-2xl font-semibold text-foreground">Unavailable</p>
                        <p className="mt-2 text-xs text-muted-foreground">No control baseline snapshot was returned.</p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: 'Workspaces',
                value: stats.total,
                hint: 'Total active RMF portfolios',
                icon: Server,
                accent: 'border-primary/20 bg-primary/10 text-primary',
              },
              {
                label: 'Authorized',
                value: stats.authorized,
                hint: 'Authorized or monitoring',
                icon: Shield,
                accent: 'border-green-500/20 bg-green-500/10 text-green-600',
              },
              {
                label: 'In motion',
                value: stats.inProgress,
                hint: 'Active workflow progression',
                icon: Activity,
                accent: 'border-blue-500/20 bg-blue-500/10 text-blue-600',
              },
              {
                label: 'Needs setup',
                value: stats.pendingAction,
                hint: 'Waiting on early-stage actions',
                icon: Layers3,
                accent: 'border-amber-500/20 bg-amber-500/10 text-amber-600',
              },
            ].map((item) => {
              const Icon = item.icon;

              return (
                <Card key={item.label} className="self-start border-border/50 bg-gradient-to-br from-card to-card/70 backdrop-blur-sm">
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm text-muted-foreground">{item.label}</p>
                        {loadingSystems ? (
                          <Skeleton className="mt-3 h-8 w-16" />
                        ) : (
                          <p className="mt-3 text-3xl font-semibold text-foreground">{item.value}</p>
                        )}
                        <p className="mt-2 text-xs text-muted-foreground">{item.hint}</p>
                      </div>
                      <div className={`rounded-xl border p-2.5 ${item.accent}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card className="self-start border-border/50 bg-gradient-to-br from-card to-card/70 backdrop-blur-sm">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="h-4 w-4 text-primary" />
                  Portfolio distribution
                </CardTitle>
                <Badge variant="outline" className="border-border/60 bg-background/30">
                  {stats.total} total
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {loadingSystems ? (
                <Skeleton className="h-[200px] w-full" />
              ) : stats.total === 0 ? (
                <div className="flex h-[200px] flex-col items-center justify-center rounded-2xl border border-dashed border-border/70 bg-background/20 text-center">
                  <Server className="mb-3 h-10 w-10 text-muted-foreground/60" />
                  <p className="text-sm font-medium text-foreground">No workspaces yet</p>
                  <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                    Create a workspace to start building a portfolio view and operational readiness signals.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_240px]">
                  <ChartContainer config={portfolioChartConfig} className="h-[200px] w-full">
                    <BarChart accessibilityLayer data={distributionData} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                      <CartesianGrid vertical={false} />
                      <XAxis
                        dataKey="name"
                        tickLine={false}
                        axisLine={false}
                        tickMargin={10}
                      />
                      <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
                      <Bar dataKey="value" radius={10}>
                        {distributionData.map((entry) => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ChartContainer>

                  <div className="grid gap-2.5">
                    {distributionData.map((item) => (
                      <div key={item.name} className="rounded-2xl border border-border/60 bg-background/25 p-3.5">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.fill }} />
                            <p className="text-sm font-medium text-foreground">{item.name}</p>
                          </div>
                          <p className="text-xl font-semibold text-foreground">{item.value}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-3 md:grid-cols-3">
                {deploymentMix.map((item) => (
                  <div key={item.label} className="rounded-2xl border border-border/60 bg-background/25 p-3.5">
                    <div className="flex items-end justify-between gap-4">
                      <div>
                        <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{item.label}</p>
                        <p className="mt-2 text-2xl font-semibold text-foreground">{item.value}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">Workspaces</p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="self-start border-border/50 bg-gradient-to-br from-card to-card/70 backdrop-blur-sm">
            <CardHeader className="pb-4">
              <div className="flex items-center gap-3">
                <div className="rounded-xl border border-primary/20 bg-primary/10 p-2">
                  <Radar className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-base">Operational pulse</CardTitle>
                  <CardDescription>Real-time signal across readiness and delivery</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Authorization coverage</span>
                  <span className="font-medium">{authorizationRate}%</span>
                </div>
                <Progress value={authorizationRate} className="h-2" />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Average workflow completion</span>
                  <span className="font-medium">{averageProgress}%</span>
                </div>
                <Progress value={averageProgress} className="h-2" />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <div className="rounded-2xl border border-green-500/20 bg-green-500/5 p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-green-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Steady state
                  </div>
                  <div className="text-2xl font-semibold text-foreground">{monitoringCount}</div>
                  <p className="text-xs text-muted-foreground">workspaces in continuous monitoring</p>
                </div>

                <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-amber-600">
                    <Activity className="h-3.5 w-3.5" />
                    Review queue
                  </div>
                  <div className="text-2xl font-semibold text-foreground">{reviewQueueCount}</div>
                  <p className="text-xs text-muted-foreground">workspaces approaching assessment or approval</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="self-start border-border/50 bg-gradient-to-br from-card to-card/70 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Zap className="h-4 w-4 text-primary" />
                Priority actions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {[
                {
                  to: '/company/systems/new',
                  title: 'Create workspace',
                  description: 'Start a new RMF workflow.',
                },
                {
                  to: '/company/systems',
                  title: 'Open systems',
                  description: 'Manage active portfolio workspaces.',
                },
                {
                  to: '/company/quick-verify',
                  title: 'Quick verify',
                  description: 'Run the legacy verification flow when required.',
                },
              ].map((action) => (
                <Link
                  key={action.to}
                  to={action.to}
                  className="group flex items-center justify-between gap-4 rounded-2xl border border-border/60 bg-background/25 p-4 transition-all hover:border-primary/30 hover:bg-primary/5"
                >
                  <div>
                    <p className="font-medium text-foreground">{action.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{action.description}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" />
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card className="self-start border-border/50 bg-gradient-to-br from-card to-card/70 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Portfolio attention</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {activeFocusItems.length > 0 ? (
                activeFocusItems.map((item) => (
                  <div key={item.label} className="rounded-2xl border border-border/60 bg-background/25 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className={`h-2.5 w-2.5 rounded-full ${item.accent}`} />
                        <p className="text-sm font-medium text-foreground">{item.label}</p>
                      </div>
                      <span className="text-lg font-semibold text-foreground">{item.value}</span>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">{item.detail}</p>
                  </div>
                ))
              ) : (
                <div className="rounded-2xl border border-border/60 bg-background/25 p-4">
                  <p className="text-sm font-medium text-foreground">No active portfolio exceptions</p>
                  <p className="mt-2 text-xs text-muted-foreground">All tracked workspaces are currently balanced across the portfolio.</p>
                </div>
              )}

              <div className="rounded-2xl border border-border/60 bg-background/25 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">Control snapshot</p>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      {loadingSnapshot
                        ? 'Checking the latest baseline snapshot.'
                        : controlSnapshot
                          ? `${controlSnapshot.baseline} baseline updated ${new Date(controlSnapshot.created_at).toLocaleDateString()}.`
                          : 'No control baseline snapshot is currently available.'}
                    </p>
                  </div>
                  <Badge variant="outline" className="border-border/60 bg-background/30 text-xs">
                    {loadingSnapshot ? 'Loading' : controlSnapshot ? 'Current' : 'Unavailable'}
                  </Badge>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default CompanyDashboard;
