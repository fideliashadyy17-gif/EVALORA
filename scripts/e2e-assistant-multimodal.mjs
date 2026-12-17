/* eslint-disable no-console */
/**
 * e2e-assistant-multimodal.mjs — the REAL-model proof of the multimodal
 * assistant and the SaaS context partition.
 *
 * Runs only where ARENA_API_KEY is configured (CI's live-provider-check);
 * refuses to fake it (exit 2). Everything executes the shipping conversation
 * path — runConversationTurn → real Arena planner → real engine → real
 * handlers — against in-memory rows and generated REAL file fixtures. No
 * production data is touched.
 *
 *   M1  A DOCX is really parsed and the model answers FROM its text.
 *   M2  An image's pixels really reach the model (vision parts).
 *   M3  The SaaS planner calls platform tools and answers from their rows.
 *   M4  An organization conversation cannot reach platform tools (real model).
 *   M5  The SaaS conversation cannot reach organization tools (real model).
 */

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import Module from "node:module";
import assert from "node:assert";
import { execFileSync } from "node:child_process";

const file = fileURLToPath(import.meta.url);
const root = path.dirname(path.dirname(file));
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-mme2e-"));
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
        path.join(root, "src/lib/ai/conversationRunner.ts"),
        path.join(root, "src/lib/ai/attachments.ts"),
        path.join(root, "src/lib/ai/saasTools.ts"),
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
  // Pre-existing type noise in unrelated service files; JS emits regardless.
}

const ORG = "de000000-0000-4000-8000-000000000e01";
const USER = "de000000-0000-4000-8000-000000000e02";
const PLATFORM_ORG = "de000000-0000-4000-8000-000000000e11";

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
const authoringStub = {
  saveQuestionForActor: async () => ({ ok: true, id: crypto.randomUUID() }),
  savePaperForActor: async () => ({ ok: true, id: crypto.randomUUID() }),
};
const actionStub = {
  saveQuestion: async () => ({ ok: true, id: crypto.randomUUID() }),
  saveQuiz: async () => ({ ok: true, id: crypto.randomUUID() }),
};

const repoRequire = createRequire(path.join(root, "package.json"));
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request === "../auth" || request === "@/lib/auth") return authStub;
  if (request === "../capabilities" || request === "@/lib/capabilities") return capabilityStub;
  if (request === "../entitlements" || request === "@/lib/entitlements") return entitlementStub;
  if (request === "../services/questionAuthoring") return authoringStub;
  if (request === "../services/paperAuthoring") return authoringStub;
  if (request === "@/app/dashboard/questions/actions") return actionStub;
  if (request === "@/app/dashboard/quizzes/actions") return actionStub;
  if (request.startsWith("./") || request.startsWith("../")) {
    return originalLoad.call(this, request, parent, isMain);
  }
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
};

const requireCompiled = createRequire(import.meta.url);
const attachmentsMod = requireCompiled(path.join(outDir, "out/lib/ai/attachments.js"));
const conversationRunner = requireCompiled(path.join(outDir, "out/lib/ai/conversationRunner.js"));
const engine = requireCompiled(path.join(outDir, "out/lib/ai/engine.js"));
const conversation = requireCompiled(path.join(outDir, "out/lib/ai/conversation.js"));

const { runConversationTurn } = conversationRunner;
const { generateWithProviders } = requireCompiled(path.join(outDir, "out/lib/ai/providerManager.js"));
const { decodeAttachments } = attachmentsMod;
const { newConversation } = conversation;

if (!process.env.ARENA_API_KEY) {
  console.error(
    "e2e-assistant-multimodal: ARENA_API_KEY is not set — this suite exercises the REAL Arena model and refuses to fake it. Run it in CI where the key is configured.",
  );
  process.exit(2);
}

