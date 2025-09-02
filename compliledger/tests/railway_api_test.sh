#!/usr/bin/env bash
# Simple E2E test against the deployed Railway API
# Usage: bash compliledger/tests/railway_api_test.sh [BASE_URL]
# Example: bash compliledger/tests/railway_api_test.sh https://poc-production-4050.up.railway.app

set -euo pipefail

BASE_URL="${1:-https://poc-production-4050.up.railway.app}"
API="$BASE_URL/api/v1"

SBOM_PATH="compliledger/tests/sample_sbom.json"
if [ ! -f "$SBOM_PATH" ]; then
  echo "SBOM file not found at $SBOM_PATH" >&2
  exit 1
fi

echo "[1/3] Uploading SBOM to $API/artifacts/upload"
UPLOAD_JSON=$(curl -fsS -X POST \
  -F "file=@${SBOM_PATH};filename=my_sbom.json" \
  -F "description=Railway E2E run" \
  "$API/artifacts/upload")
echo "Upload response: $UPLOAD_JSON"

# Parse fields with simple Python one-liners
ARTIFACT_HASH=$(python3 - "$UPLOAD_JSON" <<'PY'
import json,sys
print(json.loads(sys.argv[1]).get('artifact_hash',''))
PY
)
ARTIFACT_ID=$(python3 - "$UPLOAD_JSON" <<'PY'
import json,sys
print(json.loads(sys.argv[1]).get('artifact_id',''))
PY
)

if [ -z "$ARTIFACT_HASH" ]; then
  echo "Failed to extract artifact_hash from upload response" >&2
  exit 1
fi

echo "Artifact ID: ${ARTIFACT_ID:-n/a}"
echo "Artifact Hash: $ARTIFACT_HASH"

# Compose simple analysis payload (can be replaced by real Gemini output)
ANALYSIS_JSON='{"compliance_score":86,"findings":[],"controls_passed":42,"controls_failed":3,"findings_count":0}'

cat > /tmp/bi_payload.json <<JSON
{
  "artifact_data": {
    "hash": "$ARTIFACT_HASH",
    "name": "my_sbom.json",
    "type": "sbom",
    "description": "Railway E2E run",
    "analysis_results": $ANALYSIS_JSON
  },
  "profile_id": "nist-800-53-low",
  "skip_oracle": false
}
JSON

echo "[2/3] Calling blockchain-integration at $API/verification/blockchain-integration"
BI_JSON=$(curl -fsS -X POST "$API/verification/blockchain-integration" \
  -H 'Content-Type: application/json' \
  -d @/tmp/bi_payload.json)

echo "Integration response: $BI_JSON"

# Extract highlights using Python one-liners
SCORE=$(python3 - "$BI_JSON" <<'PY'
import json,sys
print(json.loads(sys.argv[1]).get('compliance_score',''))
PY
)
INIT_URL=$(python3 - "$BI_JSON" <<'PY'
import json,sys
print(json.loads(sys.argv[1]).get('initial_oscal_url',''))
PY
)
VERIFIED_URL=$(python3 - "$BI_JSON" <<'PY'
import json,sys
print(json.loads(sys.argv[1]).get('verified_oscal_url',''))
PY
)
REG_URL=$(python3 - "$BI_JSON" <<'PY'
import json,sys
print(json.loads(sys.argv[1]).get('registry_tx_url',''))
PY
)
ORC_URL=$(python3 - "$BI_JSON" <<'PY'
import json,sys
print(json.loads(sys.argv[1]).get('oracle_tx_url',''))
PY
)
OSCAL_SINGLE_URL=$(python3 - "$BI_JSON" <<'PY'
import json,sys
print(json.loads(sys.argv[1]).get('oscal_url',''))
PY
)

echo "[3/3] Summary"
echo "Compliance score: ${SCORE:-unknown}"
echo "Initial OSCAL URL: ${INIT_URL:-n/a}"
echo "Verified OSCAL URL: ${VERIFIED_URL:-n/a}"
echo "OSCAL URL (single): ${OSCAL_SINGLE_URL:-n/a}"
echo "Registry Tx: ${REG_URL:-n/a}"
echo "Oracle Tx: ${ORC_URL:-n/a}"

echo "Done."
