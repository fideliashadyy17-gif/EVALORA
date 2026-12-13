#!/usr/bin/env node
/**
 * question-media-probe.mjs — dedicated LIVE HTTPS acceptance probe for the
 * `question-media` bucket, using REAL GoTrue user JWTs and browser-faithful
 * multipart/form-data uploads (never a service-role key, never BYPASSRLS).
 *
 * It does NOT touch MFA, LiveKit, RLS policies, bucket settings or any real
 * user's data. Three disposable `@question-media-probe.invalid` accounts are
 * provisioned inside the DEMO organisation only; the only bytes ever written
 * are tiny 1×1 synthetic PNGs under deterministic `<DEMO org>/<run_tag>` keys
 * (main object + opaque-key hygiene object), ALL removed by teardown-sql.
 * In rendezvous mode the runner also waits for that teardown and proves it
 * over HTTPS (keys unservable + accounts closed) before reporting FINAL PASS.
 *
 * Operator workflow (no Supabase secret required in the shell):
 *   node scripts/acceptance/question-media-probe.mjs spec [foreignOrgId] > /tmp/qm-spec.json
 *   node scripts/acceptance/question-media-probe.mjs provision-sql < /tmp/qm-spec.json   -- apply in ONE transaction
 *   node scripts/acceptance/question-media-probe.mjs run /tmp/qm-spec.json
 *   node scripts/acceptance/question-media-probe.mjs teardown-sql < /tmp/qm-spec.json    -- apply in ONE transaction
 *   node scripts/acceptance/question-media-probe.mjs verify-cleanup /tmp/qm-spec.json
 *   shred -u /tmp/qm-spec.json
 *
 * Security model verified (live configuration, 2026-12-13):
 *   bucket: public=true (intentional public read of question illustrations),
 *           file_size_limit=5 MiB, allowed_mime_types=png/jpeg/webp/gif;
 *   INSERT: media_insert → org-UUID prefix + can_create_content(org)
 *           (+ RESTRICTIVE entitlement_tenant_storage_insert and the
 *           enforce_org_storage_quota trigger);
 *   SELECT: media_read → anon + authenticated (public bucket, by design);
 *   UPDATE/DELETE: NO permissive client policy → clients cannot overwrite or
 *           delete question media; operator SQL performs the final teardown.
 */

import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { discoverPublicSupabaseConfig } from "./public-supabase-config.mjs";
import { RENDEZVOUS_MARKER, extractSealed, openJson, sealJson } from "./live-proctoring-fixture.mjs";

export const DEMO_ORG = "de000000-0000-4000-8000-000000000001";
export const BUCKET = "question-media";
export const PROBE_EMAIL_DOMAIN = "@question-media-probe.invalid";
const BASE = (process.env.BASE_URL ?? "https://evalora-edu.online").replace(/\/$/, "");
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAG_RE = /^qm-[a-z0-9-]{4,64}$/;

// ── Spec + transactional SQL ────────────────────────────────────────────────
export function buildQuestionMediaSpec(foreignOrgId = null, requestedRunTag = null) {
  if (foreignOrgId !== null && !UUID_RE.test(foreignOrgId)) throw new Error("foreignOrgId must be a UUID");
  const runTag = requestedRunTag ?? `qm-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
  if (!TAG_RE.test(runTag)) throw new Error("invalid run tag");
  const account = (kind) => ({
    kind, id: randomUUID(),
    email: `${runTag}-${kind}${PROBE_EMAIL_DOMAIN}`,
    password: `${randomBytes(24).toString("base64url")}a1!`,
  });
  return {
    version: 1, run_tag: runTag, org_id: DEMO_ORG, foreign_org_id: foreignOrgId,
    created_at: new Date().toISOString(),
    accounts: [account("teacher"), account("student"), account("outsider")],
    object_path: `${DEMO_ORG}/${runTag}/probe.png`,
    // Deterministic opaque-key hygiene probe (see check "intra-prefix '..'").
    shadow_object_path: `${DEMO_ORG}/${runTag}/../${runTag}-shadow.png`,
    shadow_normalised_path: `${DEMO_ORG}/${runTag}-shadow.png`,
  };
}

export function validateQuestionMediaSpec(spec) {
  if (!spec || spec.version !== 1) throw new Error("unsupported spec");
  if (spec.org_id !== DEMO_ORG) throw new Error("probe is confined to the DEMO organisation");
  if (!TAG_RE.test(spec.run_tag ?? "")) throw new Error("invalid run_tag");
  if (!Array.isArray(spec.accounts) || spec.accounts.length !== 3) throw new Error("expected exactly 3 accounts");
  const kinds = spec.accounts.map((a) => a.kind).sort().join(",");
  if (kinds !== "outsider,student,teacher") throw new Error("expected teacher, student and outsider accounts");
  const ids = new Set();
  for (const a of spec.accounts) {
    if (!UUID_RE.test(a.id ?? "") || ids.has(a.id)) throw new Error("invalid or duplicate account id");
    ids.add(a.id);
    if (!String(a.email).endsWith(PROBE_EMAIL_DOMAIN) || !String(a.email).startsWith(`${spec.run_tag}-`)) {
      throw new Error("account email is not a synthetic probe address for this run");
    }
    if (String(a.password ?? "").length < 16) throw new Error("weak probe password");
  }
  if (spec.foreign_org_id !== null && spec.foreign_org_id !== undefined) {
    if (!UUID_RE.test(spec.foreign_org_id) || spec.foreign_org_id === DEMO_ORG) throw new Error("invalid foreign_org_id");
  }
  if (spec.object_path !== `${DEMO_ORG}/${spec.run_tag}/probe.png`) throw new Error("unexpected object_path");
  if (spec.shadow_object_path !== `${DEMO_ORG}/${spec.run_tag}/../${spec.run_tag}-shadow.png`) throw new Error("unexpected shadow_object_path");
  if (spec.shadow_normalised_path !== `${DEMO_ORG}/${spec.run_tag}-shadow.png`) throw new Error("unexpected shadow_normalised_path");
  return spec;
}

const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
const u = (v) => { if (!UUID_RE.test(String(v))) throw new Error(`not a UUID: ${v}`); return q(v); };
const inList = (ids) => ids.map(u).join(", ");

export function questionMediaProvisionSql(rawSpec) {
  const spec = validateQuestionMediaSpec(rawSpec);
  const ids = spec.accounts.map((a) => a.id);
  const users = spec.accounts.map((a) => `  (${u(a.id)}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${q(a.email)}, crypt(${q(a.password)}, gen_salt('bf', 10)), now(), '', '', '', '', '{"provider":"email","providers":["email"]}'::jsonb, ${q(JSON.stringify({ full_name: `QUESTION MEDIA PROBE ${spec.run_tag}` }))}::jsonb, now(), now())`).join(",\n");
  const identities = spec.accounts.map((a) => `  (gen_random_uuid(), ${u(a.id)}, ${u(a.id)}, 'email', '{"sub":"${a.id}","email":"${a.email}","email_verified":true,"phone_verified":false}'::jsonb, now(), now(), now())`).join(",\n");
  const members = spec.accounts.filter((a) => a.kind !== "outsider")
    .map((a) => `  (${u(spec.org_id)}, ${u(a.id)}, '${a.kind === "teacher" ? "teacher" : "student"}', 'active')`).join(",\n");
  return `-- EVALORA synthetic question-media probe fixture · ${spec.run_tag}
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = ${u(spec.org_id)} AND is_demo = true) THEN
    RAISE EXCEPTION 'refusing to provision question-media probe: organisation is not is_demo';
  END IF;
  IF NOT public.org_has_storage(${u(spec.org_id)}) THEN
    RAISE EXCEPTION 'DEMO organisation does not have storage enabled';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE id IN (${inList(ids)})) THEN
    RAISE EXCEPTION 'question-media probe fixture id collision for ${spec.run_tag}';
  END IF;
