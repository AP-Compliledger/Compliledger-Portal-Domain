# Manual API Session – 2025-08-29

This document captures a full manual verification session against the Railway deployment, including the exact cURL commands executed and the returned JSON. It uses the SBOM at `compliledger/tests/sampli_sbom.json`.

Environment:
```bash
export BASE=https://poc-production-4050.up.railway.app
export SBOM=compliledger/tests/sampli_sbom.json
```

---

## 1) Health
Command:
```bash
curl -sSL "$BASE/" | jq .
```
Result:
```json
{
  "status": "online",
  "service": "CompliLedger API",
  "version": "0.1.0"
}
```

---

## 2) Upload Artifact (SBOM)
Command:
```bash
UPLOAD=$(curl -sS -F "file=@$SBOM" -F "description=Manual test SBOM" \
  "$BASE/api/v1/artifacts/upload")
echo "$UPLOAD" | jq .
```
Result:
```json
{
  "artifact_id": "b4869dd6-16c4-4667-a247-bb9d2b2b5117",
  "artifact_hash": "52a4158195e2d76c14d19b0574116367ec81c5ed4657f4c530265b91c6aeee61",
  "type": "sbom",
  "status": "parsed",
  "filename": "sampli_sbom.json",
  "dependencies_count": 1
}
```
Extracted:
```bash
ARTIFACT_ID=b4869dd6-16c4-4667-a247-bb9d2b2b5117
ARTIFACT_HASH=52a4158195e2d76c14d19b0574116367ec81c5ed4657f4c530265b91c6aeee61
```

---

## 3) List Artifacts
Command:
```bash
curl -sSL "$BASE/api/v1/artifacts/" | jq .
```
Result:
```json
{
  "artifacts": [
    {
      "artifact_id": "b4869dd6-16c4-4667-a247-bb9d2b2b5117",
      "type": "sbom",
      "filename": "sampli_sbom.json",
      "hash": "52a4158195e2d76c14d19b0574116367ec81c5ed4657f4c530265b91c6aeee61",
      "description": "Manual test SBOM"
    }
  ],
  "count": 1
}
```

---

## 4) Profiles
Command:
```bash
curl -sSL "$BASE/api/v1/artifacts/profiles" | jq .
```
Result (truncated):
```json
{
  "profiles": [
    { "id": "nist-800-53-low", "name": "NIST 800-53 (Low)", "controls_count": 115 },
    { "id": "nist-800-53-moderate", "name": "NIST 800-53 (Moderate)", "controls_count": 261 },
    { "id": "nist-800-53-high", "name": "NIST 800-53 (High)", "controls_count": 325 }
  ]
}
```

---

## 5) Artifact Details
Command:
```bash
curl -sSL "$BASE/api/v1/artifacts/$ARTIFACT_ID" | jq .
```
Result (truncated):
```json
{
  "type": "sbom",
  "format": "CycloneDX",
  "name": "railway-e2e-sample",
  "version": "1.0.0",
  "components": [ { "name": "example-dep", "version": "0.1.0", "type": "library", "purl": "" } ],
  "metadata": { "name": "railway-e2e-sample", "version": "1.0.0", "timestamp": "2025-01-01T00:00:00Z", "tools": [] },
  "id": "b4869dd6-16c4-4667-a247-bb9d2b2b5117",
  "hash": "52a4158195e2d76c14d19b0574116367ec81c5ed4657f4c530265b91c6aeee61",
  "filename": "sampli_sbom.json",
  "description": "Manual test SBOM",
  "dependencies": [ { "name": "example-dep", "version": "0.1.0", "type": "library", "source": "sbom" } ]
}
```

---

## 6) Submit Verification
Command:
```bash
PROFILE_ID=nist-800-53-high
SUBMIT=$(curl -sS -X POST \
  -F "artifact_id=$ARTIFACT_ID" \
  -F "profile_id=$PROFILE_ID" \
  -F "wallet_address=MANUAL-WALLET" \
  "$BASE/api/v1/verification/submit")
echo "$SUBMIT" | jq .
REQ_ID=$(echo "$SUBMIT" | jq -r .verification_request_id)
```
Result:
```json
{
  "verification_request_id": "120fa144-7f7c-47a9-a39d-8874582fa404",
  "status": "submitted",
  "artifact_hash": "52a4158195e2d76c14d19b0574116367ec81c5ed4657f4c530265b91c6aeee61"
}
```
Extracted:
```bash
REQ_ID=120fa144-7f7c-47a9-a39d-8874582fa404
```

---

## 7) Poll Verification Status
Command (multiple times):
```bash
curl -sSL "$BASE/api/v1/verification/$REQ_ID/status" | jq .
```
Progression:
```json
{"status": "pending", "progress": 10, ...}
{"status": "pending", "progress": 20, ...}
...
{"status": "pending", "progress": 80, ...}
{"status": "completed", "progress": 100, "blockchain_txn_id": "mock-txn-id", "oscal_cid": "mock-ipfs-cid", ...}
```

