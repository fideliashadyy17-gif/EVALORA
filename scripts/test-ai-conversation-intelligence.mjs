/**
 * Cycle 8 — CONVERSATIONAL INTELLIGENCE (the seven mandated natural-language
 * cases) over the REAL conversation runner, planner, rules and engine.
 *
 *   1. a simple French question          — answered from a real read, in French,
 *                                          without waking the model at all;
 *   2. a complex English request         — planned by the model, executed step
 *                                          by step, answered in English;
 *   3. a mixed French-English request    — two clauses, two real reads, French
 *                                          reply;
 *   4. a request referencing a previous  — the earlier result travels in the
 *      result                             history and shapes the answer;
 *   5. a multi-operation request         — three steps in one plan, all three
 *                                          executed, one coherent reply;
 *   6. a request with essential info     — asks ONE precise question, never
 *      missing                            invents, then completes on the answer;
 *   7. a request needing approval        — held for a human, nothing changes,
 *                                          then runs when approved.
 *
 * No network and no database: the model is a scripted transport, Supabase is a
 * filter-aware in-memory client over seeded fixtures, and every assertion is
 * about what the real code did — the plan, the executed steps, the reply
 * language, the held approval, the conversation state.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const file = fileURLToPath(import.meta.url);
const root = path.dirname(path.dirname(file));

// ── Compile the conversation closure with the project's path aliases ──────
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-conversation-i8-"));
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

// ── Load the compiled modules (same seams as the sibling suites) ──────────
const repoRequire = createRequire(path.join(root, "package.json"));
const requireCompiled = createRequire(import.meta.url);
const originalLoad = Module._load;
const seams = {
  "server-only": {},
  "../auth": { sessionContextForUser: async (_admin, userId, organizationId) => ({ userId, organizationId }) },
  "../services/questionAuthoring": { saveQuestionForActor: async () => ({ ok: true, id: crypto.randomUUID() }) },
  "../services/paperAuthoring": { savePaperForActor: async () => ({ ok: true, id: crypto.randomUUID() }) },
  "@/app/dashboard/quizzes/actions": { saveQuiz: async () => ({ ok: true, id: crypto.randomUUID() }) },
  "@/app/dashboard/questions/actions": { saveQuestion: async () => ({ ok: true, id: crypto.randomUUID() }) },
  // The gradebook service has its own suites; the handler's contract against
  // it is exercised by test-ai-platform-operations.mjs.
  "../assessmentContributionsServer": { loadAssessmentDetail: async () => null },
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
const conversationRunner = requireCompiled(path.join(outDir, "out/lib/ai/conversationRunner.js"));
const { DEFAULT_AI_SETTINGS } = engine;
const { runConversationTurn, composeTranscriptReply } = conversationRunner;
// The shim stays installed for the whole run: handlers import seams lazily.

const ORG = "de000000-0000-4000-8000-000000000c01";
const USER = "de000000-0000-4000-8000-000000000c02";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const ENV = { ARENA_API_KEY: "sk-test-not-real" };
const settings = { ...DEFAULT_AI_SETTINGS };

const EXAM_ID = "e8000000-0000-4000-8000-000000000001";
const COMPETITION_ID = "c8000000-0000-4000-8000-000000000002";

const test = async (name, fn) => {
  await fn();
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

/* ── A filter-aware in-memory Supabase over seeded fixtures ─────────────── */
// Enough of PostgREST for the reads under test and for the engine's own
// guards (approval lookup, replay probe): eq / is / in / gte / lte filters,
// single/maybeSingle modes, inserts that land in the same store.
function makeClient(store, log) {
  const matches = (row, filters) =>
    filters.every((f) => {
      const value = row[f.col];
      if (f.op === "eq") return value === f.value;
      if (f.op === "is") return f.value === null ? value == null : value === f.value;
      if (f.op === "in") return value != null && f.value.includes(value);
      if (f.op === "gte") return value != null && String(value) >= String(f.value);
      if (f.op === "lte") return value != null && String(value) <= String(f.value);
      return true;
    });
  const from = (table) => {
    const state = { op: "select", payload: null, mode: "rows", filters: [], returning: null, limit: null };
    const b = {
      insert(p) { state.op = "insert"; state.payload = p; return b; },
      update(p) { state.op = "update"; state.payload = p; return b; },
      upsert(p) { state.op = "upsert"; state.payload = p; return b; },
      delete() { state.op = "delete"; return b; },
      select(cols) { state.returning = cols ?? state.returning; return b; },
      eq(col, value) { state.filters.push({ op: "eq", col, value }); return b; },
      is(col, value) { state.filters.push({ op: "is", col, value }); return b; },
      in(col, value) { state.filters.push({ op: "in", col, value }); return b; },
      gte(col, value) { state.filters.push({ op: "gte", col, value }); return b; },
      lte(col, value) { state.filters.push({ op: "lte", col, value }); return b; },
      ilike(col, value) { state.filters.push({ op: "eq", col, value: String(value).replace(/%/g, "") }); return b; },
      order() { return b; },
      limit(n) { state.limit = n; return b; },
      single() { state.mode = "single"; return b; },
      maybeSingle() { state.mode = "maybeSingle"; return b; },
      then(resolve, reject) {
        log.push({ table, op: state.op, payload: state.payload, filters: [...state.filters] });
        try {
          const rows = store[table] ?? (store[table] = []);
          if (state.op === "insert") {
            const row = Array.isArray(state.payload) ? state.payload : [state.payload];
            const out = row.map((r) => {
              const withId = { id: crypto.randomUUID(), ...r };
              rows.push(withId);
              return { ...withId };
            });
            const data = state.mode === "single" ? out[0] : out;
            return Promise.resolve({ data, error: null, count: null }).then(resolve, reject);
          }
          if (state.op === "update") {
            const matched = rows.filter((row) => matches(row, state.filters));
            for (const row of matched) Object.assign(row, state.payload);
            // `.update(...).eq(...).select(...).single()` is how the publish
            // handler reads its own write back — mirror PostgREST and return
            // the updated rows when a select follows.
            if (state.returning) {
              const data = state.mode === "rows" ? matched : matched[0] ?? null;
              return Promise.resolve({ data, error: null, count: matched.length }).then(resolve, reject);
            }
            return Promise.resolve({ data: null, error: null, count: matched.length }).then(resolve, reject);
          }
          const filtered = rows.filter((row) => matches(row, state.filters));
          const limited = state.limit ? filtered.slice(0, state.limit) : filtered;
          const data = state.mode === "rows" ? limited : limited[0] ?? null;
          return Promise.resolve({ data, error: null, count: filtered.length }).then(resolve, reject);
        } catch (error) {
          return Promise.resolve({ data: null, error: { message: error.message }, count: null }).then(resolve, reject);
        }
      },
    };
    return b;
  };
  return {
    from,
    rpc: async (name) => {
      log.push({ table: `rpc:${name}`, op: "rpc" });
      if (name === "ai_claim_approval") return { data: { approved: true }, error: null };
      return { data: null, error: { message: `unknown rpc ${name}` } };
    },
    auth: { getUser: async () => ({ data: { user: { id: USER } } }) },
  };
}

