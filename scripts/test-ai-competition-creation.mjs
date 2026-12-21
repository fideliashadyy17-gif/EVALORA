/* eslint-disable no-console */
/**
 * EVALORA AI CORE — competition creation, planner-to-handler chain.
 *
 * Reproduces the production failure ("Create a mathematics competition named
 * Calculus Competition, category Mathematics, level EP1, exactly one phase
 * named Calculus Competition and exactly 20 questions.") and verifies the fix:
 *
 *   - the model receives the REAL input schema of every tool;
 *   - `name`/`level`/nested `name`/`questions` aliases are normalized safely;
 *   - missing required arguments become a clarification question, never a raw
 *     "Title is required." error and never a partial creation;
 *   - the level must name a REAL class of the school's catalogue (Oak:
 *     AP1 (AB), AP1 (BC), CP, CE1, CE2, CI, CM1, KG, Grades 6–13). EP1 is
 *     answered with a question listing the real classes — it is never silently
 *     mapped to another class;
 *   - permissions, draft status and exact question counts are preserved.
 *
 * LOCAL = real engine + real handlers on PGlite with the real migration DDL.
 * Everything runs against an isolated database: nothing touches production.
 */
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from "node:fs";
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
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-compflow-"));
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
  // Pre-existing type noise in unrelated service files; JS emits regardless.
}
assert.ok(readFileSync(path.join(outDir, "out/lib/ai/handlers.js"), "utf8").length > 0, "handlers.js must be emitted");

/* ── Seams: server-only + the session rebuild + authoring services ─────── */
let sessionRole = "teacher";
const authStub = {
  CREATOR_ROLES: ["owner", "admin", "teacher", "organizer"],
  sessionContextForUser: async (_admin, userId, organizationId) => ({
    userId,
    organizationId,
    user: { id: userId },
    profile: { id: userId, status: "active", role: sessionRole },
  }),
  can: (ctx, _orgId, roles) => roles.includes(ctx?.profile?.role),
};
const seamLog = { questions: [], papers: [] };
let failQuestionSaveAt = Infinity;
const questionAuthoringStub = {
  // Stands in for the authoring service AND writes its row through the same
  // database, so FK targets (questions) really exist.
  saveQuestionForActor: async (q) => {
    if (seamLog.questions.length + 1 === failQuestionSaveAt) return { ok: false, error: "refused" };
    const id = crypto.randomUUID();
    await db.query(
      "insert into questions (id, organization_id, prompt, type, status) values ($1, $2, $3, $4, $5)",
      [id, ORG, String(q.prompt ?? ""), String(q.type ?? "mcq"), "draft"],
    );
    seamLog.questions.push(q);
    return { ok: true, id };
  },
};
const paperAuthoringStub = {
  savePaperForActor: async (raw) => {
    const id = crypto.randomUUID();
    await db.query("insert into quizzes (id, organization_id, title) values ($1, $2, $3)", [id, ORG, String(raw.title ?? "paper")]);
    // The real paper service links the questions; the stub does the same so the
    // attachment count is verifiable in the database.
    for (const qid of (raw.question_ids ?? [])) {
      await db.query("insert into quiz_questions (id, quiz_id, question_id) values ($1, $2, $3)", [crypto.randomUUID(), id, qid]);
    }
    seamLog.papers.push(raw);
    return { ok: true, id };
  },
};

const repoRequire = createRequire(path.join(root, "package.json"));
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request === "../auth" || request === "@/lib/auth") return authStub;
  if (request === "../services/questionAuthoring") return questionAuthoringStub;
  if (request === "../services/paperAuthoring") return paperAuthoringStub;
  if (request.startsWith("./") || request.startsWith("../")) {
    return originalLoad.call(this, request, parent, isMain);
  }
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
};

const requireCompiled = createRequire(import.meta.url);
const planner = requireCompiled(path.join(outDir, "out/lib/ai/planner.js"));
const engine = requireCompiled(path.join(outDir, "out/lib/ai/engine.js"));
const intent = requireCompiled(path.join(outDir, "out/lib/ai/intent.js"));
const generator = requireCompiled(path.join(outDir, "out/lib/ai/generator.js"));
const toolsMod = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));

