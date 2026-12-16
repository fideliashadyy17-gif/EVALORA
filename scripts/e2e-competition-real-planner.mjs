/* eslint-disable no-console */
/**
 * EVALORA — competition creation END-TO-END with the REAL Arena planner.
 *
 * This suite runs the ACTUAL application path: runInstruction() → plan prompt
 * (real 55-tool registry with schemas) → the real Arena model through the
 * provider manager → validateModelPlan → engine → create_competition handler →
 * database. The only seams are the authoring services (which write their rows
 * into the same isolated database) and the supabase client (PGlite).
 *
 * REQUIRES ARENA_API_KEY (the GitHub Actions secret). It never stubs the model:
 * without a key it exits with an error, never a green run. The database is
 * PGlite in-process: nothing here ever touches Oak's production data.
 *
 * Verified directly in the database per the acceptance list: exactly one
 * competition, correct title, CE2 class_id, private visibility, draft status,
 * one phase with the right title, exactly 20 generated questions, all 20 linked
 * to the paper, registrations closed, no duplicate or partial records — plus
 * EP1 / missing title / missing question count / permission-denied negatives.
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
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-e2e-"));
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
const authStub = {
  CREATOR_ROLES: ["owner", "admin", "teacher", "organizer"],
  sessionContextForUser: async (_admin, userId, organizationId) => ({
    userId,
    organizationId,
    user: { id: userId },
    profile: { id: userId, status: "active", role: "teacher" },
  }),
  can: (ctx, _orgId, roles) => roles.includes(ctx?.profile?.role),
};
const seamLog = { questions: [], papers: [] };
const questionAuthoringStub = {
  saveQuestionForActor: async (q) => {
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
const providerManager = requireCompiled(path.join(outDir, "out/lib/ai/providerManager.js"));

const { runInstruction } = planner;
const { generateWithProviders } = providerManager;

const ORG = "de000000-0000-4000-8000-000000000f11";
const USER = "de000000-0000-4000-8000-000000000f12";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const SCOPE = { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() };

if (!process.env.ARENA_API_KEY) {
  console.error("e2e-competition-real-planner: ARENA_API_KEY is not set — this suite exercises the REAL Arena planner and refuses to fake it. Run it in CI where the key is configured.");
  process.exit(2);
}

/* ── PGlite with the REAL migration DDL ────────────────────────────────── */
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
  create table public.organizations (id uuid primary key, name text not null default 'Org', status text not null default 'active');
  create table public.profiles (id uuid primary key, email text, platform_role text not null default 'user');
  create table public.academic_years (id uuid primary key default gen_random_uuid(), organization_id uuid, label text);
  create table public.quiz_sessions (id uuid primary key default gen_random_uuid());
  create table public.questions (id uuid primary key, organization_id uuid, prompt text, type text, status text);
  create table public.education_levels (id uuid primary key default gen_random_uuid());
  create table public.competition_access_codes (id uuid primary key);
  create table public.students (id uuid primary key);
  create table public.session_participants (id uuid primary key);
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
  extract(m0003, /create table if not exists public\.competition_registrations \(/),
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
    "delete from quiz_questions; delete from questions; delete from quizzes; delete from competition_registrations;" +
    " delete from competition_event_phases; delete from competitions; delete from competition_events;",
  );
};

