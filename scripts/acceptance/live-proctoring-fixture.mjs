// Shared fixture definition + sealed-rendezvous transport for
// `live-proctoring.mjs`.
//
// Why this exists
// ---------------
// The acceptance scenario itself needs NO privileged key: it drives the real
// public login form, /api/exam/access, /api/livekit/token, LiveKit and
// /api/exam/submit. Only fixture creation and deletion are privileged. When CI
// has no Supabase service-role secret configured, the runner therefore:
//
//   1. builds the complete synthetic fixture (including every UUID, admission
//      code and one-run staff password) with buildFixtureSpec();
//   2. encrypts it to an OPERATOR-GENERATED, single-run RSA public key passed
//      as a workflow_dispatch input (sealSpec: RSA-OAEP-SHA-256 + AES-256-GCM);
//   3. publishes ONLY the ciphertext as a commit comment, then polls the real
//      admission route slowly until the operator has inserted the fixture.
//
// The operator (or a maintainer locally) runs the inverse path:
//
//   node scripts/acceptance/live-proctoring-fixture.mjs keygen /secure/run.pem
//   node scripts/acceptance/live-proctoring-fixture.mjs open /secure/run.pem comment.txt > spec.json
//   node scripts/acceptance/live-proctoring-fixture.mjs provision-sql < spec.json
//   node scripts/acceptance/live-proctoring-fixture.mjs teardown-sql  < spec.json
//   node scripts/acceptance/live-proctoring-fixture.mjs residue-sql   < spec.json
//
// The generated SQL is applied through the Supabase SQL editor / Management API
// in ONE transaction, and the teardown deletes by exact synthetic ids only.
// Append-only audit_logs are never deleted. Nothing secret is ever written to
// the repository, the run record, an artifact or a log in plaintext: a dispatch
// input carries only a PUBLIC key, and the comment carries only ciphertext.
//
// The same spec feeds the classic service-role REST provisioning path, so the
// two modes can never drift apart on schema, settings or naming.

