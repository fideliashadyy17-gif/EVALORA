// ══════════════════════════════════════════════════════════════════════════
// Cycle 11 — server execution lifecycle & document pipeline completion.
//
// Production postmortem 2026-12-22 (evidence/cycle10-postmortem): both
// assistant server actions run in a Vercel function capped at ~300 s; a
// full-window authoring run was killed before verification/render/QC/storage
// — journal stuck at `started`, generic "could not reach the assistant"
// error, no execution id. This suite proves the targeted correction:
//   - the whole-turn deadline (executionBudget.ts) and its per-call clamps
//     (timeout = min(configured, safe remaining incl. retry/backoff));
//   - phase gates: no new stage starts without safe time left;
//   - TARGETED correction: only reviewer-attributed sections are re-authored,
//     everything else is preserved byte-for-byte; final verification + full
//     QC still run (never bypassed);
//   - lifecycle: stale `started` rows are repaired truthfully; the journal
//     id is published on the progress row as soon as it exists; a deadline
//     failure ends as a real failed turn, nothing saved;
//   - both routes declare the same maxDuration; SaaS + Organization E2E and
//     tenant isolation stay green (the cycle-10 cases run inside this file).
// ══════════════════════════════════════════════════════════════════════════
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// ── Compile the REAL engine + pipeline + route with the project tsconfig ──
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-cycle10-"));
writeFileSync(
  path.join(outDir, "tsconfig.json"),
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
        path.join(root, "src/lib/ai/engine.ts"),
        path.join(root, "src/lib/ai/tools.ts"),
        path.join(root, "src/lib/ai/progress.ts"),
        path.join(root, "src/lib/ai/production"),
        path.join(root, "src/app/api/ai/deliverables"),
      ],
    },
    null,
    2,
  ),
);
try {
  execFileSync(process.execPath, [path.join(root, "node_modules/typescript/lib/tsc.js"), "-p", path.join(outDir, "tsconfig.json")], {
    stdio: "pipe",
    env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=6144" },
  });
} catch {
  // Pre-existing ".ts extension" import warnings still emit the JavaScript.
}

// ── Stateful fakes (same contract as the document-production suite) ───────
const ORG = "de000000-0000-4000-8000-000000000c01";
const PLATFORM_ORG = "b5d3df2e-d4fd-42c3-ab9a-d57ce4fde4fd";
const OTHER_ORG = "de000000-0000-4000-8000-000000000c02";
const USER = "de000000-0000-4000-8000-000000000c03";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const SUPER_ACTOR = { kind: "human", userId: USER, userEmail: "owner@example.org", isPlatformSuperAdmin: true };
const SCOPE = { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() };
const SAAS_SCOPE = { surface: "native", organizationId: PLATFORM_ORG, requestId: crypto.randomUUID(), context: "saas" };
const ENV = { ARENA_API_KEY: "sk-test-not-real" };

const matchFilter = (row, f) => {
  const a = row[f.col];
  if (f.op === "neq") return a !== f.val;
  if (f.op === "lt") return a != null && a < f.val;
  return a === f.val;
};

function makeFake() {
  const tables = new Map();
  const storage = new Map();
  const progressWrites = [];
  const rowsOf = (name) => {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name);
  };
  const builder = (table) => {
    const state = { table, op: "select", payload: null, mode: "rows", filters: [] };
    const b = {
      insert(p) { state.op = "insert"; state.payload = p; return b; },
      update(p) { state.op = "update"; state.payload = p; return b; },
      upsert(p) { state.op = "upsert"; state.payload = p; return b; },
      delete() { state.op = "delete"; return b; },
      select() { return b; },
      eq(col, val) { state.filters.push({ col, val, op: "eq" }); return b; },
      is(col, val) { state.filters.push({ col, val, op: "eq" }); return b; },
      neq(col, val) { state.filters.push({ col, val, op: "neq" }); return b; },
      lt(col, val) { state.filters.push({ col, val, op: "lt" }); return b; },
      contains() { return b; },
      ilike() { return b; },
      not() { return b; },
      gte() { return b; }, in() { return b; }, order() { return b; }, limit() { return b; },
      single() { state.mode = "single"; return b; },
      maybeSingle() { state.mode = "maybeSingle"; return b; },
      then(resolve, reject) {
        const run = () => {
          if (state.op === "upsert" || state.op === "insert") {
            const list = Array.isArray(state.payload) ? state.payload : [state.payload];
            const rows = rowsOf(state.table);
            const made = list.map((p) => {
              const i = p.id ? rows.findIndex((r) => r.id === p.id) : -1;
              if (i >= 0) {
                rows[i] = { ...rows[i], ...p };
                return rows[i];
              }
              const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...p };
              rows.push(row);
              return row;
            });
            if (state.table === "ai_execution_progress") progressWrites.push({ ...made[0] });
            const data = state.mode === "single" ? made[0] : made;
            return { data, error: null };
          }
          if (state.op === "update") {
            let matched = rowsOf(state.table);
            for (const f of state.filters) matched = matched.filter((r) => matchFilter(r, f));
            for (const row of matched) Object.assign(row, state.payload);
            return { data: matched, error: null };
          }
          let rows = rowsOf(state.table);
          for (const f of state.filters) rows = rows.filter((r) => matchFilter(r, f));
          const single = state.mode === "single" || state.mode === "maybeSingle";
          return { data: single ? rows[0] ?? null : rows, error: null };
        };
        return Promise.resolve(run()).then(resolve, reject);
      },
    };
    return b;
  };
  return {
    tables,
    storage,
    progressWrites,
    auth: { getUser: async () => ({ data: { user: { id: USER } } }) },
    from: builder,
    storage_api: {
      from: () => ({
        async upload(p, bytes) {
          if (storage.has(p)) return { data: null, error: { message: "already exists" } };
          storage.set(p, bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
          return { data: { path: p }, error: null };
        },
        async download(p) {
          const bytes = storage.get(p);
          if (!bytes) return { data: null, error: { message: "not found" } };
          return { data: { arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }, error: null };
        },
        async remove(paths) {
          for (const p of paths) storage.delete(p);
          return { data: [], error: null };
        },
      }),
    },
  };
}
const withStorage = (fake) => ({ ...fake, storage: fake.storage_api });
const shared = makeFake();
const admin = withStorage(shared);
const requestClient = withStorage(shared);

// ── Load the REAL modules through the shared seams ─────────────────────────
let routeSession = { user: { id: USER, email: "teacher@example.org" }, profile: { platform_role: "user" }, memberships: [{ organization_id: ORG }] };
let routeOrg = { id: ORG, status: "active" };

