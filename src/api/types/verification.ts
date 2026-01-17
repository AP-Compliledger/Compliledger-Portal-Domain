// Verification Types - aligned with backend API

export type VerificationStatus = 'pending' | 'processing' | 'verified' | 'failed' | 'partial';

export interface VerificationSubmitRequest {
  artifact_id: string;
  baseline: string;
  skip_oracle?: boolean;
}

export interface VerificationSubmitResponse {
  verification_id: string;
  artifact_id: string;
  artifact_hash: string;
  status: VerificationStatus;
  created_at: string;
}

export interface VerificationStatusResponse {
  verification_id: string;
  status: VerificationStatus;
  progress?: number;
  current_phase?: string;
  started_at: string;
  completed_at?: string;
}

export interface VerificationResult {
  verification_id: string;
  artifact_id: string;
  artifact_hash: string;
  status: VerificationStatus;
  compliance_score?: number;
  controls_passed?: number;
  controls_failed?: number;
  total_controls?: number;
  findings: Finding[];
  oscal_links?: OscalLinks;
  blockchain_proof?: BlockchainProof;
  completed_at: string;
}

export interface Finding {
  id: string;
  control_id: string;
  title: string;
  description: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  status: 'open' | 'remediated' | 'risk_accepted';
  evidence?: string;
}

export interface OscalLinks {
  component_definition?: string;
  system_security_plan?: string;
  assessment_plan?: string;
  assessment_results?: string;
  poam?: string;
  directory?: string;
}

export interface BlockchainProof {
  network: string;
  transaction_id: string;
  block_number?: number;
  timestamp: string;
  explorer_url: string;
  ipfs_cid?: string;
  ipfs_url?: string;
}

export interface VerificationSummary {
  artifact_hash: string;
  status: VerificationStatus;
  compliance_score?: number;
  controls_passed?: number;
  controls_failed?: number;
  findings_count?: number;
  oscal_links?: OscalLinks;
  blockchain_proof?: BlockchainProof;
  verified_at?: string;
}
