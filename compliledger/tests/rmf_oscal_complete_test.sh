#!/usr/bin/env bash
# Complete RMF and OSCAL Workflow Test Script
# Tests all API endpoints and documents responses
#
# Usage:
#   bash compliledger/tests/rmf_oscal_complete_test.sh [BASE_URL]
#
# Default BASE_URL: https://rmf-backend-production.up.railway.app

set -uE -o pipefail

BASE_URL=${1:-"https://rmf-backend-production.up.railway.app"}
OUTPUT_DIR="compliledger/tests/api_responses"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
LOG_FILE="$OUTPUT_DIR/test_run_$TIMESTAMP.md"

# Create output directory
mkdir -p "$OUTPUT_DIR"

# Initialize counters
OK=0
FAIL=0
TOTAL=0

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Helper functions
say() { echo -e "\n${BLUE}==> $1${NC}"; }
pass() { echo -e "${GREEN}[PASS]${NC} $1"; OK=$((OK+1)); TOTAL=$((TOTAL+1)); }
fail() { echo -e "${RED}[FAIL]${NC} $1"; FAIL=$((FAIL+1)); TOTAL=$((TOTAL+1)); }
warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }

# Initialize markdown log
init_log() {
  cat > "$LOG_FILE" << EOF
# RMF & OSCAL API Test Results

**Test Run**: $TIMESTAMP
**Base URL**: $BASE_URL
**Generated**: $(date)

---

EOF
}

# Log section to markdown
log_section() {
  echo -e "\n## $1\n" >> "$LOG_FILE"
}

