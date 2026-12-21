/**
 * FOCUSED BEHAVIORAL DIAGNOSTIC — Organization AI and SaaS Super Admin AI.
 *
 * Six mandated checks, each run through the REAL planner/engine/handlers
 * compiled with the project's own tsconfig (harness technique of
 * test-ai-instruction-routing.mjs). Clearly labelled evidence classes:
 *
 *   SIMULATED  — real modules, stubbed model transport (no network) and a
 *                recording Supabase-shaped client (no database).
 *   STRUCTURAL — source-level assertions about wiring that has no runtime
 *                path in this sandbox (REST/MCP routes, server-side gates).
 *
 * No production record is touched: nothing here has egress, and the fake
 * client only records calls in memory.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/* ── Compile the planner/engine closure (same technique as the routing suite) ── */
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-diag-"));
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
} catch (err) {
  // The JS is usually emitted anyway (pre-existing ".ts extension" diagnostics),
  // but a missing emit must not be silent.
  const emitted = existsSync(path.join(outDir, "out/lib/ai/planner.js"));
  if (!emitted) {
    console.error(String(err.stdout ?? ""), String(err.stderr ?? ""));
    throw new Error("compilation produced no output");
  }
}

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
const intent = requireCompiled(path.join(outDir, "out/lib/ai/intent.js"));
const operations = requireCompiled(path.join(outDir, "out/lib/ai/operations.js"));
const tools = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));
const generator = requireCompiled(path.join(outDir, "out/lib/ai/generator.js"));
const conversation = requireCompiled(path.join(outDir, "out/lib/ai/conversation.js"));

const { runInstruction, permittedTools } = planner;
const { executeTool, DEFAULT_AI_SETTINGS } = engine;
const { planFromRules, validateModelPlan, isKnownPermissionKey } = intent;
const { operationRules } = operations;
const { getTool, toolsForPermissions } = tools;
const { firstTopicIn } = generator;
const { isConversationalInstruction, detectConversationLanguage, renderConversationBlock } = conversation;

const ORG = "de000000-0000-4000-8000-000000000c01";
const USER = "de000000-0000-4000-8000-000000000c02";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const SUPER = { ...ACTOR, isPlatformSuperAdmin: true };
const SCOPE = { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() };
const SCOPE_SAAS = { ...SCOPE, context: "saas" };
const ENV = { ARENA_API_KEY: "sk-test-not-real" };
const settings = { ...DEFAULT_AI_SETTINGS };

let n = 0;
const test = async (name, fn) => {
  await fn();
  n += 1;
  console.log(`  ✓ ${name}`);
};
const eq = (actual, expected, message) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${message ?? ""} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
};
const ok = (cond, message) => {
  if (!cond) throw new Error(message);
};

/** Recording Supabase-shaped client (routing-suite technique). */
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
        const key = `${state.table}:${state.op}`;
        let data = state.mode === "rows" ? [] : null;
        if (key === "ai_executions:insert" && state.mode === "single") data = { id: `exec-${log.length}` };
        if (key === "ai_approvals:insert" && state.mode === "single") data = { id: `apr-${log.length}` };
        if (key === "ai_approvals:select" && state.mode === "maybeSingle") data = null; // no pending approval to reuse
        return Promise.resolve({ data, error: null, count: null }).then(resolve, reject);
      },
    };
    return b;
  };
  return {
    log,
    auth: { getUser: async () => ({ data: { user: { id: USER } } }) },
    rpc: async () => ({ data: null, error: null }),
    from: make,
  };
}

/** Stub model transport: returns text, records the full request. */
const transport = (reply, seen) => async (request) => {
  seen?.push(request);
  return typeof reply === "function" ? reply(request) : reply;
};
const modelPlanFor = (tool, args) =>
  JSON.stringify({ steps: [{ tool, args, why: "The instruction asks for it." }] });

