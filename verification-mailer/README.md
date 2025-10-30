# Verification Mailer (Railway)

Minimal Express service to watch verification runs and email a PDF report via Brevo.

Endpoints:
- POST /send-report
- POST /notify-run
- GET /health

## Environment variables
- MAILER_WEBHOOK_SECRET: shared token expected in `x-webhook-secret` header
- BREVO_API_KEY: Brevo (Sendinblue) API key
- BREVO_SENDER_EMAIL: verified sender email in Brevo
- BREVO_SENDER_NAME: sender name (default: CompliLedger)
- BACKEND_BASE_URL: your verifier backend (default: https://speedrun-lockin-production.up.railway.app)
- SUPABASE_URL: Supabase project URL (optional, used to call sync-verification)
- SUPABASE_ANON_KEY or SUPABASE_SERVICE_KEY: token to call Edge Function (optional)
- WATCH_TIMEOUT_MS: watcher timeout in ms (default: 900000)
- WATCH_POLL_MS: poll interval in ms (default: 4000)
- PORT: service port (default: 8080)

## Run locally
```
cd verification-mailer
npm install
npm run dev
```

Health check:
```
curl http://localhost:8080/health
```

Send a report (idempotent by verification_request_id):
```
curl -X POST http://localhost:8080/send-report \
  -H 'content-type: application/json' \
  -H "x-webhook-secret: $MAILER_WEBHOOK_SECRET" \
  -d '{
    "verification_request_id": "req-123",
    "artifact_hash": "abc123...",
    "user_email": "user@example.com",
    "compliance_profile": "FedRAMP High",
    "score": 76,
    "controls_passed": 28,
    "controls_failed": 8,
    "oscal": {
      "directory_url": "https://.../",
      "assessment_results": "https://.../assessment-results.json"
    },
    "chain": { "registry_tx_url": "https://explorer/tx/0xabc" }
  }'
```

Start a watcher:
```
curl -X POST http://localhost:8080/notify-run \
  -H 'content-type: application/json' \
  -H "x-webhook-secret: $MAILER_WEBHOOK_SECRET" \
  -d '{
    "verification_request_id": "req-123",
    "artifact_hash": "abc123...",
    "user_email": "user@example.com",
    "compliance_profile": "FedRAMP High"
  }'
```

## Notes
- PDF rendering uses pdf-lib for a simple starter PDF. Replace with pdfmake to match the frontend docDefinition (see project to-do).
- Idempotency is kept in memory (`sent` and `watchers` maps); use a persistent KV/DB for production.
- The service can optionally call Supabase `sync-verification` to set `status=completed` and let that function record `email_sent_at`.
