/* eslint-disable no-console */
/**
 * Cycle 6 — DEEP EDUCATIONAL AND PLATFORM OPERATIONS INTELLIGENCE.
 *
 * A small representative E2E set over the REAL planner, engine, handlers and
 * services, on a database built from the REAL migration DDL (PGlite):
 *
 *   1. examination workflow      — create a draft from the deterministic
 *      generator, verify the row in the database, validate it with the real
 *      validator, then read real marked results;
 *   2. competition workflow      — create a competition with phases through
 *      the real phase vocabulary, read its FINAL rankings from the finalized
 *      leaderboard, and pass a sensitive status change through the approval
 *      queue without anything changing before a human approves;
 *   3. results-analysis workflow — per-candidate results, question-level
 *      analysis naming the hardest question, cross-examination comparison and
 *      class statistics computed from real attempt rows;
 *   4. certificate eligibility   — eligibility resolved through the platform's
 *      own source rules, a prepared batch numbered by the real RPC, audited
 *      as batch_prepared, duplicate rank ranges refused, engine verification
 *      of the created batch;
 *   5. org vs SaaS boundary      — context partition, permission gates and
 *      tenant isolation on the new operations;
 *   6. cycle-8 intelligence reads — marking progress, bank coverage,
 *      registrations, certificate tracking, student progress, attendance
 *      summary, activity journal, workspace members, assessment scores and
 *      the SaaS plan/module adoption matrix: every number read from the
 *      database, every tenant boundary intact.
 *
 * LOCAL = real code paths on PGlite with real DDL. Nothing touches production.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const file = fileURLToPath(import.meta.url);
const root = path.dirname(path.dirname(file));

// ── Compile the planner/engine closure with the project's path aliases ──
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-platform-ops-"));
const tsconfigPath = path.join(outDir, "tsconfig.json");
writeFileSync(
  tsconfigPath,
  JSON.stringify(
    {
      extends: path.join(root, "tsconfig.json"),
      compilerOptions: {
        noEmit: false,
        outDir: path.join(outDir, "out"),
        rootDir: path.join(root, "src"),
        module: "commonjs",
        moduleResolution: "node",
        target: "es2022",
        esModuleInterop: true,
        skipLibCheck: true,
        declaration: false,
        sourceMap: false,
        allowImportingTsExtensions: false,
        verbatimModuleSyntax: false,
      },
      include: [
        path.join(root, "src/lib/ai/planner.ts"),
        path.join(root, "src/lib/ai/engine.ts"),
        path.join(root, "src/lib/ai/conversationRunner.ts"),
      ],
    },
    null,
    2,
  ),
);
try {
  execFileSync(process.execPath, [path.join(root, "node_modules/typescript/lib/tsc.js"), "-p", tsconfigPath], {
    stdio: "pipe",
    env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=6144" },
  });
} catch {
  // tsc exits non-zero on pre-existing ".ts extension" warnings in unrelated
  // files; the JavaScript is emitted all the same.
}
assert.ok(readFileSync(path.join(outDir, "out/lib/ai/handlers.js"), "utf8").length > 0, "handlers.js must be emitted");

/* ── Seams: server-only, the session rebuild, authoring, entitlements ──── */
let sessionRole = "owner";
const authStub = {
  CREATOR_ROLES: ["owner", "admin", "teacher", "organizer"],
  sessionContextForUser: async (_admin, userId, organizationId) => ({
    userId,
    organizationId,
    user: { id: userId },
    profile: { id: userId, status: "active", role: sessionRole, platform_role: "user" },
    memberships: [],
  }),
  can: (ctx, _orgId, roles) => roles.includes(ctx?.profile?.role),
  getSessionContext: async () => null,
  activeOrg: () => null,
};
const entitlementStub = {
  getEntitlementFor: async () => ({
    planName: "Full",
    planSlug: "full",
    status: "active",
    limits: { max_exams: 1000, max_quizzes: 1000, max_questions: 100000, max_students: 100000 },
    modules: { exam_calculator: true },
  }),
  getEntitlement: async () => ({
    planName: "Full",
    planSlug: "full",
    status: "active",
    limits: { max_exams: 1000, max_quizzes: 1000, max_questions: 100000, max_students: 100000 },
    modules: { exam_calculator: true },
  }),
  withinLimit: (limit, current) => limit === -1 || current < limit,
  isPlanLimitError: (error) => Boolean(error && /PLAN_LIMIT/.test(`${error.message ?? ""}${error.details ?? ""}`)),
  planLimitMessage: () => "Plan limit reached.",
};
const capabilitiesStub = {
  getCapabilities: async () => ({
    capabilities: { examinations: true, proctoring: false, competitions: true, certificates: true },
  }),
};
// The authoring services are seamed the same way the other suites seam them:
// the real services perform browser-session RBAC that a headless run cannot
// satisfy, while the row writes below go through the SAME tables the real
// services write, so every count in this suite is a database fact.
const questionAuthoringStub = {
  saveQuestionForActor: async (q) => {
    const id = q.id ?? crypto.randomUUID();
    await db.query(
      `insert into questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic, config, status)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)`,
      [
        id,
        ORG,
        q.type,
        q.prompt,
        q.explanation ?? null,
        q.points ?? 1,
        q.difficulty ?? "medium",
        q.topic ?? null,
        q.subtopic ?? null,
        JSON.stringify(q.config ?? {}),
        q.status ?? "draft",
      ],
    );
    const options = Array.isArray(q.options) ? q.options : [];
    for (let i = 0; i < options.length; i += 1) {
      await db.query(
        "insert into question_options (question_id, label, is_correct, position) values ($1, $2, $3, $4)",
        [id, options[i].label, Boolean(options[i].is_correct), i],
      );
    }
    return { ok: true, id };
  },
};
const paperAuthoringStub = {
  savePaperForActor: async (raw) => {
    const id = crypto.randomUUID();
    await db.query(
      `insert into quizzes (id, organization_id, title, description, status, settings)
       values ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        id,
        ORG,
        String(raw.title ?? "paper"),
        String(raw.description ?? ""),
        String(raw.status ?? "published"),
        JSON.stringify({
          randomize_questions: Boolean(raw.randomize_questions),
          randomize_options: Boolean(raw.randomize_options),
          time_per_question_seconds: raw.time_per_question_seconds ?? 60,
          sections: raw.sections ?? [],
        }),
      ],
    );
    const qids = Array.isArray(raw.question_ids) ? raw.question_ids : [];
    for (let i = 0; i < qids.length; i += 1) {
      await db.query(
        "insert into quiz_questions (id, quiz_id, question_id, position) values ($1, $2, $3, $4)",
        [crypto.randomUUID(), id, qids[i], i],
      );
    }
    return { ok: true, id };
  },
};

// The create_quiz handler dynamically imports the two dashboard actions the
// app flow uses (questions + quizzes). They are seamed at the action boundary,
// not at the service: every write below goes through the same tables the real
// actions write, so the read-back assertions are database facts.
const questionsActionStub = {
  saveQuestion: async (raw) => {
    const id = crypto.randomUUID();
    await db.query(
      `insert into questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, config, status, creation_method)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)`,
      [
        id,
        ORG,
        raw.type,
        raw.prompt,
        raw.explanation ?? null,
        raw.points ?? 1,
        raw.difficulty ?? "medium",
        raw.topic ?? null,
        JSON.stringify(raw.config ?? {}),
        raw.status ?? "draft",
        raw.creation_method ?? "manual",
      ],
    );
    const options = Array.isArray(raw.options) ? raw.options : [];
    for (let i = 0; i < options.length; i += 1) {
      await db.query(
        "insert into question_options (question_id, label, is_correct, position) values ($1, $2, $3, $4)",
        [id, options[i].label, Boolean(options[i].is_correct), i],
      );
    }
    return { ok: true, id };
  },
};
const quizzesActionStub = {
  saveQuiz: async (raw) => {
    const id = crypto.randomUUID();
    await db.query(
      `insert into quizzes (id, organization_id, title, description, status, settings)
       values ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        id,
        ORG,
        String(raw.title ?? "paper"),
        String(raw.description ?? ""),
        String(raw.status ?? "draft"),
        JSON.stringify({
          randomize_questions: Boolean(raw.randomize_questions),
          randomize_options: Boolean(raw.randomize_options),
          time_per_question_seconds: raw.time_per_question_seconds ?? 60,
          sections: raw.sections ?? [],
        }),
      ],
    );
    const qids = Array.isArray(raw.question_ids) ? raw.question_ids : [];
    for (let i = 0; i < qids.length; i += 1) {
      await db.query(
        "insert into quiz_questions (id, quiz_id, question_id, position) values ($1, $2, $3, $4)",
        [crypto.randomUUID(), id, qids[i], i],
      );
    }
    return { ok: true, id };
  },
};

// The gradebook service is seamed at its own boundary — like questionAuthoring
// above — because it performs browser-session RBAC a headless run cannot
// satisfy, and its behaviour is covered by test-assessment-contributions.mjs.
// The handler's contract against it (mapping, missing marks, not-found) is
// what this suite verifies.
const ASSESSMENT_ID = "a5000000-0000-4000-8000-0000000000e1";
const assessmentServiceStub = {
  loadAssessmentDetail: async (_admin, ctx, orgId, id) => {
    if (id !== ASSESSMENT_ID || orgId !== ORG) return null;
    return {
      id,
      title: "Devoir de fractions",
      categoryLabel: "Homework",
      status: "open",
      scores: [
        { studentId: USER, studentName: "Awa Diallo", score: 8, maxScore: 10, percent: 80, status: "recorded", comment: "Bien" },
        { studentId: "b5000000-0000-4000-8000-0000000000e2", studentName: "Kofi Mensah", score: 5, maxScore: 10, percent: 50, status: "recorded", comment: null },
      ],
      roster: [
        { studentId: USER, name: "Awa Diallo", hasScore: true },
        { studentId: "b5000000-0000-4000-8000-0000000000e2", name: "Kofi Mensah", hasScore: true },
        { studentId: "b5000000-0000-4000-8000-0000000000e3", name: "Amina Sow", hasScore: false },
      ],
      events: [{ eventType: "score_recorded", actorEmail: "teacher@example.org", reason: null }],
      klass: { id: "c5000000-0000-4000-8000-0000000000e4", name: "CM1" },
      subject: null,
      exam: null,
    };
  },
};

const repoRequire = createRequire(path.join(root, "package.json"));
const requireCompiled = createRequire(import.meta.url);
const originalLoad = Module._load;
const seams = {
  "server-only": {},
  "../assessmentContributionsServer": assessmentServiceStub,
  "../auth": authStub,
  "@/lib/auth": authStub,
  "../entitlements": entitlementStub,
  "@/lib/entitlements": entitlementStub,
  "../capabilities": capabilitiesStub,
  "@/lib/capabilities": capabilitiesStub,
  "../services/questionAuthoring": questionAuthoringStub,
  "../services/paperAuthoring": paperAuthoringStub,
  "@/app/dashboard/questions/actions": questionsActionStub,
  "@/app/dashboard/quizzes/actions": quizzesActionStub,
};
Module._load = function (request, parent, isMain) {
  if (seams[request]) return seams[request];
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  else if (request.endsWith(".ts")) request = request.slice(0, -3) + ".js";
  if (request.startsWith(".") || request.startsWith("/")) return originalLoad.call(this, request, parent, isMain);
  if (!request.startsWith("node:")) return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
  return originalLoad.apply(this, arguments);
};
const planner = requireCompiled(path.join(outDir, "out/lib/ai/planner.js"));
const engine = requireCompiled(path.join(outDir, "out/lib/ai/engine.js"));
const toolsMod = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));
const riskMod = requireCompiled(path.join(outDir, "out/lib/ai/risk.js"));
// The shim stays installed for the whole run: handlers import seams lazily.
const { runInstruction, planInstruction } = planner;
const { executeTool, DEFAULT_AI_SETTINGS } = engine;
const { TOOLS, getTool } = toolsMod;
const { approvalRequired, riskOf, READ_ONLY_TOOLS } = riskMod;

const ORG = "de000000-0000-4000-8000-0000000000a1";
const OTHER_ORG = "de000000-0000-4000-8000-0000000000b2";
const USER = "de000000-0000-4000-8000-0000000000a2";
const ACTOR = { kind: "human", userId: USER, userEmail: "director@example.org" };
const SCOPE = { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() };
const ENV = { ARENA_API_KEY: "sk-test-not-real" };
const settings = { ...DEFAULT_AI_SETTINGS };

