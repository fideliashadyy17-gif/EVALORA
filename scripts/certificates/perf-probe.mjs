/**
 * Certificate performance probe — measures the REAL production timings for
 * opening a competition/batch surface (dashboard + list APIs), the heavy
 * leaderboard recompute, and both PDF render paths, through a real owner
 * browser session (cookies, exactly like the UI).
 *
 * Runs where production is reachable (GitHub runner — the sandbox has no
 * egress). Two runs make the before/after pair for the optimization work:
 *   node scripts/certificates/perf-probe.mjs   # LABEL=before|after
 *
 * Output: evidence/cert-perf/results-<label>.json + a table on stdout
 * (min / median / max over N samples per endpoint, body bytes included).
 * No writes are performed: every call is GET except the leaderboard POST,
 * which is a pure read/recompute.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/$/, "");
const OWNER_EMAIL = process.env.OWNER_EMAIL || "cert-e2e-owner@evalora.test";
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "CertE2E-Owner!2026";
const LABEL = process.env.LABEL || "manual";
const SAMPLES = Number(process.env.SAMPLES || 3);
const OUT = process.env.EVIDENCE_DIR || path.join(process.cwd(), "evidence/cert-perf");

const { chromium } = await import("playwright");
await mkdir(OUT, { recursive: true });

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted.length % 2
    ? sorted[(sorted.length - 1) / 2]
    : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  return {
    min: Math.round(sorted[0]),
    median: Math.round(median),
    max: Math.round(sorted[sorted.length - 1]),
  };
}

async function timed(fn) {
  const started = performance.now();
  const res = await fn();
  // Consume the body so transfer time is included in the measurement.
  const buf = await res.body().catch(() => null);
  const ms = performance.now() - started;
  return { ms, status: res.status(), bytes: buf?.length ?? 0 };
}

const browser = await chromium.launch();
const results = { label: LABEL, base: BASE, when: new Date().toISOString(), samples: SAMPLES, endpoints: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

  // Real login through the site's own form (same as prepare-probe), so every
  // later page.request call carries the exact cookies the UI would send.
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.locator('input[name="email"]').fill(OWNER_EMAIL);
  await page.locator('input[name="password"]').fill(OWNER_PASSWORD);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 }),
    page.locator('button[type="submit"]').first().click(),
  ]);
  if (page.url().includes("/login")) throw new Error(`login failed (url=${page.url()})`);
  console.log(`login ${OWNER_EMAIL} OK`);

  // Discover ids for the parameterised endpoints.
  const firstJson = async (url, init) => {
    const res = await page.request.get(url, init ? { ...init } : undefined);
    if (!res.ok()) throw new Error(`${url} → ${res.status()}`);
    return res.json();
  };
  const sources = (await firstJson(`${BASE}/api/certificates/sources`)).sources ?? [];
  const batches = (await firstJson(`${BASE}/api/certificates/batches`)).batches ?? [];
  const registry = (await firstJson(`${BASE}/api/certificates/registry`)).certificates ?? [];
  // Prefer a finalized source with a session — the leaderboard endpoint
  // answers 409 for live sessions and the timing would be meaningless.
  const sourceId = (sources.find((s) => s.finalized && s.session_id) ?? sources[0])?.id ?? null;
  // Complete-render needs a certificate that actually has a PDF: prepared /
  // awaiting rows 404 by design.
  const certId =
    (registry.find((c) => ["generated", "issued", "printed"].includes(c.status)) ?? registry[0])?.id ?? null;
  const batchId = batches[0]?.id ?? null;
  if (!sourceId || !batchId || !certId) {
    throw new Error(`fixture missing (source=${sourceId} batch=${batchId} cert=${certId})`);
  }

  const scenarios = [
    { name: "GET /dashboard/certificates (hub HTML)", run: () => page.request.get(`${BASE}/dashboard/certificates`) },
    { name: "GET /dashboard/certificates/pre-print (HTML)", run: () => page.request.get(`${BASE}/dashboard/certificates/pre-print`) },
    { name: "GET /api/certificates/sources", run: () => page.request.get(`${BASE}/api/certificates/sources`) },
    { name: "GET /api/certificates/templates", run: () => page.request.get(`${BASE}/api/certificates/templates`) },
    { name: "GET /api/certificates/settings", run: () => page.request.get(`${BASE}/api/certificates/settings`) },
    { name: "GET /api/certificates/batches", run: () => page.request.get(`${BASE}/api/certificates/batches`) },
    { name: "GET /api/certificates/batches/{id}", run: () => page.request.get(`${BASE}/api/certificates/batches/${batchId}`) },
    { name: "GET /api/certificates/registry", run: () => page.request.get(`${BASE}/api/certificates/registry`) },
    {
      name: "POST /api/certificates/leaderboard",
      run: () =>
        page.request.post(`${BASE}/api/certificates/leaderboard`, {
          data: { source_id: sourceId },
          timeout: 120_000,
        }),
    },
    {
      name: "GET /api/certificates/batches/{id}/preprint (PDF render)",
      run: () => page.request.get(`${BASE}/api/certificates/batches/${batchId}/preprint`, { timeout: 120_000 }),
    },
    {
      name: "GET /api/certificates/{id}/pdf (complete render)",
      run: () => page.request.get(`${BASE}/api/certificates/${certId}/pdf`, { timeout: 120_000 }),
    },
  ];

  // One warm-up pass per endpoint (absorbs cold start) then N samples.
  for (const s of scenarios) {
    try {
      await timed(s.run);
    } catch (err) {
      console.log(`WARMUP FAILED ${s.name}: ${err.message}`);
    }
  }

  for (const s of scenarios) {
    const samples = [];
    let status = 0;
    let bytes = 0;
    let failure = null;
    for (let i = 0; i < SAMPLES; i++) {
      try {
        const r = await timed(s.run);
        samples.push(r.ms);
        status = r.status;
        bytes = r.bytes;
        if (r.status >= 400) failure = `HTTP ${r.status}`;
      } catch (err) {
        failure = err.message;
        break;
      }
    }
    const entry = {
      endpoint: s.name,
      status,
      bytes,
      ...(samples.length ? stats(samples) : {}),
      failure,
      raw_ms: samples.map((n) => Math.round(n)),
    };
    results.endpoints.push(entry);
    const st = samples.length ? `min ${entry.min}ms · median ${entry.median}ms · max ${entry.max}ms` : "FAILED";
    console.log(`${failure && !samples.length ? "FAIL" : "OK  "} ${s.name} → ${status} ${st}${failure ? ` (${failure})` : ""} ${bytes}B`);
  }

  const outFile = path.join(OUT, `results-${LABEL}.json`);
  await writeFile(outFile, `${JSON.stringify(results, null, 2)}\n`);
  console.log(`\nwrote ${outFile}`);
} finally {
  await browser.close();
}
