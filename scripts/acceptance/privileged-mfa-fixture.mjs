/**
 * privileged-mfa-fixture.mjs — sealed-rendezvous fixture for the live MFA suite.
 *
 * The GitHub environment holds NO Supabase secrets, so — exactly like the
 * LiveKit acceptance suite — the runner generates five disposable accounts
 * (random single-run passwords), seals the whole spec to a single-run RSA
 * PUBLIC key supplied at dispatch, and publishes ONLY ciphertext as a commit
 * comment. The operator decrypts locally and applies `provision-sql` in one
 * transaction through the SQL connector, then `teardown-sql` + `residue-sql`
 * after the run. RLS/GoTrue/browser verification itself uses ONLY real
 * `authenticated` user JWTs on the runner — never a service-role key.
 *
 * CLI:
 *   open <priv.pem> <comment.txt>   → plaintext spec on stdout (redirect 0600)
 *   provision-sql  < spec.json      → one COMMIT transaction on stdout
 *   teardown-sql   < spec.json      → FK-safe COMMIT teardown + residue count
 *   residue-sql    < spec.json      → residue + service-role evidence query
 * (Generate keys with live-proctoring-fixture.mjs keygen <priv.pem>.)
 */

import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  RENDEZVOUS_MARKER, DEMO_ORG_PRIMARY, openJson, sealJson, extractSealed,
} from "./live-proctoring-fixture.mjs";

export const PRIMARY_SA_ID = "3c3ed712-f409-4aa1-a645-816418e22ec4";
export const MFA_EMAIL_DOMAIN = "@mfa-rendezvous.invalid";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KINDS = ["subject", "admin", "teacher", "lock", "ui"];

export function buildMfaSpec(runTag) {
  if (!/^mfa-run-[0-9]+$/.test(runTag)) throw new Error("runTag must look like mfa-run-<githubRunId>");
  return {
    suite: "privileged-mfa",
    run_tag: runTag,
    org_id: DEMO_ORG_PRIMARY,
    accounts: KINDS.map((kind) => ({
      kind,
      id: randomUUID(),
      email: `${kind}-${runTag}-${randomBytes(3).toString("hex")}${MFA_EMAIL_DOMAIN}`,
      password: `${randomBytes(18).toString("base64url")}Aa1!`,
    })),
  };
}

export function validateMfaSpec(spec) {
  if (!spec || spec.suite !== "privileged-mfa") throw new Error("not a privileged-mfa rendezvous spec");
  if (!/^mfa-run-[0-9]+$/.test(spec.run_tag ?? "")) throw new Error("bad run_tag");
  if (spec.org_id !== DEMO_ORG_PRIMARY) throw new Error("MFA fixtures are confined to the synthetic DEMO organisation");
  if (!Array.isArray(spec.accounts) || spec.accounts.length !== KINDS.length) throw new Error("expected 5 accounts");
  const ids = new Set(), emails = new Set();
  for (const kind of KINDS) {
    const a = spec.accounts.find((x) => x.kind === kind);
    if (!a) throw new Error(`missing account ${kind}`);
    if (!UUID_RE.test(a.id)) throw new Error(`bad uuid for ${kind}`);
    if (typeof a.email !== "string" || !a.email.endsWith(MFA_EMAIL_DOMAIN) || a.email.length > 120) throw new Error(`non-synthetic email for ${kind}`);
    if (typeof a.password !== "string" || a.password.length < 20) throw new Error(`weak password for ${kind}`);
    ids.add(a.id); emails.add(a.email);
  }
  if (ids.size !== KINDS.length || emails.size !== KINDS.length) throw new Error("duplicate account id/email");
  return spec;
}

export function sealMfaSpec(publicKeyPem, spec) { return sealJson(publicKeyPem, validateMfaSpec(spec)); }
export function openMfaSpec(privateKeyPem, sealed) { return validateMfaSpec(openJson(privateKeyPem, sealed)); }
export { extractSealed };

/** Public header: correlation ids ONLY — never an email, password or secret. */
export function formatMfaComment({ spec, sealed, runId, commit }) {
  const wrapped = sealed.replace(/.{1,100}/g, (chunk) => `${chunk}\n`).trim();
  return [
    RENDEZVOUS_MARKER,
    "suite: privileged-mfa",
    `run_id: ${runId}`,
    `run_tag: ${spec.run_tag}`,
    `commit: ${commit}`,
    `manifest: ${JSON.stringify({ suite: spec.suite, run_tag: spec.run_tag, accounts: spec.accounts.map((a) => ({ kind: a.kind, id: a.id })) })}`,
    "",
    "Operator action: node scripts/acceptance/privileged-mfa-fixture.mjs open <priv.pem> <comment.txt> > spec.json (0600),",
    "then provision-sql < spec.json, apply in ONE transaction; after the run, teardown-sql + residue-sql.",
    "Only ciphertext is published here; no plaintext password leaves the runner.",
    "",
    "sealed:",
    wrapped,
    "",
  ].join("\n");
}

const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
const u = (v) => { if (!UUID_RE.test(String(v))) throw new Error(`not a UUID: ${v}`); return q(v); };
const inList = (ids) => ids.map(u).join(", ");