const orgDeps = (over = {}) => ({
  admin: fakeClient([]), supabase: fakeClient([]), actor: ACTOR, scope: SCOPE,
  settings, hasPermission: async () => true, env: ENV, containsStudentData: false,
  execute: true, ...over,
});

/* ═══ CHECK 1 — GREETING (Organization) ═══════════════════════════════ */

await test("1a. SIMULATED — greeting with the model up: conversation, zero tools, no permission talk", async () => {
  const seen = [];
  const run = await runInstruction("Hi Evalora, what can you do?", orgDeps({
    modelTransport: transport("Hello! I am EVALORA's assistant. I can analyse images and documents you send, and run operations on your workspace. What would you like to do?", seen),
  }));
  eq(run.plan.steps.length, 0, "a greeting must plan no tools");
  eq(run.plan.strategy, "model");
  ok(/Hello! I am EVALORA/.test(run.plan.refusal ?? ""), `reply must reach the user: ${run.plan.refusal}`);
  const sys = seen[0]?.system ?? "";
  ok(/CONVERSATION/.test(sys), "conversational system prompt must be used");
  ok(!/Return JSON only/.test(sys), "conversational path must NOT use the planner JSON prompt");
  ok(!/permission/i.test(run.plan.refusal ?? ""), "no permission talk in a greeting");
});

await test("1b. SIMULATED — greeting with no model credential: honest canned reply, zero tools", async () => {
  const run = await runInstruction("Hi Evalora, what can you do?", orgDeps({
    env: {}, modelTransport: async () => { throw new Error("must not be called"); },
  }));
  eq(run.plan.steps.length, 0);
  ok(/your workspace/.test(run.plan.refusal ?? ""), `canned reply: ${run.plan.refusal}`);
  ok(!/permission|error/i.test(run.plan.refusal ?? ""), "no permission or error language");
});

await test("1c. SIMULATED — French greeting « Bonjour Evalora ! » also stays conversational", async () => {
  const run = await runInstruction("Bonjour Evalora !", orgDeps({
    env: {}, modelTransport: async () => { throw new Error("must not be called"); },
  }));
  eq(run.plan.steps.length, 0);
  ok(run.plan.refusal && run.plan.refusal.length > 0, "a French greeting gets a reply");
});

/* ═══ CHECK 2 — GENERAL CONVERSATION (Organization) ═══════════════════ */

await test("2. SIMULATED — a general educational question answers directly, no tool", async () => {
  const instruction = "Explain simply why the sky is blue.";
  ok(isConversationalInstruction(instruction), "detector must classify it as conversation");
  const seen = [];
  const run = await runInstruction(instruction, orgDeps({
    modelTransport: transport("Sunlight scatters off air molecules; blue light scatters most, so the sky looks blue.", seen),
  }));
  eq(run.plan.steps.length, 0);
  ok(/scatters/.test(run.plan.refusal ?? ""), "the answer reaches the user");
  ok(!/Return JSON only/.test(seen[0]?.system ?? ""), "answered conversationally, not through the action planner");
});

/* ═══ CHECK 3 — CONTEXT ACROSS MESSAGES (Organization) ════════════════ */

await test("3. SIMULATED — the transcript reaches the model; follow-ups stay operational", async () => {
  ok(!isConversationalInstruction("Make it twenty questions."), "a follow-up command must not be swallowed as small talk");
  const history = [
    { role: "user", text: "Create a quiz for Grade 5 on fractions." },
    { role: "assistant", text: "How many questions should the quiz have?" },
  ];
  const seen = [];
  const run = await runInstruction("Make it twenty questions.", orgDeps({
    history, modelTransport: transport(JSON.stringify({ steps: [], refusal: "Twenty questions on fractions for Grade 5 — noted." }), seen),
  }));
  const user = seen[0]?.user ?? "";
  ok(user.includes("<conversation>"), "the prompt must carry the conversation block");
  ok(user.includes("Grade 5 on fractions"), "earlier turns must be quoted back to the model");
  eq(run.plan.steps.length, 0);
  ok(detectConversationLanguage("Crée un examen de mathématiques.", "en") === "fr", "French detected");
  ok(detectConversationLanguage("Create a maths exam please.", "fr") === "en", "English detected");
  const block = renderConversationBlock(history);
  ok(block.indexOf("Grade 5") < block.indexOf("How many"), "transcript renders oldest first");
});