const repoRequire = createRequire(path.join(root, "package.json"));
const requireCompiled = createRequire(import.meta.url);
const originalLoad = Module._load;
const seams = {
  "../auth": { sessionContextForUser: async (_admin, userId, organizationId) => ({ userId, organizationId }) },
  "../services/questionAuthoring": { saveQuestionForActor: async () => ({ ok: true, id: crypto.randomUUID() }) },
  "../services/paperAuthoring": { savePaperForActor: async () => ({ ok: true, id: crypto.randomUUID() }) },
  "@/lib/auth": {
    getSessionContext: async () => routeSession,
    activeOrg: () => routeOrg,
    requireUser: async () => routeSession,
    requireSuperAdmin: async () => routeSession,
  },
  "@/lib/supabase/server": { createAdminClient: () => admin, createClient: async () => requestClient },
  "@/lib/operationalAccess": { canOperate: async () => true },
  "@/lib/ai/context": {
    loadOrganizationContext: async () => ({ classes: [], subjects: [], counts: { questions: 0, exams: 0 }, modules: [], notes: [] }),
    renderContextForModel: () => "",
  },
  "@/lib/admin": { audit: async () => undefined },
};
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (seams[request]) return seams[request];
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  else if (request.endsWith(".ts")) request = request.slice(0, -3) + ".js";
  if (request.startsWith(".") || request.startsWith("/") || request.startsWith("node:")) {
    return originalLoad.call(this, request, parent, isMain);
  }
  if (!request.startsWith("node:")) return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
  return originalLoad.apply(this, arguments);
};

const engine = requireCompiled(path.join(outDir, "out/lib/ai/engine.js"));
const tools = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));
const { executeTool } = engine;
const { getTool } = tools;
const { NextRequest } = repoRequire("next/server");
const route = requireCompiled(path.join(outDir, "out/app/api/ai/deliverables/[id]/route.js"));
const { terminalProgressFor, reconcileStaleExecutions } = requireCompiled(path.join(outDir, "out/lib/ai/progress.js"));
const { modelDocumentPlan, shouldAuthorInSections } = requireCompiled(path.join(outDir, "out/lib/ai/production/authoring.js"));
const { validateDocumentBytes, extractPdfText } = requireCompiled(path.join(outDir, "out/lib/ai/production/validate.js"));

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

/* ── The cycle-10 reference request (both environments) ──────────────────── */

const CALCULUS_BRIEF = [
  "Create a premium, classroom-ready study guide for AP Calculus AB and BC students on Continuity and Discontinuity.",
  "It must open with a clear distinction between the AB and BC scope of the topic (BC adds limits of sequences and series context but shares the continuity core),",
  "then develop continuity at a point with the formal limit definition, left-hand and right-hand continuity, continuity on open and closed intervals,",
  "the four named discontinuity types (removable, jump, infinite, oscillatory), piecewise functions with their continuity conditions,",
  "algebraic AND graphical examples, fully worked solutions showing every step, progressive exercises ordered by difficulty, and a complete answer key.",
  "Use correct mathematical notation with limits, fractions and piecewise definitions, keep one consistent terminology throughout,",
  "and make the guide long enough to serve as a revision handout for the whole unit — not a one-page summary. Professional cover, coherent section order.",
].join(" ");

const CALCULUS_OUTLINE = {
  title: "Calculus AB & BC — Continuity and Discontinuity",
  subtitle: "AP Calculus · study guide with worked solutions and exercises",
  cover: true,
  sections: [
    { heading: "Calculus AB and BC: Scope and Overlap", intent: "State exactly which continuity content is shared by AB and BC and what BC adds, so students know what to study.", numbering: "none" },
    { heading: "Continuity at a Point", intent: "Formal definition with the limit condition, one algebraic worked example and one counter-example where the limit fails.", numbering: "none" },
    { heading: "Left- and Right-Hand Continuity; Continuity on Intervals", intent: "One-sided limits, the three interval types (open, closed, half-open) and where continuity is checked at endpoints.", numbering: "none" },
    { heading: "Types of Discontinuities", intent: "Define removable, jump, infinite and oscillatory discontinuities with one algebraic example each and how to classify them from a graph.", numbering: "none" },
    { heading: "Piecewise Functions and Worked Solutions", intent: "Continuity conditions for piecewise functions, choosing the constant to make a function continuous, fully worked solutions.", numbering: "worked solutions numbered 1-3" },
    { heading: "Progressive Exercises and Answer Key", intent: "Five exercises ordered by increasing difficulty using limits, fractions and piecewise functions, then the complete answer key.", numbering: "exercises 1-5; answer key mirrors exercises 1-5" },
  ],
};

