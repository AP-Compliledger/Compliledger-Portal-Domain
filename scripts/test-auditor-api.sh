#!/bin/bash
# =============================================================================
# CompliLedger Auditor API Test Script
# =============================================================================
# This script tests all Auditor-related API endpoints by:
# 1. Uploading a small smart contract artifact
# 2. Running blockchain integration verification
# 3. Testing all auditor endpoints with the resulting artifact hash
#
# Usage: ./scripts/test-auditor-api.sh [BASE_URL]
# Default BASE_URL: https://speedrun-lockin-production.up.railway.app
# =============================================================================

set -e

# Configuration
BASE_URL="${1:-https://pocoscal-production.up.railway.app}"
TEMP_DIR=$(mktemp -d)
CONTRACT_FILE="$TEMP_DIR/TestContract.sol"
RESULTS_FILE="$TEMP_DIR/test_results.json"

# Output directory for responses
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TIMESTAMP=$(date +%Y-%m-%dT%H-%M-%S)
OUTPUT_DIR="$SCRIPT_DIR/../test-results/auditor-api-test-$TIMESTAMP"
mkdir -p "$OUTPUT_DIR"

# Test number counter for file naming
TEST_NUM=0

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Test counters
PASSED=0
FAILED=0
TOTAL=0

# Helper functions
log_info() { echo -e "${BLUE}[INFO]${NC} $1"; }
log_success() { echo -e "${GREEN}[PASS]${NC} $1"; ((PASSED++)); ((TOTAL++)); }
log_fail() { echo -e "${RED}[FAIL]${NC} $1"; ((FAILED++)); ((TOTAL++)); }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $1"; }
log_section() { echo -e "\n${YELLOW}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"; echo -e "${YELLOW}  $1${NC}"; echo -e "${YELLOW}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}\n"; }

# Cleanup on exit
cleanup() {
    rm -rf "$TEMP_DIR"
    log_info "Cleaned up temporary files"
}
trap cleanup EXIT

# Test a single endpoint
test_endpoint() {
    local method="$1"
    local endpoint="$2"
    local description="$3"
    local data="$4"
    local expected_status="${5:-200}"

    ((TEST_NUM++)) || true
    log_info "Testing: $description"
    log_info "  $method $endpoint"

    local response_file="$TEMP_DIR/response_$(date +%s%N).json"
    local http_code

    if [ "$method" = "GET" ]; then
        http_code=$(curl -s -w "%{http_code}" -o "$response_file" \
            -H "Accept: application/json" \
            "$BASE_URL$endpoint")
    elif [ "$method" = "POST" ]; then
        if [ -n "$data" ]; then
            http_code=$(curl -s -w "%{http_code}" -o "$response_file" \
                -X POST \
                -H "Content-Type: application/json" \
                -H "Accept: application/json" \
                -d "$data" \
                "$BASE_URL$endpoint")
        else
            http_code=$(curl -s -w "%{http_code}" -o "$response_file" \
                -X POST \
                -H "Accept: application/json" \
                "$BASE_URL$endpoint")
        fi
    fi

    # Create safe filename from description
    local safe_name=$(echo "$description" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9]/_/g' | sed 's/__*/_/g')
    local output_file=$(printf "%03d_%s.json" $TEST_NUM "$safe_name")
    local output_path="$OUTPUT_DIR/$output_file"

    local success="false"
    if [ "$http_code" = "$expected_status" ] || { [ "$expected_status" = "200" ] && [ "$http_code" -lt 300 ]; }; then
        success="true"
    fi

    # Save response with metadata
    {
        echo "{"
        echo "  \"test_number\": $TEST_NUM,"
        echo "  \"test_name\": \"$description\","
        echo "  \"endpoint\": \"$endpoint\","
        echo "  \"method\": \"$method\","
        echo "  \"status\": $http_code,"
        echo "  \"success\": $success,"
        echo "  \"timestamp\": \"$(date -Iseconds)\","
        echo "  \"response\": $(cat "$response_file" 2>/dev/null || echo 'null')"
        echo "}"
    } > "$output_path"

    if [ "$success" = "true" ]; then
        log_success "$description (HTTP $http_code)"
        if [ -f "$response_file" ]; then
            echo "  Response preview:"
            head -c 500 "$response_file" | jq '.' 2>/dev/null || head -c 500 "$response_file"
            echo ""
        fi
        echo -e "  ${BLUE}Saved to: $output_file${NC}"
        echo ""
        return 0
    else
        log_fail "$description (Expected HTTP $expected_status, got HTTP $http_code)"
        if [ -f "$response_file" ]; then
            echo "  Error response:"
            cat "$response_file" | jq '.' 2>/dev/null || cat "$response_file"
            echo ""
        fi
        echo -e "  ${BLUE}Saved to: $output_file${NC}"
        echo ""
        return 1
    fi
}