END $$;

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, confirmation_token, recovery_token, email_change, email_change_token_new, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
${users};

INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
VALUES
${identities};

UPDATE public.profiles SET status = 'active' WHERE id IN (${inList(ids)});

INSERT INTO public.organization_members (organization_id, user_id, role, status)
VALUES
${members};

COMMIT;

SELECT jsonb_build_object(
  'run_tag', ${q(spec.run_tag)},
  'auth_users', (SELECT count(*) FROM auth.users WHERE id IN (${inList(ids)})),
  'identities', (SELECT count(*) FROM auth.identities WHERE user_id IN (${inList(ids)})),
  'active_profiles', (SELECT count(*) FROM public.profiles WHERE id IN (${inList(ids)}) AND status = 'active'),
  'memberships', (SELECT count(*) FROM public.organization_members WHERE user_id IN (${inList(ids)}))
) AS provisioned;
`;
}

export function questionMediaResidueSql(rawSpec) {
  const spec = validateQuestionMediaSpec(rawSpec);
  const ids = spec.accounts.map((a) => a.id);
  const list = inList(ids);
  const tables = [
    ["public.profiles", "id"], ["public.organization_members", "user_id"],
    ["auth.users", "id"], ["auth.identities", "user_id"], ["auth.sessions", "user_id"],
  ];
  const sum = tables.map(([t, c]) => `(SELECT count(*) FROM ${t} WHERE ${c} IN (${list}))`).join(" + ");
  // The shadow key lives at "<org>/<tag>/../<tag>-shadow.png": it matches the
  // '<org>/<tag>%' prefix, so no like-pattern escape is possible.
  return `SELECT (${sum}) AS account_residue,
  (SELECT count(*) FROM auth.users WHERE email LIKE '%${PROBE_EMAIL_DOMAIN}') AS global_probe_users,
  (SELECT count(*) FROM storage.objects WHERE bucket_id = '${BUCKET}' AND name LIKE '${spec.org_id}/${spec.run_tag}%') AS probe_objects,
  (SELECT count(*) FROM storage.objects WHERE bucket_id = '${BUCKET}' AND name LIKE '${spec.org_id}/${spec.run_tag}%')
    + (SELECT count(*) FROM auth.users WHERE email LIKE '%${PROBE_EMAIL_DOMAIN}')
    + (${sum}) AS total_residue;`;
}

export function questionMediaTeardownSql(rawSpec) {
  const spec = validateQuestionMediaSpec(rawSpec);
  const ids = spec.accounts.map((a) => a.id);
  const list = inList(ids);
  return `-- FK-safe question-media probe teardown · ${spec.run_tag}
BEGIN;

