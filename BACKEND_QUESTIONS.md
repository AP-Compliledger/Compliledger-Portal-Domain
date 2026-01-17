# CompliLedger Frontend Integration Questions

## 📋 Document Purpose
This document contains **comprehensive questions for frontend developers** building a UI for the CompliLedger backend API. It covers every endpoint, data flow, user journey, and edge case a frontend developer needs to understand.

**Backend API**: https://rmf-backend-production.up.railway.app
**API Documentation**: https://rmf-backend-production.up.railway.app/docs
**API Version**: 0.1.0
**System**: OSCAL-Integrated Hybrid On-Chain AI SBOM Verification System

---

# 🏗️ SECTION 1: SYSTEM OVERVIEW & ARCHITECTURE

## 1.1 Core System Understanding
| # | Question | Why Frontend Needs This |
|---|----------|------------------------|
| 1 | What is CompliLedger's core purpose? | Landing page messaging, value proposition |
| 2 | What does "OSCAL-Integrated Hybrid On-Chain AI SBOM Verification" mean in simple terms? | User onboarding, tooltips, help text |
| 3 | What is an SBOM (Software Bill of Materials)? | File upload UI, validation messages |
| 4 | What is the relationship between Artifacts → Verification → Blockchain → IPFS? | User journey flow, progress indicators |
| 5 | What blockchain is used? (Algorand testnet/mainnet?) | Wallet connection UI, transaction links |
| 6 | What is IPFS and Pinata's role? | File storage indicators, CID displays |
| 7 | What compliance frameworks are supported? (FedRAMP, NIST 800-53?) | Framework selector dropdowns |
| 8 | What is the RMF (Risk Management Framework) workflow? | Multi-step wizard design |

## 1.2 Key Terminology Glossary
| # | Term | Question |
|---|------|----------|
| 9 | **Artifact** | What types of artifacts can be uploaded? (SBOM JSON, Smart Contracts, other?) |
| 10 | **Artifact Hash** | Is this SHA-256? How is it generated? Should frontend compute it? |
| 11 | **Verification** | What does verification entail? AI analysis + blockchain anchoring? |
| 12 | **Profile** | What are compliance profiles? How many exist? |
| 13 | **CID** | What is a CID? How should it be displayed to users? |
| 14 | **POA&M** | What is Plan of Action & Milestones? Who creates/manages it? |
| 15 | **SAR** | What is Security Assessment Report? When is it generated? |
| 16 | **SSP** | What is System Security Plan? Is it auto-generated? |
| 17 | **Baseline** | What are LOW/MODERATE/HIGH baselines? How do they differ? |
| 18 | **Gate** | What are workflow gates? Are they human approval checkpoints? |
| 19 | **Attestation** | What is an auditor attestation? Is it legally binding? |

---

# 🔐 SECTION 2: AUTHENTICATION & AUTHORIZATION

## 2.1 Authentication Questions
| # | Question | Context |
|---|----------|---------|
| 20 | Is there an authentication endpoint? (Not visible in OpenAPI spec) | Login page implementation |
| 21 | What authentication method is used? (JWT, OAuth2, API Key, Wallet-based?) | Auth flow design |
| 22 | If JWT, what is the token expiration time? | Token refresh logic |
| 23 | Is there a `/auth/login` endpoint? | Login form submission |
| 24 | Is there a `/auth/register` endpoint? | Registration page |
| 25 | Is there a `/auth/logout` endpoint? | Logout functionality |
| 26 | Is there a `/auth/refresh` endpoint? | Silent token refresh |
| 27 | Is there a `/auth/me` or `/users/me` endpoint? | User profile display |
| 28 | Is wallet-based auth supported? (Algorand wallet signing?) | Web3 wallet integration |
| 29 | What happens on 401 Unauthorized? Redirect to login? | Error handling |
| 30 | Are there rate limits on auth endpoints? | Brute force protection UI |

## 2.2 Authorization & Roles
| # | Question | Context |
|---|----------|---------|
| 31 | What user roles exist in the system? | Role-based UI rendering |
| 32 | Is there RBAC (Role-Based Access Control)? | Permission checks |
| 33 | Which endpoints require authentication? | Protected route setup |
| 34 | Which endpoints are public? | Public page design |
| 35 | Can anonymous users view verification status? | Public verification lookup |
| 36 | What role can create systems? (RMF workflow) | System creation UI |
| 37 | What role can approve gates? (Categorization, Baseline, Authorization) | Approval buttons visibility |
| 38 | What role is "Authorizing Official" (AO)? | Authorization decision UI |
| 39 | Can auditors see all artifacts or only assigned ones? | Data scoping |
| 40 | How are users assigned to systems/companies? | User management UI |

---

# 📤 SECTION 3: ARTIFACT MANAGEMENT

## 3.1 Artifact Upload (`POST /api/v1/artifacts/upload`)
| # | Question | Context |
|---|----------|---------|
| 41 | What file types are accepted? | File input validation, accept attribute |
| 42 | What is the maximum file size? | Client-side validation |
| 43 | Is the file uploaded as `multipart/form-data`? | Form encoding |
| 44 | What does the response look like on success? | Success state handling |
| 45 | Is `artifact_id` returned immediately or after processing? | Loading state duration |
| 46 | Is `artifact_hash` (SHA-256) computed server-side or should frontend compute it? | Hash display timing |
| 47 | Can the same file be uploaded twice? (Duplicate handling) | Duplicate warning UI |
| 48 | Is there upload progress tracking? | Progress bar implementation |
| 49 | What validation errors can occur? (422 responses) | Error message display |
| 50 | Can description be updated after upload? | Edit functionality |

## 3.2 Artifact Listing (`GET /api/v1/artifacts/`)
| # | Question | Context |
|---|----------|---------|
| 51 | Is this endpoint paginated? | Pagination UI |
| 52 | What fields are returned per artifact? | Table/card column design |
| 53 | Can artifacts be filtered by status? | Filter dropdown |
| 54 | Can artifacts be searched by name/description? | Search input |
| 55 | What is the default sort order? | Initial display |
| 56 | Are artifacts scoped to the authenticated user? | Data isolation |