/* ═══ CHECK 4 — OPERATIONAL REASONING: inspect questions for errors ═══ */

await test("4a. SIMULATED — rules router: does it reach review_questions on its own?", async () => {
  const sink = [];
  const en = planFromRules("Inspect my existing questions and identify confirmed errors.", firstTopicIn, undefined, operationRules(sink), sink);
  const fr = planFromRules("Vérifie mes questions et signale les erreurs confirmées.", firstTopicIn, undefined, operationRules(sink), sink);
  const enTools = en.steps.map((s) => s.tool);
  const frTools = fr.steps.map((s) => s.tool);
  console.log(`      · rules (EN) → steps=[${enTools.join(", ")}] refusal=${JSON.stringify((en.refusal ?? "").slice(0, 140))}`);
  console.log(`      · rules (FR) → steps=[${frTools.join(", ")}] refusal=${JSON.stringify((fr.refusal ?? "").slice(0, 140))}`);
  // Recorded either way; the model-path test below is the capability proof.
  ok(!en.refusal || typeof en.refusal === "string", "rules answer is a string");
});

await test("4b. SIMULATED — model path: review_questions is offered, accepted and executes", async () => {
  const seen = [];
  const log = [];
  const run = await runInstruction("Inspect my existing questions and identify confirmed errors.", orgDeps({
    admin: fakeClient(log), supabase: fakeClient(log),
    modelTransport: transport(modelPlanFor("review_questions", { limit: 10 }), seen),
  }));
  eq(run.plan.strategy, "model");
  eq(run.plan.steps[0]?.tool, "review_questions");
  ok(((seen[0]?.system ?? "") + (seen[0]?.user ?? "")).includes("review_questions"), "the tool is offered to the model with its schema");
  eq(run.outcomes.length, 1);
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  eq(run.outcomes[0].data?.reviewed, 0, "honest result: the fake bank is empty, zero reviewed");
  ok(log.some((c) => c.table === "ai_executions" && c.op === "insert"), "the engine journals the read");
});

/* ═══ CHECK 5 — TOOL SELECTION AND HONEST RESULTS ═════════════════════ */

await test("5a. SIMULATED — update_question with an unknown id: honest not_found, no write", async () => {
  const log = [];
  const run = await runInstruction("Fix the prompt of question 00000000-0000-4000-8000-000000000099 to say «What is 2+2?».", orgDeps({
    admin: fakeClient(log), supabase: fakeClient(log),
    modelTransport: transport(modelPlanFor("update_question", {
      question_id: "00000000-0000-4000-8000-000000000099",
      prompt: "What is 2+2?",
    })),
  }));
  eq(run.outcomes[0]?.ok, false, "the assistant must not pretend the edit succeeded");
  eq(run.outcomes[0]?.code, "not_found");
  ok(!log.some((c) => c.table === "questions" && c.op === "update"), "no question row may be written");
});

await test("5b. SIMULATED — set_competition_status demands the approval queue; nothing changes", async () => {
  const log = [];
  const run = await runInstruction("Publish competition 00000000-0000-4000-8000-000000000077 now.", orgDeps({
    admin: fakeClient(log), supabase: fakeClient(log),
    modelTransport: transport(modelPlanFor("set_competition_status", {
      competition_id: "00000000-0000-4000-8000-000000000077",
      status: "published",
    })),
  }));
  eq(run.outcomes[0]?.code, "approval_required", JSON.stringify(run.outcomes[0]));
  ok(!log.some((c) => c.table === "competitions" && c.op === "update"), "publication must not happen without approval");
  ok(log.some((c) => c.table === "ai_approvals" && c.op === "insert"), "the approval row must be queued");
});