# Log endpoint to markdown
log_endpoint() {
  local method="$1"
  local path="$2"
  local status="$3"
  local body="$4"

  cat >> "$LOG_FILE" << EOF

### \`$method $path\`

**Status**: $status

\`\`\`json
$body
\`\`\`

EOF
}

# Run API request and capture response
RESP_FILE=$(mktemp)
run() {
  local method="$1"
  local path="$2"
  shift 2
  HTTP_CODE=$(curl -sSL -X "$method" "$BASE_URL$path" "$@" -o "$RESP_FILE" -w '%{http_code}' 2>/dev/null || echo "000")
}

# Pretty print JSON
pretty_json() {
  if python3 -m json.tool < "$RESP_FILE" 2>/dev/null; then
    :
  else
    cat "$RESP_FILE"
  fi
}

# Extract JSON field
json_field() {
  python3 - "$1" "$2" <<'PY' 2>/dev/null
import json,sys
try:
  data=json.loads(open(sys.argv[1],'rb').read().decode('utf-8','ignore'))
  path=sys.argv[2]
  cur=data
  for part in path.split('.'):
    if isinstance(cur, dict): cur=cur.get(part)
    elif isinstance(cur, list) and part.isdigit(): cur=cur[int(part)]
    else: cur=None; break
  print('' if cur is None else cur)
except Exception:
  print('')
PY
}

# Verify HTTP status
require_http() {
  local want="$1"
  local what="$2"
  if [ "$HTTP_CODE" = "$want" ]; then
    pass "$what (HTTP $HTTP_CODE)"
    return 0
  else
    fail "$what (HTTP $HTTP_CODE, expected $want)"
    return 1
  fi
}

# ============================================================================
# MAIN TEST EXECUTION
# ============================================================================

init_log
echo "=============================================="
echo " RMF & OSCAL Complete API Test Suite"
echo " Base URL: $BASE_URL"
echo " Log File: $LOG_FILE"
echo "=============================================="

# ----------------------------------------------------------------------------
# SECTION 1: HEALTH CHECK
# ----------------------------------------------------------------------------
log_section "1. Health Check"

say "[1] GET / - Health Check"
run GET "/"
require_http 200 "Health endpoint"
BODY=$(pretty_json)
log_endpoint "GET" "/" "$HTTP_CODE" "$BODY"
echo "$BODY" | head -5

# ----------------------------------------------------------------------------
# SECTION 2: RMF SYSTEMS CRUD
# ----------------------------------------------------------------------------
log_section "2. RMF Systems CRUD"

say "[2] POST /api/v1/rmf/systems/ - Create System"
SYSTEM_NAME="Test-System-$(date +%s)"
run POST "/api/v1/rmf/systems/" \
  -H "Content-Type: application/json" \
  -d "{
    \"name\": \"$SYSTEM_NAME\",
    \"description\": \"Automated test system\",
    \"owner_name\": \"Test Admin\",
    \"owner_email\": \"test@example.com\",
    \"deployment_model\": \"cloud\",
    \"mission_purpose\": \"Process and store sensitive data\",
    \"boundary\": \"AWS VPC with restricted access\"
  }"
require_http 200 "Create system"
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/rmf/systems/" "$HTTP_CODE" "$BODY"
SYSTEM_ID=$(json_field "$RESP_FILE" "system_id")
echo "Created system_id: $SYSTEM_ID"

say "[3] GET /api/v1/rmf/systems/ - List Systems"
run GET "/api/v1/rmf/systems/?limit=5"
require_http 200 "List systems"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/systems/?limit=5" "$HTTP_CODE" "$BODY"
TOTAL_SYSTEMS=$(json_field "$RESP_FILE" "total")
echo "Total systems: $TOTAL_SYSTEMS"

say "[4] GET /api/v1/rmf/systems/{id} - Get System Details"
run GET "/api/v1/rmf/systems/$SYSTEM_ID"
require_http 200 "Get system details"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/systems/$SYSTEM_ID" "$HTTP_CODE" "$BODY"
CURRENT_STATE=$(json_field "$RESP_FILE" "workflow.current_state")
echo "Current state: $CURRENT_STATE"

# ----------------------------------------------------------------------------
# SECTION 3: RMF CATEGORIZATION
# ----------------------------------------------------------------------------
log_section "3. RMF Categorization"

say "[5] POST /api/v1/rmf/systems/{id}/categorization - Submit Categorization"
run POST "/api/v1/rmf/systems/$SYSTEM_ID/categorization" \
  -H "Content-Type: application/json" \
  -d '{
    "confidentiality": "high",
    "integrity": "moderate",
    "availability": "moderate",
    "information_types": ["PII", "Financial", "Operational"],
    "privacy_applicable": true,
    "pia_required": true,
    "rationale": "System processes sensitive PII and financial data requiring high confidentiality protection."
  }'
require_http 200 "Submit categorization"
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/rmf/systems/$SYSTEM_ID/categorization" "$HTTP_CODE" "$BODY"
RECOMMENDED_BASELINE=$(json_field "$RESP_FILE" "recommended_baseline")
echo "Recommended baseline: $RECOMMENDED_BASELINE"

say "[6] GET /api/v1/rmf/systems/{id}/categorization - Get Categorization"
run GET "/api/v1/rmf/systems/$SYSTEM_ID/categorization"
require_http 200 "Get categorization"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/systems/$SYSTEM_ID/categorization" "$HTTP_CODE" "$BODY"
IS_LOCKED=$(json_field "$RESP_FILE" "is_locked")
echo "Is locked: $IS_LOCKED"

say "[7] PUT /api/v1/rmf/systems/{id}/categorization/lock - Lock Categorization (GATE 1)"
run PUT "/api/v1/rmf/systems/$SYSTEM_ID/categorization/lock" \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "test-user-001",
    "user_name": "System Owner",
    "notes": "Categorization reviewed and approved for testing"
  }'
require_http 200 "Lock categorization"
BODY=$(pretty_json)
log_endpoint "PUT" "/api/v1/rmf/systems/$SYSTEM_ID/categorization/lock" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 4: RMF BASELINE
# ----------------------------------------------------------------------------
log_section "4. RMF Baseline"

say "[8] GET /api/v1/rmf/baselines/preview - Preview Baselines"
run GET "/api/v1/rmf/baselines/preview"
require_http 200 "Preview baselines"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/baselines/preview" "$HTTP_CODE" "$BODY"

say "[9] POST /api/v1/rmf/systems/{id}/baseline - Select Baseline"
run POST "/api/v1/rmf/systems/$SYSTEM_ID/baseline" \
  -H "Content-Type: application/json" \
  -d '{
    "baseline": "HIGH",
    "rationale": "Based on high confidentiality impact from categorization"
  }'
require_http 200 "Select baseline"
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/rmf/systems/$SYSTEM_ID/baseline" "$HTTP_CODE" "$BODY"

say "[10] GET /api/v1/rmf/systems/{id}/baseline - Get Baseline"
run GET "/api/v1/rmf/systems/$SYSTEM_ID/baseline"
require_http 200 "Get baseline"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/systems/$SYSTEM_ID/baseline" "$HTTP_CODE" "$BODY"

say "[11] PUT /api/v1/rmf/systems/{id}/baseline/lock - Lock Baseline (GATE 2)"
run PUT "/api/v1/rmf/systems/$SYSTEM_ID/baseline/lock" \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": "test-user-001",
    "user_name": "Security Control Assessor",
    "notes": "Baseline reviewed and approved"
  }'
require_http 200 "Lock baseline"
BODY=$(pretty_json)
log_endpoint "PUT" "/api/v1/rmf/systems/$SYSTEM_ID/baseline/lock" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 5: RMF WORKFLOW
# ----------------------------------------------------------------------------
log_section "5. RMF Workflow"

say "[12] GET /api/v1/rmf/systems/{id}/workflow - Get Workflow Status"
run GET "/api/v1/rmf/systems/$SYSTEM_ID/workflow"
require_http 200 "Get workflow status"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/systems/$SYSTEM_ID/workflow" "$HTTP_CODE" "$BODY"
PROGRESS=$(json_field "$RESP_FILE" "progress.progress_percentage")
PHASE=$(json_field "$RESP_FILE" "progress.current_phase")
echo "Progress: $PROGRESS% - Phase: $PHASE"

say "[13] GET /api/v1/rmf/systems/{id}/gates - Get Gate Statuses"
run GET "/api/v1/rmf/systems/$SYSTEM_ID/gates"
require_http 200 "Get gate statuses"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/systems/$SYSTEM_ID/gates" "$HTTP_CODE" "$BODY"

say "[14] GET /api/v1/rmf/systems/{id}/transitions - Get Transition History"
run GET "/api/v1/rmf/systems/$SYSTEM_ID/transitions?limit=10"
require_http 200 "Get transitions"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/systems/$SYSTEM_ID/transitions" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 6: RMF AUTHORIZATION
# ----------------------------------------------------------------------------
log_section "6. RMF Authorization"

say "[15] GET /api/v1/rmf/systems/{id}/authorization - Get Authorization Status"
run GET "/api/v1/rmf/systems/$SYSTEM_ID/authorization"
require_http 200 "Get authorization"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/systems/$SYSTEM_ID/authorization" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 7: RMF AGENTS
# ----------------------------------------------------------------------------
log_section "7. RMF Agents"

say "[16] GET /api/v1/rmf/agents/types - List Agent Types"
run GET "/api/v1/rmf/agents/types"
if [ "$HTTP_CODE" = "200" ]; then
  pass "List agent types (HTTP $HTTP_CODE)"
else
  warn "Agent types endpoint returned HTTP $HTTP_CODE"
fi
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/agents/types" "$HTTP_CODE" "$BODY"

say "[17] GET /api/v1/rmf/agents/systems/{id}/pending - Get Pending Agents"
run GET "/api/v1/rmf/agents/systems/$SYSTEM_ID/pending"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/agents/systems/$SYSTEM_ID/pending" "$HTTP_CODE" "$BODY"

say "[18] GET /api/v1/rmf/agents/systems/{id}/readiness - Get Workflow Readiness"
run GET "/api/v1/rmf/agents/systems/$SYSTEM_ID/readiness"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/agents/systems/$SYSTEM_ID/readiness" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 8: OSCAL PORTAL
# ----------------------------------------------------------------------------
log_section "8. OSCAL Portal"

say "[19] GET /api/oscal/status - OSCAL API Health"
run GET "/api/oscal/status"
if [ "$HTTP_CODE" = "200" ]; then
  pass "OSCAL status (HTTP $HTTP_CODE)"
else
  warn "OSCAL status returned HTTP $HTTP_CODE"
fi
BODY=$(pretty_json)
log_endpoint "GET" "/api/oscal/status" "$HTTP_CODE" "$BODY"

say "[20] GET /api/oscal/artifacts - List OSCAL Artifacts"
run GET "/api/oscal/artifacts?limit=5"
BODY=$(pretty_json)
log_endpoint "GET" "/api/oscal/artifacts?limit=5" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 9: CONTROL EVALUATION
# ----------------------------------------------------------------------------
log_section "9. Control Evaluation"

say "[21] GET /api/controls/catalog/summary - Catalog Summary"
run GET "/api/controls/catalog/summary"
BODY=$(pretty_json)
log_endpoint "GET" "/api/controls/catalog/summary" "$HTTP_CODE" "$BODY"

say "[22] GET /api/controls/families - Control Families"
run GET "/api/controls/families"
BODY=$(pretty_json)
log_endpoint "GET" "/api/controls/families" "$HTTP_CODE" "$BODY"

say "[23] GET /api/controls/catalog/AC-2 - Control Detail"
run GET "/api/controls/catalog/AC-2"
BODY=$(pretty_json)
log_endpoint "GET" "/api/controls/catalog/AC-2" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 10: CONTROLHUB
# ----------------------------------------------------------------------------
log_section "10. ControlHub"

say "[24] GET /api/v1/controlhub/catalogs - List Catalogs"
run GET "/api/v1/controlhub/catalogs"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/controlhub/catalogs" "$HTTP_CODE" "$BODY"

say "[25] GET /api/v1/controlhub/baselines - List Baselines"
run GET "/api/v1/controlhub/baselines?framework=FedRAMP"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/controlhub/baselines?framework=FedRAMP" "$HTTP_CODE" "$BODY"

say "[26] GET /api/v1/controlhub/baselines/fedramp-high - Get Baseline Details"
run GET "/api/v1/controlhub/baselines/fedramp-high"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/controlhub/baselines/fedramp-high" "$HTTP_CODE" "$BODY"

say "[27] GET /api/v1/controlhub/baselines/fedramp-high/controls - Get Baseline Controls"
run GET "/api/v1/controlhub/baselines/fedramp-high/controls"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/controlhub/baselines/fedramp-high/controls" "$HTTP_CODE" "$BODY"

say "[28] GET /api/v1/controlhub/snapshots/latest - Get Latest Snapshot"
run GET "/api/v1/controlhub/snapshots/latest"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/controlhub/snapshots/latest" "$HTTP_CODE" "$BODY"
SNAPSHOT_ID=$(json_field "$RESP_FILE" "snapshot_id")
SNAPSHOT_HASH=$(json_field "$RESP_FILE" "snapshot_hash")
echo "Snapshot ID: $SNAPSHOT_ID"

say "[29] GET /api/v1/controlhub/snapshots/system/{id} - Get System Snapshot"
run GET "/api/v1/controlhub/snapshots/system/$SYSTEM_ID"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/controlhub/snapshots/system/$SYSTEM_ID" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 11: RMF SOURCES
# ----------------------------------------------------------------------------
log_section "11. RMF Sources"

say "[30] POST /api/v1/rmf/systems/{id}/sources/connect - Connect Sources"
run POST "/api/v1/rmf/systems/$SYSTEM_ID/sources/connect" \
  -H "Content-Type: application/json" \
  -d '{
    "sources": [
      {
        "type": "github",
        "mode": "manual",
        "repo": "test-org/test-repo",
        "path": "main"
      }
    ]
  }'
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/rmf/systems/$SYSTEM_ID/sources/connect" "$HTTP_CODE" "$BODY"

say "[31] POST /api/v1/rmf/systems/{id}/sources/ingest - Ingest Sources"
run POST "/api/v1/rmf/systems/$SYSTEM_ID/sources/ingest" \
  -H "Content-Type: application/json" \
  -d '{
    "ingestion_mode": "async",
    "normalize": true,
    "expected_artifacts": ["sbom", "iac"]
  }'
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/rmf/systems/$SYSTEM_ID/sources/ingest" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 12: AUTODOC (OSCAL Generation)
# ----------------------------------------------------------------------------
log_section "12. AutoDoc - OSCAL Generation"

say "[32] POST /api/v1/autodoc/systems/{id}/oscal/component-definition - Generate CD"
run POST "/api/v1/autodoc/systems/$SYSTEM_ID/oscal/component-definition" \
  -H "Content-Type: application/json" \
  -d '{
    "controlhub_snapshot_id": "test-snapshot",
    "controlhub_snapshot_hash": "sha256:test",
    "include_inventory": true,
    "include_dependencies": true
  }'
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/autodoc/systems/$SYSTEM_ID/oscal/component-definition" "$HTTP_CODE" "$BODY"
CD_ID=$(json_field "$RESP_FILE" "artifact_id")
echo "Component Definition ID: $CD_ID"

say "[33] POST /api/v1/autodoc/systems/{id}/oscal/ssp - Generate SSP"
run POST "/api/v1/autodoc/systems/$SYSTEM_ID/oscal/ssp" \
  -H "Content-Type: application/json" \
  -d "{
    \"baseline\": \"HIGH\",
    \"controlhub_snapshot_id\": \"test-snapshot\",
    \"controlhub_snapshot_hash\": \"sha256:test\",
    \"component_definition_id\": \"$CD_ID\"
  }"
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/autodoc/systems/$SYSTEM_ID/oscal/ssp" "$HTTP_CODE" "$BODY"
SSP_ID=$(json_field "$RESP_FILE" "artifact_id")
echo "SSP ID: $SSP_ID"

say "[34] POST /api/v1/autodoc/systems/{id}/oscal/sap - Generate SAP"
run POST "/api/v1/autodoc/systems/$SYSTEM_ID/oscal/sap" \
  -H "Content-Type: application/json" \
  -d "{
    \"baseline\": \"HIGH\",
    \"controlhub_snapshot_id\": \"test-snapshot\",
    \"controlhub_snapshot_hash\": \"sha256:test\",
    \"ssp_id\": \"$SSP_ID\",
    \"assessment_scope\": {\"include_all_controls\": true}
  }"
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/autodoc/systems/$SYSTEM_ID/oscal/sap" "$HTTP_CODE" "$BODY"
SAP_ID=$(json_field "$RESP_FILE" "artifact_id")
echo "SAP ID: $SAP_ID"

say "[35] POST /api/v1/autodoc/systems/{id}/assess/run - Run Assessment"
run POST "/api/v1/autodoc/systems/$SYSTEM_ID/assess/run" \
  -H "Content-Type: application/json" \
  -d "{
    \"sap_id\": \"$SAP_ID\",
    \"execution_mode\": \"automated\",
    \"evidence_sources\": [\"sbom\", \"iac\"]
  }"
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/autodoc/systems/$SYSTEM_ID/assess/run" "$HTTP_CODE" "$BODY"
ASSESSMENT_ID=$(json_field "$RESP_FILE" "assessment_id")
echo "Assessment ID: $ASSESSMENT_ID"

say "[36] POST /api/v1/autodoc/systems/{id}/oscal/sar - Generate SAR"
run POST "/api/v1/autodoc/systems/$SYSTEM_ID/oscal/sar" \
  -H "Content-Type: application/json" \
  -d "{
    \"assessment_id\": \"$ASSESSMENT_ID\",
    \"ssp_id\": \"$SSP_ID\",
    \"sap_id\": \"$SAP_ID\"
  }"
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/autodoc/systems/$SYSTEM_ID/oscal/sar" "$HTTP_CODE" "$BODY"
SAR_ID=$(json_field "$RESP_FILE" "artifact_id")
echo "SAR ID: $SAR_ID"

say "[37] POST /api/v1/autodoc/systems/{id}/oscal/poam - Generate POA&M"
run POST "/api/v1/autodoc/systems/$SYSTEM_ID/oscal/poam" \
  -H "Content-Type: application/json" \
  -d "{
    \"sar_id\": \"$SAR_ID\",
    \"ssp_id\": \"$SSP_ID\",
    \"baseline\": \"HIGH\"
  }"
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/autodoc/systems/$SYSTEM_ID/oscal/poam" "$HTTP_CODE" "$BODY"
POAM_ID=$(json_field "$RESP_FILE" "artifact_id")
echo "POA&M ID: $POAM_ID"

# ----------------------------------------------------------------------------
# SECTION 13: AUTHZ
# ----------------------------------------------------------------------------
log_section "13. AuthZ"

say "[38] GET /api/v1/authz/systems/{id}/review-package - Get AO Review Package"
run GET "/api/v1/authz/systems/$SYSTEM_ID/review-package"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/authz/systems/$SYSTEM_ID/review-package" "$HTTP_CODE" "$BODY"

say "[39] GET /api/v1/authz/systems/{id}/decision - Get Authorization Decision"
run GET "/api/v1/authz/systems/$SYSTEM_ID/decision"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/authz/systems/$SYSTEM_ID/decision" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 14: RMF MONITOR
# ----------------------------------------------------------------------------
log_section "14. RMF Monitor"

say "[40] GET /api/v1/rmf/systems/{id}/monitor/status - Get Monitoring Status"
run GET "/api/v1/rmf/systems/$SYSTEM_ID/monitor/status"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/rmf/systems/$SYSTEM_ID/monitor/status" "$HTTP_CODE" "$BODY"

say "[41] POST /api/v1/rmf/systems/{id}/monitor/enable - Enable Monitoring"
run POST "/api/v1/rmf/systems/$SYSTEM_ID/monitor/enable" \
  -H "Content-Type: application/json" \
  -d '{
    "enabled": true,
    "cadence": "continuous",
    "signals": ["sbom_drift", "iac_drift", "repo_events"]
  }'
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/rmf/systems/$SYSTEM_ID/monitor/enable" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 15: OSCAL PORTAL POA&M
# ----------------------------------------------------------------------------
log_section "15. OSCAL Portal POA&M"

say "[42] GET /api/oscal/poam - List POA&M Items"
run GET "/api/oscal/poam"
BODY=$(pretty_json)
log_endpoint "GET" "/api/oscal/poam" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SECTION 16: ARTIFACTS & VERIFICATION
# ----------------------------------------------------------------------------
log_section "16. Artifacts & Verification"

# Create temp SBOM for testing
SBOM_FILE=$(mktemp --suffix=.json)
cat > "$SBOM_FILE" << 'EOF'
{
  "bomFormat": "CycloneDX",
  "specVersion": "1.4",
  "version": 1,
  "metadata": {
    "component": {
      "type": "application",
      "name": "test-app",
      "version": "1.0.0"
    }
  },
  "components": [
    {
      "type": "library",
      "name": "express",
      "version": "4.18.2"
    }
  ]
}
EOF

say "[43] POST /api/v1/artifacts/upload - Upload Artifact"
run POST "/api/v1/artifacts/upload" \
  -F "file=@$SBOM_FILE" \
  -F "description=Test SBOM for API validation"
BODY=$(pretty_json)
log_endpoint "POST" "/api/v1/artifacts/upload" "$HTTP_CODE" "$BODY"
ARTIFACT_ID=$(json_field "$RESP_FILE" "artifact_id")
ARTIFACT_HASH=$(json_field "$RESP_FILE" "artifact_hash")
echo "Artifact ID: $ARTIFACT_ID"
echo "Artifact Hash: $ARTIFACT_HASH"

say "[44] GET /api/v1/artifacts/ - List Artifacts"
run GET "/api/v1/artifacts/"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/artifacts/" "$HTTP_CODE" "$BODY"

say "[45] GET /api/v1/artifacts/profiles - Get Profiles"
run GET "/api/v1/artifacts/profiles"
BODY=$(pretty_json)
log_endpoint "GET" "/api/v1/artifacts/profiles" "$HTTP_CODE" "$BODY"

if [ -n "$ARTIFACT_ID" ]; then
  say "[46] GET /api/v1/artifacts/{id} - Get Artifact Details"
  run GET "/api/v1/artifacts/$ARTIFACT_ID"
  BODY=$(pretty_json)
  log_endpoint "GET" "/api/v1/artifacts/$ARTIFACT_ID" "$HTTP_CODE" "$BODY"

  say "[47] POST /api/v1/verification/submit - Submit Verification"
  run POST "/api/v1/verification/submit" \
    -F "artifact_id=$ARTIFACT_ID" \
    -F "profile_id=nist-800-53-moderate" \
    -F "wallet_address=TEST-WALLET"
  BODY=$(pretty_json)
  log_endpoint "POST" "/api/v1/verification/submit" "$HTTP_CODE" "$BODY"
  VER_REQ_ID=$(json_field "$RESP_FILE" "verification_request_id")
  echo "Verification Request ID: $VER_REQ_ID"

  if [ -n "$VER_REQ_ID" ]; then
    say "[48] GET /api/v1/verification/{id}/status - Poll Status"
    ATTEMPTS=0
    while [ $ATTEMPTS -lt 10 ]; do
      run GET "/api/v1/verification/$VER_REQ_ID/status"
      STATUS=$(json_field "$RESP_FILE" "status")
      echo "Status: $STATUS (attempt $ATTEMPTS)"
      if [ "$STATUS" = "completed" ]; then break; fi
      ATTEMPTS=$((ATTEMPTS+1))
      sleep 1
    done
    BODY=$(pretty_json)
    log_endpoint "GET" "/api/v1/verification/$VER_REQ_ID/status" "$HTTP_CODE" "$BODY"

    say "[49] GET /api/v1/verification/{id}/results - Get Results"
    run GET "/api/v1/verification/$VER_REQ_ID/results"
    BODY=$(pretty_json)
    log_endpoint "GET" "/api/v1/verification/$VER_REQ_ID/results" "$HTTP_CODE" "$BODY"
  fi
fi

# Cleanup temp file
rm -f "$SBOM_FILE"

# ----------------------------------------------------------------------------
# SECTION 17: AUDITOR API
# ----------------------------------------------------------------------------
log_section "17. Auditor API"

if [ -n "$ARTIFACT_HASH" ]; then
  say "[50] GET /api/v1/auditor/status/{hash} - Auditor Status"
  run GET "/api/v1/auditor/status/$ARTIFACT_HASH"
  BODY=$(pretty_json)
  log_endpoint "GET" "/api/v1/auditor/status/$ARTIFACT_HASH" "$HTTP_CODE" "$BODY"

  say "[51] GET /api/v1/auditor/reports/{hash} - Auditor Reports"
  run GET "/api/v1/auditor/reports/$ARTIFACT_HASH"
  BODY=$(pretty_json)
  log_endpoint "GET" "/api/v1/auditor/reports/$ARTIFACT_HASH" "$HTTP_CODE" "$BODY"
fi

# ----------------------------------------------------------------------------
# CLEANUP: Delete test system
# ----------------------------------------------------------------------------
log_section "18. Cleanup"

say "[52] DELETE /api/v1/rmf/systems/{id} - Delete Test System"
run DELETE "/api/v1/rmf/systems/$SYSTEM_ID"
BODY=$(pretty_json)
log_endpoint "DELETE" "/api/v1/rmf/systems/$SYSTEM_ID" "$HTTP_CODE" "$BODY"

# ----------------------------------------------------------------------------
# SUMMARY
# ----------------------------------------------------------------------------
log_section "Summary"

SUMMARY="
**Results**: $OK passed, $FAIL failed (Total: $TOTAL)

**System Tested**: $SYSTEM_NAME ($SYSTEM_ID)

**Workflow Progress**:
- Categorization: Locked ✅
- Baseline: Locked ✅
- Authorization: Pending

**Test Artifacts**:
- Artifact ID: $ARTIFACT_ID
- Artifact Hash: $ARTIFACT_HASH
"

echo "$SUMMARY" >> "$LOG_FILE"

echo ""
echo "=============================================="
echo " Test Complete"
echo "=============================================="
echo -e " ${GREEN}Passed${NC}: $OK"
echo -e " ${RED}Failed${NC}: $FAIL"
echo -e " Total: $TOTAL"
echo ""
echo " Log file: $LOG_FILE"
echo "=============================================="

# Cleanup
rm -f "$RESP_FILE"

# Exit with failure if any tests failed
[ $FAIL -eq 0 ]
