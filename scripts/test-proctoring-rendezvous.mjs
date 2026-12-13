// Offline tests for the sealed-rendezvous proctoring fixture transport and its
// SQL generators. No network, no production data.
//
// Proves:
//   • the two provisioning modes share ONE fixture definition;
//   • RSA-OAEP-SHA-256 + AES-256-GCM round-trips and authenticates (tamper and
//     wrong-key both fail), and no code/password/email leaks into ciphertext,
//     logs manifests or commit envelopes beyond the sealed section;
//   • generated SQL is transaction-scoped, injection-escaped, DEMO-guarded,
//     FK-ordered, and never deletes append-only audit_logs;
//   • workflow + harness wiring accepts BOTH modes and never skips silently.

import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  DEMO_ORG_PRIMARY,
  DEMO_ORG_SECOND,
  RENDEZVOUS_MARKER,
  buildFixtureSpec,
  extractSealed,
  formatRendezvousComment,
  openSpec,
  provisionSql,
  publicManifest,
  residueSql,
  sealSpec,
  teardownSql,
  validateSpec,
} from "./acceptance/live-proctoring-fixture.mjs";

const require = createRequire(import.meta.url);
const yaml = require("js-yaml");

let checks = 0;
const pass = (m) => { checks += 1; console.log(`  ✓ ${m}`); };

assert.equal(DEMO_ORG_PRIMARY, "de000000-0000-4000-8000-000000000001", "synthetic content defaults to EVALORA DEMO ACADEMY (is_demo=true), never OIS");
assert.equal(DEMO_ORG_SECOND, "0a400000-0000-4000-8000-000000000001", "second institution is membership-only for cross-tenant denial");
const spec = buildFixtureSpec({ runTag: "proctor-run-123456", now: Date.UTC(2026, 11, 13, 3, 0, 0) });
assert.equal(validateSpec(spec), spec);
assert.equal(spec.candidates.length, 2);
assert.equal(spec.staff.length, 3);
assert.equal(new Set([spec.quiz.id, spec.question.id, spec.exam.id, spec.lockdown_exam.id, ...spec.candidates.map((c) => c.id), ...spec.staff.map((s) => s.id)]).size, 9);
assert.equal(Date.parse(spec.exam.ends_at) - Date.UTC(2026, 11, 13, 3, 0, 0), 90 * 60_000);
assert.equal(spec.exam.settings.proctoring, true);
assert.equal(spec.lockdown_exam.settings.lockdown.require_app, true);
assert.deepEqual([...new Set(spec.staff.map((s) => s.organization_id))].sort(), [DEMO_ORG_PRIMARY, DEMO_ORG_SECOND].sort());
for (const code of [spec.exam.access_code, spec.lockdown_exam.access_code, ...spec.candidates.map((c) => c.access_code)]) {
  assert.match(code, /^[A-Z0-9]{4,32}$/);
}
pass("fixture spec: 2 candidates, 3 staff across 2 orgs, bounded 90-min window, uppercase-stable codes");

for (const mutate of [
  (s) => { s.exam.id = "not-a-uuid"; },
  (s) => { s.exam.access_code = "lowercase-code"; },
  (s) => { s.staff[0].email = "real.person@example.com"; },
  (s) => { s.staff[0].password = "short"; },
  (s) => { s.exam.organization_id = DEMO_ORG_SECOND; },
  (s) => { s.candidates.pop(); },
]) {
  const bad = structuredClone(spec);
  mutate(bad);
  assert.throws(() => validateSpec(bad));
}
pass("validateSpec rejects malformed ids, weak codes, non-synthetic emails, weak passwords and out-of-DEMO exams");