const { runInstruction } = planner;
const { executeTool } = engine;
const { planFromRules, validateModelPlan } = intent;
const { firstTopicIn } = generator;
const { TOOLS, getTool } = toolsMod;

const ORG = "de000000-0000-4000-8000-000000000f01";
const USER = "de000000-0000-4000-8000-000000000f02";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const SCOPE = { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() };
const ENV = { ARENA_API_KEY: "sk-test-not-real" };

/* ── PGlite with the REAL migration DDL ────────────────────────────────── */
const db = new PGlite();
const migration = (file) => readFileSync(path.join(root, "supabase/migrations", file), "utf8");
const extract = (sql, startPattern) => {
  const start = sql.search(startPattern);
  assert.ok(start >= 0, `DDL not found: ${startPattern}`);
  const end = sql.indexOf("\n);", start);
  return sql.slice(start, end + 3);
};

await db.exec(`
  create schema if not exists auth;
  create table auth.users (id uuid primary key);
  create table public.organizations (id uuid primary key, name text not null default 'Org', status text not null default 'active');
  create table public.profiles (id uuid primary key, email text, platform_role text not null default 'user');
  create table public.academic_years (id uuid primary key default gen_random_uuid(), organization_id uuid, label text);
  create table public.quiz_sessions (id uuid primary key default gen_random_uuid());
  create table public.questions (id uuid primary key, organization_id uuid, prompt text, type text, status text);
  create table public.education_levels (id uuid primary key default gen_random_uuid());
  insert into public.organizations (id) values ('${ORG}');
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
  extract(m0001, /create table public\.quizzes \(/),
  extract(m0001, /create table public\.quiz_questions \(/),
  extract(m0003, /create table if not exists public\.competitions \(/),
  classIdAlter,
  extract(m0011, /create table if not exists public\.competition_events \(/),
  eventLinkAlter,
  extract(m0011, /create table if not exists public\.competition_event_phases \(/),
].join(";\n"));
await db.exec(mPhaseKey.slice(mPhaseKey.indexOf("alter table public.competition_event_phases")));

// The school's REAL class catalogue (Oak).
const OAK_CLASSES = [
  "AP1 (AB)", "AP1 (BC)", "CP", "CE1", "CE2", "CI", "CM1", "KG",
  "Grade 6", "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12", "Grade 13",
];
for (const name of OAK_CLASSES) {
  await db.query("insert into public.classes (organization_id, name) values ($1, $2)", [ORG, name]);
}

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

/* ── A supabase-shaped client over PGlite, memory fallback elsewhere ───── */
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
      const merged = [...p, ...params];
      await db.query(`update ${table} set ${sets}${whereSql}`, merged);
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
    let sql = `select ${state.returning ?? "*"} from ${table}${whereSql}`;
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
      then(resolve, reject) {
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
const classIdFor = async (name) =>
  (await one("select id from classes where organization_id = $1 and name = $2", [ORG, name])).id;

const modelPlanFor = (...steps) =>
  JSON.stringify({ steps: steps.map(([tool, args]) => ({ tool, args, why: "The instruction asks for it." })) });
const transportFailing = async () => {
  throw new Error("model down");
};
const captured = [];
const captureThenReturn = (json) => async (payload) => {
  captured.push(payload);
  return json;
};
const runModel = (instruction, planJson, overrides = {}) =>
  runInstruction(instruction, {
    admin: makeClient(),
    supabase: makeClient(),
    actor: ACTOR,
    scope: SCOPE,
    settings: { preferredProvider: null, preferredModel: null },
    hasPermission: async () => true,
    env: ENV,
    containsStudentData: false,
    modelTransport: captureThenReturn(planJson),
    ...overrides,
  });
const runRules = (instruction) =>
  runInstruction(instruction, {
    admin: makeClient(),
    supabase: makeClient(),
    actor: ACTOR,
    scope: SCOPE,
    settings: {},
    hasPermission: async () => true,
    env: ENV,
    containsStudentData: false,
    modelTransport: transportFailing,
  });

const MANDATED =
  "Create a mathematics competition named Calculus Competition, category Mathematics, level EP1, exactly one phase named Calculus Competition and exactly 20 questions.";
const MANDATED_CE2 = MANDATED.replace("level EP1", "level CE2");

/* ═══ 1. The planner receives the real input schema ═════════════════════ */

await test("the model is given create_competition's real JSON Schema, not just its name", async () => {
  captured.length = 0;
  // A PLANNING instruction (greetings are answered conversationally by design,
  // without the tool-planning prompt — see test-ai-multimodal H1).
  await runModel(
    "create a competition for CE2",
    JSON.stringify({ steps: [], refusal: "What should the competition be called?" }),
  );
  eq(captured.length, 1, "the transport must receive the call");
  const system = String(captured[0].system ?? "");
  ok(system.includes('"grade_label"'), "the schema names grade_label");
  ok(system.includes('"max_questions"'), "the schema names max_questions");
  ok(system.includes('"required"'), "the schema states required properties");
  ok(system.includes('"phases"'), "the nested phase structure is present");
  ok(system.includes("Calculus") || system.includes("title"), "property names are spelled out");
});

await test("validateModelPlan normalizes safe aliases and preserves nested structures", () => {
  const { steps, needsInfo } = validateModelPlan(
    {
      steps: [
        {
          tool: "create_competition",
          args: { name: "Aliased Cup", level: "CE2", category: "Mathematics", phases: [{ name: "Final", questions: 4 }] },
        },
      ],
    },
    new Set(TOOLS.map((t) => t.name)),
  );
  eq(needsInfo, [], "nothing is missing after normalization");
  eq(steps[0].args.title, "Aliased Cup", "name → title");
  eq(steps[0].args.grade_label, "CE2", "level → grade_label");
  eq(steps[0].args.phases, [{ title: "Final", max_questions: 4 }], "nested name/questions → title/max_questions");
});

/* ═══ 2. The mandated request with a VALID class, end to end ════════════ */

await test("the full valid-class request creates the phase, exactly 20 questions and links them all", async () => {
  await resetTables();
  seamLog.questions.length = 0;
  seamLog.papers.length = 0;
  failQuestionSaveAt = Infinity;
  const run = await runModel(
    MANDATED_CE2,
    // The model answers with `name`/`level`/nested `name`/`questions` — the
    // exact shapes that used to be silently dropped or mangled.
    modelPlanFor([
      "create_competition",
      {
        name: "Calculus Competition",
        category: "Mathematics",
        level: "CE2",
        phases: [{ name: "Calculus Competition", questions: 20 }],
      },
    ]),
  );
  eq(run.outcomes.length, 1);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));

  eq(await count("select count(*)::int as n from competitions"), 1, "exactly one competition");
  const comp = await one("select * from competitions");
  eq(comp.title, "Calculus Competition", "the title survived the alias");
  eq(comp.category, "mathematics");
  eq(comp.status, "draft", "still a draft");
  eq(comp.visibility, "private");
  eq(comp.class_id, await classIdFor("CE2"), "linked to the real CE2 class row");
  eq(comp.settings?.grade_label, "CE2", "the level is the valid class");
  ok(comp.event_id && comp.quiz_id, "event and paper linked");

  eq(await count("select count(*)::int as n from competition_events"), 1);
  eq(await count("select count(*)::int as n from competition_event_phases"), 1, "exactly one phase");
  const phase = await one("select * from competition_event_phases");
  eq(phase.title, "Calculus Competition", "the phase keeps the requested name");
  eq(Number(phase.max_questions), 20, "the exact question count");
  eq(phase.phase_key, "elimination");

  eq(await count("select count(*)::int as n from questions"), 20, "exactly 20 questions generated");
  eq(await count("select count(*)::int as n from quiz_questions"), 20, "all 20 linked to the competition paper");
  eq(seamLog.questions.length, 20, "the authoring mechanism was asked for exactly 20");
  const paper = seamLog.papers[0];
  eq(paper.sections, [{ id: "A", title: "Calculus Competition", questions: 20, marks: 0 }]);
  eq(paper.question_ids.length, 20, "the paper carries all the question ids");
  ok(/visibility: private/.test(run.outcomes[0].summary), run.outcomes[0].summary);
  ok(!/published|registration is open/i.test(run.outcomes[0].summary), "never claims publication");
});

await test("`name` alone is normalized to `title`", async () => {
  await resetTables();
  const run = await runModel(
    "Create a competition called Coupe Aliases.",
    modelPlanFor(["create_competition", { name: "Coupe Aliases" }]),
  );
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const comp = await one("select * from competitions");
  eq(comp.title, "Coupe Aliases");
});

/* ═══ 3. Clarifications instead of errors or partial creations ══════════ */

await test("a missing title asks a question — it never answers \"Title is required.\"", async () => {
  await resetTables();
  const run = await runModel(
    "Create a mathematics competition for CE2.",
    modelPlanFor(["create_competition", { category: "Mathematics", grade_label: "CE2" }]),
  );
  eq(run.outcomes.length, 0, "nothing is executed");
  const question = String(run.plan.refusal ?? "");
  ok(question.includes("?"), `the reply is a question — got: ${question}`);
  ok(question.toLowerCase().includes("title"), "the question names what is missing");
  ok(!/is required/i.test(question), `never a raw validation error — got: ${question}`);
  eq(await count("select count(*)::int as n from competitions"), 0);
});

await test("EP1 is answered with a clarification listing the real classes, and creates nothing", async () => {
  await resetTables();
  seamLog.questions.length = 0;
  const run = await runModel(
    MANDATED,
    modelPlanFor([
      "create_competition",
      {
        title: "Calculus Competition",
        category: "Mathematics",
        grade_label: "EP1",
        phases: [{ title: "Calculus Competition", max_questions: 20 }],
      },
    ]),
  );
  eq(run.outcomes.length, 1);
  eq(run.outcomes[0].ok, false, JSON.stringify(run.outcomes[0]));
  const reply = String(run.outcomes[0].detail ?? "");
  ok(reply.includes("EP1"), "the question names what the user said");
  ok(reply.includes("?"), "it is a question");
  ok(reply.includes("CE2"), "it lists the school's real classes");
  ok(!/is required/i.test(reply), `never a raw validation error — got: ${reply}`);
  eq(await count("select count(*)::int as n from competitions"), 0, "EP1 never becomes a competition");
  eq(await count("select count(*)::int as n from competition_event_phases"), 0);
  eq(await count("select count(*)::int as n from questions"), 0);
  eq(await count("select count(*)::int as n from questions where prompt = 'seed question'"), 0);
  eq(seamLog.questions.length, 0, "never mapped to another class: no question generation happened");
});

await test("the deterministic path also refuses EP1 with the same clarification", async () => {
  await resetTables();
  const run = await runRules(MANDATED);
  eq(run.outcomes.length, 1);
  eq(run.outcomes[0].ok, false, JSON.stringify(run.outcomes[0]));
  ok(String(run.outcomes[0].detail ?? "").includes("EP1"), "the rules path surfaces the same question");
  eq(await count("select count(*)::int as n from competitions"), 0);
});

// Live run 50270155510: the real model answered the EP1 request with a lone
// get_school_structure ("check the real classes first"). Plans run in one
// pass, so that would have created nothing and asked nothing.
const LIVE_EP1 =
  "Create a mathematics competition named Wrong Class Cup for EP1 students with exactly one phase named Sprint and exactly 10 questions. Private draft.";
const READ_ONLY_PLAN = modelPlanFor(["get_school_structure", { include_counts: false }]);
const sequence = (...replies) => {
  const calls = [];
  const transport = async (payload) => {
    calls.push(payload);
    return replies[Math.min(calls.length - 1, replies.length - 1)];
  };
  return { transport, calls };
};
const EP1_QUESTION = "« EP1 » ne fait pas partie des classes de l'école (CP, CE1, CE2, CM1…). Pour quelle classe faut-il créer « Wrong Class Cup » ?";

await test("a creation request planned as a lone read: the model is asked once more and the teacher gets the EP1 question; nothing is created", async () => {
  await resetTables();
  seamLog.questions.length = 0;
  const model = sequence(READ_ONLY_PLAN, JSON.stringify({ steps: [], refusal: EP1_QUESTION }));
  const run = await runModel(LIVE_EP1, READ_ONLY_PLAN, { modelTransport: model.transport });
  const reply = String(run.plan.refusal ?? run.outcomes.map((o) => (o.ok ? o.summary : o.detail)).join(" "));
  eq(model.calls.length, 2, "exactly one more planning call");
  ok(/<correction>[\s\S]*single plan runs in order/.test(String(model.calls[1]?.user ?? "")),
    "the second call says a single plan runs in order with no model call between steps");
  ok(!run.outcomes.some((o) => o.tool === "get_school_structure"), `the lone read is not what answers a creation request — outcomes: ${run.outcomes.map((o) => o.tool).join(",")}`);
  ok(reply.includes("EP1") && reply.includes("?") && /class/i.test(reply), `the teacher is asked about the class — got: ${reply.slice(0, 200)}`);
  eq(await count("select count(*)::int as n from competitions"), 0, "nothing created");
  eq(seamLog.questions.length, 0, "no question generation happened");
});

await test("the corrected plan may be the creation itself (valid class): the draft is created", async () => {
  await resetTables();
  const model = sequence(
    READ_ONLY_PLAN,
    modelPlanFor(["create_competition", { title: "Calculus Competition", category: "Mathematics", grade_label: "CE2", phases: [{ title: "Calculus Competition", max_questions: 20 }] }]),
  );
  const run = await runModel(MANDATED_CE2, READ_ONLY_PLAN, { modelTransport: model.transport });
  ok(run.outcomes.some((o) => o.tool === "create_competition" && o.ok), `create_competition ran — ${JSON.stringify(run.outcomes.map((o) => [o.tool, o.ok, o.detail])).slice(0, 240)}`);
  eq(await count("select count(*)::int as n from competitions"), 1, "the draft exists");
  ok(/asked once more/.test(run.plan.note ?? "") && run.plan.strategy === "model", `the model's corrected plan was used — ${run.plan.strategy}: ${run.plan.note}`);
});

