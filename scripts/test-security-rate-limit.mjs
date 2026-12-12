// test-security-rate-limit.mjs
//
// Unit + contract tests for the distributed abuse protection
// (src/lib/security/rateLimit.ts) and for the HTTP security headers
// (next.config.ts). Runs entirely offline against a faithful in-memory model
// of the `security_rate_limit` RPC; the RPC itself is verified against the
// production database in the security report.

import { installTypeScriptLoader, harnessModule } from "./_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { randomBytes } from "node:crypto";

const require = createRequire(import.meta.url);
const {
  ABUSE_LIMITS,
  digestParts,
  getClientIp,
  getUserAgent,
  isThrottled,
  noteProtocolRejection,
  protocolFloodCheck,
  recordAuthFailure,
  tooManyRequests,
} = await import("../src/lib/security/rateLimit.ts");

let checks = 0;
const pass = (m) => { checks += 1; console.log(`  ✓ ${m}`); };
const runId = randomBytes(5).toString("hex");

// ── 1. Client IP resolution resists X-Forwarded-For spoofing ────────────────
const reqWith = (headers) => new Request("https://evalora-edu.online/api/exam/access", { headers });
assert.equal(
  getClientIp(reqWith({ "x-forwarded-for": "6.6.6.6, 1.2.3.4", "x-real-ip": "1.2.3.4" })),
  "1.2.3.4",
  "attacker-prefilled left-most XFF entry is ignored",
);
assert.equal(
  getClientIp(reqWith({ "x-forwarded-for": "203.0.113.9, 10.0.0.4" })),
  "203.0.113.9",
  "private proxy hops on the right are skipped for the public client",
);
assert.equal(getClientIp(reqWith({ "x-real-ip": "198.51.100.7" })), "198.51.100.7");
// Minimal test doubles / non-standard runtimes must not crash the route.
assert.equal(getClientIp({ json: async () => ({}) }), "unknown");
assert.equal(getUserAgent({ json: async () => ({}) }), null);
assert.equal(getUserAgent(reqWith({ "user-agent": "  Mozilla/5.0  " })), "Mozilla/5.0");
pass("getClientIp ignores spoofed forwarding entries, private proxy hops and headerless doubles");

// ── 2. digestParts is injective and the protocol flood valve bounds garbage ─
assert.notEqual(digestParts("ab", "c"), digestParts("a", "bc"), "length-prefixing removes concatenation ambiguity");
assert.match(digestParts("MYP4"), /^[0-9a-f]{64}$/);
const floodRoute = `flood-${runId}`;
const floodIp = "198.51.100.77";
// Legitimate traffic never increments the valve: thousands of reads stay open.
for (let i = 0; i < 3000; i += 1) {
  assert.equal(protocolFloodCheck(floodRoute, floodIp, 3).exceeded, false, "legitimate admissions are never counted");
}
noteProtocolRejection(floodRoute, floodIp, 3);
noteProtocolRejection(floodRoute, floodIp, 3);
noteProtocolRejection(floodRoute, floodIp, 3);
assert.equal(protocolFloodCheck(floodRoute, floodIp, 3).exceeded, false, "within the malformed-request allowance");
noteProtocolRejection(floodRoute, floodIp, 3);
const f4 = protocolFloodCheck(floodRoute, floodIp, 3);
assert(f4.exceeded && f4.retryAfter >= 1, "a malformed-request flood is refused before parsing/DB work");
assert.equal(protocolFloodCheck(floodRoute, "203.0.113.5", 3).exceeded, false, "another address is unaffected");
const resp = tooManyRequests(f4.retryAfter);
assert.equal(resp.status, 429);
assert(resp.headers.get("Retry-After"));
assert.equal(resp.headers.get("Cache-Control"), "private, no-store");
pass("protocol flood valve counts only rejections, never legitimate cohort admissions");

