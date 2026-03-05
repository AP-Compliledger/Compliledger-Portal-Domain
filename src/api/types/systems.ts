// RMF System Types - aligned with backend API

export type RmfState =
  | 'system_created'
  | 'system_context_draft'
  | 'categorization_pending'
  | 'categorization_locked'
  | 'baseline_selected'
  | 'baseline_locked'
  | 'sources_connected'
  | 'artifacts_ingested'
  | 'cd_generation_in_progress'
  | 'cd_generated'
  | 'ssp_generation_in_progress'
  | 'ssp_generated'
  | 'sap_generation_in_progress'
  | 'sap_generated'
  | 'assessment_ready'
  | 'assessment_in_progress'
  | 'assessment_complete'
  | 'sar_generated'
  | 'poam_generated'
  | 'authorization_pending'
  | 'authorized'
  | 'continuous_monitoring';

export type ImpactLevel = 'LOW' | 'MODERATE' | 'HIGH';
export type BaselineLevel = 'LOW' | 'MODERATE' | 'HIGH';
export type AuthorizationDecision = 'AUTHORIZED' | 'AUTHORIZED_WITH_CONDITIONS' | 'NOT_AUTHORIZED';

// System Create Request (aligned with backend SystemCreate schema)
export interface SystemCreateRequest {
  name: string;
  description?: string;
  owner_name?: string;
  owner_email?: string;
  deployment_model?: 'cloud' | 'on-prem' | 'hybrid';
  mission_purpose?: string;
  boundary?: string;
  metadata?: Record<string, unknown>;
}

// System Update Request (aligned with backend SystemUpdate schema)
export interface SystemUpdateRequest {
  name?: string;
  description?: string;
  owner_name?: string;
  owner_email?: string;
  deployment_model?: 'cloud' | 'on-prem' | 'hybrid';
  mission_purpose?: string;
  boundary?: string;
  metadata?: Record<string, unknown>;
}

export interface SystemContextRequest {
  description?: string;
  system_boundary?: string;
  deployment_model?: 'cloud' | 'on-prem' | 'hybrid' | string;
  data_types?: string[];
  user_types?: string[];
  interconnections?: string[];
  artifact_sources_expected?: string[];
}

export interface SystemContextResponse {
  message: string;
  system_id: string;
  current_state?: RmfState;
  next_action?: string;
}

// Workflow object from system response
export interface SystemWorkflow {
  current_state: RmfState;
  gates_passed: Record<string, boolean>;
  next_action_required?: string;
  blocking_reason?: string | null;
  available_transitions: string[];
  updated_at: string;
  updated_by: string;
}

// System Response (aligned with backend API)
export interface RmfSystem {
  system_id: string;
  name: string;
  description?: string;
  owner_name?: string;
  owner_email?: string;
  deployment_model?: 'cloud' | 'on-prem' | 'hybrid' | null;
  mission_purpose?: string;
  boundary?: string;
  extra_data?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  // Workflow is nested in the response
  workflow?: SystemWorkflow;
  artifacts?: Record<string, unknown>;
  // Legacy flat fields (for backwards compatibility)
  current_state?: RmfState;
  next_action_required?: string;
  gates_passed?: Record<string, boolean>;
  metadata?: Record<string, unknown>;
}

// System List Item (from /api/v1/rmf/systems/ endpoint)
export interface RmfSystemListItem {
  system_id: string;
  name: string;
  owner_name?: string;
  deployment_model?: 'cloud' | 'on-prem' | 'hybrid' | null;
  current_state: RmfState;
  next_action_required?: string;
  gates_passed?: Record<string, boolean>;
  created_at: string;
  updated_at: string;
}

// System List Response
export interface RmfSystemListResponse {
  items: RmfSystemListItem[];
  total: number;
  skip: number;
  limit: number;
}

// Categorization (aligned with backend CategorizationData schema)
// Backend expects lowercase impact levels: 'low' | 'moderate' | 'high'
export interface CategorizationData {
  confidentiality: string; // 'low' | 'moderate' | 'high'
  integrity: string; // 'low' | 'moderate' | 'high'
  availability: string; // 'low' | 'moderate' | 'high'
  rationale: string; // min 10 chars required
  information_types?: string[];
  privacy_applicable?: boolean;
  pia_required?: boolean;
}

// Backend categorization response structure
export interface CategorizationResponseData {
  confidentiality: string;
  integrity: string;
  availability: string;
  information_types: string[];
  privacy_applicable: boolean;
  pia_required: boolean;
  rationale: string;
}

export interface CategorizationResponse {
  decision_id: string;
  system_id: string;
  data: CategorizationResponseData;
  overall_impact_level: string;
  is_locked: boolean;
  approved_by?: string;
  approved_at?: string;
  notes?: string;
}

// Lock Request (aligned with backend CategorizationLock schema)
export interface LockRequest {
  user_id: string;
  user_name: string;
  notes?: string;
}

export interface LockResponse {
  is_locked: boolean;
  locked_by: string;
  locked_at: string;
  current_state: RmfState;
}

// Baseline
export interface BaselinePreview {
  baseline: BaselineLevel;
  control_count: number;
  families: string[];
  description: string;
}

export interface BaselineSelectionRequest {
  baseline: BaselineLevel;
  justification: string;
  tailoring_notes?: string;
}

export interface BaselineInfo {
  name: string;
  description: string;
  control_count: number;
  control_families: number;
  typical_use: string;
  authorization_duration_months: number;
}

export interface BaselineResponse {
  decision_id: string;
  system_id: string;
  baseline: BaselineLevel;
  justification: string;
  tailoring_notes?: string;
  baseline_info: BaselineInfo;
  is_locked: boolean;
  approved_by?: string;
  approved_at?: string;
  notes?: string;
}

