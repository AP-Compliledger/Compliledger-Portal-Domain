#!/usr/bin/env bash
# Comprehensive smoke tests for all API endpoints.
# Usage: bash compliledger/tests/api_endpoints_smoke.sh <BASE_URL> [--profile <profile_id>]

set -u
BASE_URL=${1:-}
PROFILE_ID="nist-800-53-high"
if [ -z "$BASE_URL" ]; then
  echo "Usage: $0 <BASE_URL> [--profile <profile_id>]" >&2
  exit 1
fi

# Parse optional flags after BASE_URL
shift || true
while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile)
      PROFILE_ID=${2:-$PROFILE_ID}; shift 2 ;;
    *)
      echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

say() { echo -e "\n==> $1"; }

jq_field() {
  python3 - "$1" "$2" <<'PY'
import json,sys
try:
  data=json.loads(sys.argv[1])
  path=sys.argv[2]
  cur=data
  for part in path.split('.'):
    if isinstance(cur, dict):
      cur=cur.get(part)
    else:
      cur=None
      break
  if cur is None:
    print("")
  else:
    print(cur)
except Exception:
  print("")
PY
}

TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT

# 1) Health root
say "[1/20] Health check GET /"
curl -s "$BASE_URL/" | python3 - <<'PY'
import sys,json
try:
  print(json.dumps(json.load(sys.stdin), indent=2))
except Exception as e:
  sys.stdout.write(sys.stdin.read())
PY

# Prepare a tiny SBOM file
SBOM_PATH="$TMP_DIR/my_sbom.json"
cat > "$SBOM_PATH" <<'JSON'
{
  "sbomVersion": "1.0",
  "componentName": "demo",
  "dependencies": [
    {"name": "libA", "version": "1.0.0"}
  ]
}
JSON

# 2) Upload artifact
say "[2/20] POST /api/v1/artifacts/upload"
UPLOAD_JSON=$(curl -s -F "file=@$SBOM_PATH" -F "description=Smoke test SBOM" \
  "$BASE_URL/api/v1/artifacts/upload")
echo "Upload response: $UPLOAD_JSON"
ARTIFACT_ID=$(jq_field "$UPLOAD_JSON" artifact_id)
ARTIFACT_HASH=$(jq_field "$UPLOAD_JSON" artifact_hash)
if [ -z "$ARTIFACT_ID" ] || [ -z "$ARTIFACT_HASH" ]; then
  echo "Upload failed to return artifact_id/hash" >&2
fi

# 3) List artifacts
say "[3/20] GET /api/v1/artifacts/"
curl -s "$BASE_URL/api/v1/artifacts/" | python3 -m json.tool || true

# 4) Get profiles
say "[4/20] GET /api/v1/artifacts/profiles"
curl -s "$BASE_URL/api/v1/artifacts/profiles" | python3 -m json.tool || true

# 5) Get artifact details
say "[5/20] GET /api/v1/artifacts/{artifact_id}"
curl -s "$BASE_URL/api/v1/artifacts/$ARTIFACT_ID" | python3 -m json.tool || true

# 6) Submit verification (mock background)
say "[6/20] POST /api/v1/verification/submit (profile_id=$PROFILE_ID)"
VER_SUBMIT=$(curl -s -X POST \
  -F "artifact_id=$ARTIFACT_ID" \
  -F "profile_id=$PROFILE_ID" \
  -F "wallet_address=TESTADDRESS123" \
  "$BASE_URL/api/v1/verification/submit")
echo "Submit response: $VER_SUBMIT"
REQ_ID=$(jq_field "$VER_SUBMIT" verification_request_id)

# 7) Poll status until completed
say "[7/20] GET /api/v1/verification/{request_id}/status (poll)"
ATTEMPTS=0
while [ $ATTEMPTS -lt 12 ]; do
  STATUS_JSON=$(curl -s "$BASE_URL/api/v1/verification/$REQ_ID/status")
  echo "$STATUS_JSON" | python3 -m json.tool || true
  STAT=$(jq_field "$STATUS_JSON" status)
  if [ "$STAT" = "completed" ]; then
    break
  fi
  ATTEMPTS=$((ATTEMPTS+1))
  sleep 0.3
done

# 8) Results
say "[8/20] GET /api/v1/verification/{request_id}/results"
curl -s "$BASE_URL/api/v1/verification/$REQ_ID/results" | python3 -m json.tool || true

# 9) Download links
say "[9/20] GET /api/v1/verification/{request_id}/download"
curl -s "$BASE_URL/api/v1/verification/$REQ_ID/download" | python3 -m json.tool || true

# 10) Verification: blockchain-integration (direct)
say "[10/20] POST /api/v1/verification/blockchain-integration (profile_id=$PROFILE_ID)"
ARTIFACT_DATA=$(python3 - <<PY
import json
print(json.dumps({
  "hash": "$ARTIFACT_HASH",
  "name": "my_sbom.json",
  "type": "sbom",
  "analysis_results": {"summary": "ok"}
}))
PY
)
BI_JSON=$(curl -s -H "Content-Type: application/json" -d "{\"artifact_data\": $ARTIFACT_DATA, \"profile_id\": \"$PROFILE_ID\"}" \
  "$BASE_URL/api/v1/verification/blockchain-integration")
echo "$BI_JSON" | python3 -m json.tool || true
OSCAL_URL=$(jq_field "$BI_JSON" oscal_url)

