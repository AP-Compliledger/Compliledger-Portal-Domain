// ============================================================================
// MOCK DATA: Reg S-P Controls (12)
// ============================================================================
export const REG_SP_CONTROLS = [
  { controlId: 'SEC-REG-SP-GOVERNANCE', title: 'Information Security Governance', domain: 'Governance', severity: 'HIGH' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SP-NPI-INVENTORY', title: 'Data Classification & NPI Identification', domain: 'Data Management', severity: 'HIGH' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SP-ACCESS-CONTROL', title: 'Access Control & Least Privilege', domain: 'Access', severity: 'HIGH' as const, automation: 'AUTOMATED' as const },
  { controlId: 'SEC-REG-SP-ENCRYPTION-AT-REST', title: 'Encryption & Data Protection (at rest)', domain: 'Data Protection', severity: 'HIGH' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SP-ENCRYPTION-IN-TRANSIT', title: 'Encryption & Data Protection (in transit)', domain: 'Data Protection', severity: 'MEDIUM' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SP-SECURE-SDLC', title: 'Secure Development & Dependency Risk Management', domain: 'Secure Development', severity: 'HIGH' as const, automation: 'AUTOMATED' as const },
  { controlId: 'SEC-REG-SP-VENDOR-RISK', title: 'Vendor & Third-Party Risk Management', domain: 'Third Parties', severity: 'MEDIUM' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SP-LOGGING', title: 'Logging, Monitoring & Audit Trails', domain: 'Monitoring', severity: 'HIGH' as const, automation: 'AUTOMATED' as const },
  { controlId: 'SEC-REG-SP-INCIDENT-RESPONSE', title: 'Incident Response & Breach Handling', domain: 'Incident Response', severity: 'MEDIUM' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SP-RETENTION', title: 'Data Retention & Secure Disposal', domain: 'Data Lifecycle', severity: 'MEDIUM' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SP-PHYSICAL', title: 'Physical Security Safeguards', domain: 'Physical Security', severity: 'LOW' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SP-RISK-REVIEW', title: 'Risk Assessment & Program Review', domain: 'Assurance', severity: 'MEDIUM' as const, automation: 'MANUAL' as const },
];

// ============================================================================
// API Response type for artifact upload
// ============================================================================
export interface ArtifactUploadResponse {
  artifact_id: string;
  artifact_hash: string;
  type: string;
  status: string;
  filename: string;
  dependencies_count: number;
}

// ============================================================================
// Upload artifact to API
// ============================================================================
export async function uploadArtifactToAPI(file: File): Promise<ArtifactUploadResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('description', '');

  const response = await fetch('https://rmf-backend-production.up.railway.app/api/v1/artifacts/upload', {
    method: 'POST',
    headers: { 'accept': 'application/json' },
    body: formData,
  });

  if (!response.ok) {
    throw new Error(`Upload failed: ${response.status}`);
  }

  return response.json();
}

// ============================================================================
// MOCK DATA: Reg S-ID Controls (12)
// ============================================================================
export const REG_SID_CONTROLS = [
  { controlId: 'SEC-REG-SID-GOVERNANCE', title: 'Identity Theft Prevention Program Governance', domain: 'Governance', severity: 'HIGH' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SID-COVERED-ACCOUNTS', title: 'Covered Account Identification', domain: 'Program Design', severity: 'MEDIUM' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SID-RED-FLAG-CATALOG', title: 'Red Flag Identification (Catalog)', domain: 'Program Design', severity: 'MEDIUM' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SID-RED-FLAG-DETECTION', title: 'Red Flag Detection Mechanisms', domain: 'Detection', severity: 'HIGH' as const, automation: 'AUTOMATED' as const },
  { controlId: 'SEC-REG-SID-IDENTITY-VERIFICATION', title: 'Authentication & Identity Verification', domain: 'Authentication', severity: 'HIGH' as const, automation: 'AUTOMATED' as const },
  { controlId: 'SEC-REG-SID-ACCOUNT-MONITORING', title: 'Account Monitoring & Anomaly Detection', domain: 'Detection', severity: 'HIGH' as const, automation: 'AUTOMATED' as const },
  { controlId: 'SEC-REG-SID-INCIDENT-RESPONSE', title: 'Incident Response for Identity Theft', domain: 'Response', severity: 'HIGH' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SID-MITIGATION', title: 'Mitigation & Remediation Controls', domain: 'Response', severity: 'HIGH' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SID-CHANGE-MGMT', title: 'Change Management & Account Updates', domain: 'Account Changes', severity: 'MEDIUM' as const, automation: 'AUTOMATED' as const },
  { controlId: 'SEC-REG-SID-SERVICE-PROVIDERS', title: 'Service Provider Oversight', domain: 'Third Parties', severity: 'MEDIUM' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SID-TRAINING', title: 'Training & Awareness', domain: 'People', severity: 'LOW' as const, automation: 'MANUAL' as const },
  { controlId: 'SEC-REG-SID-RESPONSE-TIMELINESS', title: 'Red Flag Response Timeliness', domain: 'Response', severity: 'CRITICAL' as const, automation: 'AUTOMATED' as const },
];

// ============================================================================
// Types
// ============================================================================
export type ControlStatus = 'PASS' | 'FAIL' | 'MANUAL' | 'NOT_APPLICABLE';
export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type ArtifactType = 'SMART_CONTRACT' | 'SBOM';

export interface UploadedArtifact {
  id: string;
  type: ArtifactType;
  fileName: string;
  sizeBytes: number;
  uploadedAt: string;
  contentHash: string;
  status: 'UPLOADING' | 'HASHING' | 'READY';
}

export interface UserContext {
  handlesNPI: 'YES' | 'NO' | 'UNKNOWN';
  hasOffchainService: 'YES' | 'NO' | 'UNKNOWN';
  adminKeyManagement: 'EOA' | 'MULTISIG' | 'TIMELOCK' | 'UNKNOWN';
  notes: string;
}

export interface ControlEvaluation {
  controlId: string;
  title: string;
  domain: string;
  severity: Severity;
  automation: 'AUTOMATED' | 'MANUAL';
  status: ControlStatus;
  score: number;
  rationale: string;
  evidenceRefs: string[];
}

export interface Finding {
  findingId: string;
  severity: Severity;
  title: string;
  regulationCode: string;
  mappedControlId: string;
  status: ControlStatus;
  summary: string;
  recommendation: { shortFix: string; steps: string[] };
  evidenceRefs: string[];
}

export interface Evidence {
  evidenceId: string;
  type: string;
  title: string;
  artifactHash: string;
  createdAt: string;
  details?: Record<string, any>;
}

export interface RedFlag {
  redFlagId: string;
  type: string;
  severity: Severity;
  status: 'OPEN' | 'MITIGATED' | 'CLOSED';
  detectedAt: string;
  description: string;
  mappedControls: string[];
  recommendedActions: string[];
}

export interface RegulationResult {
  code: string;
  displayName: string;
  status: 'PASS' | 'PARTIAL' | 'FAIL';
  score: number;
  breakdown: { total: number; pass: number; fail: number; manual: number; na: number };
  controls: ControlEvaluation[];
}

export interface AssessmentResult {
  sessionId: string;
  generatedAt: string;
  overall: { status: 'PASS' | 'PARTIAL' | 'FAIL'; score: number };
  byRegulation: RegulationResult[];
  findings: Finding[];
  evidence: Evidence[];
  redFlags: RedFlag[];
  extractedFacts: {
    smartContract?: Record<string, any>;
    sbom?: Record<string, any>;
  };
}

// ============================================================================
// Utility: SHA-256 Hash (Client-side)
// ============================================================================
export async function computeSHA256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  return `sha256:${hashHex}`;
}

// ============================================================================
// Utility: Generate UUID
// ============================================================================
export function generateId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

// ============================================================================
// Mock Evaluation Engine
// ============================================================================
export function runMockEvaluation(
  artifacts: UploadedArtifact[],
  selectedRegs: string[],
  context: UserContext
): AssessmentResult {
  const sessionId = `asmt_mock_${new Date().toISOString().slice(0, 10).replace(/-/g, '_')}_${generateId()}`;
  const generatedAt = new Date().toISOString();

  const hasSmartContract = artifacts.some(a => a.type === 'SMART_CONTRACT');
  const hasSbom = artifacts.some(a => a.type === 'SBOM');

  const evidence: Evidence[] = [];
  const findings: Finding[] = [];
  const redFlags: RedFlag[] = [];
  const extractedFacts: AssessmentResult['extractedFacts'] = {};

  if (hasSmartContract) {
    const scArtifact = artifacts.find(a => a.type === 'SMART_CONTRACT')!;
    extractedFacts.smartContract = {
      artifactHash: scArtifact.contentHash,
      language: 'Smart Contract',
      signals: {
        ownershipModel: { detected: true, type: 'MULTISIG_OR_ROLE_BASED', confidence: 0.72 },
        upgradeability: { detected: true, pattern: 'PROXY_COMPATIBLE', confidence: 0.62 },
        emergencyControls: { detected: true, confidence: 0.70 },
        eventAuditability: { detected: true, confidence: 0.74 },
      },
    };
    evidence.push({
      evidenceId: 'EV-SC-0002',
      type: 'SMART_CONTRACT_ANALYSIS',
      title: 'Role gating / privilege checks detected (mock)',
      artifactHash: scArtifact.contentHash,
      createdAt: generatedAt,
      details: { matchedPatterns: ['onlyOwner', 'AccessControl', 'role'] },
    });
    evidence.push({
      evidenceId: 'EV-SC-0005',
      type: 'SMART_CONTRACT_ANALYSIS',
      title: 'Event emission for monitoring hooks (mock)',
      artifactHash: scArtifact.contentHash,
      createdAt: generatedAt,
      details: { matchedPatterns: ['event', 'emit', 'Transfer'] },
    });
  }

  if (hasSbom) {
    const sbomArtifact = artifacts.find(a => a.type === 'SBOM')!;
    extractedFacts.sbom = {
      artifactHash: sbomArtifact.contentHash,
      format: 'SPDX_JSON',
      summary: { componentsCount: 142, licensesCount: 19 },
      mockRiskSignals: { criticalVulnPresent: true, eolComponentPresent: true },
    };
    evidence.push({
      evidenceId: 'EV-SBOM-0007',
      type: 'SBOM_SCAN',
      title: 'Software composition scan results (mock)',
      artifactHash: sbomArtifact.contentHash,
      createdAt: generatedAt,
      details: { componentsCount: 142, mockVulnerabilities: { critical: 1, high: 2, medium: 6, low: 12 } },
    });
  }

  const byRegulation: RegulationResult[] = [];

  if (selectedRegs.includes('REG-SP')) {
    const controls: ControlEvaluation[] = REG_SP_CONTROLS.map(ctrl => {
      let status: ControlStatus = 'MANUAL';
      let score = 50;
      let rationale = 'Evidence not provided in this session.';
      const evidenceRefs: string[] = [];

      if (ctrl.controlId === 'SEC-REG-SP-ACCESS-CONTROL' && hasSmartContract) {
        status = 'PASS'; score = 100;
        rationale = 'Smart contract indicates role-gated functions and multisig ownership pattern (mock).';
        evidenceRefs.push('EV-SC-0002');
      } else if (ctrl.controlId === 'SEC-REG-SP-LOGGING' && hasSmartContract) {
        status = 'PASS'; score = 100;
        rationale = 'Smart contract emits events for key state changes (mock).';
        evidenceRefs.push('EV-SC-0005');
      } else if (ctrl.controlId === 'SEC-REG-SP-SECURE-SDLC' && hasSbom) {
        status = 'FAIL'; score = 0;
        rationale = 'Mock SBOM evaluator flagged a critical vulnerability in a dependency.';
        evidenceRefs.push('EV-SBOM-0007');
      }

      return { ...ctrl, status, score, rationale, evidenceRefs } as ControlEvaluation;
    });

    const pass = controls.filter(c => c.status === 'PASS').length;
    const fail = controls.filter(c => c.status === 'FAIL').length;
    const manual = controls.filter(c => c.status === 'MANUAL').length;
    const na = controls.filter(c => c.status === 'NOT_APPLICABLE').length;
    const avgScore = Math.round(controls.reduce((sum, c) => sum + c.score, 0) / controls.length);

    byRegulation.push({
      code: 'REG-SP',
      displayName: 'SEC Regulation S-P (Safeguards Rule)',
      status: fail > 0 ? 'PARTIAL' : avgScore >= 80 ? 'PASS' : 'PARTIAL',
      score: avgScore,
      breakdown: { total: 12, pass, fail, manual, na },
      controls,
    });

    if (hasSbom) {
      findings.push({
        findingId: 'F-REGSP-0003',
        severity: 'HIGH',
        title: 'SBOM indicates a critical known vulnerability in a dependency (mock CVE)',
        regulationCode: 'REG-SP',
        mappedControlId: 'SEC-REG-SP-SECURE-SDLC',
        status: 'FAIL',
        summary: 'One dependency in the uploaded SBOM is flagged with a critical CVE in the mock evaluator.',
        recommendation: {
          shortFix: 'Upgrade/patch the dependency and regenerate SBOM.',
          steps: ['Identify affected component', 'Upgrade to patched version', 'Rebuild and test', 'Regenerate SBOM'],
        },
        evidenceRefs: ['EV-SBOM-0007'],
      });
    }
  }

  if (selectedRegs.includes('REG-SID')) {
    const controls: ControlEvaluation[] = REG_SID_CONTROLS.map(ctrl => {
      let status: ControlStatus = 'MANUAL';
      let score = 50;
      let rationale = 'Evidence not provided in this session.';
      const evidenceRefs: string[] = [];

      if (ctrl.controlId === 'SEC-REG-SID-IDENTITY-VERIFICATION' && context.hasOffchainService === 'YES') {
        status = 'PASS'; score = 100;
        rationale = 'Context indicates off-chain service exists and MFA conceptually required (mock).';
        evidenceRefs.push('EV-CTX-0001');
      } else if (ctrl.controlId === 'SEC-REG-SID-ACCOUNT-MONITORING' && hasSmartContract) {
        status = 'PASS'; score = 100;
        rationale = 'Smart contract emits events enabling monitoring hooks (mock).';
        evidenceRefs.push('EV-SC-0005');
      } else if (ctrl.controlId === 'SEC-REG-SID-CHANGE-MGMT' && hasSmartContract) {
        status = 'PASS'; score = 100;
        rationale = 'Smart contract includes role checks on sensitive functions (mock).';
        evidenceRefs.push('EV-SC-0002');
      } else if (ctrl.controlId === 'SEC-REG-SID-RED-FLAG-DETECTION') {
        status = 'FAIL'; score = 0;
        rationale = 'No evidence of detection pipeline ingestion (mock).';
        evidenceRefs.push('EV-RF-0001');
      } else if (ctrl.controlId === 'SEC-REG-SID-RESPONSE-TIMELINESS') {
        status = 'FAIL'; score = 0;
        rationale = 'At least one high-severity red flag remains OPEN beyond the response SLA (mock).';
        evidenceRefs.push('EV-RF-0002');
      }

      return { ...ctrl, status, score, rationale, evidenceRefs } as ControlEvaluation;
    });

    const pass = controls.filter(c => c.status === 'PASS').length;
    const fail = controls.filter(c => c.status === 'FAIL').length;
    const manual = controls.filter(c => c.status === 'MANUAL').length;
    const na = controls.filter(c => c.status === 'NOT_APPLICABLE').length;
    const avgScore = Math.round(controls.reduce((sum, c) => sum + c.score, 0) / controls.length);

    byRegulation.push({
      code: 'REG-SID',
      displayName: 'SEC Regulation S-ID (Identity Theft Red Flags Rule)',
      status: fail > 0 ? (avgScore < 60 ? 'FAIL' : 'PARTIAL') : avgScore >= 80 ? 'PASS' : 'PARTIAL',
      score: avgScore,
      breakdown: { total: 12, pass, fail, manual, na },
      controls,
    });

    findings.push({
      findingId: 'F-REGSID-0009',
      severity: 'CRITICAL',
      title: 'Red-flag response exceeded SLA threshold (open identity risk event)',
      regulationCode: 'REG-SID',
      mappedControlId: 'SEC-REG-SID-RESPONSE-TIMELINESS',
      status: 'FAIL',
      summary: 'A high-severity identity theft indicator remains OPEN beyond the configured response window.',
      recommendation: {
        shortFix: 'Implement response workflow with SLAs and auto-escalation.',
        steps: ['Define SLAs per severity', 'Add escalation workflow', 'Record mitigation evidence'],
      },
      evidenceRefs: ['EV-RF-0002'],
    });

    redFlags.push({
      redFlagId: 'rf_1008',
      type: 'MFA_DISABLED',
      severity: 'HIGH',
      status: 'OPEN',
      detectedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      description: "Privileged admin account 'ops-admin' has MFA disabled (mock).",
      mappedControls: ['SEC-REG-SID-RED-FLAG-DETECTION', 'SEC-REG-SID-RESPONSE-TIMELINESS'],
      recommendedActions: ['Enable MFA immediately', 'Rotate credentials', 'Record mitigation steps'],
    });
    redFlags.push({
      redFlagId: 'rf_1012',
      type: 'SUSPICIOUS_LOGIN',
      severity: 'MEDIUM',
      status: 'MITIGATED',
      detectedAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
      description: 'Login from new device and unusual geo triggered step-up auth (mock).',
      mappedControls: ['SEC-REG-SID-ACCOUNT-MONITORING'],
      recommendedActions: ['Confirm alert routing is configured', 'Ensure cases are logged'],
    });

    evidence.push({
      evidenceId: 'EV-RF-0002',
      type: 'RED_FLAG_EVENT',
      title: 'Open red flag event beyond SLA (mock)',
      artifactHash: artifacts[0]?.contentHash || 'n/a',
      createdAt: generatedAt,
    });
  }

  const overallScore = byRegulation.length > 0
    ? Math.round(byRegulation.reduce((sum, r) => sum + r.score, 0) / byRegulation.length)
    : 0;

  const hasCriticalFail = findings.some(f => f.severity === 'CRITICAL' && f.status === 'FAIL');
  const cappedScore = hasCriticalFail ? Math.min(overallScore, 80) : overallScore;

  return {
    sessionId,
    generatedAt,
    overall: {
      status: cappedScore >= 80 ? 'PASS' : cappedScore >= 60 ? 'PARTIAL' : 'FAIL',
      score: cappedScore,
    },
    byRegulation,
    findings,
    evidence,
    redFlags,
    extractedFacts,
  };
}