// Workflow
export interface WorkflowStatus {
  system_id: string;
  current_state: RmfState;
  next_action: string;
  blocking_reason?: string;
  gates: GatesStatus;
  progress_percentage: number;
}

// Gate status from /gates endpoint
export interface GateDetail {
  status: 'passed' | 'pending' | 'not_started';
  required_for?: string[];
  decision_data?: Record<string, unknown>;
  locked?: boolean;
  locked_at?: string | null;
  locked_by?: string | null;
  is_immutable?: boolean;
}

// Response from /api/v1/rmf/systems/{system_id}/gates
export interface GatesApiResponse {
  system_id: string;
  all_gates_passed: boolean;
  gates: {
    categorization: GateDetail;
    baseline: GateDetail;
    authorization: GateDetail;
  };
}

export interface MonitoringRepositoryRef {
  owner: string;
  repo: string;
  branch?: string;
}

export interface MonitoringEnableRequest {
  enabled: boolean;
  cadence?: string;
  signals?: string[];
}

export interface MonitoringEnableResponse {
  message?: string;
  config_id?: string;
  system_id: string;
  enabled: boolean;
  cadence?: string;
  signals?: string[];
  github_sentinel_enabled?: boolean;
  repositories_count?: number;
}

export interface MonitoringRunRequest {
  repositories: MonitoringRepositoryRef[];
  check_drift?: boolean;
  check_vulnerabilities?: boolean;
  check_secrets?: boolean;
}

export interface MonitoringRunResponse {
  system_id: string;
  monitored_at: string;
  status: string;
  drift_detected: boolean;
  new_vulnerabilities: number;
  new_secrets: number;
  repositories: Array<Record<string, unknown>>;
  alerts: Array<Record<string, unknown>>;
  agent_monitoring?: Record<string, unknown>;
  agents_called?: Array<Record<string, unknown>>;
}

export interface MonitoringStatusResponse {
  config_id?: string;
  system_id: string;
  enabled: boolean;
  cadence?: string;
  signals?: string[];
  repositories?: unknown[];
  created_at?: string;
  github_sentinel_enabled?: boolean;
  latest_check?: Record<string, unknown>;
}

export interface AgentsRegistryResponse {
  agents: Array<Record<string, unknown>>;
}

export interface AgentsStatusResponse {
  agents: Array<Record<string, unknown>>;
}

export interface AgentsPhaseResponse {
  phase: string;
  agents: Array<Record<string, unknown>>;
}

export interface AgentHealthResponse {
  agent: string;
  healthy: boolean;
  url?: string;
  checked_at?: string;
}

export interface AgentExecutionLogResponse {
  system_id: string;
  entries: Array<Record<string, unknown>>;
  total?: number;
}

// Legacy GatesStatus for backwards compatibility
export interface GatesStatus {
  categorization: {
    is_locked: boolean;
    locked_by?: string;
    locked_at?: string;
  };
  baseline: {
    is_locked: boolean;
    locked_by?: string;
    locked_at?: string;
  };
  authorization: {
    is_authorized: boolean;
    decision?: AuthorizationDecision;
    authorized_by?: string;
    authorized_at?: string;
  };
}

export interface StateTransition {
  id: string;
  from_state: RmfState;
  to_state: RmfState;
  triggered_by: string;
  reason?: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

// Artifact reference in review package (nested format from backend)
interface ArtifactRef {
  artifact_id: string;
  type: string;
  status: string;
  version: number;
}

// Authorization
export interface AuthorizationReviewPackage {
  system_id: string;
  system_name: string;
  categorization?: {
    confidentiality: string;
    integrity: string;
    availability: string;
  };
  baseline?: string;
  gates?: {
    categorization: boolean;
    baseline: boolean;
  };
  ready_for_authorization?: boolean;
  // Backend returns nested artifact format
  artifacts: {
    cd?: ArtifactRef;
    ssp?: ArtifactRef;
    sap?: ArtifactRef;
    sar?: ArtifactRef;
    poam?: ArtifactRef;
    // Also support flat format for backward compatibility
    ssp_id?: string;
    sar_id?: string;
    poam_id?: string;
    cd_id?: string;
    sap_id?: string;
  };
  assessment_summary?: {
    total_controls: number;
    passed: number;
    failed: number;
    pass_rate: number;
  };
  open_poam_items?: number;
  risk_level?: string;
  controlhub_snapshot?: {
    snapshot_id: string;
    snapshot_hash: string;
  };
}

export interface AuthorizationDecisionRequest {
  ao_user: {
    user_id: string;
    user_name: string;
  };
  decision: string;
  decision_date: string;
  rationale: string;
  artifacts?: Record<string, string>;
  controlhub_snapshot?: {
    snapshot_id: string;
    snapshot_hash: string;
  };
}

export interface AuthorizationResponse {
  decision_id: string;
  system_id: string;
  decision: string;
  decision_date?: string;
  ao_user?: {
    user_id: string;
    user_name: string;
  };
  rationale?: string;
  artifacts?: Record<string, string>;
  controlhub_snapshot?: {
    snapshot_id: string;
    snapshot_hash: string;
  };
  created_at?: string;
  // Legacy fields for backward compatibility
  ao_user_id?: string;
  ao_name?: string;
  authorized_at?: string;
  expiration_date?: string;
  conditions?: string[];
  is_immutable?: boolean;
}

// Pagination
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  // Backend commonly uses skip/limit
  skip?: number;
  limit?: number;
  // Some endpoints may use page/page_size
  page?: number;
  page_size?: number;
  total_pages?: number;
}

export interface ListParams {
  // Backend commonly uses skip/limit
  skip?: number;
  limit?: number;
  // Some endpoints may use page/page_size
  page?: number;
  page_size?: number;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
}
