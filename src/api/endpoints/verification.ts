import { apiClient } from '../client';
import type {
  VerificationSubmitRequest,
  VerificationSubmitResponse,
  VerificationStatusResponse,
  VerificationResult,
  VerificationSummary,
  OscalLinks,
} from '../types/verification';

const BASE_PATH = '/api/v1/verification';

export const verificationApi = {
  // Submit verification request
  submit: async (data: VerificationSubmitRequest): Promise<VerificationSubmitResponse> => {
    const response = await apiClient.post<VerificationSubmitResponse>(`${BASE_PATH}/submit`, data);
    return response.data;
  },

  // Submit by artifact ID (convenience)
  submitByArtifact: async (
    artifactId: string,
    baseline: string,
    skipOracle?: boolean
  ): Promise<VerificationSubmitResponse> => {
    const response = await apiClient.post<VerificationSubmitResponse>(
      `${BASE_PATH}/blockchain-integration/by-artifact/${artifactId}`,
      { baseline, skip_oracle: skipOracle }
    );
    return response.data;
  },

  // Get verification status (poll)
  getStatus: async (verificationId: string): Promise<VerificationStatusResponse> => {
    const response = await apiClient.get<VerificationStatusResponse>(`${BASE_PATH}/${verificationId}/status`);
    return response.data;
  },

  // Get verification results
  getResults: async (verificationId: string): Promise<VerificationResult> => {
    const response = await apiClient.get<VerificationResult>(`${BASE_PATH}/${verificationId}/results`);
    return response.data;
  },

  // Get verification summary by hash
  getSummary: async (artifactHash: string): Promise<VerificationSummary> => {
    const response = await apiClient.get<VerificationSummary>(`${BASE_PATH}/summary/${artifactHash}`);
    return response.data;
  },

  // Get OSCAL reports by hash
  getReports: async (artifactHash: string): Promise<OscalLinks> => {
    const response = await apiClient.get<OscalLinks>(`${BASE_PATH}/reports/${artifactHash}`);
    return response.data;
  },
};
