// Fixture tests for the production / dependency / remote / monthly sentinels.
// All HTTP and TLS traffic is mocked; no production state is touched.
import { evaluateHeaders, evaluateTls, runProductionSentinel } from "./monitoring/production-sentinel.mjs";
import { evaluateAudit, parseAuditJson } from "./monitoring/dependency-sentinel.mjs";
import { fetchSupabaseBaseline, fetchReducedAuthConfig } from "./monitoring/supabase-remote.mjs";
import { buildMonthlyReport, fetchRuns } from "./monitoring/monthly-report.mjs";
import { discoverPublicSupabaseConfig, extractChunkUrls } from "./acceptance/public-supabase-config.mjs";

let checks = 0;
const failures = [];
function ok(cond, message) { checks += 1; if (!cond) failures.push(message); }

const ORIGIN = "https://evalora-edu.online";
const SUPA = "https://nqxqisjtbfsratgztmch.supabase.co";
const COMMIT = "38bfe09b85bc8ec1aa66b98695094f1663eec3b8";
const NOW_MS = Date.parse("2026-12-13T14:00:00Z");
const log = () => {};

const PROD_CSP = [
  "default-src 'self'", "base-uri 'self'", "object-src 'none'", "form-action 'self'", "frame-ancestors 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https:", "font-src 'self' data:",
  "connect-src 'self' https: wss:", "media-src 'self' data: blob: https:",
  "worker-src 'self' blob: https://cdn.jsdelivr.net", "child-src 'self' blob: https://cdn.jsdelivr.net",
  "frame-src 'self' blob: https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
  "manifest-src 'self'", "upgrade-insecure-requests",
].join("; ");
const PROD_PP = "camera=(self), microphone=(self), display-capture=(self), fullscreen=(self), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), hid=(), accelerometer=(), gyroscope=(), magnetometer=()";
function prodHeaders(extra = {}) {
  return new Headers({
    "content-security-policy": PROD_CSP,
    "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
    "x-content-type-options": "nosniff",
    "x-frame-options": "SAMEORIGIN",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": PROD_PP,
    ...extra,
  });
}

// ── Headers & TLS units ─────────────────────────────────────────────────────
ok(evaluateHeaders(prodHeaders()).length === 0, "production header set passes every header assertion");
ok(evaluateHeaders(prodHeaders({ "content-security-policy": PROD_CSP.replace("object-src 'none'; ", "") })).some((p) => p.includes("object-src")), "missing object-src 'none' is flagged");
ok(evaluateHeaders(prodHeaders({ "content-security-policy": PROD_CSP.replace("frame-ancestors 'self'", "frame-ancestors *") })).some((p) => p.includes("wildcard")), "wildcard frame-ancestors is flagged");
ok(evaluateHeaders(prodHeaders({ "strict-transport-security": "max-age=3600; includeSubDomains" })).some((p) => p.includes("HSTS")), "short HSTS is flagged");
ok(evaluateHeaders(prodHeaders({ "strict-transport-security": "max-age=63072000" })).some((p) => p.includes("includeSubDomains")), "HSTS without includeSubDomains is flagged");
ok(evaluateHeaders(prodHeaders({ "permissions-policy": PROD_PP.replace("camera=(self)", "camera=()") })).some((p) => p.includes("camera")), "disabling the proctoring camera is flagged");
ok(evaluateHeaders(prodHeaders({ "x-powered-by": "Next.js" })).some((p) => p.includes("X-Powered-By")), "X-Powered-By banner is flagged");

