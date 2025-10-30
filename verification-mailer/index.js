// Minimal Railway Mailer/Watcher service (Path A)
// Endpoints:
// - POST /send-report  { verification_request_id, artifact_hash, user_email, compliance_profile?, score?, controls_passed?, controls_failed?, registry_tx_url?, oscal?, chain? }
// - POST /notify-run   { verification_request_id, artifact_hash, user_email?, app_user_id?, compliance_profile?, oscal? }

import 'dotenv/config';
import express from 'express';
import pino from 'pino';
import { z } from 'zod';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const PORT = process.env.PORT || 8081;
const MAILER_WEBHOOK_SECRET = process.env.MAILER_WEBHOOK_SECRET || '';
const BREVO_API_KEY = process.env.BREVO_API_KEY || '';
const BREVO_SENDER_EMAIL = process.env.BREVO_SENDER_EMAIL || '';
const BREVO_SENDER_NAME = process.env.BREVO_SENDER_NAME || 'CompliLedger';
const BACKEND_BASE_URL = process.env.BACKEND_BASE_URL || 'https://speedrun-lockin-production.up.railway.app';
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_KEY || '';
const WATCH_TIMEOUT_MS = Number(process.env.WATCH_TIMEOUT_MS || 15 * 60 * 1000);
const WATCH_POLL_MS = Number(process.env.WATCH_POLL_MS || 4000);

const logger = pino({ transport: { target: 'pino-pretty' }, level: process.env.LOG_LEVEL || 'info' });

const app = express();
app.use(express.json({ limit: '1mb' }));

// Simple auth middleware
app.use((req, res, next) => {
  if (req.path === '/health') return next();
  const sec = req.get('x-webhook-secret') || '';
  if (!MAILER_WEBHOOK_SECRET || sec === MAILER_WEBHOOK_SECRET) return next();
  res.status(401).json({ error: 'unauthorized' });
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// In-memory idempotency maps (starter; replace with durable store for prod)
const sent = new Map(); // key: verification_request_id -> true
const watchers = new Map(); // key: verification_request_id -> { stop: fn }

// Zod schemas
const OscalSchema = z.object({
  directory_url: z.string().url().optional(),
  directory_cid: z.string().optional(),
  component_definition: z.string().url().optional(),
  assessment_plan: z.string().url().optional(),
  assessment_results: z.string().url().optional(),
  poam: z.string().url().optional(),
}).partial();

const ChainSchema = z.object({
  registry_tx_url: z.string().url().optional(),
  registry_tx_id: z.string().optional(),
  oracle_tx_url: z.string().url().optional(),
  oracle_tx_id: z.string().optional(),
}).partial();

const SendSchema = z.object({
  mode: z.literal('send').optional(),
  verification_request_id: z.string(),
  artifact_hash: z.string(),
  user_email: z.string().email(),
  compliance_profile: z.string().optional(),
  score: z.number().nullable().optional(),
  controls_passed: z.number().nullable().optional(),
  controls_failed: z.number().nullable().optional(),
  registry_tx_url: z.string().url().optional(),
  oscal: OscalSchema.optional(),
  chain: ChainSchema.optional(),
});

const NotifySchema = z.object({
  mode: z.literal('watch').optional(),
  verification_request_id: z.string(),
  artifact_hash: z.string(),
  user_email: z.string().email().nullable().optional(),
  app_user_id: z.string().uuid().nullable().optional(),
  compliance_profile: z.string().nullable().optional(),
  oscal: OscalSchema.optional(),
});

// Helpers
function htmlEscape(s) { return String(s || '').replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])); }

async function renderPdfBase64({ artifact_hash, compliance_profile, score, controls_passed, controls_failed, oscal, registry_tx_url }) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const drawText = (text, x, y, size = 12, color = rgb(0,0,0)) => {
    page.drawText(String(text || ''), { x, y, size, font, color });
  };

  // Header
  drawText('CompliLedger — Verification Report', 50, 800, 18);

  // Summary block
  drawText(`Artifact Hash: ${artifact_hash}`, 50, 770);
  if (compliance_profile) drawText(`Compliance Profile: ${compliance_profile}`, 50, 752);
  if (typeof score === 'number') drawText(`Score: ${score}`, 50, 734);
  if (typeof controls_passed === 'number') drawText(`Controls Passed: ${controls_passed}`, 50, 716);
  if (typeof controls_failed === 'number') drawText(`Controls Failed: ${controls_failed}`, 50, 698);
  if (registry_tx_url) drawText(`Registry TX: ${registry_tx_url}`, 50, 680);

  let y = 650;
  drawText('OSCAL Links:', 50, y, 14); y -= 20;
  if (oscal?.directory_url) { drawText(`Directory: ${oscal.directory_url}`, 60, y); y -= 18; }
  if (oscal?.component_definition) { drawText(`Component Definition: ${oscal.component_definition}`, 60, y); y -= 18; }
  if (oscal?.assessment_plan) { drawText(`Assessment Plan: ${oscal.assessment_plan}`, 60, y); y -= 18; }
  if (oscal?.assessment_results) { drawText(`Assessment Results: ${oscal.assessment_results}`, 60, y); y -= 18; }
  if (oscal?.poam) { drawText(`POA&M: ${oscal.poam}`, 60, y); y -= 18; }

  const bytes = await pdfDoc.save();
  // Convert to base64
  const b64 = Buffer.from(bytes).toString('base64');
  return b64;
}

