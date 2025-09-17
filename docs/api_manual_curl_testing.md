# Manual API Testing (cURL)

This guide provides step-by-step instructions for manually testing the CompliLedger API using cURL commands. It uses your in-repo sample SBOMs and covers all active endpoints.

## Sample Files Used

- `compliledger/tests/sampli_sbom.json`
- `compliledger/tests/another_sbom.json`

## Active Endpoints Covered

- `POST /api/v1/artifacts/upload`
- `GET /api/v1/artifacts/{artifact_id}`
- `POST /api/v1/verification/blockchain-integration/by-artifact/{artifact_id}`
- `GET /api/v1/verification/summary/{artifact_hash}`
- `GET /api/v1/verification/reports/{artifact_hash}`
- `GET /api/v1/verification/status/{artifact_hash}`

## Prerequisites

- **jq**: Required for extracting JSON fields into environment variables
  ```bash
  # Install jq (if not already installed)
  # Ubuntu/Debian: sudo apt-get install jq
  # macOS: brew install jq
  # Windows: Download from https://stedolan.github.io/jq/
  ```

## Environment Variables Setup

Run these commands from your repository root directory:

```bash
# Base configuration
BASE_URL="https://poc-production-4050.up.railway.app"
PROFILE_ID="default"           # verification profile id
PREFER_GATEWAY="https://gateway.pinata.cloud"

# Optional chain info (for reference)
REGISTRY_APP_ID=744263858
ALGOD_URL="https://testnet-api.algonode.cloud"
INDEXER_URL="https://testnet-idx.algonode.cloud"

# SBOM file paths (relative to repository root)
SBOM_A="compliledger/tests/sampli_sbom.json"
SBOM_B="compliledger/tests/another_sbom.json"
```

## Important Notes

- The verification start endpoint expects a **raw JSON string body**, e.g., `"default"` (including quotes)
- All commands should be run from the repository root directory
- Environment variables are used to chain responses between requests
- Responses are saved to `/tmp/` files for variable extraction

---

## Flow A: Testing with sampli_sbom.json

### Step 1: Upload Artifact (SBOM A)

```bash
curl -sS -X POST "$BASE_URL/api/v1/artifacts/upload" \
  -H "Accept: application/json" \
  -F "file=@$SBOM_A;type=application/json" \
  -F "description=Manual curl test (sampli_sbom.json)" | tee /tmp/upload_a.json

export ARTIFACT_ID_A=$(jq -r '.artifact_id' /tmp/upload_a.json)
export ARTIFACT_HASH_A=$(jq -r '.artifact_hash' /tmp/upload_a.json)
echo "ARTIFACT_ID_A=$ARTIFACT_ID_A"
echo "ARTIFACT_HASH_A=$ARTIFACT_HASH_A"
```

**Expected Response:**
```json
{
  "artifact_id": "380ea909-a4ab-4d41-8c0e-1b3d1f3059ad",
  "artifact_hash": "f875b34d91bb7b185f3795a2a1751a7c8402a7bfaf3fe8b23eafae8ef9381fd9",
  "type": "smart_contract",
  "status": "parsed",
  "filename": "JP.json",
  "dependencies_count": 0
}
```

### Step 2: Fetch Artifact Details

```bash
curl -sS -X GET "$BASE_URL/api/v1/artifacts/$ARTIFACT_ID_A" \
  -H "Accept: application/json"
```

**Expected Response:**
```json
{
  "type": "smart_contract",
  "language": "unknown",
  "name": "UnnamedContract",
  "code_size": 275,
  "functions": [],
  "imports": [],
  "id": "380ea909-a4ab-4d41-8c0e-1b3d1f3059ad",
  "hash": "f875b34d91bb7b185f3795a2a1751a7c8402a7bfaf3fe8b23eafae8ef9381fd9",
  "filename": "JP.json",
  "description": "Colab SBOM upload test",
  "dependencies": []
}
```

### Step 3: Start Verification (by Artifact)

⚠️ **Important**: Body must be a raw JSON string (`"default"`).

```bash
curl -sS -X POST "$BASE_URL/api/v1/verification/blockchain-integration/by-artifact/$ARTIFACT_ID_A" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  --data-raw "\"$PROFILE_ID\"" | tee /tmp/start_a.json

export REQUEST_ID_A=$(jq -r '.request_id' /tmp/start_a.json)
echo "REQUEST_ID_A=$REQUEST_ID_A"
```

**Expected Response:**
```json
{
  "request_id": "01913f39-1dc7-4636-b44b-543a5b5da847",
  "status": "success",
  "artifact_id": "380ea909-a4ab-4d41-8c0e-1b3d1f3059ad",
  "artifact_hash": "f875b34d91bb7b185f3795a2a1751a7c8402a7bfaf3fe8b23eafae8ef9381fd9",
  "profile_id": "default",
  "oscal_cid": "QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF",
  "oscal_url": "https://gateway.pinata.cloud/ipfs/QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF",
  "oscal_bundle_cid": "QmeNBvC7KqnY78pgDnjdoiZWmhmzyfyfXk7nyLNUT1VtDT",
  "oscal_bundle_url": "https://gateway.pinata.cloud/ipfs/QmeNBvC7KqnY78pgDnjdoiZWmhmzyfyfXk7nyLNUT1VtDT",
  "registry_app_id": 744263858,
  "oracle_app_id": 744263859,
  "registry_tx_id": null,
  "registry_tx_url": null,
  "oracle_tx_id": null,
  "oracle_tx_url": null,
  "compliance_score": 0,
  "message": "Artifact successfully processed through blockchain integration"
}
```

