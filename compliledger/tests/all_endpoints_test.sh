#!/usr/bin/env bash
# End-to-end endpoint validation script
# Uses the provided SBOM at compliledger/tests/sampli_sbom.json (override with --sbom) and verifies
# each API endpoint responds with expected structure/fields.
#
# Usage:
#   bash compliledger/tests/all_endpoints_test.sh <BASE_URL> [--profile <profile_id>] [--sbom <path>]
# Example:
#   bash compliledger/tests/all_endpoints_test.sh https://poc-production-4050.up.railway.app --profile nist-800-53-high --sbom compliledger/tests/sampli_sbom.json

set -uE -o pipefail

BASE_URL=${1:-}
PROFILE_ID="nist-800-53-high"
if [ -z "$BASE_URL" ]; then
  echo "Usage: $0 <BASE_URL> [--profile <profile_id>]" >&2
  exit 2
fi
shift || true
while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile)
      PROFILE_ID=${2:-$PROFILE_ID}; shift 2 ;;
    --sbom)
      SBOM_PATH=${2:-}; shift 2 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

SBOM_PATH=${SBOM_PATH:-"compliledger/tests/sampli_sbom.json"}
if [ ! -f "$SBOM_PATH" ]; then
  echo "SBOM not found at $SBOM_PATH" >&2
  exit 3
fi

OK=0; FAIL=0

say() { echo -e "\n==> $1"; }
pass() { echo "[PASS] $1"; OK=$((OK+1)); }
fail() { echo "[FAIL] $1"; FAIL=$((FAIL+1)); }

# run: curl into body file and HTTP code variable
run() {
  local method="$1" path="$2"; shift 2
  RESP_FILE=$(mktemp)
  # Follow redirects (-L) and capture body
  HTTP_CODE=$(curl -sSL -X "$method" "$BASE_URL$path" "$@" -o "$RESP_FILE" -w '%{http_code}' || true)
}

# pretty print last body
show_body() {
  local label="$1"
  echo "-- Body ($label) --"
  if python3 -m json.tool < "$RESP_FILE" >/dev/null 2>&1; then
    python3 -m json.tool < "$RESP_FILE"
  else
    # not JSON, just cat (truncate to 2000 bytes)
    head -c 2000 "$RESP_FILE"
    echo
  fi
}

json_field() {
  python3 - "$1" "$2" <<'PY'
import json,sys
try:
  data=json.loads(open(sys.argv[1],'rb').read().decode('utf-8','ignore'))
  path=sys.argv[2]
  cur=data
  for part in path.split('.'):
    if isinstance(cur, dict): cur=cur.get(part)
    else: cur=None; break
  print('' if cur is None else cur)
except Exception:
  print('')
PY
}

require_http() {
  local want="$1" what="$2"
  if [ "$HTTP_CODE" = "$want" ]; then
    pass "$what (HTTP $HTTP_CODE)"
  else
    fail "$what (HTTP $HTTP_CODE, want $want)"
  fi
}

require_nonempty_field() {
  local file="$1" path="$2" what="$3"
  local v
  v=$(json_field "$file" "$path")
  if [ -n "$v" ]; then pass "$what ($path present)"; else fail "$what ($path missing)"; fi
}

# 1) Health
say "[1/23] GET /"
run GET "/"
require_http 200 "Health endpoint"
show_body "/"

# 2) Upload SBOM
say "[2/23] POST /api/v1/artifacts/upload"
run POST "/api/v1/artifacts/upload" -F "file=@$SBOM_PATH" -F "description=E2E test SBOM"
require_http 200 "Upload SBOM"
show_body "/api/v1/artifacts/upload"
ARTIFACT_ID=$(json_field "$RESP_FILE" artifact_id)
ARTIFACT_HASH=$(json_field "$RESP_FILE" artifact_hash)
[ -n "$ARTIFACT_ID" ] && pass "artifact_id returned" || fail "artifact_id returned"
[ -n "$ARTIFACT_HASH" ] && pass "artifact_hash returned" || fail "artifact_hash returned"

# 3) List artifacts
say "[3/23] GET /api/v1/artifacts/"
run GET "/api/v1/artifacts/"
require_http 200 "List artifacts"
show_body "/api/v1/artifacts/"

# 4) Profiles
say "[4/23] GET /api/v1/artifacts/profiles"
run GET "/api/v1/artifacts/profiles"
require_http 200 "Profiles"
require_nonempty_field "$RESP_FILE" profiles "Profiles contains entries"
show_body "/api/v1/artifacts/profiles"

