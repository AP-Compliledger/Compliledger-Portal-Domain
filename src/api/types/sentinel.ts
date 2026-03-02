export interface SentinelStatusResponse {
  service: string;
  base_url: string;
  health: {
    status: string;
    uptime_seconds: number;
    prometheus_available: boolean;
    started_at: string;
    database: string;
  };
  version: {
    version: string;
    build?: string;
    api_version?: string;
    capabilities?: string[];
    rmf_integration?: boolean;
  };
  timestamp: string;
}

export interface SentinelRepository {
  id: string;
  owner: string;
  name: string;
  full_name: string;
  branch?: string;
  status?: string;
  last_scan?: string;
  risk_score?: number;
  risk_level?: string;
  vulnerabilities?: number;
  drift_percentage?: number;
  compliance_score?: number;
  commits?: number;
  last_commit?: string;
  created_at?: string;
  updated_at?: string;
  did?: string;
  github_data?: Record<string, unknown>;
  stars?: number;
  forks?: number;
  language?: string;
  description?: string;
  monitoring_enabled?: boolean;
  monitoring_frequency?: string;
}

export interface SentinelRepositoriesResponse {
  repositories: SentinelRepository[];
  total: number;
}

export interface SentinelRepositoryRef {
  owner: string;
  repo: string;
  branch?: string;
}

export interface CollectEvidenceRequest {
  system_id: string;
  repositories: SentinelRepositoryRef[];
  evidence_types: string[];
}

export interface CollectEvidenceResponse {
  system_id: string;
  collected_at: string;
  repositories: Array<Record<string, unknown>>;
  summary?: Record<string, unknown>;
}

export interface EvidenceArtifactsResponse {
  artifacts: Array<Record<string, unknown>>;
}

export interface EvidenceSecretsResponse {
  count: number;
  secrets: Array<Record<string, unknown>>;
}

export interface EvidenceVulnerabilitiesResponse {
  vulnerabilities: Array<Record<string, unknown>>;
  count: number;
}

export interface DriftBaselinesResponse {
  baselines: {
    baselines: Array<Record<string, unknown>>;
    total: number;
  };
}

export interface DriftDetailsResponse {
  drift_status: string;
  drift_percentage: number;
  total_resources: number;
  drifted_resources: number;
  added_resources: number;
  removed_resources: number;
  modified_resources: number;
  critical_drifts: number;
  high_drifts: number;
  medium_drifts: number;
  low_drifts: number;
  baselines: Array<Record<string, unknown>>;
}

export interface ComplianceFrameworksResponse {
  frameworks: Array<Record<string, unknown>>;
}

export interface ComplianceCoverageResponse {
  framework: string;
  coverage: string | number;
  error?: string;
}

export interface RiskFindingCounts {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export interface RiskDashboardResponse {
  overall_risk_score: number;
  security_score: number;
  compliance_score: number;
  operational_score: number;
  risk_level: string;
  trend?: string;
  findings: RiskFindingCounts;
  vulnerabilities: Array<Record<string, unknown>>;
  compliance_frameworks?: Array<Record<string, unknown>>;
}

export type RepoRiskResponse = RiskDashboardResponse;
