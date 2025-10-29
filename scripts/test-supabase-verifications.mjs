// scripts/test-supabase-verifications.mjs
// Purpose: Seed and validate that one user can have multiple verification runs,
// and attach feedback to each run. Prints a joined summary.
//
// Usage:
//   export SUPABASE_URL="https://<project>.supabase.co"
//   export SUPABASE_SERVICE_ROLE_KEY="<service_role_key>"  # strongly recommended
//   node scripts/test-supabase-verifications.mjs
//
// Notes:
// - Requires @supabase/supabase-js v2 (already present in this repo).
// - Uses the service role key to bypass RLS for write operations.
// - Never commit your service role key.

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('[setup] Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY).');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// You provided this user in your message. We'll target this wallet.
const TEST_USER_WALLET = 'B2JPUH6GITTBOTEZVY2SAO4MKF7PCFHKTUMDLMMO5SLFCHYUKRFMOPQIT4';

async function getUserByWallet(wallet) {
  const { data, error } = await supabase
    .from('contact_submissions')
    .select('id, wallet_address, email, full_name')
    .eq('wallet_address', wallet)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function upsertVerificationRun({ appUserId, artifactId, artifactHash, requestId, status = 'pending', compliance = 'fedramp_high', verifiedAt = null }) {
  const payload = {
    app_user_id: appUserId,
    artifact_id: artifactId,
    artifact_hash: artifactHash,
    verification_request_id: requestId,
    status,
    compliance_profile: compliance,
    verified_at: verifiedAt,
  };
  const { data, error } = await supabase
    .from('user_verifications')
    .upsert(payload, { onConflict: 'verification_request_id' })
    .select('id, app_user_id, artifact_id, artifact_hash, status, compliance_profile, verified_at')
    .single();
  if (error) throw error;
  return data;
}

async function updateVerificationStatusByReq(requestId, status, verifiedAt = null, extra = {}) {
  const { data, error } = await supabase
    .from('user_verifications')
    .update({ status, verified_at: verifiedAt, ...extra })
    .eq('verification_request_id', requestId)
    .select('id, status, verified_at')
    .single();
  if (error) throw error;
  return data;
}

async function upsertFeedback({ feedbackId, appUserId, verificationRunId, rating, npsRating, comment, source = 'modal', consent = false, consentedAt = null }) {
  const payload = {
    id: feedbackId,              // external feedback id (numeric)
    app_user_id: appUserId,
    verification_run_id: verificationRunId,
    rating,
    nps_rating: npsRating,
    comment,
    source,
    consent,
    consented_at: consentedAt,
  };
  const { data, error } = await supabase
    .from('feedback_entries')
    .upsert(payload)
    .select('id, verification_run_id, rating, nps_rating, comment, updated_at')
    .single();
  if (error) throw error;
  return data;
}

async function fetchUserRunsWithLatestFeedback(appUserId) {
  // Uses PostgREST embedding via the FK feedback_entries.verification_run_id -> user_verifications.id
  const { data, error } = await supabase
    .from('user_verifications')
    .select(`
      id,
      artifact_id,
      artifact_hash,
      status,
      compliance_profile,
      verified_at,
      created_at,
      feedback_entries ( id, rating, nps_rating, comment, updated_at )
    `)
    .eq('app_user_id', appUserId)
    .order('created_at', { ascending: false });
  if (error) throw error;

  // Optionally reduce to latest feedback per run
  return (data || []).map(run => ({
    ...run,
    latest_feedback: run.feedback_entries?.length
      ? run.feedback_entries.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))[0]
      : null,
  }));
}

(async () => {
  console.log('[info] Starting test for multi-run + per-run feedback...');
  const user = await getUserByWallet(TEST_USER_WALLET);
  if (!user) {
    console.error(`[error] User with wallet ${TEST_USER_WALLET} not found. Insert a profile first or change TEST_USER_WALLET.`);
    process.exit(1);
  }
  console.log('[info] Using app_user_id:', user.id);

  // Create two verification runs for the same user
  const runA = await upsertVerificationRun({
    appUserId: user.id,
    artifactId: 'art-sbom-001',
    artifactHash: 'QmHash001',
    requestId: 'req_demo_001',
    status: 'pending',
    compliance: 'fedramp_high',
  });
  const runB = await upsertVerificationRun({
    appUserId: user.id,
    artifactId: 'art-sol-002',
    artifactHash: 'QmHash002',
    requestId: 'req_demo_002',
    status: 'pending',
    compliance: 'fedramp_high',
  });
  console.log('[seed] Created runs:', { runA: runA.id, runB: runB.id });

  // Mark runA completed
  await updateVerificationStatusByReq('req_demo_001', 'completed', new Date().toISOString(), { score: 87, controls_passed: 42, controls_failed: 5 });
  // Mark runB failed (for diversity)
  await updateVerificationStatusByReq('req_demo_002', 'failed', null, { score: null, controls_passed: 0, controls_failed: 0 });

  // Attach feedback to each run
  const fbA = await upsertFeedback({
    feedbackId: 91001,
    appUserId: user.id,
    verificationRunId: runA.id,
    rating: 5,
    npsRating: 10,
    comment: 'Great flow. Clear results.'
  });
  const fbB = await upsertFeedback({
    feedbackId: 91002,
    appUserId: user.id,
    verificationRunId: runB.id,
    rating: 3,
    npsRating: 6,
    comment: 'Run failed; helpful error but needs retry tips.'
  });
  console.log('[seed] Feedback attached:', { fbA: fbA.id, fbB: fbB.id });

  // Fetch joined summary
  const runs = await fetchUserRunsWithLatestFeedback(user.id);
  console.log('\n=== User Verification Runs (latest feedback embedded) ===');
  for (const r of runs) {
    const lf = r.latest_feedback;
    console.log({
      run_id: r.id,
      artifact_id: r.artifact_id,
      artifact_hash: r.artifact_hash,
      status: r.status,
      verified_at: r.verified_at,
      compliance_profile: r.compliance_profile,
      latest_feedback: lf ? { id: lf.id, rating: lf.rating, nps_rating: lf.nps_rating, comment: lf.comment, updated_at: lf.updated_at } : null,
    });
  }

  console.log('\n[success] Test complete.');
})().catch((e) => {
  console.error('[fatal]', e);
  process.exit(1);
});
