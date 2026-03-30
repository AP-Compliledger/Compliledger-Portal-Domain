import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, Server, RefreshCw, Wifi, WifiOff, Clock, AlertTriangle, Activity, Shield, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAllSystems, useDeleteSystem } from '@/hooks/useSystems';
import type { RmfSystemListItem } from '@/api';

// Map backend state to display status
const STATE_MAP: Record<string, string> = {
  'system_created': 'Draft',
  'system_context_draft': 'Draft',
  'categorization_pending': 'Categorization Pending',
  'categorization_locked': 'Categorization Locked',
  'baseline_selected': 'Baseline Selected',
  'baseline_locked': 'Baseline Locked',
  'sources_connected': 'Sources Connected',
  'artifacts_ingested': 'Artifacts Ingested',
  'assessment_ready': 'Assessment Ready',
  'assessment_in_progress': 'Assessing',
  'assessment_complete': 'Assessed',
  'sar_generated': 'SAR Generated',
  'poam_generated': 'POA&M Generated',
  'authorization_pending': 'Authorization Pending',
  'authorized': 'Authorized',
  'continuous_monitoring': 'Monitoring',
};

const BADGE_VARIANTS: Record<string, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  'Draft': 'outline',
  'Categorization Pending': 'outline',
  'Categorization Locked': 'secondary',
  'Baseline Selected': 'secondary',
  'Baseline Locked': 'secondary',
  'Sources Connected': 'secondary',
  'Artifacts Ingested': 'default',
  'Assessment Ready': 'default',
  'Assessing': 'default',
  'Assessed': 'default',
  'SAR Generated': 'default',
  'POA&M Generated': 'default',
  'Authorization Pending': 'default',
  'Authorized': 'default',
  'Monitoring': 'default',
};

