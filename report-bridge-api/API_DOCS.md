# Report Bridge API

Base URLs:

- Local: `http://localhost:3000`
- Production: `https://report-bridge-apis-production.up.railway.app`

This service stores and retrieves **full detailed compliance reports** keyed by an **artifact hash**.

## Environment

Set these variables (Railway / local `.env`):

- `DATABASE_URL` (required)
- `API_KEY` (required for write/delete)
- `ALLOWED_ORIGINS` (optional; comma-separated list). For local development, any `localhost` / `127.0.0.1` origin is allowed.
- `DATABASE_SSL` (optional; set `false` locally if your Postgres doesn’t support SSL)

## Data model

A report is stored as JSON under `reports.report` with these indexed metadata columns:

- `hash` (TEXT, primary key)
- `regulation_code` (TEXT)
- `overall_score` (INTEGER)
- `overall_status` (TEXT)
- `artifact_filename` (TEXT)
- `created_at`, `updated_at` (TIMESTAMPTZ)

## APIs (curl)

> Replace `API_KEY_VALUE` and `ARTIFACT_HASH`.

### API Docs (OpenAPI)

OpenAPI JSON:

```bash
curl -s https://report-bridge-apis-production.up.railway.app/openapi.json | jq
```

Swagger UI (browser):

`https://report-bridge-apis-production.up.railway.app/docs`

### Health

```bash
curl -s https://report-bridge-apis-production.up.railway.app/health | jq
```

### Store / Update a report (requires API key)

```bash
curl -s -X POST \
  https://report-bridge-apis-production.up.railway.app/reports/ARTIFACT_HASH \
  -H 'Content-Type: application/json' \
  -H 'x-api-key: API_KEY_VALUE' \
  --data-binary @report.json | jq
```

Expected response (example):

```json
{
  "ok": true,
  "hash": "...",
  "stored_at": "...",
  "report_id": "RPT-SP-78-003",
  "classification": "PARTIAL_MINOR_ISSUES",
  "regulation": {
    "code": "REG-SP",
    "name": "SEC Regulation S-P (Safeguards Rule)"
  },
  "overall": {
    "score": 78,
    "status": "PARTIAL",
    "grade": "C+",
    "risk_level": "MODERATE"
  },
  "breakdown": {
    "total": 12,
    "pass": 7,
    "fail": 3,
    "manual": 2
  },
  "counts": {
    "controls": 12,
    "findings": 2,
    "red_flags": 0
  },
  "artifact_filename": "smartcontract.sol"
}
```

### Fetch full report by hash

```bash
curl -s https://report-bridge-apis-production.up.railway.app/reports/ARTIFACT_HASH | jq
```

Response shape:

```json
{
  "hash": "...",
  "report_id": "RPT-SP-78-003",
  "classification": "PARTIAL_MINOR_ISSUES",
  "regulation": {
    "code": "REG-SP",
    "name": "SEC Regulation S-P (Safeguards Rule)",
    "version": "17 CFR 248.30",
    "effective_date": "2023-12-01",
    "description": "..."
  },
  "overall": {
    "score": 78,
    "status": "PARTIAL",
    "grade": "C+",
    "risk_level": "MODERATE",
    "compliance_percentage": 78,
    "summary": "..."
  },
  "breakdown": { "total": 12, "pass": 7, "fail": 3, "manual": 2 },
  "artifact": { "hash": "...", "filename": "smartcontract.sol", "type": "smart_contract" },
  "counts": { "controls": 12, "findings": 2, "red_flags": 0, "recommendations": 3 },
  "generated_at": "2026-01-18T00:00:00.000Z",
  "created_at": "...",
  "updated_at": "...",
  "report": { /* full report JSON */ }
}
```

### Fetch summary by hash (lighter)

```bash
curl -s https://report-bridge-apis-production.up.railway.app/reports/ARTIFACT_HASH/summary | jq
```

### List reports (paginated)

Defaults: `limit=20`, `offset=0`. Max `limit=100`.

```bash
curl -s 'https://report-bridge-apis-production.up.railway.app/reports?limit=20&offset=0' | jq
```

Filter by regulation:

