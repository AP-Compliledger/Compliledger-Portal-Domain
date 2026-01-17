import { apiClient, formDataClient } from '../client';
import type {
  Artifact,
  ArtifactUploadResponse,
  ComplianceProfile,
  ArtifactListParams,
} from '../types/artifacts';
import type { PaginatedResponse } from '../types/systems';

const BASE_PATH = '/api/v1/artifacts';

export const artifactsApi = {
  // Upload artifact (multipart form)
  upload: async (file: File, artifactType?: string): Promise<ArtifactUploadResponse> => {
    const formData = new FormData();
    formData.append('file', file);
    if (artifactType) {
      formData.append('artifact_type', artifactType);
    }
    const response = await formDataClient.post<ArtifactUploadResponse>(`${BASE_PATH}/upload`, formData);
    return response.data;
  },

  // List artifacts
  list: async (params?: ArtifactListParams): Promise<PaginatedResponse<Artifact>> => {
    const response = await apiClient.get<PaginatedResponse<Artifact>>(`${BASE_PATH}/`, { params });
    return response.data;
  },

  // Get artifact by ID
  get: async (artifactId: string): Promise<Artifact> => {
    const response = await apiClient.get<Artifact>(`${BASE_PATH}/${artifactId}`);
    return response.data;
  },

  // Get artifact by hash (public lookup)
  getByHash: async (hash: string): Promise<Artifact> => {
    const response = await apiClient.get<Artifact>(`${BASE_PATH}/by-hash/${hash}`);
    return response.data;
  },

  // Get compliance profiles
  getProfiles: async (): Promise<ComplianceProfile[]> => {
    const response = await apiClient.get<ComplianceProfile[]>(`${BASE_PATH}/profiles`);
    return response.data;
  },

  // Delete artifact
  delete: async (artifactId: string): Promise<void> => {
    await apiClient.delete(`${BASE_PATH}/${artifactId}`);
  },
};
