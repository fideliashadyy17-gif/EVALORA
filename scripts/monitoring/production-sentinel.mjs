#!/usr/bin/env node
// EVALORA daily production security sentinel — zero secrets, read-only HTTPS.
//
// What it proves from OUTSIDE the infrastructure (the visitor's point of view):
//   1. Availability + build identity: /api/health answers ok:true on
//      env=production with Cache-Control:no-store, and serves the EXPECTED Git
//      commit (waits through a bounded rollout window so a Vercel deploy in
//      flight is not confused with a stale/missing deployment).
//   2. TLS: the certificate chain validates, the protocol is TLS 1.2/1.3 and
//      expiry is not near (WARN < 21 days, FAIL < 7 days or invalid).
//   3. HTTP security headers on the served HTML: strict CSP directives, HSTS,
//      nosniff, frame protection, Referrer-Policy, Permissions-Policy, and no
//      X-Powered-By banner.
//   4. API exposure: mutation-only routes refuse anonymous GET/empty POST and
//      never answer 2xx/5xx or leak environment markers.
//   5. Storage: the PRIVATE buckets (payment-proofs, student-imports) are not
//      anonymously readable/listable through the public Storage endpoints,
//      using only the public Supabase configuration already shipped to every
//      browser (discovered from the site's own bundles, exactly like the
//      sealed acceptance probes).
//
// What it does NOT prove: RLS correctness inside the database (covered by the
// SQL baseline drift check), authenticated business flows (covered by the
// sealed acceptance suites), or CDN edge purge after deletion (documented in
//      docs/SECURITY_AUDIT_2026-12-13.md §10).
//
// Usage:
//   node scripts/monitoring/production-sentinel.mjs \
//     --base https://evalora-edu.online --expect-commit <sha> [--commit-grace-minutes 15] \
//     [--out logs/production-sentinel.json] [--skip-storage]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import tls from "node:tls";
import { discoverPublicSupabaseConfig } from "../acceptance/public-supabase-config.mjs";

const PRIVATE_BUCKETS = ["payment-proofs", "student-imports"];
const LEAK_MARKERS = [
  /SUPABASE_SERVICE_ROLE_KEY/i, /service_role/i, /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /DATABASE_URL/i, /LIVEKIT_API_SECRET/i, /VERCEL_OIDC_TOKEN/i,
];

export function probeTlsCertificate(hostname, { port = 443, timeoutMs = 15_000 } = {}) {
  return new Promise((resolvePromise) => {
    const socket = tls.connect({ host: hostname, port, servername: hostname, rejectUnauthorized: true });
    const done = (value) => { socket.destroy(); resolvePromise(value); };
    socket.setTimeout(timeoutMs, () => done({ ok: false, error: "TLS handshake timeout" }));
    socket.on("error", (error) => done({ ok: false, error: String(error?.message ?? error) }));
    socket.on("secureConnect", () => {
      const cert = socket.getPeerCertificate();
      done({
        ok: true,
        authorized: socket.authorized,
        protocol: socket.getProtocol(),
        validTo: cert?.valid_to ?? null,
        subject: cert?.subject?.CN ?? null,
        issuer: cert?.issuer?.O ?? null,
      });
    });
  });
}

