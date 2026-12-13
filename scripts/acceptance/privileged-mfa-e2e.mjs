/**
 * privileged-mfa-e2e.mjs — LIVE end-to-end proof of privileged TOTP MFA.
 *
 * Provisioning modes (neither can skip silently):
 *   1. service-key      — NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY
 *                         + SUPABASE_SERVICE_ROLE_KEY exist: the harness
 *                         provisions AND tears down itself, gating on residue 0.
 *   2. sealed-rendezvous — the GitHub environment holds NO Supabase secrets.
 *                         Dispatch with a single-run RSA PUBLIC key
 *                         (`seal_public_key`). The runner generates five
 *                         disposable accounts, seals the spec (RSA-OAEP-SHA-256
 *                         + AES-256-GCM), publishes ONLY ciphertext as a commit
 *                         comment and waits until the operator's COMMIT makes
 *                         the probe account able to sign in through GoTrue.
 *                         The operator then applies teardown-sql + residue-sql.
 *
 * EVERY verification below uses real GoTrue sessions and raw PostgREST with
 * `authenticated` user JWTs (NEVER a BYPASSRLS connection), plus real Chromium
 * against the public deployment. When env credentials are absent, the public
 * Supabase URL + anon key are discovered from the site's own public JS bundles
 * (they are NEXT_PUBLIC_* values shipped to every browser) and validated
 * against GoTrue's public /auth/v1/settings endpoint before any use.
 *
 * No password, TOTP secret or recovery code is ever logged.
 */

import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";
import {
  buildMfaSpec, sealMfaSpec, formatMfaComment, PRIMARY_SA_ID,
} from "./privileged-mfa-fixture.mjs";
import { discoverPublicSupabaseConfig } from "./public-supabase-config.mjs";

const BASE = (process.env.BASE_URL ?? "https://evalora-edu.online").replace(/\/$/, "");
const DEMO_ORG = "de000000-0000-4000-8000-000000000001";
const SEAL_PUBLIC_KEY = (process.env.SEAL_PUBLIC_KEY ?? "").trim();
const RENDEZVOUS_WAIT_MS = Number(process.env.RENDEZVOUS_WAIT_MS ?? 20 * 60_000);
const COMMENT_URL = process.env.GITHUB_REPOSITORY && process.env.GITHUB_SHA
  ? `https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/commits/${process.env.GITHUB_SHA}/comments`
  : null;

let SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
let ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
let failed = 0;
function line(name, status, detail = "") {
  results.push({ name, status, detail });
  console.log(`${status.padEnd(4)} ${name}${detail ? ` :: ${detail}` : ""}`);
}
async function check(name, fn) {
  try { line(name, "PASS", (await fn()) ?? ""); }
  catch (error) {
    failed += 1;
    line(name, "FAIL", String(error?.message ?? error).slice(0, 300));
    console.error(error);
  }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

// ── RFC 6238 TOTP (cross-checked against an independent implementation) ──────
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Decode(input) {
  const clean = input.toUpperCase().replace(/=+$/g, "").replace(/\s+/g, "");
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error("invalid base32 secret");
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(out);
}
function totp(secret, stepOffset = 0) {
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", base32Decode(secret)).update(buf).digest();
  const o = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac[o] & 0x7f) << 24) | (hmac[o + 1] << 16) | (hmac[o + 2] << 8) | hmac[o + 3];
  return String(code % 1_000_000).padStart(6, "0");
}

const jwtPayload = (jwt) => JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));

const rest = async (path, jwt, init = {}) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text.slice(0, 200) }; }
  return { status: res.status, json };
};
const rpc = (name, jwt, body = {}) => rest(`rpc/${name}`, jwt, { method: "POST", body: JSON.stringify(body) });
const newUserClient = () => createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

async function login(email, password) {
  const client = newUserClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`sign-in failed: ${error?.message ?? "no session"}`);
  return { client, jwt: data.session.access_token, payload: jwtPayload(data.session.access_token) };
}

async function enrollAndVerify(client, friendlyName) {
  const { data: enr, error: enrErr } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName });
  if (enrErr || !enr?.totp?.secret) throw new Error(`enroll failed: ${enrErr?.message}`);
  let lastErr = null;
  for (const offset of [0, -1, 1]) {
    const { data: ch, error: chErr } = await client.auth.mfa.challenge({ factorId: enr.id });
    if (chErr) throw new Error(`challenge failed: ${chErr.message}`);
    const { error: vErr } = await client.auth.mfa.verify({ factorId: enr.id, challengeId: ch.id, code: totp(enr.totp.secret, offset) });
    if (!vErr) {
      const { data: s } = await client.auth.getSession();
      const payload = jwtPayload(s.session.access_token);
      assert(payload.aal === "aal2", `expected aal2 after verify, got ${payload.aal}`);
      return { factorId: enr.id, jwt: s.session.access_token, secret: enr.totp.secret };
    }
    lastErr = vErr;
  }
  throw new Error(`verify failed across time steps: ${lastErr?.message}`);
}

