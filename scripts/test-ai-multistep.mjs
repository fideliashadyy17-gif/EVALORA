// Cycle 4 — dependent multi-step execution: one coherent plan whose later
// steps use the REAL outputs of earlier ones.
//
// What is proven here, against the real planner and engine (stub model,
// recording Supabase):
//   1. a plan with "followup": true runs its steps, hands their real outcomes
//      back to the model in a <results> block, and executes the dependent
//      second step with the exact id the first step returned;
//   2. a failed step ends the request — no follow-up is planned, nothing
//      pretends the dependents succeeded;
//   3. an approval-held request never spawns a follow-up round;
//   4. a follow-up that declines delivers its answer as the final reply
//      without re-running the original steps;
//   5. rounds are bounded (at most two continuations), the rules router can
//      never take over a continuation, and planning progress is reported.
//
// No network and no database: the model is a scripted transport, the Supabase
// clients record calls. The planner, the engine and the handlers are the REAL
// modules, compiled with the project's own tsconfig.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// ── Compile the planner/engine closure with the project's path aliases ──
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-multistep-"));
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
  // tsc exits non-zero on the repo's pre-existing ".ts extension" import
  // warnings in unrelated files; the JavaScript is emitted all the same.
}

// ── Load the compiled modules (same seams as the routing suite) ──────────
const repoRequire = createRequire(path.join(root, "package.json"));
const requireCompiled = createRequire(import.meta.url);
const originalLoad = Module._load;
const seams = {
  "../auth": { sessionContextForUser: async (_admin, userId, organizationId) => ({ userId, organizationId }) },
  "../services/questionAuthoring": { saveQuestionForActor: async () => ({ ok: true, id: crypto.randomUUID() }) },
  "../services/paperAuthoring": { savePaperForActor: async () => ({ ok: true, id: crypto.randomUUID() }) },
  // The quiz writer server action redirects when it runs outside a session —
  // the seam keeps the handler on its happy path inside this test.
  "@/app/dashboard/quizzes/actions": { saveQuiz: async () => ({ ok: true, id: crypto.randomUUID() }) },
  "@/app/dashboard/questions/actions": { saveQuestion: async () => ({ ok: true, id: crypto.randomUUID() }) },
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

const { planInstruction, runInstruction } = planner;
const { executeTool, DEFAULT_AI_SETTINGS } = engine;

const ORG = "de000000-0000-4000-8000-000000000c01";
const USER = "de000000-0000-4000-8000-000000000c02";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const SCOPE = { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() };
const ENV = { ARENA_API_KEY: "sk-test-not-real" };
const settings = { ...DEFAULT_AI_SETTINGS };

// The real record the first step will return — the second step must receive
// exactly this id, because the follow-up plan is shown it in <results>.
const EXAM = {
  id: "de000000-0000-4000-8000-000000000e11",
  title: "Examen Quorvenna",
  status: "draft",
  duration_minutes: 60,
  quiz_id: null,
  settings: null,
  created_at: "2026-12-01T09:00:00.000Z",
  starts_at: null,
  ends_at: null,
  organization_id: ORG,
};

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

/** A recording Supabase-shaped client with the rows this workflow reads. */
function fakeClient(log, opts = {}) {
  const make = (table) => {
    const state = { table, op: "select", payload: null, mode: "rows" };
    const b = {
      insert(p) { state.op = "insert"; state.payload = p; return b; },
      update(p) { state.op = "update"; state.payload = p; return b; },
      upsert(p) { state.op = "upsert"; state.payload = p; return b; },
      delete() { state.op = "delete"; return b; },
      select() { return b; }, eq() { return b; }, is() { return b; }, gte() { return b; },
      in() { return b; }, order() { return b; }, limit() { return b; }, ilike() { return b; },
      single() { state.mode = "single"; return b; },
      maybeSingle() { state.mode = "maybeSingle"; return b; },
      then(resolve, reject) {
        log.push({ table: state.table, op: state.op, payload: state.payload });
        const entry = log[log.length - 1];
        const key = `${state.table}:${state.op}`;
        let data = state.mode === "rows" ? [] : null;
        if (key === "ai_executions:insert" && state.mode === "single") data = { id: `exec-${log.length}` };
        // The rules-plan write test creates a competition and reads it back.
        if (key === "competitions:insert" && state.mode === "single") {
          data = { id: `comp-${log.length}`, title: state.payload?.title, status: state.payload?.status };
          entry.result = data;
        }
        if (key === "competitions:select" && state.mode === "maybeSingle") {
          const row = [...log].reverse().find((c) => c.table === "competitions" && c.op === "insert");
          data = row && !opts.hideCompetitions
            ? { id: row.result?.id ?? "comp-unknown", title: row.payload?.title, status: row.payload?.status, visibility: row.payload?.visibility }
            : null;
        }
        // The real examination this workflow reads and then depends on.
        if (key === "exams:select") data = state.mode === "maybeSingle" ? EXAM : [EXAM];
        if (key === "exam_attempts:select") data = [];
        // update_question on an unknown id: a clean ok:false failure (no throw).
        if (key === "questions:select") data = null;
        return Promise.resolve({ data, error: null, count: null }).then(resolve, reject);
      },
    };
    return b;
  };
  return {
    log,
    auth: { getUser: async () => ({ data: { user: { id: USER } } }) },
    from: make,
  };
}

/**
 * A scripted model transport: reply N is a function of the request. Records
 * every planner call so the suites can assert HOW MANY rounds happened and
 * what the follow-up prompt contained.
 */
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

const INSTRUCTION = "Vérifie les examens et analyse ensuite leurs résultats pour le rapport.";
/** Build run deps with a fresh paired client and a progress recorder. */
function runDeps(transport, extra = {}) {
  const { fakeOpts, ...depsExtra } = extra;
  const log = [];
  const client = fakeClient(log, fakeOpts ?? {});
  const events = [];
  return {
    deps: {
      admin: client,
      supabase: client,
      actor: ACTOR,
      // Fresh submission id per test — the engine's replay/interruption guard
      // keys on it, exactly as the composer sends a new id per message.
      scope: { ...SCOPE, requestId: crypto.randomUUID() },
      settings,
      hasPermission: async () => true,
      // Subject-scoped tools (create_quiz, publish_examination, …) fail closed
      // without this gate — exactly as in production.
      subjectScope: async () => ({ allowed: true, label: "test" }),
      env: ENV,
      containsStudentData: false,
      modelTransport: transport,
      onProgress: async (event) => { events.push(event); },
      ...depsExtra,
    },
    log,
    events,
  };
}

/* ── 1. The dependent follow-up round runs on real results ─────────────── */

await test("a follow-up plan receives the real first-step results and executes the dependent step with its id", async () => {
  const transport = scriptedTransport(
    // Round 1: list the examinations and ask for a dependent round.
    planJson({ steps: [step("list_examinations", { limit: 5 })], followup: true }),
    // Round 2: the model is REQUIRED to see the real results — assert the
    // prompt carries them before accepting the plan.
    (request) => {
      const prompt = JSON.stringify(request.user);
      ok(prompt.includes("<results>"), `follow-up prompt must carry <results>: ${prompt.slice(0, 400)}`);
      ok(prompt.includes("list_examinations"), "the results must name the tool that produced them");
      ok(prompt.includes("succeeded"), "the results must state the outcome honestly");
      ok(prompt.includes(EXAM.id), `the results must carry the real exam id: ${prompt.slice(0, 600)}`);
      ok(String(request.system).includes("FOLLOW-UP"), "the follow-up system line must mark the round");
      return planJson({
        steps: [step("analyze_exam_performance", { examination_id: EXAM.id }, "Use the id the list returned.")],
      });
    },
  );
  const { deps: d, log, events } = runDeps(transport);
  const run = await runInstruction(INSTRUCTION, d);

  eq(transport.seen.length, 2, "exactly two planner rounds");
  eq(run.plan.steps.length, 2, "the delivered plan holds both rounds' steps");
  eq(run.outcomes.length, 2, "both steps executed");
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  eq(run.outcomes[0].tool, "list_examinations");
  eq(run.outcomes[1].ok, true, JSON.stringify(run.outcomes[1]));
  eq(run.outcomes[1].tool, "analyze_exam_performance");
  // The dependent step produced ITS analysis from the real examination:
  // the handler read the very row the first step listed.
  eq(run.outcomes[1].data?.examination_id, EXAM.id, "the analysis must run on the listed examination");
  ok(String(run.outcomes[1].summary ?? "").includes("no submitted attempt"), `real handler summary: ${run.outcomes[1].summary}`);
  ok(log.some((c) => c.table === "ai_executions" && c.op === "insert"), "every step is journaled");
  // Honest live progress: planning is reported for the follow-up round too.
  const planning = events.filter((e) => e.stage === "planning");
  ok(planning.length >= 2, `planning must be reported twice, saw ${planning.length}`);
  ok(
    planning.some((e) => String(e.detail ?? "").includes("next step from the results")),
    `the follow-up planning event must say what it is doing: ${JSON.stringify(planning)}`,
  );
  const running = events.filter((e) => e.stage === "running");
  eq(running.length, 2, "each step reports its run");
  eq(running[0].stepsDone, 1);
  eq(running[1].stepsDone, 2);
});

/* ── 2. Failure stops the request: no dependent step pretends ──────────── */

await test("a failed first step ends the request — no follow-up round is planned", async () => {
  const transport = scriptedTransport(
    // update_question on an unknown id returns ok:false (clean handler failure).
    planJson({ steps: [step("update_question", { question_id: "de000000-0000-4000-8000-000000000099" })], followup: true }),
    planJson({ steps: [step("list_examinations", {})] }), // must never be asked
  );
  // The subject gate is satisfied the way the real conversation satisfies it:
  // an authorised subject scope for the write that is about to fail.
  const { deps: d } = runDeps(transport, {
    subjectScope: async () => ({ allowed: true, label: "Mathematics" }),
  });
  const run = await runInstruction(INSTRUCTION, d);

  eq(transport.seen.length, 1, "the follow-up planner must not be called after a failure");
  eq(run.outcomes.length, 1, "only the failed step ran");
  eq(run.outcomes[0].ok, false, JSON.stringify(run.outcomes[0]));
  ok(String(run.outcomes[0].detail ?? "").length > 0, "the failure must carry an honest detail");
});

/* ── 3. Approval boundaries hold ───────────────────────────────────────── */

await test("an approval-held request never spawns a follow-up round", async () => {
  const transport = scriptedTransport(
    planJson({ steps: [step("list_examinations", {})], followup: true }),
    planJson({ steps: [step("analyze_exam_performance", { examination_id: EXAM.id })] }), // must never be asked
  );
  const { deps: d } = runDeps(transport, { approvalId: crypto.randomUUID() });
  const run = await runInstruction(INSTRUCTION, d);

  eq(transport.seen.length, 1, "no second planning round while an approval is in play");
  eq(run.outcomes.length, 1);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
});

/* ── 4. A declining follow-up IS the final answer ──────────────────────── */

await test("a follow-up that declines delivers its answer as the final reply without re-running the steps", async () => {
  const transport = scriptedTransport(
    planJson({ steps: [step("list_examinations", {})], followup: true }),
    planJson({ steps: [], refusal: "Les résultats sont conclus : un seul examen est programmé, sans tentative soumise." }),
  );
  const { deps: d, log } = runDeps(transport);
  const run = await runInstruction(INSTRUCTION, d);

  eq(transport.seen.length, 2, "the follow-up was asked");
  eq(run.outcomes.length, 1, "only the first round executed — nothing re-ran");
  eq(run.plan.steps.length, 0, "the delivered plan carries no executable steps");
  ok(
    String(run.plan.refusal ?? "").includes("conclus"),
    `the model's result-based answer must reach the user: ${run.plan.refusal}`,
  );
  const lists = log.filter((c) => c.table === "exams" && c.op === "select");
  eq(lists.length, 1, "the original read must not run a second time");
});

/* ── 5. Bounded rounds ─────────────────────────────────────────────────── */

await test("follow-up rounds hit the hard cap: initial plan + MAX_FOLLOWUP_ROUNDS continuations, then stop", async () => {
  // Every reply asks for another round — the engine must stop anyway.
  const replies = Array.from({ length: 1 + 5 }, (_, i) =>
    planJson({ steps: [step("list_examinations", { limit: i + 1 })], followup: true }),
  );
  const transport = scriptedTransport(...replies);
  const { deps: d } = runDeps(transport);
  const run = await runInstruction(INSTRUCTION, d);

  eq(transport.seen.length, 1 + 4, "initial plan + exactly MAX_FOLLOWUP_ROUNDS(4) continuations");
  eq(run.plan.steps.length, 5, "five rounds of steps in the delivered plan");
  eq(run.outcomes.length, 5, "every planned step ran exactly once");
  ok(run.outcomes.every((o) => o.ok), "all rounds succeeded");
  ok(/hard limit/i.test(run.plan.note ?? ""), `the stop must be explained: ${run.plan.note}`);
});

/* ── 6. The continuation path can never fall back to the word router ───── */

await test("model failure on a follow-up: honest refusal, no rules re-plan, nothing re-run", async () => {
  const failing = async () => {
    throw new Error("model down");
  };
  const plan = await planInstruction(INSTRUCTION, {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: failing,
    isContinuation: true,
    priorOutcomes: [
      { ok: true, tool: "list_examinations", risk: { name: "read", writes: false }, data: { count: 1 }, summary: "Found 1 examination(s)." },
    ],
  });
  eq(plan.strategy, "model", "a continuation must never be answered by the rules router");
  eq(plan.steps.length, 0, "no steps may be invented from words");
  ok(/could not plan the next step/i.test(plan.refusal ?? ""), `honest failure text: ${plan.refusal}`);
  ok(!/could not map it to a specific action/i.test(plan.refusal ?? ""), "the generic router refusal must not leak");
});

await test("a rules plan carries no followup flag — single-pass turns stay single-pass", async () => {
  const transport = async () => {
    throw new Error("model down");
  };
  const { deps: d } = runDeps(transport);
  const run = await runInstruction("Crée une compétition appelée Maths Sprint", d);
  eq(run.plan.strategy, "rules");
  ok(!run.plan.followup, "the deterministic router never asks for dependent rounds");
  eq(run.outcomes.length, 1, "exactly the rule plan's step ran");
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
});

await test("planInstruction surfaces followup: true from the model", async () => {
  const transport = scriptedTransport(planJson({ steps: [step("list_examinations", {})], followup: true }));
  const plan = await planInstruction(INSTRUCTION, {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transport,
  });
  eq(plan.strategy, "model");
  eq(plan.followup, true, "the model's dependent-round request must reach the engine");
  eq(plan.steps.length, 1);
});

/* ═══ Cycle 5 — objective 3: verification, loop guards, final summary ══ */

await test("a follow-up that repeats an already-succeeded step is dropped, never executed again", async () => {
  const same = step("list_examinations", { limit: 1 });
  const transport = scriptedTransport(
    planJson({ steps: [same], followup: true }),
    planJson({ steps: [same], followup: true }), // the model asks to redo the same work
  );
  const { deps: d, log } = runDeps(transport);
  const run = await runInstruction(INSTRUCTION, d);

  eq(transport.seen.length, 2, "the model was consulted once more, then the mechanical guard stopped it");
  eq(run.outcomes.length, 1, "the repeated step never ran twice");
  eq(run.plan.followup, false, "the run stops instead of looping");
  ok(/repeated steps that already succeeded/.test(run.plan.note ?? ""), run.plan.note);
  eq(log.filter((c) => c.table === "ai_executions" && c.op === "insert").length, 1, "one journal row only");
});

await test("an important write is confirmed in the database before the dependent step runs", async () => {
  const compArgs = { title: "Concours de lecture" };
  const transport = scriptedTransport(
    planJson({ steps: [step("create_competition", compArgs)], followup: true }),
    planJson({ steps: [step("list_examinations", { limit: 3 })] }),
  );
  const { deps: d, log } = runDeps(transport);
  const run = await runInstruction("Prépare le concours de lecture.", d);

  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  // The verification SELECT must follow the INSERT — never a claim from the
  // call being initiated alone:
  const insertIdx = log.findIndex((c) => c.table === "competitions" && c.op === "insert");
  const verifyIdx = log.findIndex((c) => c.table === "competitions" && c.op === "select");
  ok(
    insertIdx >= 0 && verifyIdx > insertIdx,
    `verification must follow the write: insert@${insertIdx} select@${verifyIdx}`,
  );
  eq(run.outcomes[1].ok, true, JSON.stringify(run.outcomes[1]));
  ok(run.summary && /Summary: 2 of 2 step\(s\) completed/.test(run.summary), run.summary);
});

await test("when the record cannot be confirmed, success is not claimed and the dependents stop", async () => {
  const authoring = JSON.stringify({
    title: "Quiz",
    description: "d",
    instructions: "i",
    questions: Array.from({ length: 3 }, (_, i) => ({
      ref: `q${i + 1}`,
      type: "single_choice",
      prompt: `Question ${i + 1} sur la lecture : quelle est la bonne réponse ?`,
      points: 1,
      difficulty: "easy",
      topic: "lecture",
      subtopic: "",
      explanation: "Parce que la lecture soutenue est un exercice régulier.",
      options: [
        { label: "Réponse juste", is_correct: true },
        { label: "Distracteur A", is_correct: false },
        { label: "Distracteur B", is_correct: false },
        { label: "Distracteur C", is_correct: false },
      ],
    })),
    sections: [{ id: "A", title: "All questions", instructions: "", refs: ["q1", "q2", "q3"] }],
  });
  const transport = scriptedTransport(
    planJson({
      steps: [
        step("create_quiz", { title: "Quiz de lecture", generate: { question_count: 3 } }),
        step("list_examinations", { limit: 3 }),
      ],
      followup: false,
    }),
    authoring, // the handler authors its questions through the same transport
  );
  const { deps: d } = runDeps(transport);
  const run = await runInstruction("Prépare le quiz de lecture.", d);

  eq(run.outcomes.length, 1, "the dependent step must not run after an unconfirmed write");
  eq(run.outcomes[0].ok, false, JSON.stringify(run.outcomes[0]));
  // create_quiz now proves its own write before the plan-level verify runs, so
  // the missing row surfaces as the handler's honest "internal" instead of the
  // verifier's "unverified". Both stop the run and claim no success.
  eq(run.outcomes[0].code, "internal", JSON.stringify(run.outcomes[0]));
  ok(/no quiz with that id exists/.test(run.outcomes[0].detail), run.outcomes[0].detail);
  ok(/Success is not claimed/.test(run.outcomes[0].detail), run.outcomes[0].detail);
  ok(run.summary && /stopped at "create_quiz"/.test(run.summary), run.summary);
});

await test("a completed multi-step run ends with a concise execution summary in the reply", async () => {
  const transport = scriptedTransport(
    planJson({ steps: [step("list_examinations", { limit: 2 }), step("list_competitions", { limit: 2 })] }),
  );
  const { deps: d } = runDeps(transport);
  const run = await runInstruction(INSTRUCTION, d);

  eq(run.outcomes.length, 2, JSON.stringify(run.outcomes));
  ok(run.summary, "a multi-step run must produce a summary");
  ok(/Summary: 2 of 2 step\(s\) completed/.test(run.summary), run.summary);
  ok(/list_examinations, list_competitions/.test(run.summary), run.summary);
  const conversationRunner = requireCompiled(path.join(outDir, "out/lib/ai/conversationRunner.js"));
  const reply = conversationRunner.composeTranscriptReply(run);
  ok(reply.endsWith(run.summary), `the reply must end with the summary: ${reply}`);
});

await test("a failed run's summary names the failed step and the steps that were not run", async () => {
  const transport = scriptedTransport(
    planJson({
      steps: [
        step("list_examinations", { limit: 1 }),
        step("update_question", { question_id: "de000000-0000-4000-8000-000000000099" }),
        step("list_competitions", { limit: 1 }),
      ],
      followup: false,
    }),
  );
  const { deps: d } = runDeps(transport);
  const run = await runInstruction(INSTRUCTION, d);

  eq(run.outcomes.length, 2, "the step after the failure never runs");
  eq(run.outcomes[1].ok, false, JSON.stringify(run.outcomes[1]));
  ok(run.summary, "the failure still produces an honest summary");
  ok(/Summary: 1 of 3 step\(s\) completed/.test(run.summary), run.summary);
  ok(/stopped at "update_question"/.test(run.summary), run.summary);
  ok(/remaining 1 step\(s\) were not run/.test(run.summary), run.summary);
});

console.log(`\n${n} checks passed — dependent multi-step execution + verification (cycles 4–5) verified against the real planner and engine.`);
Module._load = originalLoad;
rmSync(outDir, { recursive: true, force: true });
