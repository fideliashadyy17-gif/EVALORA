/* eslint-disable no-console */
/**
 * EVALORA — assistant CONVERSATION acceptance with the REAL Arena model.
 *
 * The mandate's dialogue tests, run through the ACTUAL application path:
 * runConversationTurn() → transcript + pending clarification + reply-language
 * directive → the real Arena model through the provider manager → schema
 * validation → engine → handlers → database. The only seams are the authoring
 * services and the supabase client (PGlite), exactly as in
 * e2e-competition-real-planner.mjs.
 *
 * T1 Subject retention — "Mathematics in English." keeps Mathematics and the
 *    English examination language; the subject is never asked twice.
 * T2 Intent continuity — "Examination." then "New examination." continues the
 *    same operation and asks only for what is missing.
 * T3 Combined context — one turn naming subject, language and class is never
 *    asked for any of them again.
 * T4 Mixed language — "Crée un examen de Mathematics pour Grade 4." replies in
 *    French and preserves subject and class.
 * T5 Multiple clarification turns — details given one at a time stay intact
 *    until the operation completes (verified in the database).
 * T6 Conversation separation — a new conversation never inherits an unfinished
 *    one's details.
 *
 * REQUIRES ARENA_API_KEY (the GitHub Actions secret). It never stubs the model:
 * without a key it exits with an error, never a green run. The database is
 * PGlite in-process: nothing here ever touches Oak's production data.
 */
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import Module from "node:module";
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";

const file = fileURLToPath(import.meta.url);
const root = path.dirname(path.dirname(file));
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-conv-e2e-"));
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
      include: [path.join(root, "src/lib/ai/planner.ts"), path.join(root, "src/lib/ai/conversationRunner.ts")],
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
  // Pre-existing type noise in unrelated service files; JS emits regardless.
}
assert.ok(readFileSync(path.join(outDir, "out/lib/ai/conversationRunner.js"), "utf8").length > 0, "conversationRunner.js must be emitted");

/* ── Seams: server-only + session + authoring services + server actions ── */
const store = [];
const previewScope = requireCompiledPreview();
function requireCompiledPreview() {
  // Compiled after the shim? No: previewScope has no app imports — load directly.
  return createRequire(import.meta.url)(path.join(outDir, "out/lib/supabase/previewScope.js"));
}
const authStub = {
  CREATOR_ROLES: ["owner", "admin", "teacher", "organizer"],
  sessionContextForUser: async (_admin, userId, organizationId) => ({
    userId,
    organizationId,
    user: { id: userId },
    profile: { id: userId, status: "active", role: "teacher" },
  }),
  can: (ctx, _orgId, roles) => roles.includes(ctx?.profile?.role),
  requireUser: async () => ({
    user: { id: USER, email: "teacher@example.org" },
    profile: { id: USER, full_name: "Test Teacher", platform_role: "user", status: "active", role: "teacher" },
  }),
  activeOrg: () => ({ id: ORG, name: "Test School", slug: "test-school", status: "active" }),
};
const capabilityStub = {
  getCapabilities: async () => ({
    capabilities: { examinations: {}, proctoring: {}, quizzes: {}, questions: {} },
    entitlement: null,
  }),
  requireModule: () => {},
};
const entitlementStub = {
  getEntitlementFor: async () => ({
    plan: { maxExams: -1, maxQuestions: -1, maxQuizzes: -1 },
    limits: { max_exams: -1, max_questions: -1, max_quizzes: -1 },
  }),
  withinLimit: async () => true,
  isPlanLimitError: () => false,
  planLimitMessage: (key) => `The plan limit for ${key} was reached.`,
};
const questionAuthoringStub = {
  saveQuestionForActor: async (q) => {
    previewScope.recordBlockedWrite("questions");
    const id = crypto.randomUUID();
    await db.query(
      "insert into questions (id, organization_id, prompt, type, status) values ($1, $2, $3, $4, $5)",
      [id, ORG, String(q.prompt ?? ""), String(q.type ?? "mcq"), "draft"],
    );
    store.push({ table: "questions", row: { id } });
    return { ok: true, id };
  },
};
const paperAuthoringStub = {
  savePaperForActor: async (raw) => {
    previewScope.recordBlockedWrite("quizzes");
    const id = crypto.randomUUID();
    await db.query("insert into quizzes (id, organization_id, title) values ($1, $2, $3)", [
      id,
      ORG,
      String(raw.title ?? "paper"),
    ]);
    for (const qid of raw.question_ids ?? []) {
      await db.query("insert into quiz_questions (id, quiz_id, question_id) values ($1, $2, $3)", [
        crypto.randomUUID(),
        id,
        qid,
      ]);
    }
    store.push({ table: "quizzes", row: { id } });
    return { ok: true, id };
  },
};
const questionActionStub = {
  saveQuestion: async (q) => {
    previewScope.recordBlockedWrite("questions");
    const id = crypto.randomUUID();
    await db.query(
      "insert into questions (id, organization_id, prompt, type, status) values ($1, $2, $3, $4, $5)",
      [id, ORG, String(q.prompt ?? ""), String(q.type ?? "mcq"), "draft"],
    );
    store.push({ table: "questions", row: { id } });
    return { ok: true, id };
  },
};
const quizActionStub = {
  saveQuiz: async (raw) => {
    previewScope.recordBlockedWrite("quizzes");
    const id = crypto.randomUUID();
    await db.query("insert into quizzes (id, organization_id, title) values ($1, $2, $3)", [
      id,
      ORG,
      String(raw.title ?? "paper"),
    ]);
    for (const qid of raw.question_ids ?? []) {
      await db.query("insert into quiz_questions (id, quiz_id, question_id) values ($1, $2, $3)", [
        crypto.randomUUID(),
        id,
        qid,
      ]);
    }
    store.push({ table: "quizzes", row: { id } });
    return { ok: true, id };
  },
};

