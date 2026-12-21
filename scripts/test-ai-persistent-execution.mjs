// Cycle 5 — Objective 2: persistent, duplicate-safe execution.
//
// The engine's journal (ai_executions) is the source of truth for what an
// earlier attempt of the SAME request already did. Proven here against the
// real planner and engine (stub model, stateful table fake):
//   1. a write whose earlier attempt died mid-operation is NOT re-run — the
//      refusal names the interruption and the duplicate risk honestly;
//   2. a very fresh "started" row means a parallel attempt is running —
//      reported as in_progress, never started twice;
//   3. a completed attempt is replayed verbatim (no second record);
//   4. a failed attempt may run again (the caller already saw the failure);
//   5. read-only steps are always safe to re-run;
//   6. a pending approval is reused — one queue row, same approvalId;
//   7. a multi-step run resumes: the completed first step is replayed, the
//      dependent step runs, and the final summary says so.
//
// No network and no database: the Supabase client is a stateful fake with
// real WHERE/order semantics for ai_executions. The planner, the engine and
// the handlers are the REAL modules, compiled with the project's tsconfig.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// ── Compile the planner/engine closure with the project's path aliases ──
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-persistent-"));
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
  // tsc exits non-zero on the repo's pre-existing ".ts extension" import
  // warnings in unrelated files; the JavaScript is emitted all the same.
}

// ── Load the compiled modules (same seams as the multistep suite) ───────
const repoRequire = createRequire(path.join(root, "package.json"));
const requireCompiled = createRequire(import.meta.url);
const originalLoad = Module._load;
const seams = {
  "../auth": { sessionContextForUser: async (_admin, userId, organizationId) => ({ userId, organizationId }) },
  "../services/questionAuthoring": { saveQuestionForActor: async () => ({ ok: true, id: crypto.randomUUID() }) },
  "../services/paperAuthoring": { savePaperForActor: async () => ({ ok: true, id: crypto.randomUUID() }) },
};
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (seams[request]) return seams[request];
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  else if (request.endsWith(".ts")) request = request.slice(0, -3) + ".js";
  if (request.startsWith(".") || request.startsWith("/")) return originalLoad.call(this, request, parent, isMain);
  if (!request.startsWith("node:")) return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
  return originalLoad.apply(this, arguments);
};
const planner = requireCompiled(path.join(outDir, "out/lib/ai/planner.js"));
const engine = requireCompiled(path.join(outDir, "out/lib/ai/engine.js"));
// The shim stays installed for the whole run: handlers import seams lazily.

const { runInstruction } = planner;
const { executeTool, DEFAULT_AI_SETTINGS } = engine;

const ORG = "de000000-0000-4000-8000-000000000c11";
const USER = "de000000-0000-4000-8000-000000000c12";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const SCOPE = { surface: "native", organizationId: ORG };
const ENV = { ARENA_API_KEY: "sk-test-not-real" };
const settings = { ...DEFAULT_AI_SETTINGS };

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

// The engine's digest — a request id reused with different arguments must
// never be answered with the wrong prior result.
const digestOf = (args) => createHash("sha256").update(JSON.stringify(args)).digest("hex");

/**
 * A stateful PostgREST-shaped fake: rows persist, eq/is filters apply, order
 * + limit + maybeSingle behave, and update() writes through the filters —
 * exactly the semantics the replay guard relies on.
 */