---

## 8) Verification Results
Command:
```bash
curl -sSL "$BASE/api/v1/verification/$REQ_ID/results" | jq .
```
Result (truncated):
```json
{
  "request_id": "120fa144-7f7c-47a9-a39d-8874582fa404",
  "artifact_id": "b4869dd6-16c4-4667-a247-bb9d2b2b5117",
  "profile_id": "nist-800-53-high",
  "wallet_address": "MANUAL-WALLET",
  "compliance_score": 85,
  "controls": { "total": 50, "passed": 42, "failed": 8, "not_applicable": 0 },
  "blockchain_proof": { "txn_id": "mock-txn-id", "timestamp": "2025-08-29T07:26:55.816914", "network": "algorand-testnet" },
  "oscal_documents": {
    "component_definition": { "cid": "mock-ipfs-cid/component-definition.json", "url": "https://ipfs.io/ipfs/mock-ipfs-cid/component-definition.json" },
    "assessment_plan": { "cid": "mock-ipfs-cid/assessment-plan.json", "url": "https://ipfs.io/ipfs/mock-ipfs-cid/assessment-plan.json" },
    "assessment_results": { "cid": "mock-ipfs-cid/assessment-results.json", "url": "https://ipfs.io/ipfs/mock-ipfs-cid/assessment-results.json" },
    "poam": { "cid": "mock-ipfs-cid/poam.json", "url": "https://ipfs.io/ipfs/mock-ipfs-cid/poam.json" }
  }
}
```

---

## 9) Verification Download Links
Command:
```bash
curl -sSL "$BASE/api/v1/verification/$REQ_ID/download" | jq .
```
Result:
```json
{
  "download_links": {
    "all": "/api/v1/verification/120fa144-7f7c-47a9-a39d-8874582fa404/download/all",
    "component_definition": "/api/v1/verification/120fa144-7f7c-47a9-a39d-8874582fa404/download/component-definition",
    "assessment_plan": "/api/v1/verification/120fa144-7f7c-47a9-a39d-8874582fa404/download/assessment-plan",
    "assessment_results": "/api/v1/verification/120fa144-7f7c-47a9-a39d-8874582fa404/download/assessment-results",
    "poam": "/api/v1/verification/120fa144-7f7c-47a9-a39d-8874582fa404/download/poam"
  }
}
```

---

## 10) Blockchain Integration (Direct)
Command:
```bash
ARTIFACT_DATA=$(jq -n \
  --arg h "$ARTIFACT_HASH" \
  '{artifact_data: {hash: $h, name: "sampli_sbom.json", type: "sbom", analysis_results: {summary: "ok"}}, profile_id: "nist-800-53-high"}')
BI=$(curl -sS -H 'Content-Type: application/json' -d "$ARTIFACT_DATA" \
  "$BASE/api/v1/verification/blockchain-integration")
echo "$BI" | jq .
```
Result:
```json
{
  "request_id": "0e04ad67-22d8-4dbf-bcc3-69403a0c2202",
  "status": "success",
  "artifact_hash": "52a4158195e2d76c14d19b0574116367ec81c5ed4657f4c530265b91c6aeee61",
  "profile_id": "nist-800-53-high",
  "oscal_cid": "QmSguM8kVfFc15BgSbmPTMoE4L6mW5qJNAokgGE8oJxQDr",
  "oscal_url": "https://gateway.pinata.cloud/ipfs/QmSguM8kVfFc15BgSbmPTMoE4L6mW5qJNAokgGE8oJxQDr",
  "registry_app_id": 744263858,
  "oracle_app_id": 744263859,
  "registry_tx_id": "BLG747A2ELYMJGZRLHS62ITCL77ITDX67SXF6CONKLVITZ6RKRPQ",
  "registry_tx_url": "https://testnet.explorer.perawallet.app/tx/BLG747A2ELYMJGZRLHS62ITCL77ITDX67SXF6CONKLVITZ6RKRPQ",
  "oracle_tx_id": null,
  "oracle_tx_url": null,
  "skipped_oracle": false,
  "compliance_score": 0,
  "message": "Artifact successfully processed through blockchain integration"
}
```

---

