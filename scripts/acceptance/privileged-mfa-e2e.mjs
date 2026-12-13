/**
 * privileged-mfa-e2e.mjs — LIVE end-to-end proof of privileged TOTP MFA.
 *
 * Runs on a GitHub Actions runner (outbound access to Supabase + the public
 * site) inside the protected `authenticated-validation` environment. It uses
 * the EXISTING repository/environment secrets only; every test password is
 * generated at runtime and never logged, no TOTP secret or recovery code is
 * ever printed, and every synthetic row is removed in a `finally` teardown
 * (append-only audit_logs are intentionally preserved as evidence).
 *
 * Layer A — real GoTrue sessions + raw PostgREST with `authenticated` JWTs
 *   (NOT the BYPASSRLS connector): proves RESTRICTIVE RLS actually blocks a
 *   privileged AAL1 token and opens at AAL2, while an ordinary teacher at AAL1
 *   is unaffected. Also exercises enrolment, recovery single-use + committed
 *   failure counters, persistent lockout, agent delegation and admin reset.
 *
 * Layer B — real Chromium against https://evalora-edu.online: login → server
 *   gate → UI enrolment → recovery-code sheet → fresh-login AAL2 challenge →
 *   the real /api/security/mfa/recover HTTP contract with SSR cookies.
 *
 * Required env:
 *   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
 *   SUPABASE_SERVICE_ROLE_KEY
 * Optional: BASE_URL (default https://evalora-edu.online), SKIP_BROWSER=1
 */

import { createClient } from "@supabase/supabase-js";
import { createHmac, randomBytes } from "node:crypto";

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const BASE = (process.env.BASE_URL ?? "https://evalora-edu.online").replace(/\/$/, "");
const DEMO_ORG = "de000000-0000-4000-8000-000000000001";
const PRIMARY_SA = "3c3ed712-f409-4aa1-a645-816418e22ec4";
const RUN_TAG = `mfa-e2e-${Date.now().toString(36)}`;

if (!SUPABASE_URL || !ANON_KEY || !SERVICE_KEY) {
  console.error("::error::NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are required.");
  process.exit(2);
}

const results = [];
let failed = 0;
function line(name, status, detail = "") {
  results.push({ name, status, detail });
  console.log(`${status.padEnd(4)} ${name}${detail ? ` :: ${detail}` : ""}`);
}
async function check(name, fn) {
  try {
    const detail = await fn();
    line(name, "PASS", detail ?? "");
  } catch (error) {
    failed += 1;
    line(name, "FAIL", String(error?.message ?? error).slice(0, 300));
    console.error(error);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

// ── RFC 6238 TOTP (no external dependency) ──────────────────────────────────
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Decode(input) {
  const clean = input.toUpperCase().replace(/=+$/g, "").replace(/\s+/g, "");
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error("invalid base32 secret");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(out);
}
function totp(secret, stepOffset = 0) {
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", base32Decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(code % 1_000_000).padStart(6, "0");
}

// ── Clients ─────────────────────────────────────────────────────────────────
const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const newUserClient = () => createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const jwtPayload = (jwt) => JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));
const rest = async (path, jwt, init = {}) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text.slice(0, 200) }; }
  return { status: res.status, json, headers: res.headers };
};

async function login(email, password) {
  const client = newUserClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`sign-in failed: ${error?.message ?? "no session"}`);
  return { client, jwt: data.session.access_token, payload: jwtPayload(data.session.access_token) };
}

/** Enrols a TOTP factor and steps the session up to a real AAL2 token. */
async function enrollAndVerify(client, friendlyName) {
  const { data: enr, error: enrErr } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName });
  if (enrErr || !enr?.totp?.secret) throw new Error(`enroll failed: ${enrErr?.message}`);
  let lastErr = null;
  // Retry across a 30s boundary: never log the secret or the code.
  for (const offset of [0, -1, 1]) {
    const { data: ch, error: chErr } = await client.auth.mfa.challenge({ factorId: enr.id });
    if (chErr) throw new Error(`challenge failed: ${chErr.message}`);
    const { error: vErr } = await client.auth.mfa.verify({ factorId: enr.id, challengeId: ch.id, code: totp(enr.totp.secret, offset) });
    if (!vErr) {
      const { data: s } = await client.auth.getSession();
      const jwt = s.session.access_token;
      const payload = jwtPayload(jwt);
      assert(payload.aal === "aal2", `expected aal2 after verify, got ${payload.aal}`);
      return { factorId: enr.id, jwt, secret: enr.totp.secret };
    }
    lastErr = vErr;
  }
  throw new Error(`verify failed across time steps: ${lastErr?.message}`);
}