/**
 * Self-profile rename probe. `prof_update` permits id = auth.uid() and SELECT
 * is deliberately untouched by the MFA migration, so BOTH the write attempt
 * and the read-back run under the caller's OWN `authenticated` JWT.
 */
async function profileWriteProbe(jwt, userId, marker) {
  const reply = await rest(`profiles?id=eq.${userId}&select=id,full_name`, jwt, {
    method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ full_name: marker }),
  });
  const rows = Array.isArray(reply.json) ? reply.json.length : 0;
  const readBack = await rest(`profiles?id=eq.${userId}&select=full_name`, jwt);
  const stored = Array.isArray(readBack.json) ? readBack.json[0]?.full_name : null;
  return { http: reply.status, rows, applied: stored === marker };
}

// ── Provisioning (two modes) ────────────────────────────────────────────────
let admin = null;
let accounts = [];
let sealedMode = false;
let runTag = `mfa-run-${process.env.GITHUB_RUN_ID ?? Date.now()}`;
const byKind = (kind) => accounts.find((a) => a.kind === kind);

async function publishSealedRequest(spec) {
  assert(COMMENT_URL && process.env.GH_TOKEN, "sealed mode requires GH_TOKEN + GITHUB_REPOSITORY + GITHUB_SHA");
  const sealed = sealMfaSpec(SEAL_PUBLIC_KEY, spec);
  const body = formatMfaComment({ spec, sealed, runId: process.env.GITHUB_RUN_ID ?? "local", commit: process.env.GITHUB_SHA ?? "local" });
  const res = await fetch(COMMENT_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
  });
  assert(res.status === 201, `publishing the sealed rendezvous comment failed: HTTP ${res.status}`);
  console.log(`MFA-RENDEZVOUS-REQUEST published (ciphertext only) for ${spec.run_tag}; waiting up to ${Math.round(RENDEZVOUS_WAIT_MS / 60000)} min for operator provisioning`);
}

async function waitForOperatorProvisioning(spec) {
  const probe = byKindFrom(spec, "teacher");
  const deadline = Date.now() + RENDEZVOUS_WAIT_MS;
  let attempts = 0;
  while (Date.now() < deadline) {
    attempts += 1;
    const client = newUserClient();
    const { data, error } = await client.auth.signInWithPassword({ email: probe.email, password: probe.password });
    if (data?.session) {
      const status = await rpc("security_my_mfa_status", data.session.access_token);
      if (status.status === 200 && status.json?.authenticated === true) {
        console.log(`MFA-RENDEZVOUS-READY after ${attempts} probe(s); fixture is live`);
        return;
      }
    }
    // Back off harder on any throttling; a not-yet-created account simply 400s.
    await sleep(error?.status === 429 ? 30_000 : 10_000);
  }
  throw new Error(`operator did not provision ${spec.run_tag} within ${Math.round(RENDEZVOUS_WAIT_MS / 60000)} minutes`);
}
const byKindFrom = (spec, kind) => spec.accounts.find((a) => a.kind === kind);

async function teardownServiceKey() {
  console.log("\n── teardown (service-key mode, audit_logs preserved) ──");
  const ids = accounts.map((a) => a.id);
  let residue = 0;
  if (ids.length) {
    await admin.from("notifications").delete().in("user_id", ids);
    await admin.from("organization_members").delete().in("user_id", ids);
    await admin.from("security_mfa_recovery_codes").delete().in("user_id", ids);
    await admin.from("security_mfa_recovery_state").delete().in("user_id", ids);
    await admin.from("security_privileged_grants").delete().in("user_id", ids);
    for (const a of accounts) await admin.auth.admin.deleteUser(a.id);
    for (const [table, col] of [["profiles", "id"], ["organization_members", "user_id"], ["security_privileged_grants", "user_id"], ["security_mfa_recovery_codes", "user_id"], ["notifications", "user_id"]]) {
      const { count } = await admin.from(table).select("*", { count: "exact", head: true }).in(col, ids);
      residue += count ?? 0;
    }
  }
  line("teardown: synthetic accounts removed, zero residue (audit trail retained)", residue === 0 ? "PASS" : "FAIL", `total_residue=${residue}`);
  if (residue !== 0) failed += 1;
}

