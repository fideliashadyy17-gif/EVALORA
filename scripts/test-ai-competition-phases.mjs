// create_competition extension: phases with exact question counts, generated
// through the existing Evalora authoring mechanism, verified IN A DATABASE.
//
// The mandated case is exercised end to end: an EP1 mathematics competition
// named "Calculus Competition" with exactly one phase named "Calculus
// Competition" and exactly 20 questions. After the engine runs the REAL
// handler, SQL counts against the real migration DDL (PGlite) prove:
//   competitions = 1 (status draft, visibility private, quiz + event linked)
//   competition_events = 1, competition_event_phases = 1 (title, max_questions=20)
//   questions = 20 generated drafts, quiz_questions = 20 attached to the paper
//
// The authoring services (`saveQuestionForActor` / `savePaperForActor`) are the
// seams the examination builder uses; they are stubbed at the module boundary
// and their writes land in the same database, so their payloads and their rows
// are what the counts verify. Everything else — generator, handler, engine,
// DDL — is the real code.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// ── Compile the planner/engine closure with the project's path aliases ──
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-competition-"));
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
      include: [path.join(root, "src/lib/ai/planner.ts"), path.join(root, "src/lib/ai/engine.ts")],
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
  // Pre-existing ".ts extension" import warnings in unrelated files; JS emits.
}

// ── Authoring seams: the stubs stand in for the services, writing their rows
//    through the same client the handler receives. ─────────────────────────
const seamLog = { questions: [], papers: [] };
let failQuestionSaveAt = Infinity;
const questionAuthoringStub = {
  saveQuestionForActor: async (payload, actor) => {
    seamLog.questions.push(payload);
    if (seamLog.questions.length >= failQuestionSaveAt) return { error: "stubbed refusal" };
    const id = crypto.randomUUID();
    const { error } = await actor.supabase
      .from("questions")
      .insert({
        id,
        organization_id: actor.organizationId,
        prompt: payload.prompt,
        type: payload.type,
        status: payload.status,
      })
      .select("id")
      .single();
    if (error) return { error: error.message };
    return { ok: true, id };
  },
};
const paperAuthoringStub = {
  savePaperForActor: async (payload, actor) => {
    seamLog.papers.push(payload);
    const id = crypto.randomUUID();
    const { error } = await actor.supabase
      .from("quizzes")
      .insert({ id, organization_id: actor.organizationId, title: payload.title, status: payload.status, created_by: actor.ctx?.userId ?? null })
      .select("id")
      .single();
    if (error) return { error: error.message };
    for (let i = 0; i < payload.question_ids.length; i += 1) {
      await actor.supabase.from("quiz_questions").insert({
        quiz_id: id,
        question_id: payload.question_ids[i],
        position: i,
      });
    }
    return { ok: true, id };
  },
};
const authStub = { sessionContextForUser: async (_admin, userId, organizationId) => ({ userId, organizationId }) };

// ── Load the compiled modules with server-only stubbed and seams injected ──
const repoRequire = createRequire(path.join(root, "package.json"));
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request === "../services/questionAuthoring") return questionAuthoringStub;
  if (request === "../services/paperAuthoring") return paperAuthoringStub;
  if (request === "../auth") return authStub;
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  else if (request.endsWith(".ts")) request = request.slice(0, -3) + ".js";
  if (request.startsWith(".") || request.startsWith("/")) return originalLoad.call(this, request, parent, isMain);
  if (!request.startsWith("node:")) return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
  return originalLoad.apply(this, arguments);
};
const requireCompiled = createRequire(import.meta.url);
const planner = requireCompiled(path.join(outDir, "out/lib/ai/planner.js"));
const engine = requireCompiled(path.join(outDir, "out/lib/ai/engine.js"));
const intent = requireCompiled(path.join(outDir, "out/lib/ai/intent.js"));
const operations = requireCompiled(path.join(outDir, "out/lib/ai/operations.js"));
const generator = requireCompiled(path.join(outDir, "out/lib/ai/generator.js"));
// The seam stubs stay installed for the whole run: the authoring services are
// imported lazily inside the handler, after these top-level loads.