## 3.3 Artifact Details (`GET /api/v1/artifacts/{artifact_id}`)
| # | Question | Context |
|---|----------|---------|
| 57 | What is the full response schema? | Detail page layout |
| 58 | Does it include verification status? | Status badge display |
| 59 | Does it include blockchain transaction info? | Transaction link |
| 60 | Does it include IPFS CIDs? | IPFS gateway links |
| 61 | Does it include AI analysis results? | Findings display |

## 3.4 Artifact by Hash (`GET /api/v1/artifacts/by-hash/{artifact_hash}`)
| # | Question | Context |
|---|----------|---------|
| 62 | When should frontend use hash lookup vs ID lookup? | Public verification page |
| 63 | Can external users verify artifacts by hash without auth? | Public verification feature |

## 3.5 Compliance Profiles (`GET /api/v1/artifacts/profiles`)
| # | Question | Context |
|---|----------|---------|
| 64 | What profiles are available? (List all) | Profile selector dropdown |
| 65 | What is the response schema? `[{id, name, description}]`? | Dropdown option rendering |
| 66 | Is there a "default" profile? | Pre-selection logic |
| 67 | Can users create custom profiles? | Profile management UI |

---

# ✅ SECTION 4: VERIFICATION WORKFLOW

## 4.1 Submit Verification (`POST /api/v1/verification/submit`)
| # | Question | Context |
|---|----------|---------|
| 68 | What is `wallet_address` used for? | Wallet connection requirement |
| 69 | Must the wallet be connected before submission? | UX flow design |
| 70 | Is wallet signature required at submission? | Signing prompt |
| 71 | What does `request_id` look like? (UUID format?) | Display formatting |
| 72 | How long does verification typically take? | Loading state messaging |
| 73 | Is verification synchronous or async? | Polling vs webhook |

## 4.2 Verification Status (`GET /api/v1/verification/{request_id}/status`)
| # | Question | Context |
|---|----------|---------|
| 74 | What are all possible status values? | Status badge colors/icons |
| 75 | What is the status progression? (Pending → Processing → Verified/Failed?) | Progress stepper |
| 76 | Should frontend poll this endpoint? At what interval? | Polling implementation |
| 77 | Is there a WebSocket alternative for real-time updates? | Real-time UI |

## 4.3 On-Chain Status (`GET /api/v1/verification/status/{artifact_hash}`)
| # | Question | Context |
|---|----------|---------|
| 78 | Status codes: 0=Pending, 1=Verified, 2=Failed - are there others? | Status mapping |
| 79 | What blockchain explorer URL should be used for transaction links? | External links |
| 80 | How long after submission does on-chain status update? | Timing expectations |

## 4.4 Verification Results (`GET /api/v1/verification/{request_id}/results`)
| # | Question | Context |
|---|----------|---------|
| 81 | What is the full response schema? | Results page layout |
| 82 | Does it include AI analysis findings? | Findings list |
| 83 | Does it include control pass/fail status? | Control status table |
| 84 | Does it include risk scores? | Risk visualization |
| 85 | Does it include remediation recommendations? | Recommendations panel |

## 4.5 Verification Summary (`GET /api/v1/verification/summary/{artifact_hash}`)
| # | Question | Context |
|---|----------|---------|
| 86 | This is described as "poll-friendly" - what's the recommended poll interval? | setInterval timing |
| 87 | What steps are included in the summary? | Progress stepper items |
| 88 | Does it include all CIDs and transaction IDs? | Link generation |

## 4.6 Blockchain Integration (`POST /api/v1/verification/blockchain-integration`)
| # | Question | Context |
|---|----------|---------|
| 89 | When should this be used vs `/verification/submit`? | Workflow decision |
| 90 | What is `artifact_data` schema? | Request body construction |
| 91 | Does this trigger the full pipeline (AI → OSCAL → IPFS → Algorand)? | Progress indicators |

## 4.7 Blockchain Integration by Artifact (`POST /api/v1/verification/blockchain-integration/by-artifact/{artifact_id}`)
| # | Question | Context |
|---|----------|---------|
| 92 | Is this the recommended "easy" endpoint for frontend? | Primary verification CTA |
| 93 | What does `baseline` parameter accept? (low/moderate/high?) | Baseline selector |
| 94 | What is the full response schema? | Success state handling |

## 4.8 OSCAL Document Download (`GET /api/v1/verification/{request_id}/download`)
| # | Question | Context |
|---|----------|---------|
| 95 | What documents are available for download? | Download buttons |
| 96 | Are these direct download links or IPFS gateway URLs? | Download implementation |
| 97 | What file formats? (JSON, XML, PDF?) | File type icons |

## 4.9 OSCAL Reports (`GET /api/v1/verification/reports/{artifact_hash}`)
| # | Question | Context |
|---|----------|---------|
| 98 | What reports are included? (component-definition, assessment-plan, assessment-results, poam?) | Report links |
| 99 | Are these IPFS gateway URLs? | Link formatting |
| 100 | What is the difference between "initial" and "verified" reports? | Report versioning UI |

## 4.10 FedRAMP POA&M Generation (`POST /api/v1/verification/poam/fedramp`)
| # | Question | Context |
|---|----------|---------|
| 101 | Is this auto-generated from verification results? | Auto-generation indicator |
| 102 | Can users provide custom POA&M rows? | Manual entry form |
| 103 | What is the CSV format? (FedRAMP standard?) | Export preview |
| 104 | Is the CSV pinned to IPFS? | IPFS link display |

## 4.11 Auditor Dashboard (`GET /api/v1/verification/auditor/dashboard/{artifact_hash}`)
| # | Question | Context |
|---|----------|---------|
| 105 | What is the full response schema? | Dashboard layout design |
| 106 | What is `framework_summary`? | Summary cards |
| 107 | What is `controls totals/passed/failed`? | Compliance score display |
| 108 | What are the 5 sample POA&M remedies? | Remediation preview |
| 109 | What is `prefer_gateway` parameter for? | Gateway selection |