await test("if the second plan is still only reads, the planner stops there (two calls, never a loop)", async () => {
  await resetTables();
  const model = sequence(READ_ONLY_PLAN, READ_ONLY_PLAN, READ_ONLY_PLAN);
  const plan = await planner.planInstruction(LIVE_EP1, {
    admin: makeClient(),
    supabase: makeClient(),
    actor: ACTOR,
    scope: SCOPE,
    settings: { preferredProvider: null, preferredModel: null },
    hasPermission: async () => true,
    env: ENV,
    containsStudentData: false,
    modelTransport: model.transport,
  });
  eq(model.calls.length, 2, "one correction attempt only");
  ok(!plan.steps.some((s) => s.tool === "create_class"), `the rules router's create_class misreading ("… Class Cup") is never used — ${plan.steps.map((s) => s.tool).join(",")}`);
});

await test("a QUESTION about competitions keeps its read plan and costs no second call", async () => {
  await resetTables();
  for (const question of [
    "How many competitions did we create this term?",
    "Combien de compétitions avons-nous créées ce trimestre ?",
    "Show me the competitions we organised for CE2.",
  ]) {
    const model = sequence(modelPlanFor(["list_competitions", {}]));
    const run = await runModel(question, "", { modelTransport: model.transport });
    ok(
      model.calls.length === 1 && run.plan.strategy === "model" && run.plan.steps.length === 1 && run.plan.steps[0].tool === "list_competitions",
      `${question} → calls=${model.calls.length} ${run.plan.strategy}: ${run.plan.steps.map((s) => s.tool).join(",") || run.plan.refusal}`,
    );
  }
});

