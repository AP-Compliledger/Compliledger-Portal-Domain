# CompliLedger Frontend Architecture & Implementation Plan

**Backend API**: https://rmf-backend-production.up.railway.app
**API Docs**: https://rmf-backend-production.up.railway.app/docs
**Status**: Backend Live - Ready for Integration
**Created**: January 14, 2026

---

## Executive Summary

This document outlines the complete frontend architecture for integrating with the live CompliLedger backend. The system transforms from localStorage-based state to a full backend-driven RMF workflow with 22 states, 3 human gates, blockchain anchoring, and IPFS storage.

### Key Architecture Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| State Management | Zustand + React Query | Local UI state + server state caching |
| API Layer | Axios with interceptors | Request/response transformation, auth headers |
| Routing | React Router v6 | Nested routes, protected routes |
| UI Framework | Tailwind + shadcn/ui | Existing codebase, accessible components |
| Wallet | @perawallet/connect | Primary Algorand wallet, WalletConnect support |
| Polling | React Query | Automatic refetching, cache invalidation |

---

## 1. System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        FRONTEND APPLICATION                          │
├─────────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐ │
│  │   Pages     │  │  Components │  │   Hooks     │  │   Stores    │ │
│  │  (Routes)   │  │    (UI)     │  │  (Logic)    │  │  (State)    │ │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘ │
│         │                │                │                │        │
│         └────────────────┴────────────────┴────────────────┘        │
│                                   │                                  │
│                          ┌────────┴────────┐                        │
│                          │   API Layer     │                        │
│                          │  (src/lib/api)  │                        │
│                          └────────┬────────┘                        │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │
                                   ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    BACKEND API (Railway)                             │