export function evaluateHeaders(headers) {
  const problems = [];
  const get = (name) => headers.get(name) ?? "";
  const csp = get("content-security-policy");
  for (const directive of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'", "upgrade-insecure-requests"]) {
    if (!csp.includes(directive)) problems.push(`CSP missing or weakened: ${directive}`);
  }
  if (/frame-ancestors[^;]*\*/.test(csp)) problems.push("CSP frame-ancestors allows a wildcard origin");
  const hsts = get("strict-transport-security");
  const maxAge = Number(/max-age=(\d+)/i.exec(hsts)?.[1] ?? 0);
  if (maxAge < 15_552_000) problems.push(`HSTS absent or too short (max-age=${maxAge})`);
  if (!/includeSubDomains/i.test(hsts)) problems.push("HSTS missing includeSubDomains");
  if (get("x-content-type-options").toLowerCase() !== "nosniff") problems.push("X-Content-Type-Options != nosniff");
  if (!/^sameorigin$/i.test(get("x-frame-options"))) problems.push("X-Frame-Options != SAMEORIGIN");
  if (!get("referrer-policy")) problems.push("Referrer-Policy missing");
  const pp = get("permissions-policy");
  for (const off of ["geolocation=()", "payment=()", "usb=()"]) {
    if (!pp.replace(/\s/g, "").includes(off)) problems.push(`Permissions-Policy does not disable ${off}`);
  }
  if (!/camera=\(self\)/.test(pp.replace(/\s/g, ""))) problems.push("Permissions-Policy must keep camera scoped to self for proctoring");
  if (get("x-powered-by")) problems.push("X-Powered-By banner is exposed");
  return problems;
}

export function evaluateTls(tlsInfo, { now = Date.now(), warnDays = 21, failDays = 7 } = {}) {
  if (!tlsInfo?.ok) return { status: "FAIL", detail: `TLS handshake failed: ${tlsInfo?.error ?? "unknown"}` };
  const validTo = Date.parse(tlsInfo.validTo ?? "");
  const days = Number.isFinite(validTo) ? Math.floor((validTo - now) / 86_400_000) : -1;
  const detail = `TLS ${tlsInfo.protocol} · authorized=${tlsInfo.authorized} · CN=${tlsInfo.subject} · issuer=${tlsInfo.issuer} · expires ${tlsInfo.validTo} (${days}d)`;
  if (!tlsInfo.authorized || !["TLSv1.2", "TLSv1.3"].includes(tlsInfo.protocol)) return { status: "FAIL", detail };
  if (days < failDays) return { status: "FAIL", detail };
  if (days < warnDays) return { status: "WARN", detail };
  return { status: "PASS", detail };
}