await test("a phase without its exact question count asks, and never writes a partial record", async () => {
  await resetTables();
  // Plan level: the schema requires max_questions, so the planner asks.
  const planned = await runModel(
    "Create a competition named Partial Cup with a final phase.",
    modelPlanFor(["create_competition", { title: "Partial Cup", phases: [{ name: "Final" }] }]),
  );
  eq(planned.outcomes.length, 0, "the incomplete plan is not executed");
  ok(String(planned.plan.refusal ?? "").includes("?"), "the planner asks for the count");
  ok(String(planned.plan.refusal ?? "").includes("max_questions"), "it names the missing field");

  // Handler backstop (REST/MCP/direct callers): same answer, still nothing written.
  const result = await executeTool(
    { tool: "create_competition", args: { title: "Partial Cup", phases: [{ title: "Final" }] }, actor: ACTOR, scope: SCOPE },
    { admin: makeClient(), supabase: makeClient(), settings: {}, hasPermission: async () => true, env: ENV },
  );
  eq(result.ok, false);
  ok(/How many questions/.test(String(result.detail ?? "")), String(result.detail ?? ""));
  eq(await count("select count(*)::int as n from competitions"), 0, "no partial structure");
  eq(await count("select count(*)::int as n from competition_event_phases"), 0);
});