---

# 🔍 SECTION 5: AUDITOR ENDPOINTS

## 5.1 Auditor Search (`GET /api/v1/auditor/search`)
| # | Question | Context |
|---|----------|---------|
| 110 | What fields can be searched? (control_id, artifact_hash, company_name, date range) | Search form fields |
| 111 | Is pagination supported? (page, page_size) | Pagination UI |
| 112 | What is max page_size? (100?) | Page size selector |
| 113 | What is the response schema? | Search results table |

## 5.2 Auditor Status (`GET /api/v1/auditor/status/{artifact_hash}`)
| # | Question | Context |
|---|----------|---------|
| 114 | What does 503 response mean? (Missing env vars?) | Error handling |
| 115 | What is `registry_app_id`? Should it be displayed? | Technical info display |

## 5.3 Auditor Reports (`GET /api/v1/auditor/reports/{artifact_hash}`)
| # | Question | Context |
|---|----------|---------|
| 116 | Is this a proxy to verification reports? | Endpoint selection |
| 117 | What is the response schema with all URLs? | Report links panel |

## 5.4 Auditor Verify (`GET /api/v1/auditor/verify/{artifact_hash}`)
| # | Question | Context |
|---|----------|---------|
| 118 | What does "independently verify" mean? | Verification explanation |
| 119 | What is `AUDITOR_VERIFY_MOCK` env var? | Dev vs prod behavior |

## 5.5 Auditor Attestations (`POST /api/v1/auditor/attestations`)
| # | Question | Context |
|---|----------|---------|
| 120 | What is the attestation workflow? | Attestation form design |
| 121 | Is `auditor_id` the logged-in user ID? | Auto-fill logic |
| 122 | What status values are valid? ("attested", others?) | Status dropdown |
| 123 | Is `evidence_url` required? | Form validation |
| 124 | Can attestations be edited/deleted? | Edit/delete buttons |

## 5.6 List Attestations (`GET /api/v1/auditor/attestations/{artifact_hash}`)
| # | Question | Context |
|---|----------|---------|
| 125 | What is the response schema? | Attestation list display |
| 126 | Are attestations timestamped? | Timeline display |
| 127 | Can multiple auditors attest to same artifact? | Multi-attestation UI |

## 5.7 OSCAL Documents (`GET /api/v1/auditor/oscal/{verification_id}`)
| # | Question | Context |
|---|----------|---------|
| 128 | What documents are returned? | Document viewer |
| 129 | Are these JSON objects or download URLs? | Display vs download |

## 5.8 Audit Trail (`GET /api/v1/auditor/audit-trail/{company_id}`)
| # | Question | Context |
|---|----------|---------|
| 130 | What events are logged? | Audit log table columns |
| 131 | What is the date format for from_date/to_date? (YYYY-MM-DD?) | Date picker format |
| 132 | Is this exportable? (CSV/PDF?) | Export button |

## 5.9 NFT Certificate Flow
### NFT Preview (`POST /api/v1/auditor/nft/preview`)
| # | Question | Context |
|---|----------|---------|
| 133 | What is the ARC-3 metadata format? | Metadata preview display |
| 134 | Is `soulbound` NFT non-transferable? | Soulbound explanation |
| 135 | What is returned? (metadata_cid, preview_url?) | Preview UI |

### NFT Build Transaction (`POST /api/v1/auditor/nft/build-txn`)
| # | Question | Context |
|---|----------|---------|
| 136 | What is `unsigned_txn_b64`? | Transaction signing flow |
| 137 | How should frontend handle this? (Send to wallet for signing?) | Wallet integration |
| 138 | What is `subject_address`? (Recipient of NFT?) | Form field explanation |

### NFT Submit (`POST /api/v1/auditor/nft/submit`)
| # | Question | Context |
|---|----------|---------|
| 139 | What is `signed_txn_b64`? (Base64 encoded signed transaction?) | Signing result handling |
| 140 | What is returned? (asset_id, txid?) | Success state display |
| 141 | What Algorand explorer URL for viewing NFT? | External link |

### Gateway Build/Submit (`POST /api/v1/auditor/gateway/build`, `/submit`)
| # | Question | Context |
|---|----------|---------|
| 142 | What is the difference between NFT and Gateway endpoints? | Endpoint selection |
| 143 | When should each be used? | UX flow decision |

### NFT Asset Info (`GET /api/v1/auditor/nft/asset/{asset_id}`)
| # | Question | Context |
|---|----------|---------|
| 144 | What on-chain info is returned? | Asset detail display |
| 145 | Is this for verifying NFT ownership? | Ownership verification UI |

---

# 🎛️ SECTION 6: CONTROLS CATALOG

## 6.1 Control Families (`GET /api/v1/controls/families`)
| # | Question | Context |
|---|----------|---------|
| 146 | What families exist? (AC, AU, CM, IA, SC, SI, etc.) | Family filter dropdown |
| 147 | What is the response schema? `{family: count}`? | Family selector with counts |

## 6.2 List Controls (`GET /api/v1/controls`)
| # | Question | Context |
|---|----------|---------|
| 148 | What is the default limit? (50) | Pagination setup |
| 149 | What is max limit? (500) | Load more logic |
| 150 | What fields are returned per control? | Control card/row design |
| 151 | What is `field` parameter for search? | Advanced search UI |

## 6.3 Control Detail (`GET /api/v1/controls/{control_id}`)
| # | Question | Context |
|---|----------|---------|
| 152 | What is the full response schema? | Control detail page |
| 153 | Does it include implementation guidance? | Guidance section |
| 154 | Does it include related controls? | Related controls links |

## 6.4 Recommend Controls (`POST /api/v1/controls/recommend`)
| # | Question | Context |
|---|----------|---------|
| 155 | How does AI recommendation work? | Recommendation explanation |
| 156 | What is `relevance_score`? (0-1 range?) | Score visualization |
| 157 | Can file be uploaded for analysis? | File upload option |

