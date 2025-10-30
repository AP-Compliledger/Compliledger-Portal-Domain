# Mailing System (Path A) — Implementation To-Do

This document tracks the tasks to implement the webhook-enabled email delivery of Verification Reports with PDF attachments.

## 0) Prep
- Confirm access and credentials
  - Supabase: project URL, anon key, service role key
  - Brevo: API key, verified sender/domain
  - Railway: account/project ready for mailer service
- Repos
  - Proof-of-concept_Frontend (Supabase Edge Functions live here)
  - verification-mailer (Node/Express mailer + watcher)

## 1) DB migration (OSCAL + registry + email idempotency)
- Add columns to `public.user_verifications`:
  - `oscal_dir_url` text
  - `oscal_dir_cid` text
  - `oscal_files` jsonb
  - `registry_tx_url` text
  - `email_sent_at` timestamptz
- Indexes
  - `create index if not exists idx_user_verifications_status_email on public.user_verifications (status, email_sent_at);`
- (Optional) Observability table
  - `public.notification_events(id uuid pk, verification_request_id text, event_type text, meta jsonb, created_at timestamptz default now())`

## 2) Secrets / config
- Supabase Edge (Functions → Secrets)
  - `MAILER_WEBHOOK_URL`
  - `MAILER_WEBHOOK_SECRET`
  - `APP_WEB_BASE_URL`
  - Verify `SERVICE_ROLE_KEY`
- Railway (Mailer)
  - `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`
  - `MAILER_WEBHOOK_SECRET` (must match Supabase)
  - (Optional) `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`
  - (Optional) `PDF_SERVICE_KEY`

## 3) Railway mailer (Node/Express, pdfmake)
- Scaffold service
  - Dependencies: `express`, `pdfmake`, `zod` (or `valibot`), Node 20+ fetch, `express.json()`
  - Auth middleware via `MAILER_WEBHOOK_SECRET`
- Endpoints
  - `POST /notify-run`: start/update a watcher keyed by `verification_request_id`
    - Poll verification summary/reports until terminal success (completed or OSCAL dir discovered)
    - On success: (a) update Supabase with OSCAL/chain if needed, (b) call `sync-verification` completed, (c) render PDF, (d) email via Brevo
  - `POST /send-report`: render + send immediately with given payload
- Rendering (pdfmake)
  - Port UI docDefinition for brand parity
  - Include: artifact_hash, compliance_profile, score, controls_passed/failed, verified_at, OSCAL links, `registry_tx_url`
- Email (Brevo)
  - Subject: `Your Verification Report — {artifact_hash}`
  - Attachment: `CompliLedger_Verification_{artifact_hash}.pdf`
  - Idempotency by `verification_request_id`

## 4) Supabase Edge: sync-verification
- Accept `oscal` and `chain` fields; persist to DB
- Detect insert vs update and pending vs completed
- On first pending insert without watcher → `POST /notify-run`
- On first completed with `email_sent_at is null` → `POST /send-report` then set `email_sent_at`

## 5) Frontend updates
- During polling and completion, include in sync payloads:
  - `oscal`: `directory_url`, `directory_cid`, canonical file links
  - `chain`: `registry_tx_url`, and optional IDs

## 6) Testing
- Unit: mailer rendering + Brevo send (mock API)
- Edge: idempotent send on completed; watcher schedule on pending
- E2E: real run with closed tab → email delivered with PDF
- Long-pending case: timeout path tries reports once more; optional re-trigger (if allowed)

## 7) Ops / Backfill
- Query: runs where `status='completed' and email_sent_at is null`
- One-off backfill script: call `sync-verification` with `completed` to dispatch emails
- Logs/alerts in Railway and Supabase

## 8) Optional reliability
- Cron Edge Function: scan for `status='pending' and watch_scheduled_at is null` and trigger `/notify-run`

---
Owner: <assign>
Status: In progress