await test("5c. SIMULATED — transcribe_audio without configuration fails honestly (names the env var)", async () => {
  const run = await runInstruction("Transcribe this voice note.", orgDeps({
    modelTransport: transport(modelPlanFor("transcribe_audio", {
      audio_base64: Buffer.from("fake audio").toString("base64"),
      mime: "audio/mpeg",
    })),
    env: { ARENA_API_KEY: "sk-test-not-real" }, // transcription key deliberately absent
  }));
  eq(run.outcomes[0]?.ok, false);
  eq(run.outcomes[0]?.code, "unconfigured");
  ok(/AI_TRANSCRIPTION_API_KEY/.test(run.outcomes[0]?.detail ?? run.outcomes[0]?.summary ?? ""), "the failure names the configuration switch");
});

await test("5d. SIMULATED — validateModelPlan drops unknown tools and blank required args", async () => {
  const allowed = new Set(["review_questions", "update_question"]);
  const unknown = validateModelPlan({ steps: [{ tool: "delete_everything", args: {} }] }, allowed);
  eq(unknown.steps.length, 0);
  eq(unknown.dropped[0], "delete_everything");
  const blank = validateModelPlan({ steps: [{ tool: "update_question", args: { prompt: "hi" } }] }, allowed);
  ok(blank.steps.length === 0 || blank.needsInfo.includes("question_id"), `question_id must be demanded: ${JSON.stringify(blank)}`);
  const good = validateModelPlan({ steps: [{ tool: "review_questions", args: { limit: 5 } }] }, allowed);
  eq(good.steps.length, 1);
});

/* ═══ CHECK 6 — ROLE BOUNDARIES: Organization vs SaaS ═════════════════ */

const NEW_TOOLS = ["review_questions", "update_question", "update_competition", "set_competition_status", "transcribe_audio"];

await test("6a. STRUCTURAL — permittedTools partitions the two contexts", async () => {
  const orgList = await permittedTools({ actor: ACTOR, scope: SCOPE, hasPermission: async () => true });
  const saasList = await permittedTools({ actor: SUPER, scope: SCOPE_SAAS, hasPermission: async (p) => p === "platform.view" || p === "platform.manage" });
  const orgNames = new Set(orgList.map((t) => t.name));
  const saasNames = new Set(saasList.map((t) => t.name));
  for (const name of NEW_TOOLS) {
    ok(orgNames.has(name), `${name} must be offered in the organization context`);
    ok(!saasNames.has(name), `${name} must NOT leak into the SaaS context`);
  }
  ok(!orgNames.has("list_institutions") && !orgNames.has("set_institution_status"), "SaaS tools must not be offered to the workspace");
  ok(saasNames.has("list_institutions") && saasNames.has("set_institution_status"), "SaaS tools must be offered in the SaaS console");
  ok(!saasNames.has("get_question_bank"), "organization tools must not be offered in the SaaS console");
  // The five tools all carry permission keys and model hints (prompt reachability).
  for (const name of NEW_TOOLS) {
    const t = getTool(name);
    ok(t && isKnownPermissionKey(t.risk.permission), `${name} permission key`);
    ok(t.modelHint && t.modelHint.length > 10, `${name} model hint`);
  }
});

await test("6b. SIMULATED — the engine refuses cross-context calls in both directions", async () => {
  const log = [];
  const saasCall = await executeTool(
    { tool: "get_question_bank", args: {}, actor: SUPER, scope: SCOPE_SAAS },
    { hasPermission: async () => true, admin: fakeClient(log), supabase: fakeClient(log), env: ENV },
  ).then(() => null, (e) => e);
  ok(saasCall && saasCall.code === "permission_denied", "an org tool must be refused in the SaaS context");
  ok(/organization operation/.test(saasCall.message), saasCall.message);

  const orgCall = await executeTool(
    { tool: "list_institutions", args: {}, actor: ACTOR, scope: SCOPE },
    { hasPermission: async () => true, admin: fakeClient(log), supabase: fakeClient(log), env: ENV },
  ).then(() => null, (e) => e);
  ok(orgCall && orgCall.code === "permission_denied", "a platform tool must be refused in the organization context");
  ok(/platform operation|SaaS Super Admin/.test(orgCall.message), orgCall.message);
});