## 6.5 Control Stats (`GET /api/v1/controls/stats`)
| # | Question | Context |
|---|----------|---------|
| 158 | What stats are returned? | Dashboard stats cards |
| 159 | Is there a family histogram? | Chart visualization |

## 6.6 Analyze Contract (`POST /api/v1/controls/analyze-contract`)
| # | Question | Context |
|---|----------|---------|
| 160 | Is this for smart contract analysis? | Smart contract upload UI |
| 161 | What is the response schema? | Analysis results display |

## 6.7 Analyze File (`POST /api/v1/controls/analyze-file`)
| # | Question | Context |
|---|----------|---------|
| 162 | What file types are accepted? (.sol, .txt?) | File input accept attribute |
| 163 | What is max file size? | Validation |

## 6.8 Export Controls (`GET /api/v1/controls/export`)
| # | Question | Context |
|---|----------|---------|
| 164 | What format is exported? (JSON) | Export button |
| 165 | Is this the entire catalog? | Export scope |

## 6.9 Refresh Catalog (`POST /api/v1/controls/refresh`)
| # | Question | Context |
|---|----------|---------|
| 166 | Is this admin-only? | Permission check |
| 167 | What is the OSCAL catalog file format? | File upload validation |
| 168 | What does `merge` parameter do? | Merge vs replace option |

---

# 📁 SECTION 7: IPFS ENDPOINTS

## 7.1 Pin JSON (`POST /api/v1/ipfs/pin-json`)
| # | Question | Context |
|---|----------|---------|
| 169 | When should frontend call this directly? | Direct pinning use case |
| 170 | Is this called automatically during verification? | Workflow understanding |

## 7.2 Pin File (`POST /api/v1/ipfs/pin-file`)
| # | Question | Context |
|---|----------|---------|
| 171 | What file types can be pinned? | File upload validation |
| 172 | Is `artifact_hash` required? | Form validation |

## 7.3 Resolve CID (`GET /api/v1/ipfs/resolve/{cid}`)
| # | Question | Context |
|---|----------|---------|
| 173 | What gateway URLs are returned? | Gateway link display |
| 174 | Which gateway is most reliable? (Pinata, ipfs.io?) | Primary link selection |

## 7.4 List Children (`GET /api/v1/ipfs/children/{cid}`)
| # | Question | Context |
|---|----------|---------|
| 175 | When is a CID a directory vs file? | Directory browsing UI |
| 176 | What is the response schema? | File tree display |

---

# ⛓️ SECTION 8: BLOCKCHAIN/CHAIN ENDPOINTS

## 8.1 Registry Latest CID (`GET /api/v1/chain/registry/latest-cid`)
| # | Question | Context |
|---|----------|---------|
| 177 | What is the Registry App ID? | Configuration |
| 178 | What is the default indexer URL? (testnet-idx.algonode.cloud) | Network indicator |
| 179 | Is this testnet or mainnet? | Network badge |

## 8.2 Registry Box CID (`GET /api/v1/chain/registry/box-cid`)
| # | Question | Context |
|---|----------|---------|
| 180 | What is a "box" in Algorand? | Technical explanation |
| 181 | When should this be used vs other endpoints? | Endpoint selection |

## 8.3 Oracle CID (`GET /api/v1/chain/oracle/cid`)
| # | Question | Context |
|---|----------|---------|
| 182 | What is the Oracle in this system? | Oracle explanation |
| 183 | What is `submit_result` transaction? | Transaction type display |

## 8.4 Registry CID by TxID (`GET /api/v1/chain/registry/cid-by-txid`)
| # | Question | Context |
|---|----------|---------|
| 184 | What is `update_verification` method? | Method display |
| 185 | What does `print_all` parameter do? | Debug mode |

---

# 📄 SECTION 9: OSCAL PORTAL ENDPOINTS

## 9.1 List Artifacts (`GET /api/oscal/artifacts`)
| # | Question | Context |
|---|----------|---------|
| 186 | How is this different from `/api/v1/artifacts/`? | Endpoint selection |
| 187 | What `type` values are valid? | Type filter dropdown |
| 188 | What `status` values are valid? | Status filter dropdown |
| 189 | Is `search` full-text search? | Search implementation |

## 9.2 Get Artifact (`GET /api/oscal/artifacts/{artifact_id}`)
| # | Question | Context |
|---|----------|---------|
| 190 | What is the full response schema? | Detail page layout |

## 9.3 Delete Artifact (`DELETE /api/oscal/artifacts/{artifact_id}`)
| # | Question | Context |
|---|----------|---------|
| 191 | Can verified artifacts be deleted? | Delete button visibility |
| 192 | Is this soft delete or hard delete? | Deletion behavior |

## 9.4 Import Artifact (`POST /api/oscal/import`)
| # | Question | Context |
|---|----------|---------|
| 193 | What `artifact_type` values are valid? (component-definition, ssp, sar, poam) | Type selector |
| 194 | What is the OSCAL JSON schema? | JSON validation |

## 9.5 Validate Artifact (`POST /api/oscal/validate`)
| # | Question | Context |
|---|----------|---------|
| 195 | What validation is performed? | Validation feedback |
| 196 | What `model_type` values are valid? | Model type selector |

## 9.6 Trigger Assessment (`POST /api/oscal/assess`)
| # | Question | Context |
|---|----------|---------|
| 197 | What `framework` values are valid? (NIST-800-53, others?) | Framework selector |
| 198 | What `scope` values are valid? (full, partial?) | Scope selector |
| 199 | Is this AI-powered assessment? | Assessment explanation |

## 9.7 Assessment Status (`GET /api/oscal/assessment/{assessment_id}/status`)
| # | Question | Context |
|---|----------|---------|
| 200 | What status values exist? | Status badge |
| 201 | Should frontend poll this? At what interval? | Polling logic |

