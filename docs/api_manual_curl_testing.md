# API Manual cURL Testing Guide

Base URL examples:
- Production (Railway): https://poc-production-4050.up.railway.app

Replace BASE with your target. Save the SBOM path as an env var for convenience:

```bash
export BASE=https://poc-production-4050.up.railway.app
export SBOM=compliledger/tests/sampli_sbom.json
```

Note: Some endpoints depend on values returned by previous calls (artifact_id, artifact_hash, verification_request_id). Capture them as shown.

---

## 1) Health
```bash
curl -sSL "$BASE/" | jq .
```
Expected: 200 OK, JSON or landing text with service info.

## 2) Upload Artifact (SBOM)
```bash
UPLOAD=$(curl -sS -F "file=@$SBOM" -F "description=Manual test SBOM" \
  "$BASE/api/v1/artifacts/upload")
echo "$UPLOAD" | jq .
ARTIFACT_ID=$(echo "$UPLOAD" | jq -r .artifact_id)
ARTIFACT_HASH=$(echo "$UPLOAD" | jq -r .artifact_hash)
echo "ARTIFACT_ID=$ARTIFACT_ID"; echo "ARTIFACT_HASH=$ARTIFACT_HASH"
```
Expected (200):
```json
{
  "artifact_id": "<uuid>",
  "artifact_hash": "<hex>",
  "type": "sbom",
  "filename": "sampli_sbom.json",
  "status": "parsed"
}
```

## 3) List Artifacts
```bash
curl -sSL "$BASE/api/v1/artifacts/" | jq .
```
Expected: { artifacts: [ ... ], count: N }

## 4) Profiles
```bash
curl -sSL "$BASE/api/v1/artifacts/profiles" | jq .
```
Expected: { profiles: [ { id: "nist-800-53-high", ...}, ... ] }

## 5) Artifact Details
```bash
curl -sSL "$BASE/api/v1/artifacts/$ARTIFACT_ID" | jq .
```
Expected: includes keys like id, hash (matches $ARTIFACT_HASH), filename.

---

## 6) Submit Verification
```bash
PROFILE_ID=nist-800-53-high
SUBMIT=$(curl -sS -X POST \
  -F "artifact_id=$ARTIFACT_ID" \
  -F "profile_id=$PROFILE_ID" \
  -F "wallet_address=MANUAL-WALLET" \
  "$BASE/api/v1/verification/submit")
echo "$SUBMIT" | jq .
REQ_ID=$(echo "$SUBMIT" | jq -r .verification_request_id)
echo "REQ_ID=$REQ_ID"
```
Expected (200): { verification_request_id: "...", status: "submitted", artifact_hash: "..." }

## 7) Poll Verification Status
```bash
curl -sSL "$BASE/api/v1/verification/$REQ_ID/status" | jq .
```
Expected: status progresses to "completed".

## 8) Verification Results
```bash
curl -sSL "$BASE/api/v1/verification/$REQ_ID/results" | jq .
```
Expected: { compliance_score, controls: {passed, failed, ...}, oscal_documents: {...} }

## 9) Verification Downloads
```bash
curl -sSL "$BASE/api/v1/verification/$REQ_ID/download" | jq .
```
Expected: { download_links: {...} }

---

## 10) Blockchain Integration (Direct)
```bash
ARTIFACT_DATA=$(jq -n \
  --arg h "$ARTIFACT_HASH" \
  '{artifact_data: {hash: $h, name: "sampli_sbom.json", type: "sbom", analysis_results: {summary: "ok"}}, profile_id: "nist-800-53-high"}')
BI=$(curl -sS -H 'Content-Type: application/json' \
  -d "$ARTIFACT_DATA" "$BASE/api/v1/verification/blockchain-integration")
echo "$BI" | jq .
```
Expected: { status: "success", oscal_url: "https://.../ipfs/Qm...", registry_app_id, oracle_app_id, ... }

## 11) Blockchain Integration by Artifact
```bash
curl -sSL -H 'Content-Type: application/json' \
  -d '{"profile_id":"nist-800-53-high"}' \
  "$BASE/api/v1/verification/blockchain-integration/by-artifact/$ARTIFACT_ID" | jq .
```
Expected: similar to direct call, includes artifact_id.