import {
  constants,
  createCipheriv,
  createDecipheriv,
  generateKeyPairSync,
  privateDecrypt,
  publicEncrypt,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const AAD = Buffer.from("evalora-proctoring-rendezvous:v1", "utf8");
export const RENDEZVOUS_MARKER = "EVALORA-RENDEZVOUS-REQUEST v1";
// Verified against production public.organizations on 2026-12-13:
//   de000000… = 'demo'  EVALORA DEMO ACADEMY, is_demo = true   → ALL synthetic content
//   0a400000… = 'ois'   Oak International School, is_demo = false → second institution
//               used ONLY for a temporary cross-tenant supervisor membership.
// provisionSql() additionally refuses to run unless org_primary has is_demo = true.
export const DEMO_ORG_PRIMARY = "de000000-0000-4000-8000-000000000001";
export const DEMO_ORG_SECOND = "0a400000-0000-4000-8000-000000000001";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE_RE = /^[A-Z0-9]{4,32}$/;

export function buildFixtureSpec({
  runTag,
  orgPrimary = DEMO_ORG_PRIMARY,
  orgSecond = DEMO_ORG_SECOND,
  now = Date.now(),
} = {}) {
  if (!/^[a-z0-9-]{3,40}$/.test(runTag)) throw new Error(`invalid runTag: ${runTag}`);
  const suffix = randomBytes(5).toString("hex").toUpperCase();
  const startsAt = new Date(now - 3_600_000).toISOString();
  // Bounded window: even if an operator disappeared mid-run, the synthetic
  // paper closes itself 90 minutes after the request was built.
  const endsAt = new Date(now + 90 * 60_000).toISOString();
  const quizId = randomUUID();
  const questionId = randomUUID();
  const examId = randomUUID();
  const lockdownExamId = randomUUID();

  const staff = [
    { label: "supervisor-primary", organization_id: orgPrimary, role: "supervisor", full_name: "ARENA ACCEPTANCE SUPERVISOR" },
    { label: "supervisor-second", organization_id: orgSecond, role: "supervisor", full_name: "ARENA ACCEPTANCE SUPERVISOR" },
    { label: "admin-primary", organization_id: orgPrimary, role: "admin", full_name: "ARENA ACCEPTANCE ADMIN" },
  ].map((member) => ({
    ...member,
    id: randomUUID(),
    email: `arena-${member.label}-${runTag}-${randomBytes(3).toString("hex")}@arena-acceptance.invalid`,
    password: randomBytes(18).toString("base64url"),
  }));

  return {
    version: 1,
    run_tag: runTag,
    suffix,
    org_primary: orgPrimary,
    org_second: orgSecond,
    quiz: {
      id: quizId,
      organization_id: orgPrimary,
      title: `ARENA LIVE PROCTORING ${runTag} (synthetic, safe to delete)`,
      status: "published",
    },
    question: {
      id: questionId,
      organization_id: orgPrimary,
      type: "single_choice",
      prompt: "Synthetic proctoring fixture: 2 + 2 = ?",
      status: "published",
      review_status: "approved",
      points: 1,
    },
    options: [
      { question_id: questionId, label: "3", is_correct: false, position: 0 },
      { question_id: questionId, label: "4", is_correct: true, position: 1 },
    ],
    quiz_question: { quiz_id: quizId, question_id: questionId, position: 0 },
    exam: {
      id: examId,
      organization_id: orgPrimary,
      quiz_id: quizId,
      title: `ARENA LIVE PROCTORING ${runTag} (synthetic, safe to delete)`,
      status: "open",
      duration_minutes: 60,
      starts_at: startsAt,
      ends_at: endsAt,
      access_code: `ARNP${suffix}`,
      settings: {
        proctoring: true,
        require_screen_share: false,
        pass_mark_percent: 50,
        randomize_options: false,
        randomize_questions: false,
        results_published: false,
        lockdown: { enabled: false },
        integrity: { enabled: true, tabSwitch: true, focusLoss: true, fullscreen: false, clipboard: true, sound: true, warnAfter: 3, reviewAfter: 4 },
      },
    },
    lockdown_exam: {
      id: lockdownExamId,
      organization_id: orgPrimary,
      quiz_id: quizId,
      title: `ARENA SECURE BROWSER GATE ${runTag} (synthetic, safe to delete)`,
      status: "open",
      duration_minutes: 60,
      starts_at: startsAt,
      ends_at: endsAt,
      access_code: `ARNSB${suffix}`,
      settings: {
        proctoring: false,
        lockdown: { enabled: true, require_app: true, min_app_version: "1.0.0" },
      },
    },
    lockdown_candidate: {
      id: randomUUID(),
      exam_id: lockdownExamId,
      full_name: "ARENA SECURE BROWSER CANDIDATE (synthetic)",
      access_code: `ARNSBC${suffix}`,
      status: "registered",
    },
    candidates: [
      { label: "ONE", index: 1 },
      { label: "TWO", index: 2 },
    ].map(({ label, index }) => ({
      label,
      id: randomUUID(),
      exam_id: examId,
      full_name: `ARENA LIVE PROCTOR CANDIDATE ${label} (synthetic ${runTag})`,
      access_code: `ARNC${index}${suffix}`,
      status: "registered",
    })),
    staff,
  };
}

/** Non-secret identifiers: safe for logs, artifacts and public commit comments. */
export function publicManifest(spec) {
  return {
    run_tag: spec.run_tag,
    quiz_id: spec.quiz.id,
    question_id: spec.question.id,
    exam_id: spec.exam.id,
    lockdown_exam_id: spec.lockdown_exam.id,
    lockdown_candidate_id: spec.lockdown_candidate.id,
    candidate_ids: spec.candidates.map((c) => ({ label: c.label, id: c.id })),
    staff_user_ids: spec.staff.map((s) => ({ role: s.role, org: s.organization_id, id: s.id })),
  };
}

export function validateSpec(spec) {
  if (!spec || spec.version !== 1) throw new Error("unsupported fixture spec version");
  const uuids = [
    spec.quiz?.id, spec.question?.id, spec.exam?.id, spec.lockdown_exam?.id,
    spec.lockdown_candidate?.id, ...spec.candidates.map((c) => c.id), ...spec.staff.map((s) => s.id),
    spec.org_primary, spec.org_second,
  ];
  if (!uuids.every((id) => UUID_RE.test(String(id)))) throw new Error("spec contains a malformed UUID");
  const codes = [spec.exam.access_code, spec.lockdown_exam.access_code, spec.lockdown_candidate.access_code, ...spec.candidates.map((c) => c.access_code)];
  if (!codes.every((code) => CODE_RE.test(code))) throw new Error("spec contains an invalid admission code");
  if (spec.candidates.length !== 2 || spec.staff.length !== 3) throw new Error("spec must carry 2 candidates and 3 staff accounts");
  if (!spec.staff.every((s) => s.email.endsWith("@arena-acceptance.invalid") && s.password.length >= 20)) {
    throw new Error("staff accounts must be synthetic @arena-acceptance.invalid with strong one-run passwords");
  }
  if (spec.exam.organization_id !== spec.org_primary || spec.lockdown_exam.organization_id !== spec.org_primary) {
    throw new Error("synthetic exams must live in the primary DEMO organisation");
  }
  return spec;
}

// ── Sealed transport: RSA-OAEP-SHA-256 wrapped AES-256-GCM ───────────────────

function normalizePem(pem) {
  return String(pem ?? "").replace(/\\n/g, "\n").trim() + "\n";
}

/** Generic RSA-OAEP-SHA-256 + AES-256-GCM envelope for any rendezvous spec. */
export function sealJson(publicKeyPem, payload) {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final(), cipher.getAuthTag()]);
  const wrapped = publicEncrypt(
    { key: normalizePem(publicKeyPem), oaepHash: "sha256", padding: constants.RSA_PKCS1_OAEP_PADDING },
    key,
  );
  key.fill(0);
  return `v1.${wrapped.toString("base64url")}.${iv.toString("base64url")}.${ciphertext.toString("base64url")}`;
}

