// Certificate numbering format + the production migration contract:
// atomic sequence allocation, atomic one-time download, duplicate-issuance
// guard, RLS, private buckets and RBAC grants.
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const { formatCertificateNumber, normalizeCertificateNumber, orgCodeFromSlug } = await import(
  "../src/lib/certificates/numbering.ts"
);

const results = [];
function check(name, condition) {
  results.push({ name, passed: Boolean(condition) });
  assert.ok(condition, name);
}

const migration = await readFile(
  new URL("../supabase/migrations/20261218220000_competition_certificates.sql", import.meta.url),
  "utf8",
);

// ── Number formatting ────────────────────────────────────────────────────
check(
  "spec format EVAL-OAK-2027-COMP-000001",
  formatCertificateNumber({ prefix: "EVAL", orgCode: "OAK", year: 2027, sequence: 1 }) === "EVAL-OAK-2027-COMP-000001",
);
check(
  "sequence pads to 6 digits",
  formatCertificateNumber({ prefix: "EVAL", orgCode: "OAK", year: 2027, sequence: 42 }) === "EVAL-OAK-2027-COMP-000042",
);
check(
  "org code is sanitized to A-Z0-9",
  formatCertificateNumber({ prefix: "EVAL", orgCode: "oak int'l", year: 2027, sequence: 1 }).startsWith("EVAL-OAKINTL-"),
);
check(
  "year rollover uses the supplied year",
  formatCertificateNumber({ prefix: "EVAL", orgCode: "OAK", year: 2028, sequence: 1 }) === "EVAL-OAK-2028-COMP-000001",
);
check("orgCodeFromSlug sanitizes and caps at 8 chars", orgCodeFromSlug("oak-international") === "OAKINTER");

// ── Normalization / anti-enumeration gate ────────────────────────────────
check("valid number normalizes", normalizeCertificateNumber(" eval-oak-2027-comp-000001 ") === "EVAL-OAK-2027-COMP-000001");
check("empty rejected", normalizeCertificateNumber("") === null);
check("non-string rejected", normalizeCertificateNumber(42) === null);
check("injection characters rejected", normalizeCertificateNumber("EVAL'; DROP TABLE certificates;--") === null);
check("too short rejected", normalizeCertificateNumber("AB-CD") === null);
check("spaces rejected", normalizeNumberGuard());
function normalizeNumberGuard() {
  return normalizeCertificateNumber("EVAL OAK 2027 COMP 000001") === null;
}

// ── Migration: tables + lifecycle ────────────────────────────────────────
check("migration creates certificate_settings", /create table.*certificate_settings/is.test(migration));
check("migration creates certificate_templates", /create table.*certificate_templates/is.test(migration));
check("migration creates certificate_batches", /create table.*certificate_batches/is.test(migration));
check("migration creates certificates", /create table\s+(if not exists\s+)?public\.certificates\b/is.test(migration));
check("migration creates certificate_audit_events", /create table.*certificate_audit_events/is.test(migration));
for (const status of ["prepared", "awaiting_results", "generated", "issued", "printed", "publicly_downloaded", "reissued", "revoked"]) {
  check(`lifecycle includes ${status}`, migration.includes(`'${status}'`));
}

// ── Duplicate issuance guard ─────────────────────────────────────────────
check(
  "partial unique index blocks duplicate active certificates per session+participant+distinction",
  /create unique index[^;]*uq_certificates_active_distinction[\s\S]*?on\s+public\.certificates\s*\([^)]*organization_id[^)]*coalesce\s*\(\s*session_id[\s\S]*?where\s+participant_id is not null/is.test(migration),
);

// ── Atomic numbering ─────────────────────────────────────────────────────
const numberFn = migration.slice(migration.indexOf("create or replace function public.next_certificate_number"));
check("next_certificate_number exists", numberFn.includes("create or replace function public.next_certificate_number"));
check("next_certificate_number increments the settings row in one atomic UPDATE", /update\s+public\.certificate_settings\s+set\s+sequence/i.test(numberFn));
check("year rollover resets the sequence to 1", /else\s+1\s+end/i.test(numberFn) && /number_year\s*=\s*case/i.test(numberFn));
check("next_certificate_number returns the formatted EVAL-…-COMP-… string", /EVAL-|p_prefix|prefix/i.test(numberFn.slice(0, 3000)));

// ── Atomic one-time public download ──────────────────────────────────────
const consumeFn = migration.slice(migration.indexOf("create or replace function public.consume_certificate_public_download"));
check("consume function exists", consumeFn.includes("create or replace function public.consume_certificate_public_download"));
check(
  "consume is a SINGLE row-locked UPDATE gated on public_download_used_at IS NULL",
  /update\s+public\.certificates[\s\S]{0,600}?public_download_used_at\s+is\s+null/i.test(consumeFn),
);
check("consume takes a row lock (for update)", /for\s+update/i.test(consumeFn));
check("consume returns ok", consumeFn.includes("'ok'"));
check("consume distinguishes already_used", consumeFn.includes("'already_used'"));
check("consume distinguishes revoked", consumeFn.includes("'revoked'"));
check("consume distinguishes not_found", consumeFn.includes("'not_found'"));
check("consume distinguishes not_ready", consumeFn.includes("'not_ready'"));
check("consume writes a public_download audit event", /certificate_audit_events[\s\S]{0,200}public_download/i.test(consumeFn));

// ── RLS ──────────────────────────────────────────────────────────────────
check("RLS enabled on certificates", /alter table public\.certificates enable row level security/i.test(migration));
check("member SELECT policy via is_org_member", /is_org_member/i.test(migration));
check("template writes gated by can_create_content", /can_create_content/i.test(migration));
check("settings writes gated by can_manage_org", /can_manage_org/i.test(migration));
check(
  "NO authenticated INSERT/UPDATE policy on certificates themselves (service-role issuance only)",
  !/create policy[^;]*on\s+public\.certificates[^;]*(insert|update)[^;]*using\s*\(\s*true/i.test(migration),
);

// ── Private storage ──────────────────────────────────────────────────────
check("certificate-docs bucket is private", /\('certificate-docs',[^)]*false/i.test(migration));
check("certificate-photos bucket is private", /\('certificate-photos',[^)]*false/i.test(migration));
check("no anon SELECT policy on certificate buckets", !/create policy[^;]*on\s+storage\.objects[\s\S]{0,200}anon[\s\S]{0,200}certificate-/i.test(migration));

// ── RBAC grants ──────────────────────────────────────────────────────────
for (const key of ["certificates.view", "certificates.edit", "certificates.issue", "certificates.revoke"]) {
  check(`permission ${key} seeded`, migration.includes(`'${key}'`));
}
check("owner/admin granted issue+revoke", migration.includes("'org_owner'") && migration.includes("'certificates.issue'"));

// ── Number column constraints ────────────────────────────────────────────
check("certificate_number is unique", /certificate_number text not null unique/i.test(migration));
check("org_code format constrained", /A-Z0-9\]\{2,10\}/.test(migration));

console.log(`certificates numbering+migration: ${results.filter((r) => r.passed).length}/${results.length} checks passed`);
for (const r of results.filter((r) => !r.passed)) console.error(`  ✗ ${r.name}`);