/** Self-profile rename probe: `prof_update` permits id = auth.uid(), so the ONLY extra barrier is mfa_privileged_update. */
async function profileWriteProbe(jwt, userId, marker) {
  const reply = await rest(`profiles?id=eq.${userId}&select=id,full_name`, jwt, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ full_name: marker }),
  });
  const rows = Array.isArray(reply.json) ? reply.json.length : 0;
  const { data: stored } = await admin.from("profiles").select("full_name").eq("id", userId).single();
  return { http: reply.status, rows, applied: stored?.full_name === marker, body: reply.json };
}

// ── Synthetic identities (all inside the is_demo DEMO organization) ─────────
const passwordFor = () => `${randomBytes(18).toString("base64url")}Aa1!`;
const subjects = [];
async function makeAccount(kind) {
  const email = `${RUN_TAG}-${kind}@mfa-e2e.evalora.test`;
  const password = passwordFor();
  const { data, error } = await admin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name: `MFA E2E ${kind}`, is_demo: true },
  });
  if (error || !data.user) throw new Error(`createUser(${kind}): ${error?.message}`);
  const id = data.user.id;
  const record = { kind, id, email, password };
  subjects.push(record);
  const { error: profErr } = await admin.from("profiles").update({ full_name: `MFA E2E ${kind}`, status: "active" }).eq("id", id);
  if (profErr) throw new Error(`profile init ${kind}: ${profErr.message}`);
  if (kind === "admin") {
    const { error: e } = await admin.from("profiles").update({ platform_role: "super_admin", is_primary: false }).eq("id", id);
    if (e) throw new Error(`promote admin: ${e.message}`);
  } else if (kind === "teacher") {
    await admin.from("organization_members").insert({ organization_id: DEMO_ORG, user_id: id, role: "teacher", status: "active" });
  } else {
    const { error: e } = await admin.from("organization_members").insert({ organization_id: DEMO_ORG, user_id: id, role: "owner", status: "active" });
    if (e) throw new Error(`owner membership ${kind}: ${e.message}`);
  }
  return record;
}

async function teardown() {
  console.log("\n── teardown (FK-safe, audit_logs preserved) ──");
  const ids = subjects.map((s) => s.id);
  let residue = 0;
  if (ids.length) {
    await admin.from("notifications").delete().in("user_id", ids);
    await admin.from("organization_members").delete().in("user_id", ids);
    await admin.from("security_mfa_recovery_codes").delete().in("user_id", ids);
    await admin.from("security_mfa_recovery_state").delete().in("user_id", ids);
    await admin.from("security_privileged_grants").delete().in("user_id", ids);
    for (const s of subjects) {
      const { error } = await admin.auth.admin.deleteUser(s.id);
      if (error) console.error(`deleteUser ${s.kind}: ${error.message}`);
    }
    const counts = {};
    for (const [table, col] of [["profiles", "id"], ["organization_members", "user_id"], ["security_privileged_grants", "user_id"], ["security_mfa_recovery_codes", "user_id"], ["notifications", "user_id"]]) {
      const { count } = await admin.from(table).select("*", { count: "exact", head: true }).in(col, ids);
      counts[table] = count ?? -1;
      residue += count ?? 0;
    }
    console.log(`residue by table: ${JSON.stringify(counts)}`);
  }
  line("teardown: synthetic accounts removed, zero residue (audit trail retained)", residue === 0 ? "PASS" : "FAIL", `total_residue=${residue}`);
  if (residue !== 0) failed += 1;
}