# 5) Artifact details
say "[5/23] GET /api/v1/artifacts/{artifact_id}"
run GET "/api/v1/artifacts/$ARTIFACT_ID"
require_http 200 "Artifact details"
HASH2=$(json_field "$RESP_FILE" hash)
if [ -n "$HASH2" ] && [ "$HASH2" = "$ARTIFACT_HASH" ]; then pass "Artifact hash matches"; else fail "Artifact hash matches"; fi
show_body "/api/v1/artifacts/{artifact_id}"

# 6) Submit verification
say "[6/23] POST /api/v1/verification/submit (profile=$PROFILE_ID)"
run POST "/api/v1/verification/submit" -F "artifact_id=$ARTIFACT_ID" -F "profile_id=$PROFILE_ID" -F "wallet_address=E2E-WALLET-ADDR"
require_http 200 "Verification submit"
REQ_ID=$(json_field "$RESP_FILE" verification_request_id)
[ -n "$REQ_ID" ] && pass "verification_request_id returned" || fail "verification_request_id returned"
show_body "/api/v1/verification/submit"

# 7) Poll status
say "[7/23] Poll /api/v1/verification/{id}/status"
ATTEMPTS=0; STATUS=""; DONE=false
while [ $ATTEMPTS -lt 30 ]; do
  run GET "/api/v1/verification/$REQ_ID/status"
  STATUS=$(json_field "$RESP_FILE" status)
  show_body "/api/v1/verification/$REQ_ID/status (poll $ATTEMPTS)"
  if [ "$STATUS" = "completed" ]; then DONE=true; break; fi
  sleep 0.5
  ATTEMPTS=$((ATTEMPTS+1))
done
[ "$DONE" = true ] && pass "Verification completed" || fail "Verification completed (last status=$STATUS)"

# 8) Results
say "[8/23] GET /api/v1/verification/{id}/results"
run GET "/api/v1/verification/$REQ_ID/results"
require_http 200 "Verification results"
require_nonempty_field "$RESP_FILE" compliance_score "Results include compliance_score"
show_body "/api/v1/verification/{id}/results"

# 9) Download links
say "[9/23] GET /api/v1/verification/{id}/download"
run GET "/api/v1/verification/$REQ_ID/download"
require_http 200 "Download links"
require_nonempty_field "$RESP_FILE" download_links "Download links present"
show_body "/api/v1/verification/{id}/download"

# 10) Blockchain integration (direct)
say "[10/23] POST /api/v1/verification/blockchain-integration"
ARTIFACT_DATA=$(python3 - <<PY
import json
print(json.dumps({
  "hash": "$ARTIFACT_HASH",
  "name": "sampli_sbom.json",
  "type": "sbom",
  "analysis_results": {"summary": "ok"}
}))
PY
)
run POST "/api/v1/verification/blockchain-integration" -H 'Content-Type: application/json' \
  -d "{\"artifact_data\": $ARTIFACT_DATA, \"profile_id\": \"$PROFILE_ID\"}"
require_http 200 "Blockchain integration"
require_nonempty_field "$RESP_FILE" oscal_url "OSCAL URL returned"
show_body "/api/v1/verification/blockchain-integration"

# 11) Blockchain integration by artifact
say "[11/23] POST /api/v1/verification/blockchain-integration/by-artifact/{artifact_id}"
run POST "/api/v1/verification/blockchain-integration/by-artifact/$ARTIFACT_ID" -H 'Content-Type: application/json' -d "{\"profile_id\":\"$PROFILE_ID\"}"
require_http 200 "Blockchain by artifact"
show_body "/api/v1/verification/blockchain-integration/by-artifact/{artifact_id}"

# 12) Status by artifact hash
say "[12/23] GET /api/v1/verification/status/{artifact_hash}"
run GET "/api/v1/verification/status/$ARTIFACT_HASH"
require_http 200 "Status by hash"
show_body "/api/v1/verification/status/{artifact_hash}"

# 13) Reports by artifact hash
say "[13/23] GET /api/v1/verification/reports/{artifact_hash}"
run GET "/api/v1/verification/reports/$ARTIFACT_HASH"
require_http 200 "Reports by hash"
show_body "/api/v1/verification/reports/{artifact_hash}"

