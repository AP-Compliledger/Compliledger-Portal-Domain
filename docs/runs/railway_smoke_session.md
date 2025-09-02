# Railway Smoke Session Log

The following captures a full smoke session across controls, artifacts, verification, blockchain integration, auditor, and IPFS endpoints.

## Session Output

```
},
        {
            "key": "MA",
            "count": 30
        },
        {
            "key": "MP",
            "count": 30
        },
        {
            "key": "OTHER",
            "count": 21
        },
        {
            "key": "PE",
            "count": 59
        },
        {
            "key": "PL",
            "count": 17
        },
        {
            "key": "PM",
            "count": 37
        },
        {
            "key": "PS",
            "count": 18
        },
        {
            "key": "PT",
            "count": 21
        },
        {
            "key": "RA",
            "count": 26
        },
        {
            "key": "SA",
            "count": 145
        },
        {
            "key": "SC",
            "count": 162
        },
        {
            "key": "SI",
            "count": 118
        },
        {
            "key": "SR",
            "count": 27
        }
    ]
}

==> [Controls] GET /api/v1/controls?limit=5
{
    "items": [
        {
            "id": "PO.1.1",
            "title": "Create SBOMs",
            "category": "Produce",
            "criticality": "high"
        },
        {
            "id": "PO.1.3",
            "title": "Document Provenance",
            "category": "Produce",
            "criticality": "medium"
        },
        {
            "id": "PO.3.1",
            "title": "Sign Software",
            "category": "Produce",
            "criticality": "high"
        },
        {
            "id": "PO.3.2",
            "title": "Archive Software",
            "category": "Produce",
            "criticality": "medium"
        },
        {
            "id": "PO.5.1",
            "title": "Document Security Features",
            "category": "Produce",
            "criticality": "medium"
        }
    ],
    "total": 5
}

==> [Controls] GET /api/v1/controls?q=access&field=title&limit=5
{
    "items": [
        {
            "id": "ac-13",
            "title": "Supervision and Review \u2014 Access Control",
            "category": "Security",
            "criticality": "medium"
        },
        {
            "id": "ac-17",
            "title": "Remote Access",
            "category": "Security",
            "criticality": "medium"
        },
        {
            "id": "ac-17.3",
            "title": "Managed Access Control Points",
            "category": "Security",
            "criticality": "medium"
        },
        {
            "id": "ac-17.4",
            "title": "Privileged Commands and Access",
            "category": "Security",
            "criticality": "medium"
        },
        {
            "id": "ac-17.7",
            "title": "Additional Protection for Security Function Access",
            "category": "Security",
            "criticality": "medium"
        }
    ],
    "total": 5
}

==> [Controls] POST /api/v1/controls/recommend
{
    "items": [
        {
            "id": "ac-3.7",
            "title": "Role-based Access Control",
            "category": "Security",
            "criticality": "medium",
            "relevance_score": 22
        },
        {
            "id": "ac-3.10",
            "title": "Audited Override of Access Control Mechanisms",
            "category": "Security",
            "criticality": "medium",
            "relevance_score": 17
        },
        {
            "id": "ac-3.3",
            "title": "Mandatory Access Control",
            "category": "Security",
            "criticality": "medium",
            "relevance_score": 14
        }
    ],
    "total": 3
}

==> [IPFS] POST /api/v1/ipfs/pin-file
{
    "ipfs_cid": "Qmc9Ch7vuhkhpSVPuUmrJRhkacwe6ArErWhWHmDRZHoJzv",
    "ipfs_url": "https://gateway.pinata.cloud/ipfs/Qmc9Ch7vuhkhpSVPuUmrJRhkacwe6ArErWhWHmDRZHoJzv"
}
(.venv) satyamsinghal@Satyams-MacBook-Air POC_Backend % ipfs cat Qmc9Ch7vuhkhpSVPuUmrJRhkacwe6ArErWhWHmDRZHoJzv

zsh: command not found: ipfs
(.venv) satyamsinghal@Satyams-MacBook-Air POC_Backend % bash compliledger/tests/api_endpoints_smoke.sh https://poc-production-4050.up.railway.app --profile nist-800-53-high

==> [1/20] Health check GET /

==> [2/20] POST /api/v1/artifacts/upload
Upload response: {"artifact_id":"30eb6ccf-f89c-4459-8ce0-27f183d78030","artifact_hash":"50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a","type":"sbom","status":"parsed","filename":"my_sbom.json","dependencies_count":0}

==> [3/20] GET /api/v1/artifacts/
{
    "artifacts": [
        {
            "artifact_id": "b57902cb-5cb5-4c1d-9b49-7afdc804455d",
            "type": "sbom",
            "filename": "my_sbom.json",
            "hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
            "description": "Smoke test SBOM"
        },
        {
            "artifact_id": "30eb6ccf-f89c-4459-8ce0-27f183d78030",
            "type": "sbom",
            "filename": "my_sbom.json",
            "hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
            "description": "Smoke test SBOM"
        }
    ],
    "count": 2
}

==> [4/20] GET /api/v1/artifacts/profiles
{
    "profiles": [
        {
            "id": "nist-800-53-low",
            "name": "NIST 800-53 (Low)",
            "description": "NIST 800-53 Low-Impact Baseline",
            "controls_count": 115
        },
        {
            "id": "nist-800-53-moderate",
            "name": "NIST 800-53 (Moderate)",
            "description": "NIST 800-53 Moderate-Impact Baseline",
            "controls_count": 261
        },
        {
            "id": "nist-800-53-high",
            "name": "NIST 800-53 (High)",
            "description": "NIST 800-53 High-Impact Baseline",
            "controls_count": 325
        }
    ]
}

==> [5/20] GET /api/v1/artifacts/{artifact_id}
{
    "type": "sbom",
    "format": "unknown",
    "name": "Unnamed SBOM",
    "version": "1.0.0",
    "components": [],
    "metadata": {},
    "id": "30eb6ccf-f89c-4459-8ce0-27f183d78030",
    "hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
    "filename": "my_sbom.json",
    "description": "Smoke test SBOM",
    "dependencies": []
}

==> [6/20] POST /api/v1/verification/submit (profile_id=nist-800-53-high)
Submit response: {"verification_request_id":"613c339c-b03b-42c0-846c-b056b40e83b2","status":"submitted","artifact_hash":"50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a"}

==> [7/20] GET /api/v1/verification/{request_id}/status (poll)
{
    "request_id": "613c339c-b03b-42c0-846c-b056b40e83b2",
    "status": "pending",
    "progress": 10,
    "created_at": "2025-08-28T17:47:25.087283",
    "updated_at": "2025-08-28T17:47:25.643695",
    "completed_at": null,
    "blockchain_txn_id": null,
    "oscal_cid": null
}
{
    "request_id": "613c339c-b03b-42c0-846c-b056b40e83b2",
    "status": "pending",
    "progress": 20,
    "created_at": "2025-08-28T17:47:25.087283",
    "updated_at": "2025-08-28T17:47:26.565697",
    "completed_at": null,
    "blockchain_txn_id": null,
    "oscal_cid": null
}
{
    "request_id": "613c339c-b03b-42c0-846c-b056b40e83b2",
    "status": "pending",
    "progress": 30,
    "created_at": "2025-08-28T17:47:25.087283",
    "updated_at": "2025-08-28T17:47:27.904994",
    "completed_at": null,
    "blockchain_txn_id": null,
    "oscal_cid": null
}
{
    "request_id": "613c339c-b03b-42c0-846c-b056b40e83b2",
    "status": "pending",
    "progress": 40,
    "created_at": "2025-08-28T17:47:25.087283",
    "updated_at": "2025-08-28T17:47:28.847408",
    "completed_at": null,
    "blockchain_txn_id": null,
    "oscal_cid": null
}
{
    "request_id": "613c339c-b03b-42c0-846c-b056b40e83b2",
    "status": "pending",
    "progress": 50,
    "created_at": "2025-08-28T17:47:25.087283",
    "updated_at": "2025-08-28T17:47:30.010508",
    "completed_at": null,
    "blockchain_txn_id": null,
    "oscal_cid": null
}
{
    "request_id": "613c339c-b03b-42c0-846c-b056b40e83b2",
    "status": "pending",
    "progress": 60,
    "created_at": "2025-08-28T17:47:25.087283",
    "updated_at": "2025-08-28T17:47:30.965513",
    "completed_at": null,
    "blockchain_txn_id": null,
    "oscal_cid": null
}
{
    "request_id": "613c339c-b03b-42c0-846c-b056b40e83b2",
    "status": "pending",
    "progress": 70,
    "created_at": "2025-08-28T17:47:25.087283",
    "updated_at": "2025-08-28T17:47:32.066857",
    "completed_at": null,
    "blockchain_txn_id": null,
    "oscal_cid": null
}
{
    "request_id": "613c339c-b03b-42c0-846c-b056b40e83b2",
    "status": "pending",
    "progress": 80,
    "created_at": "2025-08-28T17:47:25.087283",
    "updated_at": "2025-08-28T17:47:33.382532",
    "completed_at": null,
    "blockchain_txn_id": null,
    "oscal_cid": null
}
{
    "request_id": "613c339c-b03b-42c0-846c-b056b40e83b2",
    "status": "completed",
    "progress": 100,
    "created_at": "2025-08-28T17:47:25.087283",
    "updated_at": "2025-08-28T17:47:34.254446",
    "completed_at": "2025-08-28T17:47:34.254436",
    "blockchain_txn_id": "mock-txn-id",
    "oscal_cid": "mock-ipfs-cid"
}

==> [8/20] GET /api/v1/verification/{request_id}/results
{
    "request_id": "613c339c-b03b-42c0-846c-b056b40e83b2",
    "artifact_id": "30eb6ccf-f89c-4459-8ce0-27f183d78030",
    "profile_id": "nist-800-53-high",
    "wallet_address": "TESTADDRESS123",
    "compliance_score": 85,
    "controls": {
        "total": 50,
        "passed": 42,
        "failed": 8,
        "not_applicable": 0
    },
    "blockchain_proof": {
        "txn_id": "mock-txn-id",
        "timestamp": "2025-08-28T17:47:34.254436",
        "network": "algorand-testnet"
    },
    "oscal_documents": {
        "component_definition": {
            "cid": "mock-ipfs-cid/component-definition.json",
            "url": "https://ipfs.io/ipfs/mock-ipfs-cid/component-definition.json"
        },
        "assessment_plan": {
            "cid": "mock-ipfs-cid/assessment-plan.json",
            "url": "https://ipfs.io/ipfs/mock-ipfs-cid/assessment-plan.json"
        },
        "assessment_results": {
            "cid": "mock-ipfs-cid/assessment-results.json",
            "url": "https://ipfs.io/ipfs/mock-ipfs-cid/assessment-results.json"
        },
        "poam": {
            "cid": "mock-ipfs-cid/poam.json",
            "url": "https://ipfs.io/ipfs/mock-ipfs-cid/poam.json"
        }
    }
}

==> [9/20] GET /api/v1/verification/{request_id}/download
{
    "download_links": {
        "all": "/api/v1/verification/613c339c-b03b-42c0-846c-b056b40e83b2/download/all",
        "component_definition": "/api/v1/verification/613c339c-b03b-42c0-846c-b056b40e83b2/download/component-definition",
        "assessment_plan": "/api/v1/verification/613c339c-b03b-42c0-846c-b056b40e83b2/download/assessment-plan",
        "assessment_results": "/api/v1/verification/613c339c-b03b-42c0-846c-b056b40e83b2/download/assessment-results",
        "poam": "/api/v1/verification/613c339c-b03b-42c0-846c-b056b40e83b2/download/poam"
    }
}

==> [10/20] POST /api/v1/verification/blockchain-integration (profile_id=nist-800-53-high)
{
    "request_id": "02bcc75b-b73d-434a-8b98-7b45d93aa45a",
    "status": "success",
    "artifact_hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
    "profile_id": "nist-800-53-high",
    "oscal_cid": "Qmd9QfctJu2f4kjvFcPcALoyhzZE5TrKksm6wCgo2FzJdj",
    "oscal_url": "https://gateway.pinata.cloud/ipfs/Qmd9QfctJu2f4kjvFcPcALoyhzZE5TrKksm6wCgo2FzJdj",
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

==> [11/20] POST /api/v1/verification/blockchain-integration/by-artifact/{artifact_id} (profile_id=nist-800-53-high)
{
    "request_id": "c7427534-bf51-4faf-bb2d-3f7bb7405ea1",
    "status": "success",
    "artifact_id": "30eb6ccf-f89c-4459-8ce0-27f183d78030",
    "artifact_hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
    "profile_id": "nist-800-53-high",
    "oscal_cid": "QmdWZo1VCu67tHKxK49MQsoujaahBsqHLFAkBKsCis6jg8",
    "oscal_url": "https://gateway.pinata.cloud/ipfs/QmdWZo1VCu67tHKxK49MQsoujaahBsqHLFAkBKsCis6jg8",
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

==> [12/20] GET /api/v1/verification/status/{artifact_hash}
{
    "artifact_hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
    "registry_app_id": 744263858,
    "status_code": 1,
    "status": "Verified"
}

==> [13/20] GET /api/v1/verification/reports/{artifact_hash}
{
    "artifact_hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
    "verified": {
        "directory_cid": "QmdWZo1VCu67tHKxK49MQsoujaahBsqHLFAkBKsCis6jg8",
        "directory_url": "https://gateway.pinata.cloud/ipfs/QmdWZo1VCu67tHKxK49MQsoujaahBsqHLFAkBKsCis6jg8",
        "component_definition": "https://gateway.pinata.cloud/ipfs/QmdWZo1VCu67tHKxK49MQsoujaahBsqHLFAkBKsCis6jg8/component-definition.json",
        "assessment_plan": "https://gateway.pinata.cloud/ipfs/QmdWZo1VCu67tHKxK49MQsoujaahBsqHLFAkBKsCis6jg8/assessment-plan.json",
        "assessment_results": "https://gateway.pinata.cloud/ipfs/QmdWZo1VCu67tHKxK49MQsoujaahBsqHLFAkBKsCis6jg8/assessment-results.json",
        "poam": "https://gateway.pinata.cloud/ipfs/QmdWZo1VCu67tHKxK49MQsoujaahBsqHLFAkBKsCis6jg8/poam.json"
    },
    "initial": {
        "directory_cid": "Qmdx8QWW1tE8ivQr2ZrzADhwkkMDFya9qCsKEtacHhCHPx",
        "directory_url": "https://gateway.pinata.cloud/ipfs/Qmdx8QWW1tE8ivQr2ZrzADhwkkMDFya9qCsKEtacHhCHPx",
        "component_definition": "https://gateway.pinata.cloud/ipfs/Qmdx8QWW1tE8ivQr2ZrzADhwkkMDFya9qCsKEtacHhCHPx/component-definition.json",
        "assessment_plan": "https://gateway.pinata.cloud/ipfs/Qmdx8QWW1tE8ivQr2ZrzADhwkkMDFya9qCsKEtacHhCHPx/assessment-plan.json",
        "assessment_results": "https://gateway.pinata.cloud/ipfs/Qmdx8QWW1tE8ivQr2ZrzADhwkkMDFya9qCsKEtacHhCHPx/assessment-results.json",
        "poam": "https://gateway.pinata.cloud/ipfs/Qmdx8QWW1tE8ivQr2ZrzADhwkkMDFya9qCsKEtacHhCHPx/poam.json"
    }
}

==> [14/20] GET /api/v1/verification/debug/{artifact_hash}
{
    "artifact_hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
    "signer": "5IGW4MX4LXEXU6OX4QBUJ2TZ2AH6DWMADY5HPJ6NAI3D7RPTQNEDMOGR6A",
    "registry_app_id": 744263858,
    "oracle_app_id": 744263859,
    "registry_state": {
        "admin": "ea0d6e32fc5dc97a79d7e40344ea79d00fe1d9801e3a77a7cd02363fc5f38348",
        "oracle_address": "ea0d6e32fc5dc97a79d7e40344ea79d00fe1d9801e3a77a7cd02363fc5f38348"
    },
    "oracle_state": {
        "admin": "ea0d6e32fc5dc97a79d7e40344ea79d00fe1d9801e3a77a7cd02363fc5f38348",
        "registry_app_id": 744263858
    }
}

==> [15/20] GET /api/v1/auditor/search?artifact_hash=...
{
    "results": [
        {
            "verification_id": "mock-verification-3",
            "artifact_hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
            "profile_id": "nist-800-53-moderate",
            "compliance_score": 92,
            "controls_passed": 48,
            "controls_failed": 4,
            "verified_at": "2025-08-10T09:45:12Z",
            "blockchain_txn_id": "mock-txn-id-3"
        }
    ],
    "total": 1,
    "page": 1,
    "page_size": 10,
    "pages": 1
}

==> [16/20] GET /api/v1/auditor/status/{artifact_hash}
{
    "artifact_hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
    "registry_app_id": 744263858,
    "status_code": 1,
    "status": "Verified"
}

==> [17/20] GET /api/v1/auditor/reports/{artifact_hash}
{
    "detail": "No completed reports found for artifact_hash"
}

==> [18/20] POST /api/v1/auditor/attestations
{
    "status": "accepted",
    "attestation": {
        "artifact_hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
        "auditor_id": "aud-smoke",
        "statement": "Looks good",
        "evidence_url": null,
        "status": "attested",
        "timestamp": "2025-08-28T17:49:12.555479Z"
    }
}

==> [18b/20] GET /api/v1/auditor/attestations/{artifact_hash}
{
    "artifact_hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
    "count": 2,
    "items": [
        {
            "artifact_hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
            "auditor_id": "aud-smoke",
            "statement": "Looks good",
            "evidence_url": null,
            "status": "attested",
            "timestamp": "2025-08-28T17:40:22.297978Z"
        },
        {
            "artifact_hash": "50f7ddaee043907b3fbe5e9b544d244ebd8e041d4e9e44b340801bdceb38724a",
            "auditor_id": "aud-smoke",
            "statement": "Looks good",
            "evidence_url": null,
            "status": "attested",
            "timestamp": "2025-08-28T17:49:12.555479Z"
        }
    ]
}

==> [19/20] GET /api/v1/auditor/oscal/{verification_id}
{
    "verification_id": "613c339c-b03b-42c0-846c-b056b40e83b2",
    "oscal_documents": {
        "component_definition": {
            "cid": "mock-ipfs-cid-for-613c339c-b03b-42c0-846c-b056b40e83b2/component-definition.json",
            "url": "https://ipfs.io/ipfs/mock-ipfs-cid-for-613c339c-b03b-42c0-846c-b056b40e83b2/component-definition.json"
        },
        "assessment_plan": {
            "cid": "mock-ipfs-cid-for-613c339c-b03b-42c0-846c-b056b40e83b2/assessment-plan.json",
            "url": "https://ipfs.io/ipfs/mock-ipfs-cid-for-613c339c-b03b-42c0-846c-b056b40e83b2/assessment-plan.json"
        },
        "assessment_results": {
            "cid": "mock-ipfs-cid-for-613c339c-b03b-42c0-846c-b056b40e83b2/assessment-results.json",
            "url": "https://ipfs.io/ipfs/mock-ipfs-cid-for-613c339c-b03b-42c0-846c-b056b40e83b2/assessment-results.json"
        },
        "poam": {
            "cid": "mock-ipfs-cid-for-613c339c-b03b-42c0-846c-b056b40e83b2/poam.json",
            "url": "https://ipfs.io/ipfs/mock-ipfs-cid-for-613c339c-b03b-42c0-846c-b056b40e83b2/poam.json"
        }
    }
}

==> [20/20] GET /api/v1/auditor/audit-trail/{company_id}
{
    "company_id": "demo-co",
    "company_name": "Company demo-co",
    "audit_period": {
        "from": "2025-01-01T00:00:00Z",
        "to": "2025-08-13T00:00:00Z"
    },
    "verification_count": 12,
    "compliance_trend": [
        {
            "date": "2025-01-15",
            "score": 75
        },
        {
            "date": "2025-02-15",
            "score": 78
        },
        {
            "date": "2025-03-15",
            "score": 80
        },
        {
            "date": "2025-04-15",
            "score": 85
        },
        {
            "date": "2025-05-15",
            "score": 82
        },
        {
            "date": "2025-06-15",
            "score": 88
        },
        {
            "date": "2025-07-15",
            "score": 90
        },
        {
            "date": "2025-08-13",
            "score": 92
        }
    ],
    "verifications": [
        {
            "id": "demo-co-verification-1",
            "date": "2025-08-10T09:45:12Z",
            "artifact_hash": "89a4c23f5b8e7d6a1c9b0e3f2d1a5c8b7e9f0d3a",
            "compliance_score": 92,
            "profile": "nist-800-53-moderate",
            "blockchain_txn_id": "mock-txn-id-1"
        },
        {
            "id": "demo-co-verification-2",
            "date": "2025-07-15T14:22:10Z",
            "artifact_hash": "7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c",
            "compliance_score": 90,
            "profile": "nist-800-53-moderate",
            "blockchain_txn_id": "mock-txn-id-2"
        }
    ]
}

==> [IPFS] POST /api/v1/ipfs/pin-json
Status: 200
{
    "ipfs_cid": "QmNrEidQrAbxx3FzxNt9E6qjEDZrtvzxUVh47BXm55Zuen",
    "ipfs_url": "https://gateway.pinata.cloud/ipfs/QmNrEidQrAbxx3FzxNt9E6qjEDZrtvzxUVh47BXm55Zuen"
}

==> Done.

==> [Controls] GET /api/v1/controls/families
{
    "families": [
        {
            "key": "AC",
            "count": 147
        },
        {
            "key": "AT",
            "count": 17
        },
        {
            "key": "AU",
            "count": 69
        },
        {
            "key": "CA",
            "count": 32
        },
        {
            "key": "CM",
            "count": 66
        },
        {
            "key": "CP",
            "count": 56
        },
        {
            "key": "IA",
            "count": 74
        },
        {
            "key": "IR",
            "count": 42
        },
        {
            "key": "MA",
            "count": 30
        },
        {
            "key": "MP",
            "count": 30
        },
        {
            "key": "OTHER",
            "count": 21
        },
        {
            "key": "PE",
            "count": 59
        },
        {
            "key": "PL",
            "count": 17
        },
        {
            "key": "PM",
            "count": 37
        },
        {
            "key": "PS",
            "count": 18
        },
        {
            "key": "PT",
            "count": 21
        },
        {
            "key": "RA",
            "count": 26
        },
        {
            "key": "SA",
            "count": 145
        },
        {
            "key": "SC",
            "count": 162
        },
        {
            "key": "SI",
            "count": 118
        },
        {
            "key": "SR",
            "count": 27
        }
    ]
}

==> [Controls] GET /api/v1/controls?limit=5
{
    "items": [
        {
            "id": "PO.1.1",
            "title": "Create SBOMs",
            "category": "Produce",
            "criticality": "high"
        },
        {
            "id": "PO.1.3",
            "title": "Document Provenance",
            "category": "Produce",
            "criticality": "medium"
        },
        {
            "id": "PO.3.1",
            "title": "Sign Software",
            "category": "Produce",
            "criticality": "high"
        },
        {
            "id": "PO.3.2",
            "title": "Archive Software",
            "category": "Produce",
            "criticality": "medium"
        },
        {
            "id": "PO.5.1",
            "title": "Document Security Features",
            "category": "Produce",
            "criticality": "medium"
        }
    ],
    "total": 5
}

==> [Controls] GET /api/v1/controls?q=access&field=title&limit=5
{
    "items": [
        {
            "id": "ac-13",
            "title": "Supervision and Review \u2014 Access Control",
            "category": "Security",
            "criticality": "medium"
        },
        {
            "id": "ac-17",
            "title": "Remote Access",
            "category": "Security",
            "criticality": "medium"
        },
        {
            "id": "ac-17.3",
            "title": "Managed Access Control Points",
            "category": "Security",
            "criticality": "medium"
        },
        {
            "id": "ac-17.4",
            "title": "Privileged Commands and Access",
            "category": "Security",
            "criticality": "medium"
        },
        {
            "id": "ac-17.7",
            "title": "Additional Protection for Security Function Access",
            "category": "Security",
            "criticality": "medium"
        }
    ],
    "total": 5
}

==> [Controls] POST /api/v1/controls/recommend
{
    "items": [
        {
            "id": "ac-3.7",
            "title": "Role-based Access Control",
            "category": "Security",
            "criticality": "medium",
            "relevance_score": 22
        },
        {
            "id": "ac-3.10",
            "title": "Audited Override of Access Control Mechanisms",
            "category": "Security",
            "criticality": "medium",
            "relevance_score": 17
        },
        {
            "id": "ac-3.3",
            "title": "Mandatory Access Control",
            "category": "Security",
            "criticality": "medium",
            "relevance_score": 14
        }
    ],
    "total": 3
}

==> [IPFS] POST /api/v1/ipfs/pin-file
{
    "ipfs_cid": "Qmc9Ch7vuhkhpSVPuUmrJRhkacwe6ArErWhWHmDRZHoJzv",
    "ipfs_url": "https://gateway.pinata.cloud/ipfs/Qmc9Ch7vuhkhpSVPuUmrJRhkacwe6ArErWhWHmDRZHoJzv"
}
(.venv) satyamsinghal@Satyams-MacBook-Air POC_Backend %
```
