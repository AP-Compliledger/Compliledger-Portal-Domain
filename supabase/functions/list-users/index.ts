// @ts-nocheck
// deno-lint-ignore-file no-explicit-any
// Edge Function: list-users
// Purpose: Return a paginated list of users with basic info and verification counts.
//
// Query/Body params (GET or POST):
// - q?: string                    Free-text search over email, wallet_address, display_name, full_name
// - limit?: number                Default 20
// - offset?: number               Default 0
// - sort?: string                 One of: created_at, updated_at (default: created_at)
// - order?: string                asc|desc (default: desc)
// - include_status_breakdown?: boolean  If true, returns per-status counts
// - include_feedback_count?: boolean    If true, returns feedback count per user
// - include_last_run_at?: boolean       If true, returns last_run_at from user_verifications
//
// Response:
// {
//   ok: true,
//   total: number,
//   items: [
//     {
//       id, wallet_address, email, display_name, full_name, created_at, updated_at,
//       verification_count,
//       verification_status_breakdown?: { [status: string]: number },
//       feedback_count?: number,
//       last_run_at?: string | null,
//     }
//   ]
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

function toBool(x: any, d = false) {
  if (typeof x === 'boolean') return x;
  if (typeof x === 'string') return /^(1|true|yes|on)$/i.test(x.trim());
  return d;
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

  const q = String(params?.q ?? '').trim();
  const limit = toInt(params?.limit, 20);
  const offset = toInt(params?.offset, 0);
  const sort = String(params?.sort ?? 'created_at').toLowerCase();
  const order = String(params?.order ?? 'desc').toLowerCase() === 'asc' ? { ascending: true } : { ascending: false };
  const include_status_breakdown = toBool(params?.include_status_breakdown, false);
  const include_feedback_count = toBool(params?.include_feedback_count, false);
  const include_last_run_at = toBool(params?.include_last_run_at, false);

  const allowedSort = new Set([ 'created_at', 'updated_at' ]);
  const sortCol = allowedSort.has(sort) ? sort : 'created_at';

  try {
    // Build base users query
    let usersQ = supabase
      .from('contact_submissions')
      .select('id, wallet_address, email, display_name, full_name, created_at, updated_at');

    if (q) {
      // OR filter across columns
      // Note: PostgREST or() expects "col.ilike.*pattern*" style
      const patt = `%${q}%`;
      usersQ = usersQ.or(
        [
          `email.ilike.${patt}`,
          `wallet_address.ilike.${patt}`,
          `display_name.ilike.${patt}`,
          `full_name.ilike.${patt}`,
        ].join(',')
      );
    }

    usersQ = usersQ.order(sortCol as any, order).range(offset, Math.max(offset, offset + limit - 1));

    const { data: items, error: listErr } = await usersQ;
    if (listErr) throw listErr;

    // Total count for pagination
    let total = 0;
    {
      let cntQ = supabase
        .from('contact_submissions')
        .select('id', { count: 'exact', head: true });
      if (q) {
        const patt = `%${q}%`;
        cntQ = cntQ.or(
          [
            `email.ilike.${patt}`,
            `wallet_address.ilike.${patt}`,
            `display_name.ilike.${patt}`,
            `full_name.ilike.${patt}`,
          ].join(',')
        );
      }
      const { count, error: cntErr } = await cntQ;
      if (cntErr) throw cntErr;
      total = count || 0;
    }

    const ids = (items || []).map((u: any) => u.id);
    const byId: Record<string, any> = {};
    for (const u of (items || [])) {
      byId[u.id] = { ...u, verification_count: 0 };
    }

    if (ids.length > 0) {
      // Fetch all runs for these users and aggregate client-side
      const { data: runs, error: rErr } = await supabase
        .from('user_verifications')
        .select('app_user_id, status, created_at')
        .in('app_user_id', ids);
      if (rErr) throw rErr;
      for (const row of (runs || [])) {
        const key = row.app_user_id as string;
        if (!byId[key]) continue;
        byId[key].verification_count = (byId[key].verification_count || 0) + 1;
        if (include_status_breakdown) {
          const st = String(row.status || 'unknown');
          if (!byId[key].verification_status_breakdown) byId[key].verification_status_breakdown = {};
          byId[key].verification_status_breakdown[st] = (byId[key].verification_status_breakdown[st] || 0) + 1;
        }
        if (include_last_run_at) {
          const ts = row.created_at as string;
          if (!byId[key].last_run_at || (ts && ts > byId[key].last_run_at)) byId[key].last_run_at = ts;
        }
      }

      // Feedback counts per user
      if (include_feedback_count) {
        const { data: fRows, error: fErr } = await supabase
          .from('feedback_entries')
          .select('app_user_id')
          .in('app_user_id', ids);
        if (fErr) throw fErr;
        for (const fr of (fRows || [])) {
          const key = fr.app_user_id as string;
          if (!byId[key]) continue;
          byId[key].feedback_count = (byId[key].feedback_count || 0) + 1;
        }
      }
    }

    const outItems = ids.map((id: string) => byId[id]);
    return json({ ok: true, total, items: outItems });
  } catch (e: any) {
    const msg = typeof e?.message === 'string' ? e.message : String(e);
    return serverError(msg);
  }
});