const CALCULUS_SECTIONS = [
  // 1 — AB/BC scope
  [
    { kind: "paragraph", text: "Continuity and discontinuity sit in the shared AB/BC core of AP Calculus: both courses require the limit definition of continuity at a point, one-sided behaviour, continuity on intervals, and the classification of discontinuities. Calculus BC covers the same continuity machinery and then places it inside the broader study of sequences and series, where convergence plays the role that continuity plays for real functions." },
    { kind: "bullets", items: ["Shared AB/BC core: limits, continuity at a point, one-sided limits, continuity on intervals, types of discontinuities.", "BC extension: continuity applied to sequences and series convergence tests.", "Both exams expect the definition, not just a visual judgement from a graph.", "Notation is identical in both courses: $\\lim_{x \\to c} f(x) = f(c)$ states continuity at $c$."] },
  ],
  // 2 — continuity at a point
  [
    { kind: "paragraph", text: "A function $f$ is continuous at a point $c$ when three conditions hold together: $f(c)$ is defined, $\\lim_{x \\to c} f(x)$ exists, and the limit equals the value $f(c)$. Break any one of the three and the function is discontinuous at that point." },
    { kind: "numbered", items: ["Check that $f(c)$ exists (the function is defined at $c$).", "Compute $\\lim_{x \\to c} f(x)$ from both sides; both one-sided limits must agree.", "Compare the limit with $f(c)$: continuity holds exactly when $\\lim_{x \\to c} f(x) = f(c)$."] },
    { kind: "paragraph", text: "Worked example: $f(x) = \\frac{x^2 - 9}{x - 3}$ is undefined at $x = 3$, yet $\\lim_{x \\to 3} f(x) = \\lim_{x \\to 3} (x + 3) = 6$ after factoring. The limit exists, so the only obstacle is the missing value: defining $f(3) = 6$ makes $f$ continuous at $3$ — a removable discontinuity." },
  ],
  // 3 — one-sided + intervals
  [
    { kind: "paragraph", text: "Left-hand and right-hand continuity isolate the two directions of approach: $f$ is left-hand continuous at $c$ when $\\lim_{x \\to c^-} f(x) = f(c)$, and right-hand continuous when $\\lim_{x \\to c^+} f(x) = f(c)$. Full continuity at an interior point requires both one-sided limits to exist, to be equal, and to match $f(c)$." },
    { kind: "table", rows: [["Interval type", "Continuity requirement"], ["Open $(a, b)$", "Continuous at every point $x$ with $a < x < b$"], ["Closed $[a, b]$", "Continuous on $(a, b)$, right-hand continuous at $a$, left-hand continuous at $b$"], ["Half-open $[a, b)$", "Continuous on $(a, b)$, right-hand continuous at $a$ only"]] },
    { kind: "numbered", items: ["Compute the interior behaviour on $(a, b)$.", "Test the left endpoint with a right-hand limit.", "Test the right endpoint with a left-hand limit."] },
  ],
  // 4 — discontinuity types
  [
    { kind: "paragraph", text: "Every discontinuity is classified by what fails in the three-condition test. The four named types cover all cases met in AP Calculus." },
    { kind: "table", rows: [["Type", "Signature", "Algebraic example"], ["Removable", "Limit exists but $\\ne f(c)$ or $f(c)$ undefined", "$\\frac{x^2 - 9}{x - 3}$ at $x = 3$"], ["Jump", "Left and right limits exist but differ", "floor-type piecewise at an integer"], ["Infinite", "A one-sided limit is unbounded", "$\\frac{1}{x}$ at $x = 0$"], ["Oscillatory", "Limit never settles (infinitely many oscillations)", "$\\sin(\\frac{1}{x})$ at $x = 0$"]] },
    { kind: "bullets", items: ["From a graph: a hole or a lifted point is removable; a step is a jump; a vertical asymptote is infinite; dense wiggles near a point are oscillatory.", "A function is continuous on an interval exactly when it has no discontinuity of any kind inside that interval."] },
  ],
  // 5 — piecewise + worked solutions
  [
    { kind: "paragraph", text: "Piecewise functions are continuous only if the pieces agree at every joining point: the left-hand limit, the right-hand limit and the defined value must all be equal at the boundary. The worked solutions below show the full three-condition check each time." },
    { kind: "table", rows: [["Piece", "Domain"], ["$f(x) = x + 1$", "$x < 2$"], ["$f(x) = k - x$", "$x \\ge 2$"]] },
    { kind: "numbered", items: ["Solution 1 — find $k$ so the table's function is continuous at $x = 2$: left limit $2 + 1 = 3$, right limit $k - 2$, value $k - 2$; set $k - 2 = 3$ so $k = 5$.", "Solution 2 — classify the discontinuity of $g(x) = \\frac{x^2 - 4}{x - 2}$ at $x = 2$: the limit is $4$, $g(2)$ is undefined, the limit exists — removable, and $g(2) = 4$ repairs it.", "Solution 3 — continuity of $h(x) = \\frac{1}{x}$ on $[-1, 1]$: the interior fails at $x = 0$ (infinite discontinuity), so $h$ is continuous only on $[-1, 0)$ and $(0, 1]$."] },
  ],
  // 6 — exercises + answer key
  [
    { kind: "paragraph", text: "Exercises in order of increasing difficulty. Show the three-condition check for every continuity question; answers are in the key below." },
    { kind: "numbered", items: ["State whether $f(x) = \\frac{x}{x + 1}$ is continuous at $x = 0$, and justify with the limit.", "Find $\\lim_{x \\to 2} \\frac{x^2 - 4}{x - 2}$ and name the discontinuity type of the original function at $x = 2$.", "Choose $k$ so that the piecewise function $f(x) = x + 1$ for $x < 2$ and $f(x) = k - x$ for $x \\ge 2$ is continuous everywhere.", "Explain why $\\sin(\\frac{1}{x})$ has an oscillatory discontinuity at $x = 0$, while $x \\sin(\\frac{1}{x})$ (with value $0$ at the origin) is continuous there.", "A function is right-hand continuous at $a$ and left-hand continuous at $b$, and continuous on $(a, b)$. Is it continuous on $[a, b]$? Justify from the interval definitions."] },
    { kind: "paragraph", text: "Answer Key:" },
    { kind: "numbered", items: ["Yes — $f(0) = 0$ and $\\lim_{x \\to 0} \\frac{x}{x+1} = 0 = f(0)$, so all three conditions hold.", "The limit is $4$; the original function has a removable discontinuity at $x = 2$ because $f(2)$ is undefined while the limit exists.", "$k = 5$ (left limit $3$, right value $k - 2$; both equal when $k = 5$).", "The limit of $\\sin(1/x)$ oscillates between $-1$ and $1$ forever near $0$, so no limit exists; the product is squeezed by $|x \\sin(1/x)| \\le |x| \\to 0$, so the repaired function is continuous.", "Yes — the two endpoint one-sided conditions are exactly the closed-interval requirements, and $(a, b)$ covers the interior."] },
  ],
];

/** Prompt-sniffing transport: outline → sections → verification, call-counted. */
function calculusTransport({ failVerifyOnce = false, attributedIssue = null, delayMs = 0 } = {}) {
  const calls = [];
  const counts = { outline: 0, section: 0, verify: 0, single: 0 };
  const sectionIndices = [];
  let verifyFixed = false;
  const transport = async (init) => {
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    calls.push(init);
    const sys = init.system ?? "";
    if (sys.includes("senior content reviewer")) {
      counts.verify += 1;
      if ((failVerifyOnce || attributedIssue) && !verifyFixed) {
        verifyFixed = true;
        return attributedIssue
          ? JSON.stringify({ ok: false, issues: [attributedIssue] })
          : JSON.stringify({ ok: false, issues: ["Every answer-key entry must name the exercise it answers."] });
      }
      return JSON.stringify({ ok: true, issues: [] });
    }
    if (sys.includes("OUTLINE stage")) {
      counts.outline += 1;
      return JSON.stringify(CALCULUS_OUTLINE);
    }
    if (sys.includes("EXACTLY ONE section")) {
      counts.section += 1;
      const match = (init.user ?? "").match(/YOUR SECTION \((\d+) of (\d+)\)/);
      const index = Number(match?.[1] ?? 1);
      sectionIndices.push(index);
      ok(index >= 1 && index <= CALCULUS_SECTIONS.length, `section index ${index}`);
      return JSON.stringify({ blocks: CALCULUS_SECTIONS[index - 1] });
    }
    counts.single += 1;
    throw new Error("unexpected single-shot authoring call in the sectional flow");
  };
  transport.calls = calls;
  transport.counts = counts;
  transport.sectionIndices = sectionIndices;
  return transport;
}