export function sealSpec(publicKeyPem, spec) {
  return sealJson(publicKeyPem, validateSpec(spec));
}

export function openJson(privateKeyPem, sealed) {
  const parts = String(sealed).trim().split(".");
  if (parts.length !== 4 || parts[0] !== "v1") throw new Error("malformed sealed fixture envelope");
  const [, wrappedB64, ivB64, ctB64] = parts;
  const key = privateDecrypt(
    { key: normalizePem(privateKeyPem), oaepHash: "sha256", padding: constants.RSA_PKCS1_OAEP_PADDING },
    Buffer.from(wrappedB64, "base64url"),
  );
  try {
    const raw = Buffer.from(ctB64, "base64url");
    const tag = raw.subarray(raw.length - 16);
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
    decipher.setAAD(AAD);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(raw.subarray(0, raw.length - 16)), decipher.final()]).toString("utf8");
    return JSON.parse(plaintext);
  } finally {
    key.fill(0);
  }
}

export function openSpec(privateKeyPem, sealed) {
  return validateSpec(openJson(privateKeyPem, sealed));
}

/** Pulls the sealed envelope out of a full rendezvous commit-comment body. */
export function extractSealed(commentText) {
  const text = String(commentText);
  const markerAt = text.indexOf(RENDEZVOUS_MARKER);
  if (markerAt < 0) throw new Error("comment does not carry the rendezvous marker");
  const sealAt = text.indexOf("sealed:", markerAt);
  if (sealAt < 0) throw new Error("rendezvous comment has no 'sealed:' section");
  const blob = text
    .slice(sealAt + "sealed:".length)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^[A-Za-z0-9._-]+$/.test(l))
    .join("");
  if (!/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(blob)) {
    throw new Error("could not reconstruct a valid sealed envelope from the comment");
  }
  return blob;
}

export function formatRendezvousComment({ spec, sealed, runId, commit }) {
  const wrapped = sealed.replace(/.{1,100}/g, (chunk) => `${chunk}\n`).trim();
  return [
    RENDEZVOUS_MARKER,
    `run_id: ${runId}`,
    `run_tag: ${spec.run_tag}`,
    `commit: ${commit}`,
    `manifest: ${JSON.stringify(publicManifest(spec))}`,
    "",
    "Operator action: decrypt with the single-run private key matching this dispatch,",
    "apply `provision-sql` in one transaction, then `teardown-sql` + `residue-sql` after the run.",
    "Only ciphertext is published here; no plaintext code or password leaves the runner.",
    "",
    "sealed:",
    wrapped,
    "",
  ].join("\n");
}

// ── SQL generation (Supabase SQL editor / Management API execute_query) ──────

function q(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}
function j(value) {
  return `${q(JSON.stringify(value))}::jsonb`;
}
function u(value) {
  if (!UUID_RE.test(String(value))) throw new Error(`not a UUID: ${value}`);
  return q(value);
}
function inList(ids) {
  return ids.map(u).join(", ");
}