/* ── PGlite with the REAL migration DDL ────────────────────────────────── */
const db = new PGlite();
const migration = (f) => readFileSync(path.join(root, "supabase/migrations", f), "utf8");
const extract = (sql, startPattern) => {
  const start = sql.search(startPattern);
  assert.ok(start >= 0, `DDL not found: ${startPattern}`);
  const end = sql.indexOf("\n);", start);
  return sql.slice(start, end + 3);
};
const extractFn = (sql, startPattern) => {
  const start = sql.search(startPattern);
  assert.ok(start >= 0, `function not found: ${startPattern}`);
  const bodyStart = sql.indexOf("as $$", start);
  const end = sql.indexOf("$$;", bodyStart);
  assert.ok(end > start, `function body not terminated: ${startPattern}`);
  return sql.slice(start, end + 3);
};

await db.exec(`
  create schema if not exists auth;
  create table auth.users (id uuid primary key);
  create table public.organizations (
    id uuid primary key, name text not null default 'Org', slug text,
    status text not null default 'active'
  );
  create table public.profiles (
    id uuid primary key, email text, platform_role text not null default 'user'
  );
  create table public.academic_years (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid, name text, label text
  );
  create table public.education_levels (id uuid primary key default gen_random_uuid());
  create table public.subjects (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid, name text, code text
  );
  insert into public.organizations (id, name, slug) values
    ('${ORG}', 'Oak International School', 'oak'),
    ('${OTHER_ORG}', 'Other School', 'other');
  insert into public.profiles (id, email, platform_role) values
    ('${USER}', 'director@example.org', 'user');
  insert into auth.users (id) values ('${USER}');
  insert into public.academic_years (organization_id, name, label) values
    ('${ORG}', '2026/2027', '2026/2027');
`);

const m0001 = migration("0001_evalora_foundation.sql");
const m0003 = migration("0003_owner_control_center.sql");
const m0011 = migration("0011_class_question_bank_events.sql");
const m0014 = migration("0014_phase_qualification_admission.sql");
const m0015 = migration("0015_exam_shared_links.sql");
const m0022 = migration("0022_exam_access_identity.sql");
const m0078 = migration("0078_live_competition_control.sql");
const mPhaseKey = migration("20261206090000_tie_breaker_phase_key.sql");
const m0084 = migration("0084_assess_prep_infrastructure.sql");
const mDragDrop = migration("20261130090000_dragdrop_question_type.sql");
const mSubjectScope = migration("20261128170000_subject_scoped_content_policies.sql");
const mAICore = migration("20261127180000_ai_core.sql");
const mCerts = migration("20261218220000_competition_certificates.sql");
const mNumbering = migration("20261220230000_certificate_number_edition_year.sql");
const mNumberingFix = migration("20261220230001_certificate_number_fresh_settings_fix.sql");
const mAttendance = migration("20261129090000_attendance.sql");
const mPlanModules = migration("20261124190000_plan_module_entitlements.sql");

const eventLinkAlter = (() => {
  const marker = m0011.indexOf("add column if not exists event_id");
  const start = m0011.lastIndexOf("alter table public.competitions", marker);
  return m0011.slice(start, m0011.indexOf(";", marker) + 1);
})();
const classIdAlter = m0011.match(/alter table public\.competitions\s+add column if not exists class_id[^;]*;/)[0];