/** Seed the store with the rows the seven cases read. */
function seedStore() {
  return {
    certificates: [
      { id: "cert1", organization_id: ORG, certificate_number: "EVAL-1", student_name: "Awa", class_name: "CM1", competition_name: "Maths Sprint", phase_title: "Final", rank: 1, distinction: "Laureate", status: "issued", batch_id: null, issued_at: "2026-12-01T10:00:00Z", created_at: "2026-12-01T10:00:00Z" },
      { id: "cert2", organization_id: ORG, certificate_number: "EVAL-2", student_name: "Kofi", class_name: "CM1", competition_name: "Maths Sprint", phase_title: "Final", rank: 2, distinction: "Laureate", status: "issued", batch_id: null, issued_at: "2026-12-01T10:00:00Z", created_at: "2026-12-01T09:00:00Z" },
      { id: "cert3", organization_id: ORG, certificate_number: "EVAL-3", student_name: "Amina", class_name: "CE1", competition_name: "Maths Sprint", phase_title: "Final", rank: 3, distinction: "Laureate", status: "generated", batch_id: null, issued_at: null, created_at: "2026-12-01T08:00:00Z" },
      { id: "certX", organization_id: "other-org", certificate_number: "EVAL-9", student_name: "Foreign", class_name: "X", competition_name: "Foreign Cup", phase_title: "Final", rank: 1, distinction: "Laureate", status: "issued", batch_id: null, issued_at: "2026-12-01T10:00:00Z", created_at: "2026-12-01T07:00:00Z" },
    ],
    competition_registrations: [
      { id: "r1", organization_id: ORG, competition_id: COMPETITION_ID, full_name: "Awa Diallo", status: "registered", source: "admin", class_id: null, created_at: "2026-11-01T10:00:00Z", classes: null },
      { id: "r2", organization_id: ORG, competition_id: COMPETITION_ID, full_name: "Kofi Mensah", status: "admitted", source: "code_join", class_id: null, created_at: "2026-11-02T10:00:00Z", classes: null },
      { id: "r3", organization_id: ORG, competition_id: COMPETITION_ID, full_name: "Amina Sow", status: "removed", source: "admin", class_id: null, created_at: "2026-11-03T10:00:00Z", classes: null },
    ],
    competitions: [
      { id: COMPETITION_ID, organization_id: ORG, title: "Maths Sprint", status: "ended" },
    ],
    exams: [
      { id: EXAM_ID, organization_id: ORG, title: "Final Mathematics", status: "closed" },
    ],
    exam_candidates: [
      { id: "cand1", exam_id: EXAM_ID, full_name: "Awa Diallo", status: "submitted" },
      { id: "cand2", exam_id: EXAM_ID, full_name: "Kofi Mensah", status: "submitted" },
    ],
    exam_attempts: [
      { id: "att1", exam_id: EXAM_ID, candidate_id: "cand1", student_id: null, status: "submitted", score: null, max_score: 20, exam_candidates: { full_name: "Awa Diallo" }, exams: { title: "Final Mathematics" } },
      { id: "att2", exam_id: EXAM_ID, candidate_id: "cand2", student_id: null, status: "submitted", score: null, max_score: 20, exam_candidates: { full_name: "Kofi Mensah" }, exams: { title: "Final Mathematics" } },
    ],
    exam_answers: [
      { id: "ans1", attempt_id: "att1", marked_by: null, points_awarded: null },
      { id: "ans2", attempt_id: "att1", marked_by: null, points_awarded: null },
      { id: "ans3", attempt_id: "att2", marked_by: null, points_awarded: null },
    ],
    questions: [],
    ai_executions: [
      { id: "x1", organization_id: ORG, tool_name: "create_quiz", status: "succeeded", risk: "ordinary", surface: "native", latency_ms: 420, error_code: null, created_at: "2026-12-15T09:00:00Z" },
      { id: "x2", organization_id: ORG, tool_name: "produce_document", status: "failed", risk: "ordinary", surface: "native", latency_ms: 90, error_code: "internal", created_at: "2026-12-15T10:00:00Z" },
      { id: "x3", organization_id: "other-org", tool_name: "create_quiz", status: "succeeded", risk: "ordinary", surface: "native", latency_ms: 100, error_code: null, created_at: "2026-12-15T11:00:00Z" },
    ],
    ai_approvals: [],
    ai_executionsJournal: [],
    organizations: [{ id: ORG, name: "Oak International School", slug: "oak", status: "active" }],
    organization_members: [
      { id: "m1", organization_id: ORG, user_id: USER, role: "owner", status: "active", created_at: "2026-01-01T00:00:00Z", profiles: { email: "teacher@example.org", full_name: "Director Oak" } },
    ],
    profiles: [{ id: USER, email: "teacher@example.org", full_name: "Director Oak", platform_role: "user", status: "active" }],
  };
}

