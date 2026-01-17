# RMF System Workspace Transformation — Progress Tracker

**Project:** CompanyPortal → RMF System Workspace
**Started:** December 30, 2025
**Status:** 🟢 Week 3 Complete

---

## Executive Summary

Transform `CompanyPortal.tsx` from an **artifact-centric** "upload → analyze" page into a **system-centric RMF workspace** aligned with NIST RMF steps (Prepare → Categorize → Select → Implement → Assess → Authorize → Monitor).

### Key Constraints
- ✅ Backend is still developing — frontend must work with localStorage initially
- ✅ Existing "Quick Verify" flow must remain functional (legacy mode)
- ✅ Pass/fail visibility **only** on Assessment page
- ✅ Human gates (Categorization lock, Baseline lock) must be explicit
- ✅ Reuse existing APIs: `artifactsApi`, `verificationApi`, `oscalApi`, `ghSentiApi`

---

## Week 1 Objectives (P0)

| # | Deliverable | Status | Owner | Notes |
|---|-------------|--------|-------|-------|
| 1 | `/company/*` nested routing + workspace shell | ✅ Done | — | CompanyWorkspace.tsx created |
| 2 | Local Systems Store (localStorage) | ✅ Done | — | systemsStore.ts with zustand |
| 3 | Systems List UI (`/company/systems`) | ✅ Done | — | SystemsList.tsx |
| 4 | Create System Wizard (`/company/systems/new`) | ✅ Done | — | CreateSystemWizard.tsx |
| 5 | Gating Engine (`computeGating()`) | ✅ Done | — | gatingEngine.ts |
| 6 | Quick Verify Legacy (`/company/quick-verify`) | ✅ Done | — | QuickVerifyLegacy.tsx |

---

## Week 2 Objectives (P1)

| # | Deliverable | Status | Owner | Notes |
|---|-------------|--------|-------|-------|
| 1 | System Overview Stepper (`/company/systems/:id/overview`) | ✅ Done | — | SystemOverview.tsx |
| 2 | Categorization Page + Lock (`/company/systems/:id/categorization`) | ✅ Done | — | CategorizationPage.tsx |
| 3 | Baseline Selection Page + Lock (`/company/systems/:id/baseline`) | ✅ Done | — | BaselinePage.tsx |
| 4 | Gating Engine updates for lock validation | ✅ Done | — | Updated gatingEngine.ts |
| 5 | Audit events for locks | ✅ Done | — | categorization_locked, baseline_locked |
| 6 | Routes added to CompanyWorkspace | ✅ Done | — | 3 new routes |

---

## Week 3 Objectives (P1) – Backend API Integration

**Backend Live**: https://rmf-backend-production.up.railway.app
**API Docs**: https://rmf-backend-production.up.railway.app/docs

| # | Deliverable | Status | Owner | Notes |
|---|-------------|--------|-------|-------|
| 1 | API client with Axios (`src/api/client.ts`) | ✅ Done | — | Base config + interceptors |
| 2 | RMF Systems endpoints (`src/api/endpoints/rmf-systems.ts`) | ✅ Done | — | CRUD + workflow + gates |
| 3 | Artifacts endpoints (`src/api/endpoints/artifacts.ts`) | ✅ Done | — | Upload + list + profiles |
| 4 | Verification endpoints (`src/api/endpoints/verification.ts`) | ✅ Done | — | Submit + poll + results |
| 5 | TypeScript interfaces (`src/api/types/*.ts`) | ✅ Done | — | Aligned with OpenAPI spec |
| 6 | React Query hooks (`src/hooks/useSystems.ts`) | ✅ Done | — | Full CRUD + workflow |
| 7 | React Query hooks (`src/hooks/useVerification.ts`) | ✅ Done | — | Submit + poll + flow |
| 8 | Backend connectivity verified | ✅ Done | — | API returns `{"status":"online"}` |
| 9 | Connect SystemsList to backend | ✅ Done | — | Hybrid mode with fallback |
| 10 | Connect Categorization to backend | ✅ Done | — | Submit + lock (Gate 1) |
| 11 | Connect Baseline to backend | ✅ Done | — | Submit + lock (Gate 2) |
| 12 | Build verified with all integrations | ✅ Done | — | No errors |
| 13 | SystemOverview backend integration | ✅ Done | — | Fetches from API first |
| 14 | CategorizationPage backend integration | ✅ Done | — | Fetches system + categorization |
| 15 | BaselinePage backend integration | ✅ Done | — | Fetches system + baseline |
| 16 | Dashboard with stats cards | ✅ Done | — | Total/Progress/Authorized/Action |