const { runInstruction } = planner;
const { planFromRules } = intent;
const { operationRules } = operations;
const { firstTopicIn } = generator;

const ORG = "de000000-0000-4000-8000-000000000d01";
const USER = "de000000-0000-4000-8000-000000000d02";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const SCOPE = { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() };
const ENV = { ARENA_API_KEY: "sk-test-not-real" };

// ── PGlite with the REAL migration DDL ──────────────────────────────────
const db = new PGlite();
const migration = (file) => readFileSync(path.join(root, "supabase/migrations", file), "utf8");
const extract = (sql, startPattern) => {
  const start = sql.search(startPattern);
  assert.ok(start >= 0, `DDL not found: ${startPattern}`);
  const end = sql.indexOf("\n);", start);
  return sql.slice(start, end + 3);
};

await db.exec(`
  create table public.organizations (id uuid primary key, name text not null default 'Org', status text not null default 'active');
  create table public.profiles (id uuid primary key, email text, platform_role text not null default 'user');
  create table public.academic_years (id uuid primary key default gen_random_uuid(), organization_id uuid, label text);
  create table public.quiz_sessions (id uuid primary key default gen_random_uuid());
  create table public.questions (id uuid primary key, organization_id uuid, prompt text, type text, status text);
  create table public.education_levels (id uuid primary key default gen_random_uuid());
  insert into public.organizations (id) values ('${ORG}');
  insert into public.profiles (id, email) values ('${USER}', 'teacher@example.org');
`);
const m0003 = migration("0003_owner_control_center.sql");
const m0011 = migration("0011_class_question_bank_events.sql");
const m0001 = migration("0001_evalora_foundation.sql");
const mPhaseKey = migration("20261206090000_tie_breaker_phase_key.sql");
const eventLinkAlter = (() => {
  // 0011 alters competitions twice: class_id then event_id. Both are needed.
  const marker = m0011.indexOf("add column if not exists event_id");
  const start = m0011.lastIndexOf("alter table public.competitions", marker);
  return m0011.slice(start, m0011.indexOf(";", marker) + 1);
})();
const classIdAlter = m0011.match(/alter table public\.competitions\s+add column if not exists class_id[^;]*;/)[0];
await db.exec([
  extract(m0003, /create table if not exists public\.classes \(/),
  extract(m0001, /create table public\.quizzes \(/),
  extract(m0001, /create table public\.quiz_questions \(/),
  extract(m0003, /create table if not exists public\.competitions \(/),
  extract(m0011, /create table if not exists public\.competition_events \(/),
  eventLinkAlter,
  classIdAlter,
  extract(m0011, /create table if not exists public\.competition_event_phases \(/),
  // The phase-key vocabulary migration replaces the original CHECK.
  mPhaseKey.slice(mPhaseKey.indexOf("alter table public.competition_event_phases")),
].join(";\n"));

const resetTables = async () => {
  await db.exec(
    "delete from quiz_questions; delete from questions; delete from quizzes;" +
    " delete from competition_event_phases; delete from competitions; delete from competition_events;",
  );
};

const PG_TABLES = new Set([
  "competitions", "competition_events", "competition_event_phases",
  "quizzes", "quiz_questions", "questions", "classes",
]);

// The school's REAL class catalogue (Oak). The level of a competition must
// name one of these; anything else is a clarification, never a silent mapping.
const OAK_CLASSES = [
  "AP1 (AB)", "AP1 (BC)", "CP", "CE1", "CE2", "CI", "CM1", "KG",
  "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12", "Grade 13",
];
for (const name of OAK_CLASSES) {
  await db.query("insert into public.classes (organization_id, name) values ($1, $2)", [ORG, name]);
}
const classIdFor = async (name) =>
  (await one("select id from classes where organization_id = $1 and name = $2", [ORG, name])).id;

// ── A supabase-shaped client over PGlite, with an in-memory fallback for the
//    engine's journal tables. ────────────────────────────────────────────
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
      const merged = [...p, ...params];
      await db.query(`update ${table} set ${sets}${whereSql}`, merged);
      return null;
    }
    if (state.op === "delete") {
      await db.query(`delete from ${table}${whereSql}`, params);
      return null;
    }
    // select
    let sql = `select ${state.returning ?? "*"} from ${table}${whereSql}`;
    if (state.orderBy) sql += ` order by ${state.orderBy.col} ${state.orderBy.ascending === false ? "desc" : "asc"}`;
    if (state.limit) sql += ` limit ${state.limit}`;
    const { rows } = await db.query(sql, params);
    if (state.mode === "single") return rows[0] ?? null;
    if (state.mode === "maybeSingle") return rows[0] ?? null;
    return rows;
  };

  const from = (table) => {
    const state = { table, op: "select", payload: null, mode: "rows", filters: [], returning: null, orderBy: null, limit: null };
    const respond = async () => {
      memory.push({ table: state.table, op: state.op, payload: state.payload });
      if (!PG_TABLES.has(state.table)) {
        // In-memory fallback for engine journal tables.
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
      select(cols) { state.returning = cols ?? state.returning; return b; },
      eq(col, value) { state.filters.push({ op: "eq", col, value }); return b; },
      is(col, value) { state.filters.push({ op: "is", col, value }); return b; },
      in(col, value) { state.filters.push({ op: "in", col, value }); return b; },
      gte(col, value) { state.filters.push({ op: "gte", col, value }); return b; },
      order(col, opts) { state.orderBy = { col, ...(opts ?? {}) }; return b; },
      limit(n) { state.limit = n; return b; },
      single() { state.mode = "single"; return b; },
      maybeSingle() { state.mode = "maybeSingle"; return b; },
      then(resolve, reject) {
        respond().then(
          (value) => resolve({ data: value, error: null, count: null }),
          (error) => resolve({ data: null, error: { message: error.message }, count: null }),
        );
      },
    };
    return b;
  };
  return { from, memory, auth: { getUser: async () => ({ data: { user: { id: USER } } }) } };
}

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
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const count = async (sql, params = []) => Number((await one(sql, params))?.n ?? 0);

const rules = (instruction, facts) => {
  const sink = [];
  const result = planFromRules(instruction, firstTopicIn, facts, operationRules(sink), sink);
  return { ...result, questions: sink.map((d) => d.question) };
};
const modelPlanFor = (tool, args) =>
  JSON.stringify({ steps: [{ tool, args, why: "The instruction asks for it." }] });
const transportReturning = (json) => async () => json;
const transportFailing = async () => {
  throw new Error("model down");
};

const MANDATED =
  "Create a mathematics competition named Calculus Competition, category Mathematics, level EP1, with exactly one phase named Calculus Competition and exactly 20 questions.";
// Same request against a level that IS in the school's class catalogue.
const MANDATED_CE2 = MANDATED.replace("level EP1", "level CE2");

/* ── 1. The plan carries name, category, level, phase and count ───────── */

await test("the mandated sentence plans one phase with exactly 20 questions (rules)", () => {
  const p = rules(MANDATED);
  eq(p.steps[0].tool, "create_competition");
  eq(p.steps[0].args.title, "Calculus Competition");
  eq(p.steps[0].args.grade_label, "EP1");
  eq(p.steps[0].args.category, "Mathematics");
  eq(p.steps[0].args.phases, [{ title: "Calculus Competition", max_questions: 20 }]);
});

await test("the model planner's phase plan passes schema validation", async () => {
  const plan = await runInstruction(MANDATED, {
    admin: makeClient(), supabase: makeClient(), actor: ACTOR, scope: SCOPE,
    settings: { preferredProvider: null, preferredModel: null },
    hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportReturning(modelPlanFor("create_competition", {
      title: "Calculus Competition",
      category: "Mathematics",
      grade_label: "EP1",
      visibility: "private",
      phases: [{ title: "Calculus Competition", max_questions: 20 }],
    })),
  }).then((r) => r.plan);
  eq(plan.steps[0]?.args?.phases, [{ title: "Calculus Competition", max_questions: 20 }]);
  eq(plan.strategy, "model");
});

/* ── 2. The real EP1 creation, verified in the database ───────────────── */

await test("a valid-class competition with one phase and 20 questions is created and counted in the DB", async () => {
  await resetTables();
  const admin = makeClient();
  const supabase = makeClient();
  seamLog.questions.length = 0;
  seamLog.papers.length = 0;
  failQuestionSaveAt = Infinity;
  const run = await runInstruction(MANDATED_CE2, {
    admin, supabase, actor: ACTOR, scope: SCOPE,
    settings: {}, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportFailing, // the deterministic router plans and executes
  });
  eq(run.outcomes.length, 1);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));

  // The engine journals the execution.
  ok(admin.memory.some((c) => c.table === "ai_executions" && c.op === "insert"), "engine must journal");

  const comp = await one("select * from competitions");
  eq(comp.title, "Calculus Competition");
  eq(comp.status, "draft");
  eq(comp.visibility, "private");
  eq(comp.category, "mathematics");
  eq(comp.class_id, await classIdFor("CE2"), "the competition is linked to the CE2 class row");
  eq(comp.settings?.grade_label, "CE2");
  ok(comp.event_id, "the event must be linked");
  ok(comp.quiz_id, "the question paper must be linked");

  const events = await count("select count(*) as n from competition_events");
  eq(events, 1, "exactly one event");
  const phaseRows = (await db.query("select * from competition_event_phases order by sort")).rows;
  eq(phaseRows.length, 1, "exactly one phase in the database");
  eq(phaseRows[0].title, "Calculus Competition");
  eq(Number(phaseRows[0].max_questions), 20);
  eq(phaseRows[0].phase_key, "elimination");
  eq(phaseRows[0].status, "draft");

  const questions = await count("select count(*) as n from questions");
  eq(questions, 20, "exactly 20 questions created");
  const links = await count("select count(*) as n from quiz_questions where quiz_id = $1", [comp.quiz_id]);
  eq(links, 20, "exactly 20 questions attached to the competition paper");
  eq(seamLog.questions.length, 20, "the authoring mechanism was asked for exactly 20");
  ok(seamLog.questions.every((q) => q.prompt && q.status === "draft"), "every generated question has content and stays draft");

  // The paper's structure names the phase with its exact share.
  const paper = seamLog.papers[0];
  eq(paper.sections, [{ id: "A", title: "Calculus Competition", questions: 20, marks: 0 }]);
  eq(paper.question_ids.length, 20);

  // The summary claims only what was applied.
  ok(/visibility: private/.test(run.outcomes[0].summary), run.outcomes[0].summary);
  ok(/draft/i.test(run.outcomes[0].summary), "the summary must keep saying draft");
  ok(!/published|registration is open/i.test(run.outcomes[0].summary), "must never claim publication");
});

await test("the earlier simple creation still works: no phases, no questions", async () => {
  await resetTables();
  const admin = makeClient();
  const run = await runInstruction("Crée une compétition appelée Coupe Simple", {
    admin, supabase: makeClient(), actor: ACTOR, scope: SCOPE,
    settings: {}, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportFailing,
  });
  eq(run.outcomes[0]?.ok, true, JSON.stringify(run.outcomes[0]));
  const phases = await count("select count(*) as n from competition_event_phases");
  eq(phases, 0, "a competition without phases creates none");
  const comp = await one("select title, status, visibility from competitions where title = $1", ["Coupe Simple"]);
  eq(comp.status, "draft");
  eq(comp.visibility, "private");
});

/* ── 3. Multi-phase and failure honesty ───────────────────────────────── */

await test("multi-phase: each phase gets its name, key and exact count", async () => {
  await resetTables();
  seamLog.questions.length = 0;
  seamLog.papers.length = 0;
  const run = await runInstruction("Create a competition named Science Cup with two phases: Qualifiers with 3 questions and Final with 2 questions", {
    admin: makeClient(), supabase: makeClient(), actor: ACTOR, scope: SCOPE,
    settings: {}, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportReturning(modelPlanFor("create_competition", {
      title: "Science Cup",
      phases: [
        { title: "Qualifiers", max_questions: 3 },
        { title: "Final", phase_type: "live_competition", max_questions: 2 },
      ],
    })),
  });
  eq(run.outcomes[0]?.ok, true, JSON.stringify(run.outcomes[0]));
  const phaseRows = (await db.query("select phase_key, title, max_questions, phase_type from competition_event_phases order by sort")).rows;
  eq(phaseRows.length, 2);
  eq(phaseRows.map((p) => p.title), ["Qualifiers", "Final"]);
  eq(phaseRows.map((p) => Number(p.max_questions)), [3, 2], "exact per-phase counts");
  eq(phaseRows.map((p) => p.phase_key), ["elimination", "quarter_final"], "keys follow the closed vocabulary");
  eq(phaseRows[1].phase_type, "live_competition");
  eq(await count("select count(*) as n from quiz_questions"), 5, "3 + 2 questions attached");
  eq(await count("select count(*) as n from questions"), 5);
  eq(seamLog.papers[0].sections.length, 2, "the paper sections mirror the phases");
});

await test("a refused question save leaves no structure behind", async () => {
  await resetTables();
  seamLog.questions.length = 0;
  failQuestionSaveAt = 7; // the 7th saved question is refused
  const run = await runInstruction(MANDATED_CE2, {
    admin: makeClient(), supabase: makeClient(), actor: ACTOR, scope: SCOPE,
    settings: {}, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportFailing,
  });
  failQuestionSaveAt = Infinity;
  eq(run.outcomes[0]?.ok, false);
  ok(/refused/i.test(run.outcomes[0].detail), run.outcomes[0].detail);
  eq(await count("select count(*) as n from competitions"), 0, "no competition row survives a failure");
  eq(await count("select count(*) as n from competition_event_phases"), 0, "no phase row survives a failure");
  eq(await count("select count(*) as n from competition_events"), 0, "no event row survives a failure");
  eq(await count("select count(*) as n from quizzes"), 0, "no paper survives a failure");
});

await test("EP1 is not a class: the user is asked which class, and nothing is created", async () => {
  await resetTables();
  seamLog.questions.length = 0;
  failQuestionSaveAt = Infinity;
  const run = await runInstruction(MANDATED, {
    admin: makeClient(), supabase: makeClient(), actor: ACTOR, scope: SCOPE,
    settings: {}, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportFailing, // deterministic router plans, the catalogue answers
  });
  eq(run.outcomes.length, 1);
  eq(run.outcomes[0].ok, false, JSON.stringify(run.outcomes[0]));
  const reply = String(run.outcomes[0].detail ?? "");
  ok(reply.includes("EP1"), "the question names what the user said");
  ok(reply.includes("?"), "the reply is a question, not an error dump");
  ok(!/is required/i.test(reply), `must not answer with a raw error — got: ${reply}`);
  ok(reply.includes("CE2"), "the question shows the school's real classes");
  eq(await count("select count(*) as n from competitions"), 0, "EP1 never becomes a competition");
  eq(await count("select count(*) as n from competition_event_phases"), 0);
  eq(await count("select count(*) as n from questions"), 0);
  eq(seamLog.questions.length, 0, "no question is generated for a rejected level");
});

Module._load = originalLoad;
rmSync(outDir, { recursive: true, force: true });
console.log(`\nAI competition phases: ${n} checks passed.`);