export function provisionSql(spec) {
  validateSpec(spec);
  const examIds = [spec.exam.id, spec.lockdown_exam.id];
  const staffIds = spec.staff.map((s) => s.id);
  // GoTrue scans confirmation_token / recovery_token / email_change /
  // email_change_token_new into NON-POINTER Go strings. Leaving them SQL NULL
  // makes /auth/v1/token fail with HTTP 500 ("converting NULL to string") even
  // though bcrypt and confirmed_at are correct; GoTrue itself writes ''.
  const usersSql = spec.staff
    .map(
      (s) => `(${u(s.id)}, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', ${q(s.email)}, crypt(${q(s.password)}, gen_salt('bf', 10)), now(), '', '', '', '', ${j({ provider: "email", providers: ["email"] })}, ${j({ full_name: s.full_name })}, now(), now())`,
    )
    .join(",\n  ");
  const identitiesSql = spec.staff
    .map(
      (s) => `(gen_random_uuid(), ${u(s.id)}, ${q(s.id)}, 'email', ${j({ sub: s.id, email: s.email, full_name: s.full_name, email_verified: true, phone_verified: false })}, now(), now(), now())`,
    )
    .join(",\n  ");
  const membersSql = spec.staff
    .map((s) => `(${u(s.organization_id)}, ${u(s.id)}, ${q(s.role)}, 'active')`)
    .join(",\n  ");

  return `-- EVALORA synthetic proctoring fixture · run ${spec.run_tag}
-- Single transaction: once /api/exam/access succeeds, every staff account is
-- committed in the SAME transaction. DEMO tenant only; exact synthetic ids.
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = ${u(spec.org_primary)} AND is_demo = true) THEN
    RAISE EXCEPTION 'refusing to provision synthetic fixtures: org_primary % is not an is_demo organization', ${q(spec.run_tag)};
  END IF;
  IF EXISTS (SELECT 1 FROM public.exams WHERE id IN (${inList(examIds)}))
     OR EXISTS (SELECT 1 FROM public.quizzes WHERE id = ${u(spec.quiz.id)})
     OR EXISTS (SELECT 1 FROM auth.users WHERE id IN (${inList(staffIds)})) THEN
    RAISE EXCEPTION 'rendezvous fixture id collision for run %', ${q(spec.run_tag)};
  END IF;
END $$;

INSERT INTO public.quizzes (id, organization_id, title, status)
VALUES (${u(spec.quiz.id)}, ${u(spec.quiz.organization_id)}, ${q(spec.quiz.title)}, ${q(spec.quiz.status)});

INSERT INTO public.questions (id, organization_id, type, prompt, status, review_status, points)
VALUES (${u(spec.question.id)}, ${u(spec.question.organization_id)}, ${q(spec.question.type)}, ${q(spec.question.prompt)}, ${q(spec.question.status)}, ${q(spec.question.review_status)}, ${Number(spec.question.points)});

INSERT INTO public.question_options (question_id, label, is_correct, position)
VALUES
  ${spec.options.map((o) => `(${u(o.question_id)}, ${q(o.label)}, ${o.is_correct ? "true" : "false"}, ${Number(o.position)})`).join(",\n  ")};

INSERT INTO public.quiz_questions (quiz_id, question_id, position)
VALUES (${u(spec.quiz_question.quiz_id)}, ${u(spec.quiz_question.question_id)}, ${Number(spec.quiz_question.position)});

INSERT INTO public.exams (id, organization_id, quiz_id, title, status, duration_minutes, starts_at, ends_at, access_code, settings)
VALUES
  ${[spec.exam, spec.lockdown_exam]
    .map(
      (e) => `(${u(e.id)}, ${u(e.organization_id)}, ${u(e.quiz_id)}, ${q(e.title)}, ${q(e.status)}, ${Number(e.duration_minutes)}, ${q(e.starts_at)}::timestamptz, ${q(e.ends_at)}::timestamptz, ${q(e.access_code)}, ${j(e.settings)})`,
    )
    .join(",\n  ")};

INSERT INTO public.exam_candidates (id, exam_id, full_name, access_code, status)
VALUES
  ${[spec.lockdown_candidate, ...spec.candidates]
    .map((c) => `(${u(c.id)}, ${u(c.exam_id)}, ${q(c.full_name)}, ${q(c.access_code)}, ${q(c.status)})`)
    .join(",\n  ")};

INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, confirmation_token, recovery_token, email_change, email_change_token_new, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
  ${usersSql};

INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
VALUES
  ${identitiesSql};

INSERT INTO public.organization_members (organization_id, user_id, role, status)
VALUES
  ${membersSql};

UPDATE public.profiles SET status = 'active' WHERE id IN (${inList(staffIds)});

COMMIT;

SELECT jsonb_build_object(
  'run_tag', ${q(spec.run_tag)},
  'exams', (SELECT count(*) FROM public.exams WHERE id IN (${inList(examIds)})),
  'candidates', (SELECT count(*) FROM public.exam_candidates WHERE id IN (${inList([spec.lockdown_candidate.id, ...spec.candidates.map((c) => c.id)])})),
  'quiz', (SELECT count(*) FROM public.quizzes WHERE id = ${u(spec.quiz.id)}),
  'question', (SELECT count(*) FROM public.questions WHERE id = ${u(spec.question.id)}),
  'options', (SELECT count(*) FROM public.question_options WHERE question_id = ${u(spec.question.id)}),
  'auth_users', (SELECT count(*) FROM auth.users WHERE id IN (${inList(staffIds)})),
  'identities', (SELECT count(*) FROM auth.identities WHERE user_id IN (${inList(staffIds)})),
  'memberships', (SELECT count(*) FROM public.organization_members WHERE user_id IN (${inList(staffIds)})),
  'active_profiles', (SELECT count(*) FROM public.profiles WHERE id IN (${inList(staffIds)}) AND status = 'active')
) AS provisioned;
`;
}