### Step 4: Poll Verification Summary

```bash
curl -sS -X GET "$BASE_URL/api/v1/verification/summary/$ARTIFACT_HASH_A" \
  -H "Accept: application/json"
```

**Expected Response:**
```json
{
  "artifact_hash": "f875b34d91bb7b185f3795a2a1751a7c8402a7bfaf3fe8b23eafae8ef9381fd9",
  "request_id": "01913f39-1dc7-4636-b44b-543a5b5da847",
  "overall_status": "completed",
  "steps": [
    {
      "name": "ai_analysis",
      "status": "done",
      "score": 0,
      "controls_passed": 0,
      "controls_failed": 0
    },
    {
      "name": "oscal_generation",
      "status": "done",
      "initial_oscal_cid": "QmPfwWGPUDHSgeNBeXYCHDwasxQQXsPT7E3S2FP819feZi",
      "verified_oscal_cid": "QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF",
      "initial_oscal_url": "https://gateway.pinata.cloud/ipfs/QmPfwWGPUDHSgeNBeXYCHDwasxQQXsPT7E3S2FP819feZi",
      "verified_oscal_url": "https://gateway.pinata.cloud/ipfs/QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF"
    },
    {
      "name": "ipfs_pinning",
      "status": "done",
      "children": []
    },
    {
      "name": "registry_update",
      "status": "pending",
      "registry_tx_id": null,
      "registry_tx_url": null
    },
    {
      "name": "oracle_submit",
      "status": "pending",
      "oracle_tx_id": null,
      "oracle_tx_url": null
    }
  ],
  "ai": {
    "score": 0,
    "controls_passed": 0,
    "controls_failed": 0
  },
  "oscal": {
    "initial_cid": "QmPfwWGPUDHSgeNBeXYCHDwasxQQXsPT7E3S2FP819feZi",
    "initial_url": "https://gateway.pinata.cloud/ipfs/QmPfwWGPUDHSgeNBeXYCHDwasxQQXsPT7E3S2FP819feZi",
    "verified_cid": "QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF",
    "verified_url": "https://gateway.pinata.cloud/ipfs/QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF",
    "bundle_cid": "QmeNBvC7KqnY78pgDnjdoiZWmhmzyfyfXk7nyLNUT1VtDT",
    "bundle_url": "https://gateway.pinata.cloud/ipfs/QmeNBvC7KqnY78pgDnjdoiZWmhmzyfyfXk7nyLNUT1VtDT",
    "children": []
  },
  "chain": {
    "registry_app_id": 744263858,
    "oracle_app_id": 744263859,
    "registry_tx_id": null,
    "registry_tx_url": null,
    "oracle_tx_id": null,
    "oracle_tx_url": null,
    "onchain_status": null
  },
  "updated_at": "2025-09-15T10:12:14.073911"
}
```

### Step 5: Fetch OSCAL Report Links

```bash
curl -sS -X GET "$BASE_URL/api/v1/verification/reports/$ARTIFACT_HASH_A" \
  -H "Accept: application/json"
```