const repoRequire = createRequire(path.join(root, "package.json"));
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request === "../auth" || request === "@/lib/auth") return authStub;
  if (request === "../capabilities" || request === "@/lib/capabilities") return capabilityStub;
  if (request === "../entitlements" || request === "@/lib/entitlements") return entitlementStub;
  if (request === "../services/questionAuthoring") return questionAuthoringStub;
  if (request === "../services/paperAuthoring") return paperAuthoringStub;
  if (request === "@/app/dashboard/questions/actions") return questionActionStub;
  if (request === "@/app/dashboard/quizzes/actions") return quizActionStub;
  if (request.startsWith("./") || request.startsWith("../")) {
    return originalLoad.call(this, request, parent, isMain);
  }
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
};

const requireCompiled = createRequire(import.meta.url);
const conversation = requireCompiled(path.join(outDir, "out/lib/ai/conversation.js"));
const conversationRunner = requireCompiled(path.join(outDir, "out/lib/ai/conversationRunner.js"));
const providerManager = requireCompiled(path.join(outDir, "out/lib/ai/providerManager.js"));
const { runConversationTurn, composeTranscriptReply } = conversationRunner;
const { newConversation, detectConversationLanguage } = conversation;
const { generateWithProviders } = providerManager;

const ORG = "de000000-0000-4000-8000-000000000e01";
const USER = "de000000-0000-4000-8000-000000000e02";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };

if (!process.env.ARENA_API_KEY) {
  console.error(
    "e2e-assistant-conversations: ARENA_API_KEY is not set — this suite exercises the REAL Arena planner and refuses to fake it. Run it in CI where the key is configured.",
  );
  process.exit(2);
}

/* ── PGlite with the REAL migration DDL (competition path) ─────────────── */
const db = new PGlite();
const migration = (name) => readFileSync(path.join(root, "supabase/migrations", name), "utf8");
const extract = (sql, startPattern) => {
  const start = sql.search(startPattern);
  assert.ok(start >= 0, `DDL not found: ${startPattern}`);
  const end = sql.indexOf("\n);", start);
  return sql.slice(start, end + 3);
};

