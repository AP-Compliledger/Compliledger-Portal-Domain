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
  const STRIPE_PRICE_ID = Deno.env.get("STRIPE_PRICE_ID");
  if (!SUPABASE_URL || !SERVICE_KEY) return unauthorized("Missing server credentials");
  if (!STRIPE_SECRET_KEY || !STRIPE_PRICE_ID) return badRequest("Stripe not configured");

  const stripe = new Stripe(STRIPE_SECRET_KEY, { apiVersion: "2024-06-20" as any });
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  let body: any;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body"); }

  const user_email = (body?.user_email ? String(body.user_email) : null) as string | null;
  const wallet_address = (body?.wallet_address ? String(body.wallet_address) : null) as string | null;
  const return_url = (body?.return_url ? String(body.return_url) : null) as string | null;
  const cancel_url = (body?.cancel_url ? String(body.cancel_url) : null) as string | null;
  const return_path = (body?.return_path ? String(body.return_path) : "/company") as string;
  if (!user_email && !wallet_address) return badRequest("user identifier required (email or wallet)");
  if (!return_url || !cancel_url) return badRequest("return_url and cancel_url are required");

  // Resolve or create app user
  let row: any = null;
  try {
    if (wallet_address) {
      const { data } = await supabase
        .from("contact_submissions")
        .select("id,is_paid,paid_at,stripe_customer_id,email,wallet_address")
        .eq("wallet_address", wallet_address)
        .limit(1)
        .maybeSingle();
      if (data) row = data;
    }
    if (!row && user_email) {
      const { data } = await supabase
        .from("contact_submissions")
        .select("id,is_paid,paid_at,stripe_customer_id,email,wallet_address")
        .ilike("email", user_email)
        .limit(1)
        .maybeSingle();
      if (data) row = data;
    }
  } catch {}

  if (row?.is_paid) {
    return json({ ok: true, already_paid: true });
  }

  if (!row) {
    const insertObj: Record<string, any> = { is_paid: false };
    if (user_email) insertObj["email"] = user_email;
    if (wallet_address) insertObj["wallet_address"] = wallet_address;
    const { data: ins, error: insErr } = await supabase
      .from("contact_submissions")
      .insert(insertObj)
      .select("id,email,wallet_address")
      .single();
    if (insErr || !ins?.id) return badRequest("failed to create app_user");
    row = ins;
  }

  // Create/resolve Stripe Customer
  let customerId: string | null = row?.stripe_customer_id || null;
  try {
    if (!customerId && user_email) {
      const c = await stripe.customers.create({ email: user_email });
      customerId = c.id;
      await supabase
        .from("contact_submissions")
        .update({ stripe_customer_id: customerId })
        .eq("id", row.id);
    }
  } catch {}

  // Create Checkout Session
  const success = `${return_url}${return_url.includes("?") ? "&" : "?"}session_id={CHECKOUT_SESSION_ID}&return=${encodeURIComponent(return_path)}`;
  const cancel = cancel_url;
  const sessionParams: any = {
    mode: "payment",
    line_items: [{ price: STRIPE_PRICE_ID, quantity: 1 }],
    success_url: success,
    cancel_url: cancel,
    allow_promotion_codes: false,
    
  };
  if (customerId) sessionParams.customer = customerId;
  else if (user_email) sessionParams.customer_email = user_email;
  sessionParams.metadata = {
    app_user_id: row.id,
    wallet_address: wallet_address || "",
    email: user_email || "",
    return_path,
  };

  const session = await stripe.checkout.sessions.create(sessionParams);
  if (!session?.url) return badRequest("failed to create session");
  return json({ ok: true, url: session.url });
});
