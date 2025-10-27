#!/usr/bin/env node
/*
  Feedback API smoke test (JS, Node >= 18)
  - Uses env vars: FEEDBACK_BASE_URL, USER_EMAIL, DISPLAY_NAME, UPLOAD_TYPE, ADMIN_API_KEY, FEEDBACK_SOURCE
  - Calls in order: health -> create -> update -> consent -> admin list -> testimonials
  - Excludes NFT minting by request

  Run:
    FEEDBACK_BASE_URL="https://compli-feedback-production.up.railway.app" \
    USER_EMAIL="sdk.tester@example.com" \
    DISPLAY_NAME="SDK Tester" \
    UPLOAD_TYPE="SBOM" \
    ADMIN_API_KEY="YOUR_RANDOM_ADMIN_KEY" \
    FEEDBACK_SOURCE="modal" \
    node scripts/test-feedback.js
*/

const base = process.env.FEEDBACK_BASE_URL || 'https://compli-feedback-production.up.railway.app';
const userEmail = process.env.USER_EMAIL || 'sdk.tester@example.com';
const displayName = process.env.DISPLAY_NAME || null; // optional; backend may infer
const uploadType = process.env.UPLOAD_TYPE || null;   // optional (used in admin filter)
const adminKey = process.env.ADMIN_API_KEY || '';
let source = (process.env.FEEDBACK_SOURCE || 'modal').toLowerCase();
if (!['modal', 'email'].includes(source)) source = 'modal';

function logStep(title, data) {
  const time = new Date().toISOString();
  console.log(`\n=== ${title} @ ${time} ===`);
  if (data !== undefined) console.log(typeof data === 'string' ? data : JSON.stringify(data, null, 2));
}

async function req(path, init = {}) {
  const url = `${base}${path}`;
  const method = (init.method || 'GET').toUpperCase();
  const headers = { 'Content-Type': 'application/json', ...(init.headers || {}) };
  const res = await fetch(url, { ...init, method, headers });
  const ct = res.headers.get('content-type') || '';
  const text = await (ct.includes('application/json') ? res.json() : res.text());
  if (!res.ok) {
    const msg = typeof text === 'string' ? text : JSON.stringify(text);
    throw new Error(`${res.status} ${res.statusText}: ${msg}`);
  }
  return text;
}

async function main() {
  logStep('Config', { base, userEmail, source, hasAdminKey: Boolean(adminKey) });

  // 1) Health
  const health = await req('/health');
  logStep('Health', health);

  // 2) Create feedback
  const createBody = {
    report_id: null,
    rating: 5,
    nps_rating: 9,
    comment: "SDK script submit",
    source,
  };
  const created = await req('/v1/feedback', {
    method: 'POST',
    headers: { 'X-User-Email': userEmail },
    body: JSON.stringify(createBody),
  });
  logStep('Created Feedback', created);
  const feedbackId = created.id;

  // 3) Update feedback
  const updated = await req(`/v1/feedback/${feedbackId}`, {
    method: 'PATCH',
    headers: { 'X-User-Email': userEmail },
    body: JSON.stringify({ rating: 4, comment: 'Updated via JS script' }),
  });
  logStep('Updated Feedback', updated);

  // 4) Consent (true)
  const consent = await req(`/v1/feedback/${feedbackId}/consent`, {
    method: 'POST',
    headers: { 'X-User-Email': userEmail },
    body: JSON.stringify({ consent: true }),
  });
  logStep('Consent', consent);

  // 5) Admin list (optional)
  if (adminKey) {
    const params = new URLSearchParams();
    params.set('min_rating', '4');
    if (uploadType) params.set('upload_type', uploadType);
    params.set('consent_only', 'false');
    params.set('page', '1');
    params.set('page_size', '20');
    const adminList = await req(`/v1/admin/feedback?${params.toString()}`, {
      headers: { 'X-Admin-API-Key': adminKey },
    });
    logStep('Admin Feedback List', adminList);

    const testimonials = await req('/v1/admin/testimonials', {
      headers: { 'X-Admin-API-Key': adminKey },
    });
    logStep('Admin Testimonials', testimonials);
  } else {
    logStep('Admin endpoints skipped', 'Set ADMIN_API_KEY to test admin list/testimonials');
  }

  logStep('Done', { feedbackId });
}

main().catch((err) => {
  console.error('\n! Test failed:', err?.message || err);
  process.exitCode = 1;
});