# =============================================================================
# MAIN TEST SCRIPT
# =============================================================================

echo ""
echo "╔═══════════════════════════════════════════════════════════════════════════╗"
echo "║           CompliLedger Auditor API Test Suite                             ║"
echo "╠═══════════════════════════════════════════════════════════════════════════╣"
echo "║  Base URL: $BASE_URL"
echo "║  Started:  $(date)"
echo "╚═══════════════════════════════════════════════════════════════════════════╝"
echo ""

# =============================================================================
# STEP 1: Create a small smart contract for testing
# =============================================================================
log_section "STEP 1: Create Test Smart Contract"

cat > "$CONTRACT_FILE" << 'EOF'
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/**
 * @title SimpleVault
 * @dev A simple vault contract for testing CompliLedger verification
 * @notice This contract implements basic access control and security patterns
 */
contract SimpleVault is Ownable, Pausable, ReentrancyGuard {
    // State variables
    mapping(address => uint256) private balances;
    uint256 public totalDeposits;
    uint256 public constant MAX_DEPOSIT = 100 ether;

    // Events
    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event EmergencyWithdraw(address indexed owner, uint256 amount);

    // Errors
    error InsufficientBalance();
    error ExceedsMaxDeposit();
    error ZeroAmount();

    constructor() Ownable(msg.sender) {}

    /**
     * @dev Deposit ETH into the vault
     * @notice Implements reentrancy protection and pausable functionality
     */
    function deposit() external payable whenNotPaused nonReentrant {
        if (msg.value == 0) revert ZeroAmount();
        if (msg.value > MAX_DEPOSIT) revert ExceedsMaxDeposit();

        balances[msg.sender] += msg.value;
        totalDeposits += msg.value;

        emit Deposited(msg.sender, msg.value);
    }

    /**
     * @dev Withdraw ETH from the vault
     * @param amount The amount to withdraw
     */
    function withdraw(uint256 amount) external whenNotPaused nonReentrant {
        if (amount == 0) revert ZeroAmount();
        if (balances[msg.sender] < amount) revert InsufficientBalance();

        balances[msg.sender] -= amount;
        totalDeposits -= amount;

        (bool success, ) = msg.sender.call{value: amount}("");
        require(success, "Transfer failed");

        emit Withdrawn(msg.sender, amount);
    }

    /**
     * @dev Get balance of a user
     * @param user The address to check
     * @return The balance of the user
     */
    function getBalance(address user) external view returns (uint256) {
        return balances[user];
    }

    /**
     * @dev Pause the contract (owner only)
     */
    function pause() external onlyOwner {
        _pause();
    }

    /**
     * @dev Unpause the contract (owner only)
     */
    function unpause() external onlyOwner {
        _unpause();
    }

    /**
     * @dev Emergency withdraw all funds (owner only)
     */
    function emergencyWithdraw() external onlyOwner {
        uint256 balance = address(this).balance;
        totalDeposits = 0;

        (bool success, ) = owner().call{value: balance}("");
        require(success, "Emergency withdraw failed");

        emit EmergencyWithdraw(owner(), balance);
    }
}
EOF

log_success "Created test smart contract: $CONTRACT_FILE"
log_info "Contract size: $(wc -c < "$CONTRACT_FILE") bytes"

# =============================================================================
# STEP 2: Upload the artifact
# =============================================================================
log_section "STEP 2: Upload Artifact"

log_info "Uploading smart contract to /api/v1/artifacts/upload..."

UPLOAD_RESPONSE=$(curl -s -X POST \
    -F "file=@$CONTRACT_FILE" \
    -F "description=Test smart contract for auditor API testing" \
    "$BASE_URL/api/v1/artifacts/upload")

echo "Upload Response:"
echo "$UPLOAD_RESPONSE" | jq '.' 2>/dev/null || echo "$UPLOAD_RESPONSE"

