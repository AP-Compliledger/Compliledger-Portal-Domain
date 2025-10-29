// @ts-nocheck
// deno-lint-ignore-file no-explicit-any
// Edge Function: sync-verification
// Purpose: Upsert verification runs into public.user_verifications using verification_request_id as unique key.
// - On kickoff: create or update a row with status 'pending'.
// - On completion/failure: update status, verified_at (when completed), and optional score/counters.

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

type SyncPayload = {
  user_email?: string | null;
  wallet_address?: string | null;
  artifact_id?: string | null;
  artifact_hash?: string | null;
  verification_request_id?: string | null;
  status?: string | null; // 'pending' | 'completed' | 'failed' | 'unknown'
  compliance_profile?: string | null;
  score?: number | null;
  controls_passed?: number | null;
  controls_failed?: number | null;
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return badRequest("Use POST with JSON body");

  // Supabase reserves envs starting with SUPABASE_ for its own runtime.
  // Read the built-in SUPABASE_URL or your provided VITE_SUPABASE_URL.
  // For the service role key, prefer SERVICE_ROLE_KEY or your provided VITE_SUPABASE_SERVICE_ROLE_KEY.
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || Deno.env.get("VITE_SUPABASE_URL");
  const SERVICE_KEY = Deno.env.get("SERVICE_ROLE_KEY") || Deno.env.get("VITE_SUPABASE_SERVICE_ROLE_KEY");
  if (!SUPABASE_URL || !SERVICE_KEY) return unauthorized("Missing server credentials");

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  let body: SyncPayload;
  try {
    body = (await req.json()) as SyncPayload;
  } catch {
    return badRequest("Invalid JSON body");
  }

  // Basic validation
  const {
    user_email,
    wallet_address,
    artifact_id,
    artifact_hash,
    verification_request_id,
    status,
    compliance_profile,
    score,
    controls_passed,
    controls_failed,
  } = body;

  if (!artifact_id || !artifact_hash) return badRequest("artifact_id and artifact_hash are required");
  if (!verification_request_id) return badRequest("verification_request_id is required");
  const normStatus = String(status || "pending").toLowerCase();
  if (!( ["pending", "completed", "failed", "unknown", "success", "verified", "done", "in_progress", "running", "progress"] ).includes(normStatus)) {
    return badRequest("invalid status");
  }

  // Resolve app_user_id from contact_submissions using wallet/email
  try {
    let app_user_id: string | null = null;

    if (wallet_address) {
      const { data, error } = await supabase
        .from("contact_submissions")
        .select("id")
        .eq("wallet_address", wallet_address)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      app_user_id = data?.id ?? null;
    }

    if (!app_user_id && user_email) {
      const { data, error } = await supabase
        .from("contact_submissions")
        .select("id")
        .ilike("email", user_email)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      app_user_id = data?.id ?? null;
    }

    if (!app_user_id) {
      return badRequest("app_user not found for provided identifiers", { user_email, wallet_address });
    }

    // Build upsert payload
    const nowIso = new Date().toISOString();
    let effectiveStatus = normStatus;
    if (["success", "verified", "done"].includes(normStatus)) effectiveStatus = "completed";
    const row: Record<string, any> = {
      app_user_id,
      artifact_id,
      artifact_hash,
      verification_request_id,
      status: effectiveStatus,
      compliance_profile: compliance_profile ?? null,
      updated_at: nowIso,
    };

    // Set verified_at for completed-like statuses
    if (["completed"].includes(effectiveStatus)) row["verified_at"] = nowIso;

    // Optional metrics if provided
    if (typeof score === "number" && Number.isFinite(score)) row["score"] = score;
    if (typeof controls_passed === "number") row["controls_passed"] = controls_passed;
    if (typeof controls_failed === "number") row["controls_failed"] = controls_failed;

    // Upsert by unique verification_request_id
    const { data: up, error: upErr } = await supabase
      .from("user_verifications")
      .upsert(row, { onConflict: "verification_request_id" })
      .select("id, status, verified_at, updated_at")
      .single();

    if (upErr) throw upErr;

    return json({ ok: true, verification_id: up?.id, status: up?.status, verified_at: up?.verified_at, updated_at: up?.updated_at });
  } catch (e: any) {
    const msg = typeof e?.message === "string" ? e.message : String(e);
    return serverError(msg);
  }
});
