import { apiClient } from '../client';
import type {
  SentinelStatusResponse,
  SentinelRepositoriesResponse,
  CollectEvidenceRequest,
  CollectEvidenceResponse,
  EvidenceArtifactsResponse,
  EvidenceSecretsResponse,
  EvidenceVulnerabilitiesResponse,
  DriftBaselinesResponse,
  DriftDetailsResponse,
  ComplianceFrameworksResponse,
  ComplianceCoverageResponse,
  RiskDashboardResponse,
  RepoRiskResponse,
} from '../types/sentinel';

const BASE_PATH = '/api/v1/sentinel';

export const sentinelApi = {
  getSentinelStatus: async (): Promise<SentinelStatusResponse> => {
    const response = await apiClient.get<SentinelStatusResponse>(`${BASE_PATH}/status`);
    return response.data;
  },

  getRepositories: async (): Promise<SentinelRepositoriesResponse> => {
    const response = await apiClient.get<SentinelRepositoriesResponse>(`${BASE_PATH}/repositories`);
    return response.data;
  },

  collectEvidence: async (data: CollectEvidenceRequest): Promise<CollectEvidenceResponse> => {
    const response = await apiClient.post<CollectEvidenceResponse>(`${BASE_PATH}/evidence/collect`, data);
    return response.data;
  },

  getEvidenceArtifacts: async (owner: string, repo: string): Promise<EvidenceArtifactsResponse> => {
    const response = await apiClient.get<EvidenceArtifactsResponse>(`${BASE_PATH}/evidence/${owner}/${repo}/artifacts`);
    return response.data;
  },

  getEvidenceSecrets: async (owner: string, repo: string): Promise<EvidenceSecretsResponse> => {
    const response = await apiClient.get<EvidenceSecretsResponse>(`${BASE_PATH}/evidence/${owner}/${repo}/secrets`);
    return response.data;
  },

  getEvidenceVulnerabilities: async (owner: string, repo: string): Promise<EvidenceVulnerabilitiesResponse> => {
    const response = await apiClient.get<EvidenceVulnerabilitiesResponse>(
      `${BASE_PATH}/evidence/${owner}/${repo}/vulnerabilities`
    );
    return response.data;
  },

  getDriftBaselines: async (): Promise<DriftBaselinesResponse> => {
    const response = await apiClient.get<DriftBaselinesResponse>(`${BASE_PATH}/drift/baselines`);
    return response.data;
  },

  getDriftDetails: async (owner: string, repo: string): Promise<DriftDetailsResponse> => {
    const response = await apiClient.get<DriftDetailsResponse>(`${BASE_PATH}/drift/${owner}/${repo}`);
    return response.data;
  },

  getComplianceFrameworks: async (): Promise<ComplianceFrameworksResponse> => {
    const response = await apiClient.get<ComplianceFrameworksResponse>(`${BASE_PATH}/compliance/frameworks`);
    return response.data;
  },

  getComplianceCoverage: async (framework: string, owner: string, repo: string): Promise<ComplianceCoverageResponse> => {
    const response = await apiClient.get<ComplianceCoverageResponse>(`${BASE_PATH}/compliance/${framework}/coverage`, {
      params: { owner, repo },
    });
    return response.data;
  },

  getRiskDashboard: async (): Promise<RiskDashboardResponse> => {
    const response = await apiClient.get<RiskDashboardResponse>(`${BASE_PATH}/risk/dashboard`);
    return response.data;
  },

  getRepoRisk: async (owner: string, repo: string): Promise<RepoRiskResponse> => {
    const response = await apiClient.get<RepoRiskResponse>(`${BASE_PATH}/risk/${owner}/${repo}`);
    return response.data;
  },
};