## 9.8 Assessment Results (SAR) (`GET /api/oscal/sar/{assessment_id}`)
| # | Question | Context |
|---|----------|---------|
| 202 | What is the full SAR response schema? | SAR display layout |

## 9.9 Assessment Findings (`GET /api/oscal/sar/{assessment_id}/findings`)
| # | Question | Context |
|---|----------|---------|
| 203 | What `severity` values are valid? | Severity filter |
| 204 | What is the finding schema? | Finding card design |

## 9.10 Blockchain Proof (`GET /api/oscal/proofs/{artifact_id}`)
| # | Question | Context |
|---|----------|---------|
| 205 | What proof information is returned? | Proof display |
| 206 | Does it include transaction ID? | Transaction link |

## 9.11 Verify Proof (`POST /api/oscal/proofs/{artifact_id}/verify`)
| # | Question | Context |
|---|----------|---------|
| 207 | What is `expected_cid` for? | Verification input |
| 208 | What does verification check? | Verification explanation |

## 9.12 POA&M Endpoints
### List POA&M (`GET /api/oscal/poam`)
| # | Question | Context |
|---|----------|---------|
| 209 | What `status` values are valid? | Status filter |
| 210 | Is this paginated? | Pagination UI |

### Create POA&M (`POST /api/oscal/poam`)
| # | Question | Context |
|---|----------|---------|
| 211 | What `severity` values are valid? | Severity dropdown |
| 212 | What date format for `due_date`? | Date picker format |

### Update POA&M (`PUT /api/oscal/poam/{poam_id}`)
| # | Question | Context |
|---|----------|---------|
| 213 | What `status` values can it be updated to? | Status transition |
| 214 | What is `completion_percentage` range? (0-100?) | Progress slider |

### Delete POA&M (`DELETE /api/oscal/poam/{poam_id}`)
| # | Question | Context |
|---|----------|---------|
| 215 | Can completed POA&M items be deleted? | Delete button visibility |

## 9.13 Export Artifact (`GET /api/oscal/export/{artifact_id}`)
| # | Question | Context |
|---|----------|---------|
| 216 | What `format` values are valid? (json, xml, yaml) | Format selector |
| 217 | Is this a file download or JSON response? | Download implementation |

## 9.14 Share Artifact (`POST /api/oscal/share/{artifact_id}`)
| # | Question | Context |
|---|----------|---------|
| 218 | What does the share link look like? | Share link display |
| 219 | What `access_level` values are valid? (read_only, others?) | Access level selector |
| 220 | What is max `expiry_hours`? | Expiry selector |

## 9.15 Compare Artifacts (`GET /api/oscal/diff/{artifact_id1}/{artifact_id2}`)
| # | Question | Context |
|---|----------|---------|
| 221 | What does the diff response look like? | Diff viewer design |
| 222 | What does `detailed` parameter add? | Detail toggle |

## 9.16 Artifact History (`GET /api/oscal/history/{artifact_id}`)
| # | Question | Context |
|---|----------|---------|
| 223 | What events are tracked? | History timeline |
| 224 | Is this version history or audit log? | History type |

## 9.17 API Health (`GET /api/oscal/status`)
| # | Question | Context |
|---|----------|---------|
| 225 | What is the response schema? | Health indicator |
| 226 | Should frontend poll this? | Health monitoring |

---

# 🎯 SECTION 10: CONTROL EVALUATION ENDPOINTS

## 10.1 Control Catalog (`GET /api/controls/catalog`)
| # | Question | Context |
|---|----------|---------|
| 227 | What `baseline` values are valid? (LOW, MODERATE, HIGH) | Baseline selector |
| 228 | What `family` values are valid? (AC, AU, CM, etc.) | Family filter |
| 229 | What is the response schema? | Catalog display |

## 10.2 Catalog Summary (`GET /api/controls/catalog/summary`)
| # | Question | Context |
|---|----------|---------|
| 230 | What summary stats are returned? | Summary cards |

## 10.3 Control Detail (`GET /api/controls/catalog/{control_id}`)
| # | Question | Context |
|---|----------|---------|
| 231 | What is the control_id pattern? (AC-2, AU-6, CM-2) | Input validation |
| 232 | What is the full response schema? | Control detail page |

## 10.4 Control Families (`GET /api/controls/families`)
| # | Question | Context |
|---|----------|---------|
| 233 | Is this the same as `/api/v1/controls/families`? | Endpoint deduplication |

## 10.5 Evaluate Assessment (`POST /api/controls/evaluate/{assessment_id}`)
| # | Question | Context |
|---|----------|---------|
| 234 | What does evaluation do? (Map AI findings to controls) | Evaluation explanation |
| 235 | Is this synchronous or async? | Loading state |
| 236 | What is the response schema? | Evaluation results display |

## 10.6 Evaluation Results (`GET /api/controls/evaluation/{assessment_id}`)
| # | Question | Context |
|---|----------|---------|
| 237 | What `group_by` values are valid? (family, status, risk) | Grouping selector |
| 238 | What is the response schema for each grouping? | Results layout |

## 10.7 Control Evaluation Detail (`GET /api/controls/evaluation/{assessment_id}/{control_id}`)
| # | Question | Context |
|---|----------|---------|
| 239 | What is the full response schema? | Control evaluation detail |

## 10.8 Gap Analysis (`GET /api/controls/gap-analysis/{assessment_id}`)
| # | Question | Context |
|---|----------|---------|
| 240 | What is gap analysis? | Gap analysis explanation |
| 241 | What is the response schema? | Gap display |

## 10.9 Gap by Family (`GET /api/controls/gap-analysis/{assessment_id}/by-family`)
| # | Question | Context |
|---|----------|---------|
| 242 | What is the response schema? | Family gap chart |

## 10.10 Load FedRAMP Catalog (`POST /api/controls/catalog/load`)
| # | Question | Context |
|---|----------|---------|
| 243 | Is this admin-only? | Permission check |
| 244 | When should this be called? (Setup only?) | Admin workflow |

