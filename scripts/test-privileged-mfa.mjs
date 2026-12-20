// test-privileged-mfa.mjs
//
// Offline proof that the privileged TOTP/AAL2 obligation is REMOVED
// (operator decision 2026-12-20) and can never creep back:
//   1. the pure state machine (src/lib/security/privilegedMfaPolicy.ts) is
//      always satisfied for every input and delegation is always allowed;
//   2. every server guard is a no-op (gate allows, API never refuses, agent
//      delegation never blocked), while open-redirect-safe URLs, the committed
//      recovery-refusal contract and input normalisation stay intact;
//   3. static wiring gates so a future refactor cannot silently reintroduce a
//      gate in requireUser() or /auth/resolve, plus the SQL invariants of the
//      original migration and of the new disable migration (break-glass flag
//      flipped, RESTRICTIVE mfa_privileged_* policies dropped).

import { installTypeScriptLoader } from "./_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { computePrivilegedMfaStatus, privilegedDelegationAllowed, isPrivilegedAccount } = await import(
  "../src/lib/security/privilegedMfaPolicy.ts"
);
const {
  parseSessionMfaStatus,
  isMfaSchemaMissing,
  decidePrivilegedMfaGate,
  checkPrivilegedMfa,
  privilegedMfaApiRefusal,
  privilegedDelegationAllowedForUser,
  buildMfaUrl,
  normalizeRecoveryCodeInput,
  translateRecoveryResult,
} = await import("../src/lib/security/privilegedMfaServer.ts");

let checks = 0;
const pass = (m) => { checks += 1; console.log(`  ✓ ${m}`); };

const T0 = "2026-12-13T12:00:00.000Z";
const GRACE_END = "2026-12-20T12:00:00.000Z";
const base = {
  isPrivileged: true,
  privilegedSince: T0,
  hasVerifiedTotp: false,
  currentAal: "aal1",
  enforcedAt: T0,
  graceEndsAt: GRACE_END,
  now: "2026-12-14T12:00:00.000Z",
};

// ── 1. Pure state machine ──────────────────────────────────────────────────
{
  const ordinary = computePrivilegedMfaStatus({ ...base, isPrivileged: false });
  assert(ordinary.mfaSatisfied && ordinary.action === "none" && ordinary.graceEndsAt === null);
  const disabled = computePrivilegedMfaStatus({ ...base, enabled: false });
  assert(disabled.mfaSatisfied && !disabled.inGrace);
  pass("ordinary users and the break-glass disable switch are never gated");
}
{
  const s = computePrivilegedMfaStatus(base);
  assert(s.mfaSatisfied && !s.inGrace && !s.enrollmentRequired && s.action === "none");
  assert.equal(s.secondsOfGraceRemaining, 0);
  assert(privilegedDelegationAllowed());
  pass("obligation removed: a pre-existing privileged account is satisfied immediately, no grace needed, delegation allowed");
}
{
  const s = computePrivilegedMfaStatus({ ...base, hasVerifiedTotp: true });
  assert(s.mfaSatisfied && !s.aal2Required && s.action === "none");
  assert(privilegedDelegationAllowed());
  const ok = computePrivilegedMfaStatus({ ...base, hasVerifiedTotp: true, currentAal: "aal2" });
  assert(ok.mfaSatisfied && ok.action === "none");
  pass("verified TOTP no longer forces an AAL2 challenge; every state is satisfied");
}
{
  const atBoundary = computePrivilegedMfaStatus({ ...base, now: GRACE_END });
  assert(atBoundary.mfaSatisfied && atBoundary.action === "none" && !atBoundary.enrollmentRequired);
  assert(privilegedDelegationAllowed());
  const after = computePrivilegedMfaStatus({ ...base, now: "2026-12-21T00:00:00.000Z" });
  assert(after.mfaSatisfied && after.action === "none");
  pass("past the old grace boundary nothing blocks any more and delegation stays allowed");
}
{
  // Formerly: an account promoted AFTER activation got zero grace and was
  // blocked until enrolment. Now nothing imposes anything.
  const promoted = { ...base, privilegedSince: "2026-12-14T00:00:00.000Z" };
  const s = computePrivilegedMfaStatus(promoted);
  assert(s.mfaSatisfied && s.action === "none" && !s.enrollmentRequired);
  assert(privilegedDelegationAllowed());
  const noGrant = computePrivilegedMfaStatus({ ...base, privilegedSince: null });
  assert(noGrant.mfaSatisfied && noGrant.action === "none");
  pass("post-activation promotion and missing grant timestamp are satisfied too — no obligation remains");
}
{
  assert(isPrivilegedAccount({ platform_role: "super_admin", status: "active" }, []));
  assert(!isPrivilegedAccount({ platform_role: "super_admin", status: "suspended" }, []));
  assert(isPrivilegedAccount({ platform_role: "user", status: "active" }, [{ role: "owner" }]));
  assert(!isPrivilegedAccount({ platform_role: "user", status: "active" }, [{ role: "school_founder" }]));
  assert(!isPrivilegedAccount({ platform_role: "user", status: "active" }, [{ role: "admin" }]));
  assert(!isPrivilegedAccount(null, [{ role: "owner" }]));
  pass("privileged scope = active super_admin OR active owner; founder/admin/suspended excluded");
}