/* ═══ 4. Permissions and compatibility ══════════════════════════════════ */

await test("without the permission nothing is planned and nothing is written", async () => {
  await resetTables();
  const run = await runModel(
    MANDATED_CE2,
    modelPlanFor(["create_competition", { title: "Interdit", phases: [{ title: "X", max_questions: 3 }] }]),
    { hasPermission: async () => false },
  );
  eq(run.outcomes.length, 0);
  ok(String(run.plan.refusal ?? "").toLowerCase().includes("permission"), run.plan.refusal ?? "");
  eq(await count("select count(*)::int as n from competitions"), 0);
});

await test("creation without phases or a class still works exactly as before", async () => {
  await resetTables();
  const run = await runModel(
    "Crée une compétition appelée Coupe Simple",
    modelPlanFor(["create_competition", { title: "Coupe Simple" }]),
  );
  eq(run.outcomes[0]?.ok, true, JSON.stringify(run.outcomes[0]));
  eq(await count("select count(*)::int as n from competitions"), 1);
  eq(await count("select count(*)::int as n from competition_event_phases"), 0);
  eq(await count("select count(*)::int as n from questions"), 0);
  const comp = await one("select * from competitions");
  eq(comp.status, "draft");
  eq(comp.visibility, "private");
});

await test("the deterministic router creates the valid-class request end to end (model down)", async () => {
  await resetTables();
  seamLog.questions.length = 0;
  const run = await runRules(
    "Create a mathematics competition named Science Bowl, category Mathematics, level CE2, with exactly one phase named Qualifiers and exactly 5 questions.",
  );
  eq(run.outcomes.length, 1);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const comp = await one("select * from competitions");
  eq(comp.title, "Science Bowl");
  eq(comp.class_id, await classIdFor("CE2"));
  const phase = await one("select * from competition_event_phases");
  eq(phase.title, "Qualifiers");
  eq(Number(phase.max_questions), 5, "exact count honoured");
  eq(await count("select count(*)::int as n from quiz_questions"), 5);
});

