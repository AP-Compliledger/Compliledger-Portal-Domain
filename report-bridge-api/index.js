import express from "express";
import cors from "cors";
import pg from "pg";

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function loadDotEnvFileIfNeeded() {
  // Node does not load .env automatically; this keeps local dev working without extra deps.
  const hasApiKey = typeof process.env.API_KEY === "string" && process.env.API_KEY.trim().length > 0;
  const hasDbUrl = typeof process.env.DATABASE_URL === "string" && process.env.DATABASE_URL.trim().length > 0;
  if (hasApiKey && hasDbUrl) return;
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const envPath = path.join(__dirname, ".env");
    if (!fs.existsSync(envPath)) return;
    const raw = fs.readFileSync(envPath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim().replace(/^\uFEFF/, "");
      let value = trimmed.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      // Allow .env to fill missing OR empty values (empty strings are common in shells/hosting env)
      const existing = process.env[key];
      if (typeof existing === "undefined" || (typeof existing === "string" && existing.trim() === "")) {
        process.env[key] = value;
      }
    }
  } catch {
    // ignore .env parsing errors
  }
}

loadDotEnvFileIfNeeded();

const app = express();
app.use(express.json({ limit: "5mb" }));

// ✅ CORS: allow only your two websites (add localhost if needed)
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map(s => s.trim())
  .filter(Boolean);

// More permissive CORS for development - allow all localhost origins
app.use(cors({
  origin: function (origin, cb) {
    // allow non-browser clients (no origin)
    if (!origin) return cb(null, true);
    // Allow any localhost or 127.0.0.1 origin
    if (origin.includes("localhost") || origin.includes("127.0.0.1")) {
      return cb(null, true);
    }
    // Allow configured origins
    if (ALLOWED_ORIGINS.length > 0 && ALLOWED_ORIGINS.includes(origin)) {
      return cb(null, true);
    }
    // In development, allow all origins if no ALLOWED_ORIGINS configured
    if (ALLOWED_ORIGINS.length === 0) {
      return cb(null, true);
    }
    // Reject with null (not an error) to avoid 500
    return cb(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "x-api-key", "Authorization"],
}));

// ✅ Simple "1-day" write protection
function requireApiKey(req, res, next) {
  const expected = (process.env.API_KEY || "").trim();
  if (!expected) return res.status(500).json({ error: "API_KEY not set" });
  const got = req.headers["x-api-key"];
  if (got !== expected) return res.status(401).json({ error: "Unauthorized" });
  next();
}

// Optional API key - allows read without key but write requires key
function optionalApiKey(req, res, next) {
  const expected = (process.env.API_KEY || "").trim();
  req.hasApiKey = !!expected && req.headers["x-api-key"] === expected;
  next();
}

const { Pool } = pg;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false },
});