# Extract artifact_id and artifact_hash
ARTIFACT_ID=$(echo "$UPLOAD_RESPONSE" | jq -r '.artifact_id // .id // empty')
ARTIFACT_HASH=$(echo "$UPLOAD_RESPONSE" | jq -r '.artifact_hash // .hash // empty')

if [ -z "$ARTIFACT_ID" ]; then
    log_fail "Failed to get artifact_id from upload response"
    echo "Full response: $UPLOAD_RESPONSE"
    exit 1
fi

log_success "Artifact uploaded successfully"
log_info "  Artifact ID: $ARTIFACT_ID"
log_info "  Artifact Hash: $ARTIFACT_HASH"

# Save for later use
echo "{\"artifact_id\": \"$ARTIFACT_ID\", \"artifact_hash\": \"$ARTIFACT_HASH\"}" > "$RESULTS_FILE"

# =============================================================================
# STEP 3: Get artifact details
# =============================================================================
log_section "STEP 3: Verify Artifact Upload"

test_endpoint "GET" "/api/v1/artifacts/$ARTIFACT_ID" \
    "Get artifact details by ID"

test_endpoint "GET" "/api/v1/artifacts/by-hash/$ARTIFACT_HASH" \
    "Get artifact details by hash"

test_endpoint "GET" "/api/v1/artifacts/" \
    "List all artifacts"

test_endpoint "GET" "/api/v1/artifacts/profiles" \
    "Get available compliance profiles"

# =============================================================================
# STEP 4: Run blockchain integration verification
# =============================================================================
log_section "STEP 4: Blockchain Integration Verification"

log_info "Starting blockchain integration verification..."
log_info "  POST /api/v1/verification/blockchain-integration/by-artifact/$ARTIFACT_ID"

VERIFICATION_RESPONSE=$(curl -s -X POST \
    -H "Content-Type: application/json" \
    -H "Accept: application/json" \
    -d '{"profile_id": "default", "baseline": "high", "skip_chain": false}' \
    "$BASE_URL/api/v1/verification/blockchain-integration/by-artifact/$ARTIFACT_ID")

echo "Verification Response:"
echo "$VERIFICATION_RESPONSE" | jq '.' 2>/dev/null || echo "$VERIFICATION_RESPONSE"

# Extract request_id if available
REQUEST_ID=$(echo "$VERIFICATION_RESPONSE" | jq -r '.request_id // .verification_id // empty')
VERIFICATION_STATUS=$(echo "$VERIFICATION_RESPONSE" | jq -r '.status // empty')

if [ -n "$REQUEST_ID" ]; then
    log_success "Blockchain integration started"
    log_info "  Request ID: $REQUEST_ID"
    log_info "  Status: $VERIFICATION_STATUS"
else
    log_warn "No request_id returned, verification may have completed synchronously"
fi

# Update results file
echo "{\"artifact_id\": \"$ARTIFACT_ID\", \"artifact_hash\": \"$ARTIFACT_HASH\", \"request_id\": \"$REQUEST_ID\"}" > "$RESULTS_FILE"

# Wait briefly for verification to initialize, then proceed
log_info "Waiting 5 seconds for verification to initialize..."
sleep 5

STATUS_RESPONSE=$(curl -s "$BASE_URL/api/v1/verification/summary/$ARTIFACT_HASH")
CURRENT_STATUS=$(echo "$STATUS_RESPONSE" | jq -r '.status // .overall_status // empty')
log_info "  Status after 5s: $CURRENT_STATUS"

if [ "$CURRENT_STATUS" = "completed" ] || [ "$CURRENT_STATUS" = "done" ] || [ "$CURRENT_STATUS" = "verified" ]; then
    log_success "Verification completed!"
else
    log_info "Verification still running, proceeding with available data..."
fi

# =============================================================================
# STEP 5: Test Verification Endpoints
# =============================================================================
log_section "STEP 5: Verification Endpoints"

test_endpoint "GET" "/api/v1/verification/status/$ARTIFACT_HASH" \
    "Get on-chain verification status"

test_endpoint "GET" "/api/v1/verification/reports/$ARTIFACT_HASH" \
    "List OSCAL report URLs"

test_endpoint "GET" "/api/v1/verification/summary/$ARTIFACT_HASH" \
    "Get verification summary"

if [ -n "$REQUEST_ID" ]; then
    test_endpoint "GET" "/api/v1/verification/$REQUEST_ID/status" \
        "Get verification request status"

    test_endpoint "GET" "/api/v1/verification/$REQUEST_ID/results" \
        "Get verification results"

    test_endpoint "GET" "/api/v1/verification/$REQUEST_ID/download" \
        "Get OSCAL document download links"