function fakeClient() {
  const tables = new Map();
  const rowsOf = (name) => {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name);
  };
  const from = (table) => {
    const state = { op: "select", payload: null, mode: "rows", filters: [], order: null, limit: null };
    const b = {
      insert(p) { state.op = "insert"; state.payload = p; return b; },
      update(p) { state.op = "update"; state.payload = p; return b; },
      upsert(p) { state.op = "upsert"; state.payload = p; return b; },
      delete() { state.op = "delete"; return b; },
      select() { return b; },
      eq(col, val) { state.filters.push((r) => r[col] === val); return b; },
      is(col, val) { state.filters.push((r) => (val === null ? r[col] == null : r[col] === val)); return b; },
      gte(col, val) { state.filters.push((r) => r[col] >= val); return b; },
      in(col, vals) { state.filters.push((r) => vals.includes(r[col])); return b; },
      order(col, opts) { state.order = { col, ascending: opts?.ascending !== false }; return b; },
      limit(count) { state.limit = count; return b; },
      single() { state.mode = "single"; return b; },
      maybeSingle() { state.mode = "maybeSingle"; return b; },
      then(resolve, reject) {
        const run = () => {
          if (state.op === "insert") {
            const list = Array.isArray(state.payload) ? state.payload : [state.payload];
            const made = list.map((p) => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...p }));
            rowsOf(table).push(...made);
            const data = state.mode === "single" ? made[0] : state.mode === "maybeSingle" ? made[0] ?? null : made;
            return { data, error: null };
          }
          if (state.op === "update") {
            let matched = rowsOf(table);
            for (const f of state.filters) matched = matched.filter(f);
            for (const row of matched) Object.assign(row, state.payload);
            return { data: state.mode === "rows" ? [] : matched[0] ?? null, error: null };
          }
          if (state.op === "upsert") {
            const list = Array.isArray(state.payload) ? state.payload : [state.payload];
            for (const p of list) {
              const i = rowsOf(table).findIndex((r) => r.id === p.id);
              if (i >= 0) Object.assign(rowsOf(table)[i], p);
              else rowsOf(table).push({ created_at: new Date().toISOString(), ...p });
            }
            return { data: list, error: null };
          }
          if (state.op === "delete") {
            const keep = rowsOf(table).filter((r) => !state.filters.every((f) => f(r)));
            tables.set(table, keep);
            return { data: [], error: null };
          }
          let rows = rowsOf(table).filter((r) => state.filters.every((f) => f(r)));
          if (state.order) {
            const { col, ascending } = state.order;
            rows = [...rows].sort((a, b2) => (a[col] < b2[col] ? -1 : a[col] > b2[col] ? 1 : 0) * (ascending ? 1 : -1));
          }
          if (state.limit != null) rows = rows.slice(0, state.limit);
          const data = state.mode === "single" ? rows[0] ?? null : state.mode === "maybeSingle" ? rows[0] ?? null : rows.map((r) => ({ ...r }));
          return { data, error: null };
        };
        return Promise.resolve(run()).then(resolve, reject);
      },
    };
    return b;
  };
  return {
    tables,
    from,
    auth: { getUser: async () => ({ data: { user: { id: USER } } }) },
  };
}

/** Seed an earlier journal row for the scope's request id. */
function seedExecution(client, scope, patch) {
  const row = {
    id: crypto.randomUUID(),
    organization_id: scope.organizationId,
    actor_kind: "human",
    actor_user_id: USER,
    agent_id: null,
    tool_name: "create_competition",
    request_id: scope.requestId,
    status: "started",
    arguments_digest: "",
    result_summary: {},
    created_at: new Date().toISOString(),
    completed_at: null,
    approval_id: null,
    ...patch,
  };
  client.tables.get("ai_executions") ?? client.tables.set("ai_executions", []);
  client.tables.get("ai_executions").push(row);
  return row;
}

function scriptedTransport(...replies) {
  const seen = [];
  const transport = async (request) => {
    seen.push(request);
    const reply = replies[seen.length - 1];
    if (!reply) throw new Error(`unexpected planner call #${seen.length}`);
    return typeof reply === "function" ? reply(request, seen.length) : reply;
  };
  transport.seen = seen;
  return transport;
}
const planJson = (obj) => JSON.stringify(obj);
const step = (tool, args, why = "The request needs it.") => ({ tool, args, why });

function runDeps(transport, extra = {}) {
  const client = fakeClient();
  const scope = { ...SCOPE, requestId: crypto.randomUUID() };
  return {
    client,
    scope,
    deps: {
      admin: client,
      supabase: client,
      actor: ACTOR,
      scope,
      settings,
      hasPermission: async () => true,
      // publish_examination is subject-scoped: the engine fails closed
      // without this gate, exactly as in production.
      subjectScope: async () => ({ allowed: true, label: "test" }),
      env: ENV,
      containsStudentData: false,
      modelTransport: transport,
      ...extra,
    },
  };
}

