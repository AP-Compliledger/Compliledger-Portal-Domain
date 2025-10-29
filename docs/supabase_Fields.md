 # Supabase Data Model and Integration Guide

This document explains the Supabase schema used by this project, including tables, fields, constraints, triggers, RLS posture, and how we integrate with the external Feedback API (hosted on Railway). Share this with new contributors for fast onboarding.

---

## Quick overview and ERD

High level entities and relations:

```
contact_submissions (User)
  id (uuid) PK
  └─< user_verifications (Run)
        id (uuid) PK, app_user_id (fk -> contact_submissions.id)
        └─< feedback_entries (Feedback)
              id (bigint) PK (external feedback id), verification_run_id (fk -> user_verifications.id)
                  └─? feedback_nft_proofs (NFT Proof)
                        nft_proof_id (bigint) PK, feedback_id (fk -> feedback_entries.id)
```

- One user → many verification runs.
- Each run may have zero or more feedback entries (we usually read the latest).
- Each feedback may have zero or one NFT proof (on delete of feedback, proof cascades).

## Environments and Clients

 - Frontend env vars
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
 - Client creation: `src/lib/supabase.ts`
   - Browser-only anon client, no Supabase Auth session (persistSession: false).
 - Server-side access
   - Supabase Edge Functions (service role) should perform writes to feedback tables and managed updates to profiles.

 ---

 ## Tables

 ### 1) public.contact_submissions
 Purpose: wallet-first user profile captured by the Auth modal (`AuthGate`), plus linkage to feedback user identity.

 - Columns
   - `id` uuid primary key, default `gen_random_uuid()`
   - `wallet_address` text not null, unique
   - `full_name` text not null
   - `email` text not null (unique by `lower(email)`)
   - `company` text not null
   - `role` text not null
   - `message` text not null
   - `consent` boolean not null default false
   - `display_name` text null
   - `feedback_user_id` uuid null
     - External Feedback API `user_id`, linked after first feedback
   - `ip_address` inet null
   - `last_login_ip` inet null
   - `metadata` jsonb null (optional fallback used by older flows)
   - `created_at` timestamptz not null default now()
   - `updated_at` timestamptz not null default now()

 - Constraints and indexes
   - Primary key: `(id)`
   - Unique: `(wallet_address)`
   - Unique: `(lower(email))`
   - Index: `(feedback_user_id)`

 - Triggers
   - `contact_submissions_set_updated_at` → maintains `updated_at` on update

 - Typical operations
  - Upsert on signup (unique wallet enforces identity):
    ```sql
    insert into public.contact_submissions
      (wallet_address, full_name, email, company, role, message, consent, display_name, ip_address)
    values
      ('WALLET_X', 'Jane Doe', 'jane@company.com', 'Company', 'Role', 'msg', true, 'Jane', '203.0.113.10')
    on conflict (wallet_address) do update set
      full_name   = excluded.full_name,
      email       = excluded.email,
      company     = excluded.company,
      role        = excluded.role,
      message     = excluded.message,
      consent     = excluded.consent,
      display_name= excluded.display_name,
      ip_address  = excluded.ip_address,
      updated_at  = now()
    returning *;
    ```
  - Link external `feedback_user_id` (SQL Editor example):
    ```sql
    update public.contact_submissions
    set feedback_user_id = '224b37e0-3f36-4229-9adb-1f6fd1f3ae21'::uuid
    where id = '63bad881-e8bc-4644-aa74-ed99572375da'::uuid
      and feedback_user_id is distinct from '224b37e0-3f36-4229-9adb-1f6fd1f3ae21'::uuid;
    ```
  - Note: In Edge Functions you may use prepared statements with `$1..$N` placeholders; in Supabase SQL editor prefer literals/CTEs as above.

 ---

 ### 2) public.feedback_entries
 Purpose: mirror of each feedback created via the Feedback API. Primary key equals the external feedback `id`.

 - Columns
   - `id` bigint primary key — external feedback id
   - `app_user_id` uuid null references `public.contact_submissions(id)` on delete set null
   - `feedback_user_id` uuid null — external feedback API `user_id`
   - `report_id` associated with artifact hash(as the feedback is only visible after the compliance verification is completed so we have artifact hash)
   - `rating` smallint null check 1..5
   - `nps_rating` smallint null
   - `comment` text null
   - `source` text null (e.g., `modal`)
   - `consent` boolean null
   - `consented_at` timestamptz null
   - `created_at` timestamptz not null default now()
   - `updated_at` timestamptz not null default now()

 - Indexes and triggers
   - Indexes: `(app_user_id)`, `(feedback_user_id)`
   - Trigger: `feedback_entries_set_updated_at` → maintains `updated_at`

 - Typical upsert (Edge Function)
  ```sql
  insert into public.feedback_entries
    (id, app_user_id, feedback_user_id, report_id, rating, nps_rating, comment, source, consent, consented_at, created_at, updated_at)
  values
    (90001, '63bad881-e8bc-4644-aa74-ed99572375da'::uuid, null, null, 5, 9, 'Great flow. Clear results.', 'modal', false, null, now(), now())
  on conflict (id) do update set
    app_user_id       = excluded.app_user_id,
    feedback_user_id  = excluded.feedback_user_id,
    report_id         = excluded.report_id,
    rating            = excluded.rating,
    nps_rating        = excluded.nps_rating,
    comment           = excluded.comment,
    source            = excluded.source,
    consent           = excluded.consent,
    consented_at      = excluded.consented_at,
    updated_at        = excluded.updated_at;
  ```
  - Link feedback to a verification run:
    ```sql
    update public.feedback_entries
    set verification_run_id = '15759940-e1eb-4d5d-9de6-17da755634bd'::uuid
    where id = 90001;
    ```

 ---

 ### 3) public.feedback_nft_proofs
 Purpose: mirror of NFT minting records for a feedback entry.

 - Columns
   - `nft_proof_id` bigint primary key — external nft_proof_id
   - `feedback_id` bigint not null references `public.feedback_entries(id)` on delete cascade
   - `status` text not null check in ('PENDING','SUCCESS','FAILED')
   - `token_id` text null
   - `tx_hash` text null
   - `chain` text null
   - `explorer_asset` text null
   - `explorer_tx` text null
   - `minted_at` timestamptz null
   - `error_code` text null
   - `created_at` timestamptz not null default now()
   - `updated_at` timestamptz not null default now()

 - Constraints and triggers
  - Unique: `(feedback_id)` — at most one proof per feedback
  - Index: `(feedback_id)`
  - Trigger: `feedback_nft_proofs_set_updated_at` → maintains `updated_at`