fi

test_endpoint "GET" "/api/v1/verification/scope-preview/by-artifact/$ARTIFACT_ID" \
    "Preview scoped control set"

test_endpoint "GET" "/api/v1/verification/auditor/dashboard/$ARTIFACT_HASH?prefer_gateway=https://gateway.pinata.cloud" \
    "Get auditor dashboard"

# =============================================================================
# STEP 6: Test Auditor-Specific Endpoints
# =============================================================================
log_section "STEP 6: Auditor-Specific Endpoints"

test_endpoint "GET" "/api/v1/auditor/status/$ARTIFACT_HASH" \
    "Auditor: On-chain status lookup"

test_endpoint "GET" "/api/v1/auditor/reports/$ARTIFACT_HASH" \
    "Auditor: List OSCAL report URLs"

test_endpoint "GET" "/api/v1/auditor/verify/$ARTIFACT_HASH" \
    "Auditor: Verify artifact on blockchain"

# Search endpoints
test_endpoint "GET" "/api/v1/auditor/search?artifact_hash=$ARTIFACT_HASH" \
    "Auditor: Search by artifact hash"

test_endpoint "GET" "/api/v1/auditor/search?from_date=$(date -v-7d +%Y-%m-%d 2>/dev/null || date -d '7 days ago' +%Y-%m-%d)&to_date=$(date +%Y-%m-%d)" \
    "Auditor: Search by date range"

# Attestations
log_info "Testing attestation submission..."
ATTESTATION_DATA=$(cat << EOF
{
    "artifact_hash": "$ARTIFACT_HASH",
    "auditor_id": "test-auditor-001",
    "statement": "Reviewed and verified for compliance testing",
    "evidence_url": "https://example.com/evidence/test-report.pdf",
    "status": "attested"
}
EOF
)

test_endpoint "POST" "/api/v1/auditor/attestations" \
    "Auditor: Submit attestation" \
    "$ATTESTATION_DATA"

test_endpoint "GET" "/api/v1/auditor/attestations/$ARTIFACT_HASH" \
    "Auditor: List attestations for artifact"

# OSCAL documents (if we have a verification_id)
if [ -n "$REQUEST_ID" ]; then
    test_endpoint "GET" "/api/v1/auditor/oscal/$REQUEST_ID" \
        "Auditor: Access OSCAL documents"
fi

# Audit trail (using a test company ID)
test_endpoint "GET" "/api/v1/auditor/audit-trail/test-company-001" \
    "Auditor: Export audit trail" \
    "" \
    "200"

# =============================================================================
# STEP 7: Test NFT Endpoints
# =============================================================================
log_section "STEP 7: NFT Certificate Endpoints"

# NFT Preview
NFT_PREVIEW_DATA=$(cat << EOF
{
    "artifact_hash": "$ARTIFACT_HASH",
    "auditor_address": "TESTAUDITORADDRESS1234567890123456789012345678901234567890",
    "subject_address": null,
    "soulbound": false,
    "prefer_gateway": "https://gateway.pinata.cloud"
}
EOF
)

test_endpoint "POST" "/api/v1/auditor/nft/preview" \
    "Auditor: NFT preview (build ARC-3 metadata)" \
    "$NFT_PREVIEW_DATA"

# Get metadata CID from preview response for build-txn
METADATA_CID=$(curl -s -X POST \
    -H "Content-Type: application/json" \
    -d "$NFT_PREVIEW_DATA" \
    "$BASE_URL/api/v1/auditor/nft/preview" | jq -r '.metadata_cid // empty')

if [ -n "$METADATA_CID" ]; then
    log_info "  Metadata CID: $METADATA_CID"

    # NFT Build Transaction
    NFT_BUILD_DATA=$(cat << EOF
{
    "artifact_hash": "$ARTIFACT_HASH",
    "auditor_address": "TESTAUDITORADDRESS1234567890123456789012345678901234567890",
    "metadata_cid": "$METADATA_CID",
    "prefer_gateway": "https://gateway.pinata.cloud"
}
EOF
)

    test_endpoint "POST" "/api/v1/auditor/nft/build-txn" \
        "Auditor: NFT build transaction" \
        "$NFT_BUILD_DATA"
fi