│              https://rmf-backend-production.up.railway.app           │
├─────────────────────────────────────────────────────────────────────┤
│  /api/v1/artifacts/*     - Artifact CRUD + Upload                   │
│  /api/v1/verification/*  - Verification Pipeline                    │
│  /api/v1/rmf/systems/*   - RMF 22-State Workflow                    │
│  /api/v1/rmf/baselines/* - Baseline Management                      │
│  /api/v1/controls/*      - NIST 800-53 Controls Catalog             │
│  /api/v1/auditor/*       - Auditor Portal + Attestations            │
│  /api/v1/chain/*         - Algorand Blockchain                      │
│  /api/oscal/*            - OSCAL Document Management                │
│  /api/v1/ipfs/*          - IPFS/Pinata Integration                  │
└─────────────────────────────────────────────────────────────────────┘
                                   │
                    ┌──────────────┼──────────────┐
                    ▼              ▼              ▼
            ┌───────────┐  ┌───────────┐  ┌───────────┐
            │ Algorand  │  │   IPFS    │  │  Gemini   │
            │ Testnet   │  │  (Pinata) │  │    AI     │
            └───────────┘  └───────────┘  └───────────┘
```

---

## 2. Directory Structure

```
src/
├── api/                          # API client layer
│   ├── client.ts                 # Axios instance + interceptors
│   ├── endpoints/
│   │   ├── artifacts.ts          # /api/v1/artifacts/*
│   │   ├── verification.ts       # /api/v1/verification/*
│   │   ├── rmf-systems.ts        # /api/v1/rmf/systems/*
│   │   ├── rmf-workflow.ts       # Workflow, gates, transitions
│   │   ├── controls.ts           # /api/v1/controls/*
│   │   ├── oscal.ts              # /api/oscal/*
│   │   ├── auditor.ts            # /api/v1/auditor/*
│   │   ├── blockchain.ts         # /api/v1/chain/*
│   │   └── ipfs.ts               # /api/v1/ipfs/*
│   ├── types/                    # TypeScript interfaces
│   │   ├── artifacts.ts
│   │   ├── systems.ts
│   │   ├── verification.ts
│   │   ├── controls.ts
│   │   └── workflow.ts
│   └── index.ts                  # Export all APIs
│
├── hooks/                        # React Query hooks
│   ├── useArtifacts.ts
│   ├── useSystems.ts
│   ├── useVerification.ts
│   ├── useControls.ts
│   ├── useWorkflow.ts
│   └── useWallet.ts
│
├── stores/                       # Zustand stores
│   ├── authStore.ts              # Auth state (future)
│   ├── walletStore.ts            # Wallet connection
│   ├── uiStore.ts                # UI preferences
│   └── systemsStore.ts           # Local cache (legacy bridge)
│
├── pages/
│   ├── company/                  # System Owner Portal
│   │   ├── CompanyWorkspace.tsx  # Layout shell
│   │   ├── CompanyDashboard.tsx  # Metrics dashboard
│   │   ├── SystemsList.tsx       # Systems list
│   │   ├── CreateSystemWizard.tsx
│   │   ├── SystemOverview.tsx    # RMF Stepper
│   │   ├── CategorizationPage.tsx
│   │   ├── BaselinePage.tsx
│   │   ├── SourcesPage.tsx       # Source connection
│   │   ├── IngestionPage.tsx     # Artifact ingestion
│   │   ├── OscalHubPage.tsx      # OSCAL documents
│   │   ├── AssessmentPage.tsx    # Run assessment
│   │   ├── PoamPage.tsx          # POA&M management
│   │   ├── AuthorizationPage.tsx # AO decision
│   │   ├── MonitoringPage.tsx    # Continuous monitoring
│   │   └── QuickVerifyLegacy.tsx # Legacy mode
│   │
│   ├── auditor/                  # Auditor Portal
│   │   ├── AuditorWorkspace.tsx
│   │   ├── AuditorDashboard.tsx
│   │   ├── ArtifactSearch.tsx
│   │   ├── VerificationDetail.tsx
│   │   ├── AttestationForm.tsx
│   │   └── NftCertificate.tsx
│   │
│   └── regulator/                # Regulator Portal (future)
│       └── RegulatorPortal.tsx
│
├── components/
│   ├── workflow/
│   │   ├── RmfStepper.tsx        # 22-state stepper
│   │   ├── GateApproval.tsx      # Human gate UI
│   │   ├── WorkflowProgress.tsx
│   │   └── StateTransitionLog.tsx
│   ├── artifacts/
│   │   ├── ArtifactUploader.tsx
│   │   ├── ArtifactCard.tsx
│   │   └── ArtifactList.tsx
│   ├── verification/
│   │   ├── VerificationProgress.tsx
│   │   ├── FindingsList.tsx
│   │   └── ComplianceScore.tsx
│   ├── controls/
│   │   ├── ControlsTable.tsx
│   │   ├── ControlDetail.tsx
│   │   └── ControlFamilyFilter.tsx
│   ├── blockchain/
│   │   ├── WalletConnect.tsx
│   │   ├── TransactionStatus.tsx
│   │   └── BlockchainProof.tsx
│   └── oscal/
│       ├── OscalViewer.tsx
│       ├── OscalDownload.tsx
│       └── OscalDiff.tsx
│
└── lib/
    ├── gatingEngine.ts           # Frontend gating (legacy bridge)
    ├── constants.ts              # API URLs, states, families
    ├── utils.ts                  # Helpers
    └── wallet.ts                 # Wallet utilities
```

---

## 3. RMF 22-State Workflow

### State Machine (from Backend)

```typescript
export const RMF_STATES = [
  // PREPARE / CONTEXT
  'system_created',              // 1. System record created
  'system_context_draft',        // 2. User completing intake form

  // CATEGORIZE
  'categorization_pending',      // 3. AI suggests, human reviews
  'categorization_locked',       // 4. GATE 1 - Human approved

  // SELECT
  'baseline_selected',           // 5. Human selects baseline
  'baseline_locked',             // 6. GATE 2 - Human locked

  // IMPLEMENT
  'sources_connected',           // 7. GitHub, SBOM, IaC linked
  'artifacts_ingested',          // 8. Evidence normalized
  'cd_generation_in_progress',   // 9. Component Definition creating
  'cd_generated',                // 10. CD finalized

  // DOCUMENTATION
  'ssp_generation_in_progress',  // 11. SSP creating
  'ssp_generated',               // 12. SSP finalized
  'sap_generation_in_progress',  // 13. SAP creating
  'sap_generated',               // 14. SAP finalized

  // ASSESS
  'assessment_ready',            // 15. Prerequisites met
  'assessment_in_progress',      // 16. Agents executing
  'assessment_complete',         // 17. Agents finished
  'sar_generated',               // 18. SAR created

  // REMEDIATE
  'poam_generated',              // 19. POA&M created

  // AUTHORIZE
  'authorization_pending',       // 20. Awaiting AO
  'authorized',                  // 21. GATE 3 - AO decision

  // MONITOR
  'continuous_monitoring',       // 22. Active monitoring
] as const;

export type RmfState = typeof RMF_STATES[number];
```

### Three Human Gates

| Gate | State After | Approver | What's Locked |
|------|-------------|----------|---------------|
| **Gate 1** | `categorization_locked` | ISSO | CIA ratings, info types, PIA |
| **Gate 2** | `baseline_locked` | SCA | FedRAMP baseline (LOW/MOD/HIGH) |
| **Gate 3** | `authorized` | AO | Authorization decision |

---

## 4. API Layer Design

### Base Client Configuration

```typescript
// src/api/client.ts
import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'https://rmf-backend-production.up.railway.app';

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

// Request interceptor (future: add JWT)
apiClient.interceptors.request.use((config) => {
  // const token = getAuthToken();
  // if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Response interceptor
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Handle unauthorized (future: redirect to login)
    }
    return Promise.reject(error);
  }
);
```

---

## 5. Page Routes & Navigation

### Route Structure

```typescript
// App.tsx routes
<Routes>
  <Route path="/" element={<CompliPortalHome />} />

  {/* System Owner Portal */}
  <Route path="/company/*" element={<CompanyWorkspace />}>
    <Route index element={<Navigate to="systems" />} />
    <Route path="dashboard" element={<CompanyDashboard />} />
    <Route path="systems" element={<SystemsList />} />
    <Route path="systems/new" element={<CreateSystemWizard />} />
    <Route path="systems/:id/overview" element={<SystemOverview />} />
    <Route path="systems/:id/categorization" element={<CategorizationPage />} />
    <Route path="systems/:id/baseline" element={<BaselinePage />} />
    <Route path="systems/:id/sources" element={<SourcesPage />} />
    <Route path="systems/:id/ingestion" element={<IngestionPage />} />
    <Route path="systems/:id/oscal" element={<OscalHubPage />} />
    <Route path="systems/:id/assessment" element={<AssessmentPage />} />
    <Route path="systems/:id/poam" element={<PoamPage />} />
    <Route path="systems/:id/authorization" element={<AuthorizationPage />} />
    <Route path="systems/:id/monitoring" element={<MonitoringPage />} />
    <Route path="quick-verify" element={<QuickVerifyLegacy />} />
    <Route path="settings" element={<SettingsPage />} />
  </Route>

  {/* Auditor Portal */}
  <Route path="/auditor/*" element={<AuditorWorkspace />}>
    <Route index element={<AuditorDashboard />} />
    <Route path="search" element={<ArtifactSearch />} />
    <Route path="verify/:hash" element={<VerificationDetail />} />
    <Route path="attest/:hash" element={<AttestationForm />} />
    <Route path="nft/:verificationId" element={<NftCertificate />} />
  </Route>

  <Route path="*" element={<NotFound />} />
