# CompliLedger Railway API — Useful Endpoints Only

This guide lists only the endpoints that currently return correct and user-valuable data (post-verification links, CIDs, downloads). Mocked or noisy endpoints are excluded.

- Excluded as mock/noisy: `GET /api/v1/verification/{REQ_ID}/status`, `GET /api/v1/verification/{REQ_ID}/results`, `GET /api/v1/verification/status/{artifact_hash}`.
- Canonical sources of truth: blockchain integration responses and `GET /api/v1/verification/reports/{artifact_hash}`.

## Prerequisites
- BASE (API base URL): `export BASE=https://<your-railway-host>`
- SBOM file (CycloneDX): `compliledger/tests/sampli_sbom.json`
- Tools: `curl`, `jq`

## 1) Upload SBOM (get artifact_id and hash)
Use to register your artifact and capture IDs for subsequent calls.

```bash
UPLOAD=$(curl -sSL -F file=@compliledger/tests/sampli_sbom.json \
  "$BASE/api/v1/artifacts/upload")
ARTIFACT_ID=$(echo "$UPLOAD" | jq -r '.artifact_id // .id')
# Some environments return the hash on upload, some do not
ARTIFACT_HASH_UPLOAD=$(echo "$UPLOAD" | jq -r '.artifact_hash // .hash // empty')
echo "ARTIFACT_ID=$ARTIFACT_ID"
echo "ARTIFACT_HASH_UPLOAD=$ARTIFACT_HASH_UPLOAD"
```

## 2) Trigger blockchain integration (authoritative CID and links)
Preferred: by artifact_id. Returns the pinned directory CID, gateway URL(s), and registry/oracle app IDs. Also provides the authoritative artifact_hash and request_id.

```bash
BI=$(curl -sSL -H 'Content-Type: application/json' \
  -d '{"profile_id":"nist-800-53-high"}' \
  "$BASE/api/v1/verification/blockchain-integration/by-artifact/$ARTIFACT_ID")
echo "$BI" | jq '.'

# Capture variables from BI
REQ_ID=$(echo "$BI" | jq -r '.request_id')
ARTIFACT_HASH=$(echo "$BI" | jq -r '.artifact_hash')
OSCAL_CID=$(echo "$BI" | jq -r '.oscal_cid // empty')
OSCAL_URL=$(echo "$BI" | jq -r '.oscal_url // empty')
echo "REQ_ID=$REQ_ID"
echo "ARTIFACT_HASH=$ARTIFACT_HASH"
echo "OSCAL_CID=$OSCAL_CID"
echo "OSCAL_URL=$OSCAL_URL"
```

Alternate (direct):
```bash
ARTIFACT_DATA=$(jq -n \
  --arg h "$ARTIFACT_HASH" \
  '{artifact_data: {hash: $h, name: "sampli_sbom.json", type: "sbom", analysis_results: {summary: "ok"}}, profile_id: "nist-800-53-high"}')

curl -sSL -H 'Content-Type: application/json' \
  -d "$ARTIFACT_DATA" \
  "$BASE/api/v1/verification/blockchain-integration" | jq .
```

Expected useful fields:
- `oscal_cid` and `oscal_url` — IPFS directory for OSCAL bundle
- `registry_app_id`, `oracle_app_id`
- `registry_tx_id`/`registry_tx_url` (may be null in demo)
- `oracle_tx_id`/`oracle_tx_url` (may be null in demo)

## 3) Fetch verified report links (canonical post-verification URLs)
This is the best endpoint to retrieve the final, user-facing document links. It separates `initial` vs `verified` bundles.

```bash
REPORTS=$(curl -sSL "$BASE/api/v1/verification/reports/$ARTIFACT_HASH")
echo "$REPORTS" | jq '.'

VERIFIED_CID=$(echo "$REPORTS" | jq -r '.verified.directory_cid')
VERIFIED_DIR_URL=$(echo "$REPORTS" | jq -r '.verified.directory_url')
VERIFIED_RESULTS=$(echo "$REPORTS" | jq -r '.verified.assessment_results')
VERIFIED_CD=$(echo "$REPORTS" | jq -r '.verified.component_definition')
VERIFIED_AP=$(echo "$REPORTS" | jq -r '.verified.assessment_plan')
VERIFIED_POAM=$(echo "$REPORTS" | jq -r '.verified.poam')
INITIAL_RESULTS=$(echo "$REPORTS" | jq -r '.initial.assessment_results')
echo "VERIFIED_CID=$VERIFIED_CID"
echo "VERIFIED_DIR_URL=$VERIFIED_DIR_URL"
echo "VERIFIED_RESULTS=$VERIFIED_RESULTS"
echo "VERIFIED_COMPONENT_DEFINITION=$VERIFIED_CD"
echo "VERIFIED_ASSESSMENT_PLAN=$VERIFIED_AP"
echo "VERIFIED_POAM=$VERIFIED_POAM"
echo "INITIAL_RESULTS=$INITIAL_RESULTS"
```

Notes:
- Prefer the `verified` block for user output (contains non-zero score and findings when available).
- The `initial` block may show zeroed scores and is mainly for provenance.

## 4) Download artifacts (optional, per-document or all)
Use after reports or integration to fetch the actual OSCAL JSONs from the API.

```bash
[ -n "$REQ_ID" ] && curl -sSL "$BASE/api/v1/verification/$REQ_ID/download" | jq '.' || echo "No REQ_ID available."
```

This returns endpoint paths for:
- `.../download/all`
- `.../download/component-definition`
- `.../download/assessment-plan`
- `.../download/assessment-results`
- `.../download/poam`

## 5) Open the verified documents via IPFS (recommended)
Use the URLs in the `verified` block or from blockchain-integration to fetch the final documents from the gateway.

```bash
# Example: open verified assessment-results.json
curl -sSfL "$VERIFIED_RESULTS" | jq '.'
```

## Endpoints intentionally excluded (mock/noisy)
- `GET /api/v1/verification/{REQ_ID}/status` — demo-only mock that increments progress by 10 per call.
- `GET /api/v1/verification/{REQ_ID}/results` — returns placeholder demo data.
- `GET /api/v1/verification/status/{artifact_hash}` — may show inconsistent status in demo.

## FAQ — Oracle result URL for complete AI analysis
- In the current demo environment, `oracle_tx_url` is often `null`. There is no separate public “oracle results” page.
- The complete AI analysis you want is embedded in the verified OSCAL artifacts published to IPFS (see `verified.assessment_results`, `verified.component_definition`, etc.).
- When/if `oracle_tx_url` is non-null, it will link to the oracle transaction on a block explorer; it does not typically host the analysis content itself. The analysis content lives in IPFS under `verified.directory_cid`.

## Minimal workflow summary
1. Upload SBOM → capture `artifact_id` (hash optional on upload).
2. Run blockchain integration (prefer by-artifact) → capture `request_id`, `artifact_hash`, `oscal_cid/oscal_url`.
3. Fetch `GET /verification/reports/{artifact_hash}` → use `verified.*` links and open `assessment-results.json`.
4. Download via API using `request_id` or fetch files directly from the IPFS gateway.