const tlsGood = { ok: true, authorized: true, protocol: "TLSv1.3", validTo: new Date(NOW_MS + 60 * 86_400_000).toUTCString(), subject: "evalora-edu.online", issuer: "Test CA" };
ok(evaluateTls(tlsGood, { now: NOW_MS }).status === "PASS", "valid TLS 1.3 certificate at 60d passes");
ok(evaluateTls({ ...tlsGood, validTo: new Date(NOW_MS + 15 * 86_400_000).toUTCString() }, { now: NOW_MS }).status === "WARN", "certificate expiring in 15d warns");
ok(evaluateTls({ ...tlsGood, validTo: new Date(NOW_MS + 3 * 86_400_000).toUTCString() }, { now: NOW_MS }).status === "FAIL", "certificate expiring in 3d fails");
ok(evaluateTls({ ...tlsGood, protocol: "TLSv1.1" }, { now: NOW_MS }).status === "FAIL", "TLS 1.1 fails");
ok(evaluateTls({ ...tlsGood, authorized: false }, { now: NOW_MS }).status === "FAIL", "untrusted chain fails");
ok(evaluateTls({ ok: false, error: "handshake timeout" }, { now: NOW_MS }).status === "FAIL", "TLS handshake failure fails");

// ── Full production sentinel with mocked HTTP/TLS ───────────────────────────
function makeFetch({ healthCommits = [COMMIT.slice(0, 12)], overrides = {} } = {}) {
  const calls = [];
  let healthCall = 0;
  const impl = async (url, init = {}) => {
    const u = String(url);
    const method = init.method ?? "GET";
    calls.push({ url: u, method, body: init.body });
    const key = `${method} ${u}`;
    if (overrides[key]) return overrides[key];
    if (u.startsWith(`${ORIGIN}/api/health`)) {
      const commit = healthCommits[Math.min(healthCall++, healthCommits.length - 1)];
      return new Response(JSON.stringify({ ok: true, status: "healthy", build: { commit, ref: "main", env: "production" } }), { status: 200, headers: { "cache-control": "no-store" } });
    }
    if (u === `${ORIGIN}/`) return new Response("<html>ok</html>", { status: 200, headers: prodHeaders() });
    if (method === "GET" && (u === `${ORIGIN}/api/livekit/token` || u === `${ORIGIN}/api/students/import`)) return new Response("Method Not Allowed", { status: 405 });
    if (u === `${ORIGIN}/api/exam/access`) return new Response('{"error":"Invalid request."}', { status: 400 });
    if (method === "POST") return new Response('{"error":"Sign in required."}', { status: 401 });
    if (u.startsWith(`${SUPA}/storage/v1/object/public/`)) return new Response('{"error":"not found"}', { status: 400 });
    if (u.startsWith(`${SUPA}/storage/v1/bucket/`)) return new Response('{"error":"forbidden"}', { status: 403 });
    throw new Error(`unexpected fetch ${key}`);
  };
  return { impl, calls };
}
const baseOptions = () => ({
  base: ORIGIN, expectedCommit: COMMIT, commitGraceMs: 0, now: () => NOW_MS,
  tlsProbe: async () => tlsGood, publicConfig: { url: SUPA, key: "public-anon" }, log,
});

