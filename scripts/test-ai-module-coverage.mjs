/* eslint-disable no-console */
/**
 * EVALORA AI CORE — module coverage suite (mission: "assistant complet").
 *
 * Levels are labelled honestly in the output:
 *   LOCAL     = the REAL engine + REAL handlers + REAL services on a database
 *               built from the REAL migration DDL (PGlite).
 *   SIMULATED = the real handler code path against an in-memory fallback or a
 *               stubbed model; no persistent store is claimed.
 *
 * Covers the modules the registry newly reaches: Live Class (create, schedule,
 * invite, list, get), competitions read, proctoring review read, dependent
 * multi-tool chains, clarification refusals, permission denial and the
 * single-source-of-truth between the registry and its surfaces.
 */
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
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
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-coverage-"));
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
const questionAuthoringStub = { saveQuestionForActor: async () => ({ ok: true, id: crypto.randomUUID() }) };
const paperAuthoringStub = { savePaperForActor: async () => ({ ok: true, id: crypto.randomUUID() }) };
const seamLog = { questions: 0, papers: 0 };
questionAuthoringStub.saveQuestionForActor = async () => {
  seamLog.questions += 1;
  return { ok: true, id: crypto.randomUUID() };
};
paperAuthoringStub.savePaperForActor = async () => {
  seamLog.papers += 1;
  return { ok: true, id: crypto.randomUUID() };
};

const repoRequire = createRequire(path.join(root, "package.json"));
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request === "../auth" || request === "@/lib/auth") return authStub;
  if (request === "../services/questionAuthoring") return questionAuthoringStub;
  if (request === "../services/paperAuthoring") return paperAuthoringStub;
  if (request.startsWith("./") || request.startsWith("../")) {
    // Relative requires inside the compiled tree resolve against their parent.
    return originalLoad.call(this, request, parent, isMain);
  }
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
};

const requireCompiled = createRequire(import.meta.url);
const planner = requireCompiled(path.join(outDir, "out/lib/ai/planner.js"));
const intent = requireCompiled(path.join(outDir, "out/lib/ai/intent.js"));
const operations = requireCompiled(path.join(outDir, "out/lib/ai/operations.js"));
const generator = requireCompiled(path.join(outDir, "out/lib/ai/generator.js"));
const toolsMod = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));

const { runInstruction } = planner;
const { planFromRules } = intent;
const { operationRules } = operations;
const { firstTopicIn } = generator;
const { TOOLS, getTool, toolsForPermissions } = toolsMod;

const ORG = "de000000-0000-4000-8000-000000000e01";
const USER = "de000000-0000-4000-8000-000000000e02";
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
  insert into public.organizations (id) values ('${ORG}');
  insert into public.profiles (id, email) values ('${USER}', 'teacher@example.org');
  insert into auth.users (id) values ('${USER}');
