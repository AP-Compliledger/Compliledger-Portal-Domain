# list-users

Lists users with basic profile info and verification aggregates to power an admin overview page.

- URL: `https://ovroxpqptnfvbmakvfoh.supabase.co/functions/v1/list-users`
- Methods: GET, POST (JSON body)
- Auth headers:
  - `apikey: $ANON_KEY`
  - `Authorization: Bearer $ANON_KEY`

## Parameters

- `q` string
  - Free-text search over `email`, `wallet_address`, `display_name`, `full_name`.
- `limit` number
  - Default 20.
- `offset` number
  - Default 0.
- `sort` string
  - `created_at | updated_at` (default: `created_at`).
- `order` string
  - `asc | desc` (default: `desc`).
- `include_status_breakdown` boolean
  - If true, returns per-status counts from `user_verifications`.
- `include_feedback_count` boolean
  - If true, returns feedback count from `feedback_entries`.
- `include_last_run_at` boolean
  - If true, returns `last_run_at` from most recent `user_verifications.created_at`.

## Response

```json
{
  "ok": true,
  "total": 3,
  "items": [
    {
      "id": "<UUID>",
      "wallet_address": "ALGOWALLET...",
      "email": "user@example.com",
      "display_name": null,
      "full_name": "Jane Doe",
      "created_at": "...",
      "updated_at": "...",
      "verification_count": 10,
      "verification_status_breakdown": { "completed": 9, "pending": 1 },
      "feedback_count": 3,
      "last_run_at": "2025-10-29T12:23:25.241825+00:00"
    }
  ]
}
```

## Examples

- GET with aggregates:
```bash
curl -G "$PROJECT_URL/functions/v1/list-users" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $ANON_KEY" \
  --data-urlencode "limit=10" \
  --data-urlencode "include_status_breakdown=true" \
  --data-urlencode "include_feedback_count=true" \
  --data-urlencode "include_last_run_at=true"
```

- GET with search and pagination:
```bash
curl -G "$PROJECT_URL/functions/v1/list-users" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $ANON_KEY" \
  --data-urlencode "q=arpit" \
  --data-urlencode "limit=5" \
  --data-urlencode "offset=0" \
  --data-urlencode "sort=created_at" \
  --data-urlencode "order=desc"
```

- POST (JSON):
```bash
curl -X POST "$PROJECT_URL/functions/v1/list-users" \
  -H "apikey: $ANON_KEY" \
  -H "Authorization: Bearer $ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "q": "arpit",
    "limit": 10,
    "include_status_breakdown": true,
    "include_feedback_count": true,
    "include_last_run_at": true
  }'
```

## Notes

- CORS enabled (OPTIONS handled). Safe to call from your admin UI.
- Aggregations are computed inside the function; no special DB extensions required.
- Use `id` from each item as the `app_user_id` for the `/snapshot` function.