// Create table and run migrations
async function initDb() {
  // Create base table if not exists
  await pool.query(`
    CREATE TABLE IF NOT EXISTS reports (
      hash TEXT PRIMARY KEY,
      report JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Add new columns if they don't exist (migration for existing tables)
  const migrations = [
    `ALTER TABLE reports ADD COLUMN IF NOT EXISTS id SERIAL`,
    `ALTER TABLE reports ADD COLUMN IF NOT EXISTS report_type TEXT DEFAULT 'regulation_assessment'`,
    `ALTER TABLE reports ADD COLUMN IF NOT EXISTS regulation_code TEXT`,
    `ALTER TABLE reports ADD COLUMN IF NOT EXISTS overall_score INTEGER`,
    `ALTER TABLE reports ADD COLUMN IF NOT EXISTS overall_status TEXT`,
    `ALTER TABLE reports ADD COLUMN IF NOT EXISTS artifact_filename TEXT`,
    `ALTER TABLE reports ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW()`,
  ];

  for (const sql of migrations) {
    try {
      await pool.query(sql);
    } catch (err) {
      // Ignore errors for columns that already exist
      if (!err.message.includes('already exists')) {
        console.warn('Migration warning:', err.message);
      }
    }
  }

  // Add indexes (safe to run multiple times with IF NOT EXISTS)
  try {
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_reports_created_at ON reports(created_at DESC);`);
  } catch (err) { console.warn('Index warning:', err.message); }

  try {
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_reports_regulation_code ON reports(regulation_code);`);
  } catch (err) { console.warn('Index warning:', err.message); }

  try {
    await pool.query(`CREATE INDEX IF NOT EXISTS idx_reports_overall_status ON reports(overall_status);`);
  } catch (err) { console.warn('Index warning:', err.message); }

  console.log('Database initialized successfully');
}

initDb().catch(err => {
  console.error("DB init failed:", err);
  process.exit(1);
});

// OpenAPI specification
const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Report Bridge API",
    description: "API for storing and retrieving compliance reports by artifact hash. Part of the CompliLedger platform.",
    version: "1.0.0",
    contact: { name: "CompliLedger", url: "https://compliledger.com" }
  },
  servers: [
    { url: "https://report-bridge-apis-production.up.railway.app", description: "Production" },
    { url: "http://localhost:3000", description: "Local development" }
  ],
  paths: {
    "/health": {
      get: {
        summary: "Health check",
        description: "Check API and database connectivity",
        responses: {
          200: { description: "API is healthy", content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean" }, db: { type: "string" }, api_key_configured: { type: "boolean" }, timestamp: { type: "string" } } } } } },
          500: { description: "Database disconnected" }
        }
      }
    },
    "/reports/{hash}": {
      post: {
        summary: "Store or update a report",
        description: "Store a compliance report by artifact hash. Requires API key.",
        security: [{ ApiKeyAuth: [] }],
        parameters: [{ name: "hash", in: "path", required: true, schema: { type: "string" }, description: "Artifact hash (SHA-256)" }],
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", description: "Full compliance report JSON" } } } },
        responses: {
          200: { description: "Report stored successfully", content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean" }, hash: { type: "string" }, stored_at: { type: "string" }, regulation_code: { type: "string" }, overall_score: { type: "integer" }, overall_status: { type: "string" } } } } } },
          400: { description: "Invalid hash or report" },
          401: { description: "Unauthorized - invalid API key" },
          500: { description: "Server error" }
        }
      },
      get: {
        summary: "Fetch a report by hash",
        description: "Retrieve the full compliance report by artifact hash",
        parameters: [{ name: "hash", in: "path", required: true, schema: { type: "string" }, description: "Artifact hash (SHA-256)" }],
        responses: {
          200: { description: "Report found", content: { "application/json": { schema: { type: "object", properties: { hash: { type: "string" }, report: { type: "object" }, metadata: { type: "object" }, created_at: { type: "string" }, updated_at: { type: "string" } } } } } },
          404: { description: "Report not found" }
        }
      },
      delete: {
        summary: "Delete a report",
        description: "Delete a report by hash. Requires API key.",
        security: [{ ApiKeyAuth: [] }],
        parameters: [{ name: "hash", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Report deleted" }, 401: { description: "Unauthorized" }, 404: { description: "Not found" } }
      }
    },
    "/reports/{hash}/summary": {
      get: {
        summary: "Fetch report summary",
        description: "Get a lightweight summary of the report (no full report body)",
        parameters: [{ name: "hash", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { description: "Summary returned" }, 404: { description: "Not found" } }
      }
    },
    "/reports": {
      get: {
        summary: "List reports",
        description: "Paginated list of stored reports with optional filters",
        parameters: [
          { name: "limit", in: "query", schema: { type: "integer", default: 20 } },
          { name: "offset", in: "query", schema: { type: "integer", default: 0 } },
          { name: "regulation_code", in: "query", schema: { type: "string" } },
          { name: "status", in: "query", schema: { type: "string" } }
        ],
        responses: { 200: { description: "List of reports" } }
      }
    },
    "/stats": {
      get: {
        summary: "Report statistics",
        description: "Aggregate statistics about stored reports",
        responses: { 200: { description: "Stats returned" } }
      }
    }
  },
  components: {
    securitySchemes: {
      ApiKeyAuth: { type: "apiKey", in: "header", name: "x-api-key", description: "API key for write operations" }
    }
  }
};

// OpenAPI JSON endpoint
app.get("/openapi.json", (_, res) => {
  res.json(openApiSpec);
});

// Interactive docs page (Swagger UI)
app.get("/docs", (_, res) => {
  res.send(`<!DOCTYPE html>
<html><head>
  <title>Report Bridge API - Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
</head><body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>SwaggerUIBundle({ url: "/openapi.json", dom_id: "#swagger-ui" });</script>
</body></html>`);
});

// Health check with DB status
app.get("/health", async (_, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      ok: true,
      db: "connected",
      api_key_configured: (process.env.API_KEY || "").trim().length > 0,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, db: "disconnected", error: err.message });
  }
});

// Create/update report by hash
app.post("/reports/:hash", requireApiKey, async (req, res) => {
  try {
    const { hash } = req.params;
    const report = req.body;

    if (!hash || hash.length < 6) return res.status(400).json({ error: "Invalid hash" });
    if (!report || typeof report !== "object") return res.status(400).json({ error: "Invalid report JSON" });

    // Extract comprehensive metadata for indexed columns and response
    const regulationCode = report.regulation?.code || null;
    const regulationName = report.regulation?.displayName || report.regulation?.name || null;
    const overallScore = typeof report.overall?.score === "number" ? report.overall.score : null;
    const overallStatus = report.overall?.status || null;
    const overallGrade = report.overall?.grade || null;
    const riskLevel = report.overall?.riskLevel || null;
    const artifactFilename = report.metadata?.artifactFilename || report.artifact?.filename || null;
    const reportId = report.reportId || null;
    const classification = report.classification || null;
    const controlsCount = report.controls?.length || 0;
    const findingsCount = report.findings?.length || 0;
    const redFlagsCount = report.redFlags?.length || 0;
    const passCount = report.breakdown?.pass || 0;
    const failCount = report.breakdown?.fail || 0;
    const manualCount = report.breakdown?.manual || 0;

    await pool.query(
      `INSERT INTO reports(hash, report, regulation_code, overall_score, overall_status, artifact_filename)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (hash) DO UPDATE SET
         report = EXCLUDED.report,
         regulation_code = EXCLUDED.regulation_code,
         overall_score = EXCLUDED.overall_score,
         overall_status = EXCLUDED.overall_status,
         artifact_filename = EXCLUDED.artifact_filename,
         updated_at = NOW()`,
      [hash, report, regulationCode, overallScore, overallStatus, artifactFilename]
    );

    res.json({
      ok: true,
      hash,
      stored_at: new Date().toISOString(),
      report_id: reportId,
      classification,
      regulation: {
        code: regulationCode,
        name: regulationName
      },
      overall: {
        score: overallScore,
        status: overallStatus,
        grade: overallGrade,
        risk_level: riskLevel
      },
      breakdown: {
        total: controlsCount,
        pass: passCount,
        fail: failCount,
        manual: manualCount
      },
      counts: {
        controls: controlsCount,
        findings: findingsCount,
        red_flags: redFlagsCount
      },
      artifact_filename: artifactFilename
    });
  } catch (err) {
    console.error("Error storing report:", err);
    res.status(500).json({ error: "Failed to store report", details: err.message });
  }
});

// Fetch full report by hash
app.get("/reports/:hash", async (req, res) => {
  try {
    const { hash } = req.params;
    const r = await pool.query(
      `SELECT report, regulation_code, overall_score, overall_status, artifact_filename, created_at, updated_at
       FROM reports WHERE hash = $1`,
      [hash]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: "Not found", hash });

    const row = r.rows[0];
    const report = row.report;

    // Build comprehensive response with all available metadata
    res.json({
      hash,
      report_id: report.reportId || null,
      classification: report.classification || null,
      regulation: {
        code: row.regulation_code || report.regulation?.code || null,
        name: report.regulation?.displayName || report.regulation?.name || null,
        version: report.regulation?.version || null,
        effective_date: report.regulation?.effectiveDate || null,
        description: report.regulation?.description || null
      },
      overall: {
        score: row.overall_score ?? report.overall?.score ?? null,
        status: row.overall_status || report.overall?.status || null,
        grade: report.overall?.grade || null,
        risk_level: report.overall?.riskLevel || null,
        compliance_percentage: report.overall?.compliancePercentage || null,
        summary: report.overall?.summary || null
      },
      breakdown: report.breakdown || null,
      artifact: {
        hash: hash,
        filename: row.artifact_filename || report.artifact?.filename || null,
        type: report.artifact?.type || null
      },
      counts: {
        controls: report.controls?.length || 0,
        findings: report.findings?.length || 0,
        red_flags: report.redFlags?.length || 0,
        recommendations: report.recommendations?.length || 0
      },
      generated_at: report.generatedAt || null,
      created_at: row.created_at,
      updated_at: row.updated_at,
      report: report
    });
  } catch (err) {
    console.error("Error fetching report:", err);
    res.status(500).json({ error: "Failed to fetch report", details: err.message });
  }
});

// Fetch report summary by hash (lighter payload)
app.get("/reports/:hash/summary", async (req, res) => {
  try {
    const { hash } = req.params;
    const r = await pool.query(
      `SELECT report, regulation_code, overall_score, overall_status, created_at, updated_at
       FROM reports WHERE hash = $1`,
      [hash]
    );
    if (r.rowCount === 0) return res.status(404).json({ error: "Not found", hash });

    const row = r.rows[0];
    const report = row.report;
    const summary = {
      hash,
      reportId: report.reportId,
      classification: report.classification,
      overall: report.overall,
      regulation: report.regulation,
      breakdown: report.breakdown,
      findingsCount: report.findings?.length || 0,
      redFlagsCount: report.redFlags?.length || 0,
      controlsCount: report.controls?.length || 0,
      generatedAt: report.generatedAt,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
    res.json(summary);
  } catch (err) {
    console.error("Error fetching report summary:", err);
    res.status(500).json({ error: "Failed to fetch report summary", details: err.message });
  }
});

// List all reports (paginated)
app.get("/reports", optionalApiKey, async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = parseInt(req.query.offset) || 0;
    const regulationCode = req.query.regulation_code || null;
    const status = req.query.status || null;

    let query = `SELECT hash, regulation_code, overall_score, overall_status, artifact_filename, created_at, updated_at FROM reports`;
    const params = [];
    const conditions = [];

    if (regulationCode) {
      params.push(regulationCode);
      conditions.push(`regulation_code = $${params.length}`);
    }
    if (status) {
      params.push(status);
      conditions.push(`overall_status = $${params.length}`);
    }

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(" AND ")}`;
    }
    query += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, offset);

    const r = await pool.query(query, params);

    // Get total count
    let countQuery = `SELECT COUNT(*) FROM reports`;
    if (conditions.length > 0) {
      countQuery += ` WHERE ${conditions.join(" AND ")}`;
    }
    const countResult = await pool.query(countQuery, params.slice(0, -2));
    const total = parseInt(countResult.rows[0].count);

    res.json({
      reports: r.rows,
      pagination: {
        total,
        limit,
        offset,
        has_more: offset + r.rows.length < total
      }
    });
  } catch (err) {
    console.error("Error listing reports:", err);
    res.status(500).json({ error: "Failed to list reports", details: err.message });
  }
});

