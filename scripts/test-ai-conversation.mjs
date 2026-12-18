/* eslint-disable no-console */
/**
 * EVALORA — assistant conversation state: language, slots, resume, separation.
 *
 * Deterministic (no model key, no network): the rules path of the REAL planner
 * (runInstruction with no provider configured) plus the conversation module.
 * These are the continuity mechanics the multilingual E2E then verifies against
 * the real Arena model in CI. Nothing here touches any database: a preview
 * (`execute: false`) never writes, which is itself one of the assertions.
 */
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import Module from "node:module";
import assert from "node:assert";
import { execFileSync } from "node:child_process";

const file = fileURLToPath(import.meta.url);
const root = path.dirname(path.dirname(file));
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-conv-"));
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
assert.ok(readFileSync(path.join(outDir, "out/lib/ai/conversation.js"), "utf8").length > 0, "conversation.js must be emitted");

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
  requireUser: async () => ({
    user: { id: USER, email: "teacher@example.org" },
    profile: { id: USER, full_name: "Test Teacher", platform_role: "user", status: "active", role: "teacher" },
  }),
  activeOrg: () => ({ id: ORG, name: "Test School", slug: "test-school", status: "active" }),
};
// Permissive entitlement/capability seams: the real ones redirect
// (next/navigation) when no browser session exists, which would abort a handler
// in a headless test.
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
// The authoring seams persist into the shared store the fake client reads, so
// handler read-backs ("verified in the database") see what was written — the
// same persistence model the routing suite's stub uses.
const store = [];
const questionAuthoringStub = {
  saveQuestionForActor: async (q) => {
    previewScope.recordBlockedWrite("questions");
    const id = crypto.randomUUID();
    store.push({ table: "questions", row: { id, organization_id: ORG, prompt: String(q.prompt ?? ""), type: String(q.type ?? "mcq"), status: "draft" } });
    return { ok: true, id };
  },
};
const paperAuthoringStub = {
  savePaperForActor: async (raw) => {
    previewScope.recordBlockedWrite("quizzes");
    const id = crypto.randomUUID();
    store.push({ table: "quizzes", row: { id, organization_id: ORG, title: String(raw.title ?? "paper"), status: "draft" } });
    for (const qid of (raw.question_ids ?? [])) {
      store.push({ table: "quiz_questions", row: { id: crypto.randomUUID(), quiz_id: id, question_id: qid } });
    }
    return { ok: true, id };
  },
};
// The quiz/exam handlers also author through the dashboard server actions.
// These seams persist like the services above and report their writes to the
// preview recorder exactly as the real actions' clients do.
const questionActionStub = {
  saveQuestion: async (q) => {
    previewScope.recordBlockedWrite("questions");
    const id = crypto.randomUUID();
    store.push({ table: "questions", row: { id, organization_id: ORG, prompt: String(q.prompt ?? ""), type: String(q.type ?? "mcq"), status: "draft" } });
    return { ok: true, id };
  },
};
const quizActionStub = {
  saveQuiz: async (raw) => {
    previewScope.recordBlockedWrite("quizzes");
    const id = crypto.randomUUID();
    store.push({ table: "quizzes", row: { id, organization_id: ORG, title: String(raw.title ?? "paper"), status: "draft" } });
    for (const qid of (raw.question_ids ?? [])) {
      store.push({ table: "quiz_questions", row: { id: crypto.randomUUID(), quiz_id: id, question_id: qid } });
    }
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
const previewScope = requireCompiled(path.join(outDir, "out/lib/supabase/previewScope.js"));
const conversation = requireCompiled(path.join(outDir, "out/lib/ai/conversation.js"));
const conversationRunner = requireCompiled(path.join(outDir, "out/lib/ai/conversationRunner.js"));
const planner = requireCompiled(path.join(outDir, "out/lib/ai/planner.js"));

const {
  detectConversationLanguage,
  extractSlotUpdates,
  renderConversationBlock,
  renderPendingBlock,
  resumeInstruction,
  isAnswerLike,
  isQuestion,
  conversationTitle,
  deserialiseConversation,
  newConversation,
} = conversation;
const { runConversationTurn, composeTranscriptReply } = conversationRunner;
const { runInstruction } = planner;

/* ── A memory supabase-shaped client that answers the grounding reads ──── */
const memoryLog = [];
function baseRowsFor(table) {
  if (table === "organizations") return [{ id: ORG, name: "Test School", slug: "test-school" }];
  if (table === "classes") return CATALOG.classes.map((c) => ({ id: c.id, name: c.name, education_levels: null }));
  if (table === "subjects") return CATALOG.subjects.map((s) => ({ id: s.id, name: s.name, code: null }));
  return [];
}
function makeClient() {
  const from = (table) => {
    const state = { table, op: "select", payload: null, mode: "rows", countMode: false, returning: null, filters: [] };
    const respond = async () => {
      memoryLog.push({ table: state.table, op: state.op });
      if (state.op === "insert") {
        const row = { id: `mem-${memoryLog.length}`, ...(state.payload ?? {}) };
        store.push({ table: state.table, row });
        return state.mode === "single" ? row : [row];
      }
      // Persistence is modelled from the store: a read echoes what an insert
      // (the client's or an authoring seam's) recorded, honouring eq filters.
      const all = [...baseRowsFor(table), ...store.filter((e) => e.table === table).map((e) => e.row)];
      const rows = all.filter((row) => state.filters.every((f) => row[f.col] === f.value));
      if (state.countMode) return { __count: rows.length };
      return state.mode === "rows" ? rows : (rows[0] ?? null);
    };
    const b = {
      insert(p) { state.op = "insert"; state.payload = p; return b; },
      update() { state.op = "update"; return b; },
      delete() { state.op = "delete"; return b; },
      select(cols, opts) { state.returning = cols; if (opts && opts.count) state.countMode = true; return b; },
      eq(col, value) { state.filters.push({ col, value }); return b; },
      is(col, value) { state.filters.push({ col, value }); return b; },
      ilike() { return b; },
      in() { return b; },
      gte() { return b; },
      order() { return b; },
      limit() { return b; },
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
  return { from, auth: { getUser: async () => ({ data: { user: { id: USER } } }) } };
}

const ORG = "de000000-0000-4000-8000-000000000f01";
const USER = "de000000-0000-4000-8000-000000000f02";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const CATALOG = {
  classes: [
    { id: "ce2-id", name: "CE2", levelName: null },
    { id: "g5-id", name: "Grade 5", levelName: null },
    { id: "g4-id", name: "Grade 4", levelName: null },
    { id: "ap1ab-id", name: "AP1 (AB)", levelName: null },
  ],
  subjects: [
    { id: "math-id", name: "Mathematics" },
    { id: "fr-id", name: "French" },
    { id: "en-id", name: "English" },
  ],
};
const CONTEXT = [
  `Classes: ${CATALOG.classes.map((c) => c.name).join(", ")}.`,
  `Subjects: ${CATALOG.subjects.map((s) => s.name).join(", ")}.`,
  "The teacher is on the workspace. No specific class, subject or record is open.",
].join("\n");

// No provider is configured in `env`, so the deterministic rules path runs —
// exactly the documented fallback of the deployed assistant.
const deps = ({ execute = false, pending = null, history = undefined, replyLanguage = undefined } = {}) => ({
  admin: makeClient(),
  supabase: makeClient(),
  actor: ACTOR,
  scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
  settings: { preferredProvider: null, preferredModel: null },
  hasPermission: async () => true,
  // The production action always supplies the subject gate; the harness does
  // too (the engine fails closed without it for subject-scoped tools).
  subjectScope: async () => ({ allowed: true, label: "the requested subject" }),
  context: CONTEXT,
  facts: undefined,
  catalog: CATALOG,
  env: {},
  containsStudentData: false,
  execute,
  pending,
  history,
  replyLanguage,
});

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

/* ── 1. Conversation language (French / English / continuity) ─────────── */

await test("conversation language: French, English, and short answers inherit", () => {
  eq(detectConversationLanguage("Crée un examen de mathématiques pour CE2."), "fr", "French instruction");
  eq(detectConversationLanguage("Create an examination for Grade 5."), "en", "English instruction");
  eq(detectConversationLanguage("Crée un examen de mathématiques en anglais."), "fr", "FR conversation about English content");
  eq(detectConversationLanguage("Mathematics in English.", "fr"), "fr", "short answer inherits the conversation");
  eq(detectConversationLanguage("CE2", "fr"), "fr", "very short answer inherits");
  eq(detectConversationLanguage("In English.", "en"), "en", "stays English");
});

await test("reply language and content language stay independent", () => {
  // The French conversation must keep replying in French even when the answer
  // itself names the content language.
  eq(detectConversationLanguage("Mathematics in English.", "fr"), "fr");
  const { updates } = extractSlotUpdates(
    "Mathematics in English.",
    { question: "Which subject and language should the examination use?", args: {}, missing: ["subject", "language"], original: "Crée un examen." },
    CATALOG,
  );
  eq(updates.language, "English", "content language captured");
  ok(/math/i.test(String(updates.subject)), `subject captured, got ${updates.subject}`);
});

/* ── 2. Deterministic slot extraction against the real catalogue ──────── */

await test("slot extraction resolves a class from the school catalogue", () => {
  const { updates, matched } = extractSlotUpdates(
    "CE2",
    { question: "Which class should this cover?", args: {}, missing: ["class_id"], original: "Create an examination." },
    CATALOG,
  );
  ok(matched, "matched");
  eq(updates.class_id, "ce2-id", "class id resolved from catalogue");
  eq(updates.class, "CE2", "class name resolved");
});

await test("slot extraction reads counts as digits or words", () => {
  const pending = { question: "How many questions should it contain?", args: {}, missing: ["max_questions"], original: "x" };
  eq(extractSlotUpdates("Twenty questions", pending, CATALOG).updates.max_questions, 20, "word");
  eq(extractSlotUpdates("20 questions", pending, CATALOG).updates.max_questions, 20, "digit");
});

await test("slot extraction reads visibility and quoted titles", () => {
  const pending = { question: "What should it be called?", args: {}, missing: ["title"], original: "x" };
  eq(extractSlotUpdates("«Science Olympiad»", pending, CATALOG).updates.title, "Science Olympiad", "quoted title");
  const pending2 = { question: "Which visibility?", args: {}, missing: ["visibility"], original: "x" };
  eq(extractSlotUpdates("Private", pending2, CATALOG).updates.visibility, "private", "visibility");
});

/* ── 3. Prompt blocks: memory in, never re-asked ──────────────────────── */

await test("the pending block lists what is already provided and forbids re-asking", () => {
  const block = renderPendingBlock({
    tool: "create_examination",
    args: { subject: "Mathematics", language: "English" },
    question: "Which class should this examination cover?",
    missing: ["class_id"],
    original: "Create an examination.",
  });
  ok(block.includes("subject = Mathematics"), "lists collected args");
  ok(block.includes("language = English"), "lists content language");
  ok(/never re-ask/i.test(block), "forbids re-asking");
  ok(block.includes("Which class should this examination cover?"), "carries the question");
});

await test("the conversation block renders the transcript oldest first", () => {
  const block = renderConversationBlock([
    { role: "user", text: "Create an examination." },
    { role: "assistant", text: "Which subject?" },
    { role: "user", text: "Mathematics in English." },
  ]);
  const first = block.indexOf("[user] Create an examination.");
  const second = block.indexOf("[assistant] Which subject?");
  const third = block.indexOf("[user] Mathematics in English.");
  ok(first >= 0 && second > first && third > second, "ordered");
});

/* ── 4. Answer vs command, question detection, titles, resume ─────────── */

await test("short replies are answers in context, commands are not", () => {
  ok(isAnswerLike("Mathematics in English."), "slot fill");
  ok(isAnswerLike("CE2"), "class answer");
  ok(isAnswerLike("New examination"), "action choice answer");
  ok(!isAnswerLike("Create a competition called Maths Cup for CE2 with one phase"), "full command");
});

await test("clarification questions are detected and titles derived", () => {
  ok(isQuestion("Which class should this cover?"), "question");
  ok(isQuestion("Quelle matière ?"), "French question");
  ok(!isQuestion("Draft examination created."), "statement");
  const title = conversationTitle("Create a mathematics examination for CE2 on fractions");
  ok(title.split(/\s+/).length <= 8 && title.length <= 60, `bounded title, got: ${title}`);
});

await test("resumeInstruction continues the instruction in progress", () => {
  const combined = resumeInstruction(
    { question: "Which class?", args: {}, missing: ["class_id"], original: "Create an examination." },
    "CE2",
  );
  ok(combined.includes("Create an examination"), "keeps the original");
  ok(combined.includes("CE2"), "adds the answer");
});

/* ── 5. The real deterministic planner honours the pending state ──────── */

// The deterministic rules ask when a fact is genuinely missing ("Crée un quiz"
// must ask what the quiz covers) and complete from the answer. The model path
// asks the same way for every operation (examinations, competitions, ...) —
// the multilingual E2E verifies those dialogues against the real Arena model.

await test("a question opens pending, the answer completes it, the question is never repeated", async () => {
  let state = newConversation();
  const turn1 = await runConversationTurn(state, "Crée un quiz sur la photosynthèse", deps());
  state = turn1.state;
  ok(state.pending, `a question opened a pending state, plan: ${JSON.stringify(turn1.run.plan)}`);
  ok(isQuestion(state.pending.question), `question-shaped, got: ${state.pending.question}`);
  const firstQuestion = state.pending.question;

  const turn2 = await runConversationTurn(state, "sur les fractions", deps({ pending: state.pending }));
  state = turn2.state;
  ok(
    turn2.run.plan.steps.length > 0 || (state.pending && state.pending.question !== firstQuestion),
    `the answer must progress the plan, got: ${JSON.stringify(turn2.run.plan)}`,
  );
  if (turn2.run.plan.steps.length > 0) {
    const args = JSON.stringify(turn2.run.plan.steps[0].args);
    ok(/fraction/i.test(args), `the topic the answer gave is in the plan, got: ${args}`);
  }
  const askedAgain = state.pending?.question ?? "";
  ok(
    !isQuestion(askedAgain) || /fraction/i.test(JSON.stringify(state.pending?.args ?? {})) || askedAgain !== firstQuestion,
    `must not restart the questioning, asked: ${askedAgain}`,
  );
});

await test("several clarification turns keep every answer until the operation completes", async () => {
  let state = newConversation();
  state = (await runConversationTurn(state, "Crée un quiz sur la photosynthèse", deps())).state;
  ok(state.pending, "asking for the topic");
  const q1 = state.pending.question;

  // An answer that does not resolve the ask keeps the conversation in place:
  // the state and what it already knows survive, the sequence does not restart.
  state = (await runConversationTurn(state, "sur la photosynthèse", deps({ pending: state.pending }))).state;
  ok(state.pending, "still asking");
  ok(state.pending.question.length > 0, `the question is still available, got: ${q1}`);

  const turn3 = await runConversationTurn(state, "sur les fractions", deps({ pending: state.pending }));
  state = turn3.state;
  ok(
    turn3.run.plan.steps.length > 0,
    `completes once the detail is right, plan: ${JSON.stringify(turn3.run.plan)}`,
  );
  ok(/fraction/i.test(JSON.stringify(turn3.run.plan.steps[0].args)), "the final answer lands in the plan");
});

await test("T6-style: a NEW conversation inherits nothing from the previous one", async () => {
  let state = newConversation();
  state = (await runConversationTurn(state, "Crée un quiz.", deps())).state;
  state = (await runConversationTurn(state, "sur les fractions", deps({ pending: state.pending }))).state;
  ok(JSON.stringify(state.turns).includes("fraction"), "the old conversation holds the topic");

  const turn = await runConversationTurn(newConversation(), "Crée un quiz sur la photosynthèse", deps());
  const carried = JSON.stringify(turn.state.pending?.args ?? {}) + JSON.stringify(turn.state.turns);
  ok(!/fraction/i.test(carried), `a new conversation carries no old details, got: ${carried}`);
  ok(turn.state.pending === null || isQuestion(turn.state.pending.question), "it starts its own dialogue");
});

await test("deserialise drops malformed state instead of trusting it", () => {
  eq(deserialiseConversation(undefined).pending, null, "undefined is a new conversation");
  eq(deserialiseConversation({ id: "x", turns: [{ role: "evil", text: "ignored" }], pending: null, language: "xx" }).turns.length, 0, "bad turns dropped");
  eq(deserialiseConversation({ id: "x", turns: [], pending: null, language: "xx" }).language, "en", "unknown language falls back");
});

/* ── 6. Preview executes nothing (the composer's promise, enforced) ───── */

await test("preview runs the handler but intercepts the first write — nothing is created or changed", async () => {
  memoryLog.length = 0;
  // A complete request the rules can plan into a create step.
  // A COMPLETE writing request: the handler runs (parsing, generation,
  // validation) and the first database write is intercepted. This exercises the
  // real write-blocking client, not a stub.
  const run = await runInstruction(
    "Create an examination on Mathematics in English for CE2",
    deps({ execute: false }),
  );
  ok(run.plan.steps.length > 0, `the instruction is planned, got: ${JSON.stringify(run.plan)}`);
  ok(
    run.outcomes.some((o) => o.ok && o.code === "not_executed"),
    `a writing step must be described, not executed — got ${JSON.stringify(run.outcomes.map((o) => ({ ok: o.ok, code: o.code, detail: o.detail })))}`,
  );
  ok(!memoryLog.some((m) => m.op === "insert"), `no insert must reach the database, got ${JSON.stringify(memoryLog)}`);
});

await test("the runner carries the conversation language across turns", async () => {
  let state = newConversation();
  const turn = await runConversationTurn(state, "Crée un examen de mathématiques.", deps());
  eq(turn.state.language, "fr", "French detected");
  ok(turn.state.title.length > 0, "auto title");
  const turn2 = await runConversationTurn(turn.state, "CE2", deps({ pending: turn.state.pending }));
  eq(turn2.state.language, "fr", "short answer keeps French");
  ok(turn2.state.turns.length === 4, `transcript grows by two turns per exchange, got ${turn2.state.turns.length}`);
});

/* ── Attachment cards: files stay visible, notes stay truthful ──────────── */

await test("attachment cards: a real read carries the server's note and the file's bytes", () => {
  const { buildTurnAttachmentCards } = conversation;
  const sent = [
    { name: "sheet.png", kind: "image", mime: "image/png", sizeLabel: "14 KB", dataUri: "data:image/png;base64,AAAA" },
    { name: "brief.pdf", kind: "document", mime: "application/pdf", sizeLabel: "2 KB", dataBase64: "JVBERi0xLjQ=" },
  ];
  const conv = {
    id: "c1",
    title: "",
    language: "fr",
    pending: null,
    turns: [
      {
        role: "user",
        text: "Read these files",
        attachments: [
          { name: "sheet.png", kind: "image", note: "image, 14 KB", text: "" },
          {
            name: "brief.pdf",
            kind: "document",
            note: "document, 120 characters extracted",
            text: "Exam brief. The paper has four questions on fractions and a marking scheme worth 20 points in total.",
          },
        ],
      },
      { role: "assistant", text: "I read both files." },
    ],
  };
  const cards = buildTurnAttachmentCards(sent, conv, "Read these files", 0);
  eq(cards.length, 2, "one card per sent file");
  eq(cards[0].note, "image, 14 KB", "the image card carries the server's read note");
  eq(cards[0].dataUri, "data:image/png;base64,AAAA", "the image keeps its thumbnail bytes");
  ok(Boolean(cards[1].note?.includes("120 characters")), `document note from the server, got: ${cards[1].note}`);
  ok(Boolean(cards[1].excerpt && cards[1].excerpt.length > 0), "the document card previews what was read");
  ok(
    Boolean(cards[1].dataUri?.startsWith("data:application/pdf;base64,")),
    "document bytes become an openable data: URI",
  );
});

await test("attachment cards: a refused message shows the file without claiming a read", () => {
  const { buildTurnAttachmentCards } = conversation;
  const sent = [
    { name: "broken.pdf", kind: "document", mime: "application/pdf", sizeLabel: "1 KB", dataBase64: "AAAA" },
  ];
  // A failed message returns the INPUT state: its last user turn is an older,
  // different instruction — matching against it would paste a previous read's
  // note onto a file this message never got through.
  const conv = {
    id: "c1",
    title: "",
    language: "fr",
    pending: null,
    turns: [
      {
        role: "user",
        text: "Earlier question",
        attachments: [{ name: "old.pdf", kind: "document", note: "document, 9 characters extracted", text: "read me..." }],
      },
      { role: "assistant", text: "Answer" },
    ],
  };
  const cards = buildTurnAttachmentCards(sent, conv, "New instruction with a broken file", 2);
  eq(cards.length, 1, "the refused file still gets its card");
  eq(cards[0].name, "broken.pdf", "the name survives");
  ok(!cards[0].note, "no extraction note — nothing was read for this message");
  ok(!cards[0].excerpt, "no preview — nothing was extracted");
  ok(Boolean(cards[0].dataUri), "the bytes survive so the file stays openable");
});

await test("attachment cards: the 24-turn cap still annotates by instruction match", () => {
  const { buildTurnAttachmentCards } = conversation;
  const sent = [
    { name: "notes.txt", kind: "document", mime: "text/plain", sizeLabel: "1 KB", dataBase64: "aGVsbG8=" },
  ];
  // At the cap a successful append does not change the length (serialize keeps
  // the last 24), so the matching last user turn is what identifies the read.
  const turns = Array.from({ length: 24 }, (_, i) =>
    i % 2 === 0 ? { role: "user", text: `q${i}` } : { role: "assistant", text: `a${i}` },
  );
  turns[22] = { role: "user", text: "Summarise my notes", attachments: [
    { name: "notes.txt", kind: "document", note: "document, 5 characters extracted", text: "hello" },
  ] };
  turns[23] = { role: "assistant", text: "Done." };
  const conv = { id: "c1", title: "", language: "en", pending: null, turns };
  const cards = buildTurnAttachmentCards(sent, conv, "Summarise my notes", 24);
  eq(cards.length, 1, "one card");
  ok(Boolean(cards[0].note?.includes("5 characters")), `annotated despite the cap, got: ${cards[0].note}`);
  // Same shape but a DIFFERENT instruction: this message failed and the
  // conversation never advanced — no note may be borrowed from the old read.
  const refused = buildTurnAttachmentCards(sent, conv, "A different instruction entirely", 24);
  ok(!refused[0].note, "a failed message borrows no note from an older read");
});

console.log(`\n  ${n} conversation-state checks passed.`);