// ── 3. Distributed counter model + secret-free keys and audit logs ──────────
function fakeAdmin({ failRpc = false } = {}) {
  const counters = new Map();
  const rpcKeys = [];
  const auditRows = [];
  return {
    rpcKeys,
    auditRows,
    async rpc(name, args) {
      assert.equal(name, "security_rate_limit");
      if (failRpc) return { data: null, error: { message: "unavailable" } };
      const { p_key, p_limit, p_window_seconds, p_increment } = args;
      rpcKeys.push(p_key);
      const now = Date.now();
      let entry = counters.get(p_key);
      if (!entry || entry.resetAt <= now) entry = { count: 0, resetAt: now + p_window_seconds * 1000 };
      if (p_increment) entry.count += 1;
      counters.set(p_key, entry);
      const allowed = entry.count <= p_limit;
      return {
        data: [{
          allowed,
          remaining: Math.max(0, p_limit - entry.count),
          retry_after_seconds: allowed ? 0 : Math.ceil((entry.resetAt - now) / 1000),
          current_count: entry.count,
        }],
        error: null,
      };
    },
    from(table) {
      assert.equal(table, "audit_logs");
      return {
        insert: async (row) => { auditRows.push(row); return { error: null }; },
      };
    },
  };
}

const SECRET_EXAM_CODE = "MYP4-SECRET-CODE";
const SECRET_CANDIDATE = "CAND-9999";
const ip = "197.234.240.18";
const limits = { scopeIp: 3, scopeGlobal: 50, ipGlobal: 50, windowSeconds: 900 };
const ctx = {
  route: `exam.access.${runId}`,
  ip,
  scope: SECRET_EXAM_CODE,
  organizationId: "0a400000-0000-4000-8000-000000000001",
  userAgent: "ArenaSecurityTest/1.0",
};
const admin = fakeAdmin();

assert.equal((await isThrottled(admin, ctx, limits)).throttled, false, "fresh client is not throttled");
for (let i = 0; i < 3; i += 1) await recordAuthFailure(admin, ctx, limits);
assert.equal((await isThrottled(admin, ctx, limits)).throttled, false, "at the limit, legitimate retries still pass");
assert.equal(admin.auditRows.length, 0, "no audit alert before the limit is crossed");

await recordAuthFailure(admin, ctx, limits); // 4th failure crosses scopeIp = 3
const blocked = await isThrottled(admin, ctx, limits);
assert(blocked.throttled && blocked.retryAfter > 0, "client is throttled after crossing scope+IP budget");
assert.equal(admin.auditRows.length, 1, "exactly one audit alert at the crossing");
await recordAuthFailure(admin, ctx, limits);
await recordAuthFailure(admin, ctx, limits);
assert.equal(admin.auditRows.length, 1, "subsequent blocked attempts do not amplify audit volume");
pass("per-(scope + IP) budget throttles brute force and audits the crossing exactly once");

// Botnet ceiling: distinct IPs, same scope, share scopeGlobal = 4. The 5th
// failure crosses the shared budget; from then on even a never-seen IP is
// rejected by the read-only pre-check.
const botAdmin = fakeAdmin();
const botLimits = { ...limits, scopeGlobal: 4 };
for (let i = 0; i < 5; i += 1) {
  await recordAuthFailure(botAdmin, { ...ctx, ip: `198.51.100.${i + 1}` }, botLimits);
}
const botnetVictim = await isThrottled(botAdmin, { ...ctx, ip: "203.0.113.250" }, botLimits);
assert(botnetVictim.throttled, "a brand-new IP is blocked once the global scope budget is exhausted");
assert.equal(botAdmin.auditRows.length, 1, "only the shared scope bucket crossing is audited");
pass("per-scope global budget stops distributed (botnet) code spraying");

// NAT tolerance: a school behind one IP with many DISTINCT exam scopes is not
// blocked by the scope bucket, and successful logins never call recordAuthFailure.
const schoolAdmin = fakeAdmin();
const schoolLimits = { ...ABUSE_LIMITS.examAccess };
for (let exam = 0; exam < 30; exam += 1) {
  for (let typo = 0; typo < 8; typo += 1) {
    await recordAuthFailure(schoolAdmin, { ...ctx, scope: `EXAM-${exam}` }, schoolLimits);
  }
}
// 240 typos across 30 different exams from one school IP stay below ipGlobal=400.
assert.equal((await isThrottled(schoolAdmin, { ...ctx, scope: "EXAM-31" }, schoolLimits)).throttled, false);
pass("a full school behind one NAT IP is not locked out by cohort transcription mistakes");