- Typical upsert (Edge Function)
  ```sql
  insert into public.feedback_nft_proofs
    (nft_proof_id, feedback_id, status, token_id, tx_hash, chain, explorer_asset, explorer_tx, minted_at, error_code, created_at, updated_at)
  values
    (80001, 90001, 'PENDING', null, null, null, null, null, null, null, now(), now())
  on conflict (nft_proof_id) do update set
    feedback_id    = excluded.feedback_id,
    status         = excluded.status,
    token_id       = excluded.token_id,
    tx_hash        = excluded.tx_hash,
    chain          = excluded.chain,
    explorer_asset = excluded.explorer_asset,
    explorer_tx    = excluded.explorer_tx,
    minted_at      = excluded.minted_at,
    error_code     = excluded.error_code,
    updated_at     = excluded.updated_at;
  ```
---

### 4) public.user_verifications
Purpose: stores each verification/compliance run for a user. Supports multiple runs per user and per artifact. Designed to be updated as the run progresses.

- Columns
  - `id` uuid primary key default `gen_random_uuid()`
  - `app_user_id` uuid not null references `public.contact_submissions(id)` on delete cascade
  - `artifact_id` text not null
  - `artifact_hash` text not null
  - `verification_request_id` text not null unique
  - `status` text not null default 'pending' check in ('pending','completed','failed','unknown')
  - `compliance_profile` text null (e.g., 'fedramp_high')
  - `score` numeric null
  - `controls_passed` int null
  - `controls_failed` int null
  - `verified_at` timestamptz null
  - `created_at` timestamptz not null default now()
  - `updated_at` timestamptz not null default now()

- Indexes & Triggers
  - Unique: `(verification_request_id)`
  - Index: `(app_user_id)`
  - Index: `(artifact_hash)`
  - Index: `(app_user_id, artifact_hash, created_at desc)`
  - Trigger: `user_verifications_set_updated_at` maintains `updated_at`

- Typical UPSERTs (Edge Function)
  ```sql
  insert into public.user_verifications
    (app_user_id, artifact_id, artifact_hash, verification_request_id, status, compliance_profile, verified_at)
  values
    ('63bad881-e8bc-4644-aa74-ed99572375da'::uuid, 'art-sbom-001', 'QmHash001', 'req_demo_001', 'pending', 'fedramp_high', null)
  on conflict (verification_request_id) do update set
    status             = excluded.status,
    compliance_profile = excluded.compliance_profile,
    verified_at        = excluded.verified_at,
    updated_at         = now()
  returning id;
  ```
  - Mark as completed:
    ```sql
    update public.user_verifications
    set status = 'completed', verified_at = now(), score = 87, controls_passed = 42, controls_failed = 5
    where verification_request_id = 'req_demo_001'
    returning id, status, verified_at;
    ```

- Relationship to feedback
  - `public.feedback_entries.verification_run_id` (uuid) references `public.user_verifications(id)` on delete set null.
  - This enables feedback per verification run.

---

## Views

### public.v_user_feedback_snapshot
Purpose: compact “last-known state” for a user by wallet or email, aggregating the latest feedback and NFT proof.

