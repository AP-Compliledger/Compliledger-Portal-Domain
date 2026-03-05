import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { rmfSystemsApi, parseApiError } from '@/api';
import type {
  RmfSystem,
  SystemCreateRequest,
  SystemUpdateRequest,
  CategorizationData,
  BaselineSelectionRequest,
  LockRequest,
  ListParams,
} from '@/api';
import { useToast } from '@/hooks/use-toast';

// Query Keys
export const systemsKeys = {
  all: ['systems'] as const,
  lists: () => [...systemsKeys.all, 'list'] as const,
  list: (params?: ListParams) => [...systemsKeys.lists(), params] as const,
  listAll: () => [...systemsKeys.lists(), 'all'] as const,
  details: () => [...systemsKeys.all, 'detail'] as const,
  detail: (id: string) => [...systemsKeys.details(), id] as const,
  categorization: (id: string) => [...systemsKeys.detail(id), 'categorization'] as const,
  baseline: (id: string) => [...systemsKeys.detail(id), 'baseline'] as const,
  workflow: (id: string) => [...systemsKeys.detail(id), 'workflow'] as const,
  gates: (id: string) => [...systemsKeys.detail(id), 'gates'] as const,
  transitions: (id: string) => [...systemsKeys.detail(id), 'transitions'] as const,
};

// List Systems
export function useSystems(params?: ListParams) {
  return useQuery({
    queryKey: systemsKeys.list(params),
    queryFn: () => rmfSystemsApi.list(params),
  });
}

export function useAllSystems() {
  return useQuery({
    queryKey: systemsKeys.listAll(),
    queryFn: async () => {
      const chunkSize = 100;
      const first = await rmfSystemsApi.list({ skip: 0, limit: chunkSize });
      const total = typeof first.total === 'number' ? first.total : first.items.length;
      const items = [...(first.items || [])];

      let safety = 0;
      while (items.length < total) {
        safety += 1;
        if (safety > 100) break;
        const next = await rmfSystemsApi.list({ skip: items.length, limit: chunkSize });
        const nextItems = next.items || [];
        if (nextItems.length === 0) break;
        items.push(...nextItems);
      }

      return {
        ...first,
        items,
        total,
        skip: 0,
        limit: items.length,
      };
    },
  });
}

// Get Single System
export function useSystem(systemId: string) {
  return useQuery({
    queryKey: systemsKeys.detail(systemId),
    queryFn: () => rmfSystemsApi.get(systemId),
    enabled: !!systemId,
  });
}

// Create System
export function useCreateSystem() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: SystemCreateRequest) => rmfSystemsApi.create(data),
    onSuccess: (newSystem) => {
      queryClient.invalidateQueries({ queryKey: systemsKeys.lists() });
      toast({
        title: 'System created',
        description: `${newSystem.name} has been created successfully.`,
      });
    },
    onError: (error) => {
      toast({
        title: 'Failed to create system',
        description: parseApiError(error),
        variant: 'destructive',
      });
    },
  });
}

// Update System
export function useUpdateSystem(systemId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: SystemUpdateRequest) => rmfSystemsApi.update(systemId, data),
    onSuccess: (updatedSystem) => {
      queryClient.invalidateQueries({ queryKey: systemsKeys.detail(systemId) });
      queryClient.invalidateQueries({ queryKey: systemsKeys.lists() });
      toast({
        title: 'System updated',
        description: `${updatedSystem.name} has been updated.`,
      });
    },
    onError: (error) => {
      toast({
        title: 'Failed to update system',
        description: parseApiError(error),
        variant: 'destructive',
      });
    },
  });
}

// Delete System
export function useDeleteSystem() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (systemId: string) => rmfSystemsApi.delete(systemId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: systemsKeys.lists() });
      toast({
        title: 'System deleted',
        description: 'The system has been deleted.',
      });
    },
    onError: (error) => {
      toast({
        title: 'Failed to delete system',
        description: parseApiError(error),
        variant: 'destructive',
      });
    },
  });
}

// Get Categorization
export function useCategorization(systemId: string) {
  return useQuery({
    queryKey: systemsKeys.categorization(systemId),
    queryFn: async () => {
      try {
        return await rmfSystemsApi.getCategorization(systemId);
      } catch (error: any) {
        // Return null for 404 (no categorization yet)
        if (error?.response?.status === 404) {
          return null;
        }
        throw error;
      }
    },
    enabled: !!systemId,
  });
}

// Submit Categorization
export function useSubmitCategorization(systemId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: CategorizationData) => rmfSystemsApi.submitCategorization(systemId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: systemsKeys.categorization(systemId) });
      queryClient.invalidateQueries({ queryKey: systemsKeys.workflow(systemId) });
      toast({
        title: 'Categorization saved',
        description: 'System categorization has been updated.',
      });
    },
    onError: (error) => {
      toast({
        title: 'Failed to save categorization',
        description: parseApiError(error),
        variant: 'destructive',
      });
    },
  });
}

// Lock Categorization (Gate 1)
export function useLockCategorization(systemId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data?: LockRequest) => rmfSystemsApi.lockCategorization(systemId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: systemsKeys.categorization(systemId) });
      queryClient.invalidateQueries({ queryKey: systemsKeys.workflow(systemId) });
      queryClient.invalidateQueries({ queryKey: systemsKeys.gates(systemId) });
      queryClient.invalidateQueries({ queryKey: systemsKeys.detail(systemId) });
      toast({
        title: 'Categorization locked',
        description: 'Gate 1 complete. Categorization is now immutable.',
      });
    },
    onError: (error) => {
      toast({
        title: 'Failed to lock categorization',
        description: parseApiError(error),
        variant: 'destructive',
      });
    },
  });
}