## 12) Status by Artifact Hash
```bash
curl -sSL "$BASE/api/v1/verification/status/$ARTIFACT_HASH" | jq .
```
Expected: { artifact_hash, status: "Verified" | "Pending", ... }

## 13) Reports by Artifact Hash
```bash
curl -sSL "$BASE/api/v1/verification/reports/$ARTIFACT_HASH" | jq .
```
Expected: { verified: { directory_cid, directory_url, component_definition, assessment_plan, assessment_results, poam }, initial: {...} }

## 14) Debug by Artifact Hash
```bash
curl -sSL "$BASE/api/v1/verification/debug/$ARTIFACT_HASH" | jq .
```
Expected: signer, app ids, minimal global state.

---

## 15) Auditor Search
```bash
curl -sSL "$BASE/api/v1/auditor/search?artifact_hash=$ARTIFACT_HASH" | jq .
```
Expected: list of verifications (demo/mock dependent).

## 16) Auditor Status
```bash
curl -sSL "$BASE/api/v1/auditor/status/$ARTIFACT_HASH" | jq .
```
Expected: mirrors verification status.

## 17) Auditor Reports
```bash
curl -sSL "$BASE/api/v1/auditor/reports/$ARTIFACT_HASH" | jq .
```
Expected: report bundle references or not-found message in demo.

## 18) Auditor Attestations (Create)
```bash
curl -sSL -H 'Content-Type: application/json' \
  -d '{"artifact_hash":"'$ARTIFACT_HASH'","auditor_id":"aud-manual","statement":"Looks good","status":"attested"}' \
  "$BASE/api/v1/auditor/attestations" | jq .
```
Expected: { status: "accepted", attestation: {...} }

### 18b) Auditor Attestations (List)
```bash
curl -sSL "$BASE/api/v1/auditor/attestations/$ARTIFACT_HASH" | jq .
```
Expected: { artifact_hash, items: [ ... ] }

## 19) Auditor OSCAL by Verification ID
```bash
curl -sSL "$BASE/api/v1/auditor/oscal/$REQ_ID" | jq .
```
Expected: oscal_documents with URLs.

## 20) Auditor Audit-Trail
```bash
curl -sSL "$BASE/api/v1/auditor/audit-trail/demo-co" | jq .
```
Expected: company summary, trend, examples.

---

## 21) Controls Families
```bash
curl -sSL "$BASE/api/v1/controls/families" | jq .
```
Expected: { families: [ { key, count }, ... ] }

## 22) Controls List
```bash
curl -sSL "$BASE/api/v1/controls?limit=5" | jq .
```
Expected: { items: [...], total: 5 }

## 23) Controls Recommend
```bash
curl -sSL -H 'Content-Type: application/json' \
  -d '{"artifact_text":"ERC20 transfer requires role-based access control and pausable mechanisms","limit":3}' \
  "$BASE/api/v1/controls/recommend" | jq .
```
Expected: { items: [ { id, title, category, criticality, relevance_score }, ... ], total }

---

## IPFS Utilities

### Pin JSON
```bash
PIN=$(curl -sSL -H 'Content-Type: application/json' \
  -d '{"name":"manual-json","artifact_hash":"'$ARTIFACT_HASH'","data":{"hello":"world"}}' \
  "$BASE/api/v1/ipfs/pin-json")
echo "$PIN" | jq .
CID=$(echo "$PIN" | jq -r '.cid // .ipfs_cid')
echo "CID=$CID"
```
Expected: { cid or ipfs_cid, ipfs_url }

### Resolve
```bash
curl -sSL "$BASE/api/v1/ipfs/resolve/$CID" | jq .
```
Expected: resolved JSON data.

### Fetch
```bash
curl -sSL -o /dev/null -w "%{http_code}\n" "$BASE/api/v1/ipfs/fetch/$CID"
```
Expected: 200, body may be non-JSON (raw file).

---

# Troubleshooting
- 400 on upload: ensure the file field is present and SBOM is valid JSON (CycloneDX/SPDX accepted in demo).
- 404 on verification subroutes: ensure submit succeeded and you use the returned verification_request_id.
- 307 redirects: re-run with `-L` to follow redirects (the updated test script does this by default).
- Some endpoints return mock/demo data depending on environment readiness.