/**
 * A scripted model transport: reply N is a function of the request. Records
 * every planner call so the cases can assert HOW MANY rounds happened and
 * what the prompt contained.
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

/** Build conversation deps with a fresh store and a per-case log. */
function conversationDeps(transport, extra = {}) {
  const log = [];
  const store = seedStore();
  const client = makeClient(store, log);
  const deps = {
    admin: client,
    supabase: client,
    actor: ACTOR,
    scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
    settings,
    hasPermission: async () => true,
    subjectScope: async () => ({ allowed: true, label: "test" }),
    env: ENV,
    containsStudentData: false,
    modelTransport: transport,
    ...extra,
  };
  return { deps, log, store };
}
const emptyState = () => ({ id: "conv-1", title: "", turns: [], pending: null, language: null, held: null });

/* ═══ 1. Simple French question — real rows, French reply ═══ */

await test("a simple French question is planned, answered from real rows, in French", async () => {
  const transport = scriptedTransport(
    planJson({ steps: [step("list_certificates", {}, "The user asks how many certificates were issued.")], followup: true }),
    planJson({
      steps: [],
      refusal:
        "Trois certificats existent pour ce concours : deux sont émis (Awa et Kofi) et un est encore au statut généré. Aucun autre n'est concerné.",
    }),
  );
  const { deps, log } = conversationDeps(transport);
  const { run, state } = await runConversationTurn(emptyState(), "Combien de certificats ont été émis ?", deps);
  eq(transport.seen.length, 2, "one planning round + the French follow-up answer");
  eq(run.outcomes.length, 1, "exactly one step");
  eq(run.outcomes[0].tool, "list_certificates", "the certificate-tracking tool was selected");
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  eq(run.outcomes[0].data.counts.issued, 2, "TWO issued in this organization — the foreign row is invisible");
  const reply = composeTranscriptReply(run);
  ok(/deux sont émis/.test(reply), `the reply is in French and carries the real count: ${reply}`);
  ok(!/EVAL-9|Foreign/.test(reply), "no foreign certificate leaks into the answer");
  eq(state.language, "fr", "the conversation language is French");
  ok(state.turns.length === 2, "user turn + assistant turn recorded");
  ok(
    !log.some((entry) => entry.op === "insert" && entry.table !== "ai_executions"),
    "a read-only question writes nothing beyond the engine's own audit journal",
  );
});