</Routes>
```

---

## 6. Key API Endpoints Reference

### RMF Systems API

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/v1/rmf/systems/` | Create system |
| GET | `/api/v1/rmf/systems/` | List systems |
| GET | `/api/v1/rmf/systems/{id}` | Get system detail |
| PUT | `/api/v1/rmf/systems/{id}` | Update system |
| DELETE | `/api/v1/rmf/systems/{id}` | Delete system |
| POST | `/api/v1/rmf/systems/{id}/context` | Submit context |
| POST | `/api/v1/rmf/systems/{id}/categorization` | Submit categorization |
| PUT | `/api/v1/rmf/systems/{id}/categorization/lock` | Lock categorization (GATE 1) |
| GET | `/api/v1/rmf/baselines/preview` | Get baseline options |
| POST | `/api/v1/rmf/systems/{id}/baseline` | Select baseline |
| PUT | `/api/v1/rmf/systems/{id}/baseline/lock` | Lock baseline (GATE 2) |
| GET | `/api/v1/rmf/systems/{id}/workflow` | Get workflow status |
| GET | `/api/v1/rmf/systems/{id}/gates` | Get gates status |
| POST | `/api/v1/rmf/systems/{id}/workflow/advance` | Advance workflow |
| GET | `/api/v1/rmf/systems/{id}/authorization/review` | Get auth package |
| POST | `/api/v1/rmf/systems/{id}/authorization` | Submit auth decision (GATE 3) |