### Architecture Document
See `docs/FRONTEND_ARCHITECTURE.md` for complete integration plan.

---

### Week 2 Features Implemented

**System Overview Stepper:**
- RMF workflow progress visualization (9 steps)
- Status icons: ✅ complete, 🔒 locked, ⏳ in progress, 🔸 blocked
- "Next Action" card with CTA driven by gating engine
- System snapshot panel (categorization, baseline, sources)
- Recent activity feed from audit events

**Categorization Page:**
- NIST 800-60 information types (multi-select)
- FIPS 199 CIA impact dropdowns (Low/Moderate/High)
- Overall categorization computed from max CIA
- Privacy threshold / PIA questions
- Justification textarea (required)
- Human approval checkbox
- Lock confirmation dialog
- Read-only mode after lock with banner
- Audit event: `categorization_locked`

**Baseline Selection Page:**
- FedRAMP Low/Moderate/High radio cards
- Recommendation panel based on CIA impact
- Downgrade warning with extra justification required
- Rationale textarea (required)
- Human approval checkbox
- Lock confirmation dialog
- Read-only mode after lock with banner
- Audit event: `baseline_locked`

---

## Phase 1: Routing + Shell

### Goal
Convert `/company` from a single page to a workspace with nested routes.

### Tasks

- [ ] **1.1** Update `App.tsx` route from `path="/company"` to `path="/company/*"`
- [ ] **1.2** Create `CompanyWorkspace.tsx` layout component with:
  - Left sidebar navigation
  - Content outlet area
  - Active route highlighting
- [ ] **1.3** Create placeholder page components:
  - `CompanyDashboard.tsx` → `/company/dashboard`
  - `SystemsList.tsx` → `/company/systems`
  - `CreateSystemWizard.tsx` → `/company/systems/new`
  - `QuickVerifyLegacy.tsx` → `/company/quick-verify`
- [ ] **1.4** Add nested `<Routes>` inside `CompanyWorkspace.tsx`
- [ ] **1.5** Add redirect: `/company` → `/company/systems`
- [ ] **1.6** Verify refresh works on all routes (no 404)

### Navigation Structure

```
Company Workspace (Shell)
├── Dashboard
├── Systems
│   ├── List
│   └── New (wizard)
├── Quick Verify (Legacy)
└── Settings (placeholder)
```

### Acceptance Criteria

- [ ] Typing `/company/systems` loads systems list page
- [ ] `/company/quick-verify` renders current portal exactly as today
- [ ] Refreshing browser keeps you on the same route
- [ ] Sidebar highlights active route correctly

### Files to Create/Modify

| File | Action | Description |
|------|--------|-------------|
| `src/App.tsx` | Modify | Change route to `/company/*` |
| `src/pages/company/CompanyWorkspace.tsx` | Create | Layout shell with nav + outlet |
| `src/pages/company/CompanyDashboard.tsx` | Create | Dashboard placeholder |
| `src/pages/company/SystemsList.tsx` | Create | Systems list page |
| `src/pages/company/CreateSystemWizard.tsx` | Create | 3-step wizard |
| `src/pages/company/QuickVerifyLegacy.tsx` | Create | Move current CompanyPortal here |

---

## Phase 2: Local Systems Store

### Goal
Implement a stable System data model with localStorage persistence.

### Tasks

- [ ] **2.1** Create `src/lib/systemsStore.ts` with:
  - System interface/type definition
  - CRUD functions: `createSystem`, `updateSystem`, `deleteSystem`, `getSystem`, `listSystems`
  - localStorage persistence with versioning
  - Error handling for corrupted data
- [ ] **2.2** Define System schema (see below)
- [ ] **2.3** Add React context/hook for accessing store: `useSystemsStore()`
- [ ] **2.4** Test persistence across page refresh
- [ ] **2.5** Add migration support for schema version changes

### System Schema (Week 1 Minimum)