# 14) Debug by artifact hash
say "[14/23] GET /api/v1/verification/debug/{artifact_hash}"
run GET "/api/v1/verification/debug/$ARTIFACT_HASH"
require_http 200 "Debug by hash"
show_body "/api/v1/verification/debug/{artifact_hash}"

# 15) Auditor search
say "[15/23] GET /api/v1/auditor/search?artifact_hash=..."
run GET "/api/v1/auditor/search?artifact_hash=$ARTIFACT_HASH"
require_http 200 "Auditor search"
show_body "/api/v1/auditor/search?artifact_hash=..."

# 16) Auditor status
say "[16/23] GET /api/v1/auditor/status/{artifact_hash}"
run GET "/api/v1/auditor/status/$ARTIFACT_HASH"
require_http 200 "Auditor status"
show_body "/api/v1/auditor/status/{artifact_hash}"

# 17) Auditor reports
say "[17/23] GET /api/v1/auditor/reports/{artifact_hash}"
run GET "/api/v1/auditor/reports/$ARTIFACT_HASH"
require_http 200 "Auditor reports"
show_body "/api/v1/auditor/reports/{artifact_hash}"

# 18) Auditor attestations POST + list
say "[18/23] POST /api/v1/auditor/attestations"
run POST "/api/v1/auditor/attestations" -H 'Content-Type: application/json' \
  -d "{\"artifact_hash\":\"$ARTIFACT_HASH\",\"auditor_id\":\"aud-e2e\",\"statement\":\"Looks good\",\"status\":\"attested\"}"
require_http 200 "Auditor attestations create"
say "[18b/23] GET /api/v1/auditor/attestations/{artifact_hash}"
run GET "/api/v1/auditor/attestations/$ARTIFACT_HASH"
require_http 200 "Auditor attestations list"
show_body "/api/v1/auditor/attestations/{artifact_hash}"

# 19) Auditor oscal via verification id
say "[19/23] GET /api/v1/auditor/oscal/{verification_id}"
run GET "/api/v1/auditor/oscal/$REQ_ID"
require_http 200 "Auditor oscal"
show_body "/api/v1/auditor/oscal/{verification_id}"

# 20) Auditor audit-trail
say "[20/23] GET /api/v1/auditor/audit-trail/{company_id}"
run GET "/api/v1/auditor/audit-trail/demo-co"
require_http 200 "Auditor audit-trail"
show_body "/api/v1/auditor/audit-trail/{company_id}"

# 21) Controls families
say "[21/23] GET /api/v1/controls/families"
run GET "/api/v1/controls/families"
require_http 200 "Controls families"
show_body "/api/v1/controls/families"

# 22) Controls list
say "[22/23] GET /api/v1/controls?limit=5"
run GET "/api/v1/controls?limit=5"
require_http 200 "Controls list"
show_body "/api/v1/controls?limit=5"

# 23) Controls recommend
say "[23/23] POST /api/v1/controls/recommend"
run POST "/api/v1/controls/recommend" -H 'Content-Type: application/json' \
  -d '{"artifact_text":"ERC20 transfer requires role-based access control and pausable mechanisms","limit":3}'
require_http 200 "Controls recommend"
show_body "/api/v1/controls/recommend"

# IPFS JSON pin and resolve
say "[IPFS] POST /api/v1/ipfs/pin-json"
run POST "/api/v1/ipfs/pin-json" -H 'Content-Type: application/json' \
  -d "{\"name\":\"e2e-json\",\"artifact_hash\":\"$ARTIFACT_HASH\",\"data\":{\"hello\":\"world\"}}"
require_http 200 "IPFS pin-json"
# Accept either 'cid' or 'ipfs_cid'
CID=$(json_field "$RESP_FILE" cid)
if [ -z "$CID" ]; then CID=$(json_field "$RESP_FILE" ipfs_cid); fi
if [ -n "$CID" ]; then
  pass "IPFS cid returned"
  say "[IPFS] GET /api/v1/ipfs/resolve/{cid}"
  run GET "/api/v1/ipfs/resolve/$CID"
  require_http 200 "IPFS resolve"
  say "[IPFS] GET /api/v1/ipfs/fetch/{cid}"
  run GET "/api/v1/ipfs/fetch/$CID"
  require_http 200 "IPFS fetch"
  show_body "/api/v1/ipfs/pin-json"
else
  fail "IPFS cid returned"
fi

TOTAL=$((OK+FAIL))
echo -e "\nSummary: $OK passed, $FAIL failed (Total $TOTAL)"
[ $FAIL -eq 0 ]