const runTool = (client, scope, tool, args, extra = {}) =>
  executeTool(
    { tool, args, actor: ACTOR, scope, execute: true },
    {
      hasPermission: async () => true,
      subjectScope: async () => ({ allowed: true, label: "test" }),
      admin: client,
      supabase: client,
      env: ENV,
      settings,
      ...extra,
    },
  ).then((v) => ({ value: v }), (e) => ({ error: e }));

const countRows = (client, table) => (client.tables.get(table) ?? []).length;
const insertsOf = (client, table) => (client.tables.get(table) ?? []).length;

/* ═══ 1–2. An attempt that died mid-operation ══════════════════════════ */

await test("a write whose earlier attempt was interrupted is refused honestly, not re-run", async () => {
  const { client, scope, deps } = runDeps(scriptedTransport());
  const args = { title: "Concours de poésie" };
  seedExecution(client, scope, {
    tool_name: "create_competition",
    arguments_digest: digestOf(args),
    status: "started",
    created_at: new Date(Date.now() - 3 * 60_000).toISOString(), // died 3 minutes ago
  });
  const out = await runTool(client, scope, "create_competition", args);
  const res = out.value ?? out.error;
  eq(res.ok, false, JSON.stringify(res));
  eq(res.code, "interrupted", JSON.stringify(res));
  ok(/never confirmed completion/.test(res.detail), res.detail);
  ok(/duplicate record/.test(res.detail), res.detail);
  ok(/NEW message/.test(res.detail), "the refusal must tell the user how to proceed");
  eq(insertsOf(client, "competitions"), 0, "nothing was created");
  eq(countRows(client, "ai_executions"), 1, "no second journal row either");
});

await test("a still-running parallel attempt is reported as in_progress, never started twice", async () => {
  const { client, scope } = runDeps(scriptedTransport());
  const args = { title: "Concours de sciences" };
  seedExecution(client, scope, {
    tool_name: "create_competition",
    arguments_digest: digestOf(args),
    status: "started",
    created_at: new Date(Date.now() - 5_000).toISOString(), // 5 seconds old: still running
  });
  const out = await runTool(client, scope, "create_competition", args);
  const res = out.value ?? out.error;
  eq(res.ok, false, JSON.stringify(res));
  eq(res.code, "in_progress", JSON.stringify(res));
  ok(/parallel attempt/.test(res.detail), res.detail);
  eq(insertsOf(client, "competitions"), 0, "nothing was created");
});

/* ═══ 3–4. Completed and failed attempts ═══════════════════════════════ */

await test("a completed attempt is replayed verbatim — no second record is created", async () => {
  const { client, scope } = runDeps(scriptedTransport());
  const args = { title: "Concours de lecture" };
  seedExecution(client, scope, {
    tool_name: "create_competition",
    arguments_digest: digestOf(args),
    status: "succeeded",
    result_summary: { summary: 'Created draft competition "Concours de lecture".' },
    completed_at: new Date().toISOString(),
  });
  const out = await runTool(client, scope, "create_competition", args);
  const res = out.value ?? out.error;
  eq(res.ok, true, JSON.stringify(res));
  eq(res.code, "replayed", JSON.stringify(res));
  ok(/Nothing was created a second time/.test(res.summary ?? ""), res.summary);
  eq(insertsOf(client, "competitions"), 0, "the handler did not run again");
});

await test("a failed attempt may run again — the caller already saw the failure", async () => {
  const { client, scope } = runDeps(scriptedTransport());
  const args = { title: "Concours de dessin" };
  seedExecution(client, scope, {
    tool_name: "create_competition",
    arguments_digest: digestOf(args),
    status: "failed",
    error_code: "internal",
    error_message: "upstream timeout",
    completed_at: new Date().toISOString(),
  });
  const out = await runTool(client, scope, "create_competition", args);
  const res = out.value ?? out.error;
  eq(res.ok, true, JSON.stringify(res));
  eq(insertsOf(client, "competitions"), 1, "the retry created the record");
  const rows = client.tables.get("ai_executions");
  eq(rows.length, 2, "the retry is journaled as its own attempt");
  eq(rows[1].status, "succeeded", "the new attempt completed");
});

/* ═══ 5. Read-only steps are always safe ═══════════════════════════════ */