const runTool = (tool, args, extra = {}) =>
  executeTool(
    { tool, args, actor: extra.actor ?? ACTOR, scope: extra.scope ?? { ...SCOPE, requestId: crypto.randomUUID() }, execute: true },
    { hasPermission: async () => true, admin: extra.adminClient ?? admin, supabase: requestClient, env: ENV, modelTransport: extra.transport ?? calculusTransport(), ...extra.deps },
  ).then((value) => ({ value }), (error) => ({ error }));

const callRoute = (id, url) =>
  route.GET(new NextRequest(url ?? `http://localhost/api/ai/deliverables/${id}`), { params: Promise.resolve({ id }) });

const CALCULUS_ARGS = {
  title: CALCULUS_OUTLINE.title,
  brief: CALCULUS_BRIEF,
  document_type: "study guide",
  language: "en",
  audience: "AP Calculus AB and BC students",
  format: "pdf",
};

ok(CALCULUS_BRIEF.length >= 800, `the reference brief must trigger sectional authoring (${CALCULUS_BRIEF.length})`);
eq(shouldAuthorInSections({ brief: CALCULUS_BRIEF }), true, "large brief → sections");
eq(shouldAuthorInSections({ brief: "Short note." }), false, "small brief → single shot");

/* ═══ Test A — SaaS Super Admin (/admin/ai) ═══════════════════════════════ */

let saasOutcome = null;
let saasTransport = null;
let saasStages = [];
let saasBytes = null;
let saasRow = null;

await test("Test A (SaaS): the Calculus guide is produced through produce_platform_report", async () => {
  saasTransport = calculusTransport();
  saasStages = [];
  saasOutcome = await executeTool(
    { tool: "produce_platform_report", args: CALCULUS_ARGS, actor: SUPER_ACTOR, scope: { ...SAAS_SCOPE, requestId: crypto.randomUUID() }, execute: true },
    {
      hasPermission: async () => true,
      admin,
      supabase: requestClient,
      env: ENV,
      modelTransport: saasTransport,
      onProgress: async (e) => saasStages.push({ stage: e.stage, detail: e.detail ?? "" }),
    },
  ).then((value) => ({ value }), (error) => ({ error }));
  ok(!saasOutcome.error, `unexpected error: ${saasOutcome.error?.message ?? ""}`);
  const res = saasOutcome.value;
  eq(res.ok, true, JSON.stringify(res).slice(0, 400));
  eq(res.data.format, "pdf");
  ok(res.links[0].href.startsWith("/api/ai/deliverables/"), res.links[0].href);

  // The sectional flow really ran: one outline, six section calls, one review.
  eq(saasTransport.counts.outline, 1, "exactly one outline call");
  eq(saasTransport.counts.section, 6, "one call per planned section");
  eq(saasTransport.counts.verify, 1, "one content review — it passed first time");
  eq(saasTransport.counts.single, 0, "a large brief never falls back to a single giant call");

  // Journal: success, platform organization, real provider identity.
  const rows = shared.tables.get("ai_executions") ?? [];
  const row = rows.find((r) => r.tool_name === "produce_platform_report");
  ok(row, "the journal row exists");
  eq(row.status, "succeeded", JSON.stringify(row.error_message ?? ""));
  eq(row.error_code, null);
  ok((row.latency_ms ?? 0) > 0, "latency recorded");

  // Deliverable tagged with the PLATFORM organization.
  saasRow = (shared.tables.get("ai_deliverables") ?? []).find((r) => r.tool === "produce_platform_report");
  ok(saasRow, "the deliverable row exists");
  eq(saasRow.organization_id, PLATFORM_ORG, "platform organization tag");
  const stored = shared.storage.get(saasRow.path);
  ok(stored, "the object is in the bucket");
  saasBytes = stored;
  eq(saasBytes.length, saasRow.bytes, "stored bytes match the row");
});

await test("Test A: the PDF is structurally valid and carries the required Calculus content", async () => {
  const qc = await validateDocumentBytes(saasBytes, { title: CALCULUS_OUTLINE.title, sections: CALCULUS_SECTIONS.map((blocks, i) => ({ heading: CALCULUS_OUTLINE.sections[i].heading, blocks })) }, "pdf");
  ok(qc.ok, `QC problems: ${qc.problems.join("; ")}`);
  ok(qc.pages >= 4, `expected ≥4 pages, got ${qc.pages}`);
  const text = await extractPdfText(saasBytes);
  const flat = text.combined;
  for (const needle of [
    "Calculus AB",
    "Calculus BC",
    "Continuity at a Point",
    "Left- and Right-Hand Continuity",
    "Types of Discontinuities",
    "Removable",
    "Jump",
    "Infinite",
    "Oscillatory",
    "Piecewise Functions and Worked Solutions",
    "Progressive Exercises and Answer Key",
    "Answer Key",
    "k = 5",
  ]) {
    ok(flat.includes(needle), `required content missing from the PDF: "${needle}" — got: ${flat.slice(0, 200)}`);
  }
  ok(!flat.includes("$"), "no $ delimiters in the delivered text");
  ok(text.perPage.every((t) => t.trim().length > 20), "every page carries real text (no blank/truncated page)");
});

await test("Test A: progress reported every real stage, including section detail and visual QC", () => {
  const stages = saasStages.map((e) => e.stage);
  for (const stage of ["authoring", "verifying", "constructing", "validating", "visualqc", "storing"]) {
    ok(stages.includes(stage), `stage emitted: ${stage} (got ${stages.join(" → ")})`);
  }
  const authoringDetails = saasStages.filter((e) => e.stage === "authoring").map((e) => e.detail);
  ok(authoringDetails.some((d) => d.includes("outline")), `outline detail: ${authoringDetails.join(" | ")}`);
  ok(authoringDetails.some((d) => /section 3\/6/.test(d)), `section progress detail: ${authoringDetails.join(" | ")}`);
  const visual = saasStages.find((e) => e.stage === "visualqc");
  ok(visual && visual.detail.length > 5, "visual QC detail present");
});

await test("Test A: authenticated download streams the exact bytes (super admin)", async () => {
  const savedSession = routeSession;
  const savedOrg = routeOrg;
  routeSession = { user: { id: USER, email: "owner@example.org" }, profile: { platform_role: "super_admin" }, memberships: [{ organization_id: PLATFORM_ORG }] };
  routeOrg = { id: PLATFORM_ORG };
  try {
    const res = await callRoute(saasRow.id);
    eq(res.status, 200, "the platform console's own session downloads its file");
    ok((res.headers.get("content-disposition") ?? "").startsWith("attachment;"), "attachment disposition");
    const body = new Uint8Array(await res.arrayBuffer());
    eq(body.length, saasBytes.length, "streamed length matches the stored object");
    ok(Buffer.from(body).equals(Buffer.from(saasBytes)), "streamed bytes identical");
  } finally {
    routeSession = savedSession;
    routeOrg = savedOrg;
  }
});