const { publicKey, privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 4096,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const sealed = sealSpec(publicKey, spec);
assert.match(sealed, /^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
assert.deepEqual(openSpec(privateKey, sealed), spec);
pass("sealed envelope round-trips through RSA-OAEP-SHA-256 + AES-256-GCM");

const secrets = [spec.exam.access_code, spec.lockdown_exam.access_code, ...spec.candidates.map((c) => c.access_code), ...spec.staff.flatMap((s) => [s.password, s.email])];
for (const secret of secrets) assert.ok(!sealed.includes(secret), "plaintext leaked into ciphertext");
const comment = formatRendezvousComment({ spec, sealed, runId: "123456", commit: "abc123" });
assert.ok(comment.startsWith(RENDEZVOUS_MARKER));
assert.equal(extractSealed(comment), sealed);
const beforeSeal = comment.split("sealed:")[0];
for (const secret of secrets) assert.ok(!beforeSeal.includes(secret), "plaintext leaked into the public comment header");
const manifestJson = JSON.stringify(publicManifest(spec));
for (const secret of secrets) assert.ok(!manifestJson.includes(secret), "plaintext leaked into the public manifest");
pass("no admission code, staff password or email appears in ciphertext, comment header or public manifest");

// Flip a real GCM authentication-tag byte (last 16 bytes of the ciphertext
// payload), NOT the trailing base64 character: its low bits may be pure
// padding, which Buffer.from(..., 'base64') silently discards, producing an
// intermittent false failure (~1/16 of runs depending on payload length).
const seg = sealed.split(".");
const raw = Buffer.from(seg[3], "base64url");
raw[raw.length - 1] ^= 0x01;
seg[3] = raw.toString("base64url");
const tampered = seg.join(".");
assert.throws(() => openSpec(privateKey, tampered), /Unsupported state|auth|tag|decrypt/i);
const otherKey = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
assert.throws(() => openSpec(otherKey.privateKey, sealed));
assert.throws(() => extractSealed("no marker here"));
pass("GCM tampering, a wrong RSA key and a marker-less comment are all rejected");

// Windows-style escaped PEM from a workflow_dispatch input still normalizes.
assert.deepEqual(openSpec(privateKey, sealSpec(publicKey.replace(/\n/g, "\\n"), spec)), spec);
pass("dispatch-input PEM with escaped newlines is normalized");

const provision = provisionSql(spec);
assert.ok(provision.startsWith("-- EVALORA synthetic proctoring fixture"));
assert.equal((provision.match(/^BEGIN;/gm) ?? []).length, 1);
assert.equal((provision.match(/^COMMIT;/gm) ?? []).length, 1);
assert.ok(provision.indexOf("COMMIT;") < provision.indexOf("AS provisioned"));
assert.ok(provision.includes("gen_salt('bf', 10)"), "GoTrue-compatible bcrypt cost 10");
assert.ok(provision.includes("INSERT INTO auth.identities"), "explicit email identity row (required by GoTrue v2)");
assert.ok(provision.includes(`'email_verified': true`) || provision.includes(`"email_verified":true`), "identity is confirmed");
for (const s of spec.staff) {
  assert.ok(provision.includes(`'${s.id}', '${s.id}', 'email'`), "identity provider_id equals the user sub");
}
assert.ok(provision.includes("UPDATE public.profiles SET status = 'active'"));
assert.ok(provision.includes("rendezvous fixture id collision"), "refuses id collisions instead of clobbering");
assert.ok(provision.includes("is_demo = true"), "SQL refuses to write synthetic fixtures into a non-demo (real school) organization");
assert.ok(
  provision.includes("confirmation_token, recovery_token, email_change, email_change_token_new"),
  "GoTrue non-pointer string columns are seeded as '' (prevents HTTP 500 NULL-to-string scan on password login)",
);
pass("provision-sql: one transaction, GoTrue bcrypt + sub identity shape, active profiles, collision guard");

const quoted = structuredClone(spec);
quoted.exam.title = "ARENA O'Reilly'; DROP TABLE public.exams; --";
const quotedSql = provisionSql(quoted);
assert.ok(quotedSql.includes("O''Reilly''; DROP TABLE"), "single quotes are doubled");
assert.ok(!/[^']'DROP TABLE/.test(quotedSql.replace(/O''Reilly''; DROP TABLE/, "")), "no unescaped statement break-out");
pass("SQL literals are single-quote escaped (no injection through fixture text)");

const teardown = teardownSql(spec);
const order = [
  "DELETE FROM public.proctoring_incidents",
  "DELETE FROM public.proctoring_recordings",
  "DELETE FROM public.exam_answers",
  "DELETE FROM public.exam_attempts",
  "DELETE FROM public.proctoring_room_events",
  "DELETE FROM public.proctoring_rooms",
  "DELETE FROM public.exam_candidates",
  "DELETE FROM public.exams",
  "DELETE FROM public.quiz_questions",
  "DELETE FROM public.question_options",
  "DELETE FROM public.questions",
  "DELETE FROM public.quizzes",
  "DELETE FROM public.organization_members",
  "DELETE FROM auth.users",
];
for (let i = 1; i < order.length; i += 1) {
  assert.ok(teardown.indexOf(order[i - 1]) < teardown.indexOf(order[i]), `${order[i - 1]} must precede ${order[i]}`);
}
assert.ok(!/DELETE\s+FROM\s+(public\.)?audit_logs/i.test(teardown), "append-only audit_logs must never be deleted");
assert.ok(teardown.includes("refusing teardown: exam is outside the synthetic DEMO organisation"));
assert.ok(teardown.includes("refusing teardown: a target user is not a synthetic acceptance account"));
const residue = residueSql(spec);
for (const table of ["exams", "exam_attempts", "exam_candidates", "proctoring_rooms", "proctoring_room_events", "quizzes", "questions", "auth_users", "auth_identities", "profiles", "organization_members"]) {
  assert.ok(residue.includes(`'${table}'`), `residue check covers ${table}`);
}
assert.ok(teardown.includes("total_residue"));
pass("teardown-sql: FK-safe order, DEMO + synthetic-account guards, audit_logs preserved, 0-residue assertion");

// Wiring: one spec source, no plaintext spec on disk, dual-mode workflow.
const harness = readFileSync(new URL("./acceptance/live-proctoring.mjs", import.meta.url), "utf8");
assert.ok(harness.includes('from "./live-proctoring-fixture.mjs"'));
assert.ok(harness.includes("buildFixtureSpec({ runTag: RUN_TAG"), "both provisioning modes build the shared spec");
assert.ok(!/writeFileSync|appendFileSync/.test(harness), "harness never writes fixture secrets to disk");
assert.ok(harness.includes('process.env.ONLY_SETUP ?? ""'), "ONLY_SETUP parses 'true' and '1'");
assert.ok(harness.includes("RENDEZVOUS_WAIT_MS"));
assert.ok(harness.includes("reply.status === 429"), "polling stops on 429 instead of pressuring the rate limiter");

const workflowRaw = readFileSync(new URL("../.github/workflows/live-proctoring-acceptance.yml", import.meta.url), "utf8");
const workflow = yaml.load(workflowRaw);
const on = workflow.on ?? workflow.true;
assert.ok(!on.push, "live production examinations are operator-dispatched only, never fired by every push to main");
assert.ok(on.workflow_dispatch.inputs.seal_public_key, "sealed rendezvous is dispatchable");
assert.equal(on.workflow_dispatch.inputs.seal_public_key.required, false);
assert.ok(!/PRIVATE_KEY|SERVICE_ROLE_KEY\s*:/.test(on.workflow_dispatch.inputs.seal_public_key.description), "input asks for a PUBLIC key only");
assert.equal(workflow.jobs.live.environment.name, "authenticated-validation");
assert.ok(workflowRaw.includes("mode=sealed-rendezvous"));
assert.ok(workflowRaw.includes("::error::SUPA_SERVICE_KEY"), "absence of BOTH modes fails loudly");
assert.ok(workflowRaw.includes("RENDEZVOUS-"), "evidence comment carries rendezvous correlation lines");
pass("harness + workflow wiring: shared spec, no secret on disk, manual-only dispatch, dual-mode loud gate");

// Run 49063720296 regression gate: page.goto() creates a new JS realm, so a
// Page-level `__lkInjected` flag skipped re-injection on the second JWT probe
// and crashed the positive control with `window.LivekitClient` undefined.
const joinHelper = harness.slice(harness.indexOf("async function tryLiveKitJoin"), harness.indexOf("// ── main ─"));
const joinCode = joinHelper.replace(/^\s*\/\/.*$/gm, "");
assert.ok(!joinCode.includes("__lkInjected"), "UMD injection must not be cached across document navigations");
assert.ok(joinHelper.includes('typeof window.LivekitClient?.Room === "function"'), "probe checks the fresh realm before injecting");
assert.ok(joinHelper.includes("page.waitForFunction"), "probe waits for the UMD global before evaluating Room");
pass("JWT probe re-injects the LiveKit UMD bundle in every fresh document (run4 positive-control fix)");

console.log(`\nproctoring-rendezvous: ${checks} checks passed`);