```typescript
interface System {
  // Identity
  id: string;                    // UUID
  name: string;
  description?: string;
  createdAt: string;             // ISO timestamp
  updatedAt: string;

  // RMF Governance Gates
  categorization: {
    status: 'draft' | 'locked';
    lockedBy?: string;
    lockedAt?: string;
    data?: {
      infoTypes?: string[];
      ciaImpact?: { confidentiality: string; integrity: string; availability: string };
      piaRequired?: boolean;
      notes?: string;
    };
  };

  baseline: {
    status: 'draft' | 'locked';
    level: 'low' | 'moderate' | 'high' | null;
    lockedBy?: string;
    lockedAt?: string;
    rationale?: string;
  };

  // Source Registration (NOT evaluated)
  sourcesRegistered: {
    uploads: Array<{
      id: string;
      type: 'sbom' | 'smart_contract' | 'oscal' | 'policy' | 'iac';
      artifactId?: string;
      filename?: string;
      source: 'file' | 'paste' | 'github';
      createdAt: string;
    }>;
    githubRepo?: string;
  };

  // Ingestion State
  ingestion: {
    status: 'not_started' | 'queued' | 'running' | 'completed' | 'failed';
    lastRunAt?: string;
    logs: string[];
    inventorySummary?: {
      componentCount?: number;
      dependencyCount?: number;
    };
  };

  // OSCAL Artifacts
  oscalArtifacts: {
    cd?: { url?: string; generatedAt?: string; valid?: boolean };
    ssp?: { url?: string; generatedAt?: string; valid?: boolean };
    sap?: { url?: string; generatedAt?: string; valid?: boolean };
    sar?: { url?: string; generatedAt?: string; valid?: boolean };
    poam?: { url?: string; generatedAt?: string; valid?: boolean };
    directoryUrl?: string;
  };

  // Assessment Runs
  assessmentRuns: Array<{
    id: string;
    status: 'queued' | 'running' | 'completed' | 'failed';
    startedAt: string;
    completedAt?: string;
    artifactHash?: string;
    directoryUrl?: string;
    summary?: {
      score?: number;
      passed?: number;
      failed?: number;
    };
  }>;

  // POA&M
  poam: {
    items: Array<{
      id: string;
      controlId: string;
      title: string;
      severity: 'low' | 'moderate' | 'high' | 'critical';
      owner?: string;
      dueDate?: string;
      status: 'open' | 'in_progress' | 'closed';
    }>;
  };

  // Authorization (append-only)
  authzDecisions: Array<{
    id: string;
    decision: 'authorized' | 'authorized_with_conditions' | 'not_authorized';
    conditions?: string;
    notes?: string;
    attested: boolean;
    by: string;
    at: string;
  }>;

  // Audit Events (frontend-captured)
  auditEvents: Array<{
    id: string;
    type: string;
    actor: string;
    at: string;
    detail?: string;
  }>;
}
```

### localStorage Structure

```typescript
const STORAGE_KEY = 'compliledger_systems_v1';

interface SystemsStoreData {
  version: 1;
  systems: System[];
  lastUpdated: string;
}
```

### Acceptance Criteria

- [ ] Create 2 systems → list shows both
- [ ] Delete removes a system
- [ ] Refresh persists systems
- [ ] Corrupted localStorage doesn't crash app (fallback to empty + warning)

---

## Phase 3: Systems List UI

### Goal
Build `/company/systems` page showing all systems with status and actions.

### Tasks

- [ ] **3.1** Create `SystemsList.tsx` component
- [ ] **3.2** Implement systems table/cards with columns:
  - System name
  - Created date
  - Status pill (from gating engine)
  - Actions (Open, Delete)
- [ ] **3.3** Add empty state UI
- [ ] **3.4** Add delete confirmation modal
- [ ] **3.5** Add "Create System" button → navigates to wizard
- [ ] **3.6** Wire up to systems store

### Status Pills (derived from gating)

| Status | Condition |
|--------|-----------|
| Draft | Default for new systems |
| Categorization Locked | `categorization.status === 'locked'` |
| Baseline Locked | `baseline.status === 'locked'` |
| Sources Registered | Has at least 1 upload |
| Ingestion Completed | `ingestion.status === 'completed'` |
| Assessment Ready | Gating allows assessment |
| Assessed | Has completed assessment run |
| Authorized | Has authz decision |

### Empty State

```
┌─────────────────────────────────────┐
│                                     │
│     📋 No systems yet               │
│                                     │
│     Create a system workspace to    │
│     begin RMF workflow.             │
│                                     │
│     [Create System]                 │
│                                     │
└─────────────────────────────────────┘
```

### Acceptance Criteria