export function teardownSql(spec) {
  validateSpec(spec);
  const examIds = [spec.exam.id, spec.lockdown_exam.id];
  const candidateIds = [spec.lockdown_candidate.id, ...spec.candidates.map((c) => c.id)];
  const staffIds = spec.staff.map((s) => s.id);
  return `-- EVALORA synthetic proctoring fixture teardown · run ${spec.run_tag}
-- FK-safe order. Deletes ONLY exact synthetic ids after proving they belong to
-- the DEMO organisation and to @arena-acceptance.invalid. Append-only
-- audit_logs are intentionally preserved (tagged with the synthetic run).
BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.exams WHERE id IN (${inList(examIds)}) AND organization_id <> ${u(spec.org_primary)}) THEN
    RAISE EXCEPTION 'refusing teardown: exam is outside the synthetic DEMO organisation';
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE id IN (${inList(staffIds)}) AND email NOT LIKE '%@arena-acceptance.invalid') THEN
    RAISE EXCEPTION 'refusing teardown: a target user is not a synthetic acceptance account';
  END IF;
END $$;

-- Observation links are deliberately immutable: PostgreSQL fires user UPDATE
-- triggers for ON DELETE SET NULL, so proctoring_incidents.attempt_id /
-- candidate_id cannot be nulled by deleting an attempt. Synthetic incidents
-- are removed FIRST (proctoring_review_append_only explicitly allows the
-- cascade into reviews). No production protection is disabled or altered.
DELETE FROM public.proctoring_incidents WHERE exam_id IN (${inList(examIds)});
DELETE FROM public.proctoring_recordings WHERE exam_id IN (${inList(examIds)});
DELETE FROM public.exam_answers WHERE attempt_id IN (SELECT id FROM public.exam_attempts WHERE exam_id IN (${inList(examIds)}));
DELETE FROM public.exam_attempts WHERE exam_id IN (${inList(examIds)});
DELETE FROM public.proctoring_room_events WHERE exam_id IN (${inList(examIds)});
DELETE FROM public.proctoring_rooms WHERE exam_id IN (${inList(examIds)});
DELETE FROM public.exam_candidates WHERE id IN (${inList(candidateIds)});
DELETE FROM public.exams WHERE id IN (${inList([spec.lockdown_exam.id, spec.exam.id])});
DELETE FROM public.quiz_questions WHERE quiz_id = ${u(spec.quiz.id)};
DELETE FROM public.question_options WHERE question_id = ${u(spec.question.id)};
DELETE FROM public.questions WHERE id = ${u(spec.question.id)};
DELETE FROM public.quizzes WHERE id = ${u(spec.quiz.id)};
DELETE FROM public.organization_members WHERE user_id IN (${inList(staffIds)});
DELETE FROM public.profiles WHERE id IN (${inList(staffIds)});
DELETE FROM auth.users WHERE id IN (${inList(staffIds)});

COMMIT;

${residueSql(spec)}`;
}