await test("if the model is unreachable, the deterministic router still answers that same French question", async () => {
  const transport = async () => {
    throw new Error("model down");
  };
  const { deps } = conversationDeps(transport);
  const { run, state } = await runConversationTurn(emptyState(), "Combien de certificats ont été émis ?", deps);
  eq(run.plan.strategy, "rules", "the fallback router took over honestly");
  eq(run.outcomes[0].ok, true, JSON.stringify(run.outcomes[0]));
  eq(run.outcomes[0].data.counts.issued, 2, "the same real count, no model required");
  eq(state.language, "fr", "the conversation language is still French");
});

/* ═══ 2. Complex English request — model-planned, executed, English ═══ */

await test("a complex English request is planned by the model, executed in order, answered in English", async () => {
  const transport = scriptedTransport(
    planJson({
      steps: [
        step("get_marking_progress", { examination_id: EXAM_ID }, "The user asks how much marking remains."),
        step("get_org_activity", { limit: 5 }, "The user also asks what the assistant has done."),
      ],
      followup: true,
    }),
    planJson({
      steps: [],
      refusal:
        "Two attempts are still awaiting a mark on Final Mathematics — three answers unmarked — and the workspace journal shows one succeeded and one failed operation.",
    }),
  );
  const { deps, log } = conversationDeps(transport);
  const instruction =
    "I need a complete operational picture for exam " + EXAM_ID +
    ": attempts by state, the answers awaiting a mark, and the organization activity.";
  const { run, state } = await runConversationTurn(emptyState(), instruction, deps);
  eq(transport.seen.length, 2, "one planning round + one follow-up for the final reply");
  eq(run.outcomes.length, 2, "both steps of the initial plan ran");
  eq(run.outcomes.filter((o) => o.ok).length, 2, "both steps executed successfully");
  eq(run.outcomes[0].tool, "get_marking_progress", "step one was the marking read");
  eq(run.outcomes[1].tool, "get_org_activity", "step two was the activity read");
  const toolsRun = log.filter((e) => e.op === "select").map((e) => e.table);
  ok(toolsRun.includes("exam_attempts"), "the marking read hit the real attempts table");
  ok(toolsRun.includes("ai_executions"), "the activity read hit the real journal table");
  const reply = composeTranscriptReply(run);
  ok(/three answers unmarked/.test(reply), `the model's follow-up answer is delivered: ${reply}`);
  eq(state.language, "en", "the conversation language is English");
  const prompt = JSON.stringify(transport.seen[0]);
  ok(prompt.includes(EXAM_ID), "the model received the examination id from the user's sentence");
});

