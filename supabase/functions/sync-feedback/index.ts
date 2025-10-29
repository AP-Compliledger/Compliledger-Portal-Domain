// @ts-nocheck
// deno-lint-ignore-file no-explicit-any
// Edge Function: sync-feedback
// Purpose: Mirror feedback items into public.feedback_entries and link to verification runs.
// - Resolve app_user_id via wallet/email
// - Upsert feedback_entries by external feedback id
// - Optionally link to latest user_verifications row by artifact_hash
// - Optionally set contact_submissions.feedback_user_id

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

type FeedbackSyncPayload = {
  id?: number | string;
  feedback_user_id?: string | null;
  report_id?: number | null;
  rating?: number | null;
  nps_rating?: number | null;
  comment?: string | null;
  source?: string | null;
  consent?: boolean | null;
  consented_at?: string | null;
  artifact_hash?: string | null;
  user_email?: string | null;
  wallet_address?: string | null;
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return badRequest("Use POST with JSON body");

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || Deno.env.get("VITE_SUPABASE_URL");
  const SERVICE_KEY = Deno.env.get("SERVICE_ROLE_KEY") || Deno.env.get("VITE_SUPABASE_SERVICE_ROLE_KEY");
  if (!SUPABASE_URL || !SERVICE_KEY) return unauthorized("Missing server credentials");

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  let body: FeedbackSyncPayload;
  try {
    body = (await req.json()) as FeedbackSyncPayload;
  } catch {
    return badRequest("Invalid JSON body");
  }

  const {
    id,
    feedback_user_id,
    report_id,
    rating,
    nps_rating,
    comment,
    source,
    consent,
    consented_at,
    artifact_hash,
    user_email,
    wallet_address,
  } = body;

  if (id == null) return badRequest("feedback id is required");

  try {
    // Resolve app_user_id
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
    if (!app_user_id) return badRequest("app_user not found for provided identifiers", { user_email, wallet_address });

    // Link to latest verification run for this artifact/user if provided
    let verification_run_id: string | null = null;
    if (artifact_hash) {
      const { data: run, error: runErr } = await supabase
        .from("user_verifications")
        .select("id")
        .eq("app_user_id", app_user_id)
        .eq("artifact_hash", artifact_hash)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (runErr) throw runErr;
      verification_run_id = (run as any)?.id ?? null;
    }

    const nowIso = new Date().toISOString();
    // Build row for upsert with only provided fields to avoid clobbering existing values
    const fid = typeof id === 'string' ? Number(id) : id;
    const row: Record<string, any> = {
      id: fid,
      app_user_id,
      updated_at: nowIso,
    };
    if (verification_run_id) row["verification_run_id"] = verification_run_id;
    if ("feedback_user_id" in body) row["feedback_user_id"] = feedback_user_id ?? null;
    if ("report_id" in body) row["report_id"] = (report_id == null ? null : report_id);
    if ("rating" in body) row["rating"] = (typeof rating === 'number' ? rating : null);
    if ("nps_rating" in body) row["nps_rating"] = (typeof nps_rating === 'number' ? nps_rating : null);
    if ("comment" in body) row["comment"] = (typeof comment === 'string' ? comment : null);
    if ("source" in body) row["source"] = (typeof source === 'string' ? source : null);
    if ("consent" in body) row["consent"] = (typeof consent === 'boolean' ? consent : null);
    if ("consented_at" in body) row["consented_at"] = consented_at ?? null;
    // If consent is true and consented_at wasn't provided, set it automatically
    if (("consent" in body) && consent === true && !("consented_at" in body)) row["consented_at"] = nowIso;

    // Upsert feedback entry
    const { data: up, error: upErr } = await supabase
      .from("feedback_entries")
      .upsert(row, { onConflict: "id" })
      .select("id, verification_run_id")
      .single();
    if (upErr) throw upErr;

    // Backfill contact_submissions.feedback_user_id if missing
    if (feedback_user_id) {
      await supabase
        .from("contact_submissions")
        .update({ feedback_user_id })
        .eq("id", app_user_id)
        .is("feedback_user_id", null);
    }

    return json({ ok: true, feedback_id: up?.id, verification_run_id: up?.verification_run_id || verification_run_id });
  } catch (e: any) {
    const msg = typeof e?.message === "string" ? e.message : String(e);
    return serverError(msg);
  }
});
