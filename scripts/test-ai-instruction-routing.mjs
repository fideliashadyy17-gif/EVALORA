// The assistant's command path: a real instruction must reach the tool that
// performs it. This suite is the regression guard for the reported failure —
// "Crée une compétition" was answered with "I could not map it to a specific
// action" instead of being routed to the competition action.
//
// Three layers are proven, on the three mandated phrases (« Crée une
// compétition », « Crée un quiz pour ma classe », « Prépare un examen »):
//   1. the deterministic router (rules) recognises them, in French and English;
//   2. the model planner is actually offered the competition tool and its own
//      refusals reach the user instead of being overwritten by generic text;
//   3. the execution engine runs the real create_competition handler under the
//      permission gate, journaling the write and never opening registration.
//
// No network and no database: the model is a stub transport, the Supabase
// clients record calls. The planner, the engine and the handlers are the REAL
// modules, compiled with the project's own tsconfig.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// ── Compile the planner/engine closure with the project's path aliases ──
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-routing-"));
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

// ── Load the compiled modules: server-only is a marker package, "@/" is the
//    Next alias, and bare specifiers resolve from the repo's node_modules. ──
const repoRequire = createRequire(path.join(root, "package.json"));
const requireCompiled = createRequire(import.meta.url);
const originalLoad = Module._load;
// Seams for the authoring services and the session rebuild the create-family
// handlers use; the routing tests never generate questions but the handler
// still rebuilds the acting user's session before any write.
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
const intent = requireCompiled(path.join(outDir, "out/lib/ai/intent.js"));
const operations = requireCompiled(path.join(outDir, "out/lib/ai/operations.js"));
const tools = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));
const risk = requireCompiled(path.join(outDir, "out/lib/ai/risk.js"));
const generator = requireCompiled(path.join(outDir, "out/lib/ai/generator.js"));
// The shim stays installed for the whole run: the handler imports its seams
// lazily, after these top-level loads.

const { planInstruction, runInstruction } = planner;
const { executeTool, DEFAULT_AI_SETTINGS } = engine;
const { planFromRules } = intent;
const { operationRules } = operations;
const { getTool } = tools;
const { riskOf, approvalRequired } = risk;
const { firstTopicIn } = generator;

const ORG = "de000000-0000-4000-8000-000000000c01";
const USER = "de000000-0000-4000-8000-000000000c02";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const SCOPE = { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() };
const ENV = { ARENA_API_KEY: "sk-test-not-real" };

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

/** Rules-only planning with the deferral sink bound, as the real router binds it. */
function rules(instruction, facts) {
  const sink = [];
  const result = planFromRules(instruction, firstTopicIn, facts, operationRules(sink), sink);
  return { ...result, questions: sink.map((d) => d.question) };
}