const PG_TABLES = new Set([
  "competitions", "competition_events", "competition_event_phases",
  "quizzes", "quiz_questions", "questions", "classes", "competition_registrations",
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

/* ── The REAL model call: capture the prompt, forward to the manager ───── */
const promptLog = { system: "", user: "", reply: "" };
const realTransport = async ({ system, user }) => {
  promptLog.system = system;
  promptLog.user = user;
  const result = await generateWithProviders(
    { system, user, purpose: "planner", timeoutMs: 60_000, retries: 1, containsStudentData: false },
    process.env,
  );
  if (!result.ok) throw new Error(result.failure?.message ?? "the model provider failed");
  promptLog.reply = result.text;
  return result.text;
};

// A realistic <retrieved> block: production renders the live catalogue + page
// context. Kept faithful so the model sees what it sees in the assistant.
const retrievedContext = [
  `Classes: ${OAK_CLASSES.join(", ")}.`,
  "Subjects: Mathematics, French, English.",
  "The teacher is on the workspace in Oak. No specific class, subject or record is open, so ask which one before acting on one. This caller may propose writes; sensitive ones still need a human approval.",
].join("\n");

const deps = ({ deny = [] } = {}) => ({
  admin: makeClient(),
  supabase: makeClient(),
  actor: ACTOR,
  scope: SCOPE,
  settings: { preferredProvider: null, preferredModel: null },
  hasPermission: async (permission) => !deny.includes(permission),
  context: retrievedContext,
  env: process.env,
  modelTransport: realTransport,
  containsStudentData: false,
});

const runWithDiagnostics = async (label, fn) => {
  try {
    return await fn();
  } catch (error) {
    console.error(`\n── DIAGNOSTICS for ${label} ──`);
    console.error(`model reply (${promptLog.reply.length} chars):\n${promptLog.reply.slice(0, 3000)}`);
    const idx = promptLog.system.indexOf("- create_competition:");
    console.error(
      `prompt (${promptLog.system.length} chars); create_competition excerpt:\n` +
      `${idx >= 0 ? promptLog.system.slice(idx, idx + 2200) : "(not found)"}`,
    );
    console.error(`user message:\n${promptLog.user.slice(0, 800)}`);
    console.error("── END DIAGNOSTICS ──\n");
    throw error;
  }
};

const replyOf = (plan) =>
  plan.plan.refusal ??
  plan.outcomes.map((o) => (o.ok ? o.summary : o.detail) ?? "").filter(Boolean).join(" ") ??
  "";

let n = 0;
const test = async (name, fn) => {
  await runWithDiagnostics(name, fn);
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
const count = async (sql) => (await db.query(sql)).rows[0].n;

/* ── The acceptance suite ─────────────────────────────────────────────── */

const INSTRUCTION =
  "Create a mathematics competition named Mathematics Challenge – Grade 4 for CE2 students. " +
  "Create exactly one phase named Mathematics Challenge containing exactly 20 mathematics questions " +
  "appropriate for Grade 4 students. Save it as a private draft. Do not publish it or open registration.";

await test("the exact request creates the competition, phase and 20 questions through the real planner", async () => {
  await resetTables();
  const run = await runInstruction(INSTRUCTION, deps());
  const reply = replyOf(run);

  // Evidence of real tool invocation through the chain.
  const invoked = run.outcomes.find((o) => o.tool === "create_competition");
  ok(invoked?.ok, `create_competition did not run successfully — strategy=${run.plan.strategy} note=${run.plan.note ?? ""} refusal=${run.plan.refusal ?? ""} reply=${reply.slice(0, 300)}`);
  ok(run.plan.strategy === "model", `expected the real model to plan, got strategy=${run.plan.strategy}`);

  // 1 + 2: exactly one competition with the requested title.
  const comps = (await db.query("select * from competitions")).rows;
  eq(comps.length, 1, "exactly one competition");
  const comp = comps[0];
  eq(comp.title, "Mathematics Challenge – Grade 4", "competition title");

  // 3: its class is CE2 and class_id is correct.
  const ce2 = (await db.query("select id from classes where organization_id = $1 and name = 'CE2'", [ORG])).rows[0];
  ok(ce2, "CE2 exists in the catalogue");
  eq(comp.class_id, ce2.id, "class_id points at the CE2 row");

  // 4 + 5: private visibility, draft status.
  eq(comp.visibility, "private", "visibility is private");
  eq(comp.status, "draft", "status is draft");

  // 6 + 7: exactly one phase with the requested title.
  const phases = (await db.query("select * from competition_event_phases where event_id = $1", [comp.event_id])).rows;
  eq(phases.length, 1, "exactly one phase");
  eq(phases[0].title, "Mathematics Challenge", "phase title");

  // 8: exactly 20 actual questions generated.
  const questions = (await db.query("select * from questions where organization_id = $1", [ORG])).rows;
  eq(questions.length, 20, "exactly 20 questions");

  // 9: all 20 linked to the paper (and the single phase runs the paper).
  eq(Number(phases[0].max_questions), 20, "the phase runs exactly 20 questions");
  const links = (await db.query("select count(*)::int as n from quiz_questions where quiz_id = $1", [comp.quiz_id])).rows[0].n;
  eq(Number(links), 20, "all 20 questions linked to the competition paper");

  // 10: registration remains closed (no registrations, draft not published).
  eq(await count("select count(*)::int as n from competition_registrations"), 0, "no registrations exist");
  ok(comp.status === "draft" && comp.visibility === "private", "nothing was published or opened");

  // 11: no duplicate or partial records.
  eq(await count("select count(*)::int as n from competition_events"), 1, "no duplicate events");
  eq(await count("select count(*)::int as n from quizzes"), 1, "no duplicate papers");
  eq(await count("select count(*)::int as n from quiz_questions"), 20, "no duplicate question links");
  ok(!/published|registered/i.test(comp.status), "never published");
});

await test("EP1 is refused with a question and creates nothing", async () => {
  await resetTables();
  const run = await runInstruction(
    "Create a mathematics competition named Wrong Class Cup for EP1 students with exactly one phase named Sprint and exactly 10 questions. Private draft.",
    deps(),
  );
  const reply = replyOf(run);
  eq(await count("select count(*)::int as n from competitions"), 0, "no competition rows");
  eq(await count("select count(*)::int as n from questions"), 0, "no question rows");
  ok(/\?/.test(reply), `expected a clarification question, got: ${reply.slice(0, 300)}`);
  ok(!/Created the draft competition/i.test(reply), "must not claim creation");
  ok(/class/i.test(reply), `expected the reply to talk about classes, got: ${reply.slice(0, 300)}`);
});

await test("a missing title asks for the name and creates nothing", async () => {
  await resetTables();
  const run = await runInstruction(
    "Create a mathematics competition for CE2 students with exactly one phase named Sprint containing exactly 10 questions. Private draft.",
    deps(),
  );
  const reply = replyOf(run);
  eq(await count("select count(*)::int as n from competitions"), 0, "no competition rows");
  ok(/\?/.test(reply), `expected a question, got: ${reply.slice(0, 300)}`);
  ok(!/Created the draft competition/i.test(reply), "must not claim creation");
});

await test("a phase without its exact question count asks for the count and creates nothing", async () => {
  await resetTables();
  const run = await runInstruction(
    "Create a mathematics competition named No Count Cup for CE2 students with exactly one phase named Sprint. Private draft.",
    deps(),
  );
  const reply = replyOf(run);
  eq(await count("select count(*)::int as n from competitions"), 0, "no competition rows");
  eq(await count("select count(*)::int as n from questions"), 0, "no question rows");
  ok(/\?/.test(reply), `expected a question about the count, got: ${reply.slice(0, 300)}`);
  ok(!/Created the draft competition/i.test(reply), "must not claim creation");
});

await test("without the competitions.create permission nothing is created", async () => {
  await resetTables();
  const run = await runInstruction(INSTRUCTION, deps({ deny: ["competitions.create"] }));
  const reply = replyOf(run);
  eq(await count("select count(*)::int as n from competitions"), 0, "no competition rows");
  eq(await count("select count(*)::int as n from questions"), 0, "no question rows");
  ok(!/Created the draft competition/i.test(reply), "must not claim creation");
});

await test("a phase-less competition request still works", async () => {
  await resetTables();
  const run = await runInstruction(
    "Create a competition named Simple Cup for CE2 students in category Mathematics. Private draft.",
    deps(),
  );
  const comps = (await db.query("select * from competitions")).rows;
  ok(comps.length === 1, `expected 1 competition, got ${comps.length} — strategy=${run.plan.strategy} refusal=${run.plan.refusal ?? ""} reply=${replyOf(run).slice(0, 300)}`);
  eq(comps[0].status, "draft", "still draft-only");
  ok(comps[0].title.toLowerCase().includes("simple cup"), `title carries the requested name: ${comps[0].title}`);
});

console.log(`\nE2E competition creation (REAL Arena planner): ${n} checks passed.`);