export async function runProductionSentinel({
  base = "https://evalora-edu.online",
  expectedCommit = null,
  commitGraceMs = 15 * 60_000,
  fetchImpl = fetch,
  tlsProbe = probeTlsCertificate,
  publicConfig = null,
  discoverConfig = discoverPublicSupabaseConfig,
  skipStorage = false,
  now = () => Date.now(),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  log = console.log,
} = {}) {
  const origin = base.replace(/\/+$/, "");
  const hostname = new URL(origin).hostname;
  const results = [];
  const add = (name, status, detail) => {
    results.push({ name, status, detail });
    log(`${status} ${name} :: ${detail}`);
  };
  const bodyLeaks = (text) => LEAK_MARKERS.filter((re) => re.test(text)).map(String);

  // 1. Health + served commit (bounded rollout window, cache-busted).
  const deadline = now() + Math.max(0, commitGraceMs);
  let health = null;
  let servedCommit = null;
  for (;;) {
    try {
      const res = await fetchImpl(`${origin}/api/health?cb=${now()}-${Math.random().toString(36).slice(2, 8)}`, {
        signal: AbortSignal.timeout(20_000), headers: { "Cache-Control": "no-cache" },
      });
      const text = await res.text();
      health = res.status === 200 ? JSON.parse(text) : null;
      if (health) {
        const leaks = bodyLeaks(text);
        servedCommit = health?.build?.commit ?? null;
        const noStore = /no-store/i.test(res.headers.get("cache-control") ?? "");
        const healthy = health.ok === true && health?.build?.env === "production";
        if (!healthy || leaks.length || !noStore) {
          add("availability and /api/health contract", "FAIL", `ok=${health.ok} env=${health?.build?.env} no-store=${noStore} leaks=${leaks.join(",") || "none"}`);
          break;
        }
        const want = expectedCommit ? expectedCommit.slice(0, 12) : null;
        if (!want || servedCommit === want) {
          add("availability and /api/health contract", "PASS", `HTTP 200 ok=true env=production no-store · served commit=${servedCommit}${want ? " (matches expected)" : " (no expectation supplied)"}`);
          break;
        }
        if (now() >= deadline) {
          add("production serves the expected commit", "FAIL", `served=${servedCommit} expected=${want} after ${Math.round(commitGraceMs / 60000)} min — Vercel production is not running the target main commit`);
          break;
        }
        log(`WAIT rollout: served=${servedCommit} expected=${want}`);
        await sleep(20_000);
        continue;
      }
      if (now() >= deadline) { add("availability and /api/health contract", "FAIL", `HTTP ${res.status}`); break; }
    } catch (error) {
      if (now() >= deadline) { add("availability and /api/health contract", "FAIL", String(error?.message ?? error)); break; }
    }
    await sleep(20_000);
  }

  // 2. TLS certificate.
  const tlsVerdict = evaluateTls(await tlsProbe(hostname), { now: now() });
  add("HTTPS certificate and protocol", tlsVerdict.status, tlsVerdict.detail);

  // 3. Security headers on the landing page (final response after redirects).
  try {
    const res = await fetchImpl(`${origin}/`, { signal: AbortSignal.timeout(25_000), redirect: "follow" });
    await res.text();
    const problems = evaluateHeaders(res.headers);
    if (!res.ok) problems.push(`landing page returned HTTP ${res.status}`);
    if (new URL(res.url || origin).protocol !== "https:") problems.push("final URL is not HTTPS");
    add("HTTP security headers", problems.length ? "FAIL" : "PASS", problems.length ? problems.join(" · ") : `CSP (frame-ancestors 'self', object-src 'none', upgrade-insecure-requests), HSTS>=180d+includeSubDomains, nosniff, SAMEORIGIN, Referrer-Policy, Permissions-Policy, no X-Powered-By (HTTP ${res.status})`);
  } catch (error) {
    add("HTTP security headers", "FAIL", String(error?.message ?? error));
  }

  // 4. Anonymous API exposure probes (no valid payload, no state change).
  // 404 is deliberately NOT accepted: these routes are part of the product, so
  // a missing route is a deployment regression, not a healthy authorisation refusal.
  const apiProbes = [
    { path: "/api/livekit/token", method: "GET", allow: [400, 401, 403, 405, 429] },
    { path: "/api/livekit/token", method: "POST", allow: [400, 401, 403, 429] },
    { path: "/api/students/import", method: "GET", allow: [400, 401, 403, 405, 429] },
    { path: "/api/students/import", method: "POST", allow: [400, 401, 403, 429] },
    { path: "/api/exam/access", method: "POST", allow: [400, 401, 403, 429] },
    { path: "/api/security/mfa/recover", method: "POST", allow: [400, 401, 403, 429] },
  ];
  const apiDetails = [];
  let apiBad = 0;
  for (const probe of apiProbes) {
    try {
      const res = await fetchImpl(`${origin}${probe.path}`, {
        method: probe.method, signal: AbortSignal.timeout(20_000),
        headers: probe.method === "POST" ? { "content-type": "application/json" } : {},
        body: probe.method === "POST" ? "{}" : undefined,
      });
      const text = (await res.text()).slice(0, 4096);
      const leaks = bodyLeaks(text);
      const ok = probe.allow.includes(res.status) && leaks.length === 0;
      if (!ok) apiBad += 1;
      apiDetails.push(`${probe.method} ${probe.path} → ${res.status}${leaks.length ? ` LEAK(${leaks.join(",")})` : ""}`);
    } catch (error) {
      apiBad += 1;
      apiDetails.push(`${probe.method} ${probe.path} → ERROR ${String(error?.message ?? error).slice(0, 120)}`);
    }
  }
  add("anonymous API route protection", apiBad ? "FAIL" : "PASS", apiDetails.join(" · "));

  // 5. Private storage buckets must never be publicly readable/listable.
  if (skipStorage) {
    add("private storage buckets stay non-public", "WARN", "skipped by --skip-storage (not a proof)");
  } else {
    try {
      const cfg = publicConfig ?? await discoverConfig({ base: origin, log: () => {} });
      const supa = cfg.url.replace(/\/+$/, "");
      const details = [];
      let bad = 0;
      for (const bucket of PRIVATE_BUCKETS) {
        const publicRead = await fetchImpl(`${supa}/storage/v1/object/public/${bucket}/monitoring-nonexistent.png`, {
          signal: AbortSignal.timeout(20_000), headers: { apikey: cfg.key },
        });
        await publicRead.arrayBuffer().catch(() => null);
        const adminRead = await fetchImpl(`${supa}/storage/v1/bucket/${bucket}`, {
          signal: AbortSignal.timeout(20_000), headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
        });
        await adminRead.arrayBuffer().catch(() => null);
        const okRead = [400, 401, 403, 404].includes(publicRead.status);
        const okAdmin = [400, 401, 403, 404].includes(adminRead.status);
        if (!okRead || !okAdmin) bad += 1;
        details.push(`${bucket}: public GET=${publicRead.status}, bucket metadata with anon JWT=${adminRead.status}`);
      }
      add("private storage buckets stay non-public", bad ? "FAIL" : "PASS", details.join(" · "));
    } catch (error) {
      add("private storage buckets stay non-public", "FAIL", `could not verify: ${String(error?.message ?? error).slice(0, 200)}`);
    }
  }

  const summary = {
    pass: results.filter((r) => r.status === "PASS").length,
    fail: results.filter((r) => r.status === "FAIL").length,
    warn: results.filter((r) => r.status === "WARN").length,
  };
  return { base: origin, checkedAt: new Date(now()).toISOString(), servedCommit, expectedCommit, results, summary };
}