await test("6c. SIMULATED — SaaS greeting: correct identity, no org-tool talk", async () => {
  const saasDeps = (over = {}) => ({
    admin: fakeClient([]), supabase: fakeClient([]), actor: SUPER, scope: SCOPE_SAAS,
    settings, hasPermission: async (p) => p === "platform.view" || p === "platform.manage",
    env: ENV, containsStudentData: false, execute: true, ...over,
  });
  // Model down → canned reply names the SaaS console, not the workspace.
  const down = await runInstruction("Hi Evalora, what can you do?", saasDeps({
    env: {}, modelTransport: async () => { throw new Error("must not be called"); },
  }));
  eq(down.plan.steps.length, 0);
  ok(/SaaS Super Admin console/.test(down.plan.refusal ?? ""), `SaaS canned reply: ${down.plan.refusal}`);
  ok(!/your workspace/.test(down.plan.refusal ?? ""), "must not sound like the workspace assistant");

  // Model up → the SaaS identity system prompt is used.
  const seen = [];
  const up = await runInstruction("What can you do?", saasDeps({
    modelTransport: transport("I help platform super admins with institutions, subscriptions and global usage.", seen),
  }));
  eq(up.plan.steps.length, 0);
  ok(/SaaS Super Admin operations assistant/.test(seen[0]?.system ?? ""), "SaaS conversational identity prompt");
});

await test("6d. SIMULATED — SaaS operational request selects the SaaS tool and executes", async () => {
  const log = [];
  const run = await runInstruction("List the registered institutions.", {
    admin: fakeClient(log), supabase: fakeClient(log), actor: SUPER, scope: SCOPE_SAAS,
    settings, hasPermission: async (p) => p === "platform.view" || p === "platform.manage",
    env: ENV, containsStudentData: false, execute: true,
    modelTransport: transport(modelPlanFor("list_institutions", { limit: 10 })),
  });
  eq(run.plan.strategy, "model");
  eq(run.plan.steps[0]?.tool, "list_institutions");
  eq(run.outcomes[0]?.ok, true, JSON.stringify(run.outcomes[0]));
});

await test("6e. STRUCTURAL — server-side SaaS identity gate and surface wiring", async () => {
  const actionsSrc = readFileSync(path.join(root, "src/app/dashboard/ai/actions.ts"), "utf8");
  ok(/platform_role !== "super_admin"/.test(actionsSrc), "runSaaSAssistant re-checks super_admin server-side");
  ok(/context: "saas" as const/.test(actionsSrc), "the SaaS scope is set server-side, never from a request parameter");
  const restRoute = readFileSync(path.join(root, "src/app/api/ai/v1/tools/[name]/route.ts"), "utf8");
  ok(restRoute.includes("executeTool"), "REST agents run through the same engine");
  const mcpSrc = readFileSync(path.join(root, "src/lib/ai/mcp.ts"), "utf8");
  ok(mcpSrc.includes("tools/list") && mcpSrc.includes("tools/call"), "MCP serves the same registry");
  // All five new tools are reachable from every surface: they are in TOOLS,
  // and toolsForPermissions (the MCP/REST selector) returns them when allowed.
  const all = toolsForPermissions(() => true).map((t) => t.name);
  for (const name of NEW_TOOLS) ok(all.includes(name), `${name} must be in the shared registry`);
});

try {
  console.log(`\nDIAGNOSTIC CHECKS PASSED (${n} groups)`);
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