// Get Baseline
export function useBaseline(systemId: string) {
  return useQuery({
    queryKey: systemsKeys.baseline(systemId),
    queryFn: async () => {
      try {
        return await rmfSystemsApi.getBaseline(systemId);
      } catch (error: any) {
        // Return null for 404 (no baseline yet)
        if (error?.response?.status === 404) {
          return null;
        }
        throw error;
      }
    },
    enabled: !!systemId,
  });
}

// Get Baseline Preview Options
export function useBaselinePreview() {
  return useQuery({
    queryKey: ['baselines', 'preview'],
    queryFn: () => rmfSystemsApi.getBaselinePreview(),
  });
}

// Submit Baseline
export function useSubmitBaseline(systemId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: BaselineSelectionRequest) => rmfSystemsApi.submitBaseline(systemId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: systemsKeys.baseline(systemId) });
      queryClient.invalidateQueries({ queryKey: systemsKeys.workflow(systemId) });
      toast({
        title: 'Baseline saved',
        description: 'FedRAMP baseline has been selected.',
      });
    },
    onError: (error) => {
      toast({
        title: 'Failed to save baseline',
        description: parseApiError(error),
        variant: 'destructive',
      });
    },
  });
}

// Lock Baseline (Gate 2)
export function useLockBaseline(systemId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data?: LockRequest) => rmfSystemsApi.lockBaseline(systemId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: systemsKeys.baseline(systemId) });
      queryClient.invalidateQueries({ queryKey: systemsKeys.workflow(systemId) });
      queryClient.invalidateQueries({ queryKey: systemsKeys.gates(systemId) });
      queryClient.invalidateQueries({ queryKey: systemsKeys.detail(systemId) });
      toast({
        title: 'Baseline locked',
        description: 'Gate 2 complete. Baseline selection is now immutable.',
      });
    },
    onError: (error) => {
      toast({
        title: 'Failed to lock baseline',
        description: parseApiError(error),
        variant: 'destructive',
      });
    },
  });
}

// Get Workflow Status
export function useWorkflowStatus(systemId: string) {
  return useQuery({
    queryKey: systemsKeys.workflow(systemId),
    queryFn: () => rmfSystemsApi.getWorkflowStatus(systemId),
    enabled: !!systemId,
    refetchInterval: 10000, // Poll every 10 seconds
  });
}

// Get Gates Status
export function useGatesStatus(systemId: string) {
  return useQuery({
    queryKey: systemsKeys.gates(systemId),
    queryFn: () => rmfSystemsApi.getGatesStatus(systemId),
    enabled: !!systemId,
  });
}

// Get State Transitions (Audit Log)
export function useTransitions(systemId: string) {
  return useQuery({
    queryKey: systemsKeys.transitions(systemId),
    queryFn: () => rmfSystemsApi.getTransitions(systemId),
    enabled: !!systemId,
  });
}

// === CONTROL HUB HOOKS ===

// Query keys for Control Hub
export const controlHubKeys = {
  all: ['controlhub'] as const,
  snapshot: () => [...controlHubKeys.all, 'snapshot'] as const,
  latest: () => [...controlHubKeys.snapshot(), 'latest'] as const,
};

// Get Latest Control Hub Snapshot (static data - long cache)
export function useLatestSnapshot() {
  return useQuery({
    queryKey: controlHubKeys.latest(),
    queryFn: () => rmfSystemsApi.getLatestSnapshot(),
    // Control Hub snapshots are static - cache for 30 minutes
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });
}

// Verify Control Hub Snapshot
export function useVerifySnapshot() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: { snapshot_id: string; snapshot_hash: string }) =>
      rmfSystemsApi.verifySnapshot(data),
    onSuccess: (result) => {
      if (result.valid) {
        toast({
          title: 'Snapshot Verified',
          description: 'Control Hub snapshot integrity confirmed.',
        });
      } else {
        toast({
          title: 'Verification Failed',
          description: 'Snapshot hash does not match.',
          variant: 'destructive',
        });
      }
    },
    onError: (error) => {
      toast({
        title: 'Verification Error',
        description: parseApiError(error),
        variant: 'destructive',
      });
    },
  });
}

// === MONITORING HOOKS ===

// Get Monitoring Status
export function useMonitoringStatus(systemId: string) {
  return useQuery({
    queryKey: [...systemsKeys.detail(systemId), 'monitoring'],
    queryFn: () => rmfSystemsApi.getMonitoringStatus(systemId),
    enabled: !!systemId,
    // Monitoring data changes frequently - short cache
    staleTime: 30 * 1000,
  });
}

// Enable/Disable Monitoring
export function useEnableMonitoring(systemId: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: { enabled: boolean; cadence?: string; signals?: string[] }) =>
      rmfSystemsApi.enableMonitoring(systemId, data),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: [...systemsKeys.detail(systemId), 'monitoring'] });
      toast({
        title: result.enabled ? 'Monitoring Enabled' : 'Monitoring Disabled',
        description: result.enabled
          ? 'Continuous monitoring is now active.'
          : 'Continuous monitoring has been paused.',
      });
    },
    onError: (error) => {
      toast({
        title: 'Failed to update monitoring',
        description: parseApiError(error),
        variant: 'destructive',
      });
    },
  });
}
