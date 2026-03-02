// API Layer - Export all endpoints and types

// Client
export { apiClient, formDataClient, parseApiError, checkHealth, API_BASE_URL } from './client';

// Endpoints
export { rmfSystemsApi } from './endpoints/rmf-systems';
export { artifactsApi } from './endpoints/artifacts';
export { verificationApi } from './endpoints/verification';
export { sentinelApi } from './endpoints/sentinel';

// Types - Systems
export type {
  RmfState,
  ImpactLevel,
  BaselineLevel,
  AuthorizationDecision,
  RmfSystem,
  RmfSystemListItem,
  RmfSystemListResponse,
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
  GateDetail,
  StateTransition,
  AuthorizationReviewPackage,
  AuthorizationDecisionRequest,
  AuthorizationResponse,
  MonitoringRepositoryRef,
  MonitoringEnableRequest,
  MonitoringEnableResponse,
  MonitoringRunRequest,
  MonitoringRunResponse,
  MonitoringStatusResponse,
  AgentsRegistryResponse,
  AgentsStatusResponse,
  AgentsPhaseResponse,
  AgentHealthResponse,
  AgentExecutionLogResponse,
  PaginatedResponse,
  ListParams,
} from './types/systems';

// Types - Artifacts
export type {
  ArtifactType,
  ArtifactFormat,
  Artifact,
  ArtifactUploadResponse,
  ComplianceProfile,
  ArtifactListParams,
} from './types/artifacts';

// Types - Verification
export type {
  VerificationStatus,
  VerificationSubmitRequest,
  VerificationSubmitResponse,
  VerificationStatusResponse,
  VerificationResult,
  Finding,
  OscalLinks,
  BlockchainProof,
  VerificationSummary,
} from './types/verification';

// Types - Sentinel
export type {
  SentinelStatusResponse,
  SentinelRepository,
  SentinelRepositoriesResponse,
  SentinelRepositoryRef,
  CollectEvidenceRequest,
  CollectEvidenceResponse,
  EvidenceArtifactsResponse,
  EvidenceSecretsResponse,
  EvidenceVulnerabilitiesResponse,
  DriftBaselinesResponse,
  DriftDetailsResponse,
  ComplianceFrameworksResponse,
  ComplianceCoverageResponse,
  RiskFindingCounts,
  RiskDashboardResponse,
  RepoRiskResponse,
} from './types/sentinel';