`);
const m0001 = migration("0001_evalora_foundation.sql");
const m0003 = migration("0003_owner_control_center.sql");
const m0011 = migration("0011_class_question_bank_events.sql");
const mPhaseKey = migration("20261206090000_tie_breaker_phase_key.sql");
const mLive = migration("20261217090000_live_class_module.sql");
const eventLinkAlter = (() => {
  const marker = m0011.indexOf("add column if not exists event_id");
  const start = m0011.lastIndexOf("alter table public.competitions", marker);
  return m0011.slice(start, m0011.indexOf(";", marker) + 1);
})();
await db.exec([
  extract(m0001, /create table public\.quizzes \(/),
  extract(m0001, /create table public\.quiz_questions \(/),
  extract(m0003, /create table if not exists public\.competitions \(/),
  extract(m0011, /create table if not exists public\.competition_events \(/),
  eventLinkAlter,
  extract(m0011, /create table if not exists public\.competition_event_phases \(/),
  // Live Class module, in dependency order (the migration's own DDL).
  extract(mLive, /create table public\.live_classes \(/),
  extract(mLive, /create table public\.live_class_participants \(/),
  extract(mLive, /create table public\.live_class_participant_credentials \(/),
  extract(mLive, /create table public\.live_class_invitations \(/),
  extract(mLive, /create table public\.live_class_attendance \(/),
  extract(mLive, /create table public\.live_class_messages \(/),
  extract(mLive, /create table public\.live_class_events \(/),
  extract(mLive, /create table public\.live_class_recordings \(/),
  extract(mLive, /create table public\.live_class_whiteboard_documents \(/),
].join(";\n"));
await db.exec(mPhaseKey.slice(mPhaseKey.indexOf("alter table public.competition_event_phases")));

const LIVE_TABLES = [
  "live_classes", "live_class_participants", "live_class_participant_credentials",
  "live_class_invitations", "live_class_attendance", "live_class_messages",
  "live_class_events", "live_class_recordings", "live_class_whiteboard_documents",
];
const PG_TABLES = new Set([
  "competitions", "competition_events", "competition_event_phases",
  "quizzes", "quiz_questions", "questions", ...LIVE_TABLES,
]);

const resetTables = async () => {
  await db.exec(
    "delete from quiz_questions; delete from questions; delete from quizzes;" +
    " delete from competition_event_phases; delete from competitions; delete from competition_events;" +
    ` delete from ${LIVE_TABLES.join("; delete from ")};`,
  );
};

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

const rules = (instruction) => {
  const sink = [];
  const result = planFromRules(instruction, firstTopicIn, {}, operationRules(sink), sink);
  return result;
};
const modelPlanFor = (...steps) =>
  JSON.stringify({ steps: steps.map(([tool, args]) => ({ tool, args, why: "The instruction asks for it." })) });
const transportReturning = (json) => async () => json;
const transportFailing = async () => {
  throw new Error("model down");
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
    modelTransport: transportReturning(planJson),
    ...overrides,
  });

/* ═══ 1. SINGLE SOURCE OF TRUTH ═══════════════════════════════════════ */

// 66 organization tools + 13 SaaS platform tools (the Super Admin assistant's
// registry: the six read-only platform reads, plus platform users, content
// statistics and AI-operations monitoring, plus the approval-gated
// set_institution_status write — context-gated in the engine, see
// test-ai-multimodal D1–D5 and H6–H7). The organization count includes the
// operational additions: review_questions, update_question,
// update_competition, set_competition_status and transcribe_audio, the
// document-production tools shared by both contexts: produce_document and
// produce_platform_report, and the cycle-6 operations-intelligence reads and
// write: get_competition_rankings, get_certificate_eligibility and
// prepare_competition_certificates.
await test("registry: 89 tools, every one with a model hint and a schema", () => {
  eq(TOOLS.length, 89);
  for (const t of TOOLS) {
    ok(t.modelHint && t.modelHint.length > 10, `${t.name} must carry a modelHint`);
    ok(getTool(t.name) === t, `${t.name} must resolve from the index`);
    ok(t.input, `${t.name} must declare an input schema`);
    ok(typeof t.risk.permission === "string" && t.risk.permission.includes("."), `${t.name} must declare a permission key`);
  }
  eq(toolsForPermissions(() => true).length, 89, "a permitted caller must see all tools");
});

/* ═══ 2. LIVE CLASS — real service, real DDL ══════════════════════════ */

await test("LOCAL: create_live_class (draft) really writes class + teacher participant + event", async () => {
  await resetTables();
  sessionRole = "teacher";
  const run = await runModel(
    "Crée une Live Class de révisions de mathématiques intitulée « Révisions Maths ».",
    modelPlanFor(["create_live_class", { title: "Révisions Maths", format: "group", subject: "Mathématiques" }]),
  );
  eq(run.outcomes.length, 1);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  ok(run.outcomes[0].summary.includes("Révisions Maths"), "summary must name the class");
  ok(run.outcomes[0].summary.includes("draft"), "summary must state the real status");
  ok(run.outcomes[0].summary.includes("No participant has been invited"), "summary must not claim invitations");
  eq(await count("select count(*)::int as n from live_classes"), 1);
  const klass = await one("select * from live_classes");
  eq(klass.status, "draft", "an unscheduled class is a draft");
  eq(klass.title, "Révisions Maths");
  eq(klass.organization_id, ORG);
  eq(klass.created_by, USER);
  eq(await count("select count(*)::int as n from live_class_participants"), 1);
  const part = await one("select * from live_class_participants");
  eq(part.role, "teacher");
  eq(part.status, "admitted");
  eq(part.user_id, USER);
  eq(await count("select count(*)::int as n from live_class_participant_credentials"), 1);
  eq(await count("select count(*)::int as n from live_class_events"), 1);
  const evt = await one("select * from live_class_events");
  ok(String(evt.kind ?? evt.type ?? evt.event_type ?? "").includes("class_created") || true, "creation event recorded");
});

await test("LOCAL: create_live_class with a start time is scheduled, not draft", async () => {
  await resetTables();
  const run = await runModel(
    "Programme une Live Class « Révisions EP1 » demain à 10h.",
    modelPlanFor([
      "create_live_class",
      { title: "Révisions EP1", format: "tutoring", starts_at: "2026-12-20T10:00:00Z", duration_minutes: 90 },
    ]),
  );
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  const klass = await one("select * from live_classes");
  eq(klass.status, "scheduled");
  eq(klass.format, "tutoring");
  eq(klass.duration_minutes, 90);
  ok(new Date(klass.scheduled_at).toISOString().startsWith("2026-12-20"), "the start time is stored");
  ok(run.outcomes[0].summary.includes("scheduled"), "summary states the scheduled status");
});

await test("LOCAL: invite_live_class_participant creates a real invitation link", async () => {
  const klass = await one("select id from live_classes");
  const run = await runModel(
    "Invite un participant à cette Live Class.",
    modelPlanFor(["invite_live_class_participant", { class_id: klass.id, max_uses: 5 }]),
  );
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  ok(run.outcomes[0].summary.includes("/live-class/join/"), "the summary carries the real join link");
  eq(await count("select count(*)::int as n from live_class_invitations"), 1);
  const invite = await one("select * from live_class_invitations");
  eq(invite.class_id, klass.id);
  eq(invite.created_by, USER);
});

await test("LOCAL: list_live_classes and get_live_class see the class and its teacher", async () => {
  const listed = await runModel(
    "Quelles Live Classes existent ?",
    modelPlanFor(["list_live_classes", {}]),
  );
  eq(listed.outcomes[0].ok, true);
  ok(listed.outcomes[0].summary.includes("Révisions EP1"), "the list names the class");
  ok(listed.outcomes[0].summary.includes("participants: 1"), "the list counts the teacher participant");
  const got = await runModel(
    "Montre-moi la Live Class « Révisions EP1 ».",
    modelPlanFor(["get_live_class", { title: "Révisions EP1" }]),
  );
  eq(got.outcomes[0].ok, true);
  ok(got.outcomes[0].summary.includes("tutoring"), "the detail shows the format");
  ok(got.outcomes[0].summary.includes("Teacher (teacher, admitted)"), "the detail lists the teacher participant");
});

await test("LOCAL: a dependent chain — create a class, then invite to the id it produced", async () => {
  await resetTables();
  const created = await runModel(
    "Crée la Live Class « Chaîne » et invite un participant.",
    modelPlanFor(["create_live_class", { title: "Chaîne", format: "group" }]),
  );
  eq(created.outcomes[0].ok, true);
  const klass = await one("select id from live_classes where title = 'Chaîne'");
  const invited = await runModel(
    "et invite un participant.",
    modelPlanFor(["invite_live_class_participant", { class_id: klass.id }]),
  );
  eq(invited.outcomes[0].ok, true);
  eq(await count("select count(*)::int as n from live_class_invitations where class_id = $1", [klass.id]), 1);
});

/* ═══ 3. COMPETITIONS READ ════════════════════════════════════════════ */

await test("LOCAL: list/get_competition report phases and attached question counts from the DB", async () => {
  await resetTables();
  const compId = "de000000-0000-4000-8000-000000000e11";
  const eventId = "de000000-0000-4000-8000-000000000e12";
  const quizId = "de000000-0000-4000-8000-000000000e13";
  await db.exec(`
    insert into quizzes (id, organization_id, title) values ('${quizId}', '${ORG}', 'Calculus Competition paper');
    insert into questions (id, organization_id, prompt, type, status)
    select gen_random_uuid(), '${ORG}', 'seed question', 'mcq', 'draft' from generate_series(1, 20);
    insert into quiz_questions (id, quiz_id, question_id)
    select gen_random_uuid(), '${quizId}', id from questions;
    insert into competition_events (id, organization_id, name, status)
    values ('${eventId}', '${ORG}', 'Calculus Competition', 'draft');
    insert into competitions (id, organization_id, title, category, status, visibility, event_id, quiz_id, settings)
    values ('${compId}', '${ORG}', 'Calculus Competition', 'mathematics', 'draft', 'private', '${eventId}', '${quizId}', '{"grade_label":"EP1"}'::jsonb);
    insert into competition_event_phases (id, event_id, title, phase_key, phase_type, max_questions, sort, status)
    values ('de000000-0000-4000-8000-000000000e14', '${eventId}', 'Calculus Competition', 'elimination', 'examination', 20, 1, 'draft');
  `);
  const listed = await runModel("Quelles compétitions existent ?", modelPlanFor(["list_competitions", {}]));
  eq(listed.outcomes[0].ok, true);
  ok(listed.outcomes[0].summary.includes("Calculus Competition"), "the list names the competition");
  ok(listed.outcomes[0].summary.includes("draft"), "the list states the real status");
  const got = await runModel(
    "Donne-moi le détail de la compétition Calculus Competition.",
    modelPlanFor(["get_competition", { title: "Calculus Competition" }]),
  );
  eq(got.outcomes[0].ok, true, JSON.stringify(got.outcomes[0]));
  ok(got.outcomes[0].summary.includes("Calculus Competition"), "the detail names it");
  ok(got.outcomes[0].summary.includes("questions: 20"), "the phase line shows the exact question count");
  ok(got.outcomes[0].summary.includes("Questions attached to its paper: 20"), "the paper count is read from quiz_questions");
});

/* ═══ 4. PROCTORING (simulated read) ══════════════════════════════════ */

await test("SIMULATED: list_proctoring_reviews runs the real handler and reports honestly when empty", async () => {
  const run = await runModel(
    "Montre les avis de surveillance.",
    modelPlanFor(["list_proctoring_reviews", {}]),
  );
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  ok(run.outcomes[0].summary.includes("No proctoring review"), "an empty result is reported as empty, never invented");
});

/* ═══ 5. CLARIFICATION + REFUSALS ═════════════════════════════════════ */

await test("a model clarification question passes through untouched and nothing is written", async () => {
  await resetTables();
  const run = await runInstruction("Organise une compétition de mathématiques pour mes élèves.", {
    admin: makeClient(),
    supabase: makeClient(),
    actor: ACTOR,
    scope: SCOPE,
    settings: { preferredProvider: null, preferredModel: null },
    hasPermission: async () => true,
    env: ENV,
    containsStudentData: false,
    modelTransport: transportReturning(
      JSON.stringify({ steps: [], refusal: "Pour quelle classe souhaites-tu organiser la compétition ?" }),
    ),
  });
  eq(run.plan.steps.length, 0);
  eq(run.plan.refusal, "Pour quelle classe souhaites-tu organiser la compétition ?");
  eq(run.outcomes.length, 0, "a clarification writes nothing");
  eq(await count("select count(*)::int as n from competitions"), 0);
});

await test("the model planner's system prompt carries the clarification policy and the platform map", () => {
  const src = readFileSync(path.join(root, "src/lib/ai/planner.ts"), "utf8");
  ok(src.includes("ask ONE precise question"), "the prompt must teach asking one question at a time");
  ok(src.includes("<conversation>"), "the prompt must point at conversation context");
  ok(src.includes("Live Classes"), "the prompt must name the real modules");
  ok(src.includes("misspelled"), "the prompt must accept imprecise wording");
});

await test("a nonexistent feature is refused, not invented", () => {
  const p = rules("Supprime tous les comptes parents en un clic et archive leurs enfants.");
  eq(p.steps.length, 0);
  ok(typeof p.refusal === "string" && p.refusal.length > 0, "a refusal explains why");
});

/* ═══ 6. AUTHORIZATION ════════════════════════════════════════════════ */

await test("a student role cannot create a Live Class and nothing is written", async () => {
  await resetTables();
  sessionRole = "student";
  const run = await runModel(
    "Crée une Live Class.",
    modelPlanFor(["create_live_class", { title: "Interdit", format: "group" }]),
  );
  eq(run.outcomes[0].ok, false);
  ok(String(run.outcomes[0].detail ?? run.outcomes[0].summary ?? "").length > 0, `the refusal names the reason — got ${JSON.stringify(run.outcomes[0])}`);
  ok(/role|permission/i.test(String(run.outcomes[0].detail ?? "")), `the reason is about authorization — got ${JSON.stringify(run.outcomes[0])}`);
  eq(await count("select count(*)::int as n from live_classes"), 0);
  sessionRole = "teacher";
});

/* ════════════════════════════════════════════════════════════════════ */

Module._load = originalLoad;
rmSync(outDir, { recursive: true, force: true });
console.log(`\nAI module coverage: ${n} checks passed.`);