async function sendBrevoEmail({ to, subject, html, attachments }) {
  if (!BREVO_API_KEY || !BREVO_SENDER_EMAIL) throw new Error('Brevo config missing');
  const body = {
    sender: { email: BREVO_SENDER_EMAIL, name: BREVO_SENDER_NAME },
    to: [{ email: to }],
    subject,
    htmlContent: html,
    attachment: attachments?.map(a => ({ name: a.name, content: a.base64 })) || [],
  };
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': BREVO_API_KEY,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(()=> '');
    throw new Error(`Brevo error ${res.status} ${res.statusText}: ${text}`);
  }
}

function buildSummaryUrl(hash) { return `${BACKEND_BASE_URL}/api/v1/verification/summary/${encodeURIComponent(hash)}`; }
function buildReportsUrl(hash) { return `${BACKEND_BASE_URL}/api/v1/verification/reports/${encodeURIComponent(hash)}`; }

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!res.ok) return null;
  try { return await res.json(); } catch { return null; }
}

function deriveOscalFromSummary(summary) {
  if (!summary) return null;
  const os = summary.oscal || {};
  const pick = (...vals) => vals.find(v => typeof v === 'string' && v);
  const dirUrl = pick(os.bundle_url, os.verified_url, os.initial_url);
  const base = dirUrl && dirUrl.endsWith('/') ? dirUrl : (dirUrl ? dirUrl + '/' : null);
  if (!base) return null;
  return {
    directory_url: dirUrl,
    component_definition: base + 'component-definition.json',
    assessment_plan: base + 'assessment-plan.json',
    assessment_results: base + 'assessment-results.json',
    poam: base + 'poam.json',
  };
}

function isCompleted(summary) {
  const ov = String(summary?.overall_status || '').toLowerCase();
  return ['completed','success','verified','done'].includes(ov);
}

async function notifySyncVerificationCompleted({ verification_request_id, artifact_hash, user_email, compliance_profile, score, controls_passed, controls_failed, oscal, chain, registry_tx_url }) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return; // optional
  const url = `${SUPABASE_URL.replace(/\/$/, '')}/functions/v1/sync-verification`;
  const payload = {
    user_email,
    artifact_id: null,
    artifact_hash,
    verification_request_id,
    status: 'completed',
    compliance_profile,
    score,
    controls_passed,
    controls_failed,
    oscal,
    chain: chain || (registry_tx_url ? { registry_tx_url } : undefined),
  };
  await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    body: JSON.stringify(payload),
  }).catch(()=>{});
}

async function sendReportInternal(body) {
  const parse = SendSchema.safeParse(body);
  if (!parse.success) throw new Error(parse.error.message);
  const p = parse.data;
  if (sent.get(p.verification_request_id)) return { ok: true, dedup: true };

  const pdfB64 = await renderPdfBase64({
    artifact_hash: p.artifact_hash,
    compliance_profile: p.compliance_profile,
    score: p.score ?? undefined,
    controls_passed: p.controls_passed ?? undefined,
    controls_failed: p.controls_failed ?? undefined,
    oscal: p.oscal,
    registry_tx_url: p.registry_tx_url || p.chain?.registry_tx_url,
  });

  const subject = `Your Verification Report — ${p.artifact_hash}`;
  const html = `
    <div style="font-family:Inter,Arial,sans-serif">
      <h2>Verification Completed</h2>
      <p><b>Artifact:</b> ${htmlEscape(p.artifact_hash)}</p>
      ${p.compliance_profile ? `<p><b>Profile:</b> ${htmlEscape(p.compliance_profile)}</p>` : ''}
      ${typeof p.score === 'number' ? `<p><b>Score:</b> ${p.score}</p>` : ''}
      ${typeof p.controls_passed === 'number' ? `<p><b>Controls Passed:</b> ${p.controls_passed}</p>` : ''}
      ${typeof p.controls_failed === 'number' ? `<p><b>Controls Failed:</b> ${p.controls_failed}</p>` : ''}
      ${p.chain?.registry_tx_url ? `<p><b>Registry TX:</b> <a href="${htmlEscape(p.chain.registry_tx_url)}">link</a></p>` : (p.registry_tx_url ? `<p><b>Registry TX:</b> <a href="${htmlEscape(p.registry_tx_url)}">link</a></p>` : '')}
      ${p.oscal?.directory_url ? `<p><b>OSCAL Directory:</b> <a href="${htmlEscape(p.oscal.directory_url)}">${htmlEscape(p.oscal.directory_url)}</a></p>` : ''}
      <p>PDF report attached.</p>
    </div>
  `;

  await sendBrevoEmail({
    to: p.user_email,
    subject,
    html,
    attachments: [{ name: `CompliLedger_Verification_${p.artifact_hash}.pdf`, base64: pdfB64 }],
  });

  sent.set(p.verification_request_id, true);
  return { ok: true };
}