/* ═══ Test B — Organization AI (/dashboard) ════════════════════════════════ */

let orgOutcome = null;
let orgTransport = null;
let orgStages = [];

await test("Test B (Organization): the same request through produce_document", async () => {
  orgTransport = calculusTransport();
  orgStages = [];
  orgOutcome = await executeTool(
    { tool: "produce_document", args: CALCULUS_ARGS, actor: ACTOR, scope: { ...SCOPE, requestId: crypto.randomUUID() }, execute: true },
    {
      hasPermission: async () => true,
      admin,
      supabase: requestClient,
      env: ENV,
      modelTransport: orgTransport,
      onProgress: async (e) => orgStages.push({ stage: e.stage, detail: e.detail ?? "" }),
    },
  ).then((value) => ({ value }), (error) => ({ error }));
  ok(!orgOutcome.error, `unexpected error: ${orgOutcome.error?.message ?? ""}`);
  const res = orgOutcome.value;
  eq(res.ok, true, JSON.stringify(res).slice(0, 400));
  eq(orgTransport.counts.outline, 1, "one outline");
  eq(orgTransport.counts.section, 6, "six sections");
  eq(orgTransport.counts.single, 0, "no giant single call");

  const rows = shared.tables.get("ai_deliverables") ?? [];
  const orgRows = rows.filter((r) => r.tool === "produce_document" && r.title === CALCULUS_OUTLINE.title);
  eq(orgRows.length, 1, "exactly one organization deliverable for this request");
  const orgRow = orgRows[0];
  eq(orgRow.organization_id, ORG, "organization tag — not the platform org");
  ok(orgRow.path.startsWith(`${ORG}/`), `storage path is tenant-scoped: ${orgRow.path}`);
  ok(!orgRow.path.startsWith(`${PLATFORM_ORG}/`), "never under the platform folder");
  const orgBytes = shared.storage.get(orgRow.path);
  ok(orgBytes && orgBytes.length === orgRow.bytes, "stored bytes match");
  const qc = await validateDocumentBytes(orgBytes, { title: CALCULUS_OUTLINE.title, sections: CALCULUS_SECTIONS.map((blocks, i) => ({ heading: CALCULUS_OUTLINE.sections[i].heading, blocks })) }, "pdf");
  ok(qc.ok, `org PDF QC: ${qc.problems.join("; ")}`);
  for (const stage of ["authoring", "verifying", "constructing", "validating", "visualqc", "storing"]) {
    ok(orgStages.some((e) => e.stage === stage), `org stage emitted: ${stage}`);
  }
  // Two environments, two files — never one shared document.
  ok(orgRow.id !== saasRow.id, "distinct deliverable rows");
  ok(orgRow.path !== saasRow.path, "distinct storage paths");
});

await test("Test B: tenant isolation between the two assistants' files", async () => {
  // The organization session must not see the platform console's file…
  const savedOrg = routeOrg;
  const savedSession = routeSession;
  try {
    routeOrg = { id: ORG };
    routeSession = { user: { id: USER, email: "teacher@example.org" }, profile: { platform_role: "user" }, memberships: [{ organization_id: ORG }] };
    const cross = await callRoute(saasRow.id);
    eq(cross.status, 404, "org member must not download the platform file");
    // …and another organization must not see the organization's file.
    routeOrg = { id: OTHER_ORG };
    const other = await callRoute(
      (shared.tables.get("ai_deliverables") ?? []).find((r) => r.tool === "produce_document" && r.title === CALCULUS_OUTLINE.title).id,
    );
    eq(other.status, 404, "cross-tenant read looks like not-found");
  } finally {
    routeOrg = savedOrg;
    routeSession = savedSession;
  }
  // The platform super admin's own session downloads the platform file.
  routeSession = { user: { id: USER, email: "owner@example.org" }, profile: { platform_role: "super_admin" }, memberships: [{ organization_id: PLATFORM_ORG }] };
  routeOrg = { id: PLATFORM_ORG };
  try {
    const own = await callRoute(saasRow.id);
    eq(own.status, 200, "super admin downloads the platform file");
  } finally {
    routeSession = savedSession;
    routeOrg = savedOrg;
  }
});

/* ═══ Truthful failure: a timeout is not "unconfigured" ════════════════════ */

await test("a timeout-shaped authoring failure is internal, precise, and saves nothing", async () => {
  const beforeRows = (shared.tables.get("ai_deliverables") ?? []).length;
  const beforeObjects = shared.storage.size;
  const failing = async () => {
    throw new Error("Arena AI did not answer within 120000ms.");
  };
  const outcome = await runTool(
    "produce_document",
    { ...CALCULUS_ARGS, brief: "Write a two-paragraph note on limits." },
    { transport: failing },
  );
  const res = outcome.value ?? outcome.error;
  eq(res.ok ?? false, false);
  eq(res.code ?? res.error?.code, "internal", "a provider timeout must NOT be reported as unconfigured");
  const message = res.summary ?? res.detail ?? res.message ?? res.error?.message ?? "";
  ok(message.includes("could not be authored"), message);
  ok(message.includes("did not answer within 120000ms"), message);
  ok(/Nothing was saved/i.test(message), message);
  eq((shared.tables.get("ai_deliverables") ?? []).length, beforeRows, "no deliverable row");
  eq(shared.storage.size, beforeObjects, "no stored object");
  const row = (shared.tables.get("ai_executions") ?? []).filter((r) => r.tool_name === "produce_document").pop();
  eq(row.status, "failed");
  eq(row.error_code, "internal", "the journal records the true failure class");
  ok((row.error_message ?? "").includes("could not be authored"), row.error_message);
});

await test("terminal progress marks a failed turn as failed, never as completed", () => {
  const failed = terminalProgressFor([{ ok: false, code: "internal", detail: "The document could not be authored: Arena AI did not answer within 120000ms. Nothing was saved — no file exists to download." }]);
  eq(failed.stage, "failed");
  eq(failed.status, "failed");
  ok(failed.detail.includes("could not be authored"), failed.detail);

  const approval = terminalProgressFor([{ ok: false, code: "approval_required" }]);
  eq(approval.stage, "awaiting_approval");

  const mixed = terminalProgressFor([{ ok: true }, { ok: false, code: "internal", detail: "boom" }]);
  eq(mixed.stage, "complete");
  eq(mixed.detail, "1 of 2 operation(s) completed");

  const allOk = terminalProgressFor([{ ok: true }, { ok: true }]);
  eq(allOk.stage, "complete");
  eq(allOk.detail, "2 operation(s) completed");

  const preview = terminalProgressFor([{ ok: false, code: "not_executed" }, { ok: true }]);
  eq(preview.stage, "complete", "preview refusals are not failures");

  const none = terminalProgressFor([]);
  eq(none.detail, "Reply ready");
});

