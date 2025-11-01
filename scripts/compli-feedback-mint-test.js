#!/usr/bin/env node
/**
 * Compli Feedback → NFT Mint end‑to‑end test
 * -------------------------------------------------
 * Creates feedback, triggers NFT mint, then polls until it’s minted
 * and prints how long it took. No external deps (Node 18+).
 *
 * USAGE (examples):
 *   node compli-feedback-mint-test.js \
 *     --email "arpit2005singh@gmail.com" \
 *     --base "https://compli-feedback-production.up.railway.app" \
 *     --rating 1 --nps 10 --comment "string" --source "email"
 *
 * Optional flags:
 *   --poll-interval 2000   Initial poll interval in ms (default 2000)
 *   --max-interval 15000   Max poll interval for backoff in ms (default 15000)
 *   --timeout 600000       Overall timeout in ms (default 600000 = 10 min)
 *   --feedback-id 31       Skip creation and reuse an existing feedback id
 *   --report-id 0          report_id to include when creating feedback (default 0)
 *
 * Exit codes:
 *   0 on success (minted)
 *   1 on failure (HTTP/validation)
 *   2 on timeout
 */

// ------------------------ tiny CLI parser ------------------------
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur) => {
    if (cur.startsWith("--")) acc.push([cur.replace(/^--/, ""), true]);
    else if (acc.length && acc[acc.length - 1][1] === true) acc[acc.length - 1][1] = cur;
    return acc;
  }, /** @type {[string, any][]} */ ([]))
);

function required(name) {
  const v = args[name];
  if (!v) {
    console.error(`Missing required --${name}`);
    process.exit(1);
  }
  return v;
}

// ------------------------ config ------------------------
const BASE = (args.base || "https://compli-feedback-production.up.railway.app").replace(/\/$/, "");
const EMAIL = required("email");
const RATING = Number(args.rating ?? 1);
const NPS = Number(args.nps ?? 10);
const COMMENT = args.comment ?? "Automated test";
const SOURCE = args.source ?? "email";
const REPORT_ID = args["report-id"] !== undefined ? Number(args["report-id"]) : 0;
const FEEDBACK_ID = args["feedback-id"] ? Number(args["feedback-id"]) : null;
const INITIAL_INTERVAL = Number(args["poll-interval"] ?? 2000);
const MAX_INTERVAL = Number(args["max-interval"] ?? 15000);
const OVERALL_TIMEOUT = Number(args.timeout ?? 6600000); // 10 minutes

// ------------------------ helpers ------------------------
const nowIso = () => new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(path, options = {}) {
  const url = `${BASE}${path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000); // 30s per-request
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        accept: "application/json",
        "Content-Type": options.body ? "application/json" : undefined,
        "X-User-Email": EMAIL,
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const text = await res.text();
    let json;
    try { json = text ? JSON.parse(text) : {}; } catch (e) { json = { raw: text }; }
    if (!res.ok) {
      const detail = typeof json === "object" ? JSON.stringify(json) : text;
      throw new Error(`HTTP ${res.status} ${res.statusText} → ${detail}`);
    }
    return json;
  } finally {
    clearTimeout(timeout);
  }
}

function print(obj, label) {
  console.log(`\n=== ${label} @ ${nowIso()} ===`);
  console.log(JSON.stringify(obj, null, 2));
}

// Persist a simple log to help with debugging
const log = [];
function logStep(step, data) {
  log.push({ t: nowIso(), step, data });
}
async function writeLogToDisk(id) {
  try {
    const fs = await import("node:fs/promises");
    const file = `mint_test_log_${id ?? "unknown"}.json`;
    await fs.writeFile(file, JSON.stringify(log, null, 2), "utf-8");
    console.log(`\nSaved detailed log → ${file}`);
  } catch (e) {
    console.warn("Could not write log:", e.message);
  }
}

// ------------------------ main flow ------------------------
(async () => {
  try {
    let feedbackId = FEEDBACK_ID;
    if (!feedbackId) {
      console.log("Creating feedback...");
      const body = {
        report_id: REPORT_ID,
        rating: RATING,
        nps_rating: NPS,
        comment: COMMENT,
        source: SOURCE,
      };
      const createRes = await fetchJson(`/v1/feedback`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      print(createRes, "Create Feedback Response");
      logStep("create_feedback", createRes);
      feedbackId = createRes.id;
      if (!feedbackId) throw new Error("No feedback id returned from create");
    } else {
      console.log(`Using existing feedback id ${feedbackId}`);
    }

    console.log("Triggering NFT mint...");
    const t0 = Date.now();
    const mintRes = await fetchJson(`/v1/feedback/${feedbackId}/mint-nft`, { method: "POST" });
    print(mintRes, "Mint Trigger Response");
    logStep("mint_trigger", mintRes);

    console.log("Polling NFT status...");
    let interval = INITIAL_INTERVAL;
    let lastStatus = "";
    let attempts = 0;

    while (true) {
      attempts++;
      if (Date.now() - t0 > OVERALL_TIMEOUT) {
        console.error(`\nTimed out after ${(Date.now() - t0) / 1000}s (attempts=${attempts}).`);
        await writeLogToDisk(feedbackId);
        process.exit(2);
      }

      const statusRes = await fetchJson(`/v1/feedback/${feedbackId}/nft`, { method: "GET" });
      print(statusRes, `NFT Status (attempt ${attempts})`);
      logStep("nft_status", statusRes);

      const { status, token_id, tx_hash, explorer_asset, explorer_tx, error_code, need_opt_in, chain } = statusRes;

      if (status && status !== lastStatus) {
        console.log(`Status changed: ${lastStatus || "(start)"} → ${status}`);
        lastStatus = status;
      }

      // success criteria: status != PENDING and we have either a token or a tx
      const minted = (status && !/^PENDING$/i.test(status)) && (token_id || tx_hash || explorer_asset || explorer_tx);

      if (minted) {
        const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2);
        console.log("\n✅ NFT appears minted!");
        console.log(`⏱️  Elapsed: ${elapsedSec}s`);
        console.log(`🧾 Feedback ID: ${feedbackId}`);
        console.log(`🔗 Chain: ${chain ?? "(unknown)"}`);
        console.log(`🪙 Token ID: ${token_id ?? "(n/a)"}`);
        console.log(`⚙️  Tx Hash: ${tx_hash ?? "(n/a)"}`);
        if (explorer_asset) console.log(`🔍 Asset URL: ${explorer_asset}`);
        if (explorer_tx) console.log(`🔍 Tx URL: ${explorer_tx}`);
        if (need_opt_in === true) console.log("⚠️ Wallet opt‑in required before transfer.");
        await writeLogToDisk(feedbackId);
        process.exit(0);
      }

      if (error_code || /FAILED|ERROR/i.test(status || "")) {
        console.error("\n❌ Mint failed.");
        console.error("error_code:", error_code);
        await writeLogToDisk(feedbackId);
        process.exit(1);
      }

      // backoff
      await sleep(interval);
      interval = Math.min(Math.round(interval * 1.5), MAX_INTERVAL);
    }
  } catch (err) {
    console.error("\nUnexpected error:", err?.message || err);
    await writeLogToDisk();
    process.exit(1);
  }
})();
