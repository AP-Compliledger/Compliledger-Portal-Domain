import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { verificationApi, parseApiError } from '@/api';
import type { VerificationSubmitRequest } from '@/api';
import { useToast } from '@/hooks/use-toast';

// Query Keys
export const verificationKeys = {
  all: ['verification'] as const,
  status: (id: string) => [...verificationKeys.all, 'status', id] as const,
  results: (id: string) => [...verificationKeys.all, 'results', id] as const,
  summary: (hash: string) => [...verificationKeys.all, 'summary', hash] as const,
  reports: (hash: string) => [...verificationKeys.all, 'reports', hash] as const,
};

// Submit Verification
export function useSubmitVerification() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: (data: VerificationSubmitRequest) => verificationApi.submit(data),
    onSuccess: (response) => {
      toast({
        title: 'Verification started',
        description: `Verification ID: ${response.verification_id}`,
      });
    },
    onError: (error) => {
      toast({
        title: 'Failed to start verification',
        description: parseApiError(error),
        variant: 'destructive',
      });
    },
  });
}

// Submit Verification by Artifact (convenience)
export function useSubmitByArtifact() {
  const { toast } = useToast();

  return useMutation({
    mutationFn: ({
      artifactId,
      baseline,
      skipOracle,
    }: {
      artifactId: string;
      baseline: string;
      skipOracle?: boolean;
    }) => verificationApi.submitByArtifact(artifactId, baseline, skipOracle),
    onSuccess: (response) => {
      toast({
        title: 'Verification started',
        description: `Processing artifact: ${response.artifact_hash?.slice(0, 12)}...`,
      });
    },
    onError: (error) => {
      toast({
        title: 'Failed to start verification',
        description: parseApiError(error),
        variant: 'destructive',
      });
    },
  });
}

// Poll Verification Status
export function useVerificationStatus(verificationId: string, enabled = true) {
  return useQuery({
    queryKey: verificationKeys.status(verificationId),
    queryFn: () => verificationApi.getStatus(verificationId),
    enabled: enabled && !!verificationId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      // Stop polling when complete or failed
      if (status === 'verified' || status === 'failed') {
        return false;
      }
      return 3000; // Poll every 3 seconds
    },
  });
}

// Get Verification Results
export function useVerificationResults(verificationId: string, enabled = true) {
  return useQuery({
    queryKey: verificationKeys.results(verificationId),
    queryFn: () => verificationApi.getResults(verificationId),
    enabled: enabled && !!verificationId,
  });
}

// Get Verification Summary by Hash
export function useVerificationSummary(artifactHash: string, enabled = true) {
  return useQuery({
    queryKey: verificationKeys.summary(artifactHash),
    queryFn: () => verificationApi.getSummary(artifactHash),
    enabled: enabled && !!artifactHash,
  });
}

// Get OSCAL Reports by Hash
export function useOscalReports(artifactHash: string, enabled = true) {
  return useQuery({
    queryKey: verificationKeys.reports(artifactHash),
    queryFn: () => verificationApi.getReports(artifactHash),
    enabled: enabled && !!artifactHash,
  });
}

// Hook to handle full verification flow with polling
export function useVerificationFlow() {
  const queryClient = useQueryClient();
  const submitMutation = useSubmitByArtifact();

  const startVerification = async (
    artifactId: string,
    baseline: string,
    skipOracle?: boolean
  ) => {
    const response = await submitMutation.mutateAsync({
      artifactId,
      baseline,
      skipOracle,
    });
    return response;
  };

  const invalidateResults = (verificationId: string) => {
    queryClient.invalidateQueries({ queryKey: verificationKeys.status(verificationId) });
    queryClient.invalidateQueries({ queryKey: verificationKeys.results(verificationId) });
  };

  return {
    startVerification,
    invalidateResults,
    isSubmitting: submitMutation.isPending,
    submitError: submitMutation.error,
  };
}