---

# 🏛️ SECTION 11: RMF SYSTEMS WORKFLOW

## 11.1 System CRUD
### Create System (`POST /api/v1/rmf/systems/`)
| # | Question | Context |
|---|----------|---------|
| 245 | What is the initial workflow state? (SYSTEM_CREATED) | Initial state display |
| 246 | What fields are required? (name only?) | Form validation |
| 247 | What `deployment_model` values are valid? (cloud, on-prem, hybrid) | Deployment selector |

### List Systems (`GET /api/v1/rmf/systems/`)
| # | Question | Context |
|---|----------|---------|
| 248 | What `state_filter` values are valid? | State filter dropdown |
| 249 | What is the response schema? | Systems table |

### Get System (`GET /api/v1/rmf/systems/{system_id}`)
| # | Question | Context |
|---|----------|---------|
| 250 | What is the full response schema? | System detail page |
| 251 | Does it include available transitions? | Next steps display |

### Update System (`PUT /api/v1/rmf/systems/{system_id}`)
| # | Question | Context |
|---|----------|---------|
| 252 | When can system be updated? (Before AUTHORIZATION_PENDING) | Edit button visibility |

### Delete System (`DELETE /api/v1/rmf/systems/{system_id}`)
| # | Question | Context |
|---|----------|---------|
| 253 | When can system be deleted? (Before authorization) | Delete button visibility |

### Submit Context (`POST /api/v1/rmf/systems/{system_id}/context`)
| # | Question | Context |
|---|----------|---------|
| 254 | What is system context? | Context form design |
| 255 | What state does this advance to? (SYSTEM_CONTEXT_DRAFT) | State transition |

## 11.2 Categorization
### Submit Categorization (`POST /api/v1/rmf/systems/{system_id}/categorization`)
| # | Question | Context |
|---|----------|---------|
| 256 | What is FIPS 199 categorization? | Categorization explanation |
| 257 | What are CIA ratings? (low, moderate, high) | Rating selectors |
| 258 | What `information_types` are valid? | Information type selector |
| 259 | What is `rationale` minimum length? (10 chars) | Form validation |

### Get Categorization (`GET /api/v1/rmf/systems/{system_id}/categorization`)
| # | Question | Context |
|---|----------|---------|
| 260 | What is the response schema? | Categorization display |

### Lock Categorization (`PUT /api/v1/rmf/systems/{system_id}/categorization/lock`)
| # | Question | Context |
|---|----------|---------|
| 261 | Is this irreversible? | Confirmation dialog |
| 262 | What state does this advance to? (CATEGORIZATION_LOCKED) | State transition |
| 263 | Who can lock? (user_id, user_name required) | Permission check |

## 11.3 Baseline Selection
### Preview Baselines (`GET /api/v1/rmf/baselines/preview`)
| # | Question | Context |
|---|----------|---------|
| 264 | What baselines are available? (LOW, MODERATE, HIGH) | Baseline cards |
| 265 | What control counts per baseline? | Baseline comparison |

### Select Baseline (`POST /api/v1/rmf/systems/{system_id}/baseline`)
| # | Question | Context |
|---|----------|---------|
| 266 | What is `justification` minimum length? (10 chars) | Form validation |
| 267 | What is `tailoring_notes` for? | Tailoring input |

### Get Baseline (`GET /api/v1/rmf/systems/{system_id}/baseline`)
| # | Question | Context |
|---|----------|---------|
| 268 | What is the response schema? | Baseline display |

### Lock Baseline (`PUT /api/v1/rmf/systems/{system_id}/baseline/lock`)
| # | Question | Context |
|---|----------|---------|
| 269 | Is this irreversible? | Confirmation dialog |
| 270 | What state does this advance to? (BASELINE_LOCKED) | State transition |

## 11.4 Workflow Management
### Get Workflow Status (`GET /api/v1/rmf/systems/{system_id}/workflow`)
| # | Question | Context |
|---|----------|---------|
| 271 | What is the full response schema? | Workflow dashboard |
| 272 | What is `progress percentage`? | Progress bar |
| 273 | What are all possible states? | State machine diagram |
| 274 | What is `next action required`? | Next step guidance |

### Get Gates Status (`GET /api/v1/rmf/systems/{system_id}/gates`)
| # | Question | Context |
|---|----------|---------|
| 275 | What are the three gates? (Categorization, Baseline, Authorization) | Gates display |
| 276 | What is the gate status schema? | Gate status badges |

### Get Transition History (`GET /api/v1/rmf/systems/{system_id}/transitions`)
| # | Question | Context |
|---|----------|---------|
| 277 | What is logged per transition? | Audit trail display |
| 278 | Is this immutable? | Audit integrity |

### Advance Workflow (`POST /api/v1/rmf/systems/{system_id}/workflow/advance`)
| # | Question | Context |
|---|----------|---------|
| 279 | What `target_state` values are valid? | State selector |
| 280 | What validation is performed? | Error handling |

## 11.5 Authorization
### AO Review Dashboard (`GET /api/v1/rmf/systems/{system_id}/authorization/review`)
| # | Question | Context |
|---|----------|---------|
| 281 | What is the full review package? | AO dashboard layout |
| 282 | What artifacts are included? (SSP, SAR, POA&M) | Artifact links |
| 283 | What is risk summary? | Risk display |

### Submit Authorization (`POST /api/v1/rmf/systems/{system_id}/authorization`)
| # | Question | Context |
|---|----------|---------|
| 284 | What `decision` values are valid? (AUTHORIZED, AUTHORIZED_WITH_CONDITIONS, NOT_AUTHORIZED) | Decision selector |
| 285 | Is this immutable? | Confirmation dialog |
| 286 | What is `authorization_duration_months` range? (1-60) | Duration selector |
| 287 | What are `conditions` for AUTHORIZED_WITH_CONDITIONS? | Conditions input |
| 288 | What are `denial_reasons` for NOT_AUTHORIZED? | Denial reasons input |

