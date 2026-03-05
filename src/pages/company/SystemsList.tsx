import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, ChevronRight, Server, RefreshCw, Wifi, WifiOff, CheckCircle2, Clock, AlertTriangle, Activity, Shield, Sparkles, ArrowRight } from 'lucide-react';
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
      <div className="max-w-5xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Compliance Engine Dashboard</h1>
            <p className="text-muted-foreground">Manage your system workspaces</p>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <Skeleton className="h-12 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="p-4">
                <Skeleton className="h-6 w-48 mb-2" />
                <Skeleton className="h-4 w-32" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  // Error state
  if (isError) {
    return (
      <div className="max-w-5xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Compliance Engine Dashboard</h1>
            <p className="text-muted-foreground">Manage your system workspaces</p>
          </div>
          <Badge variant="outline" className="text-amber-600">
            <WifiOff className="h-3 w-3 mr-1" /> Connection Error
          </Badge>
        </div>
        <Card>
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
      <div className="max-w-5xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Compliance Engine Dashboard</h1>
            <p className="text-muted-foreground">Manage your system workspaces</p>
          </div>
          <Badge variant="outline" className="text-green-600">
            <Wifi className="h-3 w-3 mr-1" /> Connected
          </Badge>
        </div>
        <Card className="border-dashed">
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
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Premium Header */}
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20">
              <Server className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h1 className="text-3xl font-bold bg-gradient-to-r from-foreground via-foreground to-foreground/70 bg-clip-text text-transparent">
                Systems
              </h1>
              <p className="text-muted-foreground">Manage your Compliance Engine system workspaces</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {isError ? (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20">
              <WifiOff className="h-3 w-3 text-amber-600" />
              <span className="text-xs font-medium text-amber-600">Offline</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/20">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span className="text-xs font-medium text-green-600">Connected</span>
            </div>
          )}
          <Button variant="ghost" size="icon" onClick={() => refetch()} title="Refresh" className="hover:bg-primary/10 hover:text-primary transition-all">
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button asChild className="shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all hover:scale-105">
            <Link to="/company/systems/new">
              <Plus className="mr-2 h-4 w-4" />
              Create System
            </Link>
          </Button>
        </div>
      </div>

      {/* Premium Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="group relative overflow-hidden border-border/50 bg-gradient-to-br from-card to-card/50 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 hover:-translate-y-1">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 border border-primary/20">
                <Server className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-3xl font-bold">{stats.total}</p>
                <p className="text-xs text-muted-foreground">Total Systems</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="group relative overflow-hidden border-blue-500/20 bg-gradient-to-br from-blue-500/5 to-card/50 hover:shadow-lg hover:shadow-blue-500/10 transition-all duration-300 hover:-translate-y-1">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-500/20 to-blue-500/5 border border-blue-500/20">
                <Activity className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-3xl font-bold text-blue-600">{stats.inProgress}</p>
                <p className="text-xs text-muted-foreground">In Progress</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="group relative overflow-hidden border-green-500/20 bg-gradient-to-br from-green-500/5 to-card/50 hover:shadow-lg hover:shadow-green-500/10 transition-all duration-300 hover:-translate-y-1">
          <div className="absolute inset-0 bg-gradient-to-br from-green-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-green-500/20 to-green-500/5 border border-green-500/20">
                <Shield className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-3xl font-bold text-green-600">{stats.authorized}</p>
                <p className="text-xs text-muted-foreground">Authorized</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card className="group relative overflow-hidden border-amber-500/20 bg-gradient-to-br from-amber-500/5 to-card/50 hover:shadow-lg hover:shadow-amber-500/10 transition-all duration-300 hover:-translate-y-1">
          <div className="absolute inset-0 bg-gradient-to-br from-amber-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-amber-500/20 to-amber-500/5 border border-amber-500/20">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <p className="text-3xl font-bold text-amber-600">{stats.needsAction}</p>
                <p className="text-xs text-muted-foreground">Needs Action</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Systems List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h2 className="text-lg font-semibold">All Systems</h2>
          </div>
          <span className="text-sm text-muted-foreground px-3 py-1 rounded-full bg-muted/50">{totalFiltered} system(s)</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search systems by name, ID, or status"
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

        <div className="space-y-3">
          {pagedSystems.map((system) => (
            <Link
              key={system.system_id}
              to={`/company/systems/${system.system_id}/overview`}
              className="block"
            >
              <Card className="group relative overflow-hidden border-border/50 bg-gradient-to-br from-card to-card/50 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 transition-all duration-300 cursor-pointer">
                <div className="absolute inset-0 bg-gradient-to-r from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 rounded-lg bg-primary/10 group-hover:bg-primary/20 transition-colors">
                          <Server className="h-4 w-4 text-primary" />
                        </div>
                        <h3 className="font-semibold truncate text-lg group-hover:text-primary transition-colors">{system.name}</h3>
                        {getStatusBadge(system)}
                      </div>
                      {system.next_action_required && (
                        <p className="text-sm text-muted-foreground mt-1 truncate pl-11">
                          <span className="text-primary">→</span> {system.next_action_required}
                        </p>
                      )}
                      <div className="flex items-center gap-4 mt-3 text-xs text-muted-foreground pl-11">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(system.created_at).toLocaleDateString()}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                          {STATE_MAP[system.current_state] || system.current_state}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 ml-4">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setDeleteId(system.system_id); }}
                        className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all relative z-10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      <div className="p-2 rounded-lg hover:bg-primary/10 transition-all">
                        <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2">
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
            <span className="text-sm text-muted-foreground px-2">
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