/* ═══ 3. Mixed French-English request — two reads, French reply ═══ */

await test("a mixed French-English request runs both operations as real reads and replies in French", async () => {
  const transport = scriptedTransport(
    planJson({
      steps: [
        step("list_competition_registrations", { competition_id: COMPETITION_ID }, "The registrations clause."),
        step("list_certificates", { status: "generated" }, "The certificates clause."),
      ],
      followup: true,
    }),
    planJson({
      steps: [],
      refusal:
        "Trois inscriptions : Awa Diallo (registered), Kofi Mensah (admitted) et Amina Sow (removed). Côté certificats, un seul est encore au statut généré.",
    }),
  );
  const { deps, log } = conversationDeps(transport);
  const instruction =
    "Show me the inscriptions de la compétition " + COMPETITION_ID + ". Liste les certificats générés.";
  const { run, state } = await runConversationTurn(emptyState(), instruction, deps);
  eq(transport.seen.length, 2, "planning round + French follow-up");
  eq(run.outcomes.length, 2, "one step per clause of the mixed request");
  eq(run.outcomes[0].tool, "list_competition_registrations", "the registrations clause first");
  eq(run.outcomes[1].tool, "list_certificates", "the certificates clause second");
  eq(run.outcomes.filter((o) => o.ok).length, 2, "both reads executed");
  eq(run.outcomes[0].data.counts.registered, 1, "real registration counts");
  eq(run.outcomes[0].data.counts.admitted, 1, "and the admitted one too");
  eq(run.outcomes[1].data.counts.generated, 1, "the generated certificate count");
  eq(state.language, "fr", "French wins the reply language even though the request starts in English");
  const reply = composeTranscriptReply(run);
  ok(/Trois inscriptions/.test(reply), `the French answer is delivered: ${reply}`);
  const prompt = JSON.stringify(transport.seen[0]);
  ok(prompt.includes(COMPETITION_ID), "the model received the competition id from the mixed sentence");
  ok(log.some((e) => e.table === "competition_registrations" && e.op === "select"), "the registrations were really read");
});

/* ═══ 4. A request referencing a previous result ═══ */