await test("a model that declines with a capability excuse never blocks the full request", async () => {
  // The exact refusal real users received in production: a fabricated
  // limitation ("can't set visibility or add phases from here") while the tool
  // schema supports all of it. The deterministic router must complete the
  // request instead of surrendering to the hedge.
  await resetTables();
  seamLog.questions.length = 0;
  const QUOTED_REFUSAL =
    "I can create an unpublished competition draft without opening registration, but I can't set its " +
    "visibility to private or add a phase with 20 questions from here. I've left it uncreated so you can " +
    "set it up as requested in Competitions.";
  const run = await runModel(
    "Create a mathematics competition named Mathematics Challenge \u2013 Grade 4 for CE2 students. " +
      "Create exactly one phase named Mathematics Challenge containing exactly 20 mathematics questions " +
      "appropriate for Grade 4 students. Save it as a private draft. Do not publish it or open registration.",
    JSON.stringify({ steps: [], refusal: QUOTED_REFUSAL }),
  );
  const comp = await one("select * from competitions");
  ok(comp, "the competition must exist — the hedge must not block it");
  eq(comp.title, "Mathematics Challenge \u2013 Grade 4");
  eq(comp.class_id, await classIdFor("CE2"), "linked to the real CE2 class row");
  eq(comp.visibility, "private");
  eq(comp.status, "draft");
  const phase = await one("select * from competition_event_phases");
  eq(phase.title, "Mathematics Challenge");
  eq(Number(phase.max_questions), 20);
  eq(await count("select count(*)::int as n from questions"), 20);
  eq(await count("select count(*)::int as n from quiz_questions"), 20, "all 20 linked to the paper");
  eq(run.outcomes[0]?.ok, true, JSON.stringify(run.outcomes[0]));
});