// ═══════════════════════════════════════════════════════════════════════════
let browser = null;
try {
  if (!SUPABASE_URL || !ANON_KEY) {
    const discovered = await discoverPublicSupabaseConfig({ base: BASE, log: (m) => console.log(m) });
    SUPABASE_URL = discovered.url; ANON_KEY = discovered.key;
  }
  if (SERVICE_KEY) {
    admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const { buildMfaSpec: build } = await import("./privileged-mfa-fixture.mjs");
    const spec = build(runTag);
    for (const a of spec.accounts) {
      const { data, error } = await admin.auth.admin.createUser({ email: a.email, password: a.password, email_confirm: true, user_metadata: { full_name: `MFA ${spec.run_tag}` } });
      if (error || !data.user) throw new Error(`createUser(${a.kind}): ${error?.message}`);
      await admin.from("profiles").update({ status: "active" }).eq("id", data.user.id);
      if (a.kind === "admin") await admin.from("profiles").update({ platform_role: "super_admin", is_primary: false }).eq("id", data.user.id);
      else await admin.from("organization_members").insert({ organization_id: DEMO_ORG, user_id: data.user.id, role: a.kind === "teacher" ? "teacher" : "owner", status: "active" });
      accounts.push({ ...a, id: data.user.id });
    }
    console.log(`mode service-key · provisioned ${accounts.length} disposable accounts`);
  } else if (SEAL_PUBLIC_KEY) {
    sealedMode = true;
    const spec = buildMfaSpec(runTag);
    accounts = spec.accounts;
    await publishSealedRequest(spec);
    await waitForOperatorProvisioning(spec);
    console.log(`mode sealed-rendezvous · fixture ${spec.run_tag} provisioned by operator`);
  } else {
    throw new Error("no SUPABASE_SERVICE_ROLE_KEY and no SEAL_PUBLIC_KEY: dispatch with seal_public_key (single-run RSA PUBLIC key) instead of skipping verification.");
  }

  const subject = byKind("subject"), adminActor = byKind("admin"), teacher = byKind("teacher"), lockSubject = byKind("lock"), uiSubject = byKind("ui");
  const s1 = await login(subject.email, subject.password);
  const adminLogin = await login(adminActor.email, adminActor.password);

  await check("DEMO guard and active MFA policy read through an authenticated super-admin JWT", async () => {
    assert(adminLogin.payload.role === "authenticated", "admin JWT is not an authenticated user token");
    const org = await rest(`organizations?id=eq.${DEMO_ORG}&select=id,is_demo`, adminLogin.jwt);
    assert(org.json?.[0]?.is_demo === true, "refusing to run against a non-demo organization");
    const cfg = await rest("platform_settings?key=eq.security_privileged_mfa&select=value", adminLogin.jwt);
    assert(cfg.json?.[0]?.value?.enabled === true, "security_privileged_mfa is not enabled");
    return `org is_demo=true · grace_ends_at=${cfg.json[0].value.grace_ends_at}`;
  });

  await check("GoTrue issues a genuine `authenticated` AAL1 user JWT", async () => {
    assert(s1.payload.role === "authenticated" && s1.payload.aal === "aal1", JSON.stringify({ role: s1.payload.role, aal: s1.payload.aal }));
    return `role=authenticated · aal=aal1`;
  });

  await check("newly promoted privileged owner gets NO grace window (enrolment required immediately)", async () => {
    const st = await rpc("security_my_mfa_status", s1.jwt);
    const d = st.json;
    assert(d.is_privileged && d.enrollment_required && !d.in_grace && !d.mfa_satisfied, JSON.stringify(d));
    return `is_privileged=true · in_grace=false · action=${d.action}`;
  });

  await check("PostgREST RLS blocks a privileged AAL1 write (0 rows, read-back unchanged)", async () => {
    const probe = await profileWriteProbe(s1.jwt, subject.id, `BLOCKED-${Date.now()}`);
    assert(probe.rows === 0 && !probe.applied, `AAL1 write was not blocked: ${JSON.stringify(probe)}`);
    return `HTTP ${probe.http} with 0 affected rows under the real authenticated role (no BYPASSRLS)`;
  });

  await check("privileged SECURITY DEFINER RPC refuses AAL1 with SQLSTATE 42501 mfa_required", async () => {
    const reply = await rpc("access_save_role", adminLogin.jwt, { p_slug: "e2e_role", p_name: "E2E", p_description: null, p_organization_id: null, p_active: true, p_permission_keys: [], p_create: true });
    assert(reply.json?.code === "42501" && /mfa_required/.test(reply.json?.message ?? ""), JSON.stringify(reply.json));
    return `HTTP ${reply.status} · 42501 mfa_required`;
  });

  await check("anonymous and cross-user RPC surfaces stay closed", async () => {
    const anon = await rpc("security_my_mfa_status", ANON_KEY);
    assert(anon.status === 401 || anon.status === 403, `anon my_mfa_status answered ${anon.status}`);
    const cross = await rpc("security_mfa_status", s1.jwt, { p_user: PRIMARY_SA_ID, p_aal: "aal1" });
    assert(cross.status === 401 || cross.status === 403, `authenticated caller read arbitrary status: ${cross.status}`);
    return `anon=${anon.status} · service-role-only status RPC=${cross.status}`;
  });

  await check("ordinary teacher at AAL1 still writes through the same RESTRICTIVE policies", async () => {
    const t = await login(teacher.email, teacher.password);
    const probe = await profileWriteProbe(t.jwt, teacher.id, `TEACHER-${Date.now()}`);
    assert(probe.rows === 1 && probe.applied, `ordinary teacher was impacted: ${JSON.stringify(probe)}`);
    return `1 row updated at aal1 — zero impact on non-privileged accounts`;
  });

  const s1Enrolled = await enrollAndVerify(s1.client, "E2E subject #1");
  await check("TOTP enrolment upgrades to AAL2 and the SAME PostgREST write now succeeds", async () => {
    const probe = await profileWriteProbe(s1Enrolled.jwt, subject.id, `AAL2-${Date.now()}`);
    assert(probe.rows === 1 && probe.applied, `AAL2 write failed: ${JSON.stringify(probe)}`);
    const st = await rpc("security_my_mfa_status", s1Enrolled.jwt);
    assert(st.json?.mfa_satisfied === true && st.json?.current_aal === "aal2", JSON.stringify(st.json));
    return `1 row updated with aal=aal2 · mfa_satisfied=true`;
  });

  let subjectCodes = [];
  await check("recovery-code generation requires AAL2 and returns 10 single-use codes", async () => {
    const fresh = await login(subject.email, subject.password);
    const low = await rpc("security_generate_mfa_recovery_codes", fresh.jwt);
    assert(low.json?.code === "42501" && /aal2_required/.test(low.json?.message ?? ""), `aal1 rotation: ${JSON.stringify(low.json)}`);
    const ok = await rpc("security_generate_mfa_recovery_codes", s1Enrolled.jwt);
    subjectCodes = ok.json?.codes ?? [];
    assert(subjectCodes.length === 10 && subjectCodes.every((c) => /^[A-Z0-9]{5}(-[A-Z0-9]{5}){3}$/.test(c)), `codes shape invalid (count=${subjectCodes.length})`);
    return `aal1 refused 42501 · aal2 issued 10 well-formed codes`;
  });

  const s2 = await login(subject.email, subject.password);
  await check("after re-login, existing TOTP requires an immediate challenge (grace does NOT apply)", async () => {
    const st = await rpc("security_my_mfa_status", s2.jwt);
    assert(st.json?.action === "challenge" && st.json?.aal2_required === true, JSON.stringify(st.json));
    const blocked = await profileWriteProbe(s2.jwt, subject.id, `RELOGIN-BLOCKED-${Date.now()}`);
    assert(blocked.rows === 0 && !blocked.applied, "AAL1 re-login could still write");
    const { data: ch } = await s2.client.auth.mfa.challenge({ factorId: s1Enrolled.factorId });
    const { error } = await s2.client.auth.mfa.verify({ factorId: s1Enrolled.factorId, challengeId: ch.id, code: totp(s1Enrolled.secret) });
    assert(!error, `challenge verify: ${error?.message}`);
    const { data: sess } = await s2.client.auth.getSession();
    const open = await profileWriteProbe(sess.session.access_token, subject.id, `RELOGIN-AAL2-${Date.now()}`);
    assert(open.rows === 1 && open.applied, "post-challenge write failed");
    return `aal1 blocked → TOTP challenge → aal2 write accepted`;
  });

  const goodCode = subjectCodes[0];
  await check("recovery failures COMMIT their counter; a valid code resets factors and forfeits grace", async () => {
    const bad1 = await rpc("security_recover_mfa_with_code", s2.jwt, { p_code: "AAAAA-BBBBB-CCCCC-DDDDD" });
    const bad2 = await rpc("security_recover_mfa_with_code", s2.jwt, { p_code: "AAAAA-BBBBB-CCCCC-DDDDD" });
    assert(bad1.json?.attempts_remaining === 4 && bad2.json?.attempts_remaining === 3, `counter not persisted: ${bad1.json?.attempts_remaining} → ${bad2.json?.attempts_remaining}`);
    const ok = await rpc("security_recover_mfa_with_code", s2.jwt, { p_code: goodCode });
    assert(ok.json?.reset === true && ok.json?.action === "enroll" && ok.json?.codes_remaining === 9, JSON.stringify(ok.json));
    const after = await rpc("security_my_mfa_status", s2.jwt);
    assert(!after.json.has_verified_totp && after.json.enrollment_required && !after.json.in_grace, JSON.stringify(after.json));
    return `4 → 3 attempts persisted · reset=true · factor removed · grace forfeited · 9 codes left`;
  });

  let reenrolledSubject = null;
  let adminAal2Session = null;
  await check("a consumed recovery code can NEVER be replayed after re-enrolment", async () => {
    const s3 = await login(subject.email, subject.password);
    reenrolledSubject = await enrollAndVerify(s3.client, "E2E subject #2");
    const replay = await rpc("security_recover_mfa_with_code", s3.jwt, { p_code: goodCode });
    assert(replay.json?.reset === false && replay.json?.error === "invalid_or_used_recovery_code", JSON.stringify(replay.json));
    return `replayed code refused uniformly (invalid_or_used_recovery_code)`;
  });

  await check("machine-agent delegation is refused without TOTP and allowed once TOTP is verified", async () => {
    const lockLogin = await login(lockSubject.email, lockSubject.password);
    const without = await rpc("security_my_mfa_status", lockLogin.jwt);
    assert(without.json.delegation_allowed === false, JSON.stringify(without.json));
    const withTotp = await rpc("security_my_mfa_status", reenrolledSubject.jwt);
    assert(withTotp.json.delegation_allowed === true, JSON.stringify(withTotp.json));
    return `delegation_allowed: false → true after verified TOTP`;
  });

  // ── Live Storage allowlists + PostgREST append-only surface ───────────────
  // Positive uploads use RLS-valid prefixes (payment-proofs: <uid>/…, verified
  // by proofs_insert; student-imports: <DEMO org>/… with org_has_storage=true),
  // so a refusal on the SAME prefix can only come from the bucket MIME/size
  // allowlist, never from RLS. Storage checks MIME/size before insert.
  // Browser-faithful upload: supabase-js storage.upload() always sends
  // multipart/form-data, which is what makes storage-api populate
  // metadata.size required by public.enforce_org_storage_quota(). A raw
  // binary body omits it and is rejected (P0001) — NOT a product bug.
  const storageUpload = async (bucket, path, jwt, { filename, mime, body }) => {
    const form = new FormData();
    form.append("cacheControl", "3600");
    form.append("", new Blob([body], { type: mime }), filename);
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`, {
      method: "POST",
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${jwt}`, "x-upsert": "false" },
      body: form,
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, json };
  };
  const storageDelete = async (bucket, path, jwt) => {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}/${path}`, {
      method: "DELETE", headers: { apikey: ANON_KEY, Authorization: `Bearer ${jwt}` },
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  // storage-api wraps a PostgREST RLS refusal in an HTTP 400 whose JSON body
  // carries statusCode "403" + "row-level security", whereas the bucket MIME
  // gate answers HTTP 400 + "mime type ... is not supported" BEFORE RLS. On an
  // identical foreign prefix this cleanly separates the two enforcement layers.
  const isRlsRefusal = (r) => String(r.json?.statusCode) === "403" && /row-level security/i.test(r.json?.message ?? "");
  const isMimeRefusal = (r) => r.status === 400 && /mime type/i.test(r.json?.message ?? "");

  await check("live Storage: payment-proofs lets an allowed PNG reach RLS (row-level security refusal) but blocks GIF/SVG at the MIME gate and >10 MiB before any write", async () => {
    const jwt = reenrolledSubject.jwt; // owner DEMO at AAL2, pre-reset
    const stamp = `${runTag}-${Date.now()}`;
    const foreign = `00000000-0000-4000-8000-000000000099/mfa-probe-${stamp}`;
    const png = await storageUpload("payment-proofs", `${foreign}.png`, jwt, { filename: "probe.png", mime: "image/png", body: PNG_1PX });
    assert(isRlsRefusal(png), `allowed PNG must pass the MIME gate and be stopped by RLS, got ${png.status} ${JSON.stringify(png.json)}`);
    const gif = await storageUpload("payment-proofs", `${foreign}.gif`, jwt, { filename: "probe.gif", mime: "image/gif", body: Buffer.from("GIF89a\u0001\u0000\u0001\u0000\u0000\u0000\u0000;", "binary") });
    assert(isMimeRefusal(gif), `GIF on the SAME prefix must be refused by the MIME gate, got ${gif.status} ${JSON.stringify(gif.json)}`);
    const svg = await storageUpload("payment-proofs", `${foreign}.svg`, jwt, { filename: "probe.svg", mime: "image/svg+xml", body: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>') });
    assert(isMimeRefusal(svg), `active SVG must be refused by the MIME gate, got ${svg.status} ${JSON.stringify(svg.json)}`);
    const big = Buffer.concat([PNG_1PX, Buffer.alloc(11 * 1024 * 1024, 0)]);
    const tooBig = await storageUpload("payment-proofs", `${subject.id}/mfa-probe-${stamp}-big.png`, jwt, { filename: "big.png", mime: "image/png", body: big });
    assert((tooBig.status === 400 || tooBig.status === 413) && /maximum allowed size|too large/i.test(tooBig.json?.message ?? ""), `11 MiB PNG must hit the 10 MiB ceiling, got ${tooBig.status} ${JSON.stringify(tooBig.json)}`);
    return `multipart PNG → RLS refusal ("${png.json.message}") vs GIF/SVG → MIME refusal ("${gif.json.message}") on identical prefix · 11 MiB own-prefix → ${tooBig.status} ${tooBig.json?.message} · zero object written`;
  });

  await check("live Storage: student-imports accepts a multipart CSV privately, rejects active HTML MIME and >10 MiB, and is deletable by the org manager", async () => {
    const jwt = reenrolledSubject.jwt;
    const stamp = `${runTag}-${Date.now()}`;
    const okPath = `${DEMO_ORG}/${runTag}/mfa-probe-${stamp}.csv`;
    const ok = await storageUpload("student-imports", okPath, jwt, { filename: "register.csv", mime: "text/csv", body: Buffer.from("external_id,full_name\nMFA-PROBE-1,Probe Student\n") });
    assert(ok.status === 200, `valid multipart CSV must upload exactly as StudentImportWizard does, got ${ok.status} ${JSON.stringify(ok.json)}`);
    const anonRead = await fetch(`${SUPABASE_URL}/storage/v1/object/public/student-imports/${okPath}`);
    await anonRead.arrayBuffer().catch(() => null);
    assert([400, 403, 404].includes(anonRead.status), `private student-imports object became publicly readable: HTTP ${anonRead.status}`);
    const html = await storageUpload("student-imports", `${DEMO_ORG}/${runTag}/mfa-probe-${stamp}.html`, jwt, { filename: "payload.html", mime: "text/html", body: Buffer.from("<script>alert(1)</script>") });
    assert(isMimeRefusal(html), `HTML must be refused by the student-imports allowlist, got ${html.status} ${JSON.stringify(html.json)}`);
    const tooBig = await storageUpload("student-imports", `${DEMO_ORG}/${runTag}/mfa-probe-${stamp}-big.csv`, jwt, { filename: "big.csv", mime: "text/csv", body: Buffer.alloc(11 * 1024 * 1024, 0x20) });
    assert((tooBig.status === 400 || tooBig.status === 413) && /maximum allowed size|too large/i.test(tooBig.json?.message ?? ""), `11 MiB CSV must be refused, got ${tooBig.status} ${JSON.stringify(tooBig.json)}`);
    const del = await storageDelete("student-imports", okPath, jwt);
    assert(del.status === 200, `org manager cleanup failed: ${del.status} ${JSON.stringify(del.json)}`);
    return `multipart CSV 200 (quota trigger satisfied) · anonymous read ${anonRead.status} (private) · HTML MIME refused · 11 MiB ${tooBig.status} · cleanup DELETE ${del.status}`;
  });

  await check("5 failed codes lock recovery for 15 minutes; even the CORRECT code is refused without extending the lock", async () => {
    const l = await login(lockSubject.email, lockSubject.password);
    await enrollAndVerify(l.client, "E2E lock");
    const { data: gen, error: genErr } = await l.client.rpc("security_generate_mfa_recovery_codes");
    assert(!genErr && gen?.codes?.length === 10, `lock code generation: ${genErr?.message}`);
    const realCode = gen.codes[0];
    const l1 = await login(lockSubject.email, lockSubject.password);
    let last = null;
    for (let i = 0; i < 5; i += 1) last = (await rpc("security_recover_mfa_with_code", l1.jwt, { p_code: "ZZZZZ-YYYYY-XXXXX-WWWWW" })).json;
    // Contract (migration 20261213120000, lines 418–454): the 5th failure sets
    // locked_until and returns the uniform invalid-code error (no oracle for
    // attackers); every SUBSEQUENT attempt — even a valid code — gets
    // recovery_locked without ever extending locked_until (anti-DoS).
    assert(last?.error === "invalid_or_used_recovery_code" && last?.attempts_remaining === 0 && last?.locked_until, JSON.stringify(last));
    const sixth = (await rpc("security_recover_mfa_with_code", l1.jwt, { p_code: "ZZZZZ-YYYYY-XXXXX-WWWWW" })).json;
    assert(sixth?.error === "recovery_locked" && sixth.locked_until === last.locked_until, JSON.stringify(sixth));
    const correctWhileLocked = (await rpc("security_recover_mfa_with_code", l1.jwt, { p_code: realCode })).json;
    assert(correctWhileLocked?.error === "recovery_locked" && correctWhileLocked.locked_until === last.locked_until, JSON.stringify(correctWhileLocked));
    return `5th failure sets locked_until (attempts=0) → 6th + valid code → recovery_locked · locked_until unchanged (anti-DoS)`;
  });

  await check("admin reset enforces AAL2, primary-SA and non-SA guards, then revokes sessions AND live AAL2 tokens", async () => {
    const low = await adminLogin.client.rpc("security_admin_reset_mfa", { p_target: subject.id, p_reason: "Documented E2E recovery rehearsal" });
    assert(/aal2_required/.test(low.error?.message ?? ""), `AAL1 reset: ${low.error?.message}`);
    adminAal2Session = await enrollAndVerify(adminLogin.client, "E2E admin actor");

    const primary = await adminLogin.client.rpc("security_admin_reset_mfa", { p_target: PRIMARY_SA_ID, p_reason: "Documented E2E recovery rehearsal" });
    assert(/Primary Super Admin/.test(primary.error?.message ?? ""), `primary guard: ${primary.error?.message}`);
    const selfNonSa = await s2.client.rpc("security_admin_reset_mfa", { p_target: subject.id, p_reason: "Documented E2E recovery rehearsal" });
    assert(/Super Admin required/.test(selfNonSa.error?.message ?? ""), `non-SA guard: ${selfNonSa.error?.message}`);
    const shortReason = await adminLogin.client.rpc("security_admin_reset_mfa", { p_target: subject.id, p_reason: "short" });
    assert(/at least 10 characters/.test(shortReason.error?.message ?? ""), `reason guard: ${shortReason.error?.message}`);

    // A STILL-SIGNED AAL2 token of the subject, captured BEFORE the reset.
    const s5 = await login(subject.email, subject.password);
    const { data: ch, error: chErr } = await s5.client.auth.mfa.challenge({ factorId: reenrolledSubject.factorId });
    if (chErr) throw new Error(`pre-reset challenge: ${chErr.message}`);
    const { error: vErr } = await s5.client.auth.mfa.verify({ factorId: reenrolledSubject.factorId, challengeId: ch.id, code: totp(reenrolledSubject.secret) });
    if (vErr) throw new Error(`pre-reset verify: ${vErr.message}`);
    const preResetJwt = (await s5.client.auth.getSession()).data.session.access_token;
    assert(jwtPayload(preResetJwt).aal === "aal2", "pre-reset token is not aal2");

    const reset = await adminLogin.client.rpc("security_admin_reset_mfa", { p_target: subject.id, p_reason: "Documented E2E recovery rehearsal" });
    assert(reset.data?.reset === true && !reset.error, `reset failed: ${reset.error?.message ?? JSON.stringify(reset.data)}`);

    const stale = await profileWriteProbe(preResetJwt, subject.id, `STALE-AAL2-${Date.now()}`);
    assert(stale.rows === 0 && !stale.applied, "a pre-reset AAL2 JWT could still write after admin reset!");
    // Read the critical audit row through the super-admin's own AAL2 JWT.
    const audit = await rest(`audit_logs?action=eq.security.mfa_admin_reset&entity_id=eq.${subject.id}&select=id&limit=1`, adminAal2Session.jwt);
    assert(Array.isArray(audit.json) && audit.json.length >= 1, `no admin-reset audit row visible to super_admin: ${JSON.stringify(audit.json)}`);
    const { data: refreshed, error: refreshErr } = await s5.client.auth.refreshSession();
    assert(refreshErr || !refreshed.session, "refresh token survived admin reset");
    return `all 4 guards enforced · reset=true · pre-reset AAL2 JWT writes 0 rows · refresh revoked · critical audit read via AAL2 JWT`;
  });

  await check("PostgREST audit_logs is append-only for an authenticated AAL2 super-admin (PATCH/DELETE refused, row intact)", async () => {
    const jwt = adminAal2Session.jwt;
    const sel = `audit_logs?action=eq.security.mfa_admin_reset&entity_id=eq.${subject.id}&select=id,actor_id,organization_id,action,entity,entity_id,metadata,created_at&limit=1`;
    const before = await rest(sel, jwt);
    assert(before.status === 200 && before.json?.length === 1, `baseline audit read failed: ${before.status} ${JSON.stringify(before.json)}`);
    const row = before.json[0];
    const patch = await rest(`audit_logs?id=eq.${row.id}`, jwt, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ action: "tampered.via_postgrest", metadata: { tampered: true } }),
    });
    const patchChanged = patch.status === 200 && Array.isArray(patch.json) && patch.json.length > 0;
    assert(!patchChanged && patch.status !== 204, `PostgREST PATCH appeared to succeed: ${patch.status} ${JSON.stringify(patch.json)}`);
    const del = await rest(`audit_logs?id=eq.${row.id}`, jwt, { method: "DELETE", headers: { Prefer: "return=representation" } });
    const delChanged = del.status === 200 && Array.isArray(del.json) && del.json.length > 0;
    assert(!delChanged && del.status !== 204, `PostgREST DELETE appeared to succeed: ${del.status} ${JSON.stringify(del.json)}`);
    const after = await rest(sel, jwt);
    assert(after.status === 200 && after.json?.length === 1, "audit row disappeared");
    assert(JSON.stringify(after.json[0]) === JSON.stringify(row), "audit row content changed after PATCH/DELETE attempts");
    return `PATCH ${patch.status} (${patch.json?.code ?? "0 rows"}) · DELETE ${del.status} (${del.json?.code ?? "0 rows"}) · row bit-for-bit unchanged`;
  });

  // ── Layer B: real Chromium on the public deployment ──────────────────────
  if (process.env.SKIP_BROWSER !== "1") {
    const { chromium } = await import("playwright");
    browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
    const ctx = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(45_000);

    const uiLogin = async (p, account) => {
      // Run 49077104486 flaked on the 4th rapid Chromium login of the same
      // account with a blind 60s waitForURL. Observe the real GoTrue response,
      // back off on 429 rate-limiting, retry briefly on transient slowness and
      // always fail with an actionable diagnosis instead of a bare timeout.
      let lastDiag = "no attempt ran";
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        let tokenStatus = null;
        const onResp = (r) => { if (r.url().includes("/auth/v1/token")) tokenStatus = r.status(); };
        p.on("response", onResp);
        try {
          await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
          await p.locator('input[name="email"]').fill(account.email);
          await p.locator('input[name="password"]').fill(account.password);
          await p.locator('button[type="submit"]').first().click();
          try {
            await p.waitForURL((u) => u.origin === new URL(BASE).origin && !u.pathname.startsWith("/login"), { timeout: 25_000 });
            return;
          } catch {
            const formText = (await p.locator("form").first().innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 220);
            lastDiag = `attempt ${attempt}: url=${p.url()} tokenStatus=${tokenStatus} form="${formText}"`;
            if (tokenStatus === 429 || /too many|temporarily unavailable/i.test(formText)) {
              await p.waitForTimeout(attempt * 20_000);
            } else if (attempt < 3) {
              await p.waitForTimeout(5_000);
            }
          }
        } finally {
          p.off("response", onResp);
        }
      }
      throw new Error(`uiLogin(${account.kind}) failed after retries — ${lastDiag}`);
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
      for (let attempt = 0; attempt < 3; attempt += 1) {
        await page.getByTestId("mfa-enroll-code").fill(totp(secret));
        await page.getByTestId("mfa-enroll-verify").click();
        const done = await page.getByTestId("mfa-recovery-codes").waitFor({ timeout: 12_000 }).then(() => true).catch(() => false);
        if (done) break;
        if (attempt === 2) throw new Error("UI enrolment did not reach the recovery-code sheet after 3 time steps");
      }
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
      assert(!p2.url().startsWith("about:"), "uiLogin returned without navigating");
      // Accept BOTH routing paths: LoginForm's client-side AAL probe redirects
      // straight to ?mode=challenge, while its documented fail-closed fallback
      // goes via /auth/resolve (requireUser → buildMfaUrl("challenge")), which
      // can briefly land on ?e=mfa_unavailable under load before re-checking.
      await p2.waitForURL(/\/settings\/security/, { timeout: 60_000 }).catch((e) => {
        throw new Error(`challenge redirect never reached /settings/security (stuck at ${p2.url()}): ${e.message}`);
      });
      await p2.getByTestId("mfa-challenge-code").waitFor({ state: "visible", timeout: 45_000 }).catch((e) => {
        throw new Error(`challenge screen not visible at ${p2.url()}: ${e.message}`);
      });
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
      await p3.waitForURL(/\/settings\/security/, { timeout: 60_000 });
      await p3.getByTestId("mfa-challenge-code").waitFor({ state: "visible", timeout: 45_000 });
      const post = (code) => p3.request.post(`${BASE}/api/security/mfa/recover`, { data: { code }, headers: { Origin: BASE, "Content-Type": "application/json" } });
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
  if (admin) await teardownServiceKey();
  else if (sealedMode) {
    line("fixture teardown leaves zero synthetic residue", "SKIP", "sealed-rendezvous: operator applies teardown-sql + residue-sql and publishes total_residue=0");
    console.log("MFA-RENDEZVOUS-COMPLETE — operator: teardown-sql + residue-sql for the sealed fixture");
  }
}

const passed = results.filter((r) => r.status === "PASS").length;
console.log(`\nMFA-E2E SUMMARY: ${passed} PASS / ${failed} FAIL / ${results.filter((r) => r.status === "SKIP").length} SKIP`);
process.exit(failed === 0 ? 0 : 1);