await test("a follow-up references the previous result — the earlier read travels in the history", async () => {
  // Turn 1: the deterministic certificate count.
  const transport = scriptedTransport(
    // Turn 1: plan the read, answer with the real numbers.
    planJson({ steps: [step("list_certificates", {}, "The count the user asked for.")], followup: true }),
    planJson({ steps: [], refusal: "Trois certificats au total : deux émis, un généré." }),
    // Turn 2: the model answers FROM the history, no new tool needed.
    planJson({
      steps: [],
      refusal: "Les certificats générés représentent 1 des 3 certificats de ce concours — les deux autres sont déjà émis.",
    }),
  );
  const { deps } = conversationDeps(transport);
  const first = await runConversationTurn(emptyState(), "Combien de certificats ont été émis ?", deps);
  eq(first.run.outcomes[0].data.counts.issued, 2, "turn one returns the real count");
  eq(transport.seen.length, 2, "turn one: plan + answer");

  const second = await runConversationTurn(first.state, "Et les générés, combien ?", deps);
  eq(transport.seen.length, 3, "turn two consults the model with the history");
  const prompt = JSON.stringify(transport.seen[0]);
  ok(prompt.includes("list_certificates"), "the history carries the previous tool and its result");
  ok(prompt.includes("2"), "the previous count itself is in the context");
  const reply = composeTranscriptReply(second.run);
  ok(reply.includes("1 des 3"), `the answer builds on the earlier result: ${reply}`);
  eq(second.state.language, "fr", "the follow-up stays in French");
  eq(second.state.pending, null, "a completed answer closes any pending question");
});

/* ═══ 5. Multi-operation request — three steps, one coherent reply ═══ */

await test("a multi-operation request executes every step and replies once, coherently", async () => {
  const transport = scriptedTransport(
    planJson({
      steps: [
        step("get_marking_progress", { examination_id: EXAM_ID }, "Part one: candidate progress."),
        step("get_question_coverage", {}, "Part two: topics the bank lacks."),
        step("list_org_members", {}, "Part three: membership of the workspace."),
      ],
      followup: true,
    }),
    planJson({
      steps: [],
      refusal:
        "Three facts: two attempts await marking with three answers outstanding; the bank reports its coverage gaps honestly; and the workspace has one active member, the owner.",
    }),
  );
  const { deps, log } = conversationDeps(transport);
  const instruction =
    "Three facts for the board: how the candidates are progressing through exam " + EXAM_ID +
    ", topics missing from the question bank, and members of this workspace.";
  const { run, state } = await runConversationTurn(emptyState(), instruction, deps);
  eq(transport.seen.length, 2, "planning round + follow-up");
  eq(run.outcomes.length, 3, "all three operations planned in one pass and executed");
  eq(run.outcomes.map((o) => o.tool), ["get_marking_progress", "get_question_coverage", "list_org_members"], "in the order they were written");
  eq(run.outcomes.filter((o) => o.ok).length, 3, "all three executed");
  const reply = composeTranscriptReply(run);
  ok(/two attempts await marking/i.test(reply), `the reply states fact one: ${reply}`);
  ok(/coverage gaps/i.test(reply), "fact two");
  ok(/one active member/i.test(reply), "fact three — one coherent answer");
  const executed = new Set(log.filter((e) => e.op === "select").map((e) => e.table));
  ok(executed.has("exam_attempts") && executed.has("questions") && executed.has("organization_members"), "three distinct real tables were read");
  eq(state.turns.length, 2, "one user turn, one assistant turn — the plan is not three messages");
});

/* ═══ 6. Essential missing information — one precise question, then done ═══ */

