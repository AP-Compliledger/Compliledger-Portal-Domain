# CompliLedger API Endpoints Documentation

> **Backend URL**: `https://rmf-backend-production.up.railway.app`
> **API Docs**: `https://rmf-backend-production.up.railway.app/docs`
> **Generated**: January 14, 2026

This document provides comprehensive documentation of all API endpoints with actual response examples, usage patterns, and frontend integration guidance.

---

## Table of Contents

1. [RMF Systems API](#1-rmf-systems-api)
2. [RMF Categorization API](#2-rmf-categorization-api)
3. [RMF Baseline API](#3-rmf-baseline-api)
4. [RMF Workflow API](#4-rmf-workflow-api)
5. [RMF Authorization API](#5-rmf-authorization-api)
6. [OSCAL Portal API](#6-oscal-portal-api)
7. [Control Evaluation API](#7-control-evaluation-api)
8. [Artifacts API](#8-artifacts-api)
9. [Verification API](#9-verification-api)
10. [IPFS API](#10-ipfs-api)
11. [Auditor API](#11-auditor-api)

---

## 1. RMF Systems API

### 1.1 Create System

**Endpoint**: `POST /api/v1/rmf/systems/`

**Description**: Create a new system under RMF governance. The system starts in `SYSTEM_CREATED` state.

**Request Body**:
```json
{
  "name": "Federal Healthcare Portal",
  "description": "Patient records management system",
  "owner_name": "John Smith",
  "owner_email": "john.smith@agency.gov",
  "deployment_model": "cloud",
  "mission_purpose": "Process and store PHI/PII data",
  "boundary": "AWS GovCloud with FedRAMP authorization boundary",
  "metadata": {}
}
```

**Response** (200 OK):
```json
{
  "system_id": "1f27c0f6-8fa2-43ed-8260-53b13ecffe68",
  "name": "Federal Healthcare Portal",
  "description": "Patient records management system",
  "owner_name": "John Smith",
  "owner_email": "john.smith@agency.gov",
  "deployment_model": "cloud",
  "mission_purpose": "Process and store PHI/PII data",
  "boundary": "AWS GovCloud with FedRAMP authorization boundary",
  "current_state": "system_created",
  "next_action_required": "Fill out system context information",
  "gates_passed": {},
  "created_at": "2026-01-14T10:40:03.761693",
  "updated_at": "2026-01-14T10:40:03.761698"
}
```

### 1.2 List Systems

**Endpoint**: `GET /api/v1/rmf/systems/`

**Query Parameters**:
- `skip`: Number of records to skip (default: 0)
- `limit`: Max records to return (default: 20, max: 100)
- `state_filter`: Filter by current state

**Response** (200 OK):
```json
{
  "items": [
    {
      "system_id": "80f3ea5c-a092-4011-9fe2-86b3c9f374df",
      "name": "Test System 1768321181",
      "owner_name": "Test Admin",
      "deployment_model": "cloud",
      "current_state": "artifacts_ingested",
      "next_action_required": "Generate component definition",
      "gates_passed": {
        "categorization_locked": true
      },
      "created_at": "2026-01-13T16:19:42.121482",
      "updated_at": "2026-01-13T16:20:29.588738"
    },
    {
      "system_id": "93d5d0fd-1883-4b49-af61-6b032c4e67f7",
      "name": "VA Platform 759",
      "owner_name": "System Owner 1",
      "deployment_model": "cloud",
      "current_state": "categorization_locked",
      "next_action_required": "Select baseline",
      "gates_passed": {
        "categorization_locked": true
      },
      "created_at": "2026-01-13T17:04:56.004600",
      "updated_at": "2026-01-13T17:04:59.871103"
    }
  ],
  "total": 10,
  "skip": 0,
  "limit": 20
}
```

### 1.3 Get System Details

**Endpoint**: `GET /api/v1/rmf/systems/{system_id}`

**Response** (200 OK):
```json
{
  "system_id": "80f3ea5c-a092-4011-9fe2-86b3c9f374df",
  "name": "Test System 1768321181",
  "description": "Updated description via automated test",
  "owner_name": "Test Admin",
  "owner_email": "admin@test.com",
  "deployment_model": "cloud",
  "mission_purpose": "Process and store PII data for customers",
  "boundary": "AWS VPC with restricted access",
  "extra_data": {},
  "created_at": "2026-01-13T16:19:42.121482",
  "updated_at": "2026-01-13T16:20:29.588738",
  "workflow": {
    "current_state": "artifacts_ingested",
    "gates_passed": {
      "categorization_locked": true
    },
    "next_action_required": "Generate component definition",
    "blocking_reason": null,
    "available_transitions": ["cd_generated"],
    "updated_at": "2026-01-13T16:20:42.394033",
    "updated_by": "AGENT:artifact_ingester"
  },
  "artifacts": {}
}
```

### 1.4 Update System

**Endpoint**: `PUT /api/v1/rmf/systems/{system_id}`

**Note**: Cannot update if system is past `AUTHORIZATION_PENDING`.

**Request Body**:
```json
{
  "name": "Updated System Name",
  "description": "Updated description",
  "owner_name": "Jane Doe",
  "deployment_model": "hybrid"
}
```

### 1.5 Delete System

**Endpoint**: `DELETE /api/v1/rmf/systems/{system_id}`

**Note**: Only allowed if system is not yet authorized.

**Response** (200 OK):
```json
{
  "message": "System deleted successfully",
  "system_id": "1f27c0f6-8fa2-43ed-8260-53b13ecffe68"
}
```

### 1.6 Submit System Context

**Endpoint**: `POST /api/v1/rmf/systems/{system_id}/context`

**Description**: Advances system to `SYSTEM_CONTEXT_DRAFT` state.

**Request Body**:
```json
{
  "name": "Federal System",
  "description": "Detailed system description",
  "owner_name": "System Owner",
  "owner_email": "owner@agency.gov",
  "deployment_model": "cloud",
  "mission_purpose": "Mission critical operations",
  "boundary": "Network boundary definition"
}
```

---

## 2. RMF Categorization API

### 2.1 Submit Categorization (Draft)

**Endpoint**: `POST /api/v1/rmf/systems/{system_id}/categorization`

**Description**: Submit categorization data (draft - not locked). Human review required before locking.

**CIA Ratings (FIPS 199)**:
- `low`: Limited adverse effect
- `moderate`: Serious adverse effect
- `high`: Severe or catastrophic adverse effect

**Request Body**:
```json
{
  "confidentiality": "high",
  "integrity": "moderate",
  "availability": "moderate",
  "information_types": ["PII", "PHI", "Financial"],
  "privacy_applicable": true,
  "pia_required": true,
  "rationale": "System processes sensitive patient health information requiring high confidentiality. Integrity and availability are moderate due to backup systems."
}
```

**Response** (200 OK):
```json
{
  "message": "Categorization draft saved",
  "status": "pending_approval",
  "overall_impact_level": "high",
  "recommended_baseline": "HIGH",
  "next_action": "Review and lock categorization at PUT /1f27c0f6-8fa2-43ed-8260-53b13ecffe68/categorization/lock"
}
```

### 2.2 Get Categorization

**Endpoint**: `GET /api/v1/rmf/systems/{system_id}/categorization`

**Response** (200 OK):
```json
{
  "decision_id": "f4cb7f39-c8af-40c3-a5da-483446309f57",
  "system_id": "1f27c0f6-8fa2-43ed-8260-53b13ecffe68",
  "data": {
    "confidentiality": "high",
    "integrity": "moderate",
    "availability": "moderate",
    "information_types": ["PII", "PHI"],
    "privacy_applicable": true,
    "pia_required": true,
    "rationale": "System processes sensitive data"
  },
  "overall_impact_level": "high",
  "is_locked": false,
  "approved_by": "Draft",
  "approved_at": "2026-01-14T11:44:44.015030",
  "notes": null
}
```

### 2.3 Lock Categorization (GATE)

**Endpoint**: `PUT /api/v1/rmf/systems/{system_id}/categorization/lock`

**⚠️ This is irreversible without admin override.**

**Request Body**:
```json
{
  "user_id": "user-123",
  "user_name": "System Owner",
  "notes": "Reviewed and approved categorization"
}
```

**Response** (200 OK):
```json
{
  "message": "Categorization locked",
  "gate": "categorization",
  "status": "passed",
  "locked_by": "System Owner",
  "locked_at": "2026-01-14T12:00:00.000000",
  "next_action": "Select baseline"
}
```

---

## 3. RMF Baseline API

### 3.1 Preview Baselines

**Endpoint**: `GET /api/v1/rmf/baselines/preview`

**Response** (200 OK):
```json
{
  "baselines": {
    "LOW": {
      "name": "FedRAMP Low",
      "description": "For low-impact cloud systems",
      "control_count": 125,
      "control_families": 17,
      "typical_use": "Public websites, non-sensitive data",
      "authorization_duration_months": 36
    },
    "MODERATE": {
      "name": "FedRAMP Moderate",
      "description": "For moderate-impact cloud systems",
      "control_count": 325,
      "control_families": 17,
      "typical_use": "CUI, PII, business-sensitive data",
      "authorization_duration_months": 36
    },
    "HIGH": {
      "name": "FedRAMP High",
      "description": "For high-impact cloud systems",
      "control_count": 421,
      "control_families": 17,
      "typical_use": "Law enforcement, healthcare, financial",
      "authorization_duration_months": 36
    }
  },
  "recommendation": "Select baseline based on overall impact level from categorization",
  "note": "Most federal systems use MODERATE baseline"
}
```

### 3.2 Select Baseline (Draft)

**Endpoint**: `POST /api/v1/rmf/systems/{system_id}/baseline`

**Prerequisites**: Categorization gate must be passed first.

**Request Body**:
```json
{
  "baseline": "HIGH",
  "rationale": "Based on high confidentiality impact level from categorization"
}
```

**Response** (200 OK):
```json
{
  "message": "Baseline selected",
  "baseline": "HIGH",
  "control_count": 421,
  "status": "pending_lock",
  "next_action": "Lock baseline at PUT /{system_id}/baseline/lock"
}
```

### 3.3 Get Baseline Selection

**Endpoint**: `GET /api/v1/rmf/systems/{system_id}/baseline`

**Response** (200 OK):
```json
{
  "system_id": "1f27c0f6-8fa2-43ed-8260-53b13ecffe68",
  "baseline": "HIGH",
  "rationale": "Based on high confidentiality impact level",
  "is_locked": false,
  "selected_at": "2026-01-14T12:30:00.000000",
  "locked_at": null,
  "locked_by": null
}
```

### 3.4 Lock Baseline (GATE)

**Endpoint**: `PUT /api/v1/rmf/systems/{system_id}/baseline/lock`

**⚠️ This is irreversible without admin override.**

**Request Body**:
```json
{
  "user_id": "user-123",
  "user_name": "Security Control Assessor",
  "notes": "Baseline approved after review"
}
```

**Response** (200 OK):
```json
{
  "message": "Baseline locked",
  "gate": "baseline",
  "status": "passed",
  "baseline": "HIGH",
  "locked_by": "Security Control Assessor",
  "locked_at": "2026-01-14T13:00:00.000000",
  "next_action": "Connect sources"
}
```

---

## 4. RMF Workflow API

### 4.1 Get Workflow Status

**Endpoint**: `GET /api/v1/rmf/systems/{system_id}/workflow`

**Response** (200 OK):
```json
{
  "system_id": "1f27c0f6-8fa2-43ed-8260-53b13ecffe68",
  "system_name": "AP Test",
  "current_state": "system_created",
  "next_action_required": "Fill out system context information",
  "blocking_reason": null,
  "available_transitions": ["system_context_draft"],
  "progress": {
    "progress_percentage": 0,
    "current_phase": "PREPARE",
    "phases_complete": [],
    "phases_in_progress": ["PREPARE"],
    "phases_pending": ["CATEGORIZE", "SELECT", "IMPLEMENT", "ASSESS", "AUTHORIZE", "MONITOR"],
    "states_completed": 0,
    "states_total": 21
  },
  "gates": {
    "categorization": {
      "status": "pending",
      "locked_at": null,
      "locked_by": null
    },
    "baseline": {
      "status": "pending",
      "locked_at": null,
      "locked_by": null
    },
    "authorization": {
      "status": "pending",
      "decision": null,
      "decided_at": null,
      "decided_by": null
    }
  },
  "artifacts": {},
  "last_updated": "2026-01-14T10:40:04.242157",
  "last_updated_by": "SYSTEM"
}
```

### 4.2 Get Gate Statuses

**Endpoint**: `GET /api/v1/rmf/systems/{system_id}/gates`

**Response** (200 OK):
```json
{
  "system_id": "1f27c0f6-8fa2-43ed-8260-53b13ecffe68",
  "gates": {
    "categorization": {
      "status": "passed",
      "locked_at": "2026-01-14T12:00:00.000000",
      "locked_by": "System Owner",
      "data": {
        "overall_impact_level": "high"
      }
    },
    "baseline": {
      "status": "pending",
      "locked_at": null,
      "locked_by": null
    },
    "authorization": {
      "status": "pending",
      "decision": null,
      "decided_at": null,
      "decided_by": null
    }
  }
}
```

### 4.3 Get Transition History

**Endpoint**: `GET /api/v1/rmf/systems/{system_id}/transitions`

**Query Parameters**:
- `skip`: Default 0
- `limit`: Default 50, max 100

**Response** (200 OK):
```json
{
  "system_id": "80f3ea5c-a092-4011-9fe2-86b3c9f374df",
  "transitions": [
    {
      "id": "trans-001",
      "from_state": "system_created",
      "to_state": "system_context_draft",
      "triggered_by": "USER:admin",
      "reason": "Context submitted",
      "timestamp": "2026-01-13T16:19:50.000000"
    },
    {
      "id": "trans-002",
      "from_state": "system_context_draft",
      "to_state": "categorization_pending",
      "triggered_by": "SYSTEM",
      "reason": "Auto-advance after context",
      "timestamp": "2026-01-13T16:20:00.000000"
    }
  ],
  "total": 2
}
```

### 4.4 Manually Advance Workflow

**Endpoint**: `POST /api/v1/rmf/systems/{system_id}/workflow/advance`

**Query Parameters**:
- `target_state`: Required - the state to transition to

**Request Body**:
```json
{
  "triggered_by": "admin-user",
  "reason": "Manual advancement for testing"
}
```

---

## 5. RMF Authorization API

### 5.1 Get AO Review Dashboard

**Endpoint**: `GET /api/v1/rmf/systems/{system_id}/authorization/review`

**Response** (200 OK):
```json
{
  "system_id": "80f3ea5c-a092-4011-9fe2-86b3c9f374df",
  "system_name": "Test System",
  "review_package": {
    "system_info": {
      "name": "Test System",
      "description": "...",
      "owner": "Test Admin",
      "deployment_model": "cloud"
    },
    "categorization": {
      "overall_impact": "high",
      "confidentiality": "high",
      "integrity": "moderate",
      "availability": "moderate"
    },
    "baseline": {
      "level": "HIGH",
      "control_count": 421
    },
    "artifacts": {
      "ssp": { "generated": true, "cid": "Qm..." },
      "sar": { "generated": true, "findings_count": 5 },
      "poam": { "generated": true, "items_count": 3 }
    },
    "risk_summary": {
      "high_findings": 0,
      "moderate_findings": 2,
      "low_findings": 3,
      "risk_score": 25
    },
    "gates_status": {
      "categorization": "passed",
      "baseline": "passed",
      "assessment": "complete"
    }
  },
  "recommendation": "System is ready for authorization decision"
}
```

### 5.2 Submit Authorization Decision (GATE)

**Endpoint**: `POST /api/v1/rmf/systems/{system_id}/authorization`

**⚠️ THIS DECISION IS IMMUTABLE**

**Decision Options**:
- `AUTHORIZED`: Full approval to operate
- `AUTHORIZED_WITH_CONDITIONS`: Approval with specific conditions
- `NOT_AUTHORIZED`: Denied - must restart from categorization

**Request Body**:
```json
{
  "decision": "AUTHORIZED_WITH_CONDITIONS",
  "ao_user_id": "ao-001",
  "ao_name": "Dr. Jane Smith",
  "ao_title": "Authorizing Official",
  "conditions": [
    "Complete remediation of 2 moderate findings within 90 days",
    "Implement continuous monitoring per FedRAMP requirements"
  ],
  "authorization_duration_months": 36,
  "notes": "System approved with conditions based on acceptable risk posture"
}
```

**Response** (200 OK):
```json
{
  "message": "Authorization decision recorded",
  "decision": "AUTHORIZED_WITH_CONDITIONS",
  "system_id": "80f3ea5c-a092-4011-9fe2-86b3c9f374df",
  "decided_by": "Dr. Jane Smith",
  "decided_at": "2026-01-14T15:00:00.000000",
  "authorization_expires": "2029-01-14T15:00:00.000000",
  "conditions": ["..."],
  "new_state": "authorized"
}
```

### 5.3 Get Authorization Decision

**Endpoint**: `GET /api/v1/rmf/systems/{system_id}/authorization`

**Response** (200 OK - No Decision):
```json
{
  "system_id": "1f27c0f6-8fa2-43ed-8260-53b13ecffe68",
  "status": "pending",
  "message": "No authorization decision found. System must complete assessment phase first."
}
```

**Response** (200 OK - With Decision):
```json
{
  "system_id": "80f3ea5c-a092-4011-9fe2-86b3c9f374df",
  "status": "authorized",
  "decision": "AUTHORIZED_WITH_CONDITIONS",
  "decided_by": "Dr. Jane Smith",
  "decided_at": "2026-01-14T15:00:00.000000",
  "authorization_expires": "2029-01-14T15:00:00.000000",
  "conditions": ["..."],
  "notes": "..."
}
```

---

## 6. OSCAL Portal API

### 6.1 List OSCAL Artifacts

**Endpoint**: `GET /api/oscal/artifacts`

**Query Parameters**:
- `type`: Filter by artifact type (ssp, sar, poam, component-definition)
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 20, max: 100)
- `search`: Search in title or description
- `status`: Filter by status

**Response** (200 OK):
```json
{
  "items": [
    {
      "artifact_id": "oscal-001",
      "type": "ssp",
      "title": "System Security Plan - Federal Portal",
      "description": "Complete SSP for FedRAMP authorization",
      "status": "final",
      "created_at": "2026-01-14T10:00:00.000000",
      "updated_at": "2026-01-14T12:00:00.000000",
      "ipfs_cid": "QmXyz..."
    }
  ],
  "total": 1,
  "page": 1,
  "limit": 20
}
```

### 6.2 Get OSCAL Artifact

**Endpoint**: `GET /api/oscal/artifacts/{artifact_id}`

**Response** (200 OK):
```json
{
  "artifact_id": "oscal-001",
  "type": "ssp",
  "title": "System Security Plan",
  "description": "Complete SSP",
  "status": "final",
  "oscal_version": "1.0.0",
  "content": { /* OSCAL JSON content */ },
  "metadata": {
    "system_id": "80f3ea5c-...",
    "baseline": "HIGH",
    "control_count": 421
  },
  "blockchain_proof": {
    "transaction_id": "TX123...",
    "ipfs_cid": "QmXyz...",
    "anchored_at": "2026-01-14T12:00:00.000000"
  }
}
```

### 6.3 Import OSCAL Artifact

**Endpoint**: `POST /api/oscal/import`

**Request Body**:
```json
{
  "oscal_json": { /* Valid OSCAL JSON document */ },
  "artifact_type": "ssp",
  "title": "Imported SSP",
  "description": "Imported from external source"
}
```

### 6.4 Validate OSCAL Artifact

**Endpoint**: `POST /api/oscal/validate`

**Request Body**:
```json
{
  "oscal_json": { /* OSCAL document to validate */ },
  "model_type": "ssp"
}
```

**Response** (200 OK):
```json
{
  "valid": true,
  "errors": [],
  "warnings": ["Optional field 'remarks' missing in control AC-1"],
  "oscal_version": "1.0.0"
}
```

### 6.5 Trigger Assessment

**Endpoint**: `POST /api/oscal/assess`

**Request Body**:
```json
{
  "artifact_id": "oscal-001",
  "framework": "NIST-800-53",
  "scope": "full"
}
```

**Response** (200 OK):
```json
{
  "assessment_id": "assess-001",
  "status": "queued",
  "message": "Assessment queued for processing",
  "estimated_duration_minutes": 5
}
```

### 6.6 Get Assessment Status

**Endpoint**: `GET /api/oscal/assessment/{assessment_id}/status`

**Response** (200 OK):
```json
{
  "assessment_id": "assess-001",
  "status": "in_progress",
  "progress_percentage": 45,
  "current_step": "Evaluating AC family controls",
  "started_at": "2026-01-14T12:00:00.000000"
}
```

### 6.7 Get Assessment Results (SAR)

**Endpoint**: `GET /api/oscal/sar/{assessment_id}`

**Response** (200 OK):
```json
{
  "assessment_id": "assess-001",
  "status": "complete",
  "sar": {
    "title": "Security Assessment Report",
    "findings_summary": {
      "total": 15,
      "satisfied": 410,
      "not_satisfied": 5,
      "other": 6
    },
    "risk_score": 25,
    "recommendation": "Remediate high-risk findings before authorization"
  },
  "completed_at": "2026-01-14T12:30:00.000000"
}
```

### 6.8 Get SAR Findings

**Endpoint**: `GET /api/oscal/sar/{assessment_id}/findings`

**Query Parameters**:
- `severity`: Filter by severity (high, moderate, low)

**Response** (200 OK):
```json
{
  "assessment_id": "assess-001",
  "findings": [
    {
      "finding_id": "find-001",
      "control_id": "AC-2",
      "title": "Account Management - Incomplete Implementation",
      "description": "Account provisioning process lacks automated deprovisioning",
      "severity": "moderate",
      "status": "open",
      "evidence": ["config_review.md", "interview_notes.txt"],
      "remediation": "Implement automated account lifecycle management"
    }
  ],
  "total": 5
}
```

### 6.9 Get Blockchain Proof

**Endpoint**: `GET /api/oscal/proofs/{artifact_id}`

**Response** (200 OK):
```json
{
  "artifact_id": "oscal-001",
  "proof": {
    "transaction_id": "TXABC123...",
    "block_number": 12345678,
    "ipfs_cid": "QmXyz...",
    "merkle_root": "0xabc...",
    "anchored_at": "2026-01-14T12:00:00.000000",
    "chain": "algorand-mainnet"
  },
  "verification_url": "https://algoexplorer.io/tx/TXABC123..."
}
```

### 6.10 Verify Blockchain Proof

**Endpoint**: `POST /api/oscal/proofs/{artifact_id}/verify`

**Request Body**:
```json
{
  "transaction_id": "TXABC123...",
  "expected_cid": "QmXyz..."
}
```

**Response** (200 OK):
```json
{
  "verified": true,
  "artifact_id": "oscal-001",
  "chain_status": "confirmed",
  "ipfs_available": true,
  "integrity_check": "passed"
}
```

### 6.11 List POA&M Items

**Endpoint**: `GET /api/oscal/poam`

**Query Parameters**:
- `status`: Filter by status (open, in_progress, closed)
- `artifact_id`: Filter by artifact ID
- `page`: Default 1
- `limit`: Default 20

**Response** (200 OK):
```json
{
  "items": [
    {
      "poam_id": "poam-001",
      "artifact_id": "oscal-001",
      "title": "Remediate AC-2 Finding",
      "description": "Implement automated account lifecycle",
      "severity": "moderate",
      "status": "in_progress",
      "completion_percentage": 50,
      "due_date": "2026-04-14",
      "assigned_to": "security-team@agency.gov",
      "created_at": "2026-01-14T12:00:00.000000"
    }
  ],
  "total": 3
}
```

### 6.12 Update POA&M Item

**Endpoint**: `PATCH /api/oscal/poam/{poam_id}`

**Request Body**:
```json
{
  "status": "in_progress",
  "completion_percentage": 75,
  "remediation_plan": "Updated remediation steps...",
  "assigned_to": "new-assignee@agency.gov"
}
```

### 6.13 Create POA&M from Finding

**Endpoint**: `POST /api/oscal/poam/from-finding`

**Request Body**:
```json
{
  "finding_id": "find-001",
  "artifact_id": "oscal-001",
  "title": "Remediate AC-2 Finding",
  "description": "Implement automated account lifecycle management",
  "severity": "moderate",
  "remediation_plan": "1. Deploy SCIM provisioning\n2. Configure deprovisioning rules",
  "due_date": "2026-04-14",
  "assigned_to": "security-team@agency.gov"
}
```

### 6.14 Export Artifact

**Endpoint**: `GET /api/oscal/export/{artifact_id}`

**Query Parameters**:
- `format`: json, xml, yaml (default: json)

### 6.15 Export Bundle

**Endpoint**: `GET /api/oscal/export/bundle`

**Query Parameters**:
- `artifacts`: Comma-separated artifact IDs
- `format`: zip (default)

### 6.16 Generate Share Link

**Endpoint**: `POST /api/oscal/share/{artifact_id}`

**Query Parameters**:
- `expiry_hours`: Link expiry in hours (default: 24)
- `access_level`: read_only (default)

### 6.17 Compare Artifacts (Diff)

**Endpoint**: `GET /api/oscal/diff/{artifact_id1}/{artifact_id2}`

**Query Parameters**:
- `detailed`: Include detailed diff (default: false)

### 6.18 Get Artifact History

**Endpoint**: `GET /api/oscal/history/{artifact_id}`

### 6.19 OSCAL API Health Check

**Endpoint**: `GET /api/oscal/status`

---

## 7. Control Evaluation API

### 7.1 Get Control Catalog

**Endpoint**: `GET /api/controls/catalog`

**Query Parameters**:
- `baseline`: LOW, MODERATE, HIGH (default: MODERATE)
- `family`: AC, AU, CM, IA, SC, SI, etc.

### 7.2 Get Catalog Summary

**Endpoint**: `GET /api/controls/catalog/summary`

**Response** (200 OK):
```json
{
  "catalog": "FedRAMP",
  "version": "Rev5",
  "baselines": {
    "LOW": { "control_count": 125 },
    "MODERATE": { "control_count": 325 },
    "HIGH": { "control_count": 421 }
  },
  "families": [
    { "id": "AC", "name": "Access Control", "control_count": 25 },
    { "id": "AU", "name": "Audit and Accountability", "control_count": 16 }
  ]
}
```

### 7.3 Get Control Detail

**Endpoint**: `GET /api/controls/catalog/{control_id}`

**Example**: `GET /api/controls/catalog/AC-2`

**Response** (200 OK):
```json
{
  "control_id": "AC-2",
  "family": "AC",
  "title": "Account Management",
  "description": "The organization manages information system accounts...",
  "baselines": ["LOW", "MODERATE", "HIGH"],
  "parameters": [
    {
      "id": "AC-2_prm_1",
      "label": "organization-defined personnel or roles",
      "guidance": "..."
    }
  ],
  "enhancements": ["AC-2(1)", "AC-2(2)", "AC-2(3)"],
  "related_controls": ["AC-3", "AC-5", "IA-4"]
}
```

### 7.4 Evaluate Assessment

**Endpoint**: `POST /api/controls/evaluate/{assessment_id}`

**Query Parameters**:
- `baseline`: LOW, MODERATE, HIGH (default: MODERATE)

### 7.5 Get Evaluation Results

**Endpoint**: `GET /api/controls/evaluation/{assessment_id}`

**Query Parameters**:
- `group_by`: family, status, risk (default: family)

### 7.6 Get Gap Analysis

**Endpoint**: `GET /api/controls/gap-analysis/{assessment_id}`

### 7.7 Load FedRAMP Catalog (Admin)

**Endpoint**: `POST /api/controls/catalog/load`

---

## 8. Artifacts API

### 8.1 Upload Artifact

**Endpoint**: `POST /api/v1/artifacts/upload`

**Request**: `multipart/form-data`
- `file`: The artifact file
- `description`: Optional description

**Response** (200 OK):
```json
{
  "artifact_id": "art-001",
  "artifact_hash": "sha256:abc123...",
  "filename": "sbom.json",
  "size_bytes": 1234,
  "content_type": "application/json",
  "uploaded_at": "2026-01-14T10:00:00.000000"
}
```

### 8.2 List Artifacts

**Endpoint**: `GET /api/v1/artifacts/`

### 8.3 Get Artifact Details

**Endpoint**: `GET /api/v1/artifacts/{artifact_id}`

### 8.4 Get Artifact by Hash

**Endpoint**: `GET /api/v1/artifacts/by-hash/{artifact_hash}`

### 8.5 Get Compliance Profiles

**Endpoint**: `GET /api/v1/artifacts/profiles`

**Response** (200 OK):
```json
{
  "profiles": [
    {
      "id": "nist-800-53-high",
      "name": "NIST 800-53 High",
      "description": "High impact baseline",
      "control_count": 421
    },
    {
      "id": "nist-800-53-moderate",
      "name": "NIST 800-53 Moderate",
      "description": "Moderate impact baseline",
      "control_count": 325
    }
  ]
}
```

---

## 9. Verification API

### 9.1 Submit Verification

**Endpoint**: `POST /api/v1/verification/submit`

### 9.2 Get Verification Status

**Endpoint**: `GET /api/v1/verification/{request_id}/status`

### 9.3 Get Verification Results

**Endpoint**: `GET /api/v1/verification/{request_id}/results`

### 9.4 Blockchain Integration

**Endpoint**: `POST /api/v1/verification/blockchain-integration`

### 9.5 Get Verification Summary

**Endpoint**: `GET /api/v1/verification/summary/{artifact_hash}`

---

## 10. IPFS API

### 10.1 Pin JSON

**Endpoint**: `POST /api/v1/ipfs/pin-json`

### 10.2 Pin File

**Endpoint**: `POST /api/v1/ipfs/pin-file`

### 10.3 Resolve CID

**Endpoint**: `GET /api/v1/ipfs/resolve/{cid}`

### 10.4 List Children

**Endpoint**: `GET /api/v1/ipfs/children/{cid}`

---

## 11. Auditor API

### 11.1 Search Artifacts

**Endpoint**: `GET /api/v1/auditor/search`

### 11.2 Get On-Chain Status

**Endpoint**: `GET /api/v1/auditor/status/{artifact_hash}`

### 11.3 List Reports

**Endpoint**: `GET /api/v1/auditor/reports/{artifact_hash}`

### 11.4 Submit Attestation

**Endpoint**: `POST /api/v1/auditor/attestations`

### 11.5 NFT Operations

**Endpoints**:
- `POST /api/v1/auditor/nft/preview`
- `POST /api/v1/auditor/nft/build-txn`
- `POST /api/v1/auditor/nft/submit`
- `GET /api/v1/auditor/nft/asset/{asset_id}`

---

## RMF Workflow State Machine

### States (22 Total)

| Phase | State | Description |
|-------|-------|-------------|
| PREPARE | `system_created` | Initial state after creation |
| PREPARE | `system_context_draft` | Context information submitted |
| CATEGORIZE | `categorization_pending` | Awaiting categorization |
| CATEGORIZE | `categorization_locked` | **GATE 1** - Categorization locked |
| SELECT | `baseline_selected` | Baseline chosen |
| SELECT | `baseline_locked` | **GATE 2** - Baseline locked |
| IMPLEMENT | `sources_connected` | Artifact sources connected |
| IMPLEMENT | `artifacts_ingested` | Artifacts processed |
| IMPLEMENT | `cd_generated` | Component Definition generated |
| IMPLEMENT | `ssp_generated` | SSP generated |
| ASSESS | `assessment_ready` | Ready for assessment |
| ASSESS | `assessment_in_progress` | Assessment running |
| ASSESS | `assessment_complete` | Assessment finished |
| ASSESS | `sar_generated` | SAR generated |
| ASSESS | `poam_generated` | POA&M generated |
| AUTHORIZE | `authorization_pending` | Awaiting AO decision |
| AUTHORIZE | `authorized` | **GATE 3** - Approved |
| AUTHORIZE | `authorized_with_conditions` | Approved with conditions |
| AUTHORIZE | `not_authorized` | Denied |
| MONITOR | `continuous_monitoring` | Active monitoring |
| MONITOR | `reauthorization_required` | Reauth triggered |
| MONITOR | `decommissioned` | System retired |

### Human Gates

1. **Categorization Lock** - Requires human approval of CIA levels
2. **Baseline Lock** - Requires human approval of selected baseline
3. **Authorization** - AO decision (immutable)

---

## Frontend Integration Checklist

### Implemented ✅
- [ ] Create System
- [ ] List Systems
- [ ] Get System Details
- [ ] Submit Categorization
- [ ] Lock Categorization
- [ ] Submit Baseline
- [ ] Lock Baseline

### To Implement 🔄
- [ ] Get Workflow Status
- [ ] Get Gate Statuses
- [ ] Preview Baselines
- [ ] OSCAL Artifact List
- [ ] OSCAL Assessment Trigger
- [ ] SAR Results Display
- [ ] POA&M Management
- [ ] Authorization Review Dashboard
- [ ] Authorization Decision Submission

---

## Error Handling

All endpoints return standard error responses:

```json
{
  "detail": "Error message here"
}
```

Or validation errors:
```json
{
  "detail": [
    {
      "loc": ["body", "field_name"],
      "msg": "field required",
      "type": "value_error.missing"
    }
  ]
}
```

HTTP Status Codes:
- `200`: Success
- `400`: Bad Request
- `404`: Not Found
- `409`: Conflict (e.g., trying to lock already locked gate)
- `422`: Validation Error
- `500`: Internal Server Error