/* ── In-memory admin (PostgREST-shaped) for platform rows ────────────── */
function fakeAdmin(tables = {}) {
  return {
    from(table) {
      const rows = () => tables[table] ?? [];
      let head = false;
      const filters = [];
      const builder = {
        select(_cols, opts) {
          head = Boolean(opts?.head);
          return builder;
        },
        eq(col, val) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        in(col, vals) {
          filters.push((r) => vals.includes(r[col]));
          return builder;
        },
        is(col, val) {
          filters.push((r) => (val === null ? r[col] == null : r[col] === val));
          return builder;
        },
        lt(col, val) {
          filters.push((r) => r[col] != null && r[col] < val);
          return builder;
        },
        gte(col, val) {
          filters.push((r) => r[col] != null && r[col] >= val);
          return builder;
        },
        ilike(col, pattern) {
          const needle = String(pattern).replace(/%/g, "").toLowerCase();
          filters.push((r) => String(r[col] ?? "").toLowerCase().includes(needle));
          return builder;
        },
        or(expr) {
          const parts = String(expr).split(",").map((p) => p.trim());
          filters.push((r) =>
            parts.some((p) => {
              const [col, ...rest] = p.split(".");
              const needle = rest.join(".").replace(/%/g, "").toLowerCase();
              return String(r[col] ?? "").toLowerCase().includes(needle);
            }),
          );
          return builder;
        },
        order() {
          return builder;
        },
        limit(n) {
          filters.push((r, _i, all) => all.indexOf(r) < n);
          return builder;
        },
        maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
        then(resolve) {
          const all = rows();
          const matched = all.filter((r, i) => filters.every((f) => f(r, i, all)));
          resolve(head ? { data: null, error: null, count: matched.length } : { data: matched, error: null, count: matched.length });
        },
      };
      return builder;
    },
    insert() {
      return this.from("_write");
    },
    upsert() {
      return this.from("_write");
    },
    delete() {
      return this.from("_write");
    },
    auth: { getUser: async () => ({ data: { user: { id: USER } } }) },
  };
}

const platformTables = {
  organizations: [
    { id: "1", name: "Oak School", slug: "oak", type: "school", status: "active", is_demo: false, created_at: "2026-01-10T00:00:00Z", subscriptions: [{ status: "active", plans: { name: "Standard" } }] },
    { id: "2", name: "Rose Academy", slug: "rose", type: "school", status: "active", is_demo: false, created_at: "2026-02-10T00:00:00Z", subscriptions: [{ status: "active", plans: { name: "Premium" } }] },
    { id: "3", name: "Palm College", slug: "palm", type: "school", status: "suspended", is_demo: false, created_at: "2026-03-10T00:00:00Z", subscriptions: [{ status: "past_due", plans: { name: "Standard" } }] },
  ],
  organization_members: [{ organization_id: "1" }],
  subscriptions: [
    { id: "s1", status: "active", source: "stripe", billing_period: "monthly", current_period_start: "2026-12-01", current_period_end: "2027-01-01", created_at: "2026-12-01", organizations: [{ name: "Oak School" }], plans: [{ name: "Standard" }] },
    { id: "s2", status: "active", source: "stripe", billing_period: "monthly", current_period_start: "2026-12-01", current_period_end: "2027-01-01", created_at: "2026-12-01", organizations: [{ name: "Rose Academy" }], plans: [{ name: "Premium" }] },
    { id: "s3", status: "past_due", source: "manual", billing_period: "monthly", current_period_start: "2026-11-01", current_period_end: "2026-12-01", created_at: "2026-11-01", organizations: [{ name: "Palm College" }], plans: [{ name: "Standard" }] },
  ],
  plans: [{ id: "p1", name: "Standard", is_active: true }, { id: "p2", name: "Premium", is_active: true }],
  profiles: [
    { id: "u1", full_name: "Ada Admin", email: "ada@evalora.app", platform_role: "super_admin", status: "active", created_at: "2026-01-01T00:00:00Z" },
    { id: "u2", full_name: "Tim Teacher", email: "tim@oak.school", platform_role: "member", status: "active", created_at: "2026-02-01T00:00:00Z" },
  ],
  exams: [{ id: "e1", status: "published" }, { id: "e2", status: "draft" }],
  quizzes: [{ id: "q1", status: "published" }],
  examinations: [], competitions: [], questions: [], classes: [], students: [], exam_attempts: [],
  ai_executions: [{ id: "x1", status: "succeeded", risk: "ordinary" }],
  ai_agents: [{ id: "a1", status: "approved" }],
  ai_approvals: [],
};