/* ═══ Bounded recovery: outline reuse, section naming, budget, store ══════ */

await test("the correction pass reuses the completed outline (no stage restart)", async () => {
  const transport = calculusTransport({ failVerifyOnce: true });
  const outcome = await executeTool(
    { tool: "produce_document", args: CALCULUS_ARGS, actor: ACTOR, scope: { ...SCOPE, requestId: crypto.randomUUID() }, execute: true },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, modelTransport: transport },
  ).then((value) => ({ value }), (error) => ({ error }));
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value).slice(0, 300));
  eq(transport.counts.verify, 2, "the reviewer flagged once, then passed");
  eq(transport.counts.outline, 1, "the outline was authored once and REUSED by attempt 2");
  eq(transport.counts.section, 12, "sections re-authored with the correction (6 × 2 attempts)");
  ok(/validated \d+-page PDF/.test(outcome.value.summary), outcome.value.summary);
  ok(/Content review:/.test(outcome.value.summary), `the review result is reported: ${outcome.value.summary.slice(-300)}`);
});

await test("a failed section names itself; nothing is saved", async () => {
  const beforeRows = (shared.tables.get("ai_deliverables") ?? []).length;
  const transport = async (init) => {
    const sys = init.system ?? "";
    if (sys.includes("OUTLINE stage")) return JSON.stringify(CALCULUS_OUTLINE);
    if (sys.includes("EXACTLY ONE section")) {
      const match = (init.user ?? "").match(/YOUR SECTION \((\d+) of (\d+)\)/);
      if (Number(match?.[1]) === 3) throw new Error("Arena AI did not answer within 120000ms.");
      return JSON.stringify({ blocks: CALCULUS_SECTIONS[Number(match?.[1]) - 1] });
    }
    throw new Error("unexpected call");
  };
  const outcome = await runTool("produce_document", CALCULUS_ARGS, { transport });
  const res = outcome.value ?? outcome.error;
  eq(res.ok ?? false, false);
  const message = res.summary ?? res.detail ?? res.message ?? res.error?.message ?? "";
  ok(message.includes("Left- and Right-Hand Continuity"), `the failing section is named: ${message}`);
  ok(message.includes("could not be authored"), message);
  eq((shared.tables.get("ai_deliverables") ?? []).length, beforeRows, "nothing saved");
});

await test("the authoring budget stops a stalled stage with a precise error", async () => {
  const slowOutline = async (init) => {
    if ((init.system ?? "").includes("OUTLINE stage")) {
      await new Promise((r) => setTimeout(r, 30));
      return JSON.stringify(CALCULUS_OUTLINE);
    }
    throw new Error("unexpected call");
  };
  let caught = null;
  try {
    await modelDocumentPlan(
      { title: CALCULUS_OUTLINE.title, brief: CALCULUS_BRIEF, documentType: "study guide", language: "en", flavor: "org" },
      { env: ENV, transport: slowOutline, budgetMs: 5, flavor: "org" },
    );
  } catch (error) {
    caught = error;
  }
  ok(caught, "the budget must stop the run");
  ok(/time budget/.test(caught.message ?? ""), caught.message);
  ok(/section 1|outline/.test(caught.message ?? ""), `names the stalled stage: ${caught.message}`);
});

await test("a transient storage failure retries once and never duplicates the document", async () => {
  const baseline = (shared.tables.get("ai_deliverables") ?? []).filter((r) => r.title === CALCULUS_OUTLINE.title && r.tool === "produce_document").length;
  let uploads = 0;
  const flakyStorage = {
    from: () => ({
      async upload(p, bytes) {
        uploads += 1;
        if (uploads === 1) throw new Error("Network error while uploading");
        shared.storage.set(p, bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
        return { data: { path: p }, error: null };
      },
      async download(p) {
        const bytes = shared.storage.get(p);
        if (!bytes) return { data: null, error: { message: "not found" } };
        return { data: { arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }, error: null };
      },
      async remove(paths) {
        for (const p of paths) shared.storage.delete(p);
        return { data: [], error: null };
      },
    }),
  };
  const flakyAdmin = { ...admin, storage: flakyStorage };
  const outcome = await executeTool(
    { tool: "produce_document", args: CALCULUS_ARGS, actor: ACTOR, scope: { ...SCOPE, requestId: crypto.randomUUID() }, execute: true },
    { hasPermission: async () => true, admin: flakyAdmin, supabase: requestClient, env: ENV, modelTransport: calculusTransport() },
  ).then((value) => ({ value }), (error) => ({ error }));
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value).slice(0, 300));
  eq(uploads, 2, "one failed upload, one retry");
  const rows = (shared.tables.get("ai_deliverables") ?? []).filter((r) => r.title === CALCULUS_OUTLINE.title && r.tool === "produce_document");
  eq(rows.length, baseline + 1, "exactly one new row for the flaky run");
  const added = rows[rows.length - 1];
  ok(shared.storage.has(added.path), "the retried object exists exactly once");
});

/* ═══ Cycle 11 — execution budget, targeted correction, lifecycle ═══════ */

const budget = await import(path.join(outDir, "out/lib/ai/executionBudget.js"));

await test("budget math: one deadline, reserves, and min(configured, safe remaining)", () => {
  const start = 1_000_000;
  const d = budget.deadlineFrom(start);
  eq(d, start + budget.FUNCTION_MAX_DURATION_MS - budget.RESPONSE_MARGIN_MS, "deadline = start + window - 15s response margin");
  // Authoring may never touch the post-authoring reserve.
  eq(budget.authoringBudgetMs(d, d - 200_000), 200_000 - budget.POST_AUTHORING_RESERVE_MS, "reserve excluded");
  // Per-request clamp: configured limit is the ceiling, the deadline the truth;
  // retry/backoff time is included in what remains safe.
  eq(budget.callTimeoutMs(120_000, start + 60_000, start), 55_000, "min(120s, 60s - 5s backoff)");
  eq(budget.callTimeoutMs(10_000, start + 60_000, start), 10_000, "configured ceiling respected");
  eq(budget.callTimeoutMs(120_000, start + 2_000, start), 5_000, "floor, never <= 0");
  ok(budget.staleAfterMs() > budget.FUNCTION_MAX_DURATION_MS, "stale window sits past the function cap");
});