- [ ] Empty state shows when no systems
- [ ] Systems display in list with correct status
- [ ] Delete works with confirmation
- [ ] Create button navigates to wizard

---

## Phase 4: Create System Wizard

### Goal
Build 3-step wizard at `/company/systems/new` for creating systems with source registration.

### Tasks

- [ ] **4.1** Create `CreateSystemWizard.tsx` with stepper UI
- [ ] **4.2** Implement Step 1: System Context
  - Name (required)
  - Description (optional)
  - Environment dropdown (optional)
  - Owner/team (optional)
- [ ] **4.3** Implement Step 2: Connect Sources
  - Reuse existing upload components
  - File upload
  - Paste upload
  - GitHub SBOM fetch (if available)
  - Show "Connected (Not Evaluated Yet)" labels
- [ ] **4.4** Implement Step 3: Review + Create
  - Summary of inputs
  - Create button
- [ ] **4.5** On create: save to store, redirect to systems list
- [ ] **4.6** Add validation (name required)

### Critical UI Copy

Step 2 must show this banner:
> "Sources are connected for documentation and traceability. Compliance evaluation happens only during Assessment."

### Source Registration Card

```
┌─────────────────────────────────────┐
│ 📄 sbom-example.json                │
│ Type: SBOM                          │
│ Status: Connected (Not Evaluated)   │
│ Uploaded: Dec 30, 2025 6:14 PM      │
│                                     │
│ [Remove]                            │
└─────────────────────────────────────┘
```

### Acceptance Criteria

- [ ] User can create system with no sources
- [ ] User can create system with SBOM attached
- [ ] Sources persist after refresh
- [ ] No analysis triggered during wizard
- [ ] Validation prevents empty name

---

## Phase 5: Gating Engine

### Goal
Implement `computeGating()` function that drives UI enable/disable states.

### Tasks

- [ ] **5.1** Create `src/lib/gatingEngine.ts`
- [ ] **5.2** Define gating result interface
- [ ] **5.3** Implement all gating rules
- [ ] **5.4** Add "next step" computation
- [ ] **5.5** Wire into Systems List for status pills
- [ ] **5.6** Wire into Overview page (Week 2) for CTAs

### Gating Result Interface

```typescript
interface GatingResult {
  allowed: boolean;
  reason?: string;      // Why blocked (for tooltip)
  nextAction?: string;  // CTA hint
  route?: string;       // Where to go
}

interface SystemGating {
  canLockCategorization: GatingResult;
  canLockBaseline: GatingResult;
  canStartIngestion: GatingResult;
  canGenerateCD: GatingResult;
  canGenerateSSP: GatingResult;
  canGenerateSAP: GatingResult;
  canRunAssessment: GatingResult;
  canGenerateSAR: GatingResult;
  canGeneratePOAM: GatingResult;
  canAuthorize: GatingResult;

  // Computed
  currentStep: string;
  nextStep: GatingResult;
  overallStatus: string;
}
```

### Gating Rules

| Action | Prerequisites |
|--------|---------------|
| Lock Categorization | Categorization data exists (or allow anytime for MVP) |
| Lock Baseline | Baseline level selected |
| Start Ingestion | At least 1 source registered |
| Generate CD | `ingestion.status === 'completed'` |
| Generate SSP | Categorization locked AND Baseline locked AND CD exists |
| Generate SAP | Baseline locked AND SSP exists |
| Run Assessment | SAP exists (strict) OR sources exist (MVP) |
| Generate SAR | Latest assessment run completed |
| Generate POA&M | SAR exists |
| Authorize | SSP + SAR + POA&M exist AND role is AO/Admin |

### Next Step Priority

1. Lock Categorization (if draft)
2. Lock Baseline (if draft)
3. Add Sources (if none)
4. Start Ingestion (if sources exist but not ingested)
5. Generate CD
6. Generate SSP
7. Generate SAP
8. Run Assessment
9. Generate SAR
10. Generate POA&M
11. Authorize

### Acceptance Criteria

- [ ] Every system shows coherent status pill
- [ ] New system shows "Draft / Next: Add sources" or similar
- [ ] Gating correctly blocks actions with reasons
- [ ] Next step computation works

---

## Phase 6: Quick Verify Legacy

### Goal
Preserve current CompanyPortal functionality under `/company/quick-verify`.

### Tasks