**Expected Response:**
```json
{
  "artifact_hash": "f875b34d91bb7b185f3795a2a1751a7c8402a7bfaf3fe8b23eafae8ef9381fd9",
  "bundle": {
    "directory_cid": "QmeNBvC7KqnY78pgDnjdoiZWmhmzyfyfXk7nyLNUT1VtDT",
    "directory_url": "https://gateway.pinata.cloud/ipfs/QmeNBvC7KqnY78pgDnjdoiZWmhmzyfyfXk7nyLNUT1VtDT",
    "component_definition": "https://gateway.pinata.cloud/ipfs/QmeNBvC7KqnY78pgDnjdoiZWmhmzyfyfXk7nyLNUT1VtDT/component-definition.json",
    "assessment_plan": "https://gateway.pinata.cloud/ipfs/QmeNBvC7KqnY78pgDnjdoiZWmhmzyfyfXk7nyLNUT1VtDT/assessment-plan.json",
    "assessment_results": "https://gateway.pinata.cloud/ipfs/QmeNBvC7KqnY78pgDnjdoiZWmhmzyfyfXk7nyLNUT1VtDT/assessment-results.json",
    "poam": "https://gateway.pinata.cloud/ipfs/QmeNBvC7KqnY78pgDnjdoiZWmhmzyfyfXk7nyLNUT1VtDT/poam.json"
  },
  "verified": {
    "directory_cid": "QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF",
    "directory_url": "https://gateway.pinata.cloud/ipfs/QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF",
    "component_definition": "https://gateway.pinata.cloud/ipfs/QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF/component-definition.json",
    "assessment_plan": "https://gateway.pinata.cloud/ipfs/QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF/assessment-plan.json",
    "assessment_results": "https://gateway.pinata.cloud/ipfs/QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF/assessment-results.json",
    "poam": "https://gateway.pinata.cloud/ipfs/QmYMaQoiZLC2w8n69dTPXALguD9qyPczrVhjaJGwhBfudF/poam.json"
  },
  "initial": {
    "directory_cid": "QmPfwWGPUDHSgeNBeXYCHDwasxQQXsPT7E3S2FP819feZi",
    "directory_url": "https://gateway.pinata.cloud/ipfs/QmPfwWGPUDHSgeNBeXYCHDwasxQQXsPT7E3S2FP819feZi",
    "component_definition": "https://gateway.pinata.cloud/ipfs/QmPfwWGPUDHSgeNBeXYCHDwasxQQXsPT7E3S2FP819feZi/component-definition.json",
    "assessment_plan": "https://gateway.pinata.cloud/ipfs/QmPfwWGPUDHSgeNBeXYCHDwasxQQXsPT7E3S2FP819feZi/assessment-plan.json",
    "assessment_results": "https://gateway.pinata.cloud/ipfs/QmPfwWGPUDHSgeNBeXYCHDwasxQQXsPT7E3S2FP819feZi/assessment-results.json",
    "poam": "https://gateway.pinata.cloud/ipfs/QmPfwWGPUDHSgeNBeXYCHDwasxQQXsPT7E3S2FP819feZi/poam.json"
  }
}
```

### Step 6: Check On-chain Status (by Artifact Hash)

```bash
curl -sS -X GET "$BASE_URL/api/v1/verification/status/$ARTIFACT_HASH_A" \
  -H "Accept: application/json"
```

**Expected Response:**
```json
{
  "artifact_hash": "f875b34d91bb7b185f3795a2a1751a7c8402a7bfaf3fe8b23eafae8ef9381fd9",
  "registry_app_id": 744263858,
  "status_code": 1,
  "status": "Verified"
}
```

---

## Flow B: Testing with another_sbom.json

Repeat the same steps for SBOM B (all variables carry the `_B` suffix for distinction).

### Step 1: Upload Artifact (SBOM B)

```bash
curl -sS -X POST "$BASE_URL/api/v1/artifacts/upload" \
  -H "Accept: application/json" \
  -F "file=@$SBOM_B;type=application/json" \
  -F "description=Manual curl test (another_sbom.json)" | tee /tmp/upload_b.json

export ARTIFACT_ID_B=$(jq -r '.artifact_id' /tmp/upload_b.json)
export ARTIFACT_HASH_B=$(jq -r '.artifact_hash' /tmp/upload_b.json)
echo "ARTIFACT_ID_B=$ARTIFACT_ID_B"
echo "ARTIFACT_HASH_B=$ARTIFACT_HASH_B"
```

### Step 2: Fetch Artifact Details

```bash
curl -sS -X GET "$BASE_URL/api/v1/artifacts/$ARTIFACT_ID_B" \
  -H "Accept: application/json"
```

### Step 3: Start Verification

```bash
curl -sS -X POST "$BASE_URL/api/v1/verification/blockchain-integration/by-artifact/$ARTIFACT_ID_B" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  --data-raw "\"$PROFILE_ID\"" | tee /tmp/start_b.json

export REQUEST_ID_B=$(jq -r '.request_id' /tmp/start_b.json)
echo "REQUEST_ID_B=$REQUEST_ID_B"
```

### Step 4: Poll Verification Summary

```bash
curl -sS -X GET "$BASE_URL/api/v1/verification/summary/$ARTIFACT_HASH_B" \
  -H "Accept: application/json"
```

### Step 5: Fetch OSCAL Report Links

```bash
curl -sS -X GET "$BASE_URL/api/v1/verification/reports/$ARTIFACT_HASH_B" \
  -H "Accept: application/json"
```

### Step 6: Check On-chain Status

```bash
curl -sS -X GET "$BASE_URL/api/v1/verification/status/$ARTIFACT_HASH_B" \
  -H "Accept: application/json"
```

---

## Troubleshooting

### Common Issues

1. **File not found errors**: Ensure you're running commands from the repository root directory
2. **jq command not found**: Install jq using your package manager
3. **Environment variables not set**: Check that all required variables are exported
4. **JSON parsing errors**: Verify the raw JSON string format for verification start requests

### Verification Steps

- Check that both SBOM files exist in the specified paths
- Verify the BASE_URL is accessible
- Ensure environment variables are properly set before running subsequent commands
- Monitor the verification summary endpoint for status updates

### Expected Workflow

1. Upload artifact → Get artifact_id and artifact_hash
2. Fetch artifact details → Verify upload success
3. Start verification → Get request_id and OSCAL links
4. Poll summary → Monitor verification progress
5. Fetch reports → Access OSCAL compliance reports
6. Check status → Verify blockchain registration

Each step depends on the previous step's output, so ensure each command completes successfully before proceeding.