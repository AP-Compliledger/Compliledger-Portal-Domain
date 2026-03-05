import { apiClient } from '../client';
import type {
  RmfSystem,
  RmfSystemListItem,
  SystemCreateRequest,
  SystemUpdateRequest,
  SystemContextRequest,
  SystemContextResponse,
  CategorizationData,
  CategorizationResponse,
  LockRequest,
  LockResponse,
  BaselinePreview,
  BaselineSelectionRequest,
  BaselineResponse,
  WorkflowStatus,
  GatesStatus,
  GatesApiResponse,
  StateTransition,
  AuthorizationReviewPackage,
  AuthorizationDecisionRequest,
  AuthorizationResponse,
  MonitoringEnableRequest,
  MonitoringEnableResponse,
  MonitoringStatusResponse,
  MonitoringRunRequest,
  MonitoringRunResponse,
  AgentsRegistryResponse,
  AgentsStatusResponse,
  AgentsPhaseResponse,
  AgentHealthResponse,
  AgentExecutionLogResponse,
  PaginatedResponse,
  ListParams,
} from '../types/systems';

const BASE_PATH = '/api/v1/rmf/systems';

// System CRUD
export const rmfSystemsApi = {
  // Create a new system
  create: async (data: SystemCreateRequest): Promise<RmfSystem> => {
    const response = await apiClient.post<RmfSystem>(`${BASE_PATH}/`, data);
    return response.data;
  },

  // Submit system context (PREPARE)
  submitSystemContext: async (systemId: string, data: SystemContextRequest): Promise<SystemContextResponse> => {
    const response = await apiClient.post<SystemContextResponse>(`${BASE_PATH}/${systemId}/context`, data);
    return response.data;
  },

  // List all systems
  list: async (params?: ListParams): Promise<PaginatedResponse<RmfSystemListItem>> => {
    const response = await apiClient.get<PaginatedResponse<RmfSystemListItem>>(`${BASE_PATH}/`, { params });
    return response.data;
  },

  // Get system by ID
  get: async (systemId: string): Promise<RmfSystem> => {
    const response = await apiClient.get<RmfSystem>(`${BASE_PATH}/${systemId}`);
    return response.data;
  },

  // Update system
  update: async (systemId: string, data: SystemUpdateRequest): Promise<RmfSystem> => {
    const response = await apiClient.put<RmfSystem>(`${BASE_PATH}/${systemId}`, data);
    return response.data;
  },

  // Delete system
  delete: async (systemId: string): Promise<void> => {
    await apiClient.delete(`${BASE_PATH}/${systemId}`);
  },

  // === CATEGORIZATION ===

  // Get categorization
  getCategorization: async (systemId: string): Promise<CategorizationResponse> => {
    const response = await apiClient.get<CategorizationResponse>(`${BASE_PATH}/${systemId}/categorization`);
    return response.data;
  },

  // Submit categorization
  submitCategorization: async (systemId: string, data: CategorizationData): Promise<CategorizationResponse> => {
    const response = await apiClient.post<CategorizationResponse>(`${BASE_PATH}/${systemId}/categorization`, data);
    return response.data;
  },

  // Lock categorization (GATE 1)
  lockCategorization: async (systemId: string, data?: LockRequest): Promise<LockResponse> => {
    const response = await apiClient.put<LockResponse>(`${BASE_PATH}/${systemId}/categorization/lock`, data || {});
    return response.data;
  },

  // === BASELINE ===

  // Get baseline preview options
  getBaselinePreview: async (): Promise<BaselinePreview[]> => {
    const response = await apiClient.get<BaselinePreview[]>('/api/v1/rmf/baselines/preview');
    return response.data;
  },

  // Get baseline selection
  getBaseline: async (systemId: string): Promise<BaselineResponse> => {
    const response = await apiClient.get<BaselineResponse>(`${BASE_PATH}/${systemId}/baseline`);
    return response.data;
  },

  // Submit baseline selection
  submitBaseline: async (systemId: string, data: BaselineSelectionRequest): Promise<BaselineResponse> => {
    const response = await apiClient.post<BaselineResponse>(`${BASE_PATH}/${systemId}/baseline`, data);
    return response.data;
  },

  // Lock baseline (GATE 2)
  lockBaseline: async (systemId: string, data?: LockRequest): Promise<LockResponse> => {
    const response = await apiClient.put<LockResponse>(`${BASE_PATH}/${systemId}/baseline/lock`, data || {});
    return response.data;
  },

  // === WORKFLOW ===

  // Get workflow status
  getWorkflowStatus: async (systemId: string): Promise<WorkflowStatus> => {
    const response = await apiClient.get<WorkflowStatus>(`${BASE_PATH}/${systemId}/workflow`);
    return response.data;
  },

  // Get gates status
  getGatesStatus: async (systemId: string): Promise<GatesApiResponse> => {
    const response = await apiClient.get<GatesApiResponse>(`${BASE_PATH}/${systemId}/gates`);
    return response.data;
  },

  // Advance workflow
  advanceWorkflow: async (systemId: string, action?: string): Promise<WorkflowStatus> => {
    const response = await apiClient.post<WorkflowStatus>(`${BASE_PATH}/${systemId}/workflow/advance`, { action });
    return response.data;
  },

  // Get state transitions (audit log)
  getTransitions: async (systemId: string): Promise<StateTransition[]> => {
    const response = await apiClient.get<StateTransition[]>(`${BASE_PATH}/${systemId}/transitions`);
    return response.data;
  },

  // === AUTHORIZATION ===

  // Get authorization review package (from AuthZ API)
  getAuthorizationReview: async (systemId: string): Promise<AuthorizationReviewPackage> => {
    const response = await apiClient.get<AuthorizationReviewPackage>(`/api/v1/authz/systems/${systemId}/review-package`);
    return response.data;
  },

  // Submit authorization decision (to AuthZ API)
  submitAuthorization: async (systemId: string, data: AuthorizationDecisionRequest): Promise<AuthorizationResponse> => {
    const response = await apiClient.post<AuthorizationResponse>(`/api/v1/authz/systems/${systemId}/decision`, data);
    return response.data;
  },

  // Get authorization status (from AuthZ API)
  getAuthorization: async (systemId: string): Promise<AuthorizationResponse> => {
    const response = await apiClient.get<AuthorizationResponse>(`/api/v1/authz/systems/${systemId}/decision`);
    return response.data;
  },

  // === INGESTION (Sources & Artifacts) ===

  // Connect artifact sources
  connectSources: async (
    systemId: string,
    data: {
      sources: Array<{
        type: string;
        mode: string;
        repo?: string;
        org?: string;
        branch?: string;
        path?: string;
        token_ref?: string;
      }>;
    }
  ): Promise<{
    message: string;
    system_id: string;
    sources_connected: number;
    total_sources?: number;
    connections: Array<{
      source_id?: string;
      connection_id?: string;
      type: string;
      mode: string;
      repo?: string | null;
      org?: string | null;
      branch?: string | null;
      path?: string | null;
      token_ref?: string | null;
      status: string;
      connected_at?: string;
      produces_expected_artifacts?: string[];
    }>;
  }> => {
    const response = await apiClient.post(`${BASE_PATH}/${systemId}/sources/connect`, data);
    return response.data;
  },

  // Ingest from connected sources
  ingestSources: async (
    systemId: string,
    data?: {
      ingestion_mode?: string;
      normalize?: boolean;
      expected_artifacts?: string[];
      artifact_ids?: string[];
    }
  ): Promise<{
    message: string;
    system_id: string;
    ingest_run_id?: string;
    ingestion_mode: string;
    status?: string;
    artifacts_ingested: number;
    artifacts: Array<{
      artifact_id: string;
      type: string;
      status?: string;
      original_type?: string;
      normalized?: boolean;
      source_uploads?: string[];
      source_filename?: string | null;
    }>;
  }> => {
    const response = await apiClient.post(`${BASE_PATH}/${systemId}/sources/ingest`, data || {});
    return response.data;
  },

  attachEvidenceUploads: async (
    systemId: string,
    data: { artifact_ids: string[] }
  ): Promise<{ message?: string; system_id?: string; attached?: number }> => {
    const response = await apiClient.post<{ message?: string; system_id?: string; attached?: number }>(
      `${BASE_PATH}/${systemId}/evidence/attach`,
      data
    );
    return response.data;
  },

  // Upload artifact directly
  uploadArtifact: async (file: File, description?: string, artifactType?: string): Promise<{ artifact_id: string; artifact_hash: string; type: string; status: string; filename: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    if (description) formData.append('description', description);
    if (artifactType) formData.append('artifact_type', artifactType);
    const response = await apiClient.post<{ artifact_id: string; artifact_hash: string; type: string; status: string; filename: string }>('/api/v1/artifacts/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  // Report agent result (for ingestion completion)
  reportAgentResult: async (systemId: string, data: { agent_type: string; success: boolean; result_data?: Record<string, unknown> }): Promise<{ success: boolean; auto_advanced?: boolean; next_state?: string }> => {
    const response = await apiClient.post<{ success: boolean; auto_advanced?: boolean; next_state?: string }>(`/api/v1/rmf/agents/systems/${systemId}/result`, data);
    return response.data;
  },

  // === OSCAL DOCUMENT GENERATION (AutoDoc) ===

  // Generate Component Definition
  generateComponentDefinition: async (
    systemId: string,
    data: { controlhub_snapshot_id: string; controlhub_snapshot_hash: string; include_inventory?: boolean; include_dependencies?: boolean }
  ): Promise<{ message?: string; artifact_id: string; cd_id?: string; system_id?: string; artifact_type?: string; status?: string }> => {
    const response = await apiClient.post<{ message?: string; artifact_id: string; cd_id?: string; system_id?: string; artifact_type?: string; status?: string }>(
      `/api/v1/autodoc/systems/${systemId}/oscal/component-definition`,
      data
    );
    return response.data;
  },

  // Generate SSP (System Security Plan)
  generateSSP: async (
    systemId: string,
    data: { baseline: string; controlhub_snapshot_id: string; controlhub_snapshot_hash: string; component_definition_id?: string }
  ): Promise<{ message?: string; artifact_id: string; ssp_id?: string; system_id?: string; artifact_type?: string; status?: string }> => {
    const response = await apiClient.post<{ message?: string; artifact_id: string; ssp_id?: string; system_id?: string; artifact_type?: string; status?: string }>(
      `/api/v1/autodoc/systems/${systemId}/oscal/ssp`,
      data
    );
    return response.data;
  },

  // Generate SAP (Security Assessment Plan)
  generateSAP: async (
    systemId: string,
    data: { baseline: string; controlhub_snapshot_id: string; controlhub_snapshot_hash: string; ssp_id: string; assessment_scope?: { include_all_controls?: boolean; sampling?: string; notes?: string } }
  ): Promise<{ message?: string; artifact_id: string; sap_id?: string; system_id?: string; artifact_type?: string; status?: string }> => {
    const response = await apiClient.post<{ message?: string; artifact_id: string; sap_id?: string; system_id?: string; artifact_type?: string; status?: string }>(
      `/api/v1/autodoc/systems/${systemId}/oscal/sap`,
      data
    );
    return response.data;
  },

  // === ASSESSMENT ===

  // Run assessment
  runAssessment: async (systemId: string, data: { sap_id: string; execution_mode?: string; evidence_sources?: string[] }): Promise<{
    message?: string;
    assessment_id: string;
    id?: string;
    system_id?: string;
    sap_id?: string;
    status: string;
    agents?: Record<string, unknown>;
    findings_count?: number;
    total_controls?: number;
    passed_controls?: number;
    failed_controls?: number;
    pass_rate?: number;
  }> => {
    const response = await apiClient.post<{
      message?: string;
      assessment_id: string;
      id?: string;
      system_id?: string;
      sap_id?: string;
      status: string;
      agents?: Record<string, unknown>;
      findings_count?: number;
      total_controls?: number;
      passed_controls?: number;
      failed_controls?: number;
      pass_rate?: number;
    }>(
      `/api/v1/autodoc/systems/${systemId}/assess/run`,
      data
    );
    return response.data;
  },

  // Generate SAR (Security Assessment Report)
  generateSAR: async (systemId: string, data: { assessment_id: string; ssp_id: string; sap_id: string }): Promise<{ message?: string; artifact_id: string; sar_id?: string; system_id?: string; artifact_type?: string; status?: string }> => {
    const response = await apiClient.post<{ message?: string; artifact_id: string; sar_id?: string; system_id?: string; artifact_type?: string; status?: string }>(
      `/api/v1/autodoc/systems/${systemId}/oscal/sar`,
      data
    );
    return response.data;
  },

  // Generate POA&M (Plan of Action & Milestones)
  generatePOAM: async (systemId: string, data: { sar_id: string; ssp_id: string; baseline: string; controlhub_snapshot_id?: string; controlhub_snapshot_hash?: string }): Promise<{ message?: string; artifact_id: string; poam_id?: string; system_id?: string; artifact_type?: string; status?: string }> => {
    const response = await apiClient.post<{ message?: string; artifact_id: string; poam_id?: string; system_id?: string; artifact_type?: string; status?: string }>(
      `/api/v1/autodoc/systems/${systemId}/oscal/poam`,
      data
    );
    return response.data;
  },

  // === CONTROLHUB ===

  // Get latest ControlHub snapshot
  getLatestSnapshot: async (): Promise<{ snapshot_id: string; snapshot_hash: string; baseline: string; control_count: number; created_at: string }> => {
    const response = await apiClient.get<{ snapshot_id: string; snapshot_hash: string; baseline: string; control_count: number; created_at: string }>('/api/v1/controlhub/snapshots/latest');
    return response.data;
  },

  // Verify snapshot
  verifySnapshot: async (data: { snapshot_id: string; snapshot_hash: string }): Promise<{ valid: boolean }> => {
    const response = await apiClient.post<{ valid: boolean }>('/api/v1/controlhub/snapshots/verify', data);
    return response.data;
  },

  // === MONITORING ===

  // Enable continuous monitoring
  enableMonitoring: async (systemId: string, data: MonitoringEnableRequest): Promise<MonitoringEnableResponse> => {
    const response = await apiClient.post<MonitoringEnableResponse>(`${BASE_PATH}/${systemId}/monitor/enable`, data);
    return response.data;
  },

  // Get monitoring status
  getMonitoringStatus: async (systemId: string): Promise<MonitoringStatusResponse> => {
    const response = await apiClient.get<MonitoringStatusResponse>(`${BASE_PATH}/${systemId}/monitor/status`);
    return response.data;
  },

  // Run monitoring checks (MONITOR)
  runMonitoring: async (systemId: string, data: MonitoringRunRequest): Promise<MonitoringRunResponse> => {
    const response = await apiClient.post<MonitoringRunResponse>(`${BASE_PATH}/${systemId}/monitor/run`, data);
    return response.data;
  },

  // === AGENTS ===

  // Agents registry
  getAgentsRegistry: async (): Promise<AgentsRegistryResponse> => {
    const response = await apiClient.get<AgentsRegistryResponse>('/api/v1/agents/registry');
    return response.data;
  },

  // Agents health summary
  getAgentsStatus: async (): Promise<AgentsStatusResponse> => {
    const response = await apiClient.get<AgentsStatusResponse>('/api/v1/agents/status');
    return response.data;
  },

  // Agents for a phase (PREPARE|ASSESS|AUTHORIZE|MONITOR)
  getAgentsPhase: async (phase: string): Promise<AgentsPhaseResponse> => {
    const response = await apiClient.get<AgentsPhaseResponse>(`/api/v1/agents/phase/${phase}`);
    return response.data;
  },

  // Agent health
  getAgentHealth: async (agent: string): Promise<AgentHealthResponse> => {
    const response = await apiClient.get<AgentHealthResponse>(`/api/v1/agents/health/${agent}`);
    return response.data;
  },

  // Agent execution log for a system
  getAgentExecutionLog: async (systemId: string): Promise<AgentExecutionLogResponse> => {
    const response = await apiClient.get<AgentExecutionLogResponse>(`/api/v1/agents/execution-log/${systemId}`);
    return response.data;
  },

  // === OSCAL ARTIFACTS ===

  // Get OSCAL artifact
  getArtifact: async (artifactId: string): Promise<{ artifact_id: string; artifact_type: string; oscal_json: Record<string, unknown>; created_at: string; controlhub_snapshot_id?: string }> => {
    const response = await apiClient.get<{ artifact_id: string; artifact_type: string; oscal_json: Record<string, unknown>; created_at: string; controlhub_snapshot_id?: string }>(`/api/v1/oscal/artifacts/${artifactId}`);
    return response.data;
  },

  // Validate OSCAL
  validateOSCAL: async (data: { model_type: string; oscal_json: Record<string, unknown> }): Promise<{ valid: boolean; model_type: string; errors?: string[] }> => {
    const response = await apiClient.post<{ valid: boolean; model_type: string; errors?: string[] }>('/api/v1/oscal/validate', data);
    return response.data;
  },
};