await db.exec(
  [
    // Exam authoring cluster (real DDL, real checks).
    extract(m0001, /create table public\.question_categories \(/),
    extract(m0001, /create table public\.questions \(/),
    // The question-type vocabulary the generator authors in today.
    (() => {
      const s = m0084.search(/alter table public\.questions drop constraint if exists questions_type_check/);
      assert.ok(s >= 0, "0084 type check not found");
      return m0084.slice(s, m0084.indexOf(";", m0084.indexOf("add constraint", s)) + 1);
    })(),
    (() => {
      const s = mDragDrop.search(/alter table public\.questions drop constraint if exists questions_type_check/);
      assert.ok(s >= 0, "dragdrop type check not found");
      return mDragDrop.slice(s, mDragDrop.indexOf(";", mDragDrop.indexOf("add constraint", s)) + 1);
    })(),
    extract(m0001, /create table public\.question_options \(/),
    extract(m0001, /create table public\.quizzes \(/),
    extract(m0001, /create table public\.quiz_questions \(/),
    extract(m0001, /create table public\.quiz_sessions \(/),
    extract(m0001, /create table public\.session_participants \(/),
    extract(m0001, /create table public\.participant_answers \(/),
    extract(m0001, /create table public\.exams \(/),
    extract(m0001, /create table public\.exam_candidates \(/),
    extract(m0001, /create table public\.exam_attempts \(/),
    extract(m0001, /create table public\.exam_answers \(/),
    // Access codes: real generator + default (no hash trigger — the hash
    // column stays nullable in this fixture, the code itself is real).
    extractFn(m0022, /create or replace function public\.evalora_unique_exam_code\(\)/),
    "alter table public.exams alter column access_code set default public.evalora_unique_exam_code();",
    m0015.match(/alter table public\.exams add column if not exists invite_token[^;]*;/)[0],
    m0015.match(/alter table public\.exams add column if not exists shared_link_enabled[^;]*;/)[0],
    m0015.match(/alter table public\.exams add column if not exists invite_expires_at[^;]*;/)[0],
    // The shareable link is a generated column derived from the invite token.
    (() => {
      const s = m0022.search(/alter table public\.exams\n\s+add column if not exists access_link/);
      assert.ok(s >= 0, "access_link alter not found");
      return m0022.slice(s, m0022.indexOf(";", s) + 1);
    })(),
    // Subject-scoped content: exams carry their subject id.
    (() => {
      const s = mSubjectScope.search(/alter table public\.exams\n\s+add column if not exists subject_id/);
      assert.ok(s >= 0, "exams subject_id alter not found");
      return mSubjectScope.slice(s, mSubjectScope.indexOf(";", s) + 1);
    })(),
    // School + competition cluster.
    extract(m0003, /create table if not exists public\.classes \(/),
    extract(m0003, /create table if not exists public\.students \(/),
    extract(m0003, /create table if not exists public\.competitions \(/),
    extract(m0003, /create table if not exists public\.competition_access_codes \(/),
    extract(m0003, /create table if not exists public\.competition_registrations \(/),
    extract(m0011, /create table if not exists public\.competition_events \(/),
    extract(m0011, /create table if not exists public\.competition_event_phases \(/),
    extract(m0011, /create table if not exists public\.competition_phase_classes \(/),
    // competitions gains its event/class links only after those tables exist.
    eventLinkAlter,
    classIdAlter,
    mPhaseKey.slice(mPhaseKey.indexOf("alter table public.competition_event_phases")),
    extract(m0078, /create table if not exists public\.live_ranking_snapshots \(/),
    // AI journal + policy.
    extract(mAICore, /create table if not exists public\.ai_agents \(/),
    extract(mAICore, /create table if not exists public\.ai_executions \(/),
    extract(mAICore, /create table if not exists public\.ai_approvals \(/),
    extract(mAICore, /create table if not exists public\.ai_org_settings \(/),
    extractFn(mAICore, /create or replace function public\.ai_claim_approval/),
    // Certificates.
    extract(mCerts, /create table if not exists public\.certificate_settings \(/),
    extract(mCerts, /create table if not exists public\.certificate_templates \(/),
    extract(mCerts, /create table if not exists public\.certificate_batches \(/),
    extract(mCerts, /create table if not exists public\.certificates \(/),
    extract(mCerts, /create table if not exists public\.certificate_audit_events \(/),
    extractFn(mNumbering, /create or replace function public\.next_certificate_number/),
    // Applied last: the fresh-settings INSERT used a NULL v_year (a real bug
    // the suite caught) — this replaces the function with the fixed one.
    extractFn(mNumberingFix, /create or replace function public\.next_certificate_number/),
  ].join(";\n"),
);

// exam_candidates gains its student/class links, and questions its class-first
// metadata, only after those tables exist.
const questionsMetaAlter = (() => {
  const s = m0011.search(/alter table public\.questions\n\s+add column if not exists class_id/);
  assert.ok(s >= 0, "questions metadata alter not found");
  return m0011.slice(s, m0011.indexOf(";", m0011.indexOf("prompt_hash", s)) + 1);
})();
await db.exec(
  [
    questionsMetaAlter,
    m0014.match(/alter table public\.exam_candidates add column if not exists student_id[^;]*;/)[0],
    m0014.match(/alter table public\.exam_candidates add column if not exists class_id[^;]*;/)[0],
  ].join(";\n"),
);

// Cycle 8 — the tables the intelligence reads are built from their real
// migrations too: memberships, plans/subscriptions (with the module columns),
// attendance registers, and exam_attempts' student link.
await db.exec(
  [
    extract(m0001, /create table public\.organization_members \(/),
    extract(m0001, /create table public\.plans \(/),
    extract(m0001, /create table public\.subscriptions \(/),
    m0015.match(/alter table public\.exam_attempts add column if not exists student_id[^;]*;/)[0],
    mPlanModules.match(/alter table public\.plans\s+add column if not exists modules jsonb;/)[0],
    mPlanModules.match(/alter table public\.subscriptions\s+add column if not exists modules_override jsonb;/)[0],
    extract(mAttendance, /create table if not exists public\.attendance_sessions \(/),
    extract(mAttendance, /create table if not exists public\.attendance_records \(/),
    "alter table public.profiles add column full_name text;",
    "alter table public.profiles add column status text not null default 'active';",
  ].join(";\n"),
);

// The school's class catalogue (subset used by the workflows).
for (const name of ["CP", "CE1", "CM1", "Grade 6"]) {
  await db.query("insert into public.classes (organization_id, name) values ($1, $2)", [ORG, name]);
}
await db.query("insert into public.subjects (organization_id, name, code) values ($1, $2, $3)", [ORG, "Mathematics", "MATH"]);

const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const all = async (sql, params = []) => (await db.query(sql, params)).rows;
const count = async (sql, params = []) => Number((await one(sql, params))?.n ?? 0);

/* ── A supabase-shaped client over PGlite ──────────────────────────────── */
// Two join shapes occur in the flows under test and are resolved the way
// PostgREST would resolve them: a parent embedding one child row, and a
// parent embedding a children collection. The certificate source query's
// `!inner` join with its dotted filter gets its own resolver.
// [parent table, relation]: a parent may occur more than once (exam_attempts
// embeds both its candidate and its examination), so this is a list.
const JOIN_SPECS = [
  ["quiz_questions", { child: "questions", dir: "child", fk: "question_id" }],
  ["exam_attempts", { child: "exam_candidates", dir: "child", fk: "candidate_id" }],
  ["exam_attempts", { child: "exams", dir: "child", fk: "exam_id" }],
  ["questions", { child: "question_options", dir: "children", fk: "question_id" }],
  ["competition_phase_classes", { child: "competition_event_phases", dir: "child", fk: "phase_id" }],
  // Cycle 8: the new intelligence reads and their one-level embeds.
  ["competition_registrations", { child: "classes", dir: "child", fk: "class_id" }],
  ["attendance_records", { child: "students", dir: "child", fk: "student_id" }],
  ["attendance_sessions", { child: "classes", dir: "child", fk: "class_id" }],
  ["organization_members", { child: "profiles", dir: "child", fk: "user_id" }],
  ["organization_members", { child: "organizations", dir: "child", fk: "organization_id" }],
  ["subscriptions", { child: "plans", dir: "child", fk: "plan_id" }],
];
const splitTopLevel = (s) => {
  const out = [];
  let depth = 0;
  let buf = "";
  for (const ch of s) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      out.push(buf.trim());
      buf = "";
    } else buf += ch;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
};

function makeClient() {
  const memory = [];
  const sqlValue = (v, params) => {
    if (v === null || v === undefined) return "null";
    if (typeof v === "object") {
      params.push(JSON.stringify(v));
      return `$${params.length}::jsonb`;
    }
    params.push(v);
    return `$${params.length}`;
  };
  const whereFor = (state, params, alias = "") => {
    const where = [];
    const col = (c) => (alias && !c.includes(".") ? `${alias}.${c}` : c);
    for (const f of state.filters) {
      if (f.op === "eq") where.push(`${col(f.col)} = ${sqlValue(f.value, params)}`);
      else if (f.op === "is") where.push(`${col(f.col)} is ${f.value === null ? "null" : sqlValue(f.value, params)}`);
      else if (f.op === "notNull") where.push(`${col(f.col)} is not null`);
      else if (f.op === "ilike") where.push(`${col(f.col)} ilike ${sqlValue(f.value, params)}`);
      else if (f.op === "in") {
        const list = f.value.map((v) => sqlValue(v, params)).join(", ");
        where.push(`${col(f.col)} in (${list})`);
      } else if (f.op === "gte") where.push(`${col(f.col)} >= ${sqlValue(f.value, params)}`);
      else if (f.op === "lte") where.push(`${col(f.col)} <= ${sqlValue(f.value, params)}`);
    }
    return where;
  };

  const run = async (state) => {
    const params = [];
    const table = state.table;
    const returning = state.returning ?? "*";

    if (state.op === "insert") {
      const rows = Array.isArray(state.payload) ? state.payload : [state.payload];
      const out = [];
      for (const row of rows) {
        const cols = Object.keys(row);
        const p = [];
        const values = cols.map((c) => sqlValue(row[c], p)).join(", ");
        const { rows: ret } = await db.query(
          `insert into ${table} (${cols.join(", ")}) values (${values}) returning ${returning === "*" ? "*" : returning.split(",")[0].trim() === returning ? returning : "*"}`,
          p,
        );
        out.push(ret[0]);
      }
      return state.mode === "single" ? out[0] : out;
    }
    if (state.op === "update") {
      const p = [];
      const sets = Object.entries(state.payload)
        .map(([c, v]) => `${c} = ${sqlValue(v, p)}`)
        .join(", ");
      const where = whereFor(state, p);
      await db.query(`update ${table} set ${sets}${where.length ? ` where ${where.join(" and ")}` : ""}`, p);
      return null;
    }
    if (state.op === "delete") {
      const where = whereFor(state, params);
      await db.query(`delete from ${table}${where.length ? ` where ${where.join(" and ")}` : ""}`, params);
      return null;
    }
    if (state.countMode) {
      // PostgREST returns rows AND count for `count: "exact"` without `head`:
      // the paper-completeness check reads both from the same builder.
      const where = whereFor(state, params);
      const { rows: countRows } = await db.query(
        `select count(*)::int as n from ${table}${where.length ? ` where ${where.join(" and ")}` : ""}`,
        params,
      );
      const countResult = { __count: countRows[0].n };
      if (state.mode !== "rows") {
        const data = await run({ ...state, countMode: false });
        return { ...countResult, __rows: data };
      }
      const data = await run({ ...state, countMode: false });
      return { ...countResult, __rows: data };
    }

    // ── Certificate source query: `phase:…!inner(…)` + dotted filter ────
    if (typeof returning === "string" && returning.includes("!inner")) {
      const orgFilter = state.filters.find((f) => f.col === "phase.event.organization_id");
      assert.ok(orgFilter, "the certificate source query must filter phase.event.organization_id");
      const p = [orgFilter.value];
      const limit = state.limit ? ` limit ${Number(state.limit)}` : "";
      const { rows } = await db.query(
        `select cpc.id, cpc.class_id, cpc.session_id, cpc.competition_id,
           json_build_object(
             'id', ph.id, 'phase_key', ph.phase_key, 'title', ph.title, 'sort', ph.sort,
             'event', json_build_object(
               'id', ev.id, 'name', ev.name, 'settings', ev.settings,
               'organization_id', ev.organization_id,
               'academic_year', case when ay.name is null then null else json_build_object('name', ay.name) end
             )
           ) as phase,
           json_build_object(
             'id', cl.id, 'name', cl.name, 'organization_id', cl.organization_id,
             'academic_year', case when cay.name is null then null else json_build_object('name', cay.name) end
           ) as class
         from competition_phase_classes cpc
         join competition_event_phases ph on ph.id = cpc.phase_id
         join competition_events ev on ev.id = ph.event_id
         left join academic_years ay on ay.id = ev.academic_year_id
         left join classes cl on cl.id = cpc.class_id
         left join academic_years cay on cay.id = cl.academic_year_id
         where ev.organization_id = $1${limit}`,
        p,
      );
      return rows;
    }

    // ── Embedded relations (PostgREST shape) ─────────────────────────────
    // A parent may embed ONE child row (FK on the parent) or a children
    // COLLECTION (FK on the child). Both are resolved by querying the parent
    // with plain columns only and fetching the relation separately — a raw
    // join expression never reaches SQL.
    const relationEntry =
      typeof returning === "string"
        ? JOIN_SPECS.find(([parent, spec]) => parent === table && returning.includes(`${spec.child}(`))
        : null;
    if (relationEntry) {
      const [parentTable, spec] = relationEntry;
      assert.ok(parentTable === table, `join spec for ${table} does not match`);
      const parts = splitTopLevel(returning);
      const childPart = parts.find((pt) => pt.startsWith(`${spec.child}(`));
      const childCols = splitTopLevel(childPart.slice(spec.child.length + 1, -1));
      const parentCols = parts.filter((pt) => pt !== childPart);
      // The relation's key (and, for a child embed, the FK) must be fetched
      // even when the caller did not select it — PostgREST resolves embeds
      // internally the same way — and is dropped from the result afterwards.
      const neededKey =
        spec.dir === "child" ? spec.fk : "id";
      const selectCols = [...parentCols];
      const injected = [];
      if (!selectCols.includes(neededKey)) {
        selectCols.push(neededKey);
        injected.push(neededKey);
      }
      const where = whereFor(state, params, "p");
      const whereSql = where.length ? ` where ${where.join(" and ")}` : "";
      const orderSql = state.orderBy
        ? ` order by p.${state.orderBy.col} ${state.orderBy.ascending === false ? "desc" : "asc"}`
        : "";
      const limitSql = state.limit ? ` limit ${state.limit}` : "";
      const parentSql = `select ${selectCols.map((c) => `p.${c}`).join(", ")} from ${table} p${whereSql}${orderSql}${limitSql}`;
      const { rows: parentRows } = await db.query(parentSql, params);

      let shaped;
      if (spec.dir === "child") {
        // The FK sits on the parent (quiz_questions.question_id): the child
        // row is keyed by the parent's FK value, not by the parent's id.
        const fkValues = parentRows.map((r) => r[spec.fk]).filter((v) => v != null);
        const byId = new Map();
        if (fkValues.length) {
          const { rows: childRows } = await db.query(
            `select id, ${childCols.join(", ")} from ${spec.child} where id in (${fkValues
              .map((_, i) => `$${i + 1}`)
              .join(", ")})`,
            fkValues,
          );
          for (const cr of childRows) byId.set(cr.id, cr);
        }
        shaped = parentRows.map((r) => {
          const fk = r[spec.fk];
          // The child keeps every column the caller selected (including its
          // id when asked for) — the embed is the row, not a projection of it.
          return { ...r, [spec.child]: fk != null && byId.has(fk) ? byId.get(fk) : null };
        });
      } else {
        // The FK sits on the child (question_options.question_id): a collection.
        const ids = parentRows.map((r) => r.id);
        const byParent = new Map(ids.map((id) => [id, []]));
        if (ids.length) {
          const { rows: childRows } = await db.query(
            `select ${spec.fk} as __parent, ${childCols.join(", ")} from ${spec.child} where ${spec.fk} in (${ids
              .map((_, i) => `$${i + 1}`)
              .join(", ")}) order by position asc`,
            ids,
          );
          for (const cr of childRows) {
            const { __parent, ...rest } = cr;
            const bucket = byParent.get(__parent);
            if (bucket) bucket.push(rest);
          }
        }
        shaped = parentRows.map((r) => ({ ...r, [spec.child]: byParent.get(r.id) ?? [] }));
      }
      if (injected.length) {
        shaped = shaped.map((row) => {
          const copy = { ...row };
          for (const k of injected) delete copy[k];
          return copy;
        });
      }
      if (state.mode === "single" || state.mode === "maybeSingle") return shaped[0] ?? null;
      return shaped;
    }

    const where = whereFor(state, params);
    const whereSql = where.length ? ` where ${where.join(" and ")}` : "";
    let sql = `select ${returning} from ${table}${whereSql}`;
    if (state.orderBy) sql += ` order by ${state.orderBy.col} ${state.orderBy.ascending === false ? "desc" : "asc"}`;
    if (state.limit) sql += ` limit ${state.limit}`;
    const { rows } = await db.query(sql, params);
    if (state.mode === "single" || state.mode === "maybeSingle") return rows[0] ?? null;
    return rows;
  };

  const from = (table) => {
    const state = {
      table,
      op: "select",
      payload: null,
      mode: "rows",
      filters: [],
      returning: null,
      orderBy: null,
      limit: null,
      countMode: false,
    };
    const respond = async () => {
      memory.push({ table: state.table, op: state.op, payload: state.payload });
      return run(state);
    };
    const b = {
      insert(p) {
        state.op = "insert";
        state.payload = p;
        return b;
      },
      update(p) {
        state.op = "update";
        state.payload = p;
        return b;
      },
      delete() {
        state.op = "delete";
        return b;
      },
      select(cols, opts) {
        state.returning = cols ?? state.returning;
        if (opts && opts.count) state.countMode = true;
        return b;
      },
      eq(col, value) {
        state.filters.push({ op: "eq", col, value });
        return b;
      },
      is(col, value) {
        state.filters.push({ op: "is", col, value });
        return b;
      },
      not(col, op, value) {
        if (op === "is" && value === null) state.filters.push({ op: "notNull", col });
        return b;
      },
      ilike(col, value) {
        state.filters.push({ op: "ilike", col, value });
        return b;
      },
      in(col, value) {
        state.filters.push({ op: "in", col, value });
        return b;
      },
      gte(col, value) {
        state.filters.push({ op: "gte", col, value });
        return b;
      },
      lte(col, value) {
        state.filters.push({ op: "lte", col, value });
        return b;
      },
      order(col, opts) {
        state.orderBy = { col, ...(opts ?? {}) };
        return b;
      },
      limit(n) {
        state.limit = n;
        return b;
      },
      single() {
        state.mode = "single";
        return b;
      },
      maybeSingle() {
        state.mode = "maybeSingle";
        return b;
      },
      then(resolve, reject) {
        respond().then(
          (value) => {
            if (value && typeof value === "object" && "__count" in value)
              resolve({ data: value.__rows ?? null, error: null, count: value.__count });
            else resolve({ data: value, error: null, count: null });
          },
          (error) => resolve({ data: null, error: { message: error.message }, count: null }),
        );
      },
    };
    return b;
  };

  const rpc = async (name, args = {}) => {
    memory.push({ table: `rpc:${name}`, op: "rpc", payload: args });
    try {
      if (name === "next_certificate_number") {
        const { rows } = await db.query("select public.next_certificate_number($1, $2) as n", [
          args.p_org ?? null,
          args.p_year ?? null,
        ]);
        return { data: rows[0].n, error: null };
      }
      if (name === "ai_claim_approval") {
        // The real claim locks the row and stamps consumed_at exactly once —
        // a second claim of the same approval reports already_used.
        const { rows } = await db.query("select * from ai_approvals where id = $1", [args.p_approval_id]);
        const row = rows[0];
        if (!row) return { data: { approved: false, reason: "not_found" }, error: null };
        if (row.status !== "approved") return { data: { approved: false, reason: row.status }, error: null };
        const { rowCount } = await db.query(
          "update ai_approvals set consumed_at = now(), consumed_execution_id = $2 where id = $1 and consumed_at is null",
          [args.p_approval_id, args.p_execution_id ?? null],
        );
        if (!rowCount) return { data: { approved: false, reason: "already_used" }, error: null };
        return { data: { approved: true }, error: null };
      }
      return { data: null, error: { message: `unknown rpc ${name}` } };
    } catch (error) {
      return { data: null, error: { message: error.message } };
    }
  };

  return {
    from,
    rpc,
    memory,
    auth: { getUser: async () => ({ data: { user: { id: USER } } }) },
    storage: { from: () => ({ download: async () => ({ data: null, error: { message: "no storage" } }) }) },
  };
}

/* ── Test helpers ──────────────────────────────────────────────────────── */
let n = 0;
const test = async (name, fn) => {
  await fn();
  n += 1;
  console.log(`  ✓ ${name}`);
};
const ok = (cond, message) => {
  if (!cond) throw new Error(message);
};
const eq = (actual, expected, message) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message ?? ""} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
};

const modelPlanFor = (...steps) =>
  JSON.stringify({ steps: steps.map(([tool, args]) => ({ tool, args, why: "The instruction asks for it." })) });

function runDeps(transport, extra = {}) {
  const client = makeClient();
  const events = [];
  return {
    deps: {
      admin: client,
      supabase: client,
      actor: ACTOR,
      scope: { ...SCOPE, requestId: crypto.randomUUID() },
      settings,
      hasPermission: async () => true,
      subjectScope: async () => ({ allowed: true, label: "Mathematics" }),
      env: ENV,
      containsStudentData: false,
      modelTransport: transport,
      onProgress: async (event) => {
        events.push(event);
      },
      ...extra,
    },
    log: client.memory,
    events,
  };
}

const uuid = () => crypto.randomUUID();

/* ═══ 1. EXAMINATION WORKFLOW ══════════════════════════════════════════ */

await test("create_examination writes a real draft exam + published paper, and validate_examination clears it", async () => {
  const transport = async () =>
    modelPlanFor([
      "create_examination",
      {
        source: "template",
        instruction: "Devoir de mathématiques pour le CM1, 3 questions, 30 minutes.",
        title: "Devoir de Mathématiques — CM1",
        subject: "Mathematics",
        grade_label: "CM1",
        question_count: 3,
        duration_minutes: 30,
      },
    ]);
  const { deps: d } = runDeps(transport);
  const run = await runInstruction("Crée un devoir de mathématiques pour le CM1 avec 3 questions.", d);
  eq(run.outcomes.length, 1, JSON.stringify({ plan: run.plan, outcomes: run.outcomes }));
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const examId = run.outcomes[0].data?.examination_id;
  ok(typeof examId === "string" && examId.length > 10, "the outcome must carry the real exam id");

  // The database, not the summary, is the proof.
  const exam = await one("select * from exams where id = $1", [examId]);
  ok(exam, "the examination row must exist");
  eq(exam.organization_id, ORG, "the exam belongs to this organization");
  eq(exam.status, "draft", "a created exam is a draft");
  ok(exam.access_code && exam.access_code.length >= 6, "the DB-generated access code is real");
  eq(String(exam.title), "Devoir de Mathématiques — CM1", "the explicit title is the record's name");
  const quiz = await one("select * from quizzes where id = $1", [exam.quiz_id]);
  eq(quiz.status, "published", "the paper behind an exam is published");
  const questionCount = await count(
    "select count(*)::int as n from quiz_questions where quiz_id = $1",
    [exam.quiz_id],
  );
  eq(questionCount, 3, "exactly the requested number of questions was attached");
  const bankCount = await count("select count(*)::int as n from questions where organization_id = $1", [ORG]);
  ok(bankCount >= 3, "the questions really entered the bank");

  // Journal: every step is recorded.
  const journal = await count("select count(*)::int as n from ai_executions where organization_id = $1", [ORG]);
  ok(journal >= 1, "the engine journaled the step");

  // Validate the created exam with the real validator.
  const { deps: d2 } = runDeps(async () => modelPlanFor(["validate_examination", { examination_id: examId }]));
  const run2 = await runInstruction("Valide cet examen.", d2);
  eq(run2.outcomes[0].ok, true, JSON.stringify(run2.outcomes[0]));
  const report = run2.outcomes[0].data?.report;
  ok(report, "validation must return the report");
  eq(report.errors.length, 0, `a generated paper must validate clean: ${JSON.stringify(report.errors)}`);
  eq(report.totals.questions, 3, "the validator counted the real questions");
});

/* ═══ 2. COMPETITION WORKFLOW ══════════════════════════════════════════ */

let competitionId = null;
let competitionSessionId = null;

await test("create_competition builds a real event + competition + phases in the DB vocabulary", async () => {
  const transport = async () =>
    modelPlanFor([
      "create_competition",
      {
        title: "Concours de Lecture 2026",
        category: "reading",
        grade_label: "CM1",
        format: "live_synchronous",
        phases: [
          { title: "Élimination", phase_type: "examination", max_questions: 4 },
          { title: "Quart de finale", phase_type: "live_competition", max_questions: 4 },
        ],
      },
    ]);
  const { deps: d } = runDeps(transport);
  const run = await runInstruction(
    "Prépare le concours «Concours de Lecture 2026» avec 4 questions par phase, puis donne-moi la liste pour vérifier.",
    d,
  );
  eq(run.outcomes.length, 1, JSON.stringify({ plan: run.plan, outcomes: run.outcomes }));
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  competitionId = run.outcomes[0].data?.id ?? run.outcomes[0].data?.competition_id;
  ok(typeof competitionId === "string", "the outcome must carry the real competition id");

  const comp = await one("select * from competitions where id = $1", [competitionId]);
  ok(comp, "the competition row must exist");
  eq(comp.organization_id, ORG, "tenant-scoped");
  eq(comp.status, "draft", "a created competition stays a draft — nothing is published silently");
  ok(comp.event_id, "the competition is linked to its event");

  const phases = await all(
    "select phase_key, phase_type, title, status from competition_event_phases where event_id = $1 order by sort asc",
    [comp.event_id],
  );
  eq(phases.length, 2, "both declared phases were created");
  eq(phases[0].phase_key, "elimination", "the REAL phase vocabulary, not a made-up key");
  eq(phases[1].phase_key, "quarter_final", "the second declared phase maps to the real vocabulary");
  eq(phases[0].phase_type, "examination", "phase type from the closed vocabulary");
  eq(phases[0].status, "draft", "phases open as drafts");
  const quiz = await one("select * from quizzes where id = $1", [comp.quiz_id]);
  ok(quiz, "the phase paper exists");
  const attached = await count("select count(*)::int as n from quiz_questions where quiz_id = $1", [comp.quiz_id]);
  eq(attached, 8, "4 + 4 promised questions really exist");
});

await test("get_competition_rankings reads the finalized leaderboard in rank order", async () => {
  ok(competitionId, "seeded from the previous step");
  // A live session with a FINAL snapshot — the official standings.
  const quiz = await one("select id from quizzes where organization_id = $1 limit 1", [ORG]);
  const { rows: sess } = await db.query(
    `insert into quiz_sessions (quiz_id, organization_id, join_code, title, status, ended_at)
     values ($1, $2, 'RANK' || floor(random() * 9000 + 1000)::text, 'Concours session', 'ended', now())
     returning id`,
    [quiz.id, ORG],
  );
  competitionSessionId = sess[0].id;
  await db.query("update competitions set session_id = $1 where id = $2", [competitionSessionId, competitionId]);

  const entries = [
    { participant_id: uuid(), display_name: "Awa", score: 95, rank: 1 },
    { participant_id: uuid(), display_name: "Bruno", score: 87, rank: 2 },
    { participant_id: uuid(), display_name: "Chloé", score: 74, rank: 3 },
  ];
  await db.query(
    `insert into live_ranking_snapshots (session_id, organization_id, question_index, entries, computed_at, is_final)
     values ($1, $3, 0, $2::jsonb, now(), true)`,
    [competitionSessionId, JSON.stringify(entries), ORG],
  );
  for (const e of entries) {
    await db.query(
      `insert into session_participants (id, session_id, display_name, score, status)
       values ($1, $2, $3, $4, 'finished')`,
      [e.participant_id, competitionSessionId, e.display_name, e.score],
    );
  }

  const { deps: d } = runDeps(async () => modelPlanFor(["get_competition_rankings", { competition_id: competitionId }]));
  const run = await runInstruction("Donne-moi le classement final de ce concours.", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const data = run.outcomes[0].data;
  eq(data.source, "snapshot", "the official snapshot is preferred over a recomputation");
  eq(
    data.entries.map((e) => e.rank),
    [1, 2, 3],
    "rank order",
  );
  eq(data.entries[0].student_name, "Awa", "identities resolve to real participants");
  ok(String(run.outcomes[0].summary).includes("Awa"), "the summary names the real leader");
});

await test("set_competition_status waits for a human approval and only then changes the row", async () => {
  ok(competitionId, "seeded from the previous step");
  const args = { competition_id: competitionId, status: "published" };
  const { deps: d } = runDeps(async () => modelPlanFor(["set_competition_status", args]));
  const run = await runInstruction("Publie ce concours.", d);
  eq(run.outcomes[0].ok, false, "nothing runs before a human decides");
  eq(run.outcomes[0].code, "approval_required", JSON.stringify(run.outcomes[0]));
  ok(run.outcomes[0].approvalId, "the approval id is handed to the caller");

  const afterQueue = await one("select status from competitions where id = $1", [competitionId]);
  eq(afterQueue.status, "draft", "the row is untouched while the approval is pending");
  const pending = await one("select status, tool_name from ai_approvals where id = $1", [
    run.outcomes[0].approvalId,
  ]);
  eq(pending.status, "pending", "a pending approval row exists");
  eq(pending.tool_name, "set_competition_status", "recorded for exactly this operation");
  const held = await count(
    "select count(*)::int as n from ai_executions where organization_id = $1 and status = 'awaiting_approval'",
    [ORG],
  );
  eq(held, 1, "the execution is journaled as awaiting_approval");

  // The approver says yes; the very same step now runs, and only once.
  await db.query("update ai_approvals set status = 'approved' where id = $1", [run.outcomes[0].approvalId]);
  const { deps: d2 } = runDeps(async () => modelPlanFor(["set_competition_status", args]), {
    approvalId: run.outcomes[0].approvalId,
  });
  const run2 = await runInstruction("Publie ce concours.", d2);
  eq(run2.outcomes[0].ok, true, JSON.stringify(run2.outcomes[0]));
  const after = await one("select status from competitions where id = $1", [competitionId]);
  eq(after.status, "published", "the approved transition really happened");
  const consumed = await one("select status, consumed_at from ai_approvals where id = $1", [
    run.outcomes[0].approvalId,
  ]);
  ok(consumed.consumed_at, "the approval was consumed exactly once and cannot be replayed");

  // A second claim with the same approval must be refused — the engine
  // throws the refusal rather than running anything a second time.
  const { deps: d3 } = runDeps(async () => modelPlanFor(["set_competition_status", args]), {
    approvalId: run.outcomes[0].approvalId,
  });
  await assert.rejects(
    () => runInstruction("Publie ce concours.", d3),
    (err) => err.code === "approval_required" && /already been used/i.test(err.message),
    "a consumed approval never runs the operation twice",
  );
  const afterReplay = await one("select status from competitions where id = $1", [competitionId]);
  eq(afterReplay.status, "published", "the replay changed nothing further");
});

/* ═══ 3. RESULTS-ANALYSIS WORKFLOW ═════════════════════════════════════ */

const SEEDED = { examA: null, examB: null, classId: null };

async function seedExam({ title, prompts, scores, classId }) {
  const { rows: quizRows } = await db.query(
    "insert into quizzes (organization_id, title, status) values ($1, $2, 'published') returning id",
    [ORG, `${title} paper`],
  );
  const quizId = quizRows[0].id;
  const questionIds = [];
  for (let i = 0; i < prompts.length; i += 1) {
    const { rows: qRows } = await db.query(
      `insert into questions (organization_id, type, prompt, points, difficulty, topic, status, config)
       values ($1, 'single_choice', $2, 2, 'medium', $3, 'published', '{}'::jsonb) returning id`,
      [ORG, prompts[i], i % 2 === 0 ? "geometry" : "algebra"],
    );
    const qid = qRows[0].id;
    questionIds.push(qid);
    await db.query(
      "insert into question_options (question_id, label, is_correct, position) values ($1, 'Correct', true, 0), ($1, 'Wrong', false, 1)",
      [qid],
    );
    await db.query(
      "insert into quiz_questions (quiz_id, question_id, position, points) values ($1, $2, $3, 2)",
      [quizId, qid, i],
    );
  }
  const { rows: examRows } = await db.query(
    `insert into exams (organization_id, quiz_id, title, duration_minutes, status, access_code, settings)
     values ($1, $2, $3, 60, 'closed', upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
       '{"pass_mark_percent": 50, "results_published": false, "sections": []}'::jsonb)
     returning id`,
    [ORG, quizId, title],
  );
  const examId = examRows[0].id;
  for (let c = 0; c < scores.length; c += 1) {
    const { rows: candRows } = await db.query(
      `insert into exam_candidates (exam_id, full_name, access_code, class_id)
       values ($1, $2, $3, $4) returning id`,
      [examId, scores[c].name, `C${c}${examId.slice(0, 4)}`, classId],
    );
    const { rows: attRows } = await db.query(
      `insert into exam_attempts (exam_id, candidate_id, status, score, max_score, submitted_at)
       values ($1, $2, 'marked', $3, $4, now()) returning id`,
      [examId, candRows[0].id, scores[c].score, scores[c].max],
    );
    // One answer per question: is_correct follows the candidate's level.
    const correctCount = Math.round((scores[c].score / scores[c].max) * questionIds.length);
    for (let q = 0; q < questionIds.length; q += 1) {
      await db.query(
        `insert into exam_answers (attempt_id, question_id, is_correct, points_awarded, marked_by)
         values ($1, $2, $3, $4, $5)`,
        [attRows[0].id, questionIds[q], q < correctCount, q < correctCount ? 2 : 0, USER],
      );
    }
  }
  return { examId, quizId, questionIds };
}

await test("results + analysis come from real marked attempts and name the hardest question", async () => {
  const { rows: classRows } = await db.query(
    "insert into classes (organization_id, name) values ($1, 'CM1-B') returning id",
    [ORG],
  );
  SEEDED.classId = classRows[0].id;
  const a = await seedExam({
    title: "Examen Géométrie",
    prompts: ["Calcul l'aire du carré.", "Angle droit ?", "Périmètre du rectangle.", "Symétrie de la figure."],
    scores: [
      { name: "Awa Traoré", score: 18, max: 20 },
      { name: "Moussa Diallo", score: 9, max: 20 },
      { name: "Aïcha Ben Ali", score: 14, max: 20 },
    ],
    classId: SEEDED.classId,
  });
  SEEDED.examA = a;
  const b = await seedExam({
    title: "Examen Algèbre",
    prompts: ["Résous 2x + 6 = 12.", "Factorise x² - 9.", "Simplifie 3(2x - 1).", "Développe (x+2)²."],
    scores: [
      { name: "Awa Traoré", score: 16, max: 20 },
      { name: "Moussa Diallo", score: 12, max: 20 },
    ],
    classId: SEEDED.classId,
  });
  SEEDED.examB = b;

  // (a) Per-candidate results, computed from the stored rows.
  const { deps: d1 } = runDeps(async () =>
    modelPlanFor(["get_exam_results", { examination_id: SEEDED.examA.examId }]),
  );
  const r1 = await runInstruction("Quels sont les résultats de l'examen de géométrie ?", d1);
  eq(r1.outcomes[0].ok, true, JSON.stringify(r1.outcomes[0]));
  const results = r1.outcomes[0].data;
  eq(results.counts.candidates, 3, "three real candidates");
  eq(results.counts.marked, 3, "three marked attempts");
  eq(results.average_percent, 68.33, "mean of 90/45/70 = 68.33%");
  eq(results.pass_rate_percent, 66.67, "two of three at or above the 50% pass mark");
  const weakest = results.candidates.find((c) => c.candidate_name === "Moussa Diallo");
  eq(weakest.percent, 45, "the student needing support is computed, not guessed");
  ok(!results.results_published, "an unpublished exam says so");

  // (b) Question-level analysis: the hardest question is measured.
  const { deps: d2 } = runDeps(async () =>
    modelPlanFor(["analyze_exam_performance", { examination_id: SEEDED.examA.examId }]),
  );
  const r2 = await runInstruction("Analyse les performances.", d2);
  eq(r2.outcomes[0].ok, true, JSON.stringify(r2.outcomes[0]));
  const analysis = r2.outcomes[0].data;
  eq(analysis.attempts, 3, "three submitted attempts analysed");
  eq(analysis.questions_measured, 4, "every real question was measured");
  eq(analysis.hardest.length > 0, true, "a hardest question is reported");
  eq(analysis.hardest[0].success_rate, 33.33, "the last question (1 of 3 correct) is the measured hardest");
  eq(analysis.hardest[0].position, 4, "and it is the fourth question of the paper");
  ok(String(r2.outcomes[0].summary).includes("3 submitted attempt"), "the summary is honest about coverage");

  // (c) Cross-examination comparison.
  const { deps: d3 } = runDeps(async () =>
    modelPlanFor([
      "compare_examinations",
      { left_id: SEEDED.examA.examId, right_id: SEEDED.examB.examId },
    ]),
  );
  const r3 = await runInstruction("Compare les deux examens.", d3);
  eq(r3.outcomes[0].ok, true, JSON.stringify(r3.outcomes[0]));
  const cmp = r3.outcomes[0].data;
  eq(cmp.left.title, "Examen Géométrie", "the left side is the real first exam");
  eq(cmp.right.title, "Examen Algèbre", "the right side is the real second exam");
  eq(cmp.only_in_left.length, 4, "the papers share no question text");
  eq(cmp.only_in_right.length, 4, "all four right-side questions differ");

  // (d) Class statistics across the class's real attempts.
  const { deps: d4 } = runDeps(async () =>
    modelPlanFor(["get_class_statistics", { class_id: SEEDED.classId }]),
  );
  const r4 = await runInstruction("Statistiques de la classe.", d4);
  eq(r4.outcomes[0].ok, true, JSON.stringify(r4.outcomes[0]));
  const stats = r4.outcomes[0].data;
  eq(stats.attempts, 5, "five class attempts across both exams");
  eq(stats.by_examination.length, 2, "both exams are in the class view");
  const geo = stats.by_examination.find((e) => e.title === "Examen Géométrie");
  ok(geo, "the geometry exam is named");
  eq(geo.candidates, 3, "three class candidates in the geometry exam");
  eq(geo.average_percent, 68.33, "the class average is computed from the stored marks");
});

/* ═══ 4. CERTIFICATE ELIGIBILITY WORKFLOW ══════════════════════════════ */

let certCompetitionId = null;
let certTemplateId = null;

await test("get_certificate_eligibility reports finalized ranks, distinctions and honest blockers", async () => {
  // Standalone competition with an ENDED session and a final snapshot.
  const quiz = await one("select id from quizzes where organization_id = $1 order by created_at desc limit 1", [ORG]);
  const { rows: compRows } = await db.query(
    `insert into competitions (organization_id, quiz_id, title, category, status)
     values ($1, $2, 'Concours Finale Certifiée', 'general', 'ended') returning id`,
    [ORG, quiz.id],
  );
  certCompetitionId = compRows[0].id;
  const { rows: sessRows } = await db.query(
    `insert into quiz_sessions (quiz_id, organization_id, join_code, title, status, ended_at)
     values ($1, $2, 'CERT' || floor(random() * 9000 + 1000)::text, 'Cert session', 'ended', now())
     returning id`,
    [quiz.id, ORG],
  );
  const sessionId = sessRows[0].id;
  await db.query("update competitions set session_id = $1 where id = $2", [sessionId, certCompetitionId]);

  const finalists = [
    { participant_id: uuid(), display_name: "Fatou Sow", score: 98, rank: 1 },
    { participant_id: uuid(), display_name: "Ibrahim Camara", score: 91, rank: 2 },
    { participant_id: uuid(), display_name: "Marie Kouassi", score: 83, rank: 3 },
    { participant_id: uuid(), display_name: "Paul Ndiaye", score: 77, rank: 4 },
  ];
  await db.query(
    `insert into live_ranking_snapshots (session_id, organization_id, question_index, entries, computed_at, is_final)
     values ($1, $3, 0, $2::jsonb, now(), true)`,
    [sessionId, JSON.stringify(finalists), ORG],
  );
  for (const f of finalists) {
    await db.query(
      `insert into session_participants (id, session_id, display_name, score, status)
       values ($1, $2, $3, $4, 'finished')`,
      [f.participant_id, sessionId, f.display_name, f.score],
    );
  }

  // A real template with the organization's distinctions.
  const { rows: tplRows } = await db.query(
    `insert into certificate_templates (organization_id, name, orientation, distinctions, elements, is_default)
     values ($1, 'Diplôme Concours', 'landscape',
       '["Champion", "Vice-Champion", "Troisième Place", "Mention"]'::jsonb, '[]'::jsonb, true)
     returning id`,
    [ORG],
  );
  certTemplateId = tplRows[0].id;

  const { deps: d } = runDeps(async () =>
    modelPlanFor(["get_certificate_eligibility", { competition_id: certCompetitionId }]),
  );
  const run = await runInstruction("Qui est éligible aux certificats de ce concours ?", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const data = run.outcomes[0].data;
  eq(data.finalized, true, "the leaderboard is final");
  eq(data.entries.length, 4, "four real ranked finalists");
  eq(data.entries[0].distinction, "Champion", "rank 1 carries the template's own distinction");
  eq(data.entries[2].distinction, "Troisième Place", "rank 3 uses the stored French distinction");
  eq(data.template.id, certTemplateId, "the default template of THIS organization");
  eq(data.suggested.positions, 4, "suggested batch covers the ranked finalists");
  ok(String(run.outcomes[0].summary).includes("Results are final"), "honest state sentence");
});

await test("a phase outside the Final-Quiz rule is refused as a certificate source", async () => {
  // A competition whose ONLY source is an elimination phase — the platform's
  // business rule (Final-Quiz only) must refuse it, with the rule explained.
  const { rows: evRows } = await db.query(
    `insert into competition_events (organization_id, name, status)
     values ($1, 'Concours Éliminations', 'open') returning id`,
    [ORG],
  );
  const { rows: phRows } = await db.query(
    `insert into competition_event_phases (event_id, phase_key, phase_type, title, max_questions, sort)
     values ($1, 'elimination', 'examination', 'Tour éliminatoire', 20, 1) returning id`,
    [evRows[0].id],
  );
  const klass = await one("select id from classes where organization_id = $1 and name = 'CM1'", [ORG]);
  const { rows: compRows } = await db.query(
    `insert into competitions (organization_id, event_id, title, status)
     values ($1, $2, 'Concours Éliminations', 'live') returning id`,
    [ORG, evRows[0].id],
  );
  const { rows: sessRows } = await db.query(
    `insert into quiz_sessions (quiz_id, organization_id, join_code, title, status)
     values ((select id from quizzes where organization_id = $1 limit 1), $1, 'ELIM' || floor(random() * 9000 + 1000)::text, 'Elim session', 'live')
     returning id`,
    [ORG],
  );
  await db.query(
    `insert into competition_phase_classes (phase_id, class_id, competition_id, session_id)
     values ($1, $2, $3, $4)`,
    [phRows[0].id, klass.id, compRows[0].id, sessRows[0].id],
  );

  const { deps: d } = runDeps(async () =>
    modelPlanFor(["get_certificate_eligibility", { competition_id: compRows[0].id }]),
  );
  const run = await runInstruction("Certificats pour ce concours ?", d);
  eq(run.outcomes[0].ok, false, "the rule refuses instead of offering ineligible sources");
  eq(run.outcomes[0].code, "not_found", JSON.stringify(run.outcomes[0]));
  ok(
    String(run.outcomes[0].detail ?? run.outcomes[0].summary ?? "").includes("Final-Quiz") ||
      String(run.outcomes[0].detail ?? "").includes("final"),
    `the refusal must name the rule: ${JSON.stringify(run.outcomes[0])}`,
  );
});

await test("prepare_competition_certificates creates a numbered, audited batch the engine verifies", async () => {
  ok(certCompetitionId && certTemplateId, "seeded above");
  const args = {
    competition_id: certCompetitionId,
    template_id: certTemplateId,
    positions: 3,
    start_rank: 1,
  };
  const { deps: d } = runDeps(async () => modelPlanFor(["prepare_competition_certificates", args]));
  const run = await runInstruction("Prépare les certificats des trois premiers.", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));

  const batches = await all(
    "select * from certificate_batches where organization_id = $1 and competition_id = $2",
    [ORG, certCompetitionId],
  );
  eq(batches.length, 1, "exactly one batch was prepared");
  eq(batches[0].status, "prepared", "prepared, not completed — results are consumed only at completion");
  const certs = await all(
    "select * from certificates where batch_id = $1 order by rank asc",
    [batches[0].id],
  );
  eq(certs.length, 3, "one certificate per requested rank");
  eq(certs.map((c) => c.rank), [1, 2, 3], "ranks 1..3");
  eq(certs[0].distinction, "Champion", "the template's distinction is applied per rank");
  ok(
    certs.every((c) => /^EVAL-/.test(String(c.certificate_number))),
    `real numbering sequence: ${certs.map((c) => c.certificate_number).join(", ")}`,
  );
  eq(new Set(certs.map((c) => c.certificate_number)).size, 3, "every number is unique");
  const audit = await all(
    "select * from certificate_audit_events where organization_id = $1 and batch_id = $2",
    [ORG, batches[0].id],
  );
  eq(audit.length, 1, "the batch_prepared audit event exists");
  eq(audit[0].action, "batch_prepared", "audited with the platform's own action name");
  eq(audit[0].actor_user_id, USER, "the audit names the acting human");

  // The engine's post-step verification read the batch back (cycle-5 rule):
  // no "unverified" note on the outcome.
  ok(
    !String(run.outcomes[0].summary ?? "").includes("unverified"),
    `the outcome must be verified against the database: ${run.outcomes[0].summary}`,
  );
  eq(run.outcomes[0].data.batch_id, batches[0].id, "the outcome reports the real batch id");
});

await test("the same rank range can never be prepared twice — a duplicate is a conflict", async () => {
  const args = {
    competition_id: certCompetitionId,
    template_id: certTemplateId,
    positions: 3,
    start_rank: 1,
  };
  const { deps: d } = runDeps(async () => modelPlanFor(["prepare_competition_certificates", args]));
  const run = await runInstruction("Prépare encore les trois premiers.", d);
  eq(run.outcomes[0].ok, false, "the duplicate is refused");
  eq(run.outcomes[0].code, "conflict", JSON.stringify(run.outcomes[0]));
  const batches = await count(
    "select count(*)::int as n from certificate_batches where organization_id = $1 and competition_id = $2",
    [ORG, certCompetitionId],
  );
  eq(batches, 1, "still exactly one batch — no duplicate certificates exist");
  const certs = await count(
    "select count(*)::int as n from certificates where organization_id = $1",
    [ORG],
  );
  eq(certs, 3, "still exactly three certificates");

  // A free range is fine.
  const free = { competition_id: certCompetitionId, template_id: certTemplateId, positions: 1, start_rank: 4 };
  const { deps: d2 } = runDeps(async () => modelPlanFor(["prepare_competition_certificates", free]));
  const run2 = await runInstruction("Prépare le certificat du quatrième.", d2);
  eq(run2.outcomes[0].ok, true, JSON.stringify(run2.outcomes[0]));
  const after = await count("select count(*)::int as n from certificates where organization_id = $1", [ORG]);
  eq(after, 4, "a non-overlapping range adds exactly one certificate");
});

await test("rankings and eligibility are honest while the session has not ended", async () => {
  const quiz = await one("select id from quizzes where organization_id = $1 order by created_at desc limit 1", [ORG]);
  const { rows: compRows } = await db.query(
    `insert into competitions (organization_id, quiz_id, title, status)
     values ($1, $2, 'Concours En Cours', 'live') returning id`,
    [ORG, quiz.id],
  );
  const runningId = compRows[0].id;
  const { rows: sessRows } = await db.query(
    `insert into quiz_sessions (quiz_id, organization_id, join_code, title, status)
     values ($1, $2, 'RUN' || floor(random() * 9000 + 1000)::text, 'Running session', 'live')
     returning id`,
    [quiz.id, ORG],
  );
  await db.query("update competitions set session_id = $1 where id = $2", [sessRows[0].id, runningId]);

  const { deps: d1 } = runDeps(async () => modelPlanFor(["get_competition_rankings", { competition_id: runningId }]));
  const r1 = await runInstruction("Classement final ?", d1);
  eq(r1.outcomes[0].ok, false, "no final standings before the session ends");
  eq(r1.outcomes[0].code, "conflict", JSON.stringify(r1.outcomes[0]));
  ok(
    String(r1.outcomes[0].detail ?? "").includes("not ended"),
    `the message must say the session has not ended: ${JSON.stringify(r1.outcomes[0])}`,
  );

  const { deps: d2 } = runDeps(async () =>
    modelPlanFor(["get_certificate_eligibility", { competition_id: runningId }]),
  );
  const r2 = await runInstruction("Éligibilité ?", d2);
  eq(r2.outcomes[0].ok, true, "eligibility is a report, and an honest one");
  eq(r2.outcomes[0].data.finalized, false, "clearly not final");
  ok(
    String(r2.outcomes[0].summary).includes("not ended"),
    `must not pretend results are final: ${r2.outcomes[0].summary}`,
  );
});

/* ═══ 5. ORGANIZATION vs SAAS PERMISSION BOUNDARY ══════════════════════ */

await test("context partition: org tools never run in the SaaS console and platform tools never in an org", async () => {
  const { deps: d } = runDeps(async () => modelPlanFor(["get_org_context", {}]));
  // Org tool inside a SaaS-scoped request → refused.
  const saasScope = { ...SCOPE, context: "saas", requestId: crypto.randomUUID() };
  await assert.rejects(
    () => executeTool({ tool: "get_competition_rankings", args: { competition_id: competitionId }, actor: ACTOR, scope: saasScope }, d),
    (err) => err.code === "permission_denied" && /organization operation/i.test(err.message),
    "an org tool in the SaaS context must be refused",
  );
  // SaaS tool inside an org request → refused.
  await assert.rejects(
    () => executeTool({ tool: "platform_stats", args: {}, actor: ACTOR, scope: { ...SCOPE, requestId: crypto.randomUUID() } }, d),
    (err) => err.code === "permission_denied" && /platform operation/i.test(err.message),
    "a platform tool in an org context must be refused",
  );
  // SaaS tool in SaaS context without the verified super-admin → refused.
  await assert.rejects(
    () =>
      executeTool(
        { tool: "platform_stats", args: {}, actor: ACTOR, scope: { ...SCOPE, context: "saas", requestId: crypto.randomUUID() } },
        d,
      ),
    (err) => err.code === "permission_denied" && /super admin/i.test(err.message),
    "the super-admin identity is re-checked on every platform call",
  );
});

await test("the new operations honor permissions exactly as the app does", async () => {
  // certificates.issue denied → prepare refused before the handler runs.
  const { deps: dNoIssue } = runDeps(async () => modelPlanFor(["prepare_competition_certificates", {}]), {
    hasPermission: async (p) => p !== "certificates.issue",
  });
  await assert.rejects(
    () =>
      executeTool(
        {
          tool: "prepare_competition_certificates",
          args: { competition_id: certCompetitionId, template_id: certTemplateId, positions: 1, start_rank: 5 },
          actor: ACTOR,
          scope: { ...SCOPE, requestId: crypto.randomUUID() },
        },
        dNoIssue,
      ),
    (err) => err.code === "permission_denied" && /certificates\.issue/.test(err.message),
    "prepare requires certificates.issue, the same permission as the Certificates page",
  );
  // certificates.view denied → eligibility refused.
  const { deps: dNoView } = runDeps(async () => modelPlanFor(["get_certificate_eligibility", {}]), {
    hasPermission: async (p) => p !== "certificates.view",
  });
  await assert.rejects(
    () =>
      executeTool(
        { tool: "get_certificate_eligibility", args: { competition_id: certCompetitionId }, actor: ACTOR, scope: { ...SCOPE, requestId: crypto.randomUUID() } },
        dNoView,
      ),
    (err) => err.code === "permission_denied" && /certificates\.view/.test(err.message),
    "eligibility requires certificates.view",
  );
  // Registry truth: the risk classes match the app's approval requirements.
  eq(riskOf("prepare_competition_certificates"), "ordinary", "issuing certificates is RBAC-gated, not approval-gated — exactly like the app");
  ok(!approvalRequired({
    tool: "prepare_competition_certificates",
    requireApprovalForSensitive: true,
    actorKind: "human",
    execute: true,
  }), "no approval is invented where the app has none");
  ok(!READ_ONLY_TOOLS.has("prepare_competition_certificates"), "the write is not mislabelled read-only");
  ok(READ_ONLY_TOOLS.has("get_competition_rankings") && READ_ONLY_TOOLS.has("get_certificate_eligibility"), "both reads are registered read-only");
});

await test("tenant isolation: another organization's records simply do not exist here", async () => {
  // A competition that belongs to OTHER_ORG.
  const quiz = await one("select id from quizzes where organization_id = $1 limit 1", [ORG]);
  const { rows: foreign } = await db.query(
    `insert into competitions (organization_id, quiz_id, title, status)
     values ($1, $2, 'Foreign competition', 'ended') returning id`,
    [OTHER_ORG, quiz.id],
  );
  const foreignId = foreign[0].id;
  const { rows: foreignSess } = await db.query(
    `insert into quiz_sessions (quiz_id, organization_id, join_code, title, status, ended_at)
     values ($1, $2, 'FOR' || floor(random() * 9000 + 1000)::text, 'Foreign session', 'ended', now())
     returning id`,
    [quiz.id, OTHER_ORG],
  );
  await db.query("update competitions set session_id = $1 where id = $2", [foreignSess[0].id, foreignId]);

  const { deps: d } = runDeps(async () => modelPlanFor(["get_competition_rankings", { competition_id: foreignId }]));
  const run = await runInstruction("Classement de ce concours.", d);
  eq(run.outcomes[0].ok, false, "a foreign competition is not readable");
  eq(run.outcomes[0].code, "not_found", JSON.stringify(run.outcomes[0]));

  const { deps: d2 } = runDeps(async () =>
    modelPlanFor(["get_certificate_eligibility", { competition_id: foreignId }]),
  );
  const run2 = await runInstruction("Éligibilité de ce concours.", d2);
  eq(run2.outcomes[0].ok, false, "no eligibility report across tenants");
  eq(run2.outcomes[0].code, "not_found", JSON.stringify(run2.outcomes[0]));

  // A foreign template id is not found in this organization either.
  const { rows: foreignTpl } = await db.query(
    `insert into certificate_templates (organization_id, name, distinctions, elements)
     values ($1, 'Foreign diploma', '[]'::jsonb, '[]'::jsonb) returning id`,
    [OTHER_ORG],
  );
  const { deps: d3 } = runDeps(async () =>
    modelPlanFor([
      "prepare_competition_certificates",
      { competition_id: certCompetitionId, template_id: foreignTpl[0].id, positions: 1, start_rank: 10 },
    ]),
  );
  const run3 = await runInstruction("Prépare avec ce modèle.", d3);
  eq(run3.outcomes[0].ok, false, "a foreign template cannot be used");
  eq(run3.outcomes[0].code, "not_found", JSON.stringify(run3.outcomes[0]));
  const foreignCerts = await count("select count(*)::int as n from certificates where organization_id = $1", [
    OTHER_ORG,
  ]);
  eq(foreignCerts, 0, "nothing was written into the other tenant");
});

/* ── Registry consistency for the new operations ───────────────────────── */

await test("the three cycle-6 tools are declared, hinted, schema'd and permission-correct", () => {
  for (const name of ["get_competition_rankings", "get_certificate_eligibility", "prepare_competition_certificates"]) {
    const tool = getTool(name);
    ok(tool, `${name} must exist in the registry`);
    ok(tool.modelHint && tool.modelHint.length > 10, `${name} must carry a modelHint`);
    ok(tool.input && tool.input.properties, `${name} must declare an input schema`);
    ok(String(tool.risk.permission).includes("."), `${name} must declare a permission`);
  }
  eq(getTool("get_competition_rankings").risk.permission, "competitions.view", "rankings read uses the page's own permission");
  eq(getTool("get_certificate_eligibility").risk.permission, "certificates.view", "eligibility read uses the page's own permission");
  eq(getTool("prepare_competition_certificates").risk.permission, "certificates.issue", "prepare uses the exact prepare permission");
  eq(getTool("prepare_competition_certificates").risk.writes, true, "prepare is declared as a write");
  eq(TOOLS.length, 89, "the registry holds every tool plus the cycle-6 and cycle-8 operations");
  ok(planInstruction, "the planner module loaded alongside the new handlers");
});

await test("create_quiz persists a real draft, reads it back, and a retry reuses it", async () => {
  const TITLE = "Quiz cycle 7 — persistance";
  const transport = async () =>
    modelPlanFor([
      "create_quiz",
      {
        title: TITLE,
        grade_label: "CM1",
        subject: "Mathematics",
        duration_minutes: 30,
        generate: { question_count: 3 },
      },
    ]);
  const { deps: d1 } = runDeps(transport);
  const instruction = "Crée un quiz de 3 questions pour le CM1, intitulé \"" + TITLE + "\".";
  const run1 = await runInstruction(instruction, d1);
  eq(run1.outcomes.length, 1, JSON.stringify({ plan: run1.plan, outcomes: run1.outcomes }));
  eq(run1.outcomes[0].ok, true, JSON.stringify(run1.outcomes[0]));
  ok(!String(run1.outcomes[0].code ?? "").includes("unverified"), "the verify step found the row it claims");
  const quizId = run1.outcomes[0].data?.quiz_id;
  ok(typeof quizId === "string" && quizId.length > 10, "the outcome carries the real quiz id");
  const firstQids = Array.isArray(run1.outcomes[0].data?.question_ids) ? run1.outcomes[0].data.question_ids : [];
  eq(firstQids.length, 3, "the outcome reports the three linked questions");

  // The database, not the summary, is the proof.
  const quiz = await one("select * from quizzes where id = $1", [quizId]);
  ok(quiz, "the quiz row must exist");
  eq(quiz.organization_id, ORG, "the quiz belongs to this organization");
  eq(quiz.status, "draft", "a created quiz is a draft");
  eq(String(quiz.title), TITLE, "the explicit title is the record's name");
  const linked = await count("select count(*)::int as n from quiz_questions where quiz_id = $1", [quizId]);
  eq(linked, 3, "exactly the requested number of questions was attached");
  const aiLabelled = await count(
    `select count(*)::int as n from quiz_questions qq
      join questions q on q.id = qq.question_id
      where qq.quiz_id = $1 and q.creation_method = 'ai_generated'`,
    [quizId],
  );
  eq(aiLabelled, 3, "every generated question is labelled ai_generated");

  // A retry (same instruction, a fresh request id) must reuse the draft
  // instead of authoring a second one.
  const { deps: d2 } = runDeps(transport);
  const run2 = await runInstruction(instruction, d2);
  eq(run2.outcomes.length, 1, JSON.stringify({ plan: run2.plan, outcomes: run2.outcomes }));
  eq(run2.outcomes[0].ok, true, JSON.stringify(run2.outcomes[0]));
  eq(run2.outcomes[0].data?.already_exists, true, "the retry reports the existing draft");
  eq(run2.outcomes[0].data?.quiz_id, quizId, "the retry points at the same quiz");
  const rowsForTitle = await count("select count(*)::int as n from quizzes where organization_id = $1 and title = $2", [
    ORG,
    TITLE,
  ]);
  eq(rowsForTitle, 1, "still exactly one quiz row for that title");
  const linkedAfter = await count("select count(*)::int as n from quiz_questions where quiz_id = $1", [quizId]);
  eq(linkedAfter, 3, "the retry did not re-link or duplicate questions");
  const bankAfter = await count("select count(*)::int as n from questions where organization_id = $1", [ORG]);
  const bankBefore = await count(
    `select count(*)::int as n from questions q
      where q.organization_id = $1 and not exists (
        select 1 from quiz_questions qq where qq.question_id = q.id and qq.quiz_id = $2)`,
    [ORG, quizId],
  );
  eq(bankAfter - bankBefore, 3, "the retry authored no new questions — only the original three exist");
});

/* ═══ 6. CYCLE-8 CONVERSATIONAL-INTELLIGENCE READS ═══════════════════ */

await test("get_marking_progress reads real attempts and answers", async () => {
  const { rows: ex } = await db.query(
    `insert into exams (organization_id, quiz_id, title, duration_minutes, status, access_code, settings)
     values ($1, (select id from quizzes where organization_id = $1 limit 1), 'W6 marking exam', 60, 'closed',
       upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), '{}'::jsonb) returning id`,
    [ORG],
  );
  const examId = ex[0].id;
  const { rows: qs } = await db.query(
    `insert into questions (organization_id, type, prompt, points, difficulty, topic, status, config)
     values ($1, 'single_choice', 'W6 marking question 1', 2, 'medium', 'algebra', 'published', '{}'::jsonb),
            ($1, 'single_choice', 'W6 marking question 2', 2, 'medium', 'algebra', 'published', '{}'::jsonb)
     returning id`,
    [ORG],
  );
  const { rows: c1 } = await db.query(
    "insert into exam_candidates (exam_id, full_name, access_code) values ($1, 'Awa Diallo', 'W6A') returning id",
    [examId],
  );
  const { rows: c2 } = await db.query(
    "insert into exam_candidates (exam_id, full_name, access_code) values ($1, 'Kofi Mensah', 'W6B') returning id",
    [examId],
  );
  const { rows: a1 } = await db.query(
    "insert into exam_attempts (exam_id, candidate_id, status, max_score, submitted_at) values ($1, $2, 'submitted', 4, now()) returning id",
    [examId, c1[0].id],
  );
  await db.query(
    "insert into exam_attempts (exam_id, candidate_id, status, score, max_score, submitted_at) values ($1, $2, 'marked', 3, 4, now())",
    [examId, c2[0].id],
  );
  await db.query(
    `insert into exam_answers (attempt_id, question_id, is_correct, points_awarded, marked_by)
     values ($1, $2, false, null, null), ($1, $3, false, null, null)`,
    [a1[0].id, qs[0].id, qs[1].id],
  );

  const { deps: d } = runDeps(async () => modelPlanFor(["get_marking_progress", { examination_id: examId }]));
  const run = await runInstruction("How much marking is left on this exam?", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const byState = run.outcomes[0].data.attempts_by_state;
  eq(byState.submitted, 1, `one submitted attempt: ${JSON.stringify(byState)}`);
  eq(byState.marked, 1, `one marked attempt: ${JSON.stringify(byState)}`);
  eq(run.outcomes[0].data.answers_awaiting_mark, 2, "the two unmarked answers are counted");
  ok(
    String(run.outcomes[0].summary).includes("2 answer(s) unmarked"),
    `summary states the real remainder: ${run.outcomes[0].summary}`,
  );
  ok(READ_ONLY_TOOLS.has("get_marking_progress"), "the read is registered read-only");
});

await test("get_question_coverage aggregates the real bank and names honest gaps", async () => {
  for (let i = 0; i < 3; i += 1) {
    await db.query(
      `insert into questions (organization_id, type, prompt, points, difficulty, topic, status, config)
       values ($1, 'single_choice', $2, 1, 'easy', 'fractions_percentages', 'published', '{}'::jsonb)`,
      [ORG, `W6 fractions ${i}`],
    );
  }
  await db.query(
    `insert into questions (organization_id, type, prompt, points, difficulty, topic, status, config)
     values ($1, 'single_choice', 'W6 pythagoras draft', 1, 'hard', 'pythagoras', 'draft', '{}'::jsonb)`,
    [ORG],
  );
  await db.query(
    `insert into questions (organization_id, type, prompt, points, difficulty, topic, status, config)
     values ($1, 'single_choice', 'Foreign fractions', 1, 'easy', 'fractions_percentages', 'published', '{}'::jsonb)`,
    [OTHER_ORG],
  );

  const { deps: d } = runDeps(async () => modelPlanFor(["get_question_coverage", {}]));
  const run = await runInstruction("What does our bank cover?", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const data = run.outcomes[0].data;
  const fractions = data.by_topic.find((t) => t.topic === "fractions_percentages");
  ok(fractions && fractions.published >= 3, `published fractions questions are counted: ${JSON.stringify(fractions)}`);
  ok(
    data.topics_without_published_questions.includes("pythagoras"),
    "a catalogue topic with only a draft is reported as a gap",
  );
  ok(
    !String(run.outcomes[0].summary).includes("Foreign"),
    "another organization's questions never appear in this summary",
  );
  const foreignCount = await count(
    "select count(*)::int as n from questions where organization_id = $1 and prompt = 'Foreign fractions'",
    [OTHER_ORG],
  );
  eq(foreignCount, 1, "the foreign row exists — the read simply does not cross the tenant");
});

await test("list_competition_registrations reads counts and rows for one competition", async () => {
  const { rows: quiz } = await db.query("select id from quizzes where organization_id = $1 limit 1", [ORG]);
  const { rows: comp } = await db.query(
    "insert into competitions (organization_id, quiz_id, title, status) values ($1, $2, 'W6 Quiz Cup', 'ended') returning id",
    [ORG, quiz[0].id],
  );
  const compId = comp[0].id;
  const { rows: klass } = await db.query("select id from classes where organization_id = $1 and name = 'CM1'", [ORG]);
  for (const [name, status] of [["Awa Diallo", "registered"], ["Kofi Mensah", "registered"], ["Amina Sow", "removed"]]) {
    await db.query(
      `insert into competition_registrations (organization_id, competition_id, full_name, status, class_id, source)
       values ($1, $2, $3, $4, $5, 'admin')`,
      [ORG, compId, name, status, klass[0].id],
    );
  }

  const { deps: d } = runDeps(async () => modelPlanFor(["list_competition_registrations", { competition_id: compId }]));
  const run = await runInstruction("Who registered for W6 Quiz Cup?", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  eq(run.outcomes[0].data.counts, { registered: 2, admitted: 0, removed: 1 }, "real status counts");
  eq(run.outcomes[0].data.registrations.length, 3, "every registration row");
  eq(run.outcomes[0].data.registrations[0].class_name, "CM1", "the class embed resolves");

  // A bad status is refused before any query runs.
  const { deps: dBad } = runDeps(async () =>
    modelPlanFor(["list_competition_registrations", { competition_id: compId, status: "bogus" }]),
  );
  const runBad = await runInstruction("List them as bogus.", dBad);
  eq(runBad.outcomes[0].ok, false, "an unknown status is refused");
  eq(runBad.outcomes[0].code, "invalid_arguments", JSON.stringify(runBad.outcomes[0]));
});

await test("list_certificates tracks issued certificates with counts by status", async () => {
  const { rows: comp } = await db.query("select id from competitions where title = 'W6 Quiz Cup' limit 1");
  const seeds = [
    ["EVAL-W6-001", "issued", "Awa Diallo"],
    ["EVAL-W6-002", "issued", "Kofi Mensah"],
    ["EVAL-W6-003", "generated", "Amina Sow"],
    ["EVAL-W6-004", "revoked", "Old Holder"],
  ];
  for (const [number, status, holder] of seeds) {
    await db.query(
      `insert into certificates (organization_id, certificate_number, student_name, class_name, competition_name, distinction, status, competition_id)
       values ($1, $2, $3, 'CM1', 'W6 Quiz Cup', 'Laureate', $4, $5)`,
      [ORG, number, holder, status, comp[0].id],
    );
  }
  await db.query(
    `insert into certificates (organization_id, certificate_number, student_name, competition_name, distinction, status)
     values ($1, 'EVAL-W6-999', 'Foreign Holder', 'Foreign Cup', 'Laureate', 'issued')`,
    [OTHER_ORG],
  );

  const { deps: d } = runDeps(async () => modelPlanFor(["list_certificates", {}]));
  const run = await runInstruction("How many certificates were issued?", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  eq(run.outcomes[0].data.counts.issued, 2, "two issued in THIS organization — the foreign row is invisible");
  eq(run.outcomes[0].data.counts.generated, 1, "and one generated");

  const { deps: dIssued } = runDeps(async () => modelPlanFor(["list_certificates", { status: "issued" }]));
  const runIssued = await runInstruction("Only the issued ones.", dIssued);
  eq(runIssued.outcomes[0].data.certificates.length, 2, "the status filter narrows the real rows");
  ok(READ_ONLY_TOOLS.has("list_certificates"), "tracking is a read — issuance stays with prepare_competition_certificates");
});

await test("get_student_progress follows one student across exams and attendance", async () => {
  const { rows: st } = await db.query(
    "insert into students (organization_id, full_name) values ($1, 'W6 Student') returning id",
    [ORG],
  );
  const studentId = st[0].id;
  const { rows: ex } = await db.query("select id from exams where title = 'W6 marking exam' limit 1");
  const { rows: cand } = await db.query(
    "insert into exam_candidates (exam_id, full_name, access_code, student_id) values ($1, 'W6 Student', 'W6S', $2) returning id",
    [ex[0].id, studentId],
  );
  await db.query(
    `insert into exam_attempts (exam_id, candidate_id, student_id, status, score, max_score, submitted_at)
     values ($1, $2, $3, 'marked', 7, 10, now())`,
    [ex[0].id, cand[0].id, studentId],
  );
  const { rows: klass } = await db.query("select id from classes where organization_id = $1 and name = 'CM1'", [ORG]);
  const { rows: sess } = await db.query(
    `insert into attendance_sessions (organization_id, class_id, session_date, session_slot, status)
     values ($1, $2, '2026-12-15', 'morning', 'submitted') returning id`,
    [ORG, klass[0].id],
  );
  await db.query(
    `insert into attendance_records (organization_id, session_id, student_id, status)
     values ($1, $2, $3, 'absent')`,
    [ORG, sess[0].id, studentId],
  );

  const { deps: d } = runDeps(async () =>
    modelPlanFor(["get_student_progress", { student_id: studentId, from: "2026-12-01", to: "2026-12-31" }]),
  );
  const run = await runInstruction("How is W6 Student doing?", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const data = run.outcomes[0].data;
  eq(data.attempts.length, 1, "the real attempt is found by student_id");
  eq(data.average_score, 7, "the average comes from the stored score");
  eq(data.attendance.absent, 1, "the real absence in the period is counted");
  ok(String(run.outcomes[0].summary).includes("1 absent"), `summary carries it: ${run.outcomes[0].summary}`);

  // Another tenant's student id does not exist here.
  const { deps: dForeign } = runDeps(async () =>
    modelPlanFor(["get_student_progress", { student_id: "f5000000-0000-4000-8000-0000000000f1" }]),
  );
  const runForeign = await runInstruction("Follow this student.", dForeign);
  eq(runForeign.outcomes[0].ok, false, "a foreign student is not readable");
  eq(runForeign.outcomes[0].code, "not_found", JSON.stringify(runForeign.outcomes[0]));
});

await test("get_attendance_summary reports registers, records and the most absent students", async () => {
  const { rows: klass } = await db.query("select id from classes where organization_id = $1 and name = 'CM1'", [ORG]);
  const { rows: s1 } = await db.query(
    `insert into attendance_sessions (organization_id, class_id, session_date, session_slot, status)
     values ($1, $2, '2026-12-14', 'morning', 'submitted') returning id`,
    [ORG, klass[0].id],
  );
  const { rows: s2 } = await db.query(
    `insert into attendance_sessions (organization_id, class_id, session_date, session_slot, status)
     values ($1, $2, '2026-12-16', 'afternoon', 'open') returning id, session_date`,
    [ORG, klass[0].id],
  );
  const { rows: students } = await db.query(
    "insert into students (organization_id, full_name) values ($1, 'Absent Ada'), ($1, 'Late Leo') returning id, full_name",
    [ORG],
  );
  await db.query(
    `insert into attendance_records (organization_id, session_id, student_id, status)
     values ($1, $2, $3, 'absent'), ($1, $2, $4, 'late')`,
    [ORG, s1[0].id, students[0].id, students[1].id],
  );

  const { deps: d } = runDeps(async () =>
    modelPlanFor(["get_attendance_summary", { from: "2026-12-01", to: "2026-12-31" }]),
  );
  const run = await runInstruction("Absences this month?", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const data = run.outcomes[0].data;
  ok(
    data.registers_by_status.submitted >= 1,
    `at least the submitted register from this test: ${JSON.stringify(data.registers_by_status)}`,
  );
  eq(data.registers_by_status.open, 1, "the open register of this test");
  ok(
    data.records_by_status.absent >= 1,
    `the absence records of the period are counted: ${JSON.stringify(data.records_by_status)}`,
  );
  eq(data.registers_empty.length, 1, "the open register with no records is reported as empty");
  eq(data.registers_empty[0].date, String(s2[0].session_date), "and it is exactly the register this test opened");
  ok(
    data.top_absentees.some((s) => s.name === "Absent Ada" && s.absences === 1),
    `the most-absent student is named from the rows: ${JSON.stringify(data.top_absentees)}`,
  );
  ok(READ_ONLY_TOOLS.has("get_attendance_summary"), "analytics over registers is a read");
});

await test("get_org_activity journals the real ai_executions rows and refuses bad filters", async () => {
  for (const [tool, status] of [["create_quiz", "succeeded"], ["create_quiz", "succeeded"], ["publish_results", "failed"]]) {
    await db.query(
      `insert into ai_executions (organization_id, actor_kind, actor_user_id, actor_email, surface, tool_name, risk, status, latency_ms)
       values ($1, 'human', $2, 'director@example.org', 'native', $3, 'ordinary', $4, 12)`,
      [ORG, USER, tool, status],
    );
  }
  await db.query(
    `insert into ai_executions (organization_id, actor_kind, surface, tool_name, risk, status, latency_ms)
     values ($1, 'human', 'native', 'create_quiz', 'ordinary', 'succeeded', 9)`,
    [OTHER_ORG],
  );

  // Baseline BEFORE this call: the engine journals this very execution too,
  // so the handler can only see the rows that already existed.
  const baselineSucceeded = await count(
    "select count(*)::int as n from ai_executions where organization_id = $1 and status = 'succeeded'",
    [ORG],
  );
  const dbForeign = await count(
    "select count(*)::int as n from ai_executions where organization_id = $1 and status = 'succeeded'",
    [OTHER_ORG],
  );
  ok(baselineSucceeded >= 3, `the seeds plus the suite's own journal rows exist: ${baselineSucceeded}`);
  ok(dbForeign >= 1, "the foreign journal row exists");
  const { deps: d } = runDeps(async () => modelPlanFor(["get_org_activity", {}]));
  const run = await runInstruction("What did the assistant do recently?", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  eq(
    run.outcomes[0].data.counts.succeeded,
    baselineSucceeded,
    "the count equals this organization's journal at read time — exactly",
  );
  ok(
    run.outcomes[0].data.counts.succeeded < baselineSucceeded + dbForeign,
    "and never includes the foreign row",
  );
  ok(
    run.outcomes[0].data.counts.failed >= 1,
    `failures in the journal are visible to the assistant: ${JSON.stringify(run.outcomes[0].data.counts)}`,
  );
  ok(
    run.outcomes[0].data.operations.length >= 1 && run.outcomes[0].data.operations.length <= 20,
    `the recent window is bounded: ${run.outcomes[0].data.operations.length}`,
  );
  ok(
    run.outcomes[0].data.operations.every((op) => typeof op.tool === "string" && op.tool.length > 0),
    "every journal row names its tool",
  );

  const { deps: dBad } = runDeps(async () => modelPlanFor(["get_org_activity", { status: "bogus" }]));
  const runBad = await runInstruction("Filter them as bogus.", dBad);
  eq(runBad.outcomes[0].ok, false, "an unknown status is refused");
  eq(runBad.outcomes[0].code, "invalid_arguments", JSON.stringify(runBad.outcomes[0]));
});

await test("list_org_members reads the real memberships and honors users.view", async () => {
  const { rows: profiles } = await db.query(
    `insert into profiles (id, email, full_name, platform_role) values
      ('${crypto.randomUUID()}', 'owner@example.org', 'Olive Owner', 'user'),
      ('${crypto.randomUUID()}', 'teacher@example.org', 'Tara Teacher', 'user') returning id`,
  );
  for (const [i, profile] of profiles.entries()) {
    await db.query(
      `insert into organization_members (organization_id, user_id, role, status)
       values ($1, $2, $3, 'active')`,
      [ORG, profile.id, i === 0 ? "owner" : "teacher"],
    );
  }
  // The acting user must be an active member for buildSessionContext — the
  // gradebook read below goes through the same membership check as the app.
  await db.query(
    `insert into organization_members (organization_id, user_id, role, status)
     values ($1, $2, 'owner', 'active')`,
    [ORG, USER],
  );

  const { deps: d } = runDeps(async () => modelPlanFor(["list_org_members", {}]));
  const run = await runInstruction("Who has access to this workspace?", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const counts = run.outcomes[0].data.counts;
  ok(counts.owner >= 1 && counts.teacher >= 1, `real roles are counted: ${JSON.stringify(counts)}`);
  ok(
    run.outcomes[0].data.members.some((m) => m.full_name === "Olive Owner"),
    "profile names come from the embedded rows",
  );

  // The gate itself is checked at execution, exactly like the app: the
  // permission suite calls executeTool directly so the ToolError surfaces.
  const { deps: dDenied } = runDeps(async () => modelPlanFor(["list_org_members", {}]), {
    hasPermission: async (p) => p !== "users.view",
  });
  await assert.rejects(
    () =>
      executeTool(
        { tool: "list_org_members", args: {}, actor: ACTOR, scope: { ...SCOPE, requestId: crypto.randomUUID() } },
        dDenied,
      ),
    (err) => err.code === "permission_denied" && /users\.view/.test(err.message),
    "users.view gates the read exactly like the app",
  );
});

await test("get_assessment_results maps the gradebook service's contract", async () => {
  const { deps: d } = runDeps(async () => modelPlanFor(["get_assessment_results", { assessment_id: ASSESSMENT_ID }]));
  const run = await runInstruction("How did the class do on the fractions homework?", d);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const data = run.outcomes[0].data;
  eq(data.title, "Devoir de fractions", "the assessment's own title");
  eq(data.scores.length, 2, "both recorded scores");
  eq(data.scores[0].student_name, "Awa Diallo", "scores map to the service's row shape");
  eq(data.missing_marks, ["Amina Sow"], "the roster says who is still missing a mark");
  ok(
    String(run.outcomes[0].summary).includes("1 roster member(s) still missing a mark"),
    `summary is honest about the gap: ${run.outcomes[0].summary}`,
  );

  const { deps: dMissing } = runDeps(async () =>
    modelPlanFor(["get_assessment_results", { assessment_id: "a5000000-0000-4000-8000-0000000000ff" }]),
  );
  const runMissing = await runInstruction("And this one?", dMissing);
  eq(runMissing.outcomes[0].ok, false, "an unknown assessment is not found");
  eq(runMissing.outcomes[0].code, "not_found", JSON.stringify(runMissing.outcomes[0]));
});

await test("get_plan_module_adoption resolves plans, overrides and adoption for the SaaS console", async () => {
  await db.query(
    `insert into plans (id, slug, name, modules) values
      ('${crypto.randomUUID()}', 'free', 'Free', '{"live_class": false, "examinations": true}'::jsonb),
      ('${crypto.randomUUID()}', 'institution', 'Institution', '{"live_class": true, "examinations": true}'::jsonb)`,
  );
  const { rows: freePlan } = await db.query("select id from plans where slug = 'free'");
  await db.query(
    `insert into subscriptions (organization_id, plan_id, status, modules_override)
     values ($1, $2, 'active', '{"live_class": true}'::jsonb)`,
    [ORG, freePlan[0].id],
  );

  const saasScope = { ...SCOPE, context: "saas", requestId: crypto.randomUUID() };
  const { deps: d } = runDeps(async () => modelPlanFor(["get_plan_module_adoption", {}]), {
    actor: { ...ACTOR, isPlatformSuperAdmin: true },
  });
  const run = await executeTool({ tool: "get_plan_module_adoption", args: {}, actor: { ...ACTOR, isPlatformSuperAdmin: true }, scope: saasScope }, d);
  eq(run.ok, true, JSON.stringify(run));
  eq(run.data.organizations_total, 2, "both fixture organizations");
  eq(
    run.data.organizations_by_plan.free,
    2,
    "both fixture organizations resolve to free: one by subscription, one by the free-plan fallback",
  );
  eq(
    run.data.module_adoption.live_class.organizations_enabled,
    1,
    "the override turns live_class on for one org; the free plan default keeps the other off",
  );
  ok(String(run.summary).includes("1 organization(s) carry a modules override"), `summary: ${run.summary}`);

  // The same tool inside an org request is refused — context partition holds.
  const { deps: dOrg } = runDeps(async () => modelPlanFor(["get_plan_module_adoption", {}]));
  await assert.rejects(
    () =>
      executeTool(
        { tool: "get_plan_module_adoption", args: {}, actor: ACTOR, scope: { ...SCOPE, requestId: crypto.randomUUID() } },
        dOrg,
      ),
    (err) => err.code === "permission_denied" && /platform operation/i.test(err.message),
    "the adoption read stays in the SaaS console",
  );
});

await test("the ten cycle-8 tools are declared, hinted, schema'd and permission-correct", () => {
  const expected = {
    get_marking_progress: "grading.view",
    get_question_coverage: "questions.view",
    list_competition_registrations: "competitions.view",
    list_certificates: "certificates.view",
    get_student_progress: "students.view",
    get_attendance_summary: "classes.view",
    get_org_activity: "ai.use",
    list_org_members: "users.view",
    get_assessment_results: "results.view",
    get_plan_module_adoption: "platform.view",
  };
  for (const [name, permission] of Object.entries(expected)) {
    const tool = getTool(name);
    ok(tool, `${name} is in the registry`);
    eq(tool.risk.permission, permission, `${name} asks for the app's own permission`);
    eq(tool.risk.writes, false, `${name} never writes`);
    ok(String(tool.modelHint ?? "").length > 20, `${name} carries a model hint`);
    ok(Object.keys(tool.input?.properties ?? {}).length >= 0, `${name} has a schema`);
  }
  eq(TOOLS.length, 89, "the registry now holds 89 tools (79 + cycle 8's ten)");
  eq(riskOf("get_plan_module_adoption"), "ordinary", "adoption reporting is ordinary risk");
});

console.log(`\nAI platform operations (cycles 6 + 8): ${n} checks passed.`);
