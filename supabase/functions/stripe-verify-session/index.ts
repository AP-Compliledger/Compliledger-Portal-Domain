// @ts-nocheck
// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import Stripe from "https://esm.sh/stripe@13.11.0?target=deno";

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
  const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY");
  if (!SUPABASE_URL || !SERVICE_KEY) return unauthorized("Missing server credentials");
  if (!STRIPE_SECRET_KEY) return badRequest("Stripe not configured");

  const stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" as any });
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  let body: any;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body"); }

  const session_id = (body?.session_id ? String(body.session_id) : null) as string | null;
  const user_email = (body?.user_email ? String(body.user_email) : null) as string | null;
  const wallet_address = (body?.wallet_address ? String(body.wallet_address) : null) as string | null;
  if (!session_id) return badRequest("session_id is required");

  let session: any = null;
  try { session = await stripe.checkout.sessions.retrieve(session_id); } catch { return badRequest("invalid session_id"); }

  const isPaid = (session?.payment_status === "paid") || (String(session?.status || "").toLowerCase() === "complete");
  if (!isPaid) return json({ ok: false, is_paid: false });

  const app_user_id = session?.metadata?.app_user_id || null;
  const customer_id = (typeof session?.customer === "string" ? session.customer : session?.customer?.id) || null;
  const payment_intent_id = (typeof session?.payment_intent === "string" ? session.payment_intent : session?.payment_intent?.id) || null;
  const emailFromSession = session?.customer_details?.email || null;

  let updated: any = null;
  try {
    const nowIso = new Date().toISOString();
    const patchMin: Record<string, any> = { is_paid: true, paid_at: nowIso };
    const patchStripe: Record<string, any> = {};
    if (customer_id) patchStripe["stripe_customer_id"] = customer_id;
    if (payment_intent_id || session_id) patchStripe["stripe_payment_id"] = payment_intent_id || session_id;

    const tryUpdateStripe = async (idCond: { id?: string; email?: string; wallet?: string }) => {
      try {
        const q = supabase.from("contact_submissions").update(patchStripe);
        if (idCond.id) q.eq("id", idCond.id);
        if (idCond.email) q.ilike("email", idCond.email);
        if (idCond.wallet) q.eq("wallet_address", idCond.wallet);
        await q.select("id").single();
      } catch {}
    };

    // 1) Update minimal patch by strongest identifier available
    if (app_user_id) {
      const { data, error } = await supabase
        .from("contact_submissions")
        .update(patchMin)
        .eq("id", app_user_id)
        .select("id,is_paid,paid_at")
        .single();
      if (!error) {
        updated = data;
        if (Object.keys(patchStripe).length) await tryUpdateStripe({ id: app_user_id });
      }
    }

    // 2) Fallback by email
    if (!updated && (user_email || emailFromSession)) {
      const email = (user_email || emailFromSession) as string;
      const { data, error } = await supabase
        .from("contact_submissions")
        .update(patchMin)
        .ilike("email", email)
        .select("id,is_paid,paid_at")
        .single();
      if (!error && data) {
        updated = data;
        if (Object.keys(patchStripe).length) await tryUpdateStripe({ email });
      }
    }

    // 3) Fallback by wallet
    if (!updated && wallet_address) {
      const { data, error } = await supabase
        .from("contact_submissions")
        .update(patchMin)
        .eq("wallet_address", wallet_address)
        .select("id,is_paid,paid_at")
        .single();
      if (!error && data) {
        updated = data;
        if (Object.keys(patchStripe).length) await tryUpdateStripe({ wallet: wallet_address });
      }
    }
  } catch {}

  if (!updated) return badRequest("could not update user payment state");
  return json({ ok: true, is_paid: true, paid_at: updated?.paid_at || null });
});