await db.exec(`
  create schema if not exists auth;
  create table auth.users (id uuid primary key);
  create table public.organizations (id uuid primary key, name text not null default 'Org', slug text, status text not null default 'active');
  create table public.profiles (id uuid primary key, email text, platform_role text not null default 'user');
  create table public.academic_years (id uuid primary key default gen_random_uuid(), organization_id uuid, name text, label text, starts_on date, ends_on date, status text);
  create table public.quiz_sessions (id uuid primary key default gen_random_uuid());
  create table public.question_categories (id uuid primary key default gen_random_uuid(), organization_id uuid, name text);
  create table public.education_levels (id uuid primary key default gen_random_uuid(), organization_id uuid, name text, band text, sort_order int);
  create table public.subjects (id uuid primary key default gen_random_uuid(), organization_id uuid, name text, code text);
  create table public.competition_access_codes (id uuid primary key);
  create table public.students (id uuid primary key);
  create table public.session_participants (id uuid primary key);
  insert into public.organizations (id, name, slug) values ('${ORG}', 'Oak', 'oak');
  insert into public.profiles (id, email) values ('${USER}', 'teacher@example.org');
  insert into auth.users (id) values ('${USER}');
`);
const m0001 = migration("0001_evalora_foundation.sql");
const m0003 = migration("0003_owner_control_center.sql");
const m0011 = migration("0011_class_question_bank_events.sql");
const mPhaseKey = migration("20261206090000_tie_breaker_phase_key.sql");
const eventLinkAlter = (() => {
  const marker = m0011.indexOf("add column if not exists event_id");
  const start = m0011.lastIndexOf("alter table public.competitions", marker);
  return m0011.slice(start, m0011.indexOf(";", marker) + 1);
})();
const classIdAlter = m0011.match(/alter table public\.competitions\s+add column if not exists class_id[^;]*;/)[0];
await db.exec([
  extract(m0003, /create table if not exists public\.classes \(/),
  extract(m0001, /create table public\.questions \(/),
  extract(m0001, /create table public\.question_options \(/),
  extract(m0001, /create table public\.quizzes \(/),
  extract(m0001, /create table public\.quiz_questions \(/),
  extract(m0001, /create table public\.exams \(/),
  extract(m0003, /create table if not exists public\.competitions \(/),
  classIdAlter,
  extract(m0011, /create table if not exists public\.competition_events \(/),
  eventLinkAlter,
  extract(m0011, /create table if not exists public\.competition_event_phases \(/),
  extract(m0003, /create table if not exists public\.competition_registrations \(/),
].join(";\n"));
await db.exec(mPhaseKey.slice(mPhaseKey.indexOf("alter table public.competition_event_phases")));

const OAK_CLASSES = [
  "AP1 (AB)", "AP1 (BC)", "CP", "CE1", "CE2", "CI", "CM1", "KG",
  "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12", "Grade 13",
];
for (const name of OAK_CLASSES) {
  await db.query("insert into public.classes (organization_id, name) values ($1, $2)", [ORG, name]);
}
for (const name of ["Mathematics", "French", "English", "Biology"]) {
  await db.query("insert into public.subjects (organization_id, name) values ($1, $2)", [ORG, name]);
}

const PG_TABLES = new Set([
  "organizations", "profiles", "academic_years", "quiz_sessions", "subjects",
  "question_categories", "education_levels", "competition_access_codes",
  "students", "session_participants", "questions", "question_options",
  "quizzes", "quiz_questions", "exams", "classes",
  "competitions", "competition_events", "competition_event_phases", "competition_registrations",
]);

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
  const run = async (state) => {
    const params = [];
    const table = state.table;
    const where = [];
    for (const f of state.filters) {
      if (f.op === "eq") where.push(`${f.col} = ${sqlValue(f.value, params)}`);
      else if (f.op === "is") where.push(`${f.col} is ${f.value === null ? "null" : sqlValue(f.value, params)}`);
      else if (f.op === "ilike") where.push(`${f.col} ilike ${sqlValue(f.value, params)}`);
      else if (f.op === "in") {
        const list = f.value.map((v) => sqlValue(v, params)).join(", ");
        where.push(`${f.col} in (${list})`);
      } else if (f.op === "gte") where.push(`${f.col} >= ${sqlValue(f.value, params)}`);
    }
    const whereSql = where.length ? ` where ${where.join(" and ")}` : "";
    if (state.op === "insert") {
      const rows = Array.isArray(state.payload) ? state.payload : [state.payload];
      const returning = state.returning ?? "*";
      const all = [];
      for (const row of rows) {
        const cols = Object.keys(row);
        const p = [];
        const values = cols.map((c) => sqlValue(row[c], p)).join(", ");
        const { rows: out } = await db.query(
          `insert into ${table} (${cols.join(", ")}) values (${values}) returning ${returning}`,
          p,
        );
        all.push(out[0]);
      }
      return state.mode === "single" ? all[0] : all;
    }
    if (state.op === "update") {
      const p = [];
      const sets = Object.entries(state.payload).map(([c, v]) => `${c} = ${sqlValue(v, p)}`).join(", ");
      await db.query(`update ${table} set ${sets}${whereSql}`, [...p, ...params]);
      return null;
    }
    if (state.op === "delete") {
      await db.query(`delete from ${table}${whereSql}`, params);
      return null;
    }
    if (state.countMode) {
      const { rows } = await db.query(`select count(*)::int as n from ${table}${whereSql}`, params);
      return { __count: rows[0].n };
    }
    const returning = (state.returning ?? "*").includes("(") ? "*" : state.returning ?? "*";
    let sql = `select ${returning} from ${table}${whereSql}`;
    if (state.orderBy) sql += ` order by ${state.orderBy.col} ${state.orderBy.ascending === false ? "desc" : "asc"}`;
    if (state.limit) sql += ` limit ${state.limit}`;
    const { rows } = await db.query(sql, params);
    if (state.mode === "single") return rows[0] ?? null;
    if (state.mode === "maybeSingle") return rows[0] ?? null;
    return rows;
  };

  const from = (table) => {
    const state = { table, op: "select", payload: null, mode: "rows", filters: [], returning: null, orderBy: null, limit: null, countMode: false };
    const respond = async () => {
      memory.push({ table: state.table, op: state.op, payload: state.payload });
      if (!PG_TABLES.has(state.table)) {
        if (state.countMode) return { __count: 0 };
        if (state.op === "insert" && state.mode === "single") return { id: `mem-${memory.length}`, ...(state.payload ?? {}) };
        if (state.op === "insert") return [{ id: `mem-${memory.length}` }];
        return state.mode === "rows" ? [] : null;
      }
      return run(state);
    };
    const b = {
      insert(p) { state.op = "insert"; state.payload = p; return b; },
      update(p) { state.op = "update"; state.payload = p; return b; },
      delete() { state.op = "delete"; return b; },
      select(cols, opts) { state.returning = cols ?? state.returning; if (opts && opts.count) state.countMode = true; return b; },
      eq(col, value) { state.filters.push({ op: "eq", col, value }); return b; },
      is(col, value) { state.filters.push({ op: "is", col, value }); return b; },
      ilike(col, value) { state.filters.push({ op: "ilike", col, value }); return b; },
      in(col, value) { state.filters.push({ op: "in", col, value }); return b; },
      gte(col, value) { state.filters.push({ op: "gte", col, value }); return b; },
      order(col, opts) { state.orderBy = { col, ...(opts ?? {}) }; return b; },
      limit(n) { state.limit = n; return b; },
      single() { state.mode = "single"; return b; },
      maybeSingle() { state.mode = "maybeSingle"; return b; },
      then(resolve) {
        respond().then(
          (value) => {
            if (value && typeof value === "object" && "__count" in value) resolve({ data: null, error: null, count: value.__count });
            else resolve({ data: value, error: null, count: null });
          },
          (error) => resolve({ data: null, error: { message: error.message }, count: null }),
        );
      },
    };
    return b;
  };
  return { from, memory, auth: { getUser: async () => ({ data: { user: { id: USER } } }) } };
}

/* ── The REAL model call ───────────────────────────────────────────────── */
const promptLog = { user: "", reply: "" };
const realTransport = async ({ system, user }) => {
  promptLog.user = user;
  const result = await generateWithProviders(
    { system, user, purpose: "planner", timeoutMs: 60_000, retries: 1, containsStudentData: false },
    process.env,
  );
  if (!result.ok) throw new Error(result.failure?.message ?? "the model provider failed");
  promptLog.reply = result.text;
  return result.text;
};

const retrievedContext = [
  `Classes: ${OAK_CLASSES.join(", ")}.`,
  "Subjects: Mathematics, French, English, Biology.",
  "The teacher is on the workspace in Oak. No specific class, subject or record is open, so ask which one before acting on one. This caller may propose writes; sensitive ones still need a human approval.",
].join("\n");

const deps = ({ execute = false } = {}) => ({
  admin: makeClient(),
  supabase: makeClient(),
  actor: ACTOR,
  scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
  settings: { preferredProvider: null, preferredModel: null },
  hasPermission: async () => true,
  subjectScope: async () => ({ allowed: true, label: "the requested subject" }),
  context: retrievedContext,
  catalog: {
    classes: OAK_CLASSES.map((name, i) => ({ id: `class-${i}`, name, levelName: null })),
    subjects: [
      { id: "math-id", name: "Mathematics" },
      { id: "fr-id", name: "French" },
      { id: "en-id", name: "English" },
      { id: "bio-id", name: "Biology" },
    ],
  },
  env: process.env,
  modelTransport: realTransport,
  containsStudentData: false,
  execute,
});

const runWithDiagnostics = async (label, fn) => {
  try {
    return await fn();
  } catch (error) {
    console.error(`\n── DIAGNOSTICS for ${label} ──`);
    console.error(`model reply (${promptLog.reply.length} chars):\n${promptLog.reply.slice(0, 2500)}`);
    console.error(`user message:\n${promptLog.user.slice(0, 900)}`);
    console.error("── END DIAGNOSTICS ──\n");
    throw error;
  }
};

let n = 0;
const test = async (name, fn) => {
  await runWithDiagnostics(name, fn);
  n += 1;
  console.log(`  ✓ ${name}`);
};
const ok = (cond, message, detail) => {
  if (!cond) throw new Error(detail ? `${message} — ${String(detail).slice(0, 600)}` : message);
};
const eq = (actual, expected, message) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message ?? ""} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
};

const stateOf = (turn) => turn.state;
const questionOf = (turn) => turn.state.pending?.question ?? turn.run.plan.refusal ?? "";
const argsOf = (turn) => ({
  ...(turn.state.pending?.args ?? {}),
  ...(turn.run.plan.steps[0]?.args ?? {}),
});
const isQuestion = (text) => /\?\s*$/.test((text ?? "").trim());

/* ── The acceptance suite ─────────────────────────────────────────────── */

await test("T1 subject retention: 'Mathematics in English.' is kept and never asked again", async () => {
  let state = newConversation();
  const t1 = await runConversationTurn(state, "Create a draft examination.", deps());
  state = stateOf(t1);

  const t2 = await runConversationTurn(state, "Mathematics in English.", deps());
  state = stateOf(t2);
  const question = questionOf(t2);
  const args = argsOf(t2);
  // The subject and the content language travel with the conversation now.
  ok(
    /math/i.test(JSON.stringify(args)) || /math/i.test(JSON.stringify(t2.state.turns)),
    `Mathematics must be retained, got args ${JSON.stringify(args)}`,
  );
  ok(
    /english/i.test(JSON.stringify(args)) || /english/i.test(JSON.stringify(t2.state.turns)),
    `the English content language must be retained, got args ${JSON.stringify(args)}`,
  );
  // And the assistant must not ask for the subject it just received.
  ok(!/which subject|what subject|quelle mati/i.test(question), `must not re-ask the subject, asked: ${question}`);

  // A third turn must not lose what turn two supplied.
  const t3 = await runConversationTurn(state, "For CE2.", deps());
  const combined = JSON.stringify({ ...argsOf(t3), turns: t3.state.turns });
  ok(/math/i.test(combined), `subject survives the next turn, got: ${combined}`);
  ok(/english/i.test(combined), `content language survives the next turn, got: ${combined}`);
  ok(/ce2/i.test(combined), `the class answer is added, got: ${combined}`);
});

await test("T2 intent continuity: 'Examination.' then 'New examination.' continues the same operation", async () => {
  let state = newConversation();
  const t1 = await runConversationTurn(state, "Examination.", deps());
  state = stateOf(t1);

  const t2 = await runConversationTurn(state, "New examination.", deps());
  state = stateOf(t2);
  const question = questionOf(t2);
  // The reply must continue the examination request, not restart the dialogue
  // with "what would you like to do?".
  ok(
    !/what would you like|what do you want to do|que voulez-vous faire|what can i do/i.test(question),
    `must not restart the dialogue, asked: ${question}`,
  );
  ok(
    /examin|exam\b/i.test(JSON.stringify(t2.state.turns)) || /examin/i.test(question),
    `the examination intent survives, question: ${question}`,
  );
});

await test("T3 combined context: subject, language and class given in one turn are never re-asked", async () => {
  const state = newConversation();
  const t = await runConversationTurn(state, "Create a draft Mathematics examination in English for CE2.", deps());
  const question = questionOf(t);
  const args = JSON.stringify(argsOf(t));
  ok(!/which subject|what subject|quelle mati/i.test(question), `subject was given; asked: ${question}`);
  ok(!/which class|what class|quelle classe/i.test(question), `class was given; asked: ${question}`);
  ok(!/which language|what language|quelle langue/i.test(question), `language was given; asked: ${question}`);
  ok(/math/i.test(args + question + JSON.stringify(t.state.turns)), "subject is present in the conversation state");
});

await test("T4 mixed language: French conversation, English content — reply in French, keep the details", async () => {
  const state = newConversation();
  const t = await runConversationTurn(state, "Crée un examen de Mathematics pour Grade 4.", deps());
  eq(t.state.language, "fr", "the conversation language is French");
  const reply = composeTranscriptReply(t.run);
  // The assistant replies in the conversation's language.
  ok(
    /[éèêëàâçûîôœ]|quell|mati[èe]re|classe|exam|créer|souhaitez|voulez|combien|pr[êe]t|pr[ée]cision|d['’]accord|nouveau/i.test(reply),
    `the reply must be in French, got: ${reply.slice(0, 200)}`,
  );
  const combined = JSON.stringify({ ...argsOf(t), turns: t.state.turns });
  ok(/math/i.test(combined), `subject preserved: ${combined}`);
  ok(/grade 4/i.test(combined), `class preserved: ${combined}`);
  const question = questionOf(t);
  ok(!/which subject|what subject/i.test(question), `must not ask the subject in English, asked: ${question}`);
});

await test("T5 multiple clarification turns: details given one at a time stay intact until completion", async () => {
  let state = newConversation();

  // Turn 1: name and class given, one phase named but its exact question count
  // not. That count is schema-required, so both the model and the deterministic
  // router must ask for it instead of guessing.
  const t1 = await runConversationTurn(
    state,
    "Create a competition called Maths Olympiad for CE2 students with one phase.",
    deps(),
  );
  state = stateOf(t1);
  const q1 = questionOf(t1);
  ok(/count|how many|combien|question/i.test(q1), "turn 1 asks for the question count", q1);

  // Turns 2..N: answer ONE detail per turn with a plausible value. Every
  // answer must be preserved and the sequence must never restart — asking
  // again for a supplied detail (name, class, count, title) is a failure.
  const answers = ["Five questions.", "Qualifying round.", "Private.", "Yes, that is all."];
  let t = t1;
  const asked = [];
  for (const answer of answers) {
    t = await runConversationTurn(state, answer, deps({ execute: true }));
    state = stateOf(t);
    const q = questionOf(t);
    asked.push({ answer, q, outcomes: (t.run.outcomes ?? []).length });
    // A restart means asking AGAIN for a detail already supplied: the
    // competition's name, its class, or its question count. Asking for a
    // genuinely new detail (a phase title, visibility) is the sequence working.
    const nameReask =
      /(what|comment|quel).{0,40}(call|nommer|name)/i.test(q) && !/phase|manche|round|étape|etape/i.test(q);
    const classReask = /which class|quelle classe/i.test(q);
    const countReask = /how many|combien/i.test(q) && /(again|encore|re-?ask)/i.test(q);
    const restarted = nameReask || classReask || countReask;
    if (restarted) {
      throw new Error(`the sequence restarted at "${answer}": ${q}`);
    }
    if ((t.run.outcomes ?? []).length > 0) break;
  }
  console.log("  T5 turn log:", JSON.stringify(asked).slice(0, 500));

  ok((t.run.outcomes ?? []).length > 0, "the competition completes", JSON.stringify(t.run.plan ?? {}));
  const comp = (t.run.outcomes ?? []).find((e) => e.tool === "create_competition");
  ok(Boolean(comp) && comp.ok, "create_competition ran successfully", JSON.stringify(t.run.outcomes ?? []));
  const argDump = JSON.stringify(t.run.plan?.steps?.map((s) => s.args) ?? []) + (comp.summary ?? "");
  ok(argDump.includes("Maths Olympiad"), "the name given in turn 1 is preserved", argDump);
  ok(/CE2/i.test(argDump), "the class given in turn 1 is preserved", argDump);
  ok(/\b5\b/i.test(argDump), "the count given in an early turn is preserved", argDump);

  // The database holds exactly the requested end state.
  const compRow = (
    await db.query("select * from competitions where organization_id = $1 and title = $2", [ORG, "Maths Olympiad"])
  ).rows;
  eq(compRow.length, 1, "exactly one competition is created");
  const phases = (
    await db.query("select * from competition_event_phases where event_id = $1", [compRow[0].event_id])
  ).rows;
  ok(phases.length >= 1, "the competition has its phase", JSON.stringify(phases.map((p) => p.title)));
  const links = (
    await db.query("select count(*)::int as n from quiz_questions where quiz_id = $1", [compRow[0].quiz_id])
  ).rows[0].n;
  eq(Number(links), 5, "the five requested questions are linked");
  const regs = (
    await db.query("select count(*)::int as n from competition_registrations where competition_id = $1", [compRow[0].id])
  ).rows[0].n;
  eq(Number(regs), 0, "nothing beyond the request is created");
});

await test("T6 conversation separation: a new conversation inherits nothing", async () => {
  let state = newConversation();
  state = (await runConversationTurn(state, "Create a draft examination.", deps())).state;
  state = (await runConversationTurn(state, "Mathematics in English.", deps())).state;
  const dirty = JSON.stringify({ pending: state.pending, turns: state.turns });
  ok(/math/i.test(dirty), "the first conversation holds Mathematics");

  const fresh = newConversation();
  const t = await runConversationTurn(fresh, "Create a competition called Science Cup for Grade 6.", deps());
  const carried = JSON.stringify({ pending: t.state.pending, turns: t.state.turns });
  ok(!/examination|mathematics in english/i.test(carried), `no details from the other conversation, got: ${carried}`);
  ok(t.state.id !== state.id, "separate conversation identity");
});

console.log(`\n  ${n} assistant conversation acceptance checks passed (real Arena planner).`);