{
  const { impl, calls } = makeFetch();
  const report = await runProductionSentinel({ ...baseOptions(), fetchImpl: impl });
  ok(report.summary.pass === 5 && report.summary.fail === 0 && report.summary.warn === 0, `healthy production yields 5 PASS / 0 FAIL (got ${JSON.stringify(report.summary)})`);
  ok(report.servedCommit === COMMIT.slice(0, 12), "served commit is reported");
  ok(calls.filter((c) => c.method === "POST").every((c) => c.body === "{}"), "API mutation probes only ever send an empty JSON object");
  ok(calls.every((c) => c.url.startsWith("https://")), "sentinel never calls cleartext/localhost endpoints");
  ok(!calls.some((c) => c.url.includes("supabase.co") && !c.url.startsWith(SUPA)), "storage probes stay on the discovered project origin");
}
{
  let t = NOW_MS;
  const { impl } = makeFetch({ healthCommits: ["000000000000", COMMIT.slice(0, 12)] });
  const report = await runProductionSentinel({ ...baseOptions(), commitGraceMs: 15 * 60_000, now: () => t, sleep: async (ms) => { t += ms; }, fetchImpl: impl });
  ok(report.summary.fail === 0 && report.servedCommit === COMMIT.slice(0, 12), "sentinel waits through an in-flight Vercel rollout instead of flagging it stale");
}
{
  const { impl } = makeFetch({ healthCommits: ["000000000000"] });
  const report = await runProductionSentinel({ ...baseOptions(), fetchImpl: impl });
  ok(report.summary.fail === 1 && report.results.some((r) => r.name.includes("expected commit") && r.status === "FAIL"), "stale production commit after the grace window fails");
}
{
  const { impl } = makeFetch({ overrides: { [`POST ${ORIGIN}/api/exam/access`]: new Response("Not Found", { status: 404 }) } });
  const report = await runProductionSentinel({ ...baseOptions(), fetchImpl: impl });
  ok(report.results.some((r) => r.name === "anonymous API route protection" && r.status === "FAIL"), "a disappeared API route (404) fails rather than looking like a refusal");
}
{
  const { impl } = makeFetch({ overrides: { [`POST ${ORIGIN}/api/security/mfa/recover`]: new Response('{"error":"SUPABASE_SERVICE_ROLE_KEY is missing"}', { status: 401 }) } });
  const report = await runProductionSentinel({ ...baseOptions(), fetchImpl: impl });
  ok(report.results.some((r) => r.name === "anonymous API route protection" && r.status === "FAIL"), "environment/secret markers in API responses fail the probe");
}
{
  const { impl } = makeFetch({ overrides: { [`GET ${ORIGIN}/`]: new Response("<html>ok</html>", { status: 200, headers: prodHeaders({ "x-frame-options": "ALLOWALL" }) }) } });
  const report = await runProductionSentinel({ ...baseOptions(), fetchImpl: impl });
  ok(report.results.some((r) => r.name === "HTTP security headers" && r.status === "FAIL"), "weakened clickjacking header fails the sentinel");
}
{
  const { impl } = makeFetch({ overrides: { [`GET ${SUPA}/storage/v1/object/public/payment-proofs/monitoring-nonexistent.png`]: new Response("binary", { status: 200 }) } });
  const report = await runProductionSentinel({ ...baseOptions(), fetchImpl: impl });
  ok(report.results.some((r) => r.name.includes("private storage") && r.status === "FAIL"), "an anonymously readable private bucket fails");
}
{
  const { impl } = makeFetch();
  const report = await runProductionSentinel({ ...baseOptions(), publicConfig: null, discoverConfig: async () => { throw new Error("no config"); }, fetchImpl: impl });
  ok(report.results.some((r) => r.name.includes("private storage") && r.status === "FAIL"), "storage check that cannot run is a FAIL, never a silent pass");
  const skipped = await runProductionSentinel({ ...baseOptions(), skipStorage: true, fetchImpl: makeFetch().impl });
  ok(skipped.summary.warn === 1 && skipped.results.some((r) => r.status === "WARN"), "--skip-storage is reported as WARN, not PASS");
}

// ── Public Supabase config discovery ────────────────────────────────────────
{
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const jwt = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${b64({ ref: "nqxqisjtbfsratgztmch", role: "anon" })}.sig`;
  const otherJwt = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${b64({ ref: "aaaaaaaaaaaaaaaaaaaa", role: "anon" })}.sig`;
  ok(extractChunkUrls('<script src="/_next/static/chunks/app-abc123.js"></script>').includes("/_next/static/chunks/app-abc123.js"), "chunk URL extraction works on HTML");
  const discoveryFetch = async (url, init = {}) => {
    const u = String(url);
    if (u === `${ORIGIN}/login`) return new Response('<script src="/_next/static/chunks/app-abc123.js"></script>', { status: 200 });
    if (u === `${ORIGIN}/` || u === `${ORIGIN}/exam-access`) return new Response("<html></html>", { status: 200 });
    if (u === `${ORIGIN}/_next/static/chunks/app-abc123.js`) return new Response(`const u="${SUPA}",k="${jwt}",other="${otherJwt}";`, { status: 200 });
    if (u === `${SUPA}/auth/v1/settings`) return new Response("{}", { status: init.headers?.apikey === jwt ? 200 : 401 });
    throw new Error(`unexpected discovery fetch ${u}`);
  };
  const cfg = await discoverPublicSupabaseConfig({ base: ORIGIN, fetchImpl: discoveryFetch, log });
  ok(cfg.url === SUPA && cfg.key === jwt, "discovers and validates the public anon JWT matching the project ref");
  let rejected = false;
  try {
    await discoverPublicSupabaseConfig({ base: ORIGIN, log, fetchImpl: async (url) => {
      const u = String(url);
      if (u === `${ORIGIN}/login`) return new Response('<script src="/_next/static/chunks/app-abc123.js"></script>', { status: 200 });
      if (u.endsWith(".js")) return new Response(`const u="${SUPA}",k="${otherJwt}";`, { status: 200 });
      return new Response("<html></html>", { status: 200 });
    } });
  } catch { rejected = true; }
  ok(rejected, "refuses a JWT issued for a different Supabase project");
}