- Columns
  - `app_user_id` uuid
  - `wallet_address` text
  - `email` text
  - `display_name` text
  - `feedback_user_id` uuid
  - `last_feedback_id` bigint
  - `last_nft_proof_id` bigint
  - `last_nft_status` text
  - `last_token_id` text
  - `last_tx_hash` text
  - `last_chain` text
  - `last_updated_at` timestamptz

 - Usage (SQL Editor examples)
  ```sql
  select * from public.v_user_feedback_snapshot
  where wallet_address = 'B2JPUH6GITTBOTEZVY2SAO4MKF7PCFHKTUMDLMMO5SLFCHYUKRFMOPQIT4';

  select * from public.v_user_feedback_snapshot
  where lower(email) = lower('arpit@gmail.com');
  ```

 ---

 ## RLS Posture (Recommended)

 - Enable RLS on all three tables and avoid anon policies by default. Service role (Edge Functions) bypasses RLS.
   ```sql
   alter table public.contact_submissions    enable row level security;
   alter table public.feedback_entries       enable row level security;
   alter table public.feedback_nft_proofs    enable row level security;
   ```
 - Demo-only option: allow anon `insert` into `contact_submissions` to collect profiles; keep feedback tables service-only.

 ---

 ## Integration Flow (Edge Functions)

 - Endpoints (suggested)
   - `POST /sync-feedback`
     - Inputs: payload from Feedback API (id, user_id, rating, nps_rating, comment, source, consent, consented_at) and a user hint (wallet or email).
     - Action: resolve `app_user_id`, upsert `feedback_entries`, set `contact_submissions.feedback_user_id` if missing.
   - `POST /sync-nft`
     - Inputs: nft payload (nft_proof_id, feedback_id, status, token/tx/chain/explorer, minted_at, error_code).
     - Action: upsert `feedback_nft_proofs`.
   - `GET /snapshot?wallet=...|email=...`
     - Output: one row from `v_user_feedback_snapshot` for UI display.

 - Minimal FE sequence
   1) `AuthGate` upserts `contact_submissions`, keep returned `id` as `app_user_id`.
   2) On feedback create/update: call Railway → then Edge Function `/sync-feedback`.
   3) On mint and while polling: call Edge Function `/sync-nft` with latest status.
   4) Show IDs/status using `/snapshot`.

---

## Operational Notes

 - Duplicates
   - Wallets are unique; emails are unique case-insensitively (`lower(email)`).
 - Triggers
   - If `updated_at` is not changing, recreate the `moddatetime` triggers.
 - Backfills
   - When adding `id` to existing rows, backfill with `gen_random_uuid()` before adding the PK.
 - PII hygiene
   - Minimize localStorage PII (store wallet + a small auth flag; fetch details via Edge Functions).

---

## Quick Validation Queries

 ```sql
 -- Recent contact rows
 select id, wallet_address, email, display_name, created_at, updated_at
 from public.contact_submissions
 order by created_at desc limit 5;

 -- Latest feedback & NFT
 select * from public.feedback_entries order by updated_at desc limit 5;
 select * from public.feedback_nft_proofs order by updated_at desc limit 5;

 -- Snapshot by wallet
  select * from public.v_user_feedback_snapshot where wallet_address = 'WALLET_EXAMPLE';
  ```

---

## End-to-end data flow (how the app uses the DB)

- Signup/Login (AuthGate)
  - Upserts `contact_submissions` using unique `wallet_address`.
  - Stores returned `id` as `app_user_id` on the client.
- Submit verification (CompanyPortal)
  - Backend responds with `verification_request_id`, `artifact_id`, `artifact_hash`.
  - Edge Function upserts `user_verifications` (status `pending`) and returns `verification_run_id`.
- Polling completion
  - Edge Function updates `user_verifications` (status `completed`/`failed`, `verified_at`, optional score/counters).
- Feedback per run
  - Railway Feedback API returns feedback `id` (external) → Edge Function upserts `feedback_entries` and sets `verification_run_id`.
- Optional mint
  - Mint endpoint returns `nft_proof_id` → Edge Function upserts `feedback_nft_proofs` linked to the feedback.
- Display
  - UI reads a snapshot or lists runs by `app_user_id` and joins latest feedback.

---

## Troubleshooting (common errors)

- 42501: row-level security violation
  - You are using anon key while RLS denies the action. Use Service Role key (server-side) or add a policy (not recommended for prod).
- 23505: duplicate key value
  - Unique constraint failed (e.g., same email ignoring case, same verification_request_id). Use UPSERT or adjust keys.
- 23502: null value violates not-null constraint
  - Required columns (e.g., `company`) must be provided in inserts.
- 42P02: there is no parameter $1
  - SQL Editor does not support `$1..$N` in ad-hoc queries. Use literals or CTEs. `$1..$N` is fine in Edge Functions/prepared statements.

---

## Local testing

- Script: `scripts/test-supabase-verifications.mjs`
  - Requires env: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
  - Seeds two runs for one user and attaches feedback to each, then prints a joined summary.
  - Run: `node scripts/test-supabase-verifications.mjs`

 ## Change History (high level)

 - v1: Base `contact_submissions` with unique wallet/email, timestamps, `updated_at` trigger.
 - v2: Added `feedback_entries` and `feedback_nft_proofs` plus snapshot view.