# Gateway endpoints
GATEWAY_BUILD_DATA=$(cat << EOF
{
    "artifact_hash": "$ARTIFACT_HASH",
    "auditor_address": "TESTAUDITORADDRESS1234567890123456789012345678901234567890"
}
EOF
)

test_endpoint "POST" "/api/v1/auditor/gateway/build" \
    "Auditor: Gateway build (minimal)" \
    "$GATEWAY_BUILD_DATA"

# NFT Evidence
test_endpoint "GET" "/api/v1/auditor/nft/evidence/$ARTIFACT_HASH" \
    "Auditor: List NFT evidence for artifact"

test_endpoint "GET" "/api/v1/auditor/nft/evidence/$ARTIFACT_HASH?include_onchain=true" \
    "Auditor: List NFT evidence with on-chain info"

# =============================================================================
# STEP 8: Test Controls Endpoints
# =============================================================================
log_section "STEP 8: Controls Endpoints"

test_endpoint "GET" "/api/v1/controls/families" \
    "Controls: Get control families"

test_endpoint "GET" "/api/v1/controls?limit=10" \
    "Controls: List controls (limit 10)"

test_endpoint "GET" "/api/v1/controls?family=AC&limit=5" \
    "Controls: List Access Control family"

test_endpoint "GET" "/api/v1/controls?q=authentication&limit=5" \
    "Controls: Search for authentication controls"

test_endpoint "GET" "/api/v1/controls/AC-1" \
    "Controls: Get AC-1 detail"

test_endpoint "GET" "/api/v1/controls/stats" \
    "Controls: Get catalog stats"

# Recommend controls
RECOMMEND_DATA=$(cat << EOF
{
    "artifact_text": "ERC20 token with role-based access control, pausable functionality, and reentrancy protection",
    "limit": 5
}
EOF
)

test_endpoint "POST" "/api/v1/controls/recommend" \
    "Controls: Recommend controls for artifact" \
    "$RECOMMEND_DATA"

# Analyze contract
ANALYZE_DATA=$(cat << EOF
{
    "contract_text": "$(cat $CONTRACT_FILE | head -50 | tr '\n' ' ' | sed 's/"/\\"/g')",
    "limit": 5
}
EOF
)

test_endpoint "POST" "/api/v1/controls/analyze-contract" \
    "Controls: Analyze contract text" \
    "$ANALYZE_DATA"

test_endpoint "GET" "/api/v1/controls/export" \
    "Controls: Export controls catalog"

# =============================================================================
# STEP 9: Test POA&M Endpoints
# =============================================================================
log_section "STEP 9: POA&M Endpoints"

POAM_DATA=$(cat << EOF
{
    "artifact_hash": "$ARTIFACT_HASH"
}
EOF
)

test_endpoint "POST" "/api/v1/verification/poam/fedramp" \
    "POA&M: Generate FedRAMP POA&M CSV" \
    "$POAM_DATA"

# =============================================================================
# STEP 10: Test IPFS Endpoints
# =============================================================================
log_section "STEP 10: IPFS Endpoints"

# Get a CID from the verification to test IPFS endpoints
VERIFIED_CID=$(curl -s "$BASE_URL/api/v1/verification/auditor/dashboard/$ARTIFACT_HASH" | jq -r '.oscal_cids.verified // .oscal_cids.bundle // empty')

if [ -n "$VERIFIED_CID" ]; then
    log_info "Using verified CID: $VERIFIED_CID"

    test_endpoint "GET" "/api/v1/ipfs/resolve/$VERIFIED_CID" \
        "IPFS: Resolve CID to gateway URLs"

    test_endpoint "GET" "/api/v1/ipfs/children/$VERIFIED_CID" \
        "IPFS: List children of directory CID"
else
    log_warn "No verified CID available, skipping IPFS tests"
fi

# Pin JSON test
PIN_JSON_DATA=$(cat << EOF
{
    "name": "test-pin-$(date +%s)",
    "artifact_hash": "$ARTIFACT_HASH",
    "data": {"test": true, "timestamp": "$(date -Iseconds)"}
}
EOF
)

test_endpoint "POST" "/api/v1/ipfs/pin-json" \
    "IPFS: Pin JSON to IPFS" \
    "$PIN_JSON_DATA"

# =============================================================================
# STEP 11: Test Chain Endpoints
# =============================================================================
log_section "STEP 11: Chain/Blockchain Endpoints"

