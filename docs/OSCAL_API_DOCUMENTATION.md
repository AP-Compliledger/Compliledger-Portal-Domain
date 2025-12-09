# OSCAL API Documentation

**Base URL:** `https://pocoscal-production.up.railway.app`

**Version:** 1.0.0

**Total Endpoints:** 22

---

## Table of Contents

1. [Health & Status](#1-health--status)
2. [Artifacts Management](#2-artifacts-management)
3. [Validation](#3-validation)
4. [Assessment](#4-assessment)
5. [SAR (Security Assessment Results)](#5-sar-security-assessment-results)
6. [POA&M (Plan of Action & Milestones)](#6-poam-plan-of-action--milestones)
7. [Blockchain Proofs](#7-blockchain-proofs)
8. [Export & Sharing](#8-export--sharing)
9. [Diff & History](#9-diff--history)

---

## 1. Health & Status

### GET /api/oscal/status

Check API health and service status.

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/status"
```

**Response (200 OK):**
```json
{
  "status": "online",
  "service": "OSCAL API",
  "version": "1.0.0",
  "database": "healthy",
  "tables": "tables_exist (artifacts: 37)",
  "endpoints_count": 22,
  "timestamp": "2025-12-06T10:46:18.460307"
}
```

---

## 2. Artifacts Management

### POST /api/oscal/import

Import an OSCAL document as an artifact.

**Request Body:**
```json
{
  "oscal_json": {
    "component-definition": {
      "uuid": "12345678-1234-1234-1234-123456789abc",
      "metadata": {
        "title": "Test Component Definition",
        "version": "1.0",
        "oscal-version": "1.0.0"
      },
      "components": [
        {
          "uuid": "comp-1",
          "type": "software",
          "title": "Test Component",
          "description": "A test software component"
        }
      ]
    }
  },
  "artifact_type": "component-definition",
  "title": "My Component Definition",
  "description": "Test component for demo"
}
```

**Supported artifact_type values:**
- `component-definition`
- `ssp` (System Security Plan)
- `sar` (Security Assessment Results)
- `poam` (Plan of Action & Milestones)

**cURL:**
```bash
curl -X POST "https://pocoscal-production.up.railway.app/api/oscal/import" \
  -H "Content-Type: application/json" \
  -d '{
    "oscal_json": {
      "component-definition": {
        "uuid": "12345678-1234-1234-1234-123456789abc",
        "metadata": {
          "title": "Test Component Definition",
          "version": "1.0",
          "oscal-version": "1.0.0"
        },
        "components": [
          {
            "uuid": "comp-1",
            "type": "software",
            "title": "Test Component",
            "description": "A test software component"
          }
        ]
      }
    },
    "artifact_type": "component-definition",
    "title": "My Component Definition",
    "description": "Test component for demo"
  }'
```

**Response (200 OK):**
```json
{
  "success": true,
  "artifact_id": "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d",
  "message": "OSCAL component-definition imported successfully"
}
```

---

### GET /api/oscal/artifacts

List all OSCAL artifacts with pagination and filtering.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `type` | string | Filter by artifact type (e.g., `component-definition`, `ssp`, `sar`) |
| `search` | string | Search in title/description |
| `page` | integer | Page number (default: 1) |
| `limit` | integer | Items per page (default: 20) |

**cURL:**
```bash
# List all artifacts
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/artifacts"

# Filter by type
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/artifacts?type=component-definition"

# Search
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/artifacts?search=Component"
```

**Response (200 OK):**
```json
{
  "total": 37,
  "page": 1,
  "limit": 20,
  "pages": 2,
  "artifacts": [
    {
      "id": "6806b4b2-f33e-45a5-8648-c5c89a343c6c",
      "type": "component-definition",
      "title": "Sanity Component",
      "status": "imported",
      "ipfs_cid": null,
      "blockchain_txid": null,
      "created_at": "2025-12-05T20:03:36.975353",
      "updated_at": "2025-12-05T20:03:36.975357"
    }
  ]
}
```

---

### GET /api/oscal/artifacts/{artifact_id}

Get a specific artifact by ID.

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/artifacts/0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d"
```

**Response (200 OK):**
```json
{
  "id": "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d",
  "type": "component-definition",
  "title": "My Component Definition",
  "description": "Test component for demo",
  "content": {
    "component-definition": {
      "uuid": "12345678-1234-1234-1234-123456789abc",
      "metadata": {
        "title": "Test Component Definition",
        "version": "1.0",
        "oscal-version": "1.0.0"
      },
      "components": [
        {
          "uuid": "comp-1",
          "type": "software",
          "title": "Test Component",
          "description": "A test software component"
        }
      ]
    }
  },
  "status": "imported",
  "ipfs_cid": null,
  "blockchain_txid": null,
  "created_at": "2025-12-06T10:45:43.586774",
  "updated_at": "2025-12-06T10:45:43.586778",
  "metadata": {}
}
```

---

### DELETE /api/oscal/artifacts/{artifact_id}

Delete an artifact.

**cURL:**
```bash
curl -X DELETE "https://pocoscal-production.up.railway.app/api/oscal/artifacts/0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Artifact deleted successfully"
}
```

---

## 3. Validation

### POST /api/oscal/validate

Validate an OSCAL document structure.

**Request Body:**
```json
{
  "oscal_json": {
    "component-definition": {
      "uuid": "12345678-1234-1234-1234-123456789abc",
      "metadata": {
        "title": "Test Component Definition",
        "version": "1.0",
        "oscal-version": "1.0.0"
      },
      "components": [
        {
          "uuid": "comp-1",
          "type": "software",
          "title": "Test Component",
          "description": "A test software component"
        }
      ]
    }
  },
  "model_type": "component-definition"
}
```

**cURL:**
```bash
curl -X POST "https://pocoscal-production.up.railway.app/api/oscal/validate" \
  -H "Content-Type: application/json" \
  -d '{
    "oscal_json": {
      "component-definition": {
        "uuid": "12345678-1234-1234-1234-123456789abc",
        "metadata": {
          "title": "Test Component Definition",
          "version": "1.0",
          "oscal-version": "1.0.0"
        },
        "components": []
      }
    },
    "model_type": "component-definition"
  }'
```

**Response (200 OK):**
```json
{
  "valid": true,
  "model_type": "component-definition",
  "errors": null,
  "message": "Validation passed"
}
```

---

## 4. Assessment

### POST /api/oscal/assess

Trigger an AI-powered security assessment on an artifact.

**Request Body:**
```json
{
  "artifact_id": "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d",
  "framework": "NIST-800-53"
}
```

**Supported frameworks:**
- `NIST-800-53`
- `FedRAMP`

**cURL:**
```bash
curl -X POST "https://pocoscal-production.up.railway.app/api/oscal/assess" \
  -H "Content-Type: application/json" \
  -d '{
    "artifact_id": "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d",
    "framework": "NIST-800-53"
  }'
```

**Response (200 OK):**
```json
{
  "assessment_id": "6fb959a4-58f9-4463-80a4-12b5cddc06e0",
  "status": "running",
  "message": "Assessment started successfully"
}
```

---

### GET /api/oscal/assessment/{assessment_id}/status

Check the status of an assessment.

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/assessment/6fb959a4-58f9-4463-80a4-12b5cddc06e0/status"
```

**Response (200 OK):**
```json
{
  "assessment_id": "6fb959a4-58f9-4463-80a4-12b5cddc06e0",
  "status": "completed",
  "progress": 100.0,
  "findings_count": 4,
  "started_at": "2025-12-06T10:45:47.430955",
  "completed_at": "2025-12-06T10:46:10.400026"
}
```

**Status values:**
- `pending`
- `running`
- `completed`
- `failed`

---

## 5. SAR (Security Assessment Results)

### GET /api/oscal/sar/{assessment_id}

Get Security Assessment Results for an assessment.

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/sar/6fb959a4-58f9-4463-80a4-12b5cddc06e0"
```

**Response (200 OK):**
```json
{
  "assessment_id": "6fb959a4-58f9-4463-80a4-12b5cddc06e0",
  "artifact_id": "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d",
  "framework": "NIST-800-53",
  "status": "completed",
  "results": {
    "risk_assessment": [
      {
        "risk": "Inadequate audit logging capabilities",
        "severity": "high"
      },
      {
        "risk": "Lack of a defined flaw remediation process",
        "severity": "high"
      }
    ],
    "compliance_status": {
      "AC-1": "pass",
      "AC-2": "fail",
      "AU-2": "fail",
      "IA-2": "pass",
      "SC-28": "fail",
      "SI-2": "fail"
    },
    "recommendations": [
      "Implement a comprehensive audit logging mechanism",
      "Establish and document a formal vulnerability management process"
    ]
  }
}
```

---

### GET /api/oscal/sar/{assessment_id}/findings

Get findings from an assessment with optional severity filter.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `severity` | string | Filter by severity: `high`, `medium`, `low` |

**cURL:**
```bash
# All findings
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/sar/6fb959a4-58f9-4463-80a4-12b5cddc06e0/findings"

# High severity only
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/sar/6fb959a4-58f9-4463-80a4-12b5cddc06e0/findings?severity=high"
```

**Response (200 OK):**
```json
{
  "assessment_id": "6fb959a4-58f9-4463-80a4-12b5cddc06e0",
  "total_findings": 4,
  "findings": [
    {
      "control_id": "AU-2",
      "severity": "high",
      "description": "The component-definition does not specify the implementation of comprehensive audit logging.",
      "recommendation": "Update the component to generate detailed audit logs for all events."
    },
    {
      "control_id": "SI-2",
      "severity": "high",
      "description": "The component lacks a defined process for flaw remediation.",
      "recommendation": "Establish a formal vulnerability management process."
    }
  ]
}
```

---

## 6. POA&M (Plan of Action & Milestones)

### POST /api/oscal/poam/from-finding

Create a POA&M item from a finding.

**Request Body:**
```json
{
  "artifact_id": "d8c745b9-0543-4d66-a1c2-55f8d3735380",
  "finding_id": "finding-001",
  "title": "Security Control Gap",
  "description": "Missing security control implementation",
  "risk_level": "high",
  "severity": "high"
}
```

**cURL:**
```bash
curl -X POST "https://pocoscal-production.up.railway.app/api/oscal/poam/from-finding" \
  -H "Content-Type: application/json" \
  -d '{
    "artifact_id": "d8c745b9-0543-4d66-a1c2-55f8d3735380",
    "finding_id": "finding-001",
    "title": "Security Control Gap",
    "description": "Missing security control implementation",
    "risk_level": "high",
    "severity": "high"
  }'
```

**Response (200 OK):**
```json
{
  "success": true,
  "poam_id": "99e23b9b-1083-4a44-a1a3-34fec9c72382",
  "message": "POA&M item created successfully"
}
```

---

### GET /api/oscal/poam

List all POA&M items.

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/poam"
```

**Response (200 OK):**
```json
{
  "total": 4,
  "page": 1,
  "limit": 20,
  "items": [
    {
      "id": "27f48ef0-9d62-4742-8fd9-a8312a730f74",
      "title": "Security Control Gap",
      "severity": "high",
      "status": "open",
      "completion_percentage": 0,
      "due_date": null,
      "created_at": "2025-12-05T20:04:02.734608"
    }
  ]
}
```

---

### GET /api/oscal/poam/{poam_id}

Get POA&M item details.

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/poam/99e23b9b-1083-4a44-a1a3-34fec9c72382"
```

**Response (200 OK):**
```json
{
  "id": "99e23b9b-1083-4a44-a1a3-34fec9c72382",
  "finding_id": "finding-001",
  "artifact_id": "d8c745b9-0543-4d66-a1c2-55f8d3735380",
  "title": "Security Control Gap",
  "description": "Missing security control implementation",
  "severity": "high",
  "status": "open",
  "remediation_plan": null,
  "due_date": null,
  "completion_percentage": 0,
  "assigned_to": null,
  "created_at": "2025-12-06T10:46:12.863808",
  "updated_at": "2025-12-06T10:46:12.863809",
  "history": [
    {
      "action": "created",
      "timestamp": "2025-12-06T10:46:12.863414",
      "details": "POA&M item created from finding"
    }
  ]
}
```

---

### PATCH /api/oscal/poam/{poam_id}

Update a POA&M item.

**Request Body:**
```json
{
  "status": "in_progress",
  "completion_percentage": 50,
  "remediation_plan": "Implementing security controls"
}
```

**cURL:**
```bash
curl -X PATCH "https://pocoscal-production.up.railway.app/api/oscal/poam/99e23b9b-1083-4a44-a1a3-34fec9c72382" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "in_progress",
    "completion_percentage": 50,
    "remediation_plan": "Implementing security controls"
  }'
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "POA&M item updated successfully"
}
```

---

### GET /api/oscal/poam/{poam_id}/history

Get POA&M item change history.

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/poam/99e23b9b-1083-4a44-a1a3-34fec9c72382/history"
```

**Response (200 OK):**
```json
{
  "poam_id": "99e23b9b-1083-4a44-a1a3-34fec9c72382",
  "history": [
    {
      "action": "created",
      "timestamp": "2025-12-06T10:46:12.863414",
      "details": "POA&M item created from finding"
    }
  ]
}
```

---

## 7. Blockchain Proofs

### GET /api/oscal/proofs/{artifact_id}

Get blockchain proof for an artifact.

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/proofs/0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d"
```

**Response (200 OK):** *(if anchored)*
```json
{
  "artifact_id": "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d",
  "blockchain": "algorand",
  "transaction_id": "ABC123...",
  "anchored_at": "2025-12-06T10:46:15.000000"
}
```

**Response (404 Not Found):** *(if not anchored)*
```json
{
  "detail": "Artifact not anchored to blockchain"
}
```

---

### POST /api/oscal/proofs/{artifact_id}/verify

Verify a blockchain proof.

**Request Body:**
```json
{
  "transaction_id": "ABC123..."
}
```

**cURL:**
```bash
curl -X POST "https://pocoscal-production.up.railway.app/api/oscal/proofs/0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d/verify" \
  -H "Content-Type: application/json" \
  -d '{"transaction_id": "test-txn-123"}'
```

**Response (200 OK):**
```json
{
  "artifact_id": "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d",
  "transaction_id": "test-txn-123",
  "verified": false,
  "message": "Verification failed: Transaction not found on blockchain: 400"
}
```

---

## 8. Export & Sharing

### GET /api/oscal/export/{artifact_id}

Export an artifact in specified format.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `format` | string | Export format: `json` (default), `xml`, `yaml` |

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/export/0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d?format=json"
```

**Response (200 OK):**
```json
{
  "artifact_id": "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d",
  "format": "json",
  "content": {
    "component-definition": {
      "uuid": "12345678-1234-1234-1234-123456789abc",
      "metadata": {
        "title": "Test Component Definition",
        "version": "1.0",
        "oscal-version": "1.0.0"
      },
      "components": [...]
    }
  },
  "exported_at": "2025-12-06T10:46:16.241086"
}
```

---

### GET /api/oscal/export/bundle

Export multiple artifacts as a bundle.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `format` | string | Export format: `json` (default) |
| `artifacts` | string | Comma-separated artifact IDs |

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/export/bundle?format=json&artifacts=id1,id2"
```

**Response (200 OK):**
```json
{
  "artifact_count": 2,
  "format": "json",
  "bundle": {
    "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d": {
      "type": "component-definition",
      "title": "My Component Definition",
      "content": {...}
    },
    "438942fb-1fa9-4517-8e2b-66d01567d1f7": {
      "type": "ssp",
      "title": "My SSP",
      "content": {...}
    }
  },
  "exported_at": "2025-12-06T10:46:16.608405"
}
```

---

### POST /api/oscal/share/{artifact_id}

Generate a shareable link for an artifact.

**Request Body:**
```json
{
  "expiration_days": 7,
  "permissions": "read"
}
```

**cURL:**
```bash
curl -X POST "https://pocoscal-production.up.railway.app/api/oscal/share/0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d" \
  -H "Content-Type: application/json" \
  -d '{"expiration_days": 7, "permissions": "read"}'
```

**Response (200 OK):**
```json
{
  "artifact_id": "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d",
  "share_token": "39f30528-983f-4dad-b292-a7ecd4f4a96f",
  "share_url": "/api/oscal/shared/39f30528-983f-4dad-b292-a7ecd4f4a96f",
  "access_level": "read_only",
  "expires_at": "2025-12-07T10:46:16.956801"
}
```

---

## 9. Diff & History

### GET /api/oscal/diff/{artifact_id_1}/{artifact_id_2}

Compare two artifacts.

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/diff/id1/id2"
```

**Response (200 OK):**
```json
{
  "artifact1_id": "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d",
  "artifact2_id": "438942fb-1fa9-4517-8e2b-66d01567d1f7",
  "identical": false,
  "differences_count": 2,
  "differences": null
}
```

---

### GET /api/oscal/history/{artifact_id}

Get change history for an artifact.

**cURL:**
```bash
curl -X GET "https://pocoscal-production.up.railway.app/api/oscal/history/0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d"
```

**Response (200 OK):**
```json
{
  "artifact_id": "0cbf7e51-0d2d-41a6-85cf-fc4dbcbe164d",
  "history": [
    {
      "timestamp": "2025-12-06T10:45:43.586774",
      "action": "created",
      "user": "system",
      "details": "Artifact imported as component-definition"
    }
  ]
}
```

---

## Error Responses

All endpoints return standard error responses:

**400 Bad Request:**
```json
{
  "detail": "Invalid request body"
}
```

**404 Not Found:**
```json
{
  "detail": "Artifact not found"
}
```

**422 Unprocessable Entity:**
```json
{
  "detail": [
    {
      "loc": ["body", "artifact_id"],
      "msg": "field required",
      "type": "value_error.missing"
    }
  ]
}
```

**500 Internal Server Error:**
```json
{
  "detail": "Internal server error"
}
```

---

## TypeScript Types

See `src/lib/api.ts` for complete TypeScript interface definitions for all request/response types.
