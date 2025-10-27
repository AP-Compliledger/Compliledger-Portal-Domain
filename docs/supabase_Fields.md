 # Supabase Data Model and Integration Guide
 
 This document explains the Supabase schema used by this project, including tables, fields, constraints, triggers, RLS posture, and how we integrate with the external Feedback API (hosted on Railway). Share this with new contributors for fast onboarding.
 
 ---
 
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
       ($1, $2, $3, $4, $5, $6, $7, $8, $9)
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
   - Link external `feedback_user_id`:
     ```sql
     update public.contact_submissions
     set feedback_user_id = $1
     where id = $2 and feedback_user_id is distinct from $1;
     ```
 
 ---
 
 ### 2) public.feedback_entries
 Purpose: mirror of each feedback created via the Feedback API. Primary key equals the external feedback `id`.
 
 - Columns
   - `id` bigint primary key — external feedback id
   - `app_user_id` uuid null references `public.contact_submissions(id)` on delete set null
   - `feedback_user_id` uuid null — external feedback API `user_id`
   - `report_id` bigint null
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
     ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, coalesce($11, now()), coalesce($12, now()))
   on conflict (id) do update set
     app_user_id     = excluded.app_user_id,
     feedback_user_id= excluded.feedback_user_id,
     report_id       = excluded.report_id,
     rating          = excluded.rating,
     nps_rating      = excluded.nps_rating,
     comment         = excluded.comment,
     source          = excluded.source,
     consent         = excluded.consent,
     consented_at    = excluded.consented_at,
     updated_at      = excluded.updated_at;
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
     ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, coalesce($11, now()), coalesce($12, now()))
   on conflict (nft_proof_id) do update set
     feedback_id   = excluded.feedback_id,
     status        = excluded.status,
     token_id      = excluded.token_id,
     tx_hash       = excluded.tx_hash,
     chain         = excluded.chain,
     explorer_asset= excluded.explorer_asset,
     explorer_tx   = excluded.explorer_tx,
     minted_at     = excluded.minted_at,
     error_code    = excluded.error_code,
     updated_at    = excluded.updated_at;
   ```
 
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
 
 - Usage
   ```sql
   select * from public.v_user_feedback_snapshot where wallet_address = $1;
   select * from public.v_user_feedback_snapshot where lower(email) = lower($1);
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
 
 ## Change History (high level)
 
 - v1: Base `contact_submissions` with unique wallet/email, timestamps, `updated_at` trigger.
 - v2: Added `feedback_entries` and `feedback_nft_proofs` plus snapshot view.
 - v3: Recommended RLS posture and Edge Function write-path.
 