-- Supabase's stock storage.protect_delete() trigger blocks accidental direct
-- SQL deletes. Its INTENDED administrative escape hatch is this transaction-
-- scoped setting (SET LOCAL only; no global setting change and no trigger
-- tampering of any kind). Removing the storage.objects row removes the object at
-- ORIGIN (every origin read resolves the row first) and frees the quota. A public
-- bucket's CDN edge cache is NOT invalidated by a SQL delete; the runner proves
-- origin removal with a cache-busted request and reports any stale edge HIT honestly.
SET LOCAL storage.allow_delete_query = 'true';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users WHERE id IN (${list}) AND email NOT LIKE '%${PROBE_EMAIL_DOMAIN}') THEN
    RAISE EXCEPTION 'refusing teardown: a target user is not a synthetic question-media probe account';
  END IF;
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id = '${BUCKET}' AND name LIKE '${spec.org_id}/${spec.run_tag}%' AND name NOT IN (${q(spec.object_path)}, ${q(spec.shadow_object_path)})) THEN
    RAISE EXCEPTION 'unexpected extra probe objects: aborting teardown for manual review';
  END IF;
END $$;

DELETE FROM storage.objects WHERE bucket_id = '${BUCKET}' AND name IN (${q(spec.object_path)}, ${q(spec.shadow_object_path)});
DELETE FROM public.notifications WHERE user_id IN (${list});
DELETE FROM public.organization_members WHERE user_id IN (${list});
DELETE FROM public.profiles WHERE id IN (${list});
DELETE FROM auth.users WHERE id IN (${list});

COMMIT;