// Delete report by hash (requires API key)
app.delete("/reports/:hash", requireApiKey, async (req, res) => {
  try {
    const { hash } = req.params;
    const r = await pool.query(`DELETE FROM reports WHERE hash = $1 RETURNING hash`, [hash]);
    if (r.rowCount === 0) return res.status(404).json({ error: "Not found", hash });
    res.json({ ok: true, deleted: hash });
  } catch (err) {
    console.error("Error deleting report:", err);
    res.status(500).json({ error: "Failed to delete report", details: err.message });
  }
});

// Stats endpoint
app.get("/stats", async (_, res) => {
  try {
    const totalResult = await pool.query(`SELECT COUNT(*) FROM reports`);
    const byStatusResult = await pool.query(
      `SELECT overall_status, COUNT(*) as count FROM reports GROUP BY overall_status`
    );
    const byRegulationResult = await pool.query(
      `SELECT regulation_code, COUNT(*) as count FROM reports WHERE regulation_code IS NOT NULL GROUP BY regulation_code`
    );
    const avgScoreResult = await pool.query(
      `SELECT AVG(overall_score) as avg_score FROM reports WHERE overall_score IS NOT NULL`
    );

    res.json({
      total_reports: parseInt(totalResult.rows[0].count),
      by_status: byStatusResult.rows.reduce((acc, r) => ({ ...acc, [r.overall_status || "unknown"]: parseInt(r.count) }), {}),
      by_regulation: byRegulationResult.rows.reduce((acc, r) => ({ ...acc, [r.regulation_code]: parseInt(r.count) }), {}),
      average_score: avgScoreResult.rows[0].avg_score ? parseFloat(avgScoreResult.rows[0].avg_score).toFixed(1) : null,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error("Error fetching stats:", err);
    res.status(500).json({ error: "Failed to fetch stats", details: err.message });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Report Bridge API listening on port ${port}`);
  console.log(`[config] DATABASE_URL: ${process.env.DATABASE_URL ? "set" : "missing"}`);
  console.log(`[config] API_KEY: ${process.env.API_KEY ? "set" : "missing"}`);
});