# These require specific transaction IDs, so we'll test with expected 422 or actual data
test_endpoint "GET" "/api/v1/chain/registry/box-cid?artifact_hash=$ARTIFACT_HASH&app_id=744253114" \
    "Chain: Get registry box CID"

# =============================================================================
# STEP 12: Test OSCAL Portal Endpoints (New in pocoscal backend)
# =============================================================================
log_section "STEP 12: OSCAL Portal Endpoints"

test_endpoint "GET" "/api/oscal/status" \
    "OSCAL Portal: Health check"

test_endpoint "GET" "/api/oscal/artifacts" \
    "OSCAL Portal: List artifacts"

test_endpoint "GET" "/api/oscal/artifacts/$ARTIFACT_ID" \
    "OSCAL Portal: Get artifact by ID"

# Import OSCAL document
IMPORT_DATA=$(cat << EOF
{
    "oscal_json": {
        "component-definition": {
            "uuid": "test-$(date +%s)",
            "metadata": {"title": "Test Component", "version": "1.0.0"}
        }
    },
    "artifact_type": "component-definition",
    "title": "Test Import",
    "description": "Test import from API test script"
}
EOF
)

test_endpoint "POST" "/api/oscal/import" \
    "OSCAL Portal: Import artifact" \
    "$IMPORT_DATA"

# Validate OSCAL
VALIDATE_DATA=$(cat << EOF
{
    "oscal_json": {
        "component-definition": {
            "uuid": "test-uuid",
            "metadata": {"title": "Test", "version": "1.0"}
        }
    },
    "model_type": "component-definition"
}
EOF
)

test_endpoint "POST" "/api/oscal/validate" \
    "OSCAL Portal: Validate artifact" \
    "$VALIDATE_DATA"

# POA&M endpoints (OSCAL Portal version)
test_endpoint "GET" "/api/oscal/poam" \
    "OSCAL Portal: List POA&M items"

test_endpoint "GET" "/api/oscal/poam?artifact_id=$ARTIFACT_ID" \
    "OSCAL Portal: List POA&M by artifact"

# Create POA&M from finding
POAM_CREATE_DATA=$(cat << EOF
{
    "artifact_id": "$ARTIFACT_ID",
    "title": "Test POA&M Item",
    "description": "Created by API test script",
    "severity": "medium",
    "remediation_plan": "Test remediation plan"
}
EOF
)

test_endpoint "POST" "/api/oscal/poam/from-finding" \
    "OSCAL Portal: Create POA&M from finding" \
    "$POAM_CREATE_DATA"

# Export endpoints
test_endpoint "GET" "/api/oscal/export/$ARTIFACT_ID?format=json" \
    "OSCAL Portal: Export artifact as JSON"

test_endpoint "GET" "/api/oscal/history/$ARTIFACT_ID" \
    "OSCAL Portal: Get artifact history"

test_endpoint "GET" "/api/oscal/proofs/$ARTIFACT_ID" \
    "OSCAL Portal: Get blockchain proof"

# Share link
test_endpoint "POST" "/api/oscal/share/$ARTIFACT_ID?expiry_hours=24" \
    "OSCAL Portal: Generate share link"

# =============================================================================
# STEP 13: Test Control Evaluation Endpoints (New in pocoscal backend)
# =============================================================================
log_section "STEP 13: Control Evaluation Endpoints"

test_endpoint "GET" "/api/controls/catalog" \
    "Control Eval: Get control catalog"

test_endpoint "GET" "/api/controls/catalog?baseline=HIGH" \
    "Control Eval: Get HIGH baseline catalog"

test_endpoint "GET" "/api/controls/catalog?family=AC" \
    "Control Eval: Get AC family controls"

test_endpoint "GET" "/api/controls/catalog/summary" \
    "Control Eval: Get catalog summary"

test_endpoint "GET" "/api/controls/catalog/AC-2" \
    "Control Eval: Get AC-2 detail"

test_endpoint "GET" "/api/controls/families" \
    "Control Eval: Get control families"

# If we have an assessment ID, test evaluation endpoints
if [ -n "$REQUEST_ID" ]; then
    test_endpoint "POST" "/api/controls/evaluate/$REQUEST_ID?baseline=MODERATE" \
        "Control Eval: Evaluate assessment"

    test_endpoint "GET" "/api/controls/evaluation/$REQUEST_ID" \
        "Control Eval: Get evaluation results"

    test_endpoint "GET" "/api/controls/evaluation/$REQUEST_ID?group_by=status" \
        "Control Eval: Get results by status"

    test_endpoint "GET" "/api/controls/gap-analysis/$REQUEST_ID" \
        "Control Eval: Get gap analysis"

    test_endpoint "GET" "/api/controls/gap-analysis/$REQUEST_ID/by-family" \
        "Control Eval: Get gap by family"
