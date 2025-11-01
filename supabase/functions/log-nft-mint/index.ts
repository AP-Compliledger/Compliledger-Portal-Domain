// @ts-nocheck
// deno-lint-ignore-file no-explicit-any
// Edge Function: log-nft-mint
// Purpose: Store NFT minting information linked to a feedback entry.
// Table expectation (create this in your DB):
//   create table if not exists public.nft_mints (
//     feedback_id bigint primary key references public.feedback_entries(id) on delete cascade,
//     nft_proof_id bigint,
//     status text,
//     token_id text,
//     tx_hash text,
//     chain text,
//     explorer_asset text,
//     explorer_tx text,
//     minted_at timestamptz,
//     error_code text,
//     created_at timestamptz not null default now(),
//     updated_at timestamptz not null default now()
//   );
//   create index if not exists idx_nft_mints_nft_proof_id on public.nft_mints(nft_proof_id);
//   -- Optional: trigger to auto-update updated_at
//   -- create function public.set_updated_at() returns trigger as $$ begin new.updated_at = now(); return new; end; $$ language plpgsql;
//   -- create trigger trg_nft_mints_updated_at before update on public.nft_mints for each row execute function public.set_updated_at();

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

type NftMintPayload = {
  nft_proof_id?: number | string | null;
  feedback_id: number | string;
  status?: string | null;
  token_id?: string | number | null;
  tx_hash?: string | null;
  chain?: string | null;
  explorer_asset?: string | null;
  explorer_tx?: string | null;
  minted_at?: string | null;
  error_code?: string | null;
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return badRequest("Use POST with JSON body");

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || Deno.env.get("VITE_SUPABASE_URL");
  const SERVICE_KEY = Deno.env.get("SERVICE_ROLE_KEY") || Deno.env.get("VITE_SUPABASE_SERVICE_ROLE_KEY");
  if (!SUPABASE_URL || !SERVICE_KEY) return unauthorized("Missing server credentials");

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  let body: NftMintPayload;
  try {
    body = (await req.json()) as NftMintPayload;
  } catch {
    return badRequest("Invalid JSON body");
  }

  if (body == null || (body as any) === "") return badRequest("Empty body");

  const {
    nft_proof_id,
    feedback_id,
    status,
    token_id,
    tx_hash,
    chain,
    explorer_asset,
    explorer_tx,
    minted_at,
    error_code,
  } = body;

  if (feedback_id == null || `${feedback_id}`.trim() === "") return badRequest("feedback_id is required");

  try {
    const nowIso = new Date().toISOString();
    const fid = typeof feedback_id === "string" ? Number(feedback_id) : feedback_id;
    const row: Record<string, any> = {
      feedback_id: fid,
      updated_at: nowIso,
    };
    if (nft_proof_id != null) row["nft_proof_id"] = typeof nft_proof_id === "string" ? Number(nft_proof_id) : nft_proof_id;
    if (status !== undefined) row["status"] = status;
    if (token_id !== undefined) row["token_id"] = token_id == null ? null : String(token_id);
    if (tx_hash !== undefined) row["tx_hash"] = tx_hash ?? null;
    if (chain !== undefined) row["chain"] = chain ?? null;
    if (explorer_asset !== undefined) row["explorer_asset"] = explorer_asset ?? null;
    if (explorer_tx !== undefined) row["explorer_tx"] = explorer_tx ?? null;
    if (minted_at !== undefined) row["minted_at"] = minted_at ?? null;
    if (error_code !== undefined) row["error_code"] = error_code ?? null;

    const { data: up, error: upErr } = await supabase
      .from("nft_mints")
      .upsert(row, { onConflict: "feedback_id" })
      .select("feedback_id, nft_proof_id")
      .maybeSingle();
    if (upErr) throw upErr;

    return json({ ok: true, feedback_id: up?.feedback_id ?? fid, nft_proof_id: up?.nft_proof_id ?? row.nft_proof_id });
  } catch (e: any) {
    const msg = typeof e?.message === "string" ? e.message : String(e);
    return serverError(msg);
  }
});