export function mfaProvisionSql(spec) {
  validateMfaSpec(spec);
  const ids = spec.accounts.map((a) => a.id);
  const users = spec.accounts.map((a) => `  (${u(a.id)}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${q(a.email)}, crypt(${q(a.password)}, gen_salt('bf', 10)), now(), '', '', '', '', '{"provider":"email","providers":["email"]}'::jsonb, '{"full_name":"MFA RENDEZVOUS ${spec.run_tag}"}'::jsonb, now(), now())`).join(",\n");
  const identities = spec.accounts.map((a) => `  (gen_random_uuid(), ${u(a.id)}, ${u(a.id)}, 'email', '{"sub":"${a.id}","email":"${a.email}","email_verified":true,"phone_verified":false}'::jsonb, now(), now(), now())`).join(",\n");
  const admin = spec.accounts.find((a) => a.kind === "admin");
  const members = spec.accounts.filter((a) => a.kind !== "admin")
    .map((a) => `  (${u(spec.org_id)}, ${u(a.id)}, '${a.kind === "teacher" ? "teacher" : "owner"}', 'active')`).join(",\n");

  return `-- EVALORA synthetic privileged-MFA fixture · ${spec.run_tag}
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = ${u(spec.org_id)} AND is_demo = true) THEN
    RAISE EXCEPTION 'refusing to provision MFA fixture: organisation is not is_demo';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.platform_settings WHERE key = 'security_privileged_mfa' AND (value->>'enabled')::boolean) THEN
    RAISE EXCEPTION 'privileged MFA is not enabled; deploy and apply the MFA migration first';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE id IN (${inList(ids)})) THEN
    RAISE EXCEPTION 'MFA rendezvous fixture id collision for ${spec.run_tag}';
  END IF;
END $$;

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, confirmation_token, recovery_token, email_change, email_change_token_new, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
${users};

INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
VALUES
${identities};

UPDATE public.profiles SET status = 'active' WHERE id IN (${inList(ids)});
UPDATE public.profiles SET platform_role = 'super_admin', is_primary = false WHERE id = ${u(admin.id)};

INSERT INTO public.organization_members (organization_id, user_id, role, status)
VALUES
${members};

COMMIT;

SELECT jsonb_build_object(
  'run_tag', ${q(spec.run_tag)},
  'auth_users', (SELECT count(*) FROM auth.users WHERE id IN (${inList(ids)})),
  'identities', (SELECT count(*) FROM auth.identities WHERE user_id IN (${inList(ids)})),
  'memberships', (SELECT count(*) FROM public.organization_members WHERE user_id IN (${inList(ids)})),
  'privileged_grants', (SELECT count(*) FROM public.security_privileged_grants WHERE user_id IN (${inList(ids)}))
) AS provisioned;
`;
}

export function mfaTeardownSql(spec) {
  validateMfaSpec(spec);
  const ids = spec.accounts.map((a) => a.id);
  const list = inList(ids);
  return `-- FK-safe teardown · ${spec.run_tag} · append-only audit_logs preserved
BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users WHERE id IN (${list}) AND email NOT LIKE '%${MFA_EMAIL_DOMAIN}') THEN
    RAISE EXCEPTION 'refusing teardown: a target user is not a synthetic MFA rendezvous account';
  END IF;
END $$;

DELETE FROM public.notifications WHERE user_id IN (${list});
DELETE FROM public.security_mfa_recovery_codes WHERE user_id IN (${list});
DELETE FROM public.security_mfa_recovery_state WHERE user_id IN (${list});
DELETE FROM public.security_privileged_grants WHERE user_id IN (${list});
DELETE FROM public.organization_members WHERE user_id IN (${list});
DELETE FROM public.profiles WHERE id IN (${list});
DELETE FROM auth.users WHERE id IN (${list});

COMMIT;

${mfaResidueSql(spec)}`;
}

export function mfaResidueSql(spec) {
  validateMfaSpec(spec);
  const ids = spec.accounts.map((a) => a.id);
  const list = inList(ids);
  const tables = [
    ["profiles", "id"], ["organization_members", "user_id"],
    ["security_privileged_grants", "user_id"], ["security_mfa_recovery_codes", "user_id"],
    ["security_mfa_recovery_state", "user_id"], ["notifications", "user_id"],
    ["auth.users", "id"], ["auth.identities", "user_id"], ["auth.mfa_factors", "user_id"], ["auth.sessions", "user_id"],
  ];
  const sum = tables.map(([t, c]) => `(SELECT count(*) FROM ${t} WHERE ${c} IN (${list}))`).join(" + ");
  // Count by entity_id, not actor_id: ON DELETE SET NULL anonymises actor_id
  // when the synthetic admin profile is removed (migration 20261213140000).
  return `SELECT (${sum}) AS total_residue,
  (SELECT count(*) FROM public.audit_logs WHERE action = 'security.mfa_admin_reset' AND entity_id = ${u(spec.accounts.find((a) => a.kind === "subject").id)}) AS retained_admin_reset_audit_rows;`;
}

// ── CLI ─────────────────────────────────────────────────────────────────────
if (process.argv[1] && process.argv[1].endsWith("privileged-mfa-fixture.mjs")) {
  const [cmd, a1, a2] = process.argv.slice(2);
  const readStdin = () => readFileSync(0, "utf8");
  if (cmd === "open" && a1 && a2) {
    process.stdout.write(JSON.stringify(openMfaSpec(readFileSync(a1, "utf8"), extractSealed(readFileSync(a2, "utf8"))), null, 2));
  } else if (cmd === "provision-sql") {
    process.stdout.write(mfaProvisionSql(JSON.parse(readStdin())));
  } else if (cmd === "teardown-sql") {
    process.stdout.write(mfaTeardownSql(JSON.parse(readStdin())));
  } else if (cmd === "residue-sql") {
    process.stdout.write(mfaResidueSql(JSON.parse(readStdin())));
  } else {
    console.error("usage: open <priv.pem> <comment.txt> | provision-sql | teardown-sql | residue-sql");
    process.exit(2);
  }
}