```bash
curl -s 'https://report-bridge-apis-production.up.railway.app/reports?regulation_code=REG-SP&limit=20&offset=0' | jq
```

Filter by status:

```bash
curl -s 'https://report-bridge-apis-production.up.railway.app/reports?status=PASS&limit=20&offset=0' | jq
```

### Stats

```bash
curl -s https://report-bridge-apis-production.up.railway.app/stats | jq
```

### Delete report (requires API key)

```bash
curl -s -X DELETE \
  https://report-bridge-apis-production.up.railway.app/reports/ARTIFACT_HASH \
  -H 'x-api-key: API_KEY_VALUE' | jq
```

## Website Integration (fetch by artifact hash)

### 1) Minimal HTML + JS

Create a simple page where a user enters an artifact hash and fetches the report.

```html
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>CompliLedger - Fetch Report</title>
    <style>
      body { font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto; background:#0b0f19; color:#e5e7eb; }
      .card { max-width: 960px; margin: 32px auto; padding: 16px; border-radius: 14px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.10); }
      input { width: 100%; padding: 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.25); color:#fff; }
      button { margin-top: 10px; padding: 10px 14px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.12); background:#fff; color:#000; cursor:pointer; }
      pre { white-space: pre-wrap; word-break: break-word; font-size: 12px; background: rgba(0,0,0,0.35); padding: 12px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.10); }
    </style>
  </head>
  <body>
    <div class="card">
      <h2>Fetch Compliance Report</h2>
      <p>Enter artifact hash to retrieve the full report.</p>
      <input id="hash" placeholder="artifact hash (sha256)" />
      <button id="btn">Fetch</button>
      <div id="meta" style="margin-top:12px; opacity:0.85;"></div>
      <pre id="out"></pre>
    </div>

    <script>
      const API_BASE = 'https://report-bridge-apis-production.up.railway.app';

      async function fetchReport(hash) {
        const res = await fetch(`${API_BASE}/reports/${encodeURIComponent(hash)}`);
        if (!res.ok) {
          const msg = await res.text().catch(() => '');
          throw new Error(`HTTP ${res.status} ${msg}`);
        }
        return await res.json();
      }

      document.getElementById('btn').addEventListener('click', async () => {
        const hash = document.getElementById('hash').value.trim();
        document.getElementById('out').textContent = '';
        document.getElementById('meta').textContent = '';
        if (!hash) return;
        try {
          const data = await fetchReport(hash);
          document.getElementById('meta').textContent = `Score: ${data?.overall?.score ?? '—'} | Status: ${data?.overall?.status ?? '—'} | Regulation: ${data?.regulation?.code ?? '—'}`;
          document.getElementById('out').textContent = JSON.stringify(data.report, null, 2);
        } catch (e) {
          document.getElementById('out').textContent = String(e);
        }
      });
    </script>
  </body>
</html>
```

### 2) React integration (example)

```tsx
import { useState } from 'react';

const API_BASE = import.meta.env.VITE_BRIDGE_API_URL || 'https://report-bridge-apis-production.up.railway.app';

export function FetchReportByHash() {
  const [hash, setHash] = useState('');
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onFetch = async () => {
    setLoading(true);
    setError(null);
    setData(null);
    try {
      const r = await fetch(`${API_BASE}/reports/${encodeURIComponent(hash.trim())}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const json = await r.json();
      setData(json);
    } catch (e: any) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 900 }}>
      <h2>Fetch Report</h2>
      <input value={hash} onChange={(e) => setHash(e.target.value)} placeholder="artifact hash" />
      <button onClick={onFetch} disabled={!hash.trim() || loading}>
        {loading ? 'Fetching…' : 'Fetch'}
      </button>
      {error && <div style={{ color: 'red' }}>{error}</div>}
      {data && (
        <pre style={{ whiteSpace: 'pre-wrap' }}>{JSON.stringify(data.report, null, 2)}</pre>
      )}
    </div>
  );
}
```

## Notes

- Writes (`POST /reports/:hash`) require the `x-api-key` header.
- Reads are public by default.
- If you see CORS issues in local dev, ensure the frontend origin is `http://localhost:8080` and the API is running on `http://localhost:3000`.