await test("a decline is still honoured when it asks a real question", async () => {
  await resetTables();
  const run = await runModel(
    "Create a mathematics competition named Question Case for CE2 with one phase named Sprint containing 5 questions.",
    JSON.stringify({ steps: [], refusal: "Which class should this competition be for?" }),
  );
  eq(run.outcomes.length, 0, "a question is the final answer, nothing runs");
  ok(String(run.plan.refusal).includes("Which class"), run.plan.refusal ?? "");
  eq(await count("select count(*)::int as n from competitions"), 0);
});

await test("a decline for a request with no stated name is honoured, not invented", async () => {
  await resetTables();
  const run = await runModel(
    "Create a mathematics competition for CE2 students with one phase named Sprint containing 5 questions.",
    JSON.stringify({ steps: [], refusal: "I can't create that from here." }),
  );
  eq(run.outcomes.length, 0, "no name in the request — nothing is invented");
  eq(await count("select count(*)::int as n from competitions"), 0);
});

await test("a model-invented name is never used: the teacher is asked instead", async () => {
  // Observed with the real model: asked to create a competition with NO name,
  // it proposed "CE2 Mathematics Competition". Rule 1 (never invent a name) is
  // enforced by the planner now — a title the request never states becomes a
  // question, and nothing is written.
  await resetTables();
  const run = await runModel(
    "Create a mathematics competition for CE2 students with exactly one phase named Sprint containing exactly 10 questions. Private draft.",
    modelPlanFor([
      "create_competition",
      {
        title: "CE2 Mathematics Competition",
        grade_label: "CE2",
        visibility: "private",
        phases: [{ title: "Sprint", max_questions: 10 }],
      },
    ]),
  );
  eq(run.outcomes.length, 0, "an invented name must not be executed");
  eq(await count("select count(*)::int as n from competitions"), 0);
  ok(/called|title/i.test(String(run.plan.refusal ?? "")), `expected a naming question, got: ${run.plan.refusal ?? ""}`);
  ok(/\?/.test(String(run.plan.refusal ?? "")), "it must be a question");
});

await test("a model plan for the wrong operation is replaced by the deterministic router", async () => {
  // Observed live: the model can drift to a different operation than the one
  // the teacher named. The teacher's words decide the operation — the drifted
  // plan must never survive, whatever the deterministic router then plans.
  const run = await runModel(
    "Create a competition for CE2 students.",
    modelPlanFor([
      "create_examination",
      {
        instruction: "Create a draft Mathematics examination for CE2, written in English.",
        subject: "Mathematics",
        grade_label: "CE2",
      },
    ]),
  );
  eq(run.plan.strategy, "rules", "the deterministic router planned it");
  ok(run.plan.steps.every((s) => s.tool === "create_competition"), "only the requested operation is planned");
  ok(!run.plan.steps.some((s) => s.tool === "create_examination"), "the drifted examination plan must not survive");
  ok(run.outcomes.every((o) => o.tool === "create_competition"), "only the requested operation runs");
  eq(await count("select count(*)::int as n from competitions"), 1);
});

await test("a question count the teacher never stated becomes a question, not a guess", async () => {
  // Rule 5 says never invent a count — enforced like titles: the plan stops
  // and asks instead of creating a phase under a number nobody chose.
  const run = await runModel(
    "Create a competition called Science Bowl for CE2 students.",
    modelPlanFor([
      "create_competition",
      {
        title: "Science Bowl",
        grade_label: "CE2",
        phases: [{ title: "Round 1", max_questions: 10 }],
      },
    ]),
  );
  const before = await count("select count(*)::int as n from competitions");
  eq(run.plan.steps.length, 0, "the invented count must not be executed");
  ok(/how many|count|combien/i.test(String(run.plan.refusal ?? "")), `expected a count question, got: ${run.plan.refusal ?? ""}`);
  ok(/\?/.test(String(run.plan.refusal ?? "")), "it must be a question");
  eq(await count("select count(*)::int as n from competitions"), before);
});

/* ════════════════════════════════════════════════════════════════════ */

Module._load = originalLoad;
rmSync(outDir, { recursive: true, force: true });
console.log(`\nAI competition creation flow: ${n} checks passed.`);