- [ ] **6.1** Create `QuickVerifyLegacy.tsx`
- [ ] **6.2** Move/copy current CompanyPortal JSX into it
- [ ] **6.3** Keep all existing state and logic intact
- [ ] **6.4** Add banner: "Legacy mode: artifact-centric quick verification"
- [ ] **6.5** Add link: "For RMF workflow, use Systems →"
- [ ] **6.6** Verify all existing functionality works

### Banner UI

```
┌─────────────────────────────────────────────────────────────┐
│ ℹ️ Legacy Mode                                              │
│ This is the artifact-centric quick verification flow.       │
│ For the full RMF workflow, use [Systems →]                  │
└─────────────────────────────────────────────────────────────┘
```

### Acceptance Criteria

- [ ] Legacy page renders all existing outputs (CD/SSP/SAP/SAR/POA&M)
- [ ] No regression in current user flow
- [ ] Deep links / reload don't break
- [ ] Upload → analyze → results works exactly as before

---

## Week 1 Day-by-Day Schedule

### Day 1: Routing + Shell
- [ ] Update App.tsx route
- [ ] Create CompanyWorkspace layout
- [ ] Add placeholder pages
- [ ] Verify navigation works

**Deliverable:** Navigate between pages

### Day 2: Local Systems Store
- [ ] Define System schema
- [ ] Implement localStorage persistence
- [ ] Create CRUD functions
- [ ] Add React hook

**Deliverable:** Systems persist across refresh

### Day 3: Systems List UI
- [ ] Build systems list component
- [ ] Empty state
- [ ] Delete modal
- [ ] Status pills (basic)

**Deliverable:** List shows systems from store

### Day 4: Create Wizard UI
- [ ] Stepper wizard (3 steps)
- [ ] Form validation
- [ ] Source registration UI
- [ ] Review and create

**Deliverable:** User creates systems via UI

### Day 5: Gating Engine + Polish
- [ ] Implement gating function
- [ ] Wire into Systems list
- [ ] Add Legacy banner
- [ ] Final testing

**Deliverable:** Systems list feels like RMF workflow starting line

---

## Week 1 Done Checklist

- [ ] `/company/*` routing works, refresh-safe
- [ ] Company workspace shell has nav + active highlights
- [ ] `/company/quick-verify` renders existing portal unchanged
- [ ] `/company/systems` lists systems with empty state + delete
- [ ] `/company/systems/new` wizard creates system and registers sources without analysis
- [ ] Systems persist via localStorage
- [ ] Gating engine exists and drives status + next action messaging
- [ ] No pass/fail is introduced in the new Systems UI

---

## Common Pitfalls to Avoid

❌ **Don't** trigger `verificationApi.submitByArtifact()` anywhere in Systems wizard
❌ **Don't** store "analysis results" globally; keep per-system state
❌ **Don't** mix legacy UI components into new pages
❌ **Don't** hardcode status strings—derive via gating engine
❌ **Don't** show pass/fail outside Assessment page

---

## Future Weeks Preview

### Week 2 (P1)
- Categorization page (lock UX)
- Baseline page (lock UX)
- System Overview with stepper

### Week 3 (P1)
- Assessment page wired to existing APIs
- OSCAL hub showing outputs (gated)

### Week 4 (P2)
- POA&M workspace
- Authorization capture (AO-only)
- Monitoring placeholder

---

## Technical Notes

### Existing APIs to Reuse

| API | Used In | Purpose |
|-----|---------|---------|
| `artifactsApi.upload` | Create Wizard Step 2 | Upload SBOM/Contract/OSCAL |
| `ghSentiApi.sbom` | Create Wizard Step 2 | Fetch SBOM from GitHub |
| `verificationApi.submitByArtifact` | Assessment page (Week 3) | Start verification |
| `verificationApi.summary` | Assessment page (Week 3) | Poll status |
| `verificationApi.reports` | Assessment page (Week 3) | Get OSCAL links |
| `oscalApi.assess` | Assessment page (Week 3) | OSCAL-specific assessment |
| `syncVerificationEdge` | Assessment page (Week 3) | Persist to Supabase |

### RBAC (Minimal for Week 1)

Store role in localStorage for MVP:
```typescript
type Role = 'system_owner' | 'compliance_lead' | 'developer' | 'auditor' | 'ao' | 'admin' | 'regulator';
```

Gate `/authorize` for `ao` and `admin` only.

---

## Change Log

| Date | Change | By |
|------|--------|-----|
| Dec 30, 2025 | Initial plan created | — |

