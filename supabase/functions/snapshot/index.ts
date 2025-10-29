// @ts-nocheck
// deno-lint-ignore-file no-explicit-any
// Edge Function: snapshot
// Purpose: Return a per-user snapshot of data for admin/monitoring UIs.
// Supports GET (query params) and POST (JSON body) for flexibility.
//
// Params (either query or JSON):
// - app_user_id?: string  (preferred)
// - wallet_address?: string
// - email?: string
// - include?: string       Comma list: runs,feedback,nft (default: runs,feedback,nft)
// - limit_runs?: number    Default 20
// - offset_runs?: number   Default 0
// - limit_feedback?: number Default 50
// - offset_feedback?: number Default 0
//
// Response shape:
// {
//   ok: true,
//   user: { id, email, wallet_address, feedback_user_id, created_at, updated_at },
//   runs: [ { id, artifact_id, artifact_hash, verification_request_id, status, compliance_profile, score, controls_passed, controls_failed, verified_at, created_at, updated_at } ],
//   feedback: [ { id, verification_run_id, feedback_user_id, report_id, rating, nps_rating, comment, source, consent, consented_at, created_at, updated_at, nft_proofs?: [ { nft_proof_id, status, token_id, tx_hash } ] } ]
// }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function json(data: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(data), {
    headers: { "content-type": "application/json", ...corsHeaders, ...(init.headers || {}) },
    status: init.status || 200,
  });
}

function badRequest(msg: string, extra?: Record<string, unknown>) {
  return json({ ok: false, error: msg, ...(extra || {}) }, { status: 400 });
}

function unauthorized(msg = "Unauthorized") {
  return json({ ok: false, error: msg }, { status: 401 });
}

function serverError(msg: string, extra?: Record<string, unknown>) {
  return json({ ok: false, error: msg, ...(extra || {}) }, { status: 500 });
}

function toInt(x: any, d = 0) {
  const n = parseInt(String(x ?? ''), 10);
  return Number.isFinite(n) ? n : d;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") return badRequest("Use GET with query params or POST with JSON body");

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || Deno.env.get("VITE_SUPABASE_URL");
  const SERVICE_KEY = Deno.env.get("SERVICE_ROLE_KEY") || Deno.env.get("VITE_SUPABASE_SERVICE_ROLE_KEY");
  if (!SUPABASE_URL || !SERVICE_KEY) return unauthorized("Missing server credentials");
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  // Parse params
  let params: any = {};
  try {
    if (req.method === "GET") {
      const u = new URL(req.url);
      u.searchParams.forEach((v, k) => { params[k] = v; });
    } else {
      params = await req.json();
    }
  } catch {}

  const app_user_id_in = (params?.app_user_id || '').trim();
  const wallet_address_in = (params?.wallet_address || '').trim();
  const email_in = (params?.email || '').trim();
  const includeStr = String(params?.include || 'runs,feedback,nft');
  const include = new Set(includeStr.split(',').map((s: string) => s.trim().toLowerCase()).filter(Boolean));
  const limit_runs = toInt(params?.limit_runs, 20);
  const offset_runs = toInt(params?.offset_runs, 0);
  const limit_feedback = toInt(params?.limit_feedback, 50);
  const offset_feedback = toInt(params?.offset_feedback, 0);

  // Resolve user id
  try {
    let app_user_id: string | null = app_user_id_in || null;

    if (!app_user_id && wallet_address_in) {
      const { data, error } = await supabase
        .from('contact_submissions')
        .select('id')
        .eq('wallet_address', wallet_address_in)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      app_user_id = data?.id ?? null;
    }

    if (!app_user_id && email_in) {
      const { data, error } = await supabase
        .from('contact_submissions')
        .select('id')
        .ilike('email', email_in)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      app_user_id = data?.id ?? null;
    }

    if (!app_user_id) return badRequest('user not found for provided identifiers', { app_user_id: app_user_id_in || null, wallet_address: wallet_address_in || null, email: email_in || null });

    // Fetch user profile
    const { data: user, error: uErr } = await supabase
      .from('contact_submissions')
      .select('id, email, wallet_address, feedback_user_id, created_at, updated_at')
      .eq('id', app_user_id)
      .maybeSingle();
    if (uErr) throw uErr;

    const out: any = { ok: true, user };

    // Fetch runs
    if (include.has('runs')) {
      const { data: runs, error: rErr } = await supabase
        .from('user_verifications')
        .select('id, artifact_id, artifact_hash, verification_request_id, status, compliance_profile, score, controls_passed, controls_failed, verified_at, created_at, updated_at')
        .eq('app_user_id', app_user_id)
        .order('created_at', { ascending: false })
        .range(offset_runs, Math.max(offset_runs, offset_runs + limit_runs - 1));
      if (rErr) throw rErr;
      out.runs = runs || [];
    }

    // Fetch feedback & NFT proofs
    if (include.has('feedback')) {
      const { data: feedback, error: fErr } = await supabase
        .from('feedback_entries')
        .select('id, verification_run_id, feedback_user_id, report_id, rating, nps_rating, comment, source, consent, consented_at, created_at, updated_at')
        .eq('app_user_id', app_user_id)
        .order('created_at', { ascending: false })
        .range(offset_feedback, Math.max(offset_feedback, offset_feedback + limit_feedback - 1));
      if (fErr) throw fErr;
      const feedbackArr = feedback || [];

      if (include.has('nft') && feedbackArr.length > 0) {
        const ids = feedbackArr.map((f: any) => f.id);
        const { data: proofs, error: pErr } = await supabase
          .from('feedback_nft_proofs')
          .select('nft_proof_id, feedback_id, status, token_id, tx_hash, created_at, updated_at')
          .in('feedback_id', ids);
        if (pErr) throw pErr;
        const byFeedback: Record<string, any[]> = {};
        for (const pr of (proofs || [])) {
          const fk = String(pr.feedback_id);
          if (!byFeedback[fk]) byFeedback[fk] = [];
          byFeedback[fk].push({
            nft_proof_id: pr.nft_proof_id,
            status: pr.status,
            token_id: pr.token_id ?? null,
            tx_hash: pr.tx_hash ?? null,
            created_at: pr.created_at,
            updated_at: pr.updated_at,
          });
        }
        out.feedback = feedbackArr.map((f: any) => ({ ...f, nft_proofs: byFeedback[String(f.id)] || [] }));
      } else {
        out.feedback = feedbackArr;
      }
    }

    return json(out);
  } catch (e: any) {
    const msg = typeof e?.message === 'string' ? e.message : String(e);
    return serverError(msg);
  }
});