### Get Authorization (`GET /api/v1/rmf/systems/{system_id}/authorization`)
| # | Question | Context |
|---|----------|---------|
| 289 | What is the response schema? | Authorization display |

## 11.6 Webhooks
### Agent Callback (`POST /api/v1/rmf/webhooks/agent-callback`)
| # | Question | Context |
|---|----------|---------|
| 290 | What is `x-webhook-signature` header? | Webhook security |
| 291 | What `status` values are valid? (success, failure, partial) | Status handling |

### GitHub Webhook (`POST /api/v1/rmf/webhooks/github`)
| # | Question | Context |
|---|----------|---------|
| 292 | What GitHub events trigger this? | GitHub integration |
| 293 | What is `x-hub-signature-256`? | Signature verification |

### Assessment Complete (`POST /api/v1/rmf/webhooks/assessment-complete`)
| # | Question | Context |
|---|----------|---------|
| 294 | What `result` values are valid? | Result handling |

## 11.7 Agents
### List Agent Types (`GET /api/v1/rmf/agents/types`)
| # | Question | Context |
|---|----------|---------|
| 295 | What agent types exist? | Agent type display |

### Get Pending Agents (`GET /api/v1/rmf/agents/systems/{system_id}/pending`)
| # | Question | Context |
|---|----------|---------|
| 296 | What agents are pending for current state? | Pending agents list |

### Get Workflow Readiness (`GET /api/v1/rmf/agents/systems/{system_id}/readiness`)
| # | Question | Context |
|---|----------|---------|
| 297 | What are blockers? | Blocker display |
| 298 | What are missing prerequisites? | Prerequisites checklist |

### Trigger Agent (`POST /api/v1/rmf/agents/systems/{system_id}/trigger`)
| # | Question | Context |
|---|----------|---------|
| 299 | What `agent_type` values are valid? | Agent selector |
| 300 | What is `config` schema? | Config form |

### Report Agent Result (`POST /api/v1/rmf/agents/systems/{system_id}/result`)
| # | Question | Context |
|---|----------|---------|
| 301 | Is this called by agents or frontend? | Workflow understanding |

### Get Agent History (`GET /api/v1/rmf/agents/systems/{system_id}/history`)
| # | Question | Context |
|---|----------|---------|
| 302 | What is logged per agent execution? | Agent history display |

---

# 🌐 SECTION 12: FRONTEND IMPLEMENTATION QUESTIONS

## 12.1 Wallet Integration
| # | Question | Context |
|---|----------|---------|
| 303 | Which Algorand wallets should be supported? (Pera, Defly, Exodus?) | Wallet connect UI |
| 304 | Is WalletConnect supported? | WalletConnect integration |
| 305 | What network? (Testnet or Mainnet?) | Network selector |
| 306 | How to handle wallet disconnection mid-flow? | Error handling |
| 307 | Is wallet required for all operations or just blockchain ones? | Wallet requirement |

## 12.2 File Upload UX
| # | Question | Context |
|---|----------|---------|
| 308 | Should frontend compute SHA-256 hash before upload? | Hash computation |
| 309 | Should drag-and-drop be supported? | Drag-drop UI |
| 310 | Should multiple file upload be supported? | Multi-file UI |
| 311 | What is the recommended max file size for UX? | Size limit display |

## 12.3 Real-time Updates
| # | Question | Context |
|---|----------|---------|
| 312 | Are there any WebSocket endpoints? | Real-time implementation |
| 313 | What is recommended polling interval for verification status? | Polling config |
| 314 | Should frontend use Server-Sent Events (SSE)? | SSE support |

## 12.4 Error Handling
| # | Question | Context |
|---|----------|---------|
| 315 | What is the standard error response format? | Error parsing |
| 316 | What HTTP status codes are used? (400, 401, 403, 404, 422, 500) | Status handling |
| 317 | What does 422 Validation Error detail look like? | Validation error display |
| 318 | Should frontend retry on 500 errors? | Retry logic |
| 319 | Is there a health check endpoint for backend status? | Health monitoring |

## 12.5 Pagination & Performance
| # | Question | Context |
|---|----------|---------|
| 320 | What is the default page size? | Initial load |
| 321 | What is the maximum page size? | Load more logic |
| 322 | Is cursor-based or offset-based pagination used? | Pagination implementation |
| 323 | Should frontend implement infinite scroll or traditional pagination? | UX decision |

## 12.6 Caching
| # | Question | Context |
|---|----------|---------|
| 324 | Which endpoints are safe to cache? | Cache strategy |
| 325 | What is recommended cache TTL for controls catalog? | Cache duration |
| 326 | Should IPFS content be cached? | IPFS caching |

## 12.7 Internationalization
| # | Question | Context |
|---|----------|---------|
| 327 | Is i18n required? | i18n setup |
| 328 | What languages should be supported? | Language selector |
| 329 | Are API error messages localized? | Error localization |

## 12.8 Accessibility
| # | Question | Context |
|---|----------|---------|
| 330 | Are there accessibility requirements? (WCAG 2.1?) | A11y compliance |
| 331 | Should screen reader support be prioritized? | ARIA labels |

---

# 📊 SECTION 13: DATA SCHEMAS (REQUEST FULL SCHEMAS)

## 13.1 Request Schemas Needed
| # | Schema | Endpoint |
|---|--------|----------|
| 332 | `SystemCreate` full schema | POST /api/v1/rmf/systems/ |
| 333 | `SystemUpdate` full schema | PUT /api/v1/rmf/systems/{id} |
| 334 | `CategorizationData` full schema | POST /api/v1/rmf/systems/{id}/categorization |
| 335 | `BaselineSelection` full schema | POST /api/v1/rmf/systems/{id}/baseline |
| 336 | `AuthorizationDecision` full schema | POST /api/v1/rmf/systems/{id}/authorization |
| 337 | `OSCALImportRequest` full schema | POST /api/oscal/import |
| 338 | `AssessmentRequest` full schema | POST /api/oscal/assess |
| 339 | `POAMCreateRequest` full schema | POST /api/oscal/poam |
| 340 | `AttestationBody` full schema | POST /api/v1/auditor/attestations |

