# Supabase Edge Functions (Project ovroxpqptnfvbmakvfoh)

This folder documents the Edge Functions under `supabase/functions` and how to invoke them from CLI or your admin UI.

- Base URL: `https://ovroxpqptnfvbmakvfoh.supabase.co/functions/v1`
- Auth: pass both headers with your anon key
  - `apikey: $ANON_KEY`
  - `Authorization: Bearer $ANON_KEY`

## Functions

- `list-users`
  - Lists users from `public.contact_submissions` with basic info and verification aggregates.
  - See: `docs/functions/list-users.md`

- `snapshot`
  - Returns a per-user snapshot: profile, runs, feedback, and optionally NFT proofs.
  - See: `docs/functions/snapshot.md`

- `sync-verification`
  - Mirrors verification run state into `public.user_verifications`.
  - Accepts early/mid-run updates and final completion.

- `sync-feedback`
  - Mirrors feedback and consent into `public.feedback_entries`, links to runs, and backfills `contact_submissions.feedback_user_id`.

## Deployment

Deploy any function:

```bash
supabase functions deploy <name>
```

List functions:

```bash
supabase functions list
```

## Quick test

- List users (GET):
```bash
curl -G "$PROJECT_URL/functions/v1/list-users" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $ANON_KEY" \
  --data-urlencode "limit=10" \
  --data-urlencode "include_status_breakdown=true" \
  --data-urlencode "include_feedback_count=true" \
  --data-urlencode "include_last_run_at=true"
```

- Per-user snapshot (GET):
```bash
curl -G "$PROJECT_URL/functions/v1/snapshot" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $ANON_KEY" \
  --data-urlencode "app_user_id=<UUID>" \
  --data-urlencode "include=runs,feedback,nft"
```

## Notes

- CORS is enabled for all functions (OPTIONS handled).
- Internally, functions use the Service Role key (from env) to bypass RLS where needed.
- Use the anon key for invocation from CLI or your admin UI.
