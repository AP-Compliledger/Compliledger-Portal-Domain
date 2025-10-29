# snapshot

Returns a per-user snapshot for admin/monitoring UIs: user profile, verification runs, feedback entries, and optional NFT proofs.

- URL: `https://ovroxpqptnfvbmakvfoh.supabase.co/functions/v1/snapshot`
- Methods: GET, POST (JSON body)
- Auth headers:
  - `apikey: $ANON_KEY`
  - `Authorization: Bearer $ANON_KEY`

## Parameters

Use any one of the following identifiers (prefer `app_user_id`):
- `app_user_id` string (UUID of `public.contact_submissions.id`)
- `wallet_address` string
- `email` string

Other options:
- `include` string (comma list): `runs,feedback,nft` (default: all)
- `limit_runs` number (default 20)
- `offset_runs` number (default 0)
- `limit_feedback` number (default 50)
- `offset_feedback` number (default 0)

## Response

```json
{
  "ok": true,
  "user": {
    "id": "<UUID>",
    "email": "user@example.com",
    "wallet_address": "ALGOWALLET...",
    "feedback_user_id": "<UUID|null>",
    "created_at": "...",
    "updated_at": "..."
  },
  "runs": [
    {
      "id": "<UUID>",
      "artifact_id": "<UUID>",
      "artifact_hash": "hex...",
      "verification_request_id": "<UUID>",
      "status": "pending|completed|failed|...",
      "compliance_profile": "FedRAMP High",
      "score": 78,
      "controls_passed": 28,
      "controls_failed": 8,
      "verified_at": "2025-10-28T...",
      "created_at": "...",
      "updated_at": "..."
    }
  ],
  "feedback": [
    {
      "id": 27,
      "verification_run_id": "<UUID|null>",
      "feedback_user_id": "<UUID|null>",
      "report_id": null,
      "rating": 5,
      "nps_rating": 10,
      "comment": "string",
      "source": "modal",
      "consent": true,
      "consented_at": "2025-10-28T...",
      "created_at": "...",
      "updated_at": "...",
      "nft_proofs": [
        {
          "nft_proof_id": 1001,
          "status": "PENDING|SUCCESS|FAILED",
          "token_id": "123",
          "tx_hash": "...",
          "created_at": "...",
          "updated_at": "..."
        }
      ]
    }
  ]
}
```

## Examples

- GET by `app_user_id`:
```bash
curl -G "$PROJECT_URL/functions/v1/snapshot" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $ANON_KEY" \
  --data-urlencode "app_user_id=<UUID>" \
  --data-urlencode "include=runs,feedback,nft" \
  --data-urlencode "limit_runs=20" \
  --data-urlencode "limit_feedback=50"
```

- GET by `wallet_address`:
```bash
curl -G "$PROJECT_URL/functions/v1/snapshot" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $ANON_KEY" \
  --data-urlencode "wallet_address=ALGOWALLET..." \
  --data-urlencode "include=runs"
```

- POST (JSON):
```bash
curl -X POST "$PROJECT_URL/functions/v1/snapshot" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "app_user_id": "<UUID>",
    "include": "runs,feedback,nft",
    "limit_runs": 20,
    "limit_feedback": 50
  }'
```

## Notes

- CORS enabled (OPTIONS handled). Safe to call from your admin UI.
- If identifiers don’t resolve to a user, returns 400 with `{ ok: false, error: "user not found for provided identifiers" }`.
- The function resolves `app_user_id` from wallet or email if not provided.
- Feedback rows may include `nft_proofs` when `include` contains `nft`.
