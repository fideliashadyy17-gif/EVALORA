// test-privileged-mfa.mjs
//
// Offline proof of the mandatory privileged TOTP/AAL2 policy:
//   1. the pure state machine (src/lib/security/privilegedMfaPolicy.ts), which
//      mirrors public.security_mfa_status in SQL;
//   2. the fail-closed server guard, open-redirect-safe URLs, the committed
//      recovery-refusal contract and input normalisation;
//   3. static wiring gates so a future refactor cannot silently bypass the
//      authorization primitive, the Edge session-refresh path, the security
//      interstitial, or the SQL invariants found during transactional
//      production rehearsal (clock_timestamp, committed lockout, varchar cast).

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
  assert(s.inGrace && s.mfaSatisfied && !s.enrollmentRequired && s.action === "enroll");
  assert.equal(s.secondsOfGraceRemaining, 6 * 86400);
  assert(privilegedDelegationAllowed(base));
  pass("pre-existing privileged account (since == enforcedAt) gets the one-time 7-day grace and may delegate");
}
{
  const s = computePrivilegedMfaStatus({ ...base, hasVerifiedTotp: true });
  assert(!s.mfaSatisfied && s.aal2Required && s.action === "challenge");
  assert(privilegedDelegationAllowed({ ...base, hasVerifiedTotp: true }));
  const ok = computePrivilegedMfaStatus({ ...base, hasVerifiedTotp: true, currentAal: "aal2" });
  assert(ok.mfaSatisfied && ok.action === "none");
  pass("verified TOTP forces AAL2 immediately even inside grace; AAL2 satisfies");
}
{
  const atBoundary = computePrivilegedMfaStatus({ ...base, now: GRACE_END });
  assert(!atBoundary.inGrace && !atBoundary.mfaSatisfied && atBoundary.enrollmentRequired);
  assert(!privilegedDelegationAllowed({ ...base, now: GRACE_END }));
  const after = computePrivilegedMfaStatus({ ...base, now: "2026-12-21T00:00:00.000Z" });
  assert(!after.mfaSatisfied && after.action === "enroll");
  pass("grace ends strictly at graceEndsAt (no off-by-one second) and then blocks + forbids delegation");
}
{
  // Rehearsal finding F1/F3/F4: an account promoted AFTER activation must get
  // ZERO grace even while the global grace window is still open.
  const promoted = { ...base, privilegedSince: "2026-12-14T00:00:00.000Z" };
  const s = computePrivilegedMfaStatus(promoted);
  assert(!s.inGrace && !s.mfaSatisfied && s.enrollmentRequired);
  assert(!privilegedDelegationAllowed(promoted));
  const noGrant = computePrivilegedMfaStatus({ ...base, privilegedSince: null });
  assert(!noGrant.inGrace && !noGrant.mfaSatisfied);
  pass("post-activation promotion and missing grant timestamp both fail safe with zero grace");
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
  assert(!down.allow && down.reason === "mfa_unavailable");
  const blocked = decidePrivilegedMfaGate(true, { kind: "ok", status: parseSessionMfaStatus(rpcPayload) });
  assert(!blocked.allow && blocked.redirectTo === "/settings/security?mode=enroll");
  const challenge = decidePrivilegedMfaGate(true, {
    kind: "ok",
    status: parseSessionMfaStatus({ ...rpcPayload, has_verified_totp: true, enrollment_required: false, aal2_required: true, action: "challenge" }),
  });
  assert(challenge.redirectTo === "/settings/security?mode=challenge");
  const grace = decidePrivilegedMfaGate(true, {
    kind: "ok",
    status: parseSessionMfaStatus({ ...rpcPayload, in_grace: true, enrollment_required: false, mfa_satisfied: true }),
  });
  assert(grace.allow);
  pass("privileged gate: non-privileged bypass, fail-closed on outage, enroll/challenge routing, grace allowed");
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
const requireUserBody = auth.slice(auth.indexOf("export async function requireUser()"));
assert(/checkPrivilegedMfa\(ctx\)/.test(requireUserBody.split("export async function requireSuperAdmin")[0]));
assert(/if \(isMfaBlocked\(gate\)\) redirect\(gate\.redirectTo\)/.test(requireUserBody));
const securityOnly = auth.slice(auth.indexOf("export async function requireUserForSecuritySettings()"), auth.indexOf("export async function requireUser()"));
assert(!/checkPrivilegedMfa|enforcePrivilegedMfa/.test(securityOnly));
assert(/privilegedDelegationAllowedForUser\(supabase, userId\)/.test(auth));
pass("requireUser enforces MFA (service-role server actions), security escape hatch does not, agent delegation gated");

const securityPage = readFileSync("src/app/settings/security/page.tsx", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
assert(/requireUserForSecuritySettings\(\)/.test(securityPage));
assert(!/[^a-zA-Z]requireUser\(\)/.test(securityPage));
assert(/import \{ requireUserForSecuritySettings \} from "@\/lib\/auth"/.test(securityPage));
const middleware = readFileSync("src/middleware.ts", "utf8");
assert(/const PRIVATE = \[[^\]]*"\/settings"/.test(middleware));
const resolveRoute = readFileSync("src/app/auth/resolve/route.ts", "utf8");
assert(/checkPrivilegedMfa/.test(resolveRoute));
pass("security interstitial cannot deadlock, Edge refreshes /settings sessions, /auth/resolve gates every sign-in");

const registry = readFileSync("scripts/test-internal-pages-elevation.mjs", "utf8");
assert(registry.includes('"supabase/migrations/20261213120000_security_privileged_mfa_totp.sql"'));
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
assert(!/inputs:/.test(e2eOn), "no credential may travel as a workflow_dispatch input");
assert(/name: authenticated-validation/.test(e2eWorkflow));
assert(/secrets\.NEXT_PUBLIC_SUPABASE_ANON_KEY/.test(e2eWorkflow) && /secrets\.SUPABASE_SERVICE_ROLE_KEY/.test(e2eWorkflow));
assert(/grep -q "total_residue=0"/.test(e2eWorkflow), "job cannot go green without a zero-residue teardown");
const e2e = readFileSync("scripts/acceptance/privileged-mfa-e2e.mjs", "utf8");
assert(/is_demo === true, "refusing to run against a non-demo organization"/.test(e2e));
assert(/} finally {\s*if \(browser\)[\s\S]*await teardown\(\);/.test(e2e), "teardown runs even on failure");
assert(/audit_logs are intentionally preserved|audit_logs are intentionally retained/.test(e2eWorkflow));
assert(!/console\.(log|error)\([^)]*\b(password|secret|goodCode|realCode|uiTotpSecret)\b/.test(e2e), "never log passwords, TOTP secrets or recovery codes");
assert(/payload\.role === "authenticated"/.test(e2e), "RLS proof uses a real authenticated JWT, not service_role");
pass("live MFA E2E is dispatch-only, secret-free in inputs, DEMO-confined, teardown-guaranteed and never logs credentials");

console.log(`\nprivileged MFA: ${checks} checks passed`);