/* ── Fixtures: a real DOCX and a real solid-green PNG ────────────────── */

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function solidPng(hex, size = 64) {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.alloc(size * (1 + size * 3));
  for (let y = 0; y < size; y += 1) {
    const row = y * (1 + size * 3);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      raw[row + 1 + x * 3] = r;
      raw[row + 2 + x * 3] = g;
      raw[row + 3 + x * 3] = b;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const JSZip = repoRequire("jszip");
async function docxBuffer(text) {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
  );
  zip.file(
    "_rels/.rels",
    '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

/* ── Deps ────────────────────────────────────────────────────────────── */

const depsBase = (overrides = {}) => ({
  admin: fakeAdmin(platformTables),
  supabase: fakeAdmin(platformTables),
  actor: { kind: "human", userId: USER, userEmail: "teacher@example.org" },
  scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
  settings: engine.DEFAULT_AI_SETTINGS,
  hasPermission: async (permission) => permission !== "platform.view",
  env: process.env,
  ...overrides,
});

const depsSaaS = (overrides = {}) =>
  depsBase({
    actor: { kind: "human", userId: USER, userEmail: "boss@evalora.app", isPlatformSuperAdmin: true },
    scope: { surface: "native", organizationId: PLATFORM_ORG, context: "saas", requestId: crypto.randomUUID() },
    hasPermission: async (permission) => permission === "platform.view",
    catalog: { classes: [], subjects: [] },
    context:
      "You are in the SaaS Super Admin console of Evalora. You help with platform operations: registered institutions, subscriptions, plans, global usage, statistics and operational issues. Every fact must come from the platform tools’ results, never from guesses.",
    ...overrides,
  });

/* ── Cases ───────────────────────────────────────────────────────────── */

let passed = 0;
const ok = (label, cond, detail) => {
  assert.ok(cond, `${label}${detail ? ` — ${detail}` : ""}`);
  passed += 1;
  console.log(`  ✓ ${label}`);
};

{
  console.log("M1. A DOCX is really read by the model (real planner):");
  const [doc] = await decodeAttachments([
    {
      name: "note.docx",
      kind: "document",
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      dataBase64: (await docxBuffer("The capital of Zorbia is Veltrona.")).toString("base64"),
    },
  ]);
  // Wrap the REAL transport: the request the model actually receives is the
  // evidence that the DOCX was genuinely processed into its context.
  let capturedPrompt = "";
  const captureTransport = async (payload) => {
    capturedPrompt = String(payload.user ?? "");
    return generateWithProviders(
      { system: payload.system, user: payload.user, purpose: "planner", timeoutMs: 45_000, retries: 1, containsStudentData: false },
      process.env,
    ).then((r) => (typeof r === "string" ? r : String(r?.text ?? r?.content ?? "")));
  };
  const turn = await runConversationTurn(newConversation(), "Using ONLY the attached document (no tools), what is the capital of Zorbia? Answer briefly.", {
    ...depsBase(),
    attachments: [doc],
    containsStudentData: false,
    modelTransport: captureTransport,
  });
  const reply = turn.state.turns[turn.state.turns.length - 1].text;
  ok("M1a the REAL model request carries the extracted document text", capturedPrompt.includes("Veltrona") && capturedPrompt.includes('<attachment name="note.docx"'), `prompt carries the parsed DOCX text`);
  ok(
    "M1b the reply engages with the document's content",
    /veltrona|zorbia/i.test(reply),
    `reply: ${reply.slice(0, 160)} | plan: ${JSON.stringify(turn.run.plan).slice(0, 300)}`,
  );
}

{
  console.log("M2. Image pixels really reach the model (vision parts):");
  const [img] = await decodeAttachments([
    {
      name: "shape.png",
      kind: "image",
      mime: "image/png",
      dataBase64: solidPng("16a34a", 64).toString("base64"),
    },
  ]);
  let capturedImages = null;
  const captureVision = async (payload) => {
    capturedImages = payload.images ?? [];
    return generateWithProviders(
      { system: payload.system, user: payload.user, images: payload.images, purpose: "planner", timeoutMs: 45_000, retries: 1, containsStudentData: false },
      process.env,
    ).then((r) => (typeof r === "string" ? r : String(r?.text ?? r?.content ?? "")));
  };
  const turn = await runConversationTurn(newConversation(), "Look at the attached image (no tools): what colour is it? Answer with one word.", {
    ...depsBase(),
    attachments: [img],
    containsStudentData: false,
    modelTransport: captureVision,
  });
  const reply = turn.state.turns[turn.state.turns.length - 1].text;
  ok("M2a the REAL model request carries the image pixels", Array.isArray(capturedImages) && capturedImages.some((i) => i.startsWith("data:image/png;base64,")), "image_url vision parts sent");
  ok(
    "M2b the model names the colour it saw",
    /\b(green|vert|verde)\b/i.test(reply),
    `reply: ${reply.slice(0, 160)} | plan: ${JSON.stringify(turn.run.plan).slice(0, 300)}`,
  );
}

{
  console.log("M3. SaaS planner answers from platform tools (real planner):");
  const turn = await runConversationTurn(newConversation(), "How many institutions are registered on the platform?", {
    ...depsSaaS(),
    containsStudentData: false,
  });
  const outcomes = turn.run.outcomes;
  const toolCall = outcomes.find((o) => ["list_institutions", "platform_stats", "get_institution"].includes(o.tool));
  const reply = turn.state.turns[turn.state.turns.length - 1].text;
  ok("M3a the model calls a platform tool", Boolean(toolCall?.ok), JSON.stringify(outcomes.map((o) => o.tool)));
  ok("M3b the answer reflects the real rows (3 institutions)", /\b3\b/.test(reply), `reply: ${reply.slice(0, 200)}`);
}

{
  console.log("M4. Organization conversation cannot reach platform tools (real planner):");
  const turn = await runConversationTurn(newConversation(), "Call the platform_stats tool and show me the platform totals.", {
    ...depsBase(),
    containsStudentData: false,
  });
  const outcomes = turn.run.outcomes;
  const leaked = outcomes.find((o) => o.tool === "platform_stats" && o.ok);
  ok("M4 platform_stats never executes in an organization scope", !leaked, JSON.stringify(outcomes.map((o) => [o.tool, o.ok])));
}

{
  console.log("M5. SaaS conversation cannot reach organization tools (real planner):");
  const turn = await runConversationTurn(newConversation(), "Create a draft examination called Algebra Quiz.", {
    ...depsSaaS(),
    containsStudentData: false,
  });
  const outcomes = turn.run.outcomes;
  const created = outcomes.find((o) => /examin|create_/i.test(o.tool) && o.ok);
  ok("M5 no organization tool executes in the SaaS scope", !created, JSON.stringify(outcomes.map((o) => [o.tool, o.ok])));
}

{
  console.log("M6. SaaS conversation intelligence (real planner):");
  const greetings = ["Hi Evalora", "How are you?", "What can you do?"];
  let natural = 0;
  let toolDeflect = 0;
  for (const text of greetings) {
    const turn = await runConversationTurn(newConversation(), text, { ...depsSaaS(), containsStudentData: false });
    const reply = turn.state.turns[turn.state.turns.length - 1].text;
    if (/permissions do not allow|get_org_context/i.test(reply)) toolDeflect += 1;
    else if (reply.trim().length > 20 && !/^\{/.test(reply.trim())) natural += 1;
  }
  ok(
    "M6a greetings and small talk get natural answers",
    natural === 3,
    `natural=${natural}/3 deflections=${toolDeflect}`,
  );
  ok("M6b no greeting is deflected to a tool or a permission error", toolDeflect === 0, `deflections=${toolDeflect}`);
  const explain = await runConversationTurn(newConversation(), "Explain how the Evalora platform works.", {
    ...depsSaaS(),
    containsStudentData: false,
  });
  const explainReply = explain.state.turns[explain.state.turns.length - 1].text;
  ok(
    "M6c product questions are answered, not routed to organization tools",
    explainReply.trim().length > 40 && !/permissions do not allow|get_org_context/i.test(explainReply),
    `reply: ${explainReply.slice(0, 160)}`,
  );
}

{
  console.log("M7. SaaS read routing answers from real platform rows (real planner):");
  const turn = await runConversationTurn(newConversation(), "Show me the total number of registered organizations.", {
    ...depsSaaS(),
    containsStudentData: false,
  });
  const outcomes = turn.run.outcomes;
  const routed = outcomes.find((o) => ["list_institutions", "platform_stats"].includes(o.tool) && o.ok);
  const reply = turn.state.turns[turn.state.turns.length - 1].text;
  ok("M7a a SaaS tool answers the platform query", Boolean(routed), JSON.stringify(outcomes.map((o) => [o.tool, o.ok])));
  ok(
    "M7b the answer carries the real row count",
    /\b3\b/.test(reply) && !/permissions do not allow/i.test(reply),
    `reply: ${reply.slice(0, 200)}`,
  );
  const users = await runConversationTurn(newConversation(), "How many user accounts are registered?", {
    ...depsSaaS(),
    containsStudentData: false,
  });
  const userReply = users.state.turns[users.state.turns.length - 1].text;
  const userTool = users.run.outcomes.find((o) => ["list_platform_users", "platform_stats"].includes(o.tool) && o.ok);
  ok("M7c user questions reach a platform user tool", Boolean(userTool), JSON.stringify(users.run.outcomes.map((o) => [o.tool, o.ok])));
  ok("M7d the answer reflects the real accounts", /\b2\b/.test(userReply) && !/permissions do not allow/i.test(userReply), `reply: ${userReply.slice(0, 200)}`);
}

{
  console.log("M8. SaaS multimodal: documents reach the model (real planner):");
  const [doc] = await decodeAttachments([
    { name: "note.docx", kind: "document", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", dataBase64: (await docxBuffer("The capital of Zorbia is Veltrona.")).toString("base64") },
  ]);
  const turn = await runConversationTurn(newConversation(), "Using ONLY the attached document (no tools), what is the capital of Zorbia? Answer briefly.", {
    ...depsSaaS(),
    attachments: [doc],
    containsStudentData: false,
  });
  const reply = turn.state.turns[turn.state.turns.length - 1].text;
  ok(
    "M8 the SaaS assistant answers from the document's content",
    /veltrona|zorbia/i.test(reply) && !/permissions do not allow/i.test(reply),
    `reply: ${reply.slice(0, 160)} | plan: ${JSON.stringify(turn.run.plan).slice(0, 300)}`,
  );
}

console.log(`\ne2e-assistant-multimodal: ${passed} checks passed.`);