// Secret hygiene: neither the counter keys nor the audit payload may contain
// the exam code, candidate code or bearer material.
const serializedKeys = JSON.stringify([...admin.rpcKeys, ...botAdmin.rpcKeys]);
assert(!serializedKeys.includes(SECRET_EXAM_CODE), "RPC keys never contain the raw exam code");
assert(!serializedKeys.includes(ip), "RPC keys hash the IP");
const audit = admin.auditRows[0];
assert.equal(audit.actor_id, null);
assert.equal(audit.action, "security.auth_throttled");
assert.equal(audit.organization_id, ctx.organizationId);
const auditJson = JSON.stringify(audit);
for (const forbidden of [SECRET_EXAM_CODE, SECRET_CANDIDATE, "password", "access_token", "service_role_key"]) {
  assert(!auditJson.includes(forbidden), `audit payload must not contain ${forbidden}`);
}
assert.match(audit.metadata.scope_fingerprint, /^[0-9a-f]{16}$/, "only a truncated scope digest is audited");
pass("rate-limit keys and audit events never expose codes, tokens or secrets");

// Graceful degradation: if the counter RPC is unreachable the local limiter
// still enforces the budget instead of silently disabling protection.
const downAdmin = fakeAdmin({ failRpc: true });
const downCtx = { ...ctx, route: `down.${runId}` };
for (let i = 0; i < 4; i += 1) await recordAuthFailure(downAdmin, downCtx, limits);
assert.equal((await isThrottled(downAdmin, downCtx, limits)).throttled, true);
pass("in-memory fallback preserves throttling when the counter RPC fails");

// ── 4. HTTP security headers: production vs preview ─────────────────────────
async function loadHeadersFor(env) {
  process.env.VERCEL_ENV = env;
  const compiled = path.resolve("next.config.cjs");
  delete require.cache[compiled];
  const config = harnessModule(path.resolve("next.config.ts")).default;
  const groups = await config.headers();
  const map = Object.fromEntries(groups[0].headers.map((h) => [h.key, h.value]));
  delete process.env.VERCEL_ENV;
  return map;
}

const prodHeaders = await loadHeadersFor("production");
const prodCsp = prodHeaders["Content-Security-Policy"];
assert(prodCsp.includes("default-src 'self'"));
assert(prodCsp.includes("object-src 'none'"));
assert(prodCsp.includes("base-uri 'self'"));
assert(prodCsp.includes("frame-ancestors 'self'") && !prodCsp.includes("e2b.app"), "production forbids cross-origin framing");
assert(prodCsp.includes("connect-src 'self' https: wss:;"), "production CSP forbids cleartext API connections");
assert(prodCsp.includes("upgrade-insecure-requests"));
assert(prodCsp.includes("cdn.jsdelivr.net"), "pdf.js / OCR worker origin remains allowed");
assert(prodHeaders["Strict-Transport-Security"]?.includes("max-age=63072000"), "HSTS enabled in production");
assert.equal(prodHeaders["X-Content-Type-Options"], "nosniff");
assert.equal(prodHeaders["Referrer-Policy"], "strict-origin-when-cross-origin");
assert(prodHeaders["Permissions-Policy"].includes("camera=(self)"));
assert(prodHeaders["Permissions-Policy"].includes("geolocation=()"));
pass("production headers: CSP, HSTS, anti-clickjacking, nosniff, referrer & permissions policy");

const previewHeaders = await loadHeadersFor("preview");
assert(previewHeaders["Content-Security-Policy"].includes("https://*.e2b.app"), "review preview can be framed");
assert(previewHeaders["Content-Security-Policy"].includes("http:"), "local http Supabase harness stays usable outside production");
assert(!previewHeaders["Strict-Transport-Security"], "HSTS not forced outside production");
pass("non-production headers preserve local verification and preview embedding");

console.log(`\n✓ Rate-limit & security-headers suite passed (${checks} checks)`);