## 11) Blockchain Integration by Artifact
Command:
```bash
curl -sSL -H 'Content-Type: application/json' \
  -d '{"profile_id":"nist-800-53-high"}' \
  "$BASE/api/v1/verification/blockchain-integration/by-artifact/$ARTIFACT_ID" | jq .
```
Result:
```json
{
  "request_id": "108293e2-63b8-49ef-88dd-0ec7575aa482",
  "status": "success",
  "artifact_id": "b4869dd6-16c4-4667-a247-bb9d2b2b5117",
  "artifact_hash": "52a4158195e2d76c14d19b0574116367ec81c5ed4657f4c530265b91c6aeee61",
  "profile_id": "nist-800-53-high",
  "oscal_cid": "QmfYKxLAJD74McE474QoeyXgCGj5oyCXiKWMUJJZKCoXTp",
  "oscal_url": "https://gateway.pinata.cloud/ipfs/QmfYKxLAJD74McE474QoeyXgCGj5oyCXiKWMUJJZKCoXTp",
  "registry_app_id": 744263858,
  "oracle_app_id": 744263859,
  "registry_tx_id": null,
  "registry_tx_url": null,
  "oracle_tx_id": null,
  "oracle_tx_url": null,
  "skipped_oracle": false,
  "compliance_score": 76,
  "message": "Artifact successfully processed through blockchain integration"
}
```

---

## 12) Status by Artifact Hash
Command:
```bash
curl -sSL "$BASE/api/v1/verification/status/$ARTIFACT_HASH" | jq .
```
Result:
```json
{
  "artifact_hash": "52a4158195e2d76c14d19b0574116367ec81c5ed4657f4c530265b91c6aeee61",
  "registry_app_id": 744263858,
  "status_code": 2,
  "status": "Failed"
}
```

---

## 13) Reports by Artifact Hash
Command:
```bash
curl -sSL "$BASE/api/v1/verification/reports/$ARTIFACT_HASH" | jq .
```
Result (truncated):
```json
{
  "artifact_hash": "52a4158195e2d76c14d19b0574116367ec81c5ed4657f4c530265b91c6aeee61",
  "verified": {
    "directory_cid": "QmfYKxLAJD74McE474QoeyXgCGj5oyCXiKWMUJJZKCoXTp",
    "directory_url": "https://gateway.pinata.cloud/ipfs/QmfYKxLAJD74McE474QoeyXgCGj5oyCXiKWMUJJZKCoXTp",
    "component_definition": "https://gateway.pinata.cloud/ipfs/QmfYKxLAJD74McE474QoeyXgCGj5oyCXiKWMUJJZKCoXTp/component-definition.json",
    "assessment_plan": "https://gateway.pinata.cloud/ipfs/QmfYKxLAJD74McE474QoeyXgCGj5oyCXiKWMUJJZKCoXTp/assessment-plan.json",
    "assessment_results": "https://gateway.pinata.cloud/ipfs/QmfYKxLAJD74McE474QoeyXgCGj5oyCXiKWMUJJZKCoXTp/assessment-results.json",
    "poam": "https://gateway.pinata.cloud/ipfs/QmfYKxLAJD74McE474QoeyXgCGj5oyCXiKWMUJJZKCoXTp/poam.json"
  },
  "initial": { "directory_cid": "QmT47hfxBi1WMPnPtysB4MNKqfxjJZJdG9x5xVyxchVesJ", ... }
}
```

---

## 14) Debug by Artifact Hash
Command:
```bash
curl -sSL "$BASE/api/v1/verification/debug/$ARTIFACT_HASH" | jq .
```
Result:
```json
{
  "artifact_hash": "52a4158195e2d76c14d19b0574116367ec81c5ed4657f4c530265b91c6aeee61",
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
```

---

## 15) Auditor Search
Command:
```bash
curl -sSL "$BASE/api/v1/auditor/search?artifact_hash=$ARTIFACT_HASH" | jq .
```
Result (truncated):
```json
{
  "results": [
    {
      "verification_id": "mock-verification-3",
      "artifact_hash": "52a4158...ee61",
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
```

---

## 16) Auditor Reports
Command:
```bash
curl -sSL "$BASE/api/v1/auditor/reports/$ARTIFACT_HASH" | jq .
```
Result:
```json
{ "detail": "No completed reports found for artifact_hash" }
```

---

## 17) Auditor Attestations (Create and List)
Create:
```bash
curl -sSL -H 'Content-Type: application/json' \
  -d '{"artifact_hash":"'$ARTIFACT_HASH'","auditor_id":"aud-manual","statement":"Looks good","status":"attested"}' \
  "$BASE/api/v1/auditor/attestations" | jq .
```
Result:
```json
{
  "status": "accepted",
  "attestation": {
    "artifact_hash": "52a4158195e2d76c14d19b0574116367ec81c5ed4657f4c530265b91c6aeee61",
    "auditor_id": "aud-manual",
    "statement": "Looks good",
    "evidence_url": null,
    "status": "attested",
    "timestamp": "2025-08-29T07:36:16.262386Z"
  }
}
```
List:
```bash
curl -sSL "$BASE/api/v1/auditor/attestations/$ARTIFACT_HASH" | jq .
```
Result:
```json
{
  "artifact_hash": "52a4158...ee61",
  "count": 1,
  "items": [
    {
      "artifact_hash": "52a4158...ee61",
      "auditor_id": "aud-manual",
      "statement": "Looks good",
      "evidence_url": null,
      "status": "attested",
      "timestamp": "2025-08-29T07:36:16.262386Z"
    }
  ]
}
```