/** A recording Supabase-shaped client: enough of the query builder for the engine. */
function fakeClient(log) {
  const make = (table) => {
    const state = { table, op: "select", payload: null, mode: "rows" };
    const b = {
      insert(p) { state.op = "insert"; state.payload = p; return b; },
      update(p) { state.op = "update"; state.payload = p; return b; },
      upsert(p) { state.op = "upsert"; state.payload = p; return b; },
      delete() { state.op = "delete"; return b; },
      select() { return b; },
      eq() { return b; }, is() { return b; }, gte() { return b; }, in() { return b; },
      order() { return b; }, limit() { return b; },
      single() { state.mode = "single"; return b; },
      maybeSingle() { state.mode = "maybeSingle"; return b; },
      then(resolve, reject) {
        log.push({ table: state.table, op: state.op, payload: state.payload });
        const entry = log[log.length - 1];
        const key = `${state.table}:${state.op}`;
        let data = state.mode === "rows" ? [] : null;
        if (key === "ai_executions:insert" && state.mode === "single") data = { id: `exec-${log.length}` };
        if (key === "competitions:insert" && state.mode === "single") {
          data = { id: `comp-${log.length}`, title: state.payload?.title, status: state.payload?.status };
          entry.result = data;
        }
        // Persistence is modelled from the log: a read echoes what an insert
        // wrote, exactly as the real handler's read-back expects after writing.
        if (key === "competitions:select" && state.mode === "maybeSingle") {
          const row = [...log].reverse().find((c) => c.table === "competitions" && c.op === "insert");
          data = row
            ? {
                id: row.result?.id ?? "comp-unknown",
                title: row.payload?.title,
                status: row.payload?.status,
                visibility: row.payload?.visibility,
              }
            : null;
        }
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

const settings = { ...DEFAULT_AI_SETTINGS };

/** Stub model transport: returns a canned planner JSON and records the prompt. */
const transportReturning = (json, seen) => async (request) => {
  seen?.push(request);
  return typeof json === "function" ? json(request) : json;
};
const transportFailing = async () => {
  throw new Error("model down");
};

const modelPlanFor = (tool, args) =>
  JSON.stringify({ steps: [{ tool, args, why: "The instruction asks for it." }] });

/* ── 1. The deterministic router recognises the mandated phrases ─────── */

await test("« Crée une compétition » routes to the competition action (rules)", () => {
  const p = rules("Crée une compétition");
  eq(p.steps.length, 1, "must plan exactly one step");
  eq(p.steps[0].tool, "create_competition");
  ok(String(p.steps[0].args.title ?? "").length >= 2, "a draft needs a title");
  ok(!/could not map it to a specific action/i.test(p.refusal ?? ""), `generic refusal returned: ${p.refusal}`);
});

await test("« Crée une compétition appelée Maths Sprint pour la Grade 9 » carries the name and level", () => {
  const p = rules("Crée une compétition appelée Maths Sprint pour la Grade 9");
  eq(p.steps[0].tool, "create_competition");
  eq(p.steps[0].args.title, "Maths Sprint");
  eq(p.steps[0].args.grade_label, "Grade 9");
});

await test("« Crée un quiz pour ma classe » routes to the quiz action (rules)", () => {
  const p = rules("Crée un quiz pour ma classe", { classId: "de000000-0000-4000-8000-000000000f01" });
  eq(p.steps.length, 1, "must plan exactly one step");
  eq(p.steps[0].tool, "create_quiz");
  ok(p.steps[0].args.generate.question_count >= 1, "the paper must plan questions");
  ok(!/could not map it to a specific action/i.test(p.refusal ?? ""), `generic refusal returned: ${p.refusal}`);
});

await test("« Crée un quiz sur les fractions » forwards the named topic", () => {
  const p = rules("Crée un quiz sur les fractions");
  eq(p.steps[0].tool, "create_quiz");
  eq(p.steps[0].args.generate.topics, ["fractions_percentages"]);
});

await test("an unresolvable quiz topic asks a precise question instead of « I don't understand »", () => {
  const p = rules("Crée un quiz sur la photosynthèse");
  eq(p.steps.length, 0, "a wrong-subject paper must never be planned");
  ok(p.questions.length === 1, `expected a precise question, got refusal: ${p.refusal}`);
  ok(/topic/i.test(p.questions[0]), `question must name the missing fact: ${p.questions[0]}`);
});

await test("« Prépare un examen » routes to the examination action (rules)", () => {
  const p = rules("Prépare un examen");
  eq(p.steps.length, 1, "must plan exactly one step");
  eq(p.steps[0].tool, "create_examination");
  ok(String(p.steps[0].args.instruction ?? "").length >= 3, "the instruction must reach the handler");
});

await test("the other creation intents still route: devoirs and question banks", () => {
  eq(rules("Crée un devoir sur les fractions").steps[0].tool, "create_assessment");
  eq(rules("Crée un devoir sur les fractions").steps[0].args.category_key, "homework");
  eq(rules("Crée des questions sur les fractions").steps[0].tool, "generate_question");
});

await test("English creation intents are unchanged", () => {
  eq(rules("create a competition named Science Cup").steps[0].tool, "create_competition");
  eq(rules("create a competition named Science Cup").steps[0].args.title, "Science Cup");
  eq(rules("create a quiz for my class").steps[0].tool, "create_quiz");
  eq(rules("add a class test named Algebra Quiz").steps[0].tool, "create_assessment");
  eq(rules("create a homework on fractions").steps[0].tool, "create_assessment");
  eq(rules("prepare an exam on algebra").steps[0].tool, "create_examination");
  eq(rules("generate a question on fractions").steps[0].tool, "generate_question");
});

/* ── 2. The model planner is offered the tool and keeps its refusals ── */

await await test("the planner prompt transmits create_competition with its description", async () => {
  const seen = [];
  const instruction = "Crée une compétition";
  const plan = await planInstruction(instruction, {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportReturning(modelPlanFor("create_competition", { title: "Compétition" }), seen),
  });
  eq(seen.length, 1, "the model must be called once");
  const prompt = `${seen[0].system}\n${seen[0].user}`;
  ok(prompt.includes("create_competition"), "the tool name must be sent to the model");
  ok(prompt.includes("competition"), "the tool description must be sent to the model");
  eq(plan.steps[0].tool, "create_competition");
  eq(plan.strategy, "model");
});

await test("the planner invites Markdown and LaTeX formatting in replies", async () => {
  const seen = [];
  await planInstruction("Crée une compétition", {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportReturning(modelPlanFor("create_competition", { title: "Compétition" }), seen),
  });
  const prompt = `${seen[0].system}\n${seen[0].user}`;
  ok(prompt.includes("Markdown"), "the system prompt must invite Markdown replies");
  ok(prompt.includes("$...$"), "…and LaTeX formulas with $ delimiters");
});

await test("a model plan for each mandated phrase is accepted and routed", async () => {
  const cases = [
    // The name must be STATED by the request: a model plan that invents one
    // for "Crée une compétition" is answered with a naming question instead.
    ["Crée une compétition appelée Nouvelle compétition", "create_competition", { title: "Nouvelle compétition" }],
    ["Crée un quiz pour ma classe", "create_quiz", { title: "Quiz", generate: { question_count: 8 } }],
    ["Prépare un examen", "create_examination", { instruction: "Prépare un examen", source: "auto" }],
  ];
  for (const [instruction, tool, args] of cases) {
    const plan = await planInstruction(instruction, {
      admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
      settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
      modelTransport: transportReturning(modelPlanFor(tool, args)),
    });
    eq(plan.steps[0]?.tool, tool, `model plan for ${JSON.stringify(instruction)}`);
  }
});

await test("a model plan with an invented competition name is answered with a naming question", async () => {
  const plan = await planInstruction("Crée une compétition", {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportReturning(modelPlanFor("create_competition", { title: "Nouvelle compétition" })),
  });
  eq(plan.steps.length, 0, "an invented name is never executed");
  ok(/\?/.test(plan.refusal ?? ""), `expected a question, got: ${plan.refusal ?? ""}`);
});

await test("a well-formed model refusal (« steps:[] + refusal ») reaches the user unchanged", async () => {
  const refusal = "Quel est le nom de la compétition, et pour quel niveau ?";
  const plan = await planInstruction("Crée une compétition", {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportReturning(JSON.stringify({ steps: [], refusal })),
  });
  eq(plan.steps.length, 0);
  eq(plan.refusal, refusal, "the model's precise question must not be overwritten");
  ok(!/could not map it to a specific action/i.test(plan.refusal), "generic text must not replace it");
  eq(plan.strategy, "model");
});

await test("user context and conversation context reach the model prompt", async () => {
  const seen = [];
  await planInstruction("Crée une compétition", {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    context: "You are working in Grade 9 Mathematics. Earlier in this conversation the teacher created the class test Algebra Quiz.",
    modelTransport: transportReturning(modelPlanFor("create_competition", { title: "T" }), seen),
  });
  const prompt = `${seen[0].system}\n${seen[0].user}`;
  ok(prompt.includes("Grade 9 Mathematics"), "page/user context must be preserved");
  ok(prompt.includes("Algebra Quiz"), "conversation history must be preserved");
});

await test("when the model path is down, the French rules still route « Crée une compétition »", async () => {
  // This is the production failure mode: the model path unavailable, so the
  // deterministic router answers. It used to answer with the generic refusal.
  const plan = await planInstruction("Crée une compétition", {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportFailing,
  });
  eq(plan.steps[0]?.tool, "create_competition", "the rules fallback must know the competition action");
  eq(plan.strategy, "rules");
});

/* ── 3. The execution engine triggers the tool under permissions ─────── */

await test("the tool is a plain draft write: permission, module and no confirmation gate", () => {
  const tool = getTool("create_competition");
  ok(Boolean(tool), "the registry must contain create_competition");
  eq(tool.risk.permission, "competitions.create");
  eq(tool.risk.module, "competitions");
  ok(tool.risk.writes, "it must declare its write");
  ok(Boolean(tool.modelHint), "a modelHint is what puts the tool before the planner");
  eq(riskOf("create_competition"), "ordinary", "a draft competition is an ordinary write");
  eq(
    approvalRequired({ tool: "create_competition", requireApprovalForSensitive: true, actorKind: "human", execute: true }),
    false,
    "a draft competition needs no confirmation, like a draft quiz",
  );
  eq(
    approvalRequired({ tool: "publish_examination", requireApprovalForSensitive: true, actorKind: "human", execute: true }),
    true,
    "sensitive writes keep their confirmation gate (confirmations preserved)",
  );
  ok(
    (getTool("create_assessment").input.required ?? []).includes("confirm"),
    "the homework tool keeps its explicit human-confirmation requirement",
  );
});

await test("runInstruction executes the real create_competition handler and journals it", async () => {
  const log = [];
  const run = await runInstruction("Crée une compétition appelée Maths Sprint", {
    admin: fakeClient(log), supabase: fakeClient(log), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportFailing, // rules path — the fallback must EXECUTE too
  });
  eq(run.plan.steps[0]?.tool, "create_competition");
  eq(run.outcomes.length, 1);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  eq(run.outcomes[0].data?.status, "draft", "an AI write can only ever create a draft");
  const insert = log.find((c) => c.table === "competitions" && c.op === "insert");
  ok(Boolean(insert), "the handler must insert the competition row");
  eq(insert.payload.organization_id, ORG);
  eq(insert.payload.status, "draft");
  eq(insert.payload.title, "Maths Sprint", "the stated name must be the draft title");
  ok(log.some((c) => c.table === "ai_executions" && c.op === "insert"), "the engine must journal the execution");
  ok(!log.some((c) => c.table === "ai_tool_approvals"), "an ordinary draft write must not queue an approval");
});

await test("without its permission the tool never executes and writes nothing", async () => {
  // Two gates, both proven: the planner drops tools the actor may not call and
  // says so precisely; the engine refuses a direct call on the same grounds.
  const log = [];
  const run = await runInstruction("Crée une compétition appelée Maths Sprint", {
    admin: fakeClient(log), supabase: fakeClient(log), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => false, env: ENV, containsStudentData: false,
    modelTransport: transportFailing,
  });
  eq(run.outcomes.length, 0, "an unpermitted plan must not reach the engine");
  ok(/create_competition/.test(run.plan.refusal ?? ""), `plan must name the blocked tool: ${run.plan.refusal}`);
  ok(!log.some((c) => c.table === "competitions" && c.op === "insert"), "no competition row may be written");

  // A direct call is refused by the engine itself — it throws a ToolError
  // before any handler runs.
  const thrown = await executeTool(
    { tool: "create_competition", args: { title: "X" }, actor: ACTOR, scope: SCOPE },
    { hasPermission: async () => false, admin: fakeClient(log), supabase: fakeClient(log), env: ENV },
  ).then(() => null, (e) => e);
  ok(Boolean(thrown), "the engine must refuse the call");
  eq(thrown.code, "permission_denied");
  ok(/competitions\.create/.test(thrown.message), thrown.message);
  ok(!log.some((c) => c.table === "competitions" && c.op === "insert"), "still no competition row");
});

await test("a model-authored plan executes through the same engine path", async () => {
  const log = [];
  const run = await runInstruction("Crée une compétition appelée Coupe de sciences", {
    admin: fakeClient(log), supabase: fakeClient(log), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportReturning(
      modelPlanFor("create_competition", { title: "Coupe de sciences", category: "academic" }),
    ),
  });
  eq(run.plan.strategy, "model");
  eq(run.outcomes[0]?.ok, true, JSON.stringify(run.outcomes[0]));
  const insert = log.find((c) => c.table === "competitions" && c.op === "insert");
  eq(insert?.payload?.title, "Coupe de sciences");
});

// The engine is one path for both planners; a direct call must obey the same rules.
await test("executeTool enforces the request identity before any write", async () => {
  const log = [];
  const anonymous = { ...fakeClient(log), auth: { getUser: async () => ({ data: { user: null } }) } };
  const outcome = await executeTool(
    { tool: "create_competition", args: { title: "X" }, actor: ACTOR, scope: SCOPE },
    {
      hasPermission: async () => true, admin: fakeClient(log), supabase: anonymous, env: ENV,
    },
  ).then((v) => ({ value: v }), (e) => ({ error: e }));
  eq(outcome.value?.code ?? outcome.error?.code, "unauthenticated");
  ok(!log.some((c) => c.table === "competitions" && c.op === "insert"), "no write without a verified identity");
});

/* ── The model unreachable: an operation the router cannot plan is never
      answered with a different one ───────────────────────────────────── */

// Live run 50306372833: three planner calls timed out on this exact sentence
// and the router answered "Found 1 examination(s)." — a read in place of the
// publication, with no word that the request had not been carried out.
await test("model down + « Publie l'examen « X » » (no id): says it was not done, runs nothing", async () => {
  const log = [];
  const run = await runInstruction("Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).", {
    admin: fakeClient(log), supabase: fakeClient(log), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportFailing,
  });
  eq(run.plan.steps.length, 0, `no substitute step may be planned: ${JSON.stringify(run.plan.steps)}`);
  eq(run.outcomes.length, 0, "nothing may execute");
  ok(/could not carry out this request/i.test(run.plan.refusal ?? ""), `must say the request was not carried out: ${run.plan.refusal}`);
  ok(/nothing was changed/i.test(run.plan.refusal ?? ""), "must say nothing changed");
  ok(!/Found \d+ examination/i.test(run.plan.refusal ?? ""), "must not answer with a listing");
  ok(!log.some((c) => c.table === "ai_executions" && c.op === "insert"), "no execution may be journalled");
});

await test("model down + a platform operation (« Suspends le Lycée Varnelle »): says it was not done", async () => {
  const run = await planInstruction("Suspends le Lycée Varnelle.", {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportFailing,
  });
  eq(run.steps.length, 0, `no substitute step: ${JSON.stringify(run.steps)}`);
  ok(/could not carry out this request/i.test(run.refusal ?? ""), String(run.refusal));
});

await test("model down: a rule-planned WRITE still runs (« Crée une compétition appelée … »)", async () => {
  const plan = await planInstruction("Crée une compétition appelée Maths Sprint", {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportFailing,
  });
  eq(plan.steps[0]?.tool, "create_competition", "the guard must not block a write the router can plan");
  ok(!plan.refusal || !/could not carry out/i.test(plan.refusal), String(plan.refusal));
});

await test("model down: a question about data is still answered by the router's read", async () => {
  // How-to questions carry an operation verb: they are still questions.
  for (const q of ["How many exams were published this term?", "Combien d'examens sont publiés ?", "Liste les examens", "How do I publish an exam?", "Quand dois-je publier l'examen ?", "Which institutions are suspended?"]) {
    const plan = await planInstruction(q, {
      admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
      settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
      modelTransport: transportFailing,
    });
    ok(!/could not carry out/i.test(plan.refusal ?? ""), `${q} → must not be refused as an operation: ${plan.refusal}`);
  }
});

await test("model UP: a planned read for a publish request is not affected by the guard (catch path only)", async () => {
  const plan = await planInstruction("Publie l'examen « Examen Quorvenna ».", {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
    modelTransport: transportReturning(modelPlanFor("list_examinations", {})),
  });
  eq(plan.strategy, "model");
  eq(plan.steps[0]?.tool, "list_examinations");
});

/* ── 6. Question review: FR/EN routing + the update_question subject gate ── */

await test("« Inspect my existing questions and identify confirmed errors » routes to review_questions (EN)", () => {
  const p = rules("Inspect my existing questions and identify confirmed errors");
  eq(p.steps[0]?.tool, "review_questions", JSON.stringify(p));
  eq(p.steps.length, 1, "exactly one read step, nothing else planned");
});

await test("« Vérifie mes questions et signale les erreurs confirmées » routes to review_questions (FR)", () => {
  const p = rules("Vérifie mes questions et signale les erreurs confirmées");
  eq(p.steps[0]?.tool, "review_questions", JSON.stringify(p));
  const p2 = rules("Analyse mes questions et trouve les fautes confirmées");
  eq(p2.steps[0]?.tool, "review_questions", JSON.stringify(p2));
});

await test("review routing never hijacks listing, creation or homework help", () => {
  eq(rules("Show my questions").steps[0]?.tool, "get_question_bank", "listing stays a listing");
  const help = rules("Answer these questions for me");
  eq(help.steps.length, 0, `homework help is not an operation: ${JSON.stringify(help)}`);
  const create = rules("Crée dix questions sur les fractions");
  ok(create.steps[0]?.tool !== "review_questions", `creation must not become a review: ${JSON.stringify(create)}`);
});

await test("update_question is subject-gated like question creation", async () => {
  const args = { question_id: "00000000-0000-4000-8000-000000000099", prompt: "What is 2+2?" };
  // 1. No subject resolver supplied → fail closed, exactly like create_question.
  const noGate = await executeTool(
    { tool: "update_question", args, actor: ACTOR, scope: SCOPE },
    { hasPermission: async () => true, admin: fakeClient([]), supabase: fakeClient([]), env: ENV },
  ).then(() => null, (e) => e);
  ok(noGate && noGate.code === "unconfigured", `must refuse without a subject resolver: ${noGate?.code}`);
  ok(/subject authorization/.test(noGate.message), noGate.message);

  // 2. The resolver says the question belongs to a subject the actor does not teach.
  const denied = await executeTool(
    { tool: "update_question", args, actor: ACTOR, scope: SCOPE },
    {
      hasPermission: async () => true, admin: fakeClient([]), supabase: fakeClient([]), env: ENV,
      subjectScope: async () => ({ allowed: false, label: "Literature" }),
    },
  ).then(() => null, (e) => e);
  ok(denied && denied.code === "permission_denied", `must refuse another subject: ${denied?.code}`);
  ok(/teaching assignment for Literature/.test(denied.message), denied.message);

  // 3. The resolver allows the subject → the handler runs and reports honestly
  //    (here: the fake bank has no such row — a real not_found, not a gate error).
  const allowedRun = await executeTool(
    { tool: "update_question", args, actor: ACTOR, scope: SCOPE },
    {
      hasPermission: async () => true, admin: fakeClient([]), supabase: fakeClient([]), env: ENV,
      subjectScope: async () => ({ allowed: true, label: "Mathematics" }),
    },
  );
  eq(allowedRun.ok, false, JSON.stringify(allowedRun));
  eq(allowedRun.code, "not_found", "the gate passed; the handler reported the missing row honestly");
});

await test("no-credential fallback messaging states real capabilities and claims no execution", async () => {
  // Greeting without a model: honest capability list, no model-only promises.
  const greeting = await planInstruction("Hi Evalora, what can you do?", {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: {}, containsStudentData: false,
    modelTransport: transportFailing,
  });
  eq(greeting.steps.length, 0);
  ok(/your workspace/.test(greeting.refusal ?? ""), greeting.refusal ?? "");
  ok(!/analyse images and documents/.test(greeting.refusal ?? ""), "must not promise model-only abilities without a model");
  ok(/inspect your questions and report confirmed problems/.test(greeting.refusal ?? ""), greeting.refusal ?? "");
  ok(/correct a question in place/.test(greeting.refusal ?? ""), greeting.refusal ?? "");
  ok(/publishing or archiving always waits for your approval/.test(greeting.refusal ?? ""), greeting.refusal ?? "");

  // The generic "could not map" refusal gains the same permission-aware tail.
  const unmapped = await planInstruction("Flurble the wombat simulator", {
    admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
    settings, hasPermission: async () => true, env: {}, containsStudentData: false,
    modelTransport: transportFailing,
  });
  eq(unmapped.steps.length, 0);
  ok(/could not map it to a specific action/.test(unmapped.refusal ?? ""), unmapped.refusal ?? "");
  ok(/With your access I can also/.test(unmapped.refusal ?? ""), `hint missing: ${unmapped.refusal}`);
  ok(/inspect your questions for confirmed problems/.test(unmapped.refusal ?? ""), unmapped.refusal ?? "");
  ok(/always waits for your approval/.test(unmapped.refusal ?? ""), unmapped.refusal ?? "");
});

/* ── 9. The creator's identity: both assistants, FR + EN (cycle 9, Axe D) ── */

const PLATFORM_ORG = "b5d3df2e-d4fd-42c3-ab9a-d57ce4fde4fd";
const identityDeps = (flavor, extra = {}) => ({
  admin: fakeClient([]),
  supabase: fakeClient([]),
  actor: ACTOR,
  scope:
    flavor === "saas"
      ? { surface: "native", organizationId: PLATFORM_ORG, requestId: crypto.randomUUID(), context: "saas" }
      : SCOPE,
  settings,
  hasPermission: async () => true,
  env: {},
  containsStudentData: false,
  modelTransport: transportFailing,
  ...extra,
});

const identityCases = [
  { q: "Qui a créé Evalora ?", lang: "fr" },
  { q: "Qui est le fondateur d'Evalora Assessment ?", lang: "fr" },
  { q: "Quelle est l'origine de la plateforme Evalora ?", lang: "fr" },
  { q: "Qui se trouve derrière Evalora ?", lang: "fr" },
  { q: "Who created Evalora Assessment?", lang: "en" },
  { q: "Who founded this platform?", lang: "en" },
  { q: "What is the origin of Evalora?", lang: "en" },
];

for (const flavor of ["org", "saas"]) {
  await test(`the ${flavor} assistant answers the creator's identity in FR and EN, without a model`, async () => {
    for (const c of identityCases) {
      const plan = await planInstruction(c.q, identityDeps(flavor));
      eq(plan.steps.length, 0, `${flavor} "${c.q}" must stay conversational`);
      const reply = plan.refusal ?? "";
      ok(reply.includes("Sadikou Moukoddim"), `${flavor} "${c.q}" -> ${reply}`);
      ok(reply.length > 40, `${flavor} "${c.q}" must be a real answer, not a stub`);
      if (c.lang === "fr") ok(!/\bfounded\b|\bcreated by\b/i.test(reply), `FR answer leaked English: ${reply}`);
      else ok(!/fondateur|crée par/i.test(reply), `EN answer leaked French: ${reply}`);
    }
  });

  await test(`the ${flavor} assistant does NOT answer unrelated questions with the creator`, async () => {
    for (const q of ["Qui a créé cet examen ?", "Who created the quiz for my class?"]) {
      const plan = await planInstruction(q, identityDeps(flavor));
      const reply = plan.refusal ?? JSON.stringify(plan.steps);
      ok(!reply.includes("Sadikou Moukoddim"), `${flavor} "${q}" must not match identity -> ${reply.slice(0, 120)}`);
    }
  });
}

await test("the identity source of truth is wired into both conversation paths", () => {
  const plannerSrc = readFileSync(path.join(root, "src/lib/ai/planner.ts"), "utf8");
  ok(plannerSrc.includes("IDENTITY_PROMPT_BLOCK"), "the planner injects the identity prompt block for model follow-ups");
  ok(plannerSrc.includes("identityAnswer(instruction)"), "the deterministic identity answer is wired");
  const convSrc = readFileSync(path.join(root, "src/lib/ai/conversation.ts"), "utf8");
  ok(convSrc.includes("matchIdentityQuestion"), "the conversation layer routes identity questions");
  const identitySrc = readFileSync(path.join(root, "src/lib/ai/platformIdentity.ts"), "utf8");
  ok(identitySrc.includes("Sadikou Moukoddim"), "the single source of truth names the creator");
  // The guard sentence itself mentions "diploma" (never invent one) — test the rest.
  const withoutGuard = identitySrc.split("\n").filter((l) => !/never invent|ne invente|no biography/i.test(l)).join("\n");
  ok(!/diplom|doctorat|Ph\.?D|born in|graduate/i.test(withoutGuard), "no invented biography");
});

await test("identity wins over a configured model, so the two assistants can never contradict it", async () => {
  const seen = [];
  const plan = await planInstruction("Qui a créé Evalora ?", identityDeps("org", {
    env: ENV, // a credential exists…
    modelTransport: transportReturning("{\"steps\":[],\"refusal\":\"The platform was built by a mysterious team.\"}", seen),
  }));
  ok((plan.refusal ?? "").includes("Sadikou Moukoddim"), plan.refusal ?? "");
  eq(seen.length, 0, "a recognised identity question must not even call the model");
});

Module._load = originalLoad;
rmSync(outDir, { recursive: true, force: true });
console.log(`\nAI instruction routing: ${n} checks passed.`);
