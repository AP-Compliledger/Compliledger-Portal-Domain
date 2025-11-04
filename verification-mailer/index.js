// Minimal Railway Mailer/Watcher service (Path A)
// Endpoints:
// - POST /send-report  { verification_request_id, artifact_hash, user_email, compliance_profile?, score?, controls_passed?, controls_failed?, registry_tx_url?, oscal?, chain? }
// - POST /notify-run   { verification_request_id, artifact_hash, user_email?, app_user_id?, compliance_profile?, oscal? }

import 'dotenv/config';
import express from 'express';
import pino from 'pino';
import { z } from 'zod';
import { createRequire } from 'module';
const requireCJS = createRequire(import.meta.url);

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
const APP_WEB_BASE_URL = process.env.APP_WEB_BASE_URL || '';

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

// pdf-lib disabled; all PDFs are generated via pdfmake
async function renderPdfBase64() { return ''; }

// Helpers for pdfmake parity
async function fetchJsonSafe2(url, timeoutMs = 15000) {
  const ac = new AbortController();
  const tid = setTimeout(() => ac.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    logger.debug({ url, timeoutMs }, 'fetchJsonSafe2: start');
    const r = await fetch(url, { headers: { Accept: 'application/json,text/plain;q=0.9,*/*;q=0.8' }, signal: ac.signal });
    const dt = Date.now() - t0;
    if (!r.ok) { logger.warn({ url, status: r.status, ms: dt }, 'fetchJsonSafe2: non-200'); return null; }
    try { const j = await r.json(); logger.debug({ url, ms: dt }, 'fetchJsonSafe2: ok json'); return j; } catch {
      try { const t = await r.text(); const j = JSON.parse(t); logger.debug({ url, ms: dt }, 'fetchJsonSafe2: ok text->json'); return j; } catch { logger.warn({ url, ms: dt }, 'fetchJsonSafe2: parse error'); return null; }
    }
  } catch (e) { logger.warn({ url, err: String(e) }, 'fetchJsonSafe2: error'); return null; }
  finally { clearTimeout(tid); }
}

async function fetchDataUrl(url, timeoutMs = 15000) {
  const ac = new AbortController();
  const tid = setTimeout(() => ac.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    logger.debug({ url, timeoutMs }, 'fetchDataUrl: start');
    const r = await fetch(url, { signal: ac.signal });
    const dt = Date.now() - t0;
    if (!r.ok) { logger.warn({ url, status: r.status, ms: dt }, 'fetchDataUrl: non-200'); return null; }
    const b = await r.arrayBuffer();
    const b64 = Buffer.from(b).toString('base64');
    const mime = url.toLowerCase().endsWith('.png') ? 'image/png' : (url.toLowerCase().endsWith('.jpg') || url.toLowerCase().endsWith('.jpeg') ? 'image/jpeg' : 'application/octet-stream');
    logger.debug({ url, ms: dt, bytes: b.byteLength }, 'fetchDataUrl: ok');
    return `data:${mime};base64,${b64}`;
  } catch (e) { logger.warn({ url, err: String(e) }, 'fetchDataUrl: error'); return null; }
  finally { clearTimeout(tid); }
}

function normNum2(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') { const n = parseFloat(v.replace('%','')); return Number.isFinite(n) ? n : undefined; }
  return undefined;
}

function sevFillColor(sev) {
  const s = String(sev || '').toLowerCase();
  if (s === 'critical') return '#FEE2E2';
  if (s === 'high') return '#FFEDD5';
  if (s === 'medium') return '#FEF3C7';
  if (s === 'low') return '#DCFCE7';
  if (s === 'pass') return '#DCFCE7';
  return '#F3F4F6';
}

function severityFromOscal(status, propsArr) {
  const s = String(status || '').toLowerCase();
  const props = Array.isArray(propsArr) ? propsArr : [];
  const coverage = (props.find(p => p?.name === 'coverage')?.value || '').toLowerCase();
  if (s === 'not-satisfied') return 'High';
  if (coverage === 'partial') return 'Medium';
  if (s === 'satisfied') return 'Pass';
  return 'Low';
}