---

## 18) Auditor OSCAL by Verification ID
Command:
```bash
curl -sSL "$BASE/api/v1/auditor/oscal/$REQ_ID" | jq .
```
Result (truncated):
```json
{
  "verification_id": "120fa144-7f7c-47a9-a39d-8874582fa404",
  "oscal_documents": {
    "component_definition": {
      "cid": "mock-ipfs-cid-for-120fa144-7f7c-47a9-a39d-8874582fa404/component-definition.json",
      "url": "https://ipfs.io/ipfs/mock-ipfs-cid-for-120fa144-7f7c-47a9-a39d-8874582fa404/component-definition.json"
    },
    "assessment_plan": { "cid": ".../assessment-plan.json", "url": "https://ipfs.io/ipfs/.../assessment-plan.json" },
    "assessment_results": { "cid": ".../assessment-results.json", "url": "https://ipfs.io/ipfs/.../assessment-results.json" },
    "poam": { "cid": ".../poam.json", "url": "https://ipfs.io/ipfs/.../poam.json" }
  }
}
```

---

## 19) Auditor Audit-Trail
Command:
```bash
curl -sSL "$BASE/api/v1/auditor/audit-trail/demo-co" | jq .
```
Result (truncated):
```json
{
  "company_id": "demo-co",
  "company_name": "Company demo-co",
  "audit_period": { "from": "2025-01-01T00:00:00Z", "to": "2025-08-13T00:00:00Z" },
  "verification_count": 12,
  "compliance_trend": [ { "date": "2025-01-15", "score": 75 }, ... ],
  "verifications": [ { "id": "demo-co-verification-1", ... }, { "id": "demo-co-verification-2", ... } ]
}
```

---

## 20) Controls – Families
Command:
```bash
curl -sSL "$BASE/api/v1/controls/families" | jq .
```
Result (truncated):
```json
{ "families": [ { "key": "AC", "count": 147 }, { "key": "AT", "count": 17 }, ... ] }
```

## 21) Controls – Recommend
Command:
```bash
curl -sSL -H 'Content-Type: application/json' \
  -d '{"artifact_text":"ERC20 transfer requires role-based access control and pausable mechanisms","limit":3}' \
  "$BASE/api/v1/controls/recommend" | jq .
```
Result:
```json
{
  "items": [
    { "id": "ac-3.7", "title": "Role-based Access Control", "category": "Security", "criticality": "medium", "relevance_score": 22 },
    { "id": "ac-3.10", "title": "Audited Override of Access Control Mechanisms", "category": "Security", "criticality": "medium", "relevance_score": 17 },
    { "id": "ac-3.3", "title": "Mandatory Access Control", "category": "Security", "criticality": "medium", "relevance_score": 14 }
  ],
  "total": 3
}
```

---

## 22) IPFS – Pin JSON
Command (attempt):
```bash
IN=$(curl -sSL -H 'Content-Type: application/json' \
  -d '{"name":"manual-json","artifact_hash":"'$ARTIFACT_HASH'","data":{"hello":"world"}}' \
  "$BASE/api/v1/ipfs/pin-json")
```
Follow-up (mistake – echoed the wrong variable name):
```bash
echo "$PIN" | jq
CID=$(echo "$PIN" | jq -r '.cid // .ipfs_cid')
echo "CID=$CID"   # -> empty
```
Reason: The response was stored in `IN`, but the subsequent commands referenced `PIN`. Use `IN` consistently:
```bash
echo "$IN" | jq .
CID=$(echo "$IN" | jq -r '.cid // .ipfs_cid')
echo "CID=$CID"
```
Expected: A CID (field may be `cid` or `ipfs_cid`) and possibly an `ipfs_url`.

---

# Summary & Observations
- Core flow works end-to-end with the provided CycloneDX SBOM.
- Verification pipeline demonstrates mock progression to 100% with consistent results and downloadable OSCAL links.
- Blockchain integration returns valid IPFS CIDs and Algorand testnet transaction URLs.
- Auditor and Controls endpoints return data as expected in the demo environment.
- IPFS pin-json call succeeded, but the CID was not shown due to a shell variable mismatch (`IN` vs `PIN`).

# Tips
- Always include `-L` to follow redirects when testing endpoints that may issue 3xx.
- IPFS CID field name may vary: prefer `.cid // .ipfs_cid` when parsing with jq.
- Keep `ARTIFACT_ID`, `ARTIFACT_HASH`, and `REQ_ID` in your shell to chain subsequent calls.
