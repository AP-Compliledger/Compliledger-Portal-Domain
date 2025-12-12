#!/usr/bin/env node
/**
 * =============================================================================
 * CompliLedger Auditor API Test Script (Node.js)
 * =============================================================================
 *
 * This script tests all Auditor-related API endpoints by:
 * 1. Uploading a small smart contract artifact
 * 2. Running blockchain integration verification
 * 3. Testing all auditor endpoints with the resulting artifact hash
 *
 * Usage: node scripts/test-auditor-api.mjs [BASE_URL]
 * Default BASE_URL: https://speedrun-lockin-production.up.railway.app
 * =============================================================================
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configuration
const BASE_URL = process.argv[2] || 'https://pocoscal-production.up.railway.app';

// Output directory for responses
const TIMESTAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUTPUT_DIR = path.join(__dirname, '..', 'test-results', `auditor-api-test-${TIMESTAMP}`);

// Create output directory
if (!fs.existsSync(OUTPUT_DIR)) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

// All responses collector for final report
const allResponses = [];

// Test counters
let passed = 0;
let failed = 0;
let total = 0;

// Colors
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
};

// Helper functions
const log = {
  info: (msg) => console.log(`${colors.blue}[INFO]${colors.reset} ${msg}`),
  success: (msg) => { console.log(`${colors.green}[PASS]${colors.reset} ${msg}`); passed++; total++; },
  fail: (msg) => { console.log(`${colors.red}[FAIL]${colors.reset} ${msg}`); failed++; total++; },
  warn: (msg) => console.log(`${colors.yellow}[WARN]${colors.reset} ${msg}`),
  section: (msg) => {
    console.log(`\n${colors.yellow}${'━'.repeat(76)}${colors.reset}`);
    console.log(`${colors.yellow}  ${msg}${colors.reset}`);
    console.log(`${colors.yellow}${'━'.repeat(76)}${colors.reset}\n`);
  },
};

// Sleep helper
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Save response to file
function saveResponse(testName, endpoint, method, status, data, success) {
  const safeName = testName.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
  const filename = `${String(total + 1).padStart(3, '0')}_${safeName}.json`;
  const filepath = path.join(OUTPUT_DIR, filename);

  const responseData = {
    test_number: total + 1,
    test_name: testName,
    endpoint,
    method,
    status,
    success,
    timestamp: new Date().toISOString(),
    response: data,
  };

  fs.writeFileSync(filepath, JSON.stringify(responseData, null, 2));
  allResponses.push(responseData);

  return filepath;
}

// Test a single endpoint
async function testEndpoint(method, endpoint, description, data = null, expectedStatus = 200) {
  log.info(`Testing: ${description}`);
  log.info(`  ${method} ${endpoint}`);

  try {
    const options = {
      method,
      headers: {
        'Accept': 'application/json',
      },
    };

    if (data && method !== 'GET') {
      if (data instanceof FormData) {
        options.body = data;
      } else {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(data);
      }
    }

    const response = await fetch(`${BASE_URL}${endpoint}`, options);
    const responseText = await response.text();
    let responseJson;

    try {
      responseJson = JSON.parse(responseText);
    } catch {
      responseJson = { raw: responseText.substring(0, 500) };
    }

    const success = response.status === expectedStatus || (expectedStatus === 200 && response.status < 300);

    // Save response to file
    const savedFile = saveResponse(description, endpoint, method, response.status, responseJson, success);

    if (success) {
      log.success(`${description} (HTTP ${response.status})`);
      console.log('  Response preview:');
      console.log('  ' + JSON.stringify(responseJson, null, 2).split('\n').slice(0, 15).join('\n  '));
      if (JSON.stringify(responseJson).length > 500) console.log('  ...(truncated)');
      console.log(`  ${colors.cyan}Saved to: ${path.basename(savedFile)}${colors.reset}`);
      console.log('');
      return { success: true, data: responseJson, status: response.status };
    } else {
      log.fail(`${description} (Expected HTTP ${expectedStatus}, got HTTP ${response.status})`);
      console.log('  Error response:');
      console.log('  ' + JSON.stringify(responseJson, null, 2).substring(0, 500));
      console.log(`  ${colors.cyan}Saved to: ${path.basename(savedFile)}${colors.reset}`);
      console.log('');
      return { success: false, data: responseJson, status: response.status };
    }
  } catch (error) {
    log.fail(`${description} (Error: ${error.message})`);
    saveResponse(description, endpoint, method, 0, { error: error.message }, false);
    return { success: false, error: error.message };
  }
}

// Upload file helper
async function uploadFile(filePath, description = '') {
  const formData = new FormData();
  const fileContent = fs.readFileSync(filePath);
  const blob = new Blob([fileContent], { type: 'text/plain' });
  formData.append('file', blob, path.basename(filePath));
  if (description) {
    formData.append('description', description);
  }

  const response = await fetch(`${BASE_URL}/api/v1/artifacts/upload`, {
    method: 'POST',
    body: formData,
  });

  return response.json();
}

// =============================================================================
// MAIN TEST SCRIPT
// =============================================================================

async function runTests() {
  console.log('');
  console.log('╔═══════════════════════════════════════════════════════════════════════════╗');
  console.log('║           CompliLedger Auditor API Test Suite (Node.js)                   ║');
  console.log('╠═══════════════════════════════════════════════════════════════════════════╣');
  console.log(`║  Base URL: ${BASE_URL}`);
  console.log(`║  Started:  ${new Date().toISOString()}`);
  console.log('╚═══════════════════════════════════════════════════════════════════════════╝');
  console.log('');

  // =============================================================================
  // STEP 1: Create a small smart contract for testing
  // =============================================================================
  log.section('STEP 1: Create Test Smart Contract');

  const contractCode = `// SPDX-License-Identifier: MIT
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
     */
    function getBalance(address user) external view returns (uint256) {
        return balances[user];
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    function emergencyWithdraw() external onlyOwner {
        uint256 balance = address(this).balance;
        totalDeposits = 0;
        (bool success, ) = owner().call{value: balance}("");
        require(success, "Emergency withdraw failed");
        emit EmergencyWithdraw(owner(), balance);
    }
}`;

  const tempFile = path.join(__dirname, 'TestContract.sol');
  fs.writeFileSync(tempFile, contractCode);
  log.success(`Created test smart contract: ${tempFile}`);
  log.info(`Contract size: ${contractCode.length} bytes`);

  // =============================================================================
  // STEP 2: Upload the artifact
  // =============================================================================
  log.section('STEP 2: Upload Artifact');

  log.info('Uploading smart contract to /api/v1/artifacts/upload...');

  const formData = new FormData();
  const blob = new Blob([contractCode], { type: 'text/plain' });
  formData.append('file', blob, 'TestContract.sol');
  formData.append('description', 'Test smart contract for auditor API testing');

  let uploadResponse;
  try {
    const response = await fetch(`${BASE_URL}/api/v1/artifacts/upload`, {
      method: 'POST',
      body: formData,
    });
    uploadResponse = await response.json();
    console.log('Upload Response:');
    console.log(JSON.stringify(uploadResponse, null, 2));
  } catch (error) {
    log.fail(`Upload failed: ${error.message}`);
    fs.unlinkSync(tempFile);
    process.exit(1);
  }

  const ARTIFACT_ID = uploadResponse.artifact_id || uploadResponse.id;
  const ARTIFACT_HASH = uploadResponse.artifact_hash || uploadResponse.hash;

  if (!ARTIFACT_ID) {
    log.fail('Failed to get artifact_id from upload response');
    fs.unlinkSync(tempFile);
    process.exit(1);
  }

  log.success('Artifact uploaded successfully');
  log.info(`  Artifact ID: ${ARTIFACT_ID}`);
  log.info(`  Artifact Hash: ${ARTIFACT_HASH}`);

  // Cleanup temp file
  fs.unlinkSync(tempFile);

  // =============================================================================
  // STEP 3: Get artifact details
  // =============================================================================
  log.section('STEP 3: Verify Artifact Upload');

  await testEndpoint('GET', `/api/v1/artifacts/${ARTIFACT_ID}`, 'Get artifact details by ID');
  await testEndpoint('GET', `/api/v1/artifacts/by-hash/${ARTIFACT_HASH}`, 'Get artifact details by hash');
  await testEndpoint('GET', '/api/v1/artifacts/', 'List all artifacts');
  await testEndpoint('GET', '/api/v1/artifacts/profiles', 'Get available compliance profiles');

  // =============================================================================
  // STEP 4: Run blockchain integration verification
  // =============================================================================
  log.section('STEP 4: Blockchain Integration Verification');

  log.info('Starting blockchain integration verification...');
  log.info(`  POST /api/v1/verification/blockchain-integration/by-artifact/${ARTIFACT_ID}`);

  const verificationResult = await testEndpoint(
    'POST',
    `/api/v1/verification/blockchain-integration/by-artifact/${ARTIFACT_ID}`,
    'Blockchain integration verification',
    { profile_id: 'default', baseline: 'high', skip_chain: false }
  );

  const REQUEST_ID = verificationResult.data?.request_id || verificationResult.data?.verification_id;

  if (REQUEST_ID) {
    log.info(`  Request ID: ${REQUEST_ID}`);
  }

  // Wait briefly for verification to start, then proceed (don't wait for completion)
  log.info('Waiting 5 seconds for verification to initialize...');
  await sleep(5000);

  try {
    const statusResponse = await fetch(`${BASE_URL}/api/v1/verification/summary/${ARTIFACT_HASH}`);
    const statusData = await statusResponse.json();
    const currentStatus = statusData.status || statusData.overall_status;
    log.info(`  Status after 5s: ${currentStatus}`);

    if (['completed', 'done', 'verified'].includes(currentStatus)) {
      log.success('Verification completed!');
    } else {
      log.info('Verification still running, proceeding with available data...');
    }
  } catch (error) {
    log.warn(`Status check error: ${error.message}, proceeding anyway...`);
  }

  // =============================================================================
  // STEP 5: Test Verification Endpoints
  // =============================================================================
  log.section('STEP 5: Verification Endpoints');

  await testEndpoint('GET', `/api/v1/verification/status/${ARTIFACT_HASH}`, 'Get on-chain verification status');
  await testEndpoint('GET', `/api/v1/verification/reports/${ARTIFACT_HASH}`, 'List OSCAL report URLs');
  await testEndpoint('GET', `/api/v1/verification/summary/${ARTIFACT_HASH}`, 'Get verification summary');

  if (REQUEST_ID) {
    await testEndpoint('GET', `/api/v1/verification/${REQUEST_ID}/status`, 'Get verification request status');
    await testEndpoint('GET', `/api/v1/verification/${REQUEST_ID}/results`, 'Get verification results');
    await testEndpoint('GET', `/api/v1/verification/${REQUEST_ID}/download`, 'Get OSCAL document download links');
  }

  await testEndpoint('GET', `/api/v1/verification/scope-preview/by-artifact/${ARTIFACT_ID}`, 'Preview scoped control set');
  await testEndpoint('GET', `/api/v1/verification/auditor/dashboard/${ARTIFACT_HASH}?prefer_gateway=https://gateway.pinata.cloud`, 'Get auditor dashboard');

  // =============================================================================
  // STEP 6: Test Auditor-Specific Endpoints
  // =============================================================================
  log.section('STEP 6: Auditor-Specific Endpoints');

  await testEndpoint('GET', `/api/v1/auditor/status/${ARTIFACT_HASH}`, 'Auditor: On-chain status lookup');
  await testEndpoint('GET', `/api/v1/auditor/reports/${ARTIFACT_HASH}`, 'Auditor: List OSCAL report URLs');
  await testEndpoint('GET', `/api/v1/auditor/verify/${ARTIFACT_HASH}`, 'Auditor: Verify artifact on blockchain');

  // Search endpoints
  await testEndpoint('GET', `/api/v1/auditor/search?artifact_hash=${ARTIFACT_HASH}`, 'Auditor: Search by artifact hash');

  const fromDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const toDate = new Date().toISOString().split('T')[0];
  await testEndpoint('GET', `/api/v1/auditor/search?from_date=${fromDate}&to_date=${toDate}`, 'Auditor: Search by date range');

  // Attestations
  await testEndpoint('POST', '/api/v1/auditor/attestations', 'Auditor: Submit attestation', {
    artifact_hash: ARTIFACT_HASH,
    auditor_id: 'test-auditor-001',
    statement: 'Reviewed and verified for compliance testing',
    evidence_url: 'https://example.com/evidence/test-report.pdf',
    status: 'attested',
  });

  await testEndpoint('GET', `/api/v1/auditor/attestations/${ARTIFACT_HASH}`, 'Auditor: List attestations for artifact');

  if (REQUEST_ID) {
    await testEndpoint('GET', `/api/v1/auditor/oscal/${REQUEST_ID}`, 'Auditor: Access OSCAL documents');
  }

  await testEndpoint('GET', '/api/v1/auditor/audit-trail/test-company-001', 'Auditor: Export audit trail');

  // =============================================================================
  // STEP 7: Test NFT Endpoints
  // =============================================================================
  log.section('STEP 7: NFT Certificate Endpoints');

  const nftPreviewData = {
    artifact_hash: ARTIFACT_HASH,
    auditor_address: 'TESTAUDITORADDRESS1234567890123456789012345678901234567890',
    subject_address: null,
    soulbound: false,
    prefer_gateway: 'https://gateway.pinata.cloud',
  };

  const previewResult = await testEndpoint('POST', '/api/v1/auditor/nft/preview', 'Auditor: NFT preview (build ARC-3 metadata)', nftPreviewData);

  if (previewResult.data?.metadata_cid) {
    const metadataCid = previewResult.data.metadata_cid;
    log.info(`  Metadata CID: ${metadataCid}`);

    await testEndpoint('POST', '/api/v1/auditor/nft/build-txn', 'Auditor: NFT build transaction', {
      artifact_hash: ARTIFACT_HASH,
      auditor_address: 'TESTAUDITORADDRESS1234567890123456789012345678901234567890',
      metadata_cid: metadataCid,
      prefer_gateway: 'https://gateway.pinata.cloud',
    });
  }

  await testEndpoint('POST', '/api/v1/auditor/gateway/build', 'Auditor: Gateway build (minimal)', {
    artifact_hash: ARTIFACT_HASH,
    auditor_address: 'TESTAUDITORADDRESS1234567890123456789012345678901234567890',
  });

  await testEndpoint('GET', `/api/v1/auditor/nft/evidence/${ARTIFACT_HASH}`, 'Auditor: List NFT evidence for artifact');
  await testEndpoint('GET', `/api/v1/auditor/nft/evidence/${ARTIFACT_HASH}?include_onchain=true`, 'Auditor: List NFT evidence with on-chain info');

  // =============================================================================
  // STEP 8: Test Controls Endpoints
  // =============================================================================
  log.section('STEP 8: Controls Endpoints');

  await testEndpoint('GET', '/api/v1/controls/families', 'Controls: Get control families');
  await testEndpoint('GET', '/api/v1/controls?limit=10', 'Controls: List controls (limit 10)');
  await testEndpoint('GET', '/api/v1/controls?family=AC&limit=5', 'Controls: List Access Control family');
  await testEndpoint('GET', '/api/v1/controls?q=authentication&limit=5', 'Controls: Search for authentication controls');
  await testEndpoint('GET', '/api/v1/controls/AC-1', 'Controls: Get AC-1 detail');
  await testEndpoint('GET', '/api/v1/controls/stats', 'Controls: Get catalog stats');

  await testEndpoint('POST', '/api/v1/controls/recommend', 'Controls: Recommend controls for artifact', {
    artifact_text: 'ERC20 token with role-based access control, pausable functionality, and reentrancy protection',
    limit: 5,
  });

  await testEndpoint('POST', '/api/v1/controls/analyze-contract', 'Controls: Analyze contract text', {
    contract_text: contractCode.substring(0, 1000),
    limit: 5,
  });

  await testEndpoint('GET', '/api/v1/controls/export', 'Controls: Export controls catalog');

  // =============================================================================
  // STEP 9: Test POA&M Endpoints
  // =============================================================================
  log.section('STEP 9: POA&M Endpoints');

  await testEndpoint('POST', '/api/v1/verification/poam/fedramp', 'POA&M: Generate FedRAMP POA&M CSV', {
    artifact_hash: ARTIFACT_HASH,
  });

  // =============================================================================
  // STEP 10: Test IPFS Endpoints
  // =============================================================================
  log.section('STEP 10: IPFS Endpoints');

  try {
    const dashboardResponse = await fetch(`${BASE_URL}/api/v1/verification/auditor/dashboard/${ARTIFACT_HASH}`);
    const dashboardData = await dashboardResponse.json();
    const verifiedCid = dashboardData?.oscal_cids?.verified || dashboardData?.oscal_cids?.bundle;

    if (verifiedCid) {
      log.info(`Using verified CID: ${verifiedCid}`);
      await testEndpoint('GET', `/api/v1/ipfs/resolve/${verifiedCid}`, 'IPFS: Resolve CID to gateway URLs');
      await testEndpoint('GET', `/api/v1/ipfs/children/${verifiedCid}`, 'IPFS: List children of directory CID');
    } else {
      log.warn('No verified CID available, skipping IPFS tests');
    }
  } catch (error) {
    log.warn(`Could not get verified CID: ${error.message}`);
  }

  await testEndpoint('POST', '/api/v1/ipfs/pin-json', 'IPFS: Pin JSON to IPFS', {
    name: `test-pin-${Date.now()}`,
    artifact_hash: ARTIFACT_HASH,
    data: { test: true, timestamp: new Date().toISOString() },
  });

  // =============================================================================
  // STEP 11: Test Chain Endpoints
  // =============================================================================
  log.section('STEP 11: Chain/Blockchain Endpoints');

  await testEndpoint('GET', `/api/v1/chain/registry/box-cid?artifact_hash=${ARTIFACT_HASH}&app_id=744253114`, 'Chain: Get registry box CID');

  // =============================================================================
  // STEP 12: Test OSCAL Portal Endpoints (New in pocoscal backend)
  // =============================================================================
  log.section('STEP 12: OSCAL Portal Endpoints');

  await testEndpoint('GET', '/api/oscal/status', 'OSCAL Portal: Health check');
  await testEndpoint('GET', '/api/oscal/artifacts', 'OSCAL Portal: List artifacts');
  await testEndpoint('GET', `/api/oscal/artifacts/${ARTIFACT_ID}`, 'OSCAL Portal: Get artifact by ID');

  // Import OSCAL document
  await testEndpoint('POST', '/api/oscal/import', 'OSCAL Portal: Import artifact', {
    oscal_json: {
      'component-definition': {
        uuid: crypto.randomUUID ? crypto.randomUUID() : `test-${Date.now()}`,
        metadata: { title: 'Test Component', version: '1.0.0' }
      }
    },
    artifact_type: 'component-definition',
    title: 'Test Import',
    description: 'Test import from API test script',
  });

  // Validate OSCAL
  await testEndpoint('POST', '/api/oscal/validate', 'OSCAL Portal: Validate artifact', {
    oscal_json: {
      'component-definition': {
        uuid: 'test-uuid',
        metadata: { title: 'Test', version: '1.0' }
      }
    },
    model_type: 'component-definition',
  });

  // POA&M endpoints (OSCAL Portal version)
  await testEndpoint('GET', '/api/oscal/poam', 'OSCAL Portal: List POA&M items');
  await testEndpoint('GET', `/api/oscal/poam?artifact_id=${ARTIFACT_ID}`, 'OSCAL Portal: List POA&M by artifact');

  // Create POA&M from finding
  await testEndpoint('POST', '/api/oscal/poam/from-finding', 'OSCAL Portal: Create POA&M from finding', {
    artifact_id: ARTIFACT_ID,
    title: 'Test POA&M Item',
    description: 'Created by API test script',
    severity: 'medium',
    remediation_plan: 'Test remediation plan',
  });

  // Export endpoints
  await testEndpoint('GET', `/api/oscal/export/${ARTIFACT_ID}?format=json`, 'OSCAL Portal: Export artifact as JSON');
  await testEndpoint('GET', `/api/oscal/history/${ARTIFACT_ID}`, 'OSCAL Portal: Get artifact history');
  await testEndpoint('GET', `/api/oscal/proofs/${ARTIFACT_ID}`, 'OSCAL Portal: Get blockchain proof');

  // Share link
  await testEndpoint('POST', `/api/oscal/share/${ARTIFACT_ID}?expiry_hours=24`, 'OSCAL Portal: Generate share link');

  // =============================================================================
  // STEP 13: Test Control Evaluation Endpoints (New in pocoscal backend)
  // =============================================================================
  log.section('STEP 13: Control Evaluation Endpoints');

  await testEndpoint('GET', '/api/controls/catalog', 'Control Eval: Get control catalog');
  await testEndpoint('GET', '/api/controls/catalog?baseline=HIGH', 'Control Eval: Get HIGH baseline catalog');
  await testEndpoint('GET', '/api/controls/catalog?family=AC', 'Control Eval: Get AC family controls');
  await testEndpoint('GET', '/api/controls/catalog/summary', 'Control Eval: Get catalog summary');
  await testEndpoint('GET', '/api/controls/catalog/AC-2', 'Control Eval: Get AC-2 detail');
  await testEndpoint('GET', '/api/controls/families', 'Control Eval: Get control families');

  // If we have an assessment ID from earlier, test evaluation endpoints
  if (REQUEST_ID) {
    await testEndpoint('POST', `/api/controls/evaluate/${REQUEST_ID}?baseline=MODERATE`, 'Control Eval: Evaluate assessment');
    await testEndpoint('GET', `/api/controls/evaluation/${REQUEST_ID}`, 'Control Eval: Get evaluation results');
    await testEndpoint('GET', `/api/controls/evaluation/${REQUEST_ID}?group_by=status`, 'Control Eval: Get results by status');
    await testEndpoint('GET', `/api/controls/gap-analysis/${REQUEST_ID}`, 'Control Eval: Get gap analysis');
    await testEndpoint('GET', `/api/controls/gap-analysis/${REQUEST_ID}/by-family`, 'Control Eval: Get gap by family');
  }

  // =============================================================================
  // STEP 14: Health Check
  // =============================================================================
  log.section('STEP 14: Health Check');

  await testEndpoint('GET', '/', 'Health check endpoint');

  // =============================================================================
  // TEST SUMMARY
  // =============================================================================
  log.section('TEST SUMMARY');

  console.log('');
  console.log('╔═══════════════════════════════════════════════════════════════════════════╗');
  console.log('║                           TEST RESULTS                                    ║');
  console.log('╠═══════════════════════════════════════════════════════════════════════════╣');
  console.log(`║  Total Tests:     ${total}`);
  console.log(`║  ${colors.green}Passed:          ${passed}${colors.reset}`);
  console.log(`║  ${colors.red}Failed:          ${failed}${colors.reset}`);
  console.log('╠═══════════════════════════════════════════════════════════════════════════╣');
  console.log(`║  Artifact ID:     ${ARTIFACT_ID}`);
  console.log(`║  Artifact Hash:   ${ARTIFACT_HASH}`);
  if (REQUEST_ID) {
    console.log(`║  Request ID:      ${REQUEST_ID}`);
  }
  console.log('╠═══════════════════════════════════════════════════════════════════════════╣');
  console.log(`║  Completed:       ${new Date().toISOString()}`);
  console.log(`║  Results saved:   ${OUTPUT_DIR}`);
  console.log('╚═══════════════════════════════════════════════════════════════════════════╝');
  console.log('');

  // Generate complete report
  const completeReport = {
    test_run: {
      timestamp: TIMESTAMP,
      base_url: BASE_URL,
      completed_at: new Date().toISOString(),
    },
    summary: {
      total,
      passed,
      failed,
      success_rate: `${((passed / total) * 100).toFixed(1)}%`,
    },
    artifact: {
      id: ARTIFACT_ID,
      hash: ARTIFACT_HASH,
      request_id: REQUEST_ID || null,
    },
    tests: allResponses,
  };

  // Save complete report
  const reportPath = path.join(OUTPUT_DIR, '000_COMPLETE_REPORT.json');
  fs.writeFileSync(reportPath, JSON.stringify(completeReport, null, 2));
  log.info(`Complete report saved to: ${reportPath}`);

  // Save summary report (easier to read)
  const summaryReport = {
    test_run: completeReport.test_run,
    summary: completeReport.summary,
    artifact: completeReport.artifact,
    results: allResponses.map(r => ({
      test: r.test_name,
      endpoint: r.endpoint,
      method: r.method,
      status: r.status,
      success: r.success ? '✓ PASS' : '✗ FAIL',
    })),
  };
  const summaryPath = path.join(OUTPUT_DIR, '000_SUMMARY.json');
  fs.writeFileSync(summaryPath, JSON.stringify(summaryReport, null, 2));
  log.info(`Summary report saved to: ${summaryPath}`);

  console.log('');
  console.log(`${colors.cyan}All responses saved to: ${OUTPUT_DIR}${colors.reset}`);
  console.log('');

  // Exit with appropriate code
  process.exit(failed > 0 ? 1 : 0);
}

// Run the tests
runTests().catch((error) => {
  console.error('Test script failed:', error);
  process.exit(1);
});