### Artifacts API

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/v1/artifacts/upload` | Upload artifact |
| GET | `/api/v1/artifacts/` | List artifacts |
| GET | `/api/v1/artifacts/{id}` | Get artifact detail |
| GET | `/api/v1/artifacts/by-hash/{hash}` | Get by hash (public) |
| GET | `/api/v1/artifacts/profiles` | List compliance profiles |

### Verification API

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/v1/verification/submit` | Start verification |
| GET | `/api/v1/verification/{id}/status` | Poll status |
| GET | `/api/v1/verification/{id}/results` | Get results |
| GET | `/api/v1/verification/summary/{hash}` | Get summary |
| GET | `/api/v1/verification/reports/{hash}` | Get OSCAL reports |
| POST | `/api/v1/verification/blockchain-integration/by-artifact/{id}` | Full pipeline |

### Controls API

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/v1/controls/families` | List control families |
| GET | `/api/v1/controls` | List controls |
| GET | `/api/v1/controls/{id}` | Get control detail |
| GET | `/api/controls/catalog` | Get catalog by baseline |
| GET | `/api/controls/catalog/summary` | Get summary stats |

---

## 7. Implementation Phases

### Phase 1: API Layer + Backend Connection (Week 3)

**Goals:**
- Create API client with Axios
- Implement all endpoint wrappers
- Add React Query hooks
- Connect existing pages to backend
- Remove localStorage dependency

**Files to Create:**
```
src/api/client.ts
src/api/endpoints/*.ts
src/api/types/*.ts
src/hooks/use*.ts
```

**Migration Strategy:**
1. Keep `systemsStore.ts` as cache layer
2. Add `syncWithBackend()` to sync local → backend
3. Replace direct store calls with React Query hooks
4. Remove localStorage once stable

### Phase 2: RMF Workflow Integration (Week 4)

**Goals:**
- Connect to 22-state workflow
- Implement gate approval flows
- Add workflow status polling
- Show transition history

**Key Changes:**
- `SystemOverview.tsx` → Use `/workflow` endpoint
- `CategorizationPage.tsx` → POST to backend, call lock endpoint
- `BaselinePage.tsx` → POST to backend, call lock endpoint
- Add `WorkflowProgress.tsx` component

### Phase 3: Assessment + OSCAL Hub (Week 5)

**Goals:**
- Assessment page with agent orchestration
- OSCAL document viewer/download
- Blockchain proof display
- Verification polling

**Pages:**
- `AssessmentPage.tsx` - Run assessment, show progress
- `OscalHubPage.tsx` - View/download CD, SSP, SAP, SAR, POA&M
- `BlockchainProof.tsx` - Show Algorand tx, IPFS CIDs

### Phase 4: Authorization + POA&M + Auditor (Week 6)

**Goals:**
- POA&M management UI
- Authorization review package
- AO decision form
- Auditor portal integration
- NFT certificate minting

**Pages:**
- `PoamPage.tsx` - List/edit POA&M items
- `AuthorizationPage.tsx` - AO review + decision
- `AuditorDashboard.tsx` - Search, verify, attest

---

## 8. Data Flow Examples

### Example: Lock Categorization (Gate 1)

```
User clicks "Approve & Lock"
         │
         ▼
┌─────────────────────────────────────────────┐
│ Frontend: CategorizationPage.tsx            │
│ 1. Validate form (CIA, info types, rationale)│
│ 2. Show confirmation dialog                  │
│ 3. Call API                                  │
└─────────────────────────────────────────────┘
         │
         ▼
POST /api/v1/rmf/systems/{id}/categorization
Body: { confidentiality, integrity, availability,
        information_types, rationale }
         │
         ▼
PUT /api/v1/rmf/systems/{id}/categorization/lock
Body: { user_id, user_name }
         │
         ▼
┌─────────────────────────────────────────────┐
│ Backend Response:                            │
│ { is_locked: true, locked_at, locked_by,    │
│   current_state: "categorization_locked" }  │
└─────────────────────────────────────────────┘
         │
         ▼
Frontend: Invalidate queries, redirect to overview
```

### Example: Run Verification

```
User clicks "Run Verification"
         │
         ▼
POST /api/v1/verification/blockchain-integration/by-artifact/{id}
Body: { baseline: "MODERATE" }
         │
         ▼
Response: { verification_id, status: "processing" }
         │
         ▼
Poll every 3 seconds:
GET /api/v1/verification/{id}/status
         │
         ▼
When status === "verified":
GET /api/v1/verification/{id}/results
         │
         ▼
Display: findings, controls, risk_score, OSCAL links
```

---

## 9. Environment Configuration

```typescript
// .env.local
VITE_API_URL=https://rmf-backend-production.up.railway.app
VITE_ALGORAND_NETWORK=testnet
VITE_ALGORAND_INDEXER=https://testnet-idx.algonode.cloud
VITE_IPFS_GATEWAY=https://gateway.pinata.cloud/ipfs
VITE_ALGO_EXPLORER=https://testnet.algoexplorer.io
```

---

## 10. Key Constants

```typescript
// src/lib/constants.ts

export const API_BASE = import.meta.env.VITE_API_URL;

export const COMPLIANCE_PROFILES = [
  { id: 'fedramp-high', name: 'FedRAMP High', controls: 421 },
  { id: 'fedramp-moderate', name: 'FedRAMP Moderate', controls: 325 },
  { id: 'fedramp-low', name: 'FedRAMP Low', controls: 125 },
  { id: 'nist-800-53', name: 'NIST 800-53', controls: 1189 },
];

export const CONTROL_FAMILIES = [
  'AC', 'AU', 'AT', 'CM', 'CP', 'IA', 'IR', 'MA',
  'MP', 'PE', 'PL', 'PM', 'PS', 'PT', 'RA', 'SA',
  'SC', 'SI', 'SR'
];

export const VERIFICATION_STATUSES = [
  'pending', 'processing', 'verified', 'failed', 'partial'
];

export const AUTHORIZATION_DECISIONS = [
  'AUTHORIZED',
  'AUTHORIZED_WITH_CONDITIONS',
  'NOT_AUTHORIZED'
];

export const POLL_INTERVALS = {
  verification: 3000,  // 3 seconds
  assessment: 5000,    // 5 seconds
  health: 30000,       // 30 seconds
};
```

---

## 11. Error Handling

```typescript
// Standard error response format
interface ApiError {
  detail: string | Array<{
    loc: string[];
    msg: string;
    type: string;
  }>;
}

// Error handler utility
export function parseApiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
      return detail.map(d => d.msg).join(', ');
    }
    return error.message;
  }
  return 'An unexpected error occurred';
}

// Retry logic for 500 errors
const MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 2000, 4000]; // exponential backoff
```

---

## 12. Next Steps

### Immediate Actions (This Week)

1. **Create API client layer** (`src/api/client.ts`)
2. **Create endpoint wrappers** (`src/api/endpoints/*.ts`)
3. **Create TypeScript types** (`src/api/types/*.ts`)
4. **Test backend connectivity** with health check
5. **Create first React Query hook** (`useSystems`)

### Validation Checklist

- [ ] Backend health check returns `{ status: "healthy" }`
- [ ] Can create system via POST `/api/v1/rmf/systems/`
- [ ] Can list systems via GET `/api/v1/rmf/systems/`
- [ ] Can upload artifact via POST `/api/v1/artifacts/upload`
- [ ] Can get workflow status via GET `/api/v1/rmf/systems/{id}/workflow`

---

*Document Version: 1.0*
*Last Updated: January 14, 2026*