## 13.2 Response Schemas Needed
| # | Schema | Endpoint |
|---|--------|----------|
| 341 | Artifact upload response | POST /api/v1/artifacts/upload |
| 342 | Artifact list response | GET /api/v1/artifacts/ |
| 343 | Artifact detail response | GET /api/v1/artifacts/{id} |
| 344 | Verification submit response | POST /api/v1/verification/submit |
| 345 | Verification status response | GET /api/v1/verification/{id}/status |
| 346 | Verification results response | GET /api/v1/verification/{id}/results |
| 347 | Verification summary response | GET /api/v1/verification/summary/{hash} |
| 348 | Auditor dashboard response | GET /api/v1/verification/auditor/dashboard/{hash} |
| 349 | Control list response | GET /api/v1/controls |
| 350 | Control detail response | GET /api/v1/controls/{id} |
| 351 | System detail response | GET /api/v1/rmf/systems/{id} |
| 352 | Workflow status response | GET /api/v1/rmf/systems/{id}/workflow |
| 353 | Gates status response | GET /api/v1/rmf/systems/{id}/gates |
| 354 | Authorization review response | GET /api/v1/rmf/systems/{id}/authorization/review |

---

# 🎨 SECTION 14: UI/UX DESIGN QUESTIONS

## 14.1 User Journeys
| # | Question | Context |
|---|----------|---------|
| 355 | What is the primary user journey? (Upload → Verify → Certificate?) | Main flow design |
| 356 | What is the auditor user journey? | Auditor dashboard design |
| 357 | What is the RMF system owner journey? | RMF wizard design |
| 358 | What is the AO (Authorizing Official) journey? | AO dashboard design |

## 14.2 Dashboard Requirements
| # | Question | Context |
|---|----------|---------|
| 359 | What metrics should be on the main dashboard? | Dashboard cards |
| 360 | Should there be charts/visualizations? | Chart library selection |
| 361 | What is the most important action for new users? | Primary CTA |

## 14.3 Branding
| # | Question | Context |
|---|----------|---------|
| 362 | Is there a brand guide? (Colors, fonts, logo) | Theme setup |
| 363 | Should dark mode be supported? | Theme toggle |
| 364 | What is the product name? (CompliLedger?) | Branding consistency |

---

# 🚀 SECTION 15: DEPLOYMENT & ENVIRONMENT

## 15.1 Environment Questions
| # | Question | Context |
|---|----------|---------|
| 365 | Is there a staging environment? | Testing setup |
| 366 | What is the production URL? | API base URL config |
| 367 | Are there environment-specific configs? | Env variables |
| 368 | Is CORS configured for frontend domains? | CORS setup |

## 15.2 Testing
| # | Question | Context |
|---|----------|---------|
| 369 | Are there test accounts? | Testing credentials |
| 370 | Is there test data/fixtures? | Demo data |
| 371 | How to reset test data? | Test cleanup |

---

# 📋 SECTION 16: PRIORITY QUESTIONS (TOP 20)

Based on the API analysis, these are the **most critical questions** for frontend development:

| Priority | # | Question |
|----------|---|----------|
| 🔴 P0 | 20 | Is there an authentication endpoint? How do users log in? |
| 🔴 P0 | 28 | Is wallet-based auth supported? |
| 🔴 P0 | 303 | Which Algorand wallets should be supported? |
| 🔴 P0 | 305 | What network? (Testnet or Mainnet?) |
| 🔴 P0 | 355 | What is the primary user journey? |
| 🟠 P1 | 41 | What file types are accepted for artifact upload? |
| 🟠 P1 | 42 | What is the maximum file size? |
| 🟠 P1 | 74 | What are all possible verification status values? |
| 🟠 P1 | 76 | Should frontend poll verification status? At what interval? |
| 🟠 P1 | 273 | What are all possible RMF workflow states? |
| 🟠 P1 | 315 | What is the standard error response format? |
| 🟡 P2 | 64 | What compliance profiles are available? |
| 🟡 P2 | 146 | What control families exist? |
| 🟡 P2 | 227 | What baseline values are valid? (LOW, MODERATE, HIGH) |
| 🟡 P2 | 264 | What baselines are available with control counts? |
| 🟡 P2 | 284 | What authorization decision values are valid? |
| 🟡 P2 | 295 | What agent types exist? |
| 🟢 P3 | 341-354 | All response schemas for UI design |
| 🟢 P3 | 362 | Is there a brand guide? |
| 🟢 P3 | 369 | Are there test accounts? |

---

# 📝 SECTION 17: NOTES FOR BACKEND DEVELOPER

## 17.1 Missing from OpenAPI Spec
The following appear to be missing from the API documentation:
1. **Authentication endpoints** (`/auth/login`, `/auth/register`, `/auth/logout`)
2. **User management endpoints** (`/users/me`, `/users/{id}`)
3. **Company/Organization endpoints** (if multi-tenant)
4. **Notification/Alert endpoints**
5. **WebSocket endpoints** (if real-time updates exist)

## 17.2 Endpoints with Incomplete Response Schemas
Many endpoints return `{}` or generic `object` types. Full schemas needed for:
- All artifact endpoints
- All verification endpoints
- All auditor endpoints
- All RMF system endpoints

## 17.3 Clarifications Needed
1. **Endpoint duplication**: `/api/v1/controls/families` vs `/api/controls/families` - which to use?
2. **OSCAL Portal vs Artifacts**: `/api/oscal/artifacts` vs `/api/v1/artifacts/` - what's the difference?
3. **Control Evaluation**: `/api/v1/controls/{id}` vs `/api/controls/catalog/{id}` - which to use?

---

**Document Created**: January 13, 2026
**Last Updated**: January 13, 2026
**Frontend Team Contact**: [Your Name]
**Total Questions**: 370+