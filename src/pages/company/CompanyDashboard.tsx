import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Server,
  Plus,
  ArrowRight,
  Shield,
  CheckCircle2,
  AlertCircle,
  Clock,
  Activity,
  FileText,
  TrendingUp,
  AlertTriangle,
  Loader2,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useSystems } from '@/hooks/useSystems';
import { rmfSystemsApi } from '@/api';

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

const CompanyDashboard: React.FC = () => {
  const { data: systemsData, isLoading: loadingSystems } = useSystems();
  const [controlSnapshot, setControlSnapshot] = useState<ControlSnapshot | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(true);

  // Calculate system stats
  const systems = systemsData?.items || [];
  const authorizedStates = ['authorized', 'continuous_monitoring'];
  const pendingStates = ['system_created', 'system_context_draft', 'categorization_pending'];

  const stats: SystemStats = {
    total: systems.length,
    authorized: systems.filter(s => {
      const state = s.workflow?.current_state || s.current_state || '';
      return authorizedStates.includes(state);
    }).length,
    inProgress: systems.filter(s => {
      const state = s.workflow?.current_state || s.current_state || '';
      return state && !authorizedStates.includes(state) && !pendingStates.includes(state);
    }).length,
    pendingAction: systems.filter(s => {
      const state = s.workflow?.current_state || s.current_state || 'system_created';
      return pendingStates.includes(state);
    }).length,
  };

  // Fetch control hub snapshot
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

  // Get recent systems (last 5)
  const recentSystems = [...systems]
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    .slice(0, 5);

  // Calculate workflow progress for a system
  const getWorkflowProgress = (system: typeof systems[0]) => {
    const state = system.workflow?.current_state || system.current_state || 'system_created';
    const stateOrder = [
      'system_created', 'system_context_draft', 'categorization_pending', 'categorization_locked',
      'baseline_selected', 'baseline_locked', 'sources_connected', 'artifacts_ingested',
      'cd_generated', 'ssp_generated', 'sap_generated', 'assessment_complete', 'sar_generated',
      'poam_generated', 'authorization_pending', 'authorized', 'continuous_monitoring'
    ];
    const index = stateOrder.indexOf(state);
    return Math.round(((Math.max(index, 0) + 1) / stateOrder.length) * 100);
  };

  const getStateLabel = (state: string) => {
    const labels: Record<string, string> = {
      system_created: 'Created',
      system_context_draft: 'Draft',
      categorization_pending: 'Categorizing',
      categorization_locked: 'Categorized',
      baseline_selected: 'Baseline Selected',
      baseline_locked: 'Baseline Locked',
      sources_connected: 'Sources Connected',
      artifacts_ingested: 'Artifacts Ingested',
      cd_generated: 'CD Generated',
      ssp_generated: 'SSP Generated',
      sap_generated: 'SAP Generated',
      assessment_ready: 'Ready for Assessment',
      assessment_in_progress: 'Assessing',
      assessment_complete: 'Assessed',
      sar_generated: 'SAR Generated',
      poam_generated: 'POA&M Generated',
      authorization_pending: 'Pending Authorization',
      authorized: 'Authorized',
      continuous_monitoring: 'Monitoring',
    };
    return labels[state] || state.replace(/_/g, ' ');
  };

  const getStateBadgeVariant = (state: string) => {
    if (state === 'authorized' || state === 'continuous_monitoring') return 'default';
    if (state === 'assessment_complete' || state === 'poam_generated') return 'secondary';
    return 'outline';
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8">
      {/* Premium Header */}
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20">
              <Activity className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-foreground via-foreground to-foreground/70 bg-clip-text text-transparent">
                Dashboard
              </h1>
              <p className="text-muted-foreground">Real-time RMF compliance overview</p>
            </div>
          </div>
        </div>
        <Button asChild className="shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all hover:scale-105">
          <Link to="/company/systems/new">
            <Plus className="mr-2 h-4 w-4" />
            New System
          </Link>
        </Button>
      </div>

      {/* Premium Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="group relative overflow-hidden border-border/50 bg-gradient-to-br from-card to-card/50 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 hover:-translate-y-1">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Systems</CardTitle>
            <div className="p-2 rounded-lg bg-primary/10">
              <Server className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            {loadingSystems ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <div className="text-3xl font-bold">{stats.total}</div>
                <p className="text-xs text-muted-foreground mt-1">Active system workspaces</p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="group relative overflow-hidden border-green-500/20 bg-gradient-to-br from-green-500/5 to-card/50 hover:shadow-lg hover:shadow-green-500/10 transition-all duration-300 hover:-translate-y-1">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Authorized</CardTitle>
            <div className="p-2 rounded-lg bg-green-500/20">
              <Shield className="h-4 w-4 text-green-600" />
            </div>
          </CardHeader>
          <CardContent>
            {loadingSystems ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <div className="text-3xl font-bold text-green-600">{stats.authorized}</div>
                <p className="text-xs text-muted-foreground mt-1">Systems with ATO</p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="group relative overflow-hidden border-blue-500/20 bg-gradient-to-br from-blue-500/5 to-card/50 hover:shadow-lg hover:shadow-blue-500/10 transition-all duration-300 hover:-translate-y-1">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">In Progress</CardTitle>
            <div className="p-2 rounded-lg bg-blue-500/20">
              <Activity className="h-4 w-4 text-blue-600" />
            </div>
          </CardHeader>
          <CardContent>
            {loadingSystems ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <div className="text-3xl font-bold text-blue-600">{stats.inProgress}</div>
                <p className="text-xs text-muted-foreground mt-1">Active workflows</p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="group relative overflow-hidden border-amber-500/20 bg-gradient-to-br from-amber-500/5 to-card/50 hover:shadow-lg hover:shadow-amber-500/10 transition-all duration-300 hover:-translate-y-1">
          <div className="absolute inset-0 bg-gradient-to-br from-amber-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Action</CardTitle>
            <div className="p-2 rounded-lg bg-amber-500/20">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            </div>
          </CardHeader>
          <CardContent>
            {loadingSystems ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <>
                <div className="text-3xl font-bold text-amber-600">{stats.pendingAction}</div>
                <p className="text-xs text-muted-foreground mt-1">Require attention</p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Systems */}
        <Card className="lg:col-span-2 border-border/50 bg-gradient-to-br from-card to-card/50 backdrop-blur-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Server className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <CardTitle>Recent Systems</CardTitle>
                  <CardDescription>Your most recently updated systems</CardDescription>
                </div>
              </div>
              <Button asChild variant="outline" size="sm" className="hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-all">
                <Link to="/company/systems">
                  View All <ArrowRight className="ml-1 h-3 w-3" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {loadingSystems ? (
              <div className="space-y-4">
                {[1, 2, 3].map(i => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : recentSystems.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Server className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No systems yet</p>
                <Button asChild variant="link">
                  <Link to="/company/systems/new">Create your first system</Link>
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {recentSystems.map(system => {
                  const state = system.workflow?.current_state || system.current_state || 'created';
                  const progress = getWorkflowProgress(system);
                  return (
                    <Link
                      key={system.system_id}
                      to={`/company/systems/${system.system_id}`}
                      className="group block p-4 rounded-xl border border-border/50 hover:border-primary/30 hover:bg-gradient-to-r hover:from-primary/5 hover:to-transparent transition-all duration-300 hover:shadow-md hover:shadow-primary/5"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{system.name}</span>
                          <Badge variant={getStateBadgeVariant(state)}>
                            {getStateLabel(state)}
                          </Badge>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {new Date(system.updated_at).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="flex items-center gap-4">
                        <Progress value={progress} className="flex-1 h-2" />
                        <span className="text-xs text-muted-foreground w-12">{progress}%</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions & Control Hub */}
        <div className="space-y-6">
          {/* Quick Actions */}
          <Card className="border-border/50 bg-gradient-to-br from-card to-card/50">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Zap className="h-4 w-4 text-primary" />
                Quick Actions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button asChild variant="outline" size="sm" className="w-full justify-start group hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-all">
                <Link to="/company/systems/new">
                  <Plus className="mr-2 h-4 w-4 group-hover:scale-110 transition-transform" />
                  Create New System
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="w-full justify-start group hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-all">
                <Link to="/company/systems">
                  <Server className="mr-2 h-4 w-4 group-hover:scale-110 transition-transform" />
                  Manage Systems
                </Link>
              </Button>
            </CardContent>
          </Card>

          {/* Control Hub Status */}
          <Card className="border-border/50 bg-gradient-to-br from-card to-card/50">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-primary/10">
                  <FileText className="h-4 w-4 text-primary" />
                </div>
                Control Hub
              </CardTitle>
              <CardDescription>NIST 800-53 control baseline</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingSnapshot ? (
                <div className="space-y-2">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              ) : controlSnapshot ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Baseline</span>
                    <Badge variant="outline">{controlSnapshot.baseline}</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Controls</span>
                    <span className="font-medium">{controlSnapshot.control_count}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Last Updated</span>
                    <span className="text-xs">
                      {new Date(controlSnapshot.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="pt-2 border-t">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <CheckCircle2 className="h-3 w-3 text-green-600" />
                      <span>Snapshot verified</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-4 text-muted-foreground text-sm">
                  <AlertCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p>No control snapshot available</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Compliance Overview */}
          <Card className="border-border/50 bg-gradient-to-br from-card to-card/50">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-green-500/10">
                  <TrendingUp className="h-4 w-4 text-green-600" />
                </div>
                Compliance Status
              </CardTitle>
            </CardHeader>
            <CardContent>
              {loadingSystems ? (
                <Skeleton className="h-20 w-full" />
              ) : stats.total === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Create systems to track compliance
                </p>
              ) : (
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span>Authorization Rate</span>
                      <span className="font-medium">
                        {stats.total > 0 ? Math.round((stats.authorized / stats.total) * 100) : 0}%
                      </span>
                    </div>
                    <Progress
                      value={stats.total > 0 ? (stats.authorized / stats.total) * 100 : 0}
                      className="h-2"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 text-center">
                    <div className="p-3 bg-gradient-to-br from-green-500/10 to-green-500/5 rounded-xl border border-green-500/20">
                      <div className="text-xl font-bold text-green-600">{stats.authorized}</div>
                      <div className="text-xs text-green-700">Authorized</div>
                    </div>
                    <div className="p-3 bg-gradient-to-br from-amber-500/10 to-amber-500/5 rounded-xl border border-amber-500/20">
                      <div className="text-xl font-bold text-amber-600">{stats.pendingAction}</div>
                      <div className="text-xs text-amber-700">Pending</div>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* RMF Workflow Guide */}
      <Card className="border-border/50 bg-gradient-to-br from-card to-card/50 backdrop-blur-sm overflow-hidden">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20">
              <Activity className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle>RMF Workflow Overview</CardTitle>
              <CardDescription>
                The Risk Management Framework guides your systems through a structured compliance process
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { step: 'Prepare', icon: Clock, desc: 'Setup system', color: 'from-slate-500' },
              { step: 'Categorize', icon: FileText, desc: 'FIPS 199', color: 'from-blue-500' },
              { step: 'Select', icon: Shield, desc: 'Baseline controls', color: 'from-purple-500' },
              { step: 'Implement', icon: Activity, desc: 'Ingest artifacts', color: 'from-cyan-500' },
              { step: 'Assess', icon: CheckCircle2, desc: 'Run assessment', color: 'from-amber-500' },
              { step: 'Authorize', icon: Shield, desc: 'AO decision', color: 'from-green-500' },
              { step: 'Monitor', icon: TrendingUp, desc: 'Continuous', color: 'from-primary' },
            ].map((item, i) => (
              <div
                key={item.step}
                className="group relative text-center p-4 rounded-xl border border-border/50 bg-gradient-to-br from-card to-card/50 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 hover:-translate-y-1 cursor-default"
              >
                <div className={`w-10 h-10 mx-auto mb-3 rounded-xl bg-gradient-to-br ${item.color}/20 to-transparent flex items-center justify-center group-hover:scale-110 transition-transform`}>
                  <item.icon className="h-5 w-5 text-primary" />
                </div>
                <div className="font-semibold text-sm">{item.step}</div>
                <div className="text-[10px] text-muted-foreground mt-1">{item.desc}</div>
                {i < 6 && (
                  <div className="hidden lg:block absolute top-1/2 -right-2 w-4 h-px bg-gradient-to-r from-border to-transparent" />
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default CompanyDashboard;