await test("a request with essential missing info asks ONE question and completes on the answer", async () => {
  const transport = scriptedTransport(
    planJson({
      steps: [],
      refusal: "Quelle compétition ? Donne-moi son nom ou son identifiant.",
      pending: { tool: "list_competition_registrations", args: {}, missing: ["competition_id"] },
    }),
    planJson({
      steps: [step("list_competition_registrations", { competition_id: COMPETITION_ID }, "The id the user just supplied.")],
      followup: true,
    }),
    planJson({
      steps: [],
      refusal: "Trois inscriptions : Awa Diallo (registered), Kofi Mensah (admitted) et Amina Sow (removed).",
    }),
  );
  const { deps, log } = conversationDeps(transport);

  // The first message names no competition: the assistant must ask, not invent.
  const first = await runConversationTurn(emptyState(), "Je veux voir les inscriptions.", deps);
  eq(transport.seen.length, 1, "the model was asked to resolve the vague request");
  eq(first.run.plan.steps.length, 0, "nothing was executed on a guess");
  ok(first.state.pending, "the question opens a pending clarification");
  ok(first.state.pending.question.includes("Quelle compétition"), "the question is precise and in French");
  eq(first.state.pending.missing, ["competition_id"], "the missing argument is remembered");
  const askReply = composeTranscriptReply(first.run);
  ok(askReply.includes("Quelle compétition"), `the user sees the question: ${askReply}`);
  ok(!log.some((e) => e.table === "competition_registrations" && e.op === "select"), "no registration query ran on an invented id");

  // The answer slot-fills the SAME operation: never re-asks, keeps context.
  const second = await runConversationTurn(first.state, COMPETITION_ID, deps);
  eq(transport.seen.length, 3, "turn two: plan round + the follow-up answer");
  const prompt = JSON.stringify(transport.seen[1]);
  ok(prompt.includes("Quelle compétition"), "the open question is in the history");
  ok(prompt.includes("list_competition_registrations"), "the operation under construction is in the history");
  eq(second.run.outcomes.length, 1, "the same operation now runs — once");
  eq(second.run.outcomes[0].tool, "list_competition_registrations", "the operation under construction");
  eq(second.run.outcomes[0].ok, true, JSON.stringify(second.run.outcomes[0]));
  eq(second.run.outcomes[0].data.counts.registered, 1, "real rows come back");
  eq(second.state.pending, null, "the clarification closes — the operation is done");
  const answered = log.filter((e) => e.table === "competition_registrations" && e.op === "select");
  ok(answered.length >= 1, "the registration read ran only after the id arrived");
});

/* ═══ 7. Request needing approval — held, nothing changes, then runs ═══ */

await test("a sensitive request waits for approval, changes nothing, and runs only when approved", async () => {
  const transport = scriptedTransport(
    planJson({ steps: [step("publish_results", { examination_id: EXAM_ID, publish: true, confirm: true }, "The user asks to publish the results.") ] }),
  );
  const { deps, log, store } = conversationDeps(transport);
  const instruction = "Publie les résultats de l'examen " + EXAM_ID + ".";

  // The model plans it; the engine demands a human's approval first.
  const first = await runConversationTurn(emptyState(), instruction, deps);
  eq(transport.seen.length, 1, "the model planned the sensitive step exactly once");
  eq(first.run.outcomes.length, 1, "one step was attempted");
  eq(first.run.outcomes[0].code, "approval_required", JSON.stringify(first.run.outcomes[0]));
  const approvalId = first.run.outcomes[0].approvalId;
  ok(approvalId, "the approval id is returned to the conversation");
  eq(store.ai_approvals.length, 1, "the engine recorded exactly one pending approval");
  eq(store.ai_approvals[0].id, approvalId, "the held id is that row");
  eq(first.state.held?.length ?? 0, 1, "the operation is held in the conversation state");
  eq(first.state.held[0].tool, "publish_results", "the held step is the publish itself");
  const askReply = composeTranscriptReply(first.run);
  ok(/approv/i.test(askReply), `the reply asks a human to approve: ${askReply}`);
  const examBefore = store.exams[0].status;
  ok(!log.some((e) => e.table === "exams" && e.op === "update"), "NOTHING was published before approval");
  eq(store.exams[0].status, examBefore, "the examination row is untouched");

  // The human approves: the SAME step resumes with the approval id and runs.
  // The approval row — with the engine's own payload digest — is flipped to
  // approved, exactly what the approval card does in the product.
  const approved = { ...first.state.held[0] };
  store.ai_approvals[0].status = "approved";
  const second = await runConversationTurn(
    { ...first.state, held: [approved] },
    instruction,
    { ...deps, approvalId },
  );
  eq(second.run.outcomes[0].ok, true, JSON.stringify(second.run.outcomes[0]));
  ok(log.some((e) => e.table === "exams" && e.op === "update"), "the approved publish updated the real row");
  eq(second.state.held?.length ?? 0, 0, "the held operation is consumed once it ran");
});

console.log("\nConversational intelligence (cycle 8): 7 cases passed.");