function parseArgs(argv) {
  const args = { base: "https://evalora-edu.online", expectedCommit: null, commitGraceMs: 15 * 60_000, out: null, skipStorage: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--base") args.base = argv[++i];
    else if (a === "--expect-commit") args.expectedCommit = argv[++i];
    else if (a === "--commit-grace-minutes") args.commitGraceMs = Number(argv[++i]) * 60_000;
    else if (a === "--out") args.out = argv[++i];
    else if (a === "--skip-storage") args.skipStorage = true;
  }
  return args;
}

function markdown(report) {
  const lines = [
    `## Production security sentinel — ${report.checkedAt}`,
    "",
    `- Origin: \`${report.base}\``,
    `- Served commit: \`${report.servedCommit ?? "unknown"}\`${report.expectedCommit ? ` (expected \`${report.expectedCommit.slice(0, 12)}\`)` : ""}`,
    `- Verdict: **${report.summary.pass} PASS / ${report.summary.fail} FAIL / ${report.summary.warn} WARN**`,
    "",
    "| Status | Check | Evidence |",
    "|---|---|---|",
    ...report.results.map((r) => `| ${r.status} | ${r.name} | ${String(r.detail).replace(/\|/g, "\\|")} |`),
  ];
  return `${lines.join("\n")}\n`;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  try {
    const report = await runProductionSentinel(args);
    const md = markdown(report);
    if (args.out) {
      mkdirSync(dirname(args.out), { recursive: true });
      writeFileSync(args.out, JSON.stringify(report, null, 2));
      writeFileSync(args.out.replace(/\.json$/, ".md"), md);
    }
    if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: "a" });
    console.log(`PRODUCTION SENTINEL: ${report.summary.pass} PASS / ${report.summary.fail} FAIL / ${report.summary.warn} WARN`);
    if (report.summary.fail > 0) process.exitCode = 1;
  } catch (error) {
    console.error(`PRODUCTION SENTINEL ERROR: ${error?.stack ?? error}`);
    process.exitCode = 1;
  }
}