// ── 2. Server guard & contracts ────────────────────────────────────────────
const rpcPayload = {
  authenticated: true,
  enabled: true,
  is_privileged: true,
  has_verified_totp: false,
  current_aal: "aal1",
  in_grace: false,
  enrollment_required: true,
  aal2_required: false,
  mfa_satisfied: false,
  action: "enroll",
  grace_ends_at: GRACE_END,
  seconds_of_grace_remaining: 0,
  delegation_allowed: false,
};
{
  const parsed = parseSessionMfaStatus(rpcPayload);
  assert(parsed && parsed.isPrivileged && parsed.enrollmentRequired && !parsed.mfaSatisfied);
  assert.equal(parseSessionMfaStatus({ ...rpcPayload, mfa_satisfied: "yes" }), null);
  assert.equal(parseSessionMfaStatus({ ...rpcPayload, authenticated: false }), null);
  assert.equal(parseSessionMfaStatus(null), null);
  assert.equal(parseSessionMfaStatus([rpcPayload]), null);
  pass("RPC parser normalises snake_case and fails closed on malformed or unauthenticated payloads");
}
{
  assert(isMfaSchemaMissing({ code: "PGRST202", message: "Could not find the function public.security_my_mfa_status in the schema cache" }));
  assert(isMfaSchemaMissing({ code: "42883", message: "function public.security_mfa_status(uuid, text) does not exist" }));
  assert(!isMfaSchemaMissing({ code: "42501", message: "permission denied for function security_my_mfa_status" }));
  assert(!isMfaSchemaMissing({ code: "PGRST202", message: "Could not find the function public.other_fn" }));
  assert(!isMfaSchemaMissing(null));
  pass("only an absent migration is 'uninstalled'; permission/network errors never masquerade as it");
}
{
  assert(decidePrivilegedMfaGate(false, { kind: "error", message: "down" }).allow);
  assert(decidePrivilegedMfaGate(true, { kind: "uninstalled" }).allow);
  const down = decidePrivilegedMfaGate(true, { kind: "error", message: "down" });
  assert(down.allow && down.status === null, "MFA-status outage must never block");
  const notSatisfied = decidePrivilegedMfaGate(true, { kind: "ok", status: parseSessionMfaStatus(rpcPayload) });
  assert(notSatisfied.allow && notSatisfied.status?.mfaSatisfied === false, "an unsatisfied RPC payload must never block");
  const challenge = decidePrivilegedMfaGate(true, {
    kind: "ok",
    status: parseSessionMfaStatus({ ...rpcPayload, has_verified_totp: true, enrollment_required: false, aal2_required: true, action: "challenge" }),
  });
  assert(challenge.allow, "a challenge payload must never block");
  pass("privileged gate never blocks: outage, unsatisfied payload and challenge all allow");
}
{
  assert((await checkPrivilegedMfa({})).allow);
  assert.equal(await privilegedMfaApiRefusal({}), null);
  assert.equal(await privilegedDelegationAllowedForUser({}, "any-user"), true);
  pass("requireUser/API/agent guards are no-ops: always allow, null refusal, delegation allowed");
}
{
  assert.equal(buildMfaUrl("enroll", "https://evil.example"), "/settings/security?mode=enroll");
  assert.equal(buildMfaUrl("enroll", "//evil.example"), "/settings/security?mode=enroll");
  assert.equal(buildMfaUrl("enroll", "/\\evil.example"), "/settings/security?mode=enroll");
  assert.equal(buildMfaUrl("challenge", "/settings/security?mode=enroll"), "/settings/security?mode=challenge");
  assert.equal(buildMfaUrl("challenge", "/admin/users?x=1"), "/settings/security?mode=challenge&next=%2Fadmin%2Fusers%3Fx%3D1");
  pass("MFA interstitial URL drops external/protocol-relative/self-loop next targets");
}
{
  assert.equal(normalizeRecoveryCodeInput("abcde-fghij-klmno-pqrst"), "ABCDEFGHIJKLMNOPQRST");
  assert.equal(normalizeRecoveryCodeInput("ABCDE FGHIJ KLMNO PQRST"), "ABCDEFGHIJKLMNOPQRST");
  assert.equal(normalizeRecoveryCodeInput("short"), null);
  assert.equal(normalizeRecoveryCodeInput("A".repeat(21)), null);
  assert.equal(normalizeRecoveryCodeInput("A".repeat(200)), null);
  assert.equal(normalizeRecoveryCodeInput(12345), null);
  pass("recovery-code normaliser accepts exactly 20 alphanumerics and rejects malformed input pre-counter");
}
{
  assert.deepEqual(translateRecoveryResult({ reset: true, action: "enroll", codes_remaining: 9 }), { ok: true, codesRemaining: 9 });
  const bad = translateRecoveryResult({ reset: false, error: "invalid_or_used_recovery_code", attempts_remaining: 3 });
  assert(!bad.ok && bad.httpStatus === 401 && bad.attemptsRemaining === 3);
  const locked = translateRecoveryResult({ reset: false, error: "recovery_locked", locked_until: GRACE_END });
  assert(!locked.ok && locked.httpStatus === 429 && locked.lockedUntil === GRACE_END);
  assert.equal(translateRecoveryResult(undefined).httpStatus, 502);
  pass("committed SQL refusals translate to 401/429 without revealing code validity");
}