// ── Dependency sentinel ─────────────────────────────────────────────────────
const counts = (critical = 0, high = 0, moderate = 0) => ({ info: 0, low: 0, moderate, high, critical });
const auditReport = (v) => ({ vulnerabilities: {}, metadata: { vulnerabilities: v } });
ok(parseAuditJson(JSON.stringify({ error: { code: "EAUDITNOREG" } }), { status: 1 }).error !== null, "valid-JSON npm error envelope is an audit failure, not 0 vulnerabilities");
ok(parseAuditJson("not json", { status: 2 }).error !== null, "non-JSON npm output is an audit failure");
ok(parseAuditJson(JSON.stringify(auditReport(counts())), { status: 0 }).error === null, "well-formed empty audit report parses");
ok(!evaluateAudit({ prod: auditReport(counts()), all: auditReport(counts()) }).failed, "zero vulnerabilities passes");
ok(evaluateAudit({ prod: auditReport(counts(0, 1)), all: auditReport(counts(0, 1)) }).failed, "production HIGH vulnerability fails");
{
  const res = evaluateAudit({ prod: auditReport(counts()), all: auditReport(counts(1, 1, 2)) });
  ok(!res.failed && res.findings.some((f) => f.severity === "WARN" && f.message.includes("development-only")), "dev-only advisories warn without failing the production gate");
}
ok(evaluateAudit({ prod: auditReport(counts(0, 0, 1)), all: auditReport(counts(0, 0, 1)) }).findings.some((f) => f.severity === "WARN"), "production moderate advisory warns");
ok(evaluateAudit({ prod: null, all: null, prodError: "registry unreachable", allError: "registry unreachable" }).failed, "unreadable audit fails closed");

// ── Supabase Management API bridge ──────────────────────────────────────────
{
  const seen = [];
  const fetchImpl = async (url, init) => { seen.push({ url: String(url), init }); return new Response(JSON.stringify([{ baseline: { schema_version: 1 } }]), { status: 200 }); };
  await fetchSupabaseBaseline({ projectRef: "proj-ref", accessToken: "sbp_token", fetchImpl });
  ok(seen[0].url === "https://api.supabase.com/v1/projects/proj-ref/database/query", "bridge targets the Management API query endpoint");
  ok(seen[0].init.method === "POST" && seen[0].init.headers.Authorization === "Bearer sbp_token", "bridge authenticates with the bearer token");
  ok(JSON.parse(seen[0].init.body).query.includes("WITH pol AS"), "bridge sends the repository's read-only baseline SQL by default");
  let failed = false;
  try { await fetchSupabaseBaseline({ projectRef: "p", accessToken: "t", sql: "SELECT 1", fetchImpl: async () => new Response("denied", { status: 401 }) }); } catch { failed = true; }
  ok(failed, "bridge fails on Management API error");
}
{
  const rawAuth = { password_min_length: 6, security_captcha_secret: "DO-NOT-PERSIST", smtp_host: "smtp.example.test", smtp_user: "u", smtp_pass: "DO-NOT-PERSIST-EITHER" };
  const reduced = await fetchReducedAuthConfig({ projectRef: "p", accessToken: "t", fetchImpl: async (url) => {
    ok(String(url) === "https://api.supabase.com/v1/projects/p/config/auth", "bridge reads the Auth config endpoint");
    return new Response(JSON.stringify(rawAuth), { status: 200 });
  } });
  ok(reduced.captcha_secret_present === true && reduced.smtp_credentials_present === true && !JSON.stringify(reduced).includes("DO-NOT-PERSIST"), "bridge reduces Auth in memory and never returns secrets");
  let message = "";
  try { await fetchReducedAuthConfig({ projectRef: "p", accessToken: "t", fetchImpl: async () => new Response("DO-NOT-PERSIST", { status: 500 }) }); } catch (e) { message = e.message; }
  ok(message.includes("HTTP 500") && !message.includes("DO-NOT-PERSIST"), "Auth error path never echoes the response body");
}

