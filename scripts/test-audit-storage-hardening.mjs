// test-audit-storage-hardening.mjs
//
// Proves content-sniffed private uploads and the audit/storage migration
// contract. The trigger's real effect against BYPASSRLS roles is rehearsed
// transactionally against production (UPDATE/DELETE/TRUNCATE all refused).

import { installTypeScriptLoader } from "./_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const {
  sniffPaymentProof,
  studentImportContentType,
  PAYMENT_PROOF_MIMES,
  STUDENT_IMPORT_BUCKET_MIMES,
} = await import("../src/lib/security/fileSniff.ts");

let checks = 0;
const pass = (m) => { checks += 1; console.log(`  ✓ ${m}`); };
const bytes = (arr) => new Uint8Array(arr);
const text = (s) => new TextEncoder().encode(s);

assert.deepEqual(sniffPaymentProof(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])), { mime: "image/png", ext: "png" });
assert.deepEqual(sniffPaymentProof(bytes([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), { mime: "image/jpeg", ext: "jpg" });
assert.deepEqual(sniffPaymentProof(text("RIFF\u0000\u0000\u0000\u0000WEBPVP8 "),), { mime: "image/webp", ext: "webp" });
assert.deepEqual(sniffPaymentProof(text("%PDF-1.7\n%\xE2\xE3\xCF\xD3\n")), { mime: "application/pdf", ext: "pdf" });
assert.deepEqual(sniffPaymentProof(text("\u0000\u0000\u0000\u0018ftypheic\u0000\u0000\u0000\u0000")), { mime: "image/heic", ext: "heic" });
assert.deepEqual(sniffPaymentProof(text("\u0000\u0000\u0000\u0018ftypmif1\u0000\u0000\u0000\u0000")), { mime: "image/heif", ext: "heic" });
pass("real PNG, JPEG, WebP, PDF, HEIC and HEIF headers are identified with canonical extensions");

// Attack shapes: active content renamed to an image/PDF, polyglots, truncation.
assert.equal(sniffPaymentProof(text("<html><script>alert(1)</script>")), null);
assert.equal(sniffPaymentProof(text("<?xml version=\"1.0\"?><svg onload=alert(1)>")), null);
assert.equal(sniffPaymentProof(text("\u0000\u0000\u0000\u0018ftypisom\u0000\u0000\u0000\u0000")), null, "generic MP4 is not a receipt image");
assert.equal(sniffPaymentProof(text("  %PDF-1.7")), null, "leading garbage before %PDF- refused");
assert.equal(sniffPaymentProof(bytes([0x89, 0x50])), null, "truncated header refused");
assert.equal(sniffPaymentProof(text("GIF89a\u0000\u0000\u0000\u0000")), null, "GIF not in receipt allowlist");
pass("HTML, SVG, generic MP4, GIF, padded-PDF polyglots and truncated files are all refused");

for (const [name, mime] of Object.entries({
  "register.csv": "text/csv",
  "register.XLSX": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "scan.pdf": "application/pdf",
  "notes.txt": "text/plain",
  "legacy.doc": "application/msword",
})) assert.equal(studentImportContentType(name), mime, name);
assert.equal(studentImportContentType("payload.html"), null);
assert.equal(studentImportContentType("script.svg"), null);
assert(STUDENT_IMPORT_BUCKET_MIMES.includes("text/csv") && STUDENT_IMPORT_BUCKET_MIMES.includes("application/pdf"));
pass("student import Content-Type is derived only from the whitelisted extension set");

// Bucket allowlists must exactly cover what the application can emit.
const sql = readFileSync("supabase/migrations/20261213123000_security_audit_storage_hardening.sql", "utf8");
for (const mime of PAYMENT_PROOF_MIMES) assert(sql.includes(`'${mime}'`), `bucket allows ${mime}`);
for (const mime of Object.values({ csv: "text/csv", txt: "text/plain", xls: "application/vnd.ms-excel", doc: "application/msword" })) {
  assert(sql.includes(`'${mime}'`), `student-imports allows ${mime}`);
}
assert(!/FORCE ROW LEVEL SECURITY\s*;/i.test(sql), "no FORCE RLS theatre on BYPASSRLS-owned audit_logs");
assert(/BEFORE UPDATE OR DELETE ON public\.audit_logs/.test(sql));
assert(/BEFORE TRUNCATE ON public\.audit_logs/.test(sql));
assert(/REVOKE UPDATE, DELETE, TRUNCATE, TRIGGER ON TABLE public\.audit_logs FROM PUBLIC, anon, authenticated/.test(sql));
pass("migration installs row + statement append-only triggers, keeps client revocations, sets both bucket allowlists");

const adminPayments = readFileSync("src/app/admin/actions/payments.ts", "utf8");
const billing = readFileSync("src/app/dashboard/billing/actions.ts", "utf8");
const wizard = readFileSync("src/components/StudentImportWizard.tsx", "utf8");
assert(/sniffPaymentProofFile\(file\)/.test(adminPayments) && /contentType: sniffed!\.mime/.test(adminPayments));
assert(/sniffPaymentProofFile\(proof\)/.test(billing) && /contentType: sniffed\.mime/.test(billing));
// The upload itself now lives in src/lib/studentImportArchive.ts (retry-safe,
// deduplicated, explicit errors). Keep the original invariant — Content-Type
// derived from the whitelisted extension and upsert ALWAYS false — across the
// delegation, and forbid the old silent `storagePath = null` swallow.
const archiveModule = readFileSync("src/lib/studentImportArchive.ts", "utf8");
assert(/studentImportContentType\(file\.name\)/.test(wizard), "wizard still normalises Content-Type from the extension");
assert(/archiveStudentImportFile\(\{[\s\S]*?contentType/.test(wizard), "wizard passes that Content-Type to the archive helper");
assert(/storage\.upload\(path, \{ upsert: false, contentType \}\)/.test(archiveModule), "archive upload keeps upsert: false + normalised contentType");
assert(!/upsert:\s*true/.test(archiveModule), "archive never overwrites an existing object");
assert(!/if \(uploadError\) storagePath = null|catch \{\s*storagePath = null/.test(wizard), "storage failures are never swallowed into a null archive path again");
assert(!/proof\.name\.split\("\."\)/.test(billing), "stored extension never comes from the user filename");
pass("both receipt uploaders sniff content and derive extension/MIME; wizard normalises import Content-Type");

const registry = readFileSync("scripts/test-internal-pages-elevation.mjs", "utf8");
assert(registry.includes('"supabase/migrations/20261213123000_security_audit_storage_hardening.sql"'));
assert(registry.includes('"supabase/migrations/20261213140000_security_audit_logs_fk_anonymisation.sql"'));
pass("migrations declared in APPROVED_MIGRATIONS");

// Referential-hygiene fix (found by live run 49071513324): ON DELETE SET NULL
// on audit_logs_actor_id_fkey must be able to null actor_id, otherwise no user
// with audit history can ever be deleted — while every evidentiary column
// stays frozen and all other UPDATE/DELETE/TRUNCATE attempts keep failing.
const fkFix = readFileSync("supabase/migrations/20261213140000_security_audit_logs_fk_anonymisation.sql", "utf8");
assert(/CREATE OR REPLACE FUNCTION public\.security_audit_logs_append_only\(\)/.test(fkFix));
assert(/NEW\.actor_id IS NULL/.test(fkFix) && /OLD\.actor_id IS NOT NULL/.test(fkFix));
for (const col of ["id", "organization_id", "action", "entity", "entity_id", "metadata", "created_at"]) {
  assert(fkFix.includes(`NEW.${col} IS NOT DISTINCT FROM OLD.${col}`), `evidentiary column ${col} is frozen`);
}
assert(/errcode = '42501'/.test(fkFix));
assert(!/DROP TRIGGER|DISABLE TRIGGER|session_replication_role/.test(fkFix), "no weakening of the trigger installation");
pass("FK anonymisation fix permits only actor_id→NULL with all 7 evidentiary columns bit-for-bit unchanged; 42501 retained");

// Live run 49075745532: storage-api's rolled-back testPermission() INSERT
// probe carries no metadata.size, so requiring it on every insert broke 100%
// of student-imports/question-media uploads (500 P0001). The fix must let
// size-less probes through while still rejecting forged sizes and enforcing
// the byte quota on every authoritative write.
const quotaFix = readFileSync("supabase/migrations/20261213150000_fix_storage_quota_permission_probe.sql", "utf8");
assert(/CREATE OR REPLACE FUNCTION public\.enforce_org_storage_quota\(\)/.test(quotaFix));
assert(quotaFix.includes("if not (new.metadata ? 'size') or jsonb_typeof(new.metadata -> 'size') = 'null' then"));
assert(/Uploaded object size is missing or invalid\./.test(quotaFix), "forged/malformed size still rejected");
assert(/reached its plan storage limit/.test(quotaFix), "quota enforcement retained");
assert(/org_has_storage\(v_org\)/.test(quotaFix), "entitlement gate retained");
assert(!/DROP TRIGGER|DISABLE TRIGGER/.test(quotaFix));
assert(registry.includes('"supabase/migrations/20261213150000_fix_storage_quota_permission_probe.sql"'));
pass("storage quota fix only exempts size-less rolled-back permission probes; forged sizes, quota and entitlement checks retained");

console.log(`\naudit & storage hardening: ${checks} checks passed`);