# 11) Verification: by-artifact
say "[11/20] POST /api/v1/verification/blockchain-integration/by-artifact/{artifact_id} (profile_id=$PROFILE_ID)"
BIA_JSON=$(curl -s -H "Content-Type: application/json" -d "{\"profile_id\":\"$PROFILE_ID\"}" \
  "$BASE_URL/api/v1/verification/blockchain-integration/by-artifact/$ARTIFACT_ID")
echo "$BIA_JSON" | python3 -m json.tool || true

# 12) Verification: status by artifact hash
say "[12/20] GET /api/v1/verification/status/{artifact_hash}"
curl -s "$BASE_URL/api/v1/verification/status/$ARTIFACT_HASH" | python3 -m json.tool || true

# 13) Verification: reports by artifact hash
say "[13/20] GET /api/v1/verification/reports/{artifact_hash}"
curl -s "$BASE_URL/api/v1/verification/reports/$ARTIFACT_HASH" | python3 -m json.tool || true

# 14) Verification: debug
say "[14/20] GET /api/v1/verification/debug/{artifact_hash}"
curl -s "$BASE_URL/api/v1/verification/debug/$ARTIFACT_HASH" | python3 -m json.tool || true

# 15) Auditor: search (by artifact_hash)
say "[15/20] GET /api/v1/auditor/search?artifact_hash=..."
curl -s "$BASE_URL/api/v1/auditor/search?artifact_hash=$ARTIFACT_HASH" | python3 -m json.tool || true

# 16) Auditor: status
say "[16/20] GET /api/v1/auditor/status/{artifact_hash}"
curl -s "$BASE_URL/api/v1/auditor/status/$ARTIFACT_HASH" | python3 -m json.tool || true

# 17) Auditor: reports
say "[17/20] GET /api/v1/auditor/reports/{artifact_hash}"
curl -s "$BASE_URL/api/v1/auditor/reports/$ARTIFACT_HASH" | python3 -m json.tool || true

# 18) Auditor: attestations (POST and list)
say "[18/20] POST /api/v1/auditor/attestations"
ATTEST_JSON=$(curl -s -H "Content-Type: application/json" -d "{\"artifact_hash\": \"$ARTIFACT_HASH\", \"auditor_id\": \"aud-smoke\", \"statement\": \"Looks good\", \"status\": \"attested\"}" \
  "$BASE_URL/api/v1/auditor/attestations")
echo "$ATTEST_JSON" | python3 -m json.tool || true
say "[18b/20] GET /api/v1/auditor/attestations/{artifact_hash}"
curl -s "$BASE_URL/api/v1/auditor/attestations/$ARTIFACT_HASH" | python3 -m json.tool || true

# 19) Auditor: oscal (using submit request_id as verification_id)
say "[19/20] GET /api/v1/auditor/oscal/{verification_id}"
curl -s "$BASE_URL/api/v1/auditor/oscal/$REQ_ID" | python3 -m json.tool || true

# 20) Auditor: audit-trail
say "[20/20] GET /api/v1/auditor/audit-trail/{company_id}"
curl -s "$BASE_URL/api/v1/auditor/audit-trail/demo-co" | python3 -m json.tool || true

# IPFS utilities
say "[IPFS] POST /api/v1/ipfs/pin-json"
PIN_JSON_RESP=$(mktemp)
HTTP_CODE=$(curl -s -o "$PIN_JSON_RESP" -w "%{http_code}" -H "Content-Type: application/json" \
  -d "{\"name\":\"test-json\",\"artifact_hash\":\"$ARTIFACT_HASH\",\"data\":{\"hello\":\"world\"}}" \
  "$BASE_URL/api/v1/ipfs/pin-json")
echo "Status: $HTTP_CODE"
if python3 -m json.tool < "$PIN_JSON_RESP" >/dev/null 2>&1; then
  cat "$PIN_JSON_RESP" | python3 -m json.tool
else
  echo "Raw body:" && cat "$PIN_JSON_RESP"
fi
PIN_JSON=$(cat "$PIN_JSON_RESP")
CID=$(jq_field "$PIN_JSON" cid)
if [ -n "$CID" ]; then
  say "[IPFS] GET /api/v1/ipfs/resolve/{cid}"
  curl -s "$BASE_URL/api/v1/ipfs/resolve/$CID" | python3 -m json.tool || true
  say "[IPFS] GET /api/v1/ipfs/fetch/{cid} (HEAD via curl -I upstream; we will just show HTTP code via proxy)"
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/api/v1/ipfs/fetch/$CID")
  echo "Fetch status: $HTTP_CODE"
fi

say "Done."

# Additional: Controls API suite
say "[Controls] GET /api/v1/controls/families"
curl -s "$BASE_URL/api/v1/controls/families" | python3 -m json.tool || true

say "[Controls] GET /api/v1/controls?limit=5"
curl -s "$BASE_URL/api/v1/controls?limit=5" | python3 -m json.tool || true

say "[Controls] GET /api/v1/controls?q=access&field=title&limit=5"
curl -s "$BASE_URL/api/v1/controls?q=access&field=title&limit=5" | python3 -m json.tool || true

say "[Controls] POST /api/v1/controls/recommend"
curl -s -H "Content-Type: application/json" -d '{"artifact_text":"ERC20 transfer requires role-based access control and pausable mechanisms","limit":3}' \
  "$BASE_URL/api/v1/controls/recommend" | python3 -m json.tool || true

# IPFS pin-file using the uploaded SBOM
say "[IPFS] POST /api/v1/ipfs/pin-file"
curl -s -F "file=@$SBOM_PATH" -F "name=sbom-file" -F "artifact_hash=$ARTIFACT_HASH" \
  "$BASE_URL/api/v1/ipfs/pin-file" | python3 -m json.tool || true