await test("both AI routes declare the same server-function ceiling", () => {
  const admin = readFileSync(path.join(root, "src/app/admin/ai/page.tsx"), "utf8");
  const dash = readFileSync(path.join(root, "src/app/dashboard/ai/page.tsx"), "utf8");
  ok(/export const maxDuration = 600;/.test(admin), "admin route declares maxDuration = 600");
  ok(/export const maxDuration = 600;/.test(dash), "dashboard route declares maxDuration = 600 (Next requires a literal)");
  const budgetSrc = readFileSync(path.join(root, "src/lib/ai/executionBudget.ts"), "utf8");
  const shared = Number(/FUNCTION_MAX_DURATION_MS = (\d[\d_]*)/.exec(budgetSrc)?.[1]?.replace(/_/g, ""));
  eq(shared, 600_000, "shared constant is 600s (Cycle 12, Pro verified)");
  // The literals on both routes must equal the shared constant / 1000.
  eq(600, shared / 1000, "route literals match the shared budget");
});

await test("every authoring request timeout is clamped to the safe remaining budget", async () => {
  const captured = [];
  const manager = async (request) => {
    captured.push(request);
    const sys = request.system ?? "";
    if (sys.includes("OUTLINE stage")) {
      return { ok: true, text: JSON.stringify(CALCULUS_OUTLINE), provider: "arena", model: "arena-auto", attempts: [] };
    }
    const m = (request.user ?? "").match(/YOUR SECTION \((\d+) of/);
    const idx = Number(m?.[1] ?? 1);
    return {
      ok: true,
      text: JSON.stringify({ blocks: CALCULUS_SECTIONS[idx - 1] ?? CALCULUS_SECTIONS[0] }),
      provider: "arena",
      model: "arena-auto",
      attempts: [],
    };
  };
  // 100s of turn budget left → authoring slice = 100 - 75 = 25s →
  // first call timeout = min(120s, 25s - 5s backoff) = 20s.
  const deadlineAt = Date.now() + 100_000;
  await modelDocumentPlan(
    { title: CALCULUS_OUTLINE.title, brief: CALCULUS_BRIEF, documentType: "study guide", language: "en", flavor: "org" },
    { env: ENV, flavor: "org", manager, deadlineAt },
  ).catch(() => {
    /* completing or stopping truthfully are both acceptable here */
  });
  ok(captured.length >= 1, "at least the outline call ran");
  const t0 = captured[0].timeoutMs;
  ok(typeof t0 === "number" && t0 >= 19_000 && t0 <= 20_500, `outline timeout clamped to ~20s, got ${t0}`);
  ok(captured.every((c) => typeof c.timeoutMs === "number" && c.timeoutMs <= 20_500), "no request exceeds the safe remaining window");

  // A slice smaller than one safe call never starts the call: truthful stop.
  let stopped = null;
  try {
    await modelDocumentPlan(
      { title: CALCULUS_OUTLINE.title, brief: CALCULUS_BRIEF, documentType: "study guide", language: "en", flavor: "org" },
      { env: ENV, flavor: "org", manager, deadlineAt: Date.now() + 76_000 },
    );
  } catch (error) {
    stopped = error;
  }
  ok(stopped, "the tiny slice stops with a truthful budget error instead of overrunning");
  ok(/time budget/.test(stopped.message ?? ""), stopped.message);
});

await test("a deadline with no safe time fails honestly — journal terminal, nothing saved", async () => {
  const beforeRows = (shared.tables.get("ai_deliverables") ?? []).length;
  const outcome = await executeTool(
    { tool: "produce_document", args: CALCULUS_ARGS, actor: ACTOR, scope: { ...SCOPE, requestId: crypto.randomUUID() }, execute: true },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, modelTransport: calculusTransport(), deadlineAt: Date.now() + 1_000 },
  ).then((value) => ({ value }), (error) => ({ error }));
  const res = outcome.value ?? outcome.error;
  eq(res.ok ?? false, false);
  eq(res.code ?? res.error?.code, "internal");
  const message = res.detail ?? res.message ?? res.error?.message ?? "";
  ok(/server execution budget/.test(message), message);
  ok(/Nothing was saved/.test(message), message);
  eq((shared.tables.get("ai_deliverables") ?? []).length, beforeRows, "no deliverable row");
  const row = [...(shared.tables.get("ai_executions") ?? [])].reverse().find((r) => r.tool_name === "produce_document");
  eq(row.status, "failed", "journal reached a terminal state");
  eq(row.error_code, "internal");
});

await test("targeted correction re-authors ONLY the attributed section; the rest is preserved", async () => {
  const transport = calculusTransport({
    attributedIssue: { section: 6, problem: "The answer key for exercise 3 must show the full limit step before the conclusion." },
  });
  const outcome = await executeTool(
    { tool: "produce_document", args: CALCULUS_ARGS, actor: ACTOR, scope: { ...SCOPE, requestId: crypto.randomUUID() }, execute: true },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, modelTransport: transport },
  ).then((value) => ({ value }), (error) => ({ error }));
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value).slice(0, 300));
  eq(transport.counts.outline, 1, "outline authored once and reused");
  eq(transport.counts.verify, 2, "reviewer flagged once, re-verified after the fix");
  eq(transport.counts.section, 7, "6 sections + exactly ONE targeted re-author");
  eq(transport.sectionIndices, [1, 2, 3, 4, 5, 6, 6], "attempt 2 touched only section 6");
  eq(transport.counts.single, 0, "no monolithic call");
  const rows = (shared.tables.get("ai_deliverables") ?? []).filter((r) => r.title === CALCULUS_OUTLINE.title && r.tool === "produce_document");
  ok(rows.length >= 1, "the corrected document was stored");
  ok(/Content review:/.test(outcome.value.summary), "the review outcome is reported honestly");
});

await test("reconcileStaleExecutions: a function kill can never leave a permanent `started`", async () => {
  // Older than staleAfterMs() (= window + 30 s) whatever the window is.
  const oldIso = new Date(Date.now() - budget.staleAfterMs() - 60_000).toISOString();
  const freshIso = new Date().toISOString();
  const staleP = "11111111-1111-4111-8111-111111111111";
  const staleE = "22222222-2222-4222-8222-222222222222";
  const freshP = "33333333-3333-4333-8333-333333333333";
  shared.tables.set("ai_execution_progress", [
    { id: staleP, user_id: USER, status: "running", stage: "authoring", detail: "Writing section 3/6", created_at: oldIso, updated_at: oldIso },
    { id: freshP, user_id: USER, status: "running", stage: "authoring", detail: "Writing section 1/6", created_at: freshIso, updated_at: freshIso },
  ]);
  shared.tables.set("ai_executions", [
    { id: staleE, tool_name: "produce_document", status: "started", created_at: oldIso, request_id: staleP },
  ]);
  await reconcileStaleExecutions(admin);
  const p = (shared.tables.get("ai_execution_progress") ?? []).find((r) => r.id === staleP);
  eq(p.status, "failed");
  eq(p.stage, "failed");
  ok(/time limit/.test(p.detail), p.detail);
  const e = (shared.tables.get("ai_executions") ?? []).find((r) => r.id === staleE);
  eq(e.status, "failed");
  eq(e.error_code, "internal");
  ok(/time limit/.test(e.error_message ?? ""), e.error_message);
  const fresh = (shared.tables.get("ai_execution_progress") ?? []).find((r) => r.id === freshP);
  eq(fresh.status, "running", "a live run is never touched");
});

