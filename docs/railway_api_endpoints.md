# Railway API Endpoints (Smoke/Docs)

This document summarizes the deployed Railway API surface used in smoke tests, with example requests and expected responses observed during recent runs.

Base URL: https://poc-production-4050.up.railway.app
API prefix: /api/v1

## Health
- GET /
  - Returns service status (JSON or HTML depending on deployment).

## Artifacts
- POST /artifacts/upload
  - Multipart fields: file (@sbom.json), description (optional)
  - Response (example):
    {
      "artifact_id": "30eb6ccf-...",
      "artifact_hash": "50f7ddaee0...8724a",
      "type": "sbom",
      "status": "parsed",
      "filename": "my_sbom.json",
      "dependencies_count": 0
    }
- GET /artifacts/
  - Response:
    { "artifacts": [ { "artifact_id": "...", "type": "sbom", "filename": "my_sbom.json", "hash": "...", "description": "..." } ], "count": N }
- GET /artifacts/profiles
  - Response:
    { "profiles": [ { "id": "nist-800-53-high", "name": "NIST 800-53 (High)", "description": "...", "controls_count": 325 }, ... ] }
- GET /artifacts/{artifact_id}
  - Response (example for minimal SBOM):
    {
      "type": "sbom",
      "format": "unknown",
      "name": "Unnamed SBOM",
      "version": "1.0.0",
      "components": [],
      "metadata": {},
      "id": "<artifact_id>",
      "hash": "<artifact_hash>",
      "filename": "my_sbom.json",
      "description": "Smoke test SBOM",
      "dependencies": []
    }

## Verification
- POST /verification/submit
  - Form fields: artifact_id, profile_id, wallet_address
  - Response:
    { "verification_request_id": "...", "status": "submitted", "artifact_hash": "..." }
- GET /verification/{request_id}/status
  - Response (mock progression): pending → completed with progress 0..100; includes blockchain_txn_id/oscal_cid fields.
- GET /verification/{request_id}/results
  - Response:
    {
      "compliance_score": 85,
      "controls": { "total": 50, "passed": 42, "failed": 8, "not_applicable": 0 },
      "blockchain_proof": { "txn_id": "mock-txn-id", "timestamp": "...", "network": "algorand-testnet" },
      "oscal_documents": { "component_definition": {"url": "..."}, "assessment_plan": {"url": "..."}, "assessment_results": {"url": "..."}, "poam": {"url": "..."} }
    }
- GET /verification/{request_id}/download
  - Response: { "download_links": { "all": "/api/v1/verification/{id}/download/all", "component_definition": "...", "assessment_plan": "...", "assessment_results": "...", "poam": "..." } }

### Blockchain Integration
- POST /verification/blockchain-integration
  - JSON body: { "artifact_data": { "hash": "...", "name": "my_sbom.json", "type": "sbom", "analysis_results": { ... } }, "profile_id": "nist-800-53-high" }
  - Response:
    {
      "request_id": "...",
      "status": "success",
      "artifact_hash": "...",
      "profile_id": "...",
      "oscal_cid": "Qm...",
      "oscal_url": "https://gateway.pinata.cloud/ipfs/Qm...",
      "registry_app_id": 744263858,
      "oracle_app_id": 744263859,
      "registry_tx_id": null,
      "registry_tx_url": null,
      "oracle_tx_id": null,
      "oracle_tx_url": null,
      "skipped_oracle": false,
      "compliance_score": 0,
      "message": "Artifact successfully processed through blockchain integration"
    }
- POST /verification/blockchain-integration/by-artifact/{artifact_id}
  - JSON body: { "profile_id": "nist-800-53-high" }
  - Response similar to above, includes artifact_id.
- GET /verification/status/{artifact_hash}
  - Response: { "artifact_hash": "...", "registry_app_id": 744263858, "status_code": 1, "status": "Verified" }
- GET /verification/reports/{artifact_hash}
  - Response:
    {
      "artifact_hash": "...",
      "verified": { "directory_cid": "Qm...", "directory_url": "https://gateway.pinata.cloud/ipfs/Qm...", "component_definition": ".../component-definition.json", "assessment_plan": ".../assessment-plan.json", "assessment_results": ".../assessment-results.json", "poam": ".../poam.json" },
      "initial": { ... }
    }
- GET /verification/debug/{artifact_hash}
  - Response includes signer, registry/oracle app ids, and small global state objects.

## Auditor
- GET /auditor/search?artifact_hash={hash}
  - Response: paginated list of prior verifications (mock/example data).
- GET /auditor/status/{artifact_hash}
  - Response mirrors verification status: { status: "Verified", status_code: 1, registry_app_id: ... }
- GET /auditor/reports/{artifact_hash}
  - Response: { "detail": "No completed reports found for artifact_hash" } (in current demo).
- POST /auditor/attestations
  - Body: { artifact_hash, auditor_id, statement, status }
  - Response: { status: "accepted", attestation: { ... } }
- GET /auditor/attestations/{artifact_hash}
  - Response: { artifact_hash, count, items: [ ... ] }
- GET /auditor/oscal/{verification_id}
  - Response: { verification_id, oscal_documents: { component_definition: {url}, assessment_plan: {url}, assessment_results: {url}, poam: {url} } }
- GET /auditor/audit-trail/{company_id}
  - Response: company metadata, compliance trend, and sample verifications.

## IPFS
- POST /ipfs/pin-file
  - Multipart: file, name, artifact_hash (optional)
  - Response: { "ipfs_cid": "Qm...", "ipfs_url": "https://gateway.pinata.cloud/ipfs/Qm..." }
- POST /ipfs/pin-json
  - JSON body: { name, artifact_hash, data: { ... } }
  - Response: { "ipfs_cid": "Qm...", "ipfs_url": "..." }

## Controls
- GET /controls/families
  - Response: { families: [ { key: "AC", count: 147 }, ... ] }
- GET /controls?limit=5
  - Response: { items: [ { id: "PO.1.1", title: "Create SBOMs", category: "Produce", criticality: "high" }, ... ], total: 5 }
- GET /controls?q=access&field=title&limit=5
  - Response: filtered items by title containing "access".
- POST /controls/recommend
  - Body: { artifact_text: string, limit: number }
  - Response: { items: [ { id, title, category, criticality, relevance_score }, ... ], total }

---
Notes:
- Many verification responses use mock IDs (e.g., mock-txn-id) in the current smoke environment.
- IPFS content is accessible via the provided gateway URLs; local `ipfs` CLI is optional.
