// Artifact Types - aligned with backend API

export type ArtifactType = 'sbom' | 'smart_contract' | 'oscal' | 'policy' | 'iac' | 'other';
export type ArtifactFormat = 'cyclonedx' | 'spdx' | 'oscal' | 'json' | 'yaml' | 'text';

export interface Artifact {
  id: string;
  filename: string;
  artifact_type: ArtifactType;
  format?: ArtifactFormat;
  hash: string;
  size_bytes: number;
  ipfs_cid?: string;
  ipfs_url?: string;
  created_at: string;
  updated_at: string;
  metadata?: Record<string, unknown>;
}

export interface ArtifactUploadResponse {
  artifact_id: string;
  hash: string;
  filename: string;
  artifact_type: ArtifactType;
  ipfs_cid?: string;
  ipfs_url?: string;
}

export interface ComplianceProfile {
  id: string;
  name: string;
  description?: string;
  control_count: number;
  framework: string;
}

export interface ArtifactListParams {
  page?: number;
  page_size?: number;
  artifact_type?: ArtifactType;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}
