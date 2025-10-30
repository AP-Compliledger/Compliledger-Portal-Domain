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
  oscal?: {
    directory_url?: string | null;
    directory_cid?: string | null;
    component_definition?: string | null;
    assessment_plan?: string | null;
    assessment_results?: string | null;
    poam?: string | null;
  } | null;
  chain?: {
    registry_tx_url?: string | null;
    registry_tx_id?: string | null;
    oracle_tx_url?: string | null;
    oracle_tx_id?: string | null;
  } | null;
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
    oscal,
    chain,
  } = body;

  if (!artifact_id || !artifact_hash) return badRequest("artifact_id and artifact_hash are required");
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
      if (!user_email && !wallet_address) {
        return badRequest("user identifier required (email or wallet)");
      }
      const insertObj: Record<string, any> = {};
      if (user_email != null) insertObj["email"] = user_email;
      if (wallet_address != null) insertObj["wallet_address"] = wallet_address;
      const { data: ins, error: insErr } = await supabase
        .from("contact_submissions")
        .insert(insertObj)
        .select("id")
        .single();
      if (insErr || !ins?.id) {
        return badRequest("failed to create app_user", { cause: String(insErr?.message || insErr || 'unknown') });
      }
      app_user_id = ins.id;
    }

    // Pre-read existing row to detect transitions and watcher state
    let prevRow: any = null;
    try {
      if (verification_request_id) {
        const { data: prev, error: prevErr } = await supabase
          .from("user_verifications")
          .select("id,status,email_sent_at,watch_scheduled_at")
          .eq("verification_request_id", verification_request_id)
          .maybeSingle();
        if (!prevErr) prevRow = prev || null;
        // If not found by request_id, try to find a recent provisional/null row for this user+artifact to merge into
        if (!prevRow) {
          // Prefer a provisional row (verification_request_id == artifact_hash)
          const { data: prevProv, error: prevProvErr } = await supabase
            .from("user_verifications")
            .select("id,status,email_sent_at,watch_scheduled_at")
            .eq("app_user_id", app_user_id)
            .eq("artifact_hash", artifact_hash)
            .eq("verification_request_id", artifact_hash)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (!prevProvErr && prevProv) prevRow = prevProv;
        }
        if (!prevRow) {
          const { data: prevLocal, error: prevLocalErr } = await supabase
            .from("user_verifications")
            .select("id,status,email_sent_at,watch_scheduled_at")
            .eq("app_user_id", app_user_id)
            .eq("artifact_hash", artifact_hash)
            .ilike("verification_request_id", "local-%")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (!prevLocalErr && prevLocal) prevRow = prevLocal;
        }
        if (!prevRow) {
          const { data: prevNull, error: prevNullErr } = await supabase
            .from("user_verifications")
            .select("id,status,email_sent_at,watch_scheduled_at")
            .eq("app_user_id", app_user_id)
            .eq("artifact_hash", artifact_hash)
            .is("verification_request_id", null)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (!prevNullErr) prevRow = prevNull || null;
        }
      } else {
        // First try to find a provisional row (legacy: verification_request_id == artifact_hash)
        const { data: prevProv2, error: prevProvErr2 } = await supabase
          .from("user_verifications")
          .select("id,status,email_sent_at,watch_scheduled_at")
          .eq("app_user_id", app_user_id)
          .eq("artifact_hash", artifact_hash)
          .eq("verification_request_id", artifact_hash)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (!prevProvErr2 && prevProv2) prevRow = prevProv2;
        if (!prevRow) {
          // Next, a modern provisional row (verification_request_id starts with 'local-')
          const { data: prevLocal2, error: prevLocalErr2 } = await supabase
            .from("user_verifications")
            .select("id,status,email_sent_at,watch_scheduled_at")
            .eq("app_user_id", app_user_id)
            .eq("artifact_hash", artifact_hash)
            .ilike("verification_request_id", "local-%")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (!prevLocalErr2 && prevLocal2) prevRow = prevLocal2;
        }
        if (!prevRow) {
          const { data: prev2, error: prevErr2 } = await supabase
            .from("user_verifications")
            .select("id,status,email_sent_at,watch_scheduled_at")
            .eq("app_user_id", app_user_id)
            .eq("artifact_hash", artifact_hash)
            .is("verification_request_id", null)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (!prevErr2) prevRow = prev2 || null;
        }
      }
    } catch {}

    // Build upsert payload
    const nowIso = new Date().toISOString();
    let effectiveStatus = normStatus;
    if (["success", "verified", "done"].includes(normStatus)) effectiveStatus = "completed";
    if (["in_progress", "running", "progress", "processing", "started"].includes(normStatus)) effectiveStatus = "pending";
    const rowBase: Record<string, any> = {
      app_user_id,
      artifact_id,
      artifact_hash,
      status: effectiveStatus,
      compliance_profile: compliance_profile ?? null,
      updated_at: nowIso,
    };
    // Set verified_at for completed-like statuses
    if (["completed"].includes(effectiveStatus)) rowBase["verified_at"] = nowIso;
    const row: Record<string, any> = verification_request_id ? { ...rowBase, verification_request_id } : { ...rowBase };

    // Optional metrics if provided
    if (typeof score === "number" && Number.isFinite(score)) row["score"] = score;
    if (typeof controls_passed === "number") row["controls_passed"] = controls_passed;
    if (typeof controls_failed === "number") row["controls_failed"] = controls_failed;

    // Upsert by unique verification_request_id
    let up: any = null;
    let upErr: any = null;
    if (verification_request_id) {
      if (prevRow?.id) {
        // Merge into the existing row (null-request-id row or an existing req-id row)
        const res = await supabase
          .from("user_verifications")
          .update(row)
          .eq("id", prevRow.id)
          .select("id, status, verified_at, updated_at")
          .single();
        up = res.data; upErr = res.error;
      } else {
        const res = await supabase
          .from("user_verifications")
          .upsert(row, { onConflict: "verification_request_id" })
          .select("id, status, verified_at, updated_at")
          .single();
        up = res.data; upErr = res.error;
      }
    } else {
      if (prevRow?.id) {
        // Do not clear verification_request_id on existing row; update only base fields
        const res = await supabase
          .from("user_verifications")
          .update(rowBase)
          .eq("id", prevRow.id)
          .select("id, status, verified_at, updated_at")
          .single();
        up = res.data; upErr = res.error;
      } else {
        // Avoid null inserts if the schema enforces NOT NULL; use a provisional random id
        // and merge later using (app_user_id, artifact_hash)
        const provisionalId = `local-${(globalThis as any).crypto?.randomUUID ? (globalThis as any).crypto.randomUUID() : Math.random().toString(36).slice(2)}`;
        const insertRow = { ...rowBase, verification_request_id: provisionalId };
        const res = await supabase
          .from("user_verifications")
          .insert(insertRow)
          .select("id, status, verified_at, updated_at")
          .single();
        up = res.data; upErr = res.error;
      }
    }
    if (upErr) throw upErr;

    // Best-effort persist additional OSCAL and chain fields if provided
    try {
      const extra: Record<string, any> = {};
      if (oscal && typeof oscal === "object") {
        if (oscal.directory_url != null) extra["oscal_dir_url"] = oscal.directory_url;
        if (oscal.directory_cid != null) extra["oscal_dir_cid"] = oscal.directory_cid;
        const files: Record<string, any> = {};
        if (oscal.component_definition != null) files["component_definition"] = oscal.component_definition;
        if (oscal.assessment_plan != null) files["assessment_plan"] = oscal.assessment_plan;
        if (oscal.assessment_results != null) files["assessment_results"] = oscal.assessment_results;
        if (oscal.poam != null) files["poam"] = oscal.poam;
        if (Object.keys(files).length > 0) extra["oscal_files"] = files;
      }
      if (chain && typeof chain === "object") {
        if (chain.registry_tx_url != null) extra["registry_tx_url"] = chain.registry_tx_url;
        if (chain.registry_tx_id != null) extra["registry_tx_id"] = chain.registry_tx_id;
        if (chain.oracle_tx_url != null) extra["oracle_tx_url"] = chain.oracle_tx_url;
        if (chain.oracle_tx_id != null) extra["oracle_tx_id"] = chain.oracle_tx_id;
      }
      if (Object.keys(extra).length > 0) {
        await supabase
          .from("user_verifications")
          .update(extra)
          .eq("id", up?.id);
      }
    } catch {}

    let scheduled_watch = false;
    let email_dispatched = false;

    const MAILER_URL = Deno.env.get("MAILER_WEBHOOK_URL") || "";
    const MAILER_SECRET = Deno.env.get("MAILER_WEBHOOK_SECRET") || "";

    // Resolve recipient email if not provided
    let recipientEmail: string | null = (user_email && String(user_email)) || null;
    if (!recipientEmail) {
      try {
        const { data: cRow } = await supabase
          .from("contact_submissions")
          .select("email")
          .eq("id", app_user_id)
          .maybeSingle();
        recipientEmail = (cRow as any)?.email || null;
      } catch {}
    }

    // Schedule watcher on first pending insert if webhook configured
    if (MAILER_URL && effectiveStatus === "pending" && verification_request_id) {
      const alreadyScheduled = Boolean(prevRow?.watch_scheduled_at);
      if (!alreadyScheduled) {
        try {
          const payload = {
            mode: "watch",
            verification_request_id,
            artifact_hash,
            app_user_id,
            user_email: recipientEmail,
            compliance_profile,
            oscal: oscal || null,
          };
          await fetch(`${MAILER_URL}/notify-run`, {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-webhook-secret": MAILER_SECRET,
            },
            body: JSON.stringify(payload),
          });
          try {
            await supabase
              .from("user_verifications")
              .update({ watch_scheduled_at: nowIso, watch_state: "scheduled" })
              .eq("id", up?.id);
          } catch {}
          scheduled_watch = true;
        } catch {}
      }
    }

    // On first transition to completed, send the report if webhook configured
    if (MAILER_URL && effectiveStatus === "completed" && !prevRow?.email_sent_at && verification_request_id) {
      try {
        let oscalOut = oscal || null;
        if (!oscalOut) {
          try {
            const { data: vRow } = await supabase
              .from("user_verifications")
              .select("oscal_dir_url, oscal_dir_cid, oscal_files")
              .eq("verification_request_id", verification_request_id)
              .maybeSingle();
            if (vRow) {
              oscalOut = {
                directory_url: (vRow as any)?.oscal_dir_url || null,
                directory_cid: (vRow as any)?.oscal_dir_cid || null,
                component_definition: (vRow as any)?.oscal_files?.component_definition || null,
                assessment_plan: (vRow as any)?.oscal_files?.assessment_plan || null,
                assessment_results: (vRow as any)?.oscal_files?.assessment_results || null,
                poam: (vRow as any)?.oscal_files?.poam || null,
              } as any;
            }
          } catch {}
        }

        const sendPayload = {
          mode: "send",
          verification_request_id,
          artifact_hash,
          user_email: recipientEmail,
          compliance_profile,
          score: typeof score === "number" ? score : null,
          controls_passed: typeof controls_passed === "number" ? controls_passed : null,
          controls_failed: typeof controls_failed === "number" ? controls_failed : null,
          oscal: oscalOut,
          chain: chain || null,
        };
        await fetch(`${MAILER_URL}/send-report`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-webhook-secret": MAILER_SECRET,
          },
          body: JSON.stringify(sendPayload),
        });
        try {
          await supabase
            .from("user_verifications")
            .update({ email_sent_at: nowIso, watch_state: "completed" })
            .eq("id", up?.id);
        } catch {}
        email_dispatched = true;
      } catch {}
    }

    return json({ ok: true, verification_id: up?.id, status: up?.status, verified_at: up?.verified_at, updated_at: up?.updated_at, scheduled_watch, email_dispatched });
  } catch (e: any) {
    const msg = typeof e?.message === "string" ? e.message : String(e);
    return serverError(msg);
  }
});