app.post('/send-report', async (req, res) => {
  try {
    const out = await sendReportInternal(req.body || {});
    res.json(out);
  } catch (e) {
    logger.error(e, 'send-report failed');
    res.status(400).json({ error: String(e?.message || e) });
  }
});

app.post('/notify-run', async (req, res) => {
  const parse = NotifySchema.safeParse(req.body || {});
  if (!parse.success) return res.status(400).json({ error: parse.error.message });
  const p = parse.data;

  if (watchers.has(p.verification_request_id)) {
    return res.json({ ok: true, watching: true });
  }

  let stopped = false;
  const stop = () => { stopped = true; };
  watchers.set(p.verification_request_id, { stop });

  res.json({ ok: true, scheduled: true });

  const startedAt = Date.now();

  const loop = async () => {
    if (stopped) return;
    try {
      const sum = await fetchJson(buildSummaryUrl(p.artifact_hash));
      const rep = await fetchJson(buildReportsUrl(p.artifact_hash));

      let oscal = deriveOscalFromSummary(sum);
      if (!oscal && rep) {
        const prefer = rep.bundle || rep.verified || rep.initial;
        const dir = prefer?.directory_url || (prefer?.directory_cid ? `https://gateway.pinata.cloud/ipfs/${prefer.directory_cid}` : null);
        if (dir) {
          const base = dir.endsWith('/') ? dir : dir + '/';
          oscal = {
            directory_url: dir,
            component_definition: base + 'component-definition.json',
            assessment_plan: base + 'assessment-plan.json',
            assessment_results: base + 'assessment-results.json',
            poam: base + 'poam.json',
          };
        }
      }

      const completed = isCompleted(sum) || Boolean(oscal?.directory_url);
      if (completed) {
        try {
          await notifySyncVerificationCompleted({
            verification_request_id: p.verification_request_id,
            artifact_hash: p.artifact_hash,
            user_email: p.user_email || undefined,
            compliance_profile: p.compliance_profile || undefined,
            score: (sum?.ai?.score ?? sum?.score ?? null),
            controls_passed: (sum?.ai?.controls_passed ?? sum?.overall?.passed ?? null),
            controls_failed: (sum?.ai?.controls_failed ?? sum?.overall?.failed ?? null),
            oscal,
            chain: sum?.chain,
            registry_tx_url: sum?.chain?.registry_tx_url,
          });
        } catch (e) { logger.warn(e, 'notify sync-verification completed failed'); }

        try {
          await sendReportInternal({
            verification_request_id: p.verification_request_id,
            artifact_hash: p.artifact_hash,
            user_email: p.user_email || 'noreply@example.com',
            compliance_profile: p.compliance_profile || undefined,
            score: (sum?.ai?.score ?? sum?.score ?? null),
            controls_passed: (sum?.ai?.controls_passed ?? sum?.overall?.passed ?? null),
            controls_failed: (sum?.ai?.controls_failed ?? sum?.overall?.failed ?? null),
            oscal,
            chain: sum?.chain,
          });
        } catch (e) { logger.error(e, 'send report from watcher failed'); }
        watchers.delete(p.verification_request_id);
        return;
      }
    } catch (e) {
      logger.warn(e, 'watch loop error');
    }

    if ((Date.now() - startedAt) > WATCH_TIMEOUT_MS) {
      logger.warn({ id: p.verification_request_id }, 'watch timeout');
      watchers.delete(p.verification_request_id);
      return;
    }

    setTimeout(loop, WATCH_POLL_MS);
  };

  setTimeout(loop, 10);
});

app.listen(PORT, () => {
  logger.info({ PORT }, 'verification-mailer listening');
});