${questionMediaResidueSql(spec)}`;
}

// ── Live HTTPS probe ────────────────────────────────────────────────────────
const PNG_1PX = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const JPEG_1PX = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAH/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAEFAqf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/ASP/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/ASP/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAY/Al//xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/IV//2gAMAwEAAgADAAAAEP/EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQMBAT8QH//EABQRAQAAAAAAAAAAAAAAAAAAABD/2gAIAQIBAT8QH//EABQQAQAAAAAAAAAAAAAAAAAAABD/2gAIAQEAAT8QH//Z", "base64");
const GIF_1PX = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
// Minimal valid WebP (VP8L 1x1) header + payload — only the MIME gate is
// exercised (the object is stopped by RLS before any decode).
const WEBP_1PX = Buffer.concat([Buffer.from("RIFF", "ascii"), Buffer.alloc(4), Buffer.from("WEBPVP8L", "ascii"), Buffer.from([0x0b, 0, 0, 0, 0x2f, 0, 0, 0, 0x10, 0x07, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe, 0x07, 0, 0])]);
WEBP_1PX.writeUInt32LE(WEBP_1PX.length - 8, 4);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Transmit dot segments WITHOUT letting the WHATWG URL parser normalise them
 * away on the client: literal "/../" or "/./" in a fetch() URL would collapse
 * before leaving the process, turning a hostile-key test into a false PASS
 * (or worse, writing the normalised key). Encoding the following slash keeps
 * the path intact on the wire; storage-api decodes it into the object name.
 */
export const urlKey = (key) => key.replace(/\.\.\//g, "..%2f").replace(/(^|\/)\.\//g, "$1.%2f");

export async function runQuestionMediaProbe(spec, { base = BASE, log = console.log, publicConfig = null } = {}) {
  validateQuestionMediaSpec(spec);
  let SUPABASE_URL = (publicConfig?.url ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  let ANON_KEY = publicConfig?.key ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("this probe must run with USER JWTs only — unset SUPABASE_SERVICE_ROLE_KEY");
  if (!SUPABASE_URL || !ANON_KEY) {
    const discovered = await discoverPublicSupabaseConfig({ base, log: () => {} });
    SUPABASE_URL = discovered.url; ANON_KEY = discovered.key;
  }
  const results = [];
  let failed = 0;
  async function check(name, fn) {
    try { const detail = (await fn()) ?? ""; results.push({ name, status: "PASS", detail }); log(`PASS ${name}${detail ? ` :: ${detail}` : ""}`); }
    catch (error) {
      failed += 1;
      const detail = String(error?.message ?? error).slice(0, 300);
      results.push({ name, status: "FAIL", detail });
      log(`FAIL ${name} :: ${detail}`);
    }
  }
  const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

  async function login(account) {
    let last = null;
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      const client = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
      if (!error && data.session) return { jwt: data.session.access_token, userId: data.session.user.id };
      last = error?.message ?? "no session";
      const transient = error?.status === 429 || (error?.status ?? 0) >= 500 || /fetch|network/i.test(String(last));
      if (!transient || attempt === 4) break;
      await sleep(attempt * 2000);
    }
    throw new Error(`GoTrue sign-in failed for ${account.kind}: ${last}`);
  }

  const upload = async (path, jwt, { filename, mime, body, upsert = false }) => {
    const form = new FormData();
    // Run 49088656062 lesson: question-media is a PUBLIC bucket served through
    // a CDN. Uploading a probe object with cacheControl=3600 keeps its public
    // URL answering HTTP 200 from the edge cache for up to an hour AFTER the
    // storage.objects row has been deleted, which made the HTTPS teardown
    // proof wait for cache expiry. Probe objects must be non-cacheable so the
    // teardown is observable immediately. (Real question images are immutable
    // and keep the application's normal caching behaviour.)
    form.append("cacheControl", "0");
    form.append("", new Blob([body], { type: mime }), filename);
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${urlKey(path)}`, {
      method: "POST", signal: AbortSignal.timeout(45_000),
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${jwt}`, "x-upsert": String(upsert) },
      body: form,
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const remove = async (path, jwt) => {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${urlKey(path)}`, {
      method: "DELETE", signal: AbortSignal.timeout(30_000),
      headers: { apikey: ANON_KEY, Authorization: `Bearer ${jwt}` },
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const getBytes = async (url, jwt = null) => {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000), headers: jwt ? { apikey: ANON_KEY, Authorization: `Bearer ${jwt}` } : {} });
    const buf = Buffer.from(await res.arrayBuffer());
    return { status: res.status, contentType: res.headers.get("content-type") ?? "", body: buf };
  };
  // storage-api wraps PostgREST RLS denials as HTTP 400 + statusCode "403";
  // the bucket MIME gate answers HTTP 400 + "mime type … not supported"
  // BEFORE RLS, on the identical key prefix.
  const isRlsRefusal = (r) => String(r.json?.statusCode) === "403" && /row-level security/i.test(r.json?.message ?? "");
  const isMimeRefusal = (r) => r.status === 400 && /mime type/i.test(r.json?.message ?? "");
  const refused = (r) => r.status !== 200 && r.status >= 400;

  const prefix = `${DEMO_ORG}/${spec.run_tag}`;
  const foreignPrefix = spec.foreign_org_id ?? "00000000-0000-4000-8000-000000000099";
  // Sequential logins with backoff: bursting GoTrue with parallel password
  // grants is what previously caused avoidable 429 throttling on runners.
  const sessions = [];
  for (const account of spec.accounts) { sessions.push(await login(account)); await sleep(300); }
  const [teacher, student, outsider] = sessions;
  assert(teacher.userId === spec.accounts[0].id && student.userId === spec.accounts[1].id && outsider.userId === spec.accounts[2].id, "session identity mismatch");
  log(`# ${spec.run_tag} — three real GoTrue sessions established (teacher / student member / outsider)`);

  await check("anonymous callers cannot upload (apikey only, no user session)", async () => {
    const r = await upload(`${prefix}/anon.png`, ANON_KEY, { filename: "anon.png", mime: "image/png", body: PNG_1PX });
    assert(refused(r), `anonymous upload unexpectedly returned ${r.status}`);
    return `HTTP ${r.status} ${r.json?.message ?? r.json?.error ?? ""}`;
  });

  await check("an authenticated user OUTSIDE the organisation is refused by RLS on the DEMO prefix", async () => {
    const r = await upload(`${prefix}/outsider.png`, outsider.jwt, { filename: "o.png", mime: "image/png", body: PNG_1PX });
    assert(isRlsRefusal(r), `expected RLS refusal, got ${r.status} ${JSON.stringify(r.json)}`);
    return `HTTP ${r.status} statusCode=${r.json.statusCode} (row-level security)`;
  });

  await check("an authenticated STUDENT member (no content-creation role) is refused by RLS", async () => {
    const r = await upload(`${prefix}/student.png`, student.jwt, { filename: "s.png", mime: "image/png", body: PNG_1PX });
    assert(isRlsRefusal(r), `expected RLS refusal, got ${r.status} ${JSON.stringify(r.json)}`);
    return `can_create_content=false enforced at SQL layer`;
  });

  await check("an authorized teacher cannot write into a FOREIGN tenant, a non-UUID prefix, or escape via TENANT-POSITION traversal", async () => {
    const foreign = await upload(`${foreignPrefix}/${spec.run_tag}/f.png`, teacher.jwt, { filename: "f.png", mime: "image/png", body: PNG_1PX });
    if (spec.foreign_org_id) {
      assert(isRlsRefusal(foreign), `cross-tenant write on a storage-enabled org must hit RLS, got ${foreign.status} ${JSON.stringify(foreign.json)}`);
    } else {
      assert(refused(foreign), `cross-tenant write returned ${foreign.status}`);
    }
    // The tenant boundary is foldername(name)[1]. Traversal/encoding in THAT
    // position must never resolve to an organisation the caller may write to.
    const tenantPositionAttempts = [
      `not-a-tenant/${spec.run_tag}/x.png`,
      `../${DEMO_ORG}/${spec.run_tag}/evil.png`,
      `..%2f${DEMO_ORG}/${spec.run_tag}/evil.png`,
      `%2e%2e%2f${DEMO_ORG}/${spec.run_tag}/evil.png`,
      `./${DEMO_ORG}/${spec.run_tag}/evil.png`,
    ];
    const answers = [];
    for (const key of tenantPositionAttempts) {
      const r = await upload(key, teacher.jwt, { filename: "evil.png", mime: "image/png", body: PNG_1PX });
      assert(refused(r), `tenant-position traversal/alias accepted (${key.split("/")[0]}): HTTP ${r.status}`);
      answers.push(r.status);
    }
    return `foreign org → RLS refusal · ${tenantPositionAttempts.length} tenant-position tricks refused (${answers.join("/")})`;
  });

  // Run 49087394456 finding: storage-api decodes %2f and keeps '..' as an
  // OPAQUE key segment INSIDE the caller's own authorised org prefix (RLS and
  // quota both keyed on foldername(name)[1] = own org), so this is key
  // hygiene, NOT a tenant escape. The security invariant to lock down is that
  // such a key never becomes readable under its URL-NORMALISED alias (which
  // would create object-confusion inside the bucket). Either outright refusal
  // (future hardening) or opaque-only addressing is acceptable; a served
  // normalised alias is a FAILURE. The key is deterministic and torn down.
  await check("an intra-prefix '..' key has NO URL-normalised shadow alias (opaque-key hygiene)", async () => {
    const r = await upload(spec.shadow_object_path, teacher.jwt, { filename: "shadow.png", mime: "image/png", body: PNG_1PX });
    if (refused(r)) return `intra-prefix '..' rejected outright (HTTP ${r.status}) — hardened behaviour`;
    assert(r.status === 200, `unexpected shadow upload status ${r.status}`);
    const alias = await getBytes(`${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${spec.shadow_normalised_path}`);
    assert(alias.status !== 200 || !alias.body.equals(PNG_1PX), `shadow alias ${spec.shadow_normalised_path} serves the crafted object (HTTP ${alias.status})`);
    assert([400, 404].includes(alias.status), `normalised alias answered unexpectedly: HTTP ${alias.status}`);
    return `opaque key accepted (confined to DEMO by foldername(name)[1]) · normalised alias → HTTP ${alias.status} (no object confusion)`;
  });

  await check("the MIME allowlist blocks SVG, HTML, PDF and plain text on the IDENTICAL authorised DEMO prefix", async () => {
    const cases = [
      ["image/svg+xml", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')],
      ["text/html", Buffer.from("<script>alert(1)</script>")],
      ["application/pdf", Buffer.from("%PDF-1.4\n%%EOF")],
      ["text/plain", Buffer.from("not an image")],
    ];
    for (const [mime, body] of cases) {
      const r = await upload(`${prefix}/bad-${mime.replace(/\W+/g, "_")}`, teacher.jwt, { filename: "payload", mime, body });
      assert(isMimeRefusal(r), `${mime} must be refused by the bucket MIME gate, got ${r.status} ${JSON.stringify(r.json)}`);
    }
    return `4 active/non-image types refused before RLS: ${cases.map(([m]) => m).join(", ")}`;
  });

  await check("all four declared image MIMEs (png, jpeg, webp, gif) DO pass the MIME gate", async () => {
    // Use the student JWT on the valid DEMO prefix: an allowed image reaches
    // RLS (403 row-level security), a disallowed one would stop at the MIME
    // gate. This discriminates the two layers without writing a single byte.
    const allowed = [["image/png", PNG_1PX], ["image/jpeg", JPEG_1PX], ["image/webp", WEBP_1PX], ["image/gif", GIF_1PX]];
    for (const [mime, body] of allowed) {
      const r = await upload(`${prefix}/gate-${mime.split("/")[1]}`, student.jwt, { filename: `gate.${mime.split("/")[1]}`, mime, body });
      assert(isRlsRefusal(r), `${mime} should pass the MIME gate and be stopped by RLS, got ${r.status} ${JSON.stringify(r.json)}`);
    }
    return "png/jpeg/webp/gif → all reach RLS (MIME gate open), zero bytes written";
  });

  await check("the 5 MiB bucket ceiling refuses a 6 MiB image before any write", async () => {
    const big = Buffer.concat([PNG_1PX, Buffer.alloc(6 * 1024 * 1024, 0)]);
    const r = await upload(`${prefix}/too-big.png`, teacher.jwt, { filename: "big.png", mime: "image/png", body: big });
    assert((r.status === 400 || r.status === 413) && /maximum allowed size|too large|exceeded/i.test(r.json?.message ?? ""), `6 MiB PNG must hit the 5 MiB limit, got ${r.status} ${JSON.stringify(r.json)}`);
    return `HTTP ${r.status} ${r.json.message}`;
  });

  await check("an authorized teacher uploads a valid multipart PNG end-to-end (quota trigger satisfied)", async () => {
    const r = await upload(spec.object_path, teacher.jwt, { filename: "probe.png", mime: "image/png", body: PNG_1PX });
    assert(r.status === 200, `valid upload failed: ${r.status} ${JSON.stringify(r.json)}`);
    return `HTTP 200 key=${r.json?.Key ?? r.json?.key ?? spec.object_path} (${PNG_1PX.length} bytes)`;
  });

  await check("the stored file is served byte-identically (authenticated GET and intentional public read)", async () => {
    const authed = await getBytes(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${spec.object_path}`, teacher.jwt);
    assert(authed.status === 200 && authed.body.equals(PNG_1PX), `authenticated GET ${authed.status}`);
    assert(/image\/png/.test(authed.contentType), `content-type ${authed.contentType}`);
    // question-media is a PUBLIC bucket by design (media_read for anon):
    // question illustrations embedded in papers must render anonymously.
    const pub = await getBytes(`${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${spec.object_path}`);
    assert(pub.status === 200 && pub.body.equals(PNG_1PX), `public GET ${pub.status}`);
    const missing = await getBytes(`${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${prefix}/does-not-exist.png`);
    assert([400, 404].includes(missing.status), `missing key returned ${missing.status}`);
    return `authenticated 200 (${authed.contentType}, bytes match) · public 200 by design · absent key ${missing.status}`;
  });

  await check("re-uploading the same key with upsert=false is refused and original bytes are untouched", async () => {
    const altered = Buffer.concat([PNG_1PX, Buffer.from("tampered")]);
    const r = await upload(spec.object_path, teacher.jwt, { filename: "probe.png", mime: "image/png", body: altered });
    assert(r.status === 400 || r.status === 409, `duplicate key must be refused, got ${r.status} ${JSON.stringify(r.json)}`);
    const after = await getBytes(`${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${spec.object_path}`);
    assert(after.body.equals(PNG_1PX), "duplicate attempt modified the stored object");
    return `HTTP ${r.status} (${r.json?.error ?? r.json?.message}) · bytes unchanged`;
  });

  await check("clients cannot OVERWRITE (upsert=true) or DELETE question media; only operator teardown removes it", async () => {
    const overwrite = await upload(spec.object_path, teacher.jwt, { filename: "probe.png", mime: "image/png", body: Buffer.concat([PNG_1PX, Buffer.from("x")]), upsert: true });
    assert(refused(overwrite), `client overwrite unexpectedly allowed: ${overwrite.status}`);
    const delTeacher = await remove(spec.object_path, teacher.jwt);
    const delOutsider = await remove(spec.object_path, outsider.jwt);
    assert(refused(delTeacher), `teacher DELETE unexpectedly allowed: ${delTeacher.status}`);
    assert(refused(delOutsider), `outsider DELETE unexpectedly allowed: ${delOutsider.status}`);
    const still = await getBytes(`${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${spec.object_path}`);
    assert(still.status === 200 && still.body.equals(PNG_1PX), "object vanished or changed after refused DELETE");
    return `upsert → ${overwrite.status} · teacher DELETE → ${delTeacher.status} · outsider DELETE → ${delOutsider.status} · object intact`;
  });

  const passed = results.length - failed;
  log(`\nQUESTION-MEDIA SUMMARY: ${passed} PASS / ${failed} FAIL (${results.length} checks, run ${spec.run_tag})`);
  log(`Synthetic teardown keys: ${spec.object_path} · ${spec.shadow_object_path}`);
  log("Next: apply teardown-sql (one transaction), require total_residue = 0, then run verify-cleanup.");
  return { results, passed, failed, objectPath: spec.object_path };
}

const readPublicObject = async (supabaseUrl, key, cacheBuster = null, fetchImpl = fetch) => {
  const url = `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${urlKey(key)}${cacheBuster ? `?qm-teardown=${encodeURIComponent(cacheBuster)}` : ""}`;
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(30_000), headers: { "Cache-Control": "no-cache" } });
  const body = Buffer.from(await res.arrayBuffer().catch(() => Buffer.alloc(0)));
  const cf = res.headers.get("cf-cache-status") ?? res.headers.get("x-cache") ?? "none";
  const age = res.headers.get("age") ?? "0";
  return {
    status: res.status, servesProbeBytes: res.status === 200 && body.equals(PNG_1PX),
    isProbeBytes: body.equals(PNG_1PX), edgeHit: /hit/i.test(cf) || Number(age) > 0,
    describe: `HTTP ${res.status} cf-cache-status=${cf} age=${age}s cache-control=${res.headers.get("cache-control") ?? "none"}`,
  };
};

/**
 * Full HTTPS teardown proof (no SQL, no secret).
 *
 * Runs 49088656062 + 49092086386 proved a crucial public-bucket fact: the
 * operator teardown deletes the storage.objects row in SQL (clients have no
 * DELETE right by design), which removes the object at ORIGIN immediately but
 * does NOT trigger Storage-API/CDN edge invalidation. A public URL already
 * cached by the CDN can therefore keep serving the 70-byte synthetic pixel
 * from the edge for its TTL, ignoring cacheControl=0 and request no-cache.
 *
 * The proof is therefore split honestly in two:
 *  A. ORIGIN (decisive): a unique cache-busting query string changes the CDN
 *     cache key and forces an origin fetch, which must refuse every key.
 *     cf-cache-status / age / cache-control are published as evidence.
 *  B. EDGE (observation): the canonical URL is probed once. A stale HIT of the
 *     synthetic pixel is REPORTED as a CDN-cache note (not a DB residue); a
 *     200 served by ORIGIN (MISS/no cache) contradicts phase A and FAILS.
 *  C. AUTH: all three synthetic accounts must be rejected by GoTrue.
 * Physical S3 erasure is not observable from outside and is never claimed.
 */
export async function verifyQuestionMediaCleanup(spec, { log = console.log, publicConfig = null, fetchImpl = fetch, signInImpl = null } = {}) {
  validateQuestionMediaSpec(spec);
  let SUPABASE_URL = (publicConfig?.url ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  let ANON_KEY = publicConfig?.key ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  if (!SUPABASE_URL || !ANON_KEY) {
    const discovered = await discoverPublicSupabaseConfig({ base: BASE, log: () => {} });
    SUPABASE_URL = discovered.url; ANON_KEY = discovered.key;
  }
  // Phase A — ORIGIN proof via a unique cache key for every synthetic path.
  const statuses = [];
  const originEvidence = [];
  for (const key of [spec.object_path, spec.shadow_object_path, spec.shadow_normalised_path]) {
    const r = await readPublicObject(SUPABASE_URL, key, `${spec.run_tag}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, fetchImpl);
    originEvidence.push(r.describe);
    if (r.servesProbeBytes) {
      throw new Error(r.edgeHit
        ? `CDN still serves ${key} even on a unique cache-busted URL (${r.describe}); cannot prove origin yet`
        : `ORIGIN still serves deleted key ${key} (${r.describe}) — teardown incomplete`);
    }
    if (r.status === 200) throw new Error(`unexpected HTTP 200 while checking deleted key ${key} (${r.describe})`);
    statuses.push(r.status);
  }
  log(`QUESTION-MEDIA-TEARDOWN-ORIGIN all 3 keys refused at origin: ${originEvidence.join(" | ")}`);
  // Phase B — EDGE observation on the canonical URL that was read before teardown.
  const edgeNotes = [];
  const edge = await readPublicObject(SUPABASE_URL, spec.object_path, null, fetchImpl);
  if (edge.servesProbeBytes) {
    if (!edge.edgeHit) throw new Error(`ORIGIN serves the canonical URL after origin proof (${edge.describe})`);
    edgeNotes.push(`CDN edge still serves the cached 70-byte synthetic pixel (${edge.describe}) — SQL row deletion does not purge the public CDN; origin is clean, no account/DB residue`);
    log(`QUESTION-MEDIA-CDN-NOTE ${edgeNotes[0]}`);
  } else if (edge.status === 200) {
    throw new Error(`unexpected HTTP 200 on canonical URL after teardown (${edge.describe})`);
  } else {
    edgeNotes.push(`canonical public URL unservable everywhere (${edge.describe})`);
  }
  // Phase C — GoTrue closure is checked ONCE per verification, with bounded
  // spacing and 429 backoff, so a deleted-account probe never hammers Auth.
  for (const account of spec.accounts) {
    let closed = false;
    let lastStatus = null;
    for (let attempt = 1; attempt <= 5 && !closed; attempt += 1) {
      const { data, error } = await (signInImpl
        ? signInImpl(account)
        : createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
          .auth.signInWithPassword({ email: account.email, password: account.password }));
      if (data?.session) throw new Error(`synthetic ${account.kind} account can still authenticate after teardown`);
      lastStatus = error?.status ?? null;
      if (lastStatus === 429 || (lastStatus ?? 0) >= 500) {
        await sleep(30_000);
        continue;
      }
      closed = true; // 400 invalid_credentials / 403 banned: account is gone
    }
    if (!closed) throw new Error(`GoTrue kept throttling/erroring (${lastStatus}) while confirming ${account.kind} closure`);
    await sleep(1500);
  }
  log(`PASS post-teardown HTTPS: origin refuses all 3 keys (${statuses.join("/")}, cache-busted) · ${edgeNotes[0]} · all 3 synthetic accounts rejected by GoTrue`);
  return { objectStatuses: statuses, originEvidence, edgeObservations: edgeNotes, accountsClosed: 3 };
}

// ── Sealed rendezvous (GitHub runner holds NO Supabase secret) ──────────────
export const sealQuestionMediaSpec = (publicKeyPem, spec) => sealJson(publicKeyPem, validateQuestionMediaSpec(spec));
export const openQuestionMediaSpec = (privateKeyPem, sealed) => validateQuestionMediaSpec(openJson(privateKeyPem, sealed));
export { extractSealed };

/** Public header: correlation ids ONLY — never an email, password or key. */
export function formatQuestionMediaComment({ spec, sealed, runId, commit }) {
  const wrapped = sealed.replace(/.{1,100}/g, (chunk) => `${chunk}\n`).trim();
  return [
    RENDEZVOUS_MARKER,
    "suite: question-media",
    `run_id: ${runId}`,
    `run_tag: ${spec.run_tag}`,
    `commit: ${commit}`,
    `manifest: ${JSON.stringify({ suite: "question-media", run_tag: spec.run_tag, object_path: spec.object_path, accounts: spec.accounts.map((a) => ({ kind: a.kind, id: a.id })) })}`,
    "",
    "Operator action: node scripts/acceptance/question-media-probe.mjs open <priv.pem> <comment.txt> > spec.json (0600),",
    "then provision-sql < spec.json, apply in ONE transaction; after the run, teardown-sql (require total_residue = 0) + verify-cleanup.",
    "Only ciphertext is published here; no plaintext password leaves the runner.",
    "",
    "sealed:",
    wrapped,
    "",
  ].join("\n");
}

export async function runQuestionMediaRendezvous({
  sealPublicKey, runId, commit, repository, ghToken,
  foreignOrgId = null, base = BASE, waitMs = 20 * 60_000, teardownWaitMs = 15 * 60_000, log = console.log,
}) {
  if (!/BEGIN [A-Z ]*PUBLIC KEY/.test(sealPublicKey ?? "") || /PRIVATE KEY/.test(sealPublicKey ?? "")) {
    throw new Error("seal_public_key must be a single-run RSA PUBLIC key (never private material)");
  }
  if (!runId || !commit || !repository || !ghToken) throw new Error("rendezvous requires runId, commit, repository and ghToken");
  const spec = buildQuestionMediaSpec(foreignOrgId, `qm-run-${runId}`);
  const discovered = await discoverPublicSupabaseConfig({ base, log: () => {} });
  const sealed = sealQuestionMediaSpec(sealPublicKey, spec);
  const body = formatQuestionMediaComment({ spec, sealed, runId, commit });
  const res = await fetch(`https://api.github.com/repos/${repository}/commits/${commit}/comments`, {
    method: "POST", signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${ghToken}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
  });
  if (res.status !== 201) throw new Error(`publishing the sealed rendezvous comment failed: HTTP ${res.status}`);
  const posted = await res.json();
  log(`QUESTION-MEDIA-RENDEZVOUS request published (ciphertext only, comment ${posted.id}) for ${spec.run_tag}; waiting up to ${Math.round(waitMs / 60000)} min for operator provisioning`);

  const teacher = spec.accounts.find((a) => a.kind === "teacher");
  const deadline = Date.now() + waitMs;
  let attempts = 0;
  for (;;) {
    attempts += 1;
    const client = createClient(discovered.url, discovered.key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await client.auth.signInWithPassword({ email: teacher.email, password: teacher.password });
    if (data?.session) {
      // Provisioning is a single COMMIT transaction: a live GoTrue session
      // proves users + identities + profiles + memberships all exist.
      log(`QUESTION-MEDIA-RENDEZVOUS-READY after ${attempts} probe(s); fixture ${spec.run_tag} is live`);
      break;
    }
    if (Date.now() >= deadline) throw new Error(`operator did not provision ${spec.run_tag} within ${Math.round(waitMs / 60000)} minutes`);
    await client.auth.signOut().catch(() => {});
    await sleep(error?.status === 429 ? 30_000 : 10_000);
  }
  const outcome = await runQuestionMediaProbe(spec, { base, log, publicConfig: discovered });

  // Hand the operator the full check table + exact teardown keys (no secret),
  // then PROVE the teardown over HTTPS before allowing a green verdict.
  const teardownBody = [
    `QUESTION-MEDIA-TEARDOWN-REQUEST ${spec.run_tag} (commit ${commit})`,
    "```",
    ...outcome.results.map((r) => `${r.status} ${r.name}${r.detail ? ` :: ${r.detail}` : ""}`),
    `QUESTION-MEDIA SUMMARY: ${outcome.passed} PASS / ${outcome.failed} FAIL (${outcome.results.length} checks)`,
    "```",
    "Operator: apply `teardown-sql < spec.json` in ONE transaction and require `total_residue = 0`.",
    "The runner is now verifying over HTTPS that every key is unservable and all three accounts are closed.",
    "```",
    spec.object_path,
    spec.shadow_object_path,
    "```",
  ].join("\n");
  const notice = await fetch(`https://api.github.com/repos/${repository}/commits/${commit}/comments`, {
    method: "POST", signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${ghToken}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
    body: JSON.stringify({ body: teardownBody }),
  });
  if (notice.status !== 201) throw new Error(`publishing the teardown request failed: HTTP ${notice.status}`);
  const noticeJson = await notice.json();
  log(`QUESTION-MEDIA-TEARDOWN-WAITING comment=${noticeJson.id} — apply teardown-sql now (waiting up to ${Math.round(teardownWaitMs / 60000)} min)`);

  const teardownDeadline = Date.now() + teardownWaitMs;
  for (;;) {
    try {
      const proof = await verifyQuestionMediaCleanup(spec, { log, publicConfig: discovered });
      const totalPassed = outcome.passed + 1;
      log(`\nQUESTION-MEDIA FINAL: ${totalPassed} PASS / ${outcome.failed} FAIL (${outcome.results.length} storage checks + live teardown proof, run ${spec.run_tag})`);
      return { ...outcome, passed: totalPassed, teardown: proof };
    } catch (error) {
      // Always surface the exact blocker in the log (and therefore in the
      // published commit comment) — never diagnose a wait loop blindly again.
      log(`QUESTION-MEDIA-TEARDOWN-POLL waiting: ${String(error?.message ?? error).slice(0, 220)}`);
      if (Date.now() >= teardownDeadline) {
        // publishTeardownRequest() is called once on the first iteration; emit a
        // precise terminal diagnostic in the step log instead of exiting with
        // only the last published waiting comment as evidence.
        console.error(`QUESTION-MEDIA TEARDOWN TIMEOUT: ${error?.message ?? error}`);
        throw new Error(`teardown was not confirmed within ${Math.round(teardownWaitMs / 60000)} min: ${error?.message ?? error}`);
      }
      await sleep(/throttled/.test(String(error?.message)) ? 30_000 : 15_000);
    }
  }
}

// ── CLI ─────────────────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, a1, a2] = process.argv.slice(2);
  const readStdin = () => readFileSync(0, "utf8");
  try {
    if (cmd === "spec") {
      process.stdout.write(JSON.stringify(buildQuestionMediaSpec(a1 ?? null), null, 2));
    } else if (cmd === "open" && a1 && a2) {
      const opened = openQuestionMediaSpec(readFileSync(a1, "utf8"), extractSealed(readFileSync(a2, "utf8")));
      process.stdout.write(JSON.stringify(opened, null, 2));
    } else if (cmd === "rendezvous") {
      const outcome = await runQuestionMediaRendezvous({
        sealPublicKey: process.env.SEAL_PUBLIC_KEY ?? "",
        runId: process.env.GITHUB_RUN_ID ?? "",
        commit: process.env.GITHUB_SHA ?? "",
        repository: process.env.GITHUB_REPOSITORY ?? "",
        ghToken: process.env.GH_TOKEN ?? "",
        foreignOrgId: process.env.FOREIGN_ORG_ID || null,
        waitMs: Number(process.env.RENDEZVOUS_WAIT_MS ?? 20 * 60_000),
        teardownWaitMs: Number(process.env.TEARDOWN_WAIT_MS ?? 15 * 60_000),
      });
      process.exitCode = outcome.failed > 0 ? 1 : 0;
    } else if (cmd === "provision-sql") {
      process.stdout.write(questionMediaProvisionSql(JSON.parse(readStdin())));
    } else if (cmd === "teardown-sql") {
      process.stdout.write(questionMediaTeardownSql(JSON.parse(readStdin())));
    } else if (cmd === "residue-sql") {
      process.stdout.write(questionMediaResidueSql(JSON.parse(readStdin())));
    } else if (cmd === "run" && a1) {
      const spec = JSON.parse(readFileSync(a1, "utf8"));
      const outcome = await runQuestionMediaProbe(spec);
      process.exitCode = outcome.failed > 0 ? 1 : 0;
    } else if (cmd === "verify-cleanup" && a1) {
      await verifyQuestionMediaCleanup(JSON.parse(readFileSync(a1, "utf8")));
    } else {
      console.error("usage: question-media-probe.mjs spec [foreignOrgId] | open <priv.pem> <comment.txt> | rendezvous | provision-sql | teardown-sql | residue-sql | run <spec.json> | verify-cleanup <spec.json>");
      process.exitCode = 2;
    }
  } catch (error) {
    console.error(`probe error: ${error?.message ?? error}`);
    process.exitCode = 1;
  }
}