await test("a read-only step re-runs even when an earlier attempt is stuck at started", async () => {
  const { client, scope } = runDeps(scriptedTransport());
  const args = { limit: 5 };
  seedExecution(client, scope, {
    tool_name: "list_examinations",
    arguments_digest: digestOf(args),
    status: "started",
    created_at: new Date(Date.now() - 10 * 60_000).toISOString(),
  });
  const out = await runTool(client, scope, "list_examinations", args);
  const res = out.value ?? out.error;
  eq(res.ok, true, JSON.stringify(res)); // reads change nothing — re-running is safe
  eq(countRows(client, "ai_executions"), 2, "the re-run is journaled");
});

/* ═══ 6. Approvals stay on one queue row ═══════════════════════════════ */

await test("a pending approval is reused: same approvalId, no second queue row", async () => {
  const { client, scope } = runDeps(scriptedTransport());
  const args = { examination_id: "de000000-0000-4000-8000-000000000e11", status: "open", confirm: true };
  client.tables.set("ai_approvals", []);
  const approval = { id: crypto.randomUUID(), organization_id: ORG, status: "pending", tool_name: "publish_examination" };
  client.tables.get("ai_approvals").push(approval);
  seedExecution(client, scope, {
    tool_name: "publish_examination",
    arguments_digest: digestOf(args),
    status: "awaiting_approval",
    approval_id: approval.id,
  });
  const out = await runTool(client, scope, "publish_examination", args);
  const res = out.value ?? out.error;
  eq(res.ok, false, JSON.stringify(res));
  eq(res.code, "approval_required", JSON.stringify(res));
  eq(res.approvalId, approval.id, "the SAME approval is handed back");
  ok(/already in the queue/.test(res.detail), res.detail);
  eq(countRows(client, "ai_approvals"), 1, "no second approval was queued");
  eq(countRows(client, "ai_executions"), 1, "no second execution row was written");
  eq(insertsOf(client, "exams"), 0, "nothing was published");
});

/* ═══ 7. A multi-step run resumes without duplicating the first step ════ */

await test("a resumed multi-step run replays the completed step and executes the dependent one", async () => {
  const compArgs = { title: "Concours de lecture" };
  const transport = scriptedTransport(
    planJson({ steps: [step("create_competition", compArgs, "Create the draft first.")], followup: true }),
    planJson({ steps: [step("list_examinations", { limit: 5 }, "Now list what exists.")] }),
  );
  const { client, scope, deps } = runDeps(transport);
  // The first step of THIS run already completed under the same request id
  // (the client retried the submission after a success the user never saw).
  seedExecution(client, scope, {
    tool_name: "create_competition",
    arguments_digest: digestOf(compArgs),
    status: "succeeded",
    result_summary: { summary: 'Created draft competition "Concours de lecture".' },
    completed_at: new Date().toISOString(),
  });

  // The instruction deliberately avoids the drift guard's trigger words
  // ("examens" would name a different operation family than "concours").
  const run = await runInstruction("Prépare le concours de lecture, puis donne-moi la liste pour vérifier.", deps);

  eq(transport.seen.length, 2, "the model planned both rounds");
  eq(run.outcomes.length, 2, JSON.stringify(run.outcomes));
  eq(run.outcomes[0].code, "replayed", JSON.stringify(run.outcomes[0]));
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  ok(/Nothing was created a second time/.test(run.outcomes[0].summary ?? ""), run.outcomes[0].summary);
  eq(run.outcomes[1].ok, true, JSON.stringify(run.outcomes[1]));
  eq(insertsOf(client, "competitions"), 0, "the replayed step created nothing new");
  // Only the dependent step is journaled as new work:
  eq(countRows(client, "ai_executions"), 2, "one seeded row + one new journal row");
  // The concise final summary states what actually happened:
  ok(run.summary, "a multi-step run must end with a summary");
  ok(/Summary: 2 of 2 step\(s\) completed/.test(run.summary), run.summary);
  ok(/already completed/.test(run.summary), run.summary);
});

console.log(`\n${n} checks passed — persistent execution (cycle 5, objective 2) verified against the real engine.`);
rmSync(outDir, { recursive: true, force: true });