await test("the real execution id is published on the progress row as soon as it exists", async () => {
  const RQ = crypto.randomUUID();
  await shared
    .from("ai_execution_progress")
    .insert({ id: RQ, user_id: USER, organization_id: ORG, status: "running", stage: "starting", detail: "Request received", created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  const outcome = await executeTool(
    { tool: "produce_document", args: CALCULUS_ARGS, actor: ACTOR, scope: { ...SCOPE, requestId: RQ }, execute: true },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, modelTransport: calculusTransport() },
  ).then((value) => ({ value }), (error) => ({ error }));
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true);
  const journal = [...(shared.tables.get("ai_executions") ?? [])].reverse().find((r) => r.request_id === RQ);
  ok(journal, "journal row for this request exists");
  const row = (shared.tables.get("ai_execution_progress") ?? []).find((r) => r.id === RQ);
  eq(row.execution_id, journal.id, "progress row carries the journal id");
});

await test("slow Arena responses still finish inside a healthy deadline", async () => {
  const outcome = await runTool("produce_document", CALCULUS_ARGS, { transport: calculusTransport({ delayMs: 75 }) });
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value).slice(0, 200));
});

await test("provider retries never stack past the turn deadline", async () => {
  const pm = requireCompiled(path.join(outDir, "out/lib/ai/providerManager.js"));
  const ENV_KEY = { ARENA_API_KEY: "arena_test_key" };
  // The attempt margin lives beside the manager (standalone-transpile seam)
  // but must stay identical to the turn-budget constant.
  eq(pm.ATTEMPT_DEADLINE_MARGIN_MS, budget.RETRY_BACKOFF_ALLOWANCE_MS, "attempt margin mirrors the budget module");
  let calls = 0;
  const hangingFetch = (_url, init) => {
    calls += 1;
    return new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      });
    });
  };
  const base = {
    system: "test",
    user: "test",
    sleep: async () => {},
    fetchImpl: hangingFetch,
    // The manager defaults to "carries student data"; without this opt-in the
    // privacy gate blocks the request before any fetch (same as the
    // provider-manager suite's baseRequest).
    containsStudentData: false,
  };

  // (a) Without a deadline nothing changes: the configured timeout applies.
  calls = 0;
  const plain = await pm.generateWithProviders(
    { ...base, timeoutMs: 40, retries: 0 },
    ENV_KEY,
  );
  eq(plain.ok, false);
  ok(calls >= 1, "without deadlineAt the attempt still runs");
  ok(/did not answer within 40ms/.test(plain.failure?.message ?? ""), plain.failure?.message);

  // (b) A deadline that fits ONE floor attempt: the first attempt gets the
  // safe remainder, the retry is starved — exactly one fetch, total bounded.
  calls = 0;
  const startedB = Date.now();
  const bounded = await pm.generateWithProviders(
    { ...base, timeoutMs: 60_000, retries: 2, deadlineAt: Date.now() + 6_200 },
    ENV_KEY,
  );
  const elapsedB = Date.now() - startedB;
  eq(bounded.ok, false);
  eq(calls, 1, "exactly one attempt — the retry never started");
  ok(/server execution budget/.test(bounded.failure?.message ?? ""), bounded.failure?.message);
  ok(elapsedB < 7_000, `bounded run took ${elapsedB}ms (< 7s)`);

  // (c) Deadline already inside the guard: zero attempts, instant truth.
  calls = 0;
  const starved = await pm.generateWithProviders(
    { ...base, timeoutMs: 60_000, retries: 2, deadlineAt: Date.now() + 1_000 },
    ENV_KEY,
  );
  eq(starved.ok, false);
  eq(calls, 0, "no fetch may start without safe time");
  ok(/server execution budget/.test(starved.failure?.message ?? ""), starved.failure?.message);
});

/* ═══ Evidence: render both reference PDFs when a page renderer exists ═════ */

await test("evidence: both reference PDFs are written and (when possible) rendered", async () => {
  const evidenceDir = path.join(root, "evidence", "cycle10-calculus");
  mkdirSync(evidenceDir, { recursive: true });
  const orgRow = (shared.tables.get("ai_deliverables") ?? []).find((r) => r.tool === "produce_document" && r.title === CALCULUS_OUTLINE.title);
  const orgBytes = shared.storage.get(orgRow.path);
  writeFileSync(path.join(evidenceDir, "saas-admin-calculus.pdf"), saasBytes);
  writeFileSync(path.join(evidenceDir, "org-calculus.pdf"), orgBytes);
  const python = process.env.EVALORA_QC_PYTHON || "python3";
  let rendered = 0;
  try {
    execFileSync(python, ["-c", "import fitz"], { stdio: "pipe", timeout: 5000 });
    const script = `
import fitz, sys, os
for name in ("saas-admin-calculus", "org-calculus"):
    doc = fitz.open(os.path.join(sys.argv[1], name + ".pdf"))
    for i in range(doc.page_count):
        pix = doc[i].get_pixmap(matrix=fitz.Matrix(1.5, 1.5), alpha=False)
        pix.save(os.path.join(sys.argv[1], f"{name}-page-{i+1}.png"))
print("ok")
`;
    execFileSync(python, ["-c", script, evidenceDir], { stdio: "pipe", timeout: 120000 });
    rendered = 1;
  } catch {
    console.log("    (no page renderer — layout-level inspection only, no visual claim)");
  }
  const { readdirSync, statSync } = repoRequire("node:fs");
  const pngs = readdirSync(evidenceDir).filter((f) => f.endsWith(".png"));
  if (rendered) {
    ok(pngs.length >= 8, `expected ≥8 rendered page images, found ${pngs.length}`);
    for (const f of pngs) ok(statSync(path.join(evidenceDir, f)).size > 10_000, `${f} is a real rendered image`);
    console.log(`    evidence: ${pngs.length} rendered page images in evidence/cycle10-calculus/`);
  }
  ok(statSync(path.join(evidenceDir, "saas-admin-calculus.pdf")).size > 8000, "SaaS PDF evidence written");
  ok(statSync(path.join(evidenceDir, "org-calculus.pdf")).size > 8000, "org PDF evidence written");
});

console.log(`\n${n} checks passed — cycle 11 execution lifecycle + both-assistant document reliability.`);
rmSync(outDir, { recursive: true, force: true });