// ── 3. Wiring & SQL invariants (regression gates) ──────────────────────────
const auth = readFileSync("src/lib/auth.ts", "utf8");
const requireUserBody = auth.slice(auth.indexOf("export async function requireUser()")).split("export async function requireSuperAdmin")[0];
assert(!/checkPrivilegedMfa|isMfaBlocked|settings\/security/.test(requireUserBody), "requireUser must not contain any MFA gate or redirect");
const securityOnly = auth.slice(auth.indexOf("export async function requireUserForSecuritySettings()"), auth.indexOf("export async function requireUser()"));
assert(!/checkPrivilegedMfa|enforcePrivilegedMfa/.test(securityOnly));
assert(!/privilegedDelegationAllowedForUser|sessionIsPrivileged/.test(auth), "agent delegation must not consult MFA");
pass("requireUser never gates on MFA, the security escape hatch stays intact, agent delegation has no MFA refusal");

const securityPage = readFileSync("src/app/settings/security/page.tsx", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
assert(/requireUserForSecuritySettings\(\)/.test(securityPage));
assert(!/[^a-zA-Z]requireUser\(\)/.test(securityPage));
assert(/import \{ requireUserForSecuritySettings \} from "@\/lib\/auth"/.test(securityPage));
const middleware = readFileSync("src/middleware.ts", "utf8");
assert(/const PRIVATE = \[[^\]]*"\/settings"/.test(middleware));
const resolveRoute = readFileSync("src/app/auth/resolve/route.ts", "utf8");
assert(!/checkPrivilegedMfa|settings\/security/.test(resolveRoute), "/auth/resolve must never send a sign-in to the MFA interstitial");
pass("security page stays reachable, Edge refreshes /settings sessions, /auth/resolve never gates a sign-in");

const registry = readFileSync("scripts/test-internal-pages-elevation.mjs", "utf8");
assert(registry.includes('"supabase/migrations/20261213120000_security_privileged_mfa_totp.sql"'));
assert(registry.includes('"supabase/migrations/20261221100000_security_privileged_mfa_disabled.sql"'), "disable migration must be declared in the approved registry");
const disableSql = readFileSync("supabase/migrations/20261221100000_security_privileged_mfa_disabled.sql", "utf8");
assert(/key = 'security_privileged_mfa'/.test(disableSql) && /'false'::jsonb/.test(disableSql), "break-glass flag must be flipped to false");
assert(/DROP POLICY IF EXISTS/.test(disableSql) && /mfa\\_privileged\\_%/.test(disableSql), "every RESTRICTIVE mfa_privileged_* policy must be dropped");
const sql = readFileSync("supabase/migrations/20261213120000_security_privileged_mfa_totp.sql", "utf8");
assert(/v_now timestamptz := clock_timestamp\(\)/.test(sql));
assert(/privileged_since timestamptz NOT NULL DEFAULT clock_timestamp\(\)/.test(sql));
assert(/v_in_grace := v_pre_existing AND v_now < v_grace_end/.test(sql));
assert(/WHERE user_id = p_target::text/.test(sql), "auth.refresh_tokens.user_id is varchar, must cast");
const recoveryFn = sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.security_recover_mfa_with_code"), sql.indexOf("CREATE OR REPLACE FUNCTION public.security_admin_reset_mfa"));
assert(/'error', 'invalid_or_used_recovery_code'/.test(recoveryFn));
assert(/'error', 'recovery_locked'/.test(recoveryFn));
assert(!/RAISE EXCEPTION 'Invalid or already-used/.test(recoveryFn), "bad-code refusal must RETURN, not RAISE (rehearsal H6)");
assert(/AS RESTRICTIVE FOR (INSERT|UPDATE|DELETE) TO authenticated/.test(sql));
assert(/'audit_logs', 'security_rate_limits'/.test(sql));
assert(/REVOKE ALL ON FUNCTION public\.security_mfa_status\(uuid, text\) FROM PUBLIC, anon, authenticated/.test(sql));
const workflow = readFileSync(".github/workflows/live-proctoring-acceptance.yml", "utf8");
const onBlock = workflow.slice(workflow.indexOf("\non:"), workflow.indexOf("workflow_dispatch:"));
assert(!/^\s+push:/m.test(onBlock), "sealed production acceptance is dispatch-only by design");
pass("migration registered; clock_timestamp, committed lockout, varchar cast, RESTRICTIVE RLS, ACLs and dispatch-only acceptance locked in");

// ── 4. Live MFA E2E workflow + harness safety contract ─────────────────────
const e2eWorkflow = readFileSync(".github/workflows/privileged-mfa-acceptance.yml", "utf8");
const e2eOn = e2eWorkflow.slice(e2eWorkflow.indexOf("\non:"), e2eWorkflow.indexOf("\npermissions:"));
assert(!/^\s+(push|pull_request):/m.test(e2eOn), "live MFA acceptance is operator-dispatched only");
assert(/seal_public_key/.test(e2eOn), "sealed-rendezvous mode uses a single-run PUBLIC key when GitHub has no Supabase secrets");
assert(!/SERVICE_ROLE_KEY\s*:/.test(e2eOn), "no credential may travel as a workflow_dispatch input");
assert(/a PRIVATE key was supplied to seal_public_key/.test(e2eWorkflow), "private key material is refused as an input");
assert(/name: authenticated-validation/.test(e2eWorkflow));
assert(/grep -E "\^MFA-E2E SUMMARY: \[0-9\]\+ PASS \/ 0 FAIL"/.test(e2eWorkflow), "job cannot go green with a failing check");
assert(/audit_logs are\s*\n?#?\s*intentionally retained/.test(e2eWorkflow) || /audit_logs are.*retained/s.test(e2eWorkflow));
const e2e = readFileSync("scripts/acceptance/privileged-mfa-e2e.mjs", "utf8");
assert(/is_demo === true, "refusing to run against a non-demo organization"/.test(e2e));
assert(/teardownServiceKey\(\)/.test(e2e) && /else if \(sealedMode\)/.test(e2e), "service-key mode always tears down; sealed mode delegates to the operator");
assert(/auth\/v1\/settings/.test(e2e), "discovered public anon key is validated against GoTrue before use");
assert(!/console\.(log|error)\([^)]*\b(password|secret|goodCode|realCode|uiTotpSecret)\b/.test(e2e), "never log passwords, TOTP secrets or recovery codes");
assert(/s1\.payload\.role === "authenticated"/.test(e2e), "RLS proof uses a real authenticated JWT, not service_role");
pass("live MFA E2E is dispatch-only, public-key-only in inputs, DEMO-confined, dual-mode and never logs credentials");

// ── 5. Sealed MFA fixture: crypto round-trip, validation and SQL safety ──────
{
  const { generateKeyPairSync } = await import("node:crypto");
  const fx = await import("../scripts/acceptance/privileged-mfa-fixture.mjs");
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 3072 });
  const privPem = privateKey.export({ type: "pkcs8", format: "pem" });
  const pubPem = publicKey.export({ type: "spki", format: "pem" });
  const spec = fx.buildMfaSpec("mfa-run-49070508388");
  assert.equal(spec.accounts.length, 5);
  const sealed = fx.sealMfaSpec(pubPem, spec);
  for (const a of spec.accounts) {
    assert(!sealed.includes(a.password) && !sealed.includes(a.email), "plaintext leaked into ciphertext");
  }
  const comment = fx.formatMfaComment({ spec, sealed, runId: "49070508388", commit: "abc123" });
  for (const a of spec.accounts) assert(!comment.includes(a.password) && !comment.includes(a.email), "secret in public comment");
  const opened = fx.openMfaSpec(privPem, fx.extractSealed(comment));
  assert.deepEqual(opened, spec, "sealed MFA fixture round-trips");
  // Flip a real GCM tag byte inside the v1.<wrapped>.<iv>.<ct+tag> envelope —
  // never the trailing base64url character, whose padding bits are ignored.
  const seg = sealed.split(".");
  const rawTag = Buffer.from(seg[3], "base64url");
  rawTag[rawTag.length - 1] ^= 0x01;
  seg[3] = rawTag.toString("base64url");
  const tampered = seg.join(".");
  assert.throws(() => fx.openMfaSpec(privPem, tampered), /Unsupported state|auth|tag|decrypt/i);
  assert.throws(() => fx.validateMfaSpec({ ...spec, org_id: "0a400000-0000-4000-8000-000000000001" }), /DEMO/);
  const evil = structuredClone(spec);
  evil.accounts[0].email = "victim@example.com";
  assert.throws(() => fx.validateMfaSpec(evil), /non-synthetic email/);
  const inj = structuredClone(spec);
  inj.accounts[1].password = "x'.repeat(10);DROP TABLE profiles;--Aa1!0123456789";
  const injSql = fx.mfaProvisionSql(fx.validateMfaSpec(inj));
  assert(injSql.includes("''"), "SQL string literals are single-quote escaped");
  const teardown = fx.mfaTeardownSql(spec);
  const order = ["notifications", "security_mfa_recovery_codes", "security_mfa_recovery_state", "security_privileged_grants", "organization_members", "profiles", "auth.users"];
  let cursor = -1;
  for (const t of order) {
    const at = teardown.indexOf(`DELETE FROM ${t === "auth.users" ? "auth.users" : `public.${t}`}`);
    assert(at > cursor, `teardown order broken at ${t}`);
    cursor = at;
  }
  assert(!/DELETE FROM public\.audit_logs/.test(teardown), "append-only audit evidence is preserved");
  assert(/total_residue/.test(fx.mfaResidueSql(spec)));
  pass("sealed MFA fixture: RSA round-trip + tamper refusal, DEMO confinement, synthetic emails, SQL escaping, FK-safe teardown");
}

// ── 6. Public Supabase config discovery across lazy Turbopack chunks ─────────
{
  const { discoverPublicSupabaseConfig } = await import("../scripts/acceptance/public-supabase-config.mjs");
  const ref = "abcdefghij1234567890";
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const goodJwt = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${b64({ iss: "supabase", ref, role: "anon" })}.c2ln`;
  const foreignJwt = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${b64({ iss: "supabase", ref: "zzzzzzzzzzzzzzzzzzzz", role: "anon" })}.c2ln`;
  const pages = {
    "/login": `<html><script src="/_next/static/chunks/app-login.js"></script><script>self.__next_f.push([1,"/_next/static/chunks/runtime.js"])</script></html>`,
    "/_next/static/chunks/app-login.js": `/* login form */`,
    // The Supabase client chunk is ONLY named inside the Turbopack chunk table:
    "/_next/static/chunks/runtime.js": `const map={420:"static/chunks/lazy-supabase.js"};`,
    "/_next/static/chunks/lazy-supabase.js": `createClient("https://${ref}.supabase.co","${goodJwt}");const decoy="${foreignJwt}";`,
  };
  const fetchImpl = async (url, init = {}) => {
    if (url === `https://${ref}.supabase.co/auth/v1/settings`) {
      const ok = init.headers?.apikey === goodJwt;
      return { status: ok ? 200 : 401, ok };
    }
    const path = new URL(url).pathname;
    if (pages[path]) return { ok: true, status: 200, text: async () => pages[path] };
    if (path === "/" || path === "/exam-access") return { ok: true, status: 200, text: async () => "<html></html>" };
    return { ok: false, status: 404, text: async () => "" };
  };
  const found = await discoverPublicSupabaseConfig({ base: "https://evalora-edu.online", fetchImpl });
  assert.equal(found.url, `https://${ref}.supabase.co`);
  assert.equal(found.key, goodJwt, "foreign-project JWT must be ignored");
  pass("public config discovery follows lazy Turbopack chunk tables, matches JWT ref to the URL and validates via GoTrue");
}

console.log(`\nprivileged MFA: ${checks} checks passed`);