export function residueSql(spec) {
  validateSpec(spec);
  const examIds = [spec.exam.id, spec.lockdown_exam.id];
  const candidateIds = [spec.lockdown_candidate.id, ...spec.candidates.map((c) => c.id)];
  const staffIds = spec.staff.map((s) => s.id);
  const counts = {
    quizzes: `SELECT count(*) FROM public.quizzes WHERE id = ${u(spec.quiz.id)}`,
    questions: `SELECT count(*) FROM public.questions WHERE id = ${u(spec.question.id)}`,
    question_options: `SELECT count(*) FROM public.question_options WHERE question_id = ${u(spec.question.id)}`,
    quiz_questions: `SELECT count(*) FROM public.quiz_questions WHERE quiz_id = ${u(spec.quiz.id)}`,
    exams: `SELECT count(*) FROM public.exams WHERE id IN (${inList(examIds)})`,
    exam_candidates: `SELECT count(*) FROM public.exam_candidates WHERE id IN (${inList(candidateIds)})`,
    exam_attempts: `SELECT count(*) FROM public.exam_attempts WHERE exam_id IN (${inList(examIds)})`,
    proctoring_rooms: `SELECT count(*) FROM public.proctoring_rooms WHERE exam_id IN (${inList(examIds)})`,
    proctoring_incidents: `SELECT count(*) FROM public.proctoring_incidents WHERE exam_id IN (${inList(examIds)})`,
    proctoring_recordings: `SELECT count(*) FROM public.proctoring_recordings WHERE exam_id IN (${inList(examIds)})`,
    proctoring_room_events: `SELECT count(*) FROM public.proctoring_room_events WHERE exam_id IN (${inList(examIds)})`,
    organization_members: `SELECT count(*) FROM public.organization_members WHERE user_id IN (${inList(staffIds)})`,
    profiles: `SELECT count(*) FROM public.profiles WHERE id IN (${inList(staffIds)})`,
    auth_users: `SELECT count(*) FROM auth.users WHERE id IN (${inList(staffIds)})`,
    auth_identities: `SELECT count(*) FROM auth.identities WHERE user_id IN (${inList(staffIds)})`,
  };
  const fields = Object.entries(counts).map(([name, sql]) => `  '${name}', (${sql})`).join(",\n");
  const total = Object.values(counts).map((sql) => `(${sql})`).join(" + ");
  return `SELECT (${total}) AS total_residue, jsonb_build_object(\n${fields}\n) AS residue_by_table;`;
}

// ── CLI ─────────────────────────────────────────────────────────────────────

function readStdin() {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2);
  const specFromStdin = () => validateSpec(JSON.parse(readStdin()));
  switch (command) {
    case "keygen": {
      const target = args[0];
      if (!target) throw new Error("usage: keygen <private-key-output-path>");
      if (existsSync(target) && !args.includes("--force")) throw new Error(`${target} already exists (pass --force to replace it)`);
      const { publicKey, privateKey } = generateKeyPairSync("rsa", {
        modulusLength: 4096,
        publicKeyEncoding: { type: "spki", format: "pem" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
      });
      writeFileSync(target, privateKey, { mode: 0o600 });
      chmodSync(target, 0o600);
      console.error(`single-run keypair written to ${target} (mode 0600); pass the PUBLIC key below as the dispatch input`);
      process.stdout.write(publicKey);
      break;
    }
    case "open": {
      const [keyPath, commentPath] = args;
      const sealed = extractSealed(readFileSync(commentPath, "utf8"));
      process.stdout.write(`${JSON.stringify(openSpec(readFileSync(keyPath, "utf8"), sealed), null, 2)}\n`);
      break;
    }
    case "provision-sql":
      process.stdout.write(provisionSql(specFromStdin()));
      break;
    case "teardown-sql":
      process.stdout.write(teardownSql(specFromStdin()));
      break;
    case "residue-sql":
      process.stdout.write(residueSql(specFromStdin()));
      break;
    case "manifest":
      process.stdout.write(`${JSON.stringify(publicManifest(specFromStdin()), null, 2)}\n`);
      break;
    default:
      console.error("usage: live-proctoring-fixture.mjs keygen <priv.pem> | open <priv.pem> <comment.txt> | provision-sql | teardown-sql | residue-sql | manifest");
      process.exit(2);
  }
}
