// @ts-nocheck
// deno-lint-ignore-file no-explicit-any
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return badRequest("Use POST with JSON body");

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || Deno.env.get("VITE_SUPABASE_URL");
  const SERVICE_KEY = Deno.env.get("SERVICE_ROLE_KEY") || Deno.env.get("VITE_SUPABASE_SERVICE_ROLE_KEY");
  if (!SUPABASE_URL || !SERVICE_KEY) return unauthorized("Missing server credentials");

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  let body: any;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body"); }

  const user_email = (body?.user_email ? String(body.user_email) : null) as string | null;
  const wallet_address = (body?.wallet_address ? String(body.wallet_address) : null) as string | null;
  if (!user_email && !wallet_address) return badRequest("user identifier required (email or wallet)");

  let row: any = null;
  try {
    if (wallet_address) {
      const { data, error } = await supabase
        .from("contact_submissions")
        .select("id,is_paid,paid_at")
        .eq("wallet_address", wallet_address)
        .limit(1)
        .maybeSingle();
      if (!error && data) row = data;
    }
    if (!row && user_email) {
      const { data, error } = await supabase
        .from("contact_submissions")
        .select("id,is_paid,paid_at")
        .ilike("email", user_email)
        .limit(1)
        .maybeSingle();
      if (!error && data) row = data;
    }
  } catch {}

  const is_paid = Boolean(row?.is_paid);
  const paid_at = row?.paid_at || null;
  return json({ ok: true, is_paid, paid_at });
});