// ── Monthly report ──────────────────────────────────────────────────────────
{
  const now = new Date("2026-12-13T23:59:00Z");
  const run = (id, event, conclusion, created_at) => ({ id, event, conclusion, status: "completed", created_at, html_url: `https://example.test/runs/${id}` });
  const report = buildMonthlyReport({
    now, days: 30,
    runsByWorkflow: {
      "security-daily.yml": [
        run(1, "schedule", "failure", "2026-12-13T05:00:00Z"),
        run(2, "pull_request", "failure", "2026-12-12T10:00:00Z"),
        run(3, "schedule", "success", "2026-12-12T05:00:00Z"),
        run(4, "schedule", "success", "2026-10-01T05:00:00Z"),
      ],
      "security-weekly.yml": [],
      "security-monthly.yml": [run(5, "schedule", "success", "2026-12-01T07:00:00Z")],
    },
  });
  const daily = report.sections.find((s) => s.file === "security-daily.yml");
  const weekly = report.sections.find((s) => s.file === "security-weekly.yml");
  ok(daily.runs === 3 && daily.scheduledRuns === 2, "monthly window excludes runs older than 30 days");
  ok(daily.probeRatio === "50%", "probe ratio is computed on scheduled runs only (1/2), not diluted by PR runs");
  ok(daily.lastScheduledRun.at === "2026-12-13T05:00:00Z", "last scheduled run is surfaced");
  ok(weekly.probeRatio === "NOT RUN" && report.markdown.includes("NOT RUN"), "a workflow that never ran is NOT RUN, never green");
  ok(report.markdown.includes("not a contractual uptime SLA"), "report explicitly disclaims any SLA interpretation");
  ok(report.markdown.includes("https://example.test/runs/1"), "failures carry evidence links");
}
{
  const pages = [];
  const fetchImpl = async (url) => {
    const u = new URL(String(url));
    const page = Number(u.searchParams.get("page"));
    pages.push(page);
    const batch = Array.from({ length: page === 1 ? 100 : 2 }, (_, i) => ({ id: `${page}-${i}` }));
    return new Response(JSON.stringify({ workflow_runs: batch }), { status: 200 });
  };
  const runs = await fetchRuns({ repository: "o/r", file: "security-daily.yml", sinceIso: "2026-11-13T00:00:00Z", token: "t", fetchImpl });
  ok(runs.length === 102 && pages.join(",") === "1,2", "workflow history paginates past 100 runs");
  let failed = false;
  try { await fetchRuns({ repository: "o/r", file: "x.yml", sinceIso: "s", token: "t", fetchImpl: async () => new Response("denied", { status: 403 }) }); } catch { failed = true; }
  ok(failed, "monthly report fails loudly when the runs API is unreadable");
}

const label = failures.length === 0 ? "✓" : "✗";
console.log(`\n${label} Monitoring sentinels — ${checks - failures.length}/${checks} checks passed`);
if (failures.length) {
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