async function renderPdfmakeBase64({ artifact_hash, compliance_profile, score, controls_passed, controls_failed, oscal, registry_tx_url }) {
  const tStart = Date.now();
  logger.info({ artifact_hash, compliance_profile }, 'pdf: start');
  // Use Node PdfPrinter with built-in PDFKit fonts (no vfs, no browser shims)
  const PdfPrinter = requireCJS('pdfmake');
  const fonts = {
    Helvetica: {
      normal: 'Helvetica',
      bold: 'Helvetica-Bold',
      italics: 'Helvetica-Oblique',
      bolditalics: 'Helvetica-BoldOblique',
    },
  };
  const printer = new PdfPrinter(fonts);

  // Determine verified directory from reports (prefer server truth), fallback to provided oscal
  let verifiedDir = null;
  try {
    const rep = await fetchJsonSafe2(buildReportsUrl(artifact_hash));
    verifiedDir = rep?.verified?.directory_url || (rep?.verified?.directory_cid ? `https://gateway.pinata.cloud/ipfs/${rep.verified.directory_cid}` : null);
  } catch {}
  if (!verifiedDir) verifiedDir = oscal?.directory_url || null;
  const baseChoice = verifiedDir || '';
  logger.info({ verifiedDir: baseChoice }, 'pdf: verified directory');

  // Normalize assessment-results.json into UI-like findings and metrics
  let findingsArr = [];
  let scoreVal = (typeof score === 'number' ? score : undefined);
  let passedVal = (typeof controls_passed === 'number' ? controls_passed : undefined);
  let failedVal = (typeof controls_failed === 'number' ? controls_failed : undefined);
  try {
    let ar = null;
    let arUrlUsed = null;
    if (oscal?.assessment_results) {
      arUrlUsed = oscal.assessment_results;
      logger.info({ url: arUrlUsed }, 'pdf: fetching assessment_results (explicit)');
      ar = await fetchJsonSafe2(arUrlUsed, 20000);
    }
    if (!ar && baseChoice) {
      const base = baseChoice.endsWith('/') ? baseChoice : baseChoice + '/';
      arUrlUsed = base + 'assessment-results.json';
      logger.info({ url: arUrlUsed }, 'pdf: fetching assessment-results.json (derived)');
      ar = await fetchJsonSafe2(arUrlUsed, 20000);
    }
    if (ar) {
      const arRoot = (ar && (ar['assessment-results'] || ar)) || null;
      const res0 = Array.isArray(arRoot?.results) && arRoot.results.length ? arRoot.results[0] : null;
      if (res0) {
        const overall = arRoot?.framework_summary?.overall || res0?.framework_summary?.overall || null;
        if (overall) {
          const nScore = normNum2(overall?.score);
          const nPassed = normNum2(overall?.passed);
          const nFailed = normNum2(overall?.failed);
          if (nScore != null) scoreVal = nScore;
          if (nPassed != null) passedVal = nPassed;
          if (nFailed != null) failedVal = nFailed;
        }
        if ((passedVal == null || failedVal == null) && res0?.compliance_status && typeof res0.compliance_status === 'object') {
          const values = Object.values(res0.compliance_status).map(v => String(v).toLowerCase());
          const p = values.filter(v => v === 'pass' || v === 'satisfied').length;
          const f = values.filter(v => v === 'fail' || v === 'not-satisfied').length;
          passedVal = (passedVal == null) ? p : passedVal;
          failedVal = (failedVal == null) ? f : failedVal;
          if (scoreVal == null && (p + f) > 0) scoreVal = Math.round((p / (p + f)) * 100);
        }
        if (Array.isArray(res0?.findings)) {
          findingsArr = res0.findings.map(f => ({
            control_id: (Array.isArray(f['related-controls']) && f['related-controls'][0]?.['control-id']) || undefined,
            severity: severityFromOscal(f?.status, f?.props),
            description: f?.description,
            recommendation: f?.remediation?.description || 'None.',
          }));
        } else if (Array.isArray(res0?.control_results)) {
          findingsArr = res0.control_results.map(cr => ({
            control_id: cr?.control_id,
            severity: String(cr?.status).toUpperCase() === 'FAIL' ? 'High' : 'Pass',
            description: cr?.evidence,
            recommendation: cr?.remediation || 'None.',
          }));
        }
      }
    }
  } catch {}
  if (scoreVal == null) scoreVal = 0;
  if (passedVal == null) passedVal = 0;
  if (failedVal == null) failedVal = 0;
  logger.info({ score: scoreVal, passed: passedVal, failed: failedVal, findings: findingsArr.length }, 'pdf: normalized metrics');

  // Load brand logo from app if configured
  let logoDataUrl = null;
  try {
    if (APP_WEB_BASE_URL) {
      const url = `${APP_WEB_BASE_URL.replace(/\/$/, '')}/Logo.png`;
      logger.debug({ url }, 'pdf: logo fetch start');
      logoDataUrl = await fetchDataUrl(url, 12000);
      logger.info({ ok: !!logoDataUrl }, 'pdf: logo fetch done');
    }
  } catch {}

  logger.info('pdf: building docDefinition');
  const headerCell = logoDataUrl
    ? { columns: [ { image: 'brand', width: 24, margin: [0, 0, 8, 0] }, { text: 'CompliLedger Verification Report', style: 'h1' } ], columnGap: 8 }
    : { text: 'CompliLedger Verification Report', style: 'h1' };
  const headerBox = { table: { widths: ['*'], body: [[ headerCell ]] }, layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 12, paddingRight: () => 12, paddingTop: () => 10, paddingBottom: () => 10 }, fillColor: '#111827', margin: [0, 0, 0, 8] };
  const metaRows = [ [{ text: 'Generated:', style: 'kvKey' }, { text: new Date().toLocaleString(), style: 'kvVal' }] ];
  if (artifact_hash) metaRows.push([{ text: 'Artifact:', style: 'kvKey' }, { text: artifact_hash, style: 'kvVal' }]);
  // Do not render OSCAL links in the mailed report
  const metaGrid = { table: { widths: ['auto', '*'], body: metaRows }, layout: 'lightHorizontalLines', margin: [0, 0, 0, 8] };
  const panel = { table: { widths: ['*', '*', '*'], body: [ [{ text: 'Score', style: 'panelKey' }, { text: 'Passed', style: 'panelKey' }, { text: 'Failed', style: 'panelKey' }], [{ text: `${scoreVal}%`, style: 'panelBig', color: '#10B981' }, { text: String(passedVal), style: 'panelBig', color: '#10B981' }, { text: String(failedVal), style: 'panelBig', color: '#EF4444' }] ] }, layout: 'lightHorizontalLines', margin: [0, 0, 0, 12] };
  const tableBody = [[ { text: 'Controls', style: 'tableHeader' }, { text: 'Severity', style: 'tableHeader' }, { text: 'Description', style: 'tableHeader' }, { text: 'Recommendation', style: 'tableHeader' } ]];
  (findingsArr || []).slice(0, 200).forEach((f) => {
    const controlsRaw = String((f?.control_id || f?.control || f?.id || '—'));
    const controlsList = controlsRaw.split(',').map((s) => s.trim()).filter(Boolean);
    tableBody.push([
      { text: controlsList.length ? controlsList.join(', ') : '—', margin: [0, 3, 0, 2] },
      { text: String(f?.severity || '—'), margin: [0, 3, 0, 2], fillColor: sevFillColor(String(f?.severity)) },
      { text: String(f?.description || '—'), margin: [0, 3, 0, 2] },
      { text: String(f?.recommendation || '—'), margin: [0, 3, 0, 2] },
    ]);
  });
  const findingsPanel = tableBody.length > 1
    ? { table: { headerRows: 1, widths: ['*', 70, '*', '*'], body: tableBody }, layout: 'lightHorizontalLines', margin: [0, 6, 0, 0] }
    : { text: 'No findings available', margin: [0, 6, 0, 0] };

  const docDefinition = {
    pageSize: 'A4',
    pageMargins: [36, 36, 36, 36],
    footer: (currentPage, pageCount) => ({
      columns: [
        { columns: [ logoDataUrl ? { image: 'brand', width: 16 } : { text: '•', margin: [0,0,0,0] }, { text: 'CompliLedger', style: 'footerBrand' } ], columnGap: 6, margin: [36, 0, 8, 0] },
        { text: `Page ${currentPage} of ${pageCount}`, alignment: 'right', style: 'footerText', margin: [0, 0, 36, 0] },
      ],
      margin: [0, 8, 0, 0],
    }),
    content: [ headerBox, metaGrid, panel, { text: `Findings (${(findingsArr || []).length})`, style: 'h2', margin: [0, 12, 0, 4] }, findingsPanel ],
    styles: {
      h1: { fontSize: 18, bold: true, color: '#F9FAFB' },
      h2: { fontSize: 14, bold: true, color: '#111827' },
      kvKey: { fontSize: 10, bold: true, color: '#374151', margin: [0, 2, 8, 2] },
      kvVal: { fontSize: 10, color: '#111827', margin: [0, 2, 0, 2] },
      panelKey: { fontSize: 10, bold: true, color: '#374151', margin: [0, 4, 0, 2] },
      panelBig: { fontSize: 20, bold: true, alignment: 'left', margin: [0, 2, 0, 4] },
      tableHeader: { bold: true, fillColor: '#F3F4F6', color: '#111827' },
      footerBrand: { fontSize: 9, color: '#6B7280' },
      footerText: { fontSize: 9, color: '#6B7280' },
    },
    defaultStyle: { font: 'Helvetica' },
  };
  if (logoDataUrl) (docDefinition).images = { brand: logoDataUrl };

  logger.info('pdf: creating PDF (PdfPrinter)');
  const pdfDoc = printer.createPdfKitDocument(docDefinition);
  const chunks = [];
  pdfDoc.on('data', (c) => chunks.push(c));
  const b64 = await new Promise((resolve, reject) => {
    pdfDoc.on('end', () => resolve(Buffer.concat(chunks).toString('base64')));
    pdfDoc.on('error', reject);
  });
  pdfDoc.end();
  const bytes = Math.floor(((b64?.length || 0) * 3) / 4);
  logger.info({ ms: Date.now() - tStart, bytes }, 'pdf: done');
  return String(b64 || '');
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

  // Generate only with pdfmake. If it fails, surface error.
  logger.info({ id: p.verification_request_id, artifact_hash: p.artifact_hash, email: p.user_email }, 'send: start render');
  const pdfB64 = await renderPdfmakeBase64({
    artifact_hash: p.artifact_hash,
    compliance_profile: p.compliance_profile,
    score: p.score ?? undefined,
    controls_passed: p.controls_passed ?? undefined,
    controls_failed: p.controls_failed ?? undefined,
    oscal: p.oscal,
    registry_tx_url: p.registry_tx_url || p.chain?.registry_tx_url,
  });
  logger.info({ id: p.verification_request_id, kb: Math.floor(((pdfB64?.length || 0) * 3) / 4 / 1024) }, 'send: pdf ready');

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
  logger.info({ id: p.verification_request_id, email: p.user_email }, 'send: email dispatched');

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