fi

# =============================================================================
# STEP 14: Health Check
# =============================================================================
log_section "STEP 14: Health Check"

test_endpoint "GET" "/" \
    "Health check endpoint"

# =============================================================================
# TEST SUMMARY
# =============================================================================
log_section "TEST SUMMARY"

echo ""
echo "╔═══════════════════════════════════════════════════════════════════════════╗"
echo "║                           TEST RESULTS                                    ║"
echo "╠═══════════════════════════════════════════════════════════════════════════╣"
printf "║  %-20s %s\n" "Total Tests:" "$TOTAL"
printf "║  ${GREEN}%-20s %s${NC}\n" "Passed:" "$PASSED"
printf "║  ${RED}%-20s %s${NC}\n" "Failed:" "$FAILED"
echo "╠═══════════════════════════════════════════════════════════════════════════╣"
echo "║  Artifact ID:   $ARTIFACT_ID"
echo "║  Artifact Hash: $ARTIFACT_HASH"
if [ -n "$REQUEST_ID" ]; then
echo "║  Request ID:    $REQUEST_ID"
fi
echo "╠═══════════════════════════════════════════════════════════════════════════╣"
echo "║  Completed:     $(date)"
echo "║  Results saved: $OUTPUT_DIR"
echo "╚═══════════════════════════════════════════════════════════════════════════╝"
echo ""

# Generate summary report
SUCCESS_RATE=$(echo "scale=1; ($PASSED * 100) / $TOTAL" | bc 2>/dev/null || echo "N/A")

SUMMARY_FILE="$OUTPUT_DIR/000_SUMMARY.json"
cat > "$SUMMARY_FILE" << EOF
{
  "test_run": {
    "timestamp": "$TIMESTAMP",
    "base_url": "$BASE_URL",
    "completed_at": "$(date -Iseconds)"
  },
  "summary": {
    "total": $TOTAL,
    "passed": $PASSED,
    "failed": $FAILED,
    "success_rate": "${SUCCESS_RATE}%"
  },
  "artifact": {
    "id": "$ARTIFACT_ID",
    "hash": "$ARTIFACT_HASH",
    "request_id": "${REQUEST_ID:-null}"
  }
}
EOF

log_info "Summary report saved to: $SUMMARY_FILE"

# Generate complete report by merging all individual responses
COMPLETE_REPORT="$OUTPUT_DIR/000_COMPLETE_REPORT.json"
{
    echo "{"
    echo "  \"test_run\": {"
    echo "    \"timestamp\": \"$TIMESTAMP\","
    echo "    \"base_url\": \"$BASE_URL\","
    echo "    \"completed_at\": \"$(date -Iseconds)\""
    echo "  },"
    echo "  \"summary\": {"
    echo "    \"total\": $TOTAL,"
    echo "    \"passed\": $PASSED,"
    echo "    \"failed\": $FAILED,"
    echo "    \"success_rate\": \"${SUCCESS_RATE}%\""
    echo "  },"
    echo "  \"artifact\": {"
    echo "    \"id\": \"$ARTIFACT_ID\","
    echo "    \"hash\": \"$ARTIFACT_HASH\","
    echo "    \"request_id\": \"${REQUEST_ID:-null}\""
    echo "  },"
    echo "  \"tests\": ["

    # Merge all test response files
    first=true
    for f in "$OUTPUT_DIR"/[0-9][0-9][0-9]_*.json; do
        if [ -f "$f" ] && [ "$(basename "$f")" != "000_SUMMARY.json" ] && [ "$(basename "$f")" != "000_COMPLETE_REPORT.json" ]; then
            if [ "$first" = true ]; then
                first=false
            else
                echo ","
            fi
            cat "$f"
        fi
    done

    echo ""
    echo "  ]"
    echo "}"
} > "$COMPLETE_REPORT"

log_info "Complete report saved to: $COMPLETE_REPORT"

echo ""
echo -e "${BLUE}All responses saved to: $OUTPUT_DIR${NC}"
echo ""

# Exit with appropriate code
if [ $FAILED -gt 0 ]; then
    exit 1
else
    exit 0
fi