const SystemsList: React.FC = () => {
  // Backend API only - no localStorage
  const { data: backendData, isLoading, isError, refetch } = useAllSystems();
  const deleteSystemMutation = useDeleteSystem();
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  const pageSize = 10;

  // Get systems from backend
  const systems: RmfSystemListItem[] = backendData?.items || [];
  const backendTotal = typeof backendData?.total === 'number' ? backendData.total : systems.length;

  useEffect(() => {
    try {
      const stored = localStorage.getItem('systems_list_filters');
      if (!stored) return;
      const parsed = JSON.parse(stored);
      if (typeof parsed?.query === 'string') setQuery(parsed.query);
      if (typeof parsed?.statusFilter === 'string') setStatusFilter(parsed.statusFilter);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('systems_list_filters', JSON.stringify({ query, statusFilter }));
    } catch {
      // ignore
    }
  }, [query, statusFilter]);

  // Compute stats - MUST be before any conditional returns
  const stats = useMemo(() => {
    const total = backendTotal;
    let draft = 0, inProgress = 0, authorized = 0, needsAction = 0;

    systems.forEach((system) => {
      const state = system.current_state;
      if (['system_created', 'system_context_draft'].includes(state)) draft++;
      else if (state === 'authorized' || state === 'continuous_monitoring') authorized++;
      else if (['categorization_pending', 'baseline_selected', 'authorization_pending'].includes(state)) needsAction++;
      else inProgress++;
    });

    return { total, draft, inProgress, authorized, needsAction };
  }, [backendTotal, systems]);

  const recentlyUpdatedCount = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

    return systems.filter((system) => {
      const updatedAt = new Date(system.updated_at).getTime();
      return Number.isFinite(updatedAt) && updatedAt >= sevenDaysAgo;
    }).length;
  }, [systems]);

  const statusOptions = useMemo(() => {
    const values = new Set<string>();
    systems.forEach((s) => {
      values.add(STATE_MAP[s.current_state] || s.current_state);
    });
    return Array.from(values).sort((a, b) => a.localeCompare(b));
  }, [systems]);

  const filteredSystems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...systems]
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
      .filter((s) => {
      const displayStatus = STATE_MAP[s.current_state] || s.current_state;
      if (statusFilter !== 'all' && displayStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        (s.name || '').toLowerCase().includes(q) ||
        (s.system_id || '').toLowerCase().includes(q) ||
        (displayStatus || '').toLowerCase().includes(q)
      );
      });
  }, [systems, query, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [query, statusFilter]);

  const totalFiltered = filteredSystems.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const pagedSystems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredSystems.slice(start, start + pageSize);
  }, [filteredSystems, safePage]);

  const handleDelete = () => {
    if (deleteId) {
      deleteSystemMutation.mutate(deleteId, {
        onSuccess: () => setDeleteId(null),
      });
    }
  };

  const getStatusBadge = (system: RmfSystemListItem) => {
    const status = STATE_MAP[system.current_state] || system.current_state;
    return (
      <Badge variant={BADGE_VARIANTS[status] || 'outline'}>
        {status}
      </Badge>
    );
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Systems</h1>
          <p className="mt-1 text-sm text-muted-foreground">Loading workspace inventory and workflow state.</p>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="border-border/50 bg-gradient-to-br from-card to-card/70">
              <CardContent className="p-4">
                <Skeleton className="h-12 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
          <CardContent className="p-5">
            <div className="grid gap-3">
          {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-2xl border border-border/60 bg-background/25 p-4">
                <Skeleton className="h-6 w-48 mb-2" />
                <Skeleton className="h-4 w-32" />
              </div>
          ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Error state
  if (isError) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Systems</h1>
            <p className="mt-1 text-sm text-muted-foreground">Manage your system workspaces.</p>
          </div>
          <Badge variant="outline" className="border-amber-500/20 bg-amber-500/10 text-amber-600">
            <WifiOff className="h-3 w-3 mr-1" /> Connection Error
          </Badge>
        </div>
        <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="rounded-full bg-red-100 dark:bg-red-900/30 p-4 mb-4">
              <WifiOff className="h-8 w-8 text-red-600" />
            </div>
            <h3 className="text-lg font-semibold mb-2">Unable to connect to backend</h3>
            <p className="text-muted-foreground mb-6 max-w-sm">
              Please check your connection and try again.
            </p>
            <Button onClick={() => refetch()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Empty state
  if (systems.length === 0) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Systems</h1>
            <p className="mt-1 text-sm text-muted-foreground">Manage your system workspaces.</p>
          </div>
          <Badge variant="outline" className="border-green-500/20 bg-green-500/10 text-green-600">
            <Wifi className="h-3 w-3 mr-1" /> Connected
          </Badge>
        </div>
        <Card className="border-dashed border-border/70 bg-gradient-to-br from-card to-card/70">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="rounded-full bg-muted p-4 mb-4">
              <Server className="h-8 w-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-semibold mb-2">No systems yet</h3>
            <p className="text-muted-foreground mb-6 max-w-sm">
              Create a system workspace to begin the Compliance Engine workflow.
            </p>
            <Button asChild>
              <Link to="/company/systems/new">
                <Plus className="mr-2 h-4 w-4" />
                Create System
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Card className="border-border/50 bg-gradient-to-br from-card via-card to-card/70 backdrop-blur-sm">
        <CardContent className="p-5 md:p-6">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
            <div className="max-w-3xl space-y-3">
              <div className="flex items-center gap-3">
                <div className="rounded-xl border border-primary/20 bg-primary/10 p-3">
                  <Server className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                    Systems directory
                  </p>
                  <h1 className="text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
                    Systems
                  </h1>
                </div>
              </div>
              <p className="max-w-2xl text-sm leading-6 text-muted-foreground md:text-base">
                {stats.authorized} of {stats.total} workspaces are authorized or in monitoring, {stats.needsAction} require action, and {recentlyUpdatedCount} changed in the last 7 days.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 xl:justify-end">
              <Badge variant="outline" className={isError ? 'border-amber-500/20 bg-amber-500/10 text-amber-600' : 'border-green-500/20 bg-green-500/10 text-green-600'}>
                {isError ? <WifiOff className="mr-1 h-3 w-3" /> : <Wifi className="mr-1 h-3 w-3" />}
                {isError ? 'Connection issue' : 'Connected'}
              </Badge>
              <Button variant="outline" onClick={() => refetch()} className="border-border/70 bg-background/30">
                <RefreshCw className="mr-2 h-4 w-4" />
                Refresh
              </Button>
              <Button asChild>
                <Link to="/company/systems/new">
                  <Plus className="mr-2 h-4 w-4" />
                  Create system
                </Link>
              </Button>
            </div>
          </div>

          <div className="mt-5 grid gap-3 md:grid-cols-4">
            {[
              {
                label: 'Workspaces',
                value: stats.total,
                hint: 'Total active RMF portfolios',
                icon: Server,
                accent: 'border-primary/20 bg-primary/10 text-primary',
              },
              {
                label: 'In motion',
                value: stats.inProgress,
                hint: 'Active workflow progression',
                icon: Activity,
                accent: 'border-blue-500/20 bg-blue-500/10 text-blue-600',
              },
              {
                label: 'Authorized',
                value: stats.authorized,
                hint: 'Authorized or monitoring',
                icon: Shield,
                accent: 'border-green-500/20 bg-green-500/10 text-green-600',
              },
              {
                label: 'Needs action',
                value: stats.needsAction,
                hint: 'Awaiting early workflow decisions',
                icon: AlertTriangle,
                accent: 'border-amber-500/20 bg-amber-500/10 text-amber-600',
              },
            ].map((item) => {
              const Icon = item.icon;

              return (
                <div key={item.label} className="rounded-2xl border border-border/60 bg-background/30 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">{item.label}</p>
                      <p className="mt-3 text-3xl font-semibold text-foreground">{item.value}</p>
                      <p className="mt-2 text-xs text-muted-foreground">{item.hint}</p>
                    </div>
                    <div className={`rounded-xl border p-2.5 ${item.accent}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/50 bg-gradient-to-br from-card to-card/70">
        <CardContent className="p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-foreground">All systems</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {totalFiltered} workspace{totalFiltered === 1 ? '' : 's'} matched across the current directory.
              </p>
            </div>
            <div className="grid gap-3 md:grid-cols-12 lg:min-w-[640px]">
              <div className="md:col-span-6">
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by name, ID, or status"
                />
              </div>
              <div className="md:col-span-4">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Filter by status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    {statusOptions.map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="md:col-span-2 flex gap-2">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setQuery('');
                    setStatusFilter('all');
                  }}
                >
                  Clear
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-3">
          {pagedSystems.map((system) => (
            <Link
              key={system.system_id}
              to={`/company/systems/${system.system_id}/overview`}
              className="block"
            >
              <Card className="group border-border/50 bg-gradient-to-br from-card to-card/70 transition-colors hover:border-primary/30 cursor-pointer">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="rounded-lg bg-primary/10 p-2 text-primary">
                          <Server className="h-4 w-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-lg font-semibold text-foreground group-hover:text-primary">{system.name}</h3>
                          <p className="text-xs text-muted-foreground">{system.system_id}</p>
                        </div>
                        {getStatusBadge(system)}
                      </div>

                      {system.next_action_required && (
                        <p className="mt-3 text-sm text-muted-foreground">
                          Next action: {system.next_action_required}
                        </p>
                      )}

                      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="rounded-full border border-border/60 bg-background/30 px-2.5 py-1">
                          Owner: {system.owner_name || 'Not set'}
                        </span>
                        <span className="rounded-full border border-border/60 bg-background/30 px-2.5 py-1 capitalize">
                          {system.deployment_model || 'Not set'}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Updated {new Date(system.updated_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    <div className="ml-4 flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDeleteId(system.system_id); }}
                        className="relative z-10 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      <div className="rounded-lg border border-border/60 bg-background/30 p-2">
                        <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
      </div>

      <div className="flex items-center justify-between pt-1">
        <div className="text-sm text-muted-foreground">
          Showing {(safePage - 1) * pageSize + (totalFiltered === 0 ? 0 : 1)}-{Math.min(safePage * pageSize, totalFiltered)} of {totalFiltered}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={safePage <= 1}
          >
            Previous
          </Button>
          <span className="px-2 text-sm text-muted-foreground">
            Page {safePage} / {totalPages}
          </span>
          <Button
            variant="outline"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={safePage >= totalPages}
          >
            Next
          </Button>
        </div>
      </div>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete System?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the system. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SystemsList;