// ═══════════════════════════════════════════════════════════════════════════
let browser = null;
try {
  await check("DEMO guard: target organization is synthetic and MFA is already active", async () => {
    const { data: org } = await admin.from("organizations").select("id,is_demo,status").eq("id", DEMO_ORG).single();
    assert(org?.is_demo === true, "refusing to run against a non-demo organization");
    const { data: cfg } = await admin.from("platform_settings").select("value").eq("key", "security_privileged_mfa").single();
    assert(cfg?.value?.enabled === true, "security_privileged_mfa is not enabled in production");
    return `org is_demo=true · enforced_at=${cfg.value.enforced_at}`;
  });

  const [subject, adminActor, teacher, lockSubject, uiSubject] = await Promise.all([
    makeAccount("subject"), makeAccount("admin"), makeAccount("teacher"), makeAccount("lock"), makeAccount("ui"),
  ]);
  console.log(`provisioned 5 disposable accounts under ${RUN_TAG} (no credentials logged)`);

  // ── A1. Newly promoted owner: NO grace window ─────────────────────────────
  await check("newly promoted privileged owner gets NO grace window (enrolment required immediately)", async () => {
    const { data } = await admin.rpc("security_mfa_status", { p_user: subject.id, p_aal: "aal1" });
    assert(data.is_privileged && data.enrollment_required && !data.in_grace && !data.mfa_satisfied, JSON.stringify(data));
    return `is_privileged=true · in_grace=false · action=${data.action}`;
  });

  const s1 = await login(subject.email, subject.password);
  await check("GoTrue issues a genuine `authenticated` AAL1 user JWT", async () => {
    assert(s1.payload.role === "authenticated" && s1.payload.aal === "aal1", JSON.stringify({ role: s1.payload.role, aal: s1.payload.aal }));
    return `role=authenticated · aal=aal1`;
  });

  // ── A2. Negative PostgREST RLS proof (real authenticated role, no BYPASSRLS)
  await check("PostgREST RLS blocks a privileged AAL1 write (0 rows, stored value unchanged)", async () => {
    const probe = await profileWriteProbe(s1.jwt, subject.id, `BLOCKED-${RUN_TAG}`);
    assert(probe.rows === 0 && !probe.applied, `AAL1 write was not blocked: ${JSON.stringify(probe)}`);
    const status = await rest("rpc/security_my_mfa_status", s1.jwt, { method: "POST", body: "{}" });
    assert(status.json?.mfa_satisfied === false, `my_mfa_status: ${JSON.stringify(status.json)}`);
    return `HTTP ${probe.http} with 0 affected rows · mfa_satisfied=false under the authenticated role`;
  });

  await check("privileged SECURITY DEFINER RPC refuses AAL1 with SQLSTATE 42501 mfa_required", async () => {
    const a1 = await login(adminActor.email, adminActor.password);
    const reply = await rest("rpc/access_save_role", a1.jwt, {
      method: "POST",
      body: JSON.stringify({ p_slug: "e2e_role", p_name: "E2E", p_description: null, p_organization_id: null, p_active: true, p_permission_keys: [], p_create: true }),
    });
    assert(reply.json?.code === "42501" && /mfa_required/.test(reply.json?.message ?? ""), JSON.stringify(reply.json));
    return `HTTP ${reply.status} · 42501 mfa_required`;
  });

  await check("anonymous and cross-user RPC surfaces stay closed", async () => {
    const anon = await rest("rpc/security_my_mfa_status", ANON_KEY, { method: "POST", body: "{}" });
    assert(anon.status === 401 || anon.status === 403, `anon my_mfa_status answered ${anon.status}`);
    const cross = await rest("rpc/security_mfa_status", s1.jwt, { method: "POST", body: JSON.stringify({ p_user: PRIMARY_SA, p_aal: "aal1" }) });
    assert(cross.status === 401 || cross.status === 403, `authenticated caller read arbitrary status: ${cross.status}`);
    return `anon=${anon.status} · service-role-only status RPC=${cross.status}`;
  });

  // ── A3. Ordinary users are NOT gated ─────────────────────────────────────
  await check("ordinary teacher at AAL1 still writes through the same RESTRICTIVE policies", async () => {
    const t = await login(teacher.email, teacher.password);
    const probe = await profileWriteProbe(t.jwt, teacher.id, `TEACHER-${RUN_TAG}`);
    assert(probe.rows === 1 && probe.applied, `ordinary teacher was impacted: ${JSON.stringify(probe)}`);
    return `1 row updated at aal1 — zero impact on non-privileged accounts`;
  });

  // ── A4. Enrolment → real AAL2 opens the gate ──────────────────────────────
  const s1Enrolled = await enrollAndVerify(s1.client, "E2E subject #1");
  await check("TOTP enrolment upgrades to AAL2 and the SAME PostgREST write now succeeds", async () => {
    const probe = await profileWriteProbe(s1Enrolled.jwt, subject.id, `AAL2-${RUN_TAG}`);
    assert(probe.rows === 1 && probe.applied, `AAL2 write failed: ${JSON.stringify(probe)}`);
    const status = await rest("rpc/security_my_mfa_status", s1Enrolled.jwt, { method: "POST", body: "{}" });
    assert(status.json?.mfa_satisfied === true && status.json?.current_aal === "aal2", JSON.stringify(status.json));
    return `1 row updated with aal=aal2 · mfa_satisfied=true`;
  });

  // ── A5. Recovery-code rotation requires AAL2 ─────────────────────────────
  let subjectCodes = [];
  await check("recovery-code generation requires AAL2 and returns 10 single-use codes", async () => {
    const fresh = await login(subject.email, subject.password);
    const low = await rest("rpc/security_generate_mfa_recovery_codes", fresh.jwt, { method: "POST", body: "{}" });
    assert(low.json?.code === "42501" && /aal2_required/.test(low.json?.message ?? ""), `aal1 rotation: ${JSON.stringify(low.json)}`);
    const ok = await rest("rpc/security_generate_mfa_recovery_codes", s1Enrolled.jwt, { method: "POST", body: "{}" });
    subjectCodes = ok.json?.codes ?? [];
    assert(subjectCodes.length === 10 && subjectCodes.every((c) => /^[A-Z0-9]{5}(-[A-Z0-9]{5}){3}$/.test(c)), `codes shape invalid (count=${subjectCodes.length})`);
    return `aal1 refused 42501 · aal2 issued 10 well-formed codes`;
  });

  // ── A6. Fresh password sign-in demands an immediate AAL2 challenge ───────
  const s2 = await login(subject.email, subject.password);
  await check("after re-login, existing TOTP requires an immediate challenge (grace does NOT apply)", async () => {
    const status = await rest("rpc/security_my_mfa_status", s2.jwt, { method: "POST", body: "{}" });
    assert(status.json?.action === "challenge" && status.json?.aal2_required === true, JSON.stringify(status.json));
    const blocked = await profileWriteProbe(s2.jwt, subject.id, `RELOGIN-BLOCKED-${RUN_TAG}`);
    assert(blocked.rows === 0 && !blocked.applied, "AAL1 re-login could still write");
    const { data: ch } = await s2.client.auth.mfa.challenge({ factorId: s1Enrolled.factorId });
    const { error } = await s2.client.auth.mfa.verify({ factorId: s1Enrolled.factorId, challengeId: ch.id, code: totp(s1Enrolled.secret) });
    assert(!error, `challenge verify: ${error?.message}`);
    const { data: sess } = await s2.client.auth.getSession();
    const open = await profileWriteProbe(sess.session.access_token, subject.id, `RELOGIN-AAL2-${RUN_TAG}`);
    assert(open.rows === 1 && open.applied, "post-challenge write failed");
    return `aal1 blocked → TOTP challenge → aal2 write accepted`;
  });

  // ── A7. Recovery: committed failure counter + single-use code ────────────
  const goodCode = subjectCodes[0];
  await check("recovery failures COMMIT their counter; a valid code resets factors and forfeits grace", async () => {
    const bad1 = await rest("rpc/security_recover_mfa_with_code", s2.jwt, { method: "POST", body: JSON.stringify({ p_code: "AAAAA-BBBBB-CCCCC-DDDDD" }) });
    const bad2 = await rest("rpc/security_recover_mfa_with_code", s2.jwt, { method: "POST", body: JSON.stringify({ p_code: "AAAAA-BBBBB-CCCCC-DDDDD" }) });
    assert(bad1.json?.attempts_remaining === 4 && bad2.json?.attempts_remaining === 3, `counter not persisted: ${bad1.json?.attempts_remaining} → ${bad2.json?.attempts_remaining}`);
    const ok = await rest("rpc/security_recover_mfa_with_code", s2.jwt, { method: "POST", body: JSON.stringify({ p_code: goodCode }) });
    assert(ok.json?.reset === true && ok.json?.action === "enroll" && ok.json?.codes_remaining === 9, JSON.stringify(ok.json));
    const { data: after } = await admin.rpc("security_mfa_status", { p_user: subject.id, p_aal: "aal1" });
    assert(!after.has_verified_totp && after.enrollment_required && !after.in_grace, JSON.stringify(after));
    return `4 → 3 attempts persisted · reset=true · factor removed · grace forfeited · 9 codes left`;
  });

  let reenrolledSubject = null;
  await check("a consumed recovery code can NEVER be replayed after re-enrolment", async () => {
    const s3 = await login(subject.email, subject.password);
    reenrolledSubject = await enrollAndVerify(s3.client, "E2E subject #2");
    const replay = await rest("rpc/security_recover_mfa_with_code", s3.jwt, { method: "POST", body: JSON.stringify({ p_code: goodCode }) });
    assert(replay.json?.reset === false && replay.json?.error === "invalid_or_used_recovery_code", JSON.stringify(replay.json));
    return `replayed code refused uniformly (invalid_or_used_recovery_code)`;
  });

  // ── A8. Agent delegation ──────────────────────────────────────────────────
  await check("machine-agent delegation is refused without TOTP and allowed once TOTP is verified", async () => {
    const { data: without } = await admin.rpc("security_mfa_status", { p_user: lockSubject.id, p_aal: "delegated" });
    assert(without.delegation_allowed === false, JSON.stringify(without));
    const { data: withTotp } = await admin.rpc("security_mfa_status", { p_user: subject.id, p_aal: "delegated" });
    assert(withTotp.delegation_allowed === true, JSON.stringify(withTotp));
    return `delegation_allowed: false → true after verified TOTP`;
  });

  // ── A9. Persistent lockout: 5 failures / 15 min, no DoS extension ─────────
  await check("5 failed codes lock recovery for 15 minutes; even the CORRECT code is refused without extending the lock", async () => {
    const l = await login(lockSubject.email, lockSubject.password);
    const enrolled = await enrollAndVerify(l.client, "E2E lock");
    const { data: gen } = await l.client.rpc("security_generate_mfa_recovery_codes");
    const realCode = gen.codes[0];
    const l1 = await login(lockSubject.email, lockSubject.password); // back to aal1
    let last = null;
    for (let i = 0; i < 5; i += 1) {
      last = (await rest("rpc/security_recover_mfa_with_code", l1.jwt, { method: "POST", body: JSON.stringify({ p_code: "ZZZZZ-YYYYY-XXXXX-WWWWW" }) })).json;
    }
    assert(last?.error === "recovery_locked" && last?.locked_until, JSON.stringify(last));
    const lockedUntil = last.locked_until;
    const correctWhileLocked = (await rest("rpc/security_recover_mfa_with_code", l1.jwt, { method: "POST", body: JSON.stringify({ p_code: realCode }) })).json;
    assert(correctWhileLocked?.error === "recovery_locked" && correctWhileLocked.locked_until === lockedUntil, JSON.stringify(correctWhileLocked));
    void enrolled;
    return `5th failure → recovery_locked · correct code also refused · locked_until unchanged (anti-DoS)`;
  });

  // ── A10. Audited admin reset + revocation of already-issued AAL2 JWTs ────
  await check("admin reset enforces AAL2, primary-SA and non-SA guards, then revokes sessions AND live AAL2 tokens", async () => {
    const adminLogin = await login(adminActor.email, adminActor.password);
    const low = await adminLogin.client.rpc("security_admin_reset_mfa", { p_target: subject.id, p_reason: "Documented E2E recovery rehearsal" });
    assert(/aal2_required/.test(low.error?.message ?? ""), `AAL1 reset: ${low.error?.message}`);
    const adminAal2 = await enrollAndVerify(adminLogin.client, "E2E admin actor");

    const primary = await adminLogin.client.rpc("security_admin_reset_mfa", { p_target: PRIMARY_SA, p_reason: "Documented E2E recovery rehearsal" });
    assert(/Primary Super Admin/.test(primary.error?.message ?? ""), `primary guard: ${primary.error?.message}`);

    const selfNonSa = await s2.client.rpc("security_admin_reset_mfa", { p_target: subject.id, p_reason: "Documented E2E recovery rehearsal" });
    assert(/Super Admin required/.test(selfNonSa.error?.message ?? ""), `non-SA guard: ${selfNonSa.error?.message}`);

    const shortReason = await adminLogin.client.rpc("security_admin_reset_mfa", { p_target: subject.id, p_reason: "short" });
    assert(/at least 10 characters/.test(shortReason.error?.message ?? ""), `reason guard: ${shortReason.error?.message}`);

    // Capture a STILL-SIGNED AAL2 token of the subject BEFORE the reset, using
    // the factor re-enrolled in the replay test above.
    const s5 = await login(subject.email, subject.password);
    const { data: ch, error: chErr } = await s5.client.auth.mfa.challenge({ factorId: reenrolledSubject.factorId });
    if (chErr) throw new Error(`pre-reset challenge: ${chErr.message}`);
    const { error: vErr } = await s5.client.auth.mfa.verify({ factorId: reenrolledSubject.factorId, challengeId: ch.id, code: totp(reenrolledSubject.secret) });
    if (vErr) throw new Error(`pre-reset verify: ${vErr.message}`);
    const { data: preSession } = await s5.client.auth.getSession();
    const preReset = { jwt: preSession.session.access_token };
    assert(jwtPayload(preReset.jwt).aal === "aal2", "pre-reset token is not aal2");

    const reset = await adminLogin.client.rpc("security_admin_reset_mfa", { p_target: subject.id, p_reason: "Documented E2E recovery rehearsal" });
    assert(reset.data?.reset === true && !reset.error, `reset failed: ${reset.error?.message ?? JSON.stringify(reset.data)}`);

    const stale = await profileWriteProbe(preReset.jwt, subject.id, `STALE-AAL2-${RUN_TAG}`);
    assert(stale.rows === 0 && !stale.applied, "a pre-reset AAL2 JWT could still write after admin reset!");
    const { count: auditRows } = await admin.from("audit_logs").select("*", { count: "exact", head: true }).eq("action", "security.mfa_admin_reset").eq("entity_id", subject.id);
    assert((auditRows ?? 0) >= 1, "no critical admin-reset audit row");
    const { data: refreshed, error: refreshErr } = await s5.client.auth.refreshSession();
    assert(refreshErr || !refreshed.session, "refresh token survived admin reset");
    void adminAal2;
    return `all 4 guards enforced · reset=true · pre-reset AAL2 JWT now writes 0 rows · refresh token revoked · critical audit recorded`;
  });

  // ── Layer B: real browser on the public deployment ───────────────────────
  if (process.env.SKIP_BROWSER !== "1") {
    const { chromium } = await import("playwright");
    browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
    const ctx = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(45_000);

    const uiLogin = async (p, account) => {
      await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
      await p.locator('input[name="email"]').fill(account.email);
      await p.locator('input[name="password"]').fill(account.password);
      await Promise.all([
        p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60_000 }),
        p.locator('button[type="submit"]').first().click(),
      ]);
    };

    let uiCodes = [];
    let uiTotpSecret = "";
    await check("browser: password login is gated to /settings/security and /dashboard refuses direct access", async () => {
      await uiLogin(page, uiSubject);
      await page.waitForURL(/\/settings\/security/, { timeout: 60_000 });
      await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
      await page.waitForURL(/\/settings\/security/, { timeout: 60_000 });
      return `server requireUser() redirects both /auth/resolve and /dashboard to the security interstitial`;
    });

    await check("browser: UI enrolment (QR/secret + 6-digit verify) issues a recovery sheet and unlocks /dashboard", async () => {
      await page.goto(`${BASE}/settings/security`, { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: /Set up authenticator app/i }).click();
      const secret = (await page.getByTestId("mfa-secret").innerText()).trim();
      uiTotpSecret = secret;
      // A 30-second TOTP step can roll over mid-submission: retry with the new
      // step's code before declaring a failure.
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await page.getByTestId("mfa-enroll-code").fill(totp(secret));
        await page.getByTestId("mfa-enroll-verify").click();
        const done = await page.getByTestId("mfa-recovery-codes").waitFor({ timeout: 12_000 }).then(() => true).catch(() => false);
        if (done) break;
        if (attempt === 2) throw new Error("UI enrolment did not reach the recovery-code sheet after 3 time steps");
      }
      await page.getByTestId("mfa-recovery-codes").waitFor({ timeout: 30_000 });
      uiCodes = (await page.getByTestId("mfa-recovery-codes").innerText()).match(/[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}/g) ?? [];
      assert(uiCodes.length === 10, `expected 10 codes on screen, found ${uiCodes.length}`);
      await page.getByTestId("mfa-codes-saved").check();
      await page.getByTestId("mfa-finish").click();
      await page.waitForURL(/\/dashboard/, { timeout: 60_000 });
      return `enrolled through the real UI · 10 codes displayed · /dashboard reachable at AAL2`;
    });

    await check("browser: a fresh login is stepped up through the AAL2 challenge screen", async () => {
      const ctx2 = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
      const p2 = await ctx2.newPage();
      p2.setDefaultTimeout(45_000);
      await uiLogin(p2, uiSubject);
      await p2.waitForURL(/\/settings\/security\?.*mode=challenge/, { timeout: 60_000 });
      const { data: factors } = await admin.rpc("security_mfa_status", { p_user: uiSubject.id, p_aal: "aal1" });
      assert(factors.has_verified_totp, "UI subject lost its factor unexpectedly");
      // RFC 6238 code derived from the secret captured during UI enrolment
      // (never persisted server-side in plaintext, never logged here either).
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await p2.getByTestId("mfa-challenge-code").fill(totp(uiTotpSecret));
        await p2.getByTestId("mfa-challenge-verify").click();
        const ok = await p2.waitForURL(/\/dashboard/, { timeout: 12_000 }).then(() => true).catch(() => false);
        if (ok) break;
        if (attempt === 2) throw new Error("AAL2 challenge did not unlock /dashboard after 3 time steps");
      }
      await ctx2.close();
      return `LoginForm routed to mode=challenge → 6-digit verify → /dashboard`;
    });

    await check("browser: /api/security/mfa/recover honours 400 / 401 / 200 with real SSR cookies", async () => {
      const ctx3 = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
      const p3 = await ctx3.newPage();
      p3.setDefaultTimeout(45_000);
      await uiLogin(p3, uiSubject);
      await p3.waitForURL(/mode=challenge/, { timeout: 60_000 });
      const post = (code) => p3.request.post(`${BASE}/api/security/mfa/recover`, {
        data: { code }, headers: { Origin: BASE, "Content-Type": "application/json" },
      });
      const bad = await post("nope");
      assert(bad.status() === 400, `malformed code → ${bad.status()}`);
      const wrong = await post("AAAAA-BBBBB-CCCCC-DDDDD");
      const wrongBody = await wrong.json();
      assert(wrong.status() === 401 && wrongBody.attemptsRemaining === 4, `wrong code → ${wrong.status()} ${JSON.stringify(wrongBody)}`);
      const right = await post(uiCodes[0]);
      const body = await right.json();
      assert(right.status() === 200 && body.reset === true && body.action === "enroll" && body.codesRemaining === 9, `valid code → ${right.status()} ${JSON.stringify(body)}`);
      await ctx3.close();
      return `400 invalid_code_format · 401 attemptsRemaining=${wrongBody.attemptsRemaining} · 200 reset=true action=enroll codesRemaining=${body.codesRemaining}`;
    });
    await ctx.close();
  } else {
    line("browser layer", "SKIP", "SKIP_BROWSER=1");
  }
} catch (fatal) {
  failed += 1;
  line("suite fatal error", "FAIL", String(fatal?.message ?? fatal).slice(0, 300));
  console.error(fatal);
} finally {
  if (browser) await browser.close().catch(() => {});
  await teardown();
}

const passed = results.filter((r) => r.status === "PASS").length;
console.log(`\nMFA-E2E SUMMARY: ${passed} PASS / ${failed} FAIL / ${results.filter((r) => r.status === "SKIP").length} SKIP`);
process.exit(failed === 0 ? 0 : 1);
