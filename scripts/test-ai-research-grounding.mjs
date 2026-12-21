/**
 * Cycle 3 — targeted checks for Internet research and institutional data
 * grounding.
 *
 * What is REAL here:
 *   - the planner, engine, handlers, tool registry and both catalogues are
 *     the shipped modules (compiled, not reimplemented);
 *   - search parsing, page reading, date extraction, SSRF vetoes, citation
 *     synthesis and honest failure paths run for real — only the NETWORK is
 *     stubbed (global fetch), because this sandbox has no Internet egress;
 *   - the database is the suite's stateful fake, so tenant scoping happens
 *     in the real query builders (`.eq("organization_id", …)` filters);
 *   - the document in section E is produced by the real pipeline, re-opened
 *     with mammoth and inspected for its Sources section.
 *
 * Run: node scripts/test-ai-research-grounding.mjs
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Module from "node:module";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");

/* ── Constants shared with the shipped code's tests ─────────────────────── */
const ORG = "de000000-0000-4000-8000-000000000d01";
const OTHER_ORG = "de000000-0000-4000-8000-000000000d02";
const PLATFORM_ORG = "b5d3df2e-d4fd-42c3-ab9a-d57ce4fde4fd";
const USER = "de000000-0000-4000-8000-000000000d03";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const SUPER_ACTOR = { kind: "human", userId: USER, userEmail: "owner@example.org", isPlatformSuperAdmin: true };
const SCOPE = { surface: "native", organizationId: ORG, requestId: crypto.randomUUID(), context: "org" };
const SAAS_SCOPE = { surface: "native", organizationId: PLATFORM_ORG, requestId: crypto.randomUUID(), context: "saas" };
const ENV = { ARENA_API_KEY: "sk-test-not-real" };

/* ── Compile the real modules ───────────────────────────────────────────── */
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-cycle3-"));
const tsconfigPath = path.join(outDir, "tsconfig.json");
writeFileSync(
  tsconfigPath,
  JSON.stringify({
    extends: path.join(root, "tsconfig.json"),
    compilerOptions: {
      noEmit: false,
      module: "commonjs",
      moduleResolution: "node",
      outDir: path.join(outDir, "out"),
      rootDir: path.join(root, "src"),
      declaration: false,
      sourceMap: false,
    },
    include: [
      path.join(root, "src/lib/ai/planner.ts"),
      path.join(root, "src/lib/ai/conversationRunner.ts"),
    ],
  }),
);
const { execFileSync } = createRequire(import.meta.url)("child_process");
const tscStarted = performance.now();
try {
  execFileSync(process.execPath, [path.join(root, "node_modules/typescript/lib/tsc.js"), "-p", tsconfigPath], {
    stdio: "pipe",
    env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=6144" },
  });
} catch {
  // Same allowance as the sibling suites: type errors in unrelated files may
  // still emit the JavaScript we need — but the modules under test MUST exist.
}
for (const emitted of [
  "out/lib/ai/planner.js",
  "out/lib/ai/conversationRunner.js",
  "out/lib/ai/engine.js",
  "out/lib/ai/tools.js",
  "out/lib/ai/research.js",
]) {
  if (!existsSync(path.join(outDir, emitted))) {
    rmSync(outDir, { recursive: true, force: true });
    throw new Error(`cycle-3 compile did not emit ${emitted}`);
  }
}
console.log(`compiled in ${((performance.now() - tscStarted) / 1000).toFixed(1)}s`);

/* ── Stateful fake database (same contract as the other suites) ─────────── */
function makeFake() {
  const tables = new Map();
  const storage = new Map();
  const journal = [];
  const rowsOf = (name) => {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name);
  };
  const builder = (table) => {
    const state = { table, op: "select", payload: null, mode: "rows", filters: [], countHead: false };
    const b = {
      insert(p) { state.op = "insert"; state.payload = p; return b; },
      update(p) { state.op = "update"; state.payload = p; return b; },
      upsert(p) { state.op = "upsert"; state.payload = p; return b; },
      delete() { state.op = "delete"; return b; },
      select(_cols, opts) { if (opts?.head) state.countHead = true; return b; },
      eq(col, val) { state.filters.push([col, val]); return b; },
      is(col, val) { state.filters.push([col, val]); return b; },
      gte() { return b; }, ilike() { return b; }, in() { return b; }, order() { return b; }, limit() { return b; },
      single() { state.mode = "single"; return b; },
      maybeSingle() { state.mode = "maybeSingle"; return b; },
      then(resolve, reject) {
        const run = () => {
          if (state.op === "upsert") {
            const list = Array.isArray(state.payload) ? state.payload : [state.payload];
            const rows = rowsOf(state.table);
            for (const p of list) {
              const i = rows.findIndex((r) => r.id === p.id);
              if (i >= 0) rows[i] = { ...rows[i], ...p };
              else rows.push({ ...p });
            }
            return { data: list, error: null };
          }
          if (state.op === "insert") {
            const list = Array.isArray(state.payload) ? state.payload : [state.payload];
            const made = list.map((p) => ({ id: crypto.randomUUID(), ...p }));
            rowsOf(state.table).push(...made);
            if (state.table === "ai_executions") journal.push({ table: state.table, payload: state.payload });
            const data = state.mode === "single" ? made[0] : state.mode === "maybeSingle" ? made[0] ?? null : made;
            return { data, error: null };
          }
          if (state.op === "select") {
            let rows = rowsOf(state.table);
            for (const [col, val] of state.filters) rows = rows.filter((r) => r[col] === val);
            if (state.countHead) return { data: null, count: rows.length, error: null };
            const data = state.mode === "single" ? rows[0] ?? null : state.mode === "maybeSingle" ? rows[0] ?? null : rows;
            return { data, error: null };
          }
          return { data: null, error: null };
        };
        return Promise.resolve(run()).then(resolve, reject);
      },
    };
    return b;
  };
  return {
    tables,
    storage,
    journal,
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
        async remove(paths) { for (const p of paths) storage.delete(p); return { data: [], error: null }; },
      }),
    },
  };
}
const withStorage = (fake) => ({ ...fake, storage: fake.storage_api });
const shared = makeFake();
const admin = withStorage(shared);
const requestClient = withStorage(shared);

/* ── Seams: load the compiled modules without a Next runtime ────────────── */
let routeSession = { user: { id: USER, email: "teacher@example.org" }, profile: { platform_role: "user" }, memberships: [{ organization_id: ORG }] };
const repoRequire = createRequire(path.join(root, "package.json"));
const requireCompiled = createRequire(import.meta.url);
const originalLoad = Module._load;
const seams = {
  "server-only": {},
  "../auth": { sessionContextForUser: async (_admin, userId, organizationId) => ({ userId, organizationId }) },
  "../services/questionAuthoring": { saveQuestionForActor: async () => ({ ok: true, id: crypto.randomUUID() }) },
  "../services/paperAuthoring": { savePaperForActor: async () => ({ ok: true, id: crypto.randomUUID() }) },
  "@/lib/auth": { getSessionContext: async () => routeSession, activeOrg: () => ({ id: ORG, status: "active" }) },
  "@/lib/supabase/server": { createAdminClient: () => admin, createClient: async () => requestClient },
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
const conversationRunner = requireCompiled(path.join(outDir, "out/lib/ai/conversationRunner.js"));
const { executeTool } = requireCompiled(path.join(outDir, "out/lib/ai/engine.js"));
const { TOOLS, toolsForPermissions } = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));
// NOTE: the loader STAYS patched — renderers (docx, pdf) are lazily required
// by the pipeline during the tests, and the /tmp output cannot resolve
// node_modules without it.

const { runInstruction, planInstruction } = planner;
const { composeTranscriptReply } = conversationRunner;

/* ── Fetch stubbing: the network is the only thing faked ────────────────── */
let fetchLog = [];
const realFetch = globalThis.fetch;
const stubFetch = (handler) => {
  fetchLog = [];
  globalThis.fetch = async (url, init) => {
    fetchLog.push(String(url));
    return handler(String(url), init);
  };
};
const unstubFetch = () => {
  globalThis.fetch = realFetch;
  fetchLog = [];
};
const htmlResponse = (body, status = 200, type = "text/html; charset=utf-8") => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (k) => (k.toLowerCase() === "content-type" ? type : null) },
  text: async () => body,
});

/* ── Fixtures: a real search page and two real pages ────────────────────── */
const LITE_HTML = `<html><body>
<table>
<tr><td class="result-link"><a rel="nofollow" href="https://education.example.org/curriculum-2026" class="result-link">Curriculum 2026 — Ministry of Education</a></td></tr>
<tr><td class="result-snippet">The ministry published the updated curriculum on 4 May 2026.</td></tr>
<tr><td class="result-link"><a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fnews.example.com%2Freport%2Fannual-results" class="result-link">Annual results report</a></td></tr>
<tr><td class="result-snippet">Annual results published with per-region breakdowns.</td></tr>
</table>
</body></html>`;
const PAGE_ONE = `<!doctype html><html><head>
<title>Curriculum 2026 — Ministry of Education</title>
<meta property="article:published_time" content="2026-05-04T09:00:00Z">
</head><body>
<nav>Skip to main content menu</nav>
<article><h1>Curriculum 2026</h1>
<p>The Ministry of Education published the updated curriculum on 4 May 2026. School hours remain 8:00 to 14:00 and the examination calendar starts on 15 June 2026.</p>
</article><footer>Copyright footer</footer></body></html>`;
const PAGE_TWO = `<!doctype html><html><head><title>Annual results report</title></head>
<body><article><p>The annual results report aggregates performance across all regions. Figures were compiled from submitted examination records.</p></article></body></html>`;
const NO_RESULTS_HTML = `<html><head><title>DuckDuckGo</title></head><body><p>No further results.</p></body></html>`;

// The anomaly page must be treated as blocked, not as "zero results".
const CHALLENGE_HTML = `<html><head><title>Please solve this challenge</title></head><body><div class="anomaly">verification</div><form id="challenge-form"></form></body></html>`;

/* ── Test runner ────────────────────────────────────────────────────────── */
let n = 0;
const test = async (name, fn) => {
  const t0 = performance.now();
  try {
    await fn();
    n += 1;
    console.log(`  ✓ ${name} (${((performance.now() - t0) / 1000).toFixed(2)}s)`);
  } catch (error) {
    console.log(`  ✗ ${name}`);
    throw error;
  }
};
const ok = (cond, message) => {
  if (!cond) throw new Error(message);
};
const eq = (actual, expected, message) => {
  if (actual !== expected) throw new Error(`${message ?? "equality"} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
};
const includes = (haystack, needle, message) => {
  if (!String(haystack ?? "").includes(needle)) throw new Error(`${message ?? "contains"} — ${JSON.stringify(needle)} not in ${JSON.stringify(String(haystack).slice(0, 400))}`);
};
/** Engine outcomes carry `summary` when ok and `detail` when refused. */
const msg = (outcome) => outcome.value?.summary ?? outcome.value?.detail ?? "";

/* ── Helpers ────────────────────────────────────────────────────────────── */
const makeDeps = (overrides = {}) => ({
  admin,
  supabase: requestClient,
  actor: ACTOR,
  scope: SCOPE,
  settings: { preferredProvider: null, preferredModel: null },
  hasPermission: async () => true,
  subjectScope: async () => ({ allowed: true, label: "the requested subject" }),
  context: "",
  facts: undefined,
  catalog: undefined,
  env: ENV,
  containsStudentData: false,
  execute: true,
  modelTransport: undefined,
  onProgress: undefined,
  ...overrides,
});

const runTool = (tool, args, extra = {}) =>
  executeTool(
    { tool, args, actor: ACTOR, scope: SCOPE, execute: true },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, ...extra },
  ).then((v) => ({ value: v }), (e) => ({ error: e }));

const runSaasTool = (tool, args, extra = {}) =>
  executeTool(
    { tool, args, actor: SUPER_ACTOR, scope: SAAS_SCOPE, execute: true },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, ...extra },
  ).then((v) => ({ value: v }), (e) => ({ error: e }));

/** Routes callModel traffic by the SYSTEM prompt of each real call. */
function researchTransport(script) {
  const calls = [];
  const transport = async (init) => {
    calls.push(init);
    const system = String(init.system ?? "");
    if (system.includes("Return JSON only")) return JSON.stringify(script.plan);
    if (system.includes("research engine")) return script.synthesis ?? "";
    if (system.includes("authoring")) return JSON.stringify(script.authoring);
    throw new Error(`unexpected model call: ${system.slice(0, 120)}`);
  };
  transport.calls = calls;
  return transport;
}

console.log("cycle-3 research & grounding — compiling real modules …");

/* ═══ A. Internet research: real search, real reads, honest failures ═════ */

await test("web_search performs a real search, opens the pages and answers with citations", async () => {
  stubFetch((url) => {
    if (url.includes("lite.duckduckgo.com")) return htmlResponse(LITE_HTML);
    if (url.includes("education.example.org")) return htmlResponse(PAGE_ONE);
    if (url.includes("news.example.com")) return htmlResponse(PAGE_TWO);
    return htmlResponse("not found", 404);
  });
  try {
    const transport = researchTransport({
      plan: { steps: [] },
      synthesis:
        "Le calendrier scolaire 2026 a été publié le 4 mai 2026 [1]. Le rapport annuel confirme l'agrégation des résultats [2].\n\nSources:\n1. Curriculum 2026 — https://education.example.org/curriculum-2026 (published 2026-05-04)",
      authoring: null,
    });
    const outcome = await runTool("web_search", { query: "calendrier scolaire 2026", max_results: 2 }, { modelTransport: transport });
    ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? outcome.error?.detail ?? ""}`);
    eq(outcome.value.ok, true, JSON.stringify(outcome.value).slice(0, 300));

    const findings = outcome.value.data.findings;
    eq(findings.length, 2, "both results were opened");
    eq(findings[0].url, "https://education.example.org/curriculum-2026", "first URL as published");
    eq(findings[1].url, "https://news.example.com/report/annual-results", "uddg redirect decoded");
    eq(findings[0].published, "2026-05-04T09:00:00Z".slice(0, 25), "publication date extracted from the page");
    eq(findings[1].published, null, "no date invented when the page states none");
    includes(findings[0].excerpt, "examination calendar starts on 15 June 2026", "real page text read");
    ok(!findings[0].excerpt.includes("Skip to main content"), "navigation stripped from the page text");

    // The reply cites the sources.
    includes(outcome.value.summary, "https://education.example.org/curriculum-2026", "reply cites source 1");
    includes(outcome.value.summary, "[1]", "reply uses citation markers");

    // The search endpoint really was the one queried; pages really fetched.
    ok(fetchLog.some((u) => u.includes("lite.duckduckgo.com")), "search endpoint queried");
    eq(fetchLog.filter((u) => u.includes("example.org") || u.includes("example.com")).length, 2, "both pages fetched");
    // The synthesis call used the injected transport (same provider stack).
    eq(transport.calls.length, 1, "one synthesis call");
    includes(transport.calls[0].user, "calendrier scolaire 2026", "synthesis received the query");
    includes(transport.calls[0].user, "2026-05-04", "synthesis received the real date");
  } finally {
    unstubFetch();
  }
});

await test("search falls back from lite to html when the first endpoint answers nothing usable", async () => {
  stubFetch((url) => {
    if (url.includes("lite.duckduckgo.com")) return htmlResponse("<html><body><p>nothing here</p></body></html>");
    if (url.includes("html.duckduckgo.com")) return htmlResponse(LITE_HTML.replaceAll("result-link", "result__a").replaceAll("result-snippet", "result__snippet"));
    if (url.includes("education.example.org")) return htmlResponse(PAGE_ONE);
    if (url.includes("news.example.com")) return htmlResponse(PAGE_TWO);
    return htmlResponse("nf", 404);
  });
  try {
    const outcome = await runTool("web_search", { query: "ministry notice", max_results: 2 }, { modelTransport: researchTransport({ plan: {}, synthesis: null, authoring: null }) });
    ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
    eq(outcome.value.ok, true);
    eq(outcome.value.data.endpoint, "html.duckduckgo.com", "second endpoint answered");
    eq(outcome.value.data.findings.length, 2, "results parsed from the html endpoint");
    eq(outcome.value.data.findings[1].url, "https://news.example.com/report/annual-results", "html markup parsed too");
  } finally {
    unstubFetch();
  }
});

await test("a synthesis without URLs still gets the deterministic Sources block appended", async () => {
  stubFetch((url) => {
    if (url.includes("lite.duckduckgo.com")) return htmlResponse(LITE_HTML);
    if (url.includes("education.example.org")) return htmlResponse(PAGE_ONE);
    if (url.includes("news.example.com")) return htmlResponse(PAGE_TWO);
    return htmlResponse("nf", 404);
  });
  try {
    const outcome = await runTool(
      "web_search",
      { query: "dates", max_results: 2 },
      { modelTransport: researchTransport({ plan: {}, synthesis: "Voici ce que les sources indiquent, sans liens dans le texte.", authoring: null }) },
    );
    eq(outcome.value.ok, true);
    includes(outcome.value.summary, "Voici ce que les sources indiquent", "synthesis kept");
    includes(outcome.value.summary, "https://education.example.org/curriculum-2026", "sources appended");
    includes(outcome.value.summary, "published 2026-05-04", "date carried");
    includes(outcome.value.summary, "publication date not stated", "missing date stated honestly");
  } finally {
    unstubFetch();
  }
});

await test("when the synthesis model fails, the real findings are still reported with citations", async () => {
  stubFetch((url) => {
    if (url.includes("lite.duckduckgo.com")) return htmlResponse(LITE_HTML);
    if (url.includes("education.example.org")) return htmlResponse(PAGE_ONE);
    if (url.includes("news.example.com")) return htmlResponse(PAGE_TWO);
    return htmlResponse("nf", 404);
  });
  try {
    const failing = async () => {
      throw new Error("provider down");
    };
    const outcome = await runTool("web_search", { query: "results", max_results: 2 }, { modelTransport: failing });
    eq(outcome.value.ok, true, "the search itself succeeded");
    includes(outcome.value.summary, "Searched the Internet for", "deterministic summary used");
    includes(outcome.value.summary, "https://education.example.org/curriculum-2026", "real source cited");
    includes(outcome.value.summary, "2026-05-04", "real date reported");
  } finally {
    unstubFetch();
  }
});

await test("when the search service is unreachable, the failure is honest and invents nothing", async () => {
  stubFetch(() => {
    throw new TypeError("fetch failed");
  });
  try {
    const outcome = await runTool("web_search", { query: "anything at all" }, { modelTransport: researchTransport({ plan: {}, synthesis: null, authoring: null }) });
    ok(!outcome.error, "engine returns an outcome, not a crash");
    eq(outcome.value.ok, false, "the search failed");
    includes(msg(outcome), "could not be reached", "honest failure wording");
    includes(msg(outcome), "nothing was invented", "states nothing was invented");
    eq(fetchLog.length, 2, "both endpoints were really attempted");
  } finally {
    unstubFetch();
  }
});

await test("a blocked search page is treated as unavailable, not as 'no results'", async () => {
  stubFetch(() => htmlResponse(CHALLENGE_HTML));
  try {
    const outcome = await runTool("web_search", { query: "anything at all" }, { modelTransport: researchTransport({ plan: {}, synthesis: null, authoring: null }) });
    eq(outcome.value.ok, false, "a challenge page is not a result set");
    includes(msg(outcome), "could not be reached", "honest failure");
  } finally {
    unstubFetch();
  }
});

await test("a healthy search with zero matches reports 'no reliable results' honestly", async () => {
  stubFetch((url) => (url.includes("duckduckgo") ? htmlResponse(NO_RESULTS_HTML) : htmlResponse("nf", 404)));
  try {
    const outcome = await runTool("web_search", { query: "zz qwerty nothing" }, { modelTransport: researchTransport({ plan: {}, synthesis: null, authoring: null }) });
    eq(outcome.value.ok, true, "the search ran; it simply found nothing");
    eq(outcome.value.data.findings.length, 0, "no findings");
    includes(outcome.value.summary, "No reliable results", "honest empty result");
    includes(outcome.value.summary, "Nothing was invented", "states nothing was invented");
  } finally {
    unstubFetch();
  }
});

await test("read_webpage opens one real page with its date and text", async () => {
  stubFetch((url) => (url.includes("education.example.org") ? htmlResponse(PAGE_ONE) : htmlResponse("nf", 404)));
  try {
    const outcome = await runTool("read_webpage", { url: "https://education.example.org/curriculum-2026" }, {});
    eq(outcome.value.ok, true, JSON.stringify(outcome.value).slice(0, 200));
    includes(outcome.value.summary, "Curriculum 2026", "page title reported");
    includes(outcome.value.summary, "published 2026-05-04", "page date reported");
    includes(outcome.value.summary, "examination calendar", "page text read");
    eq(fetchLog.length, 1, "exactly one fetch");
  } finally {
    unstubFetch();
  }
});

await test("read_webpage reports an unreachable page honestly", async () => {
  stubFetch(() => htmlResponse("gone", 404));
  try {
    const outcome = await runTool("read_webpage", { url: "https://education.example.org/missing" }, {});
    eq(outcome.value.ok, false);
    includes(msg(outcome), "HTTP 404", "status reported");
    includes(msg(outcome), "could not be read", "honest wording");
    eq(fetchLog.length, 1, "one attempt");
  } finally {
    unstubFetch();
  }
});

await test("SSRF guard: private, non-web and odd-port addresses are refused before any fetch", async () => {
  stubFetch(() => htmlResponse("should never happen"));
  try {
    for (const url of ["http://127.0.0.1/admin", "http://localhost:3000/secret", "file:///etc/passwd", "http://169.254.169.254/latest/meta-data", "https://intranet.local/page", "http://example.org:8080/"]) {
      const outcome = await runTool("read_webpage", { url }, {});
      eq(outcome.value.ok, false, `refused: ${url}`);
      ok(/private or internal|not a valid web address|only public web pages|only standard web ports/.test(msg(outcome)), `honest refusal for ${url}: ${msg(outcome)}`);
    }
    eq(fetchLog.length, 0, "no request ever left for a private address");
    // A search result pointing at a private host is skipped, not opened.
    stubFetch((url) => {
      if (url.includes("lite.duckduckgo.com")) {
        return htmlResponse(`<html><body><table><tr><td class="result-link"><a class="result-link" href="http://127.0.0.1:8080/internal">Internal page</a></td></tr><tr><td class="result-snippet">internal snippet</td></tr></table></body></html>`);
      }
      return htmlResponse("nf", 404);
    });
    const outcome = await runTool("web_search", { query: "internal", max_results: 3 }, { modelTransport: researchTransport({ plan: {}, synthesis: null, authoring: null }) });
    eq(outcome.value.ok, true, "the search itself still completes");
    eq(outcome.value.data.findings.length, 0, "the private result was never opened");
    ok(!fetchLog.some((u) => u.includes("127.0.0.1")), "no fetch to the private host");
  } finally {
    unstubFetch();
  }
});

/* ═══ B. The assistant decides when research is (not) necessary ══════════ */

await test("greetings are answered without any tool and without touching the network", async () => {
  stubFetch(() => htmlResponse("must not be fetched"));
  try {
    const run = await runInstruction("Bonjour ! Comment ça va ?", makeDeps({ env: {}, modelTransport: undefined }));
    eq(run.outcomes.length, 0, "no tool ran");
    ok(run.plan.refusal || run.plan.steps.length === 0, "answered as conversation");
    eq(fetchLog.length, 0, "the network was never touched");
  } finally {
    unstubFetch();
  }
});

await test("the planner prompt carries the research and grounding rules", async () => {
  // A data question (not small talk) reaches the REAL planning call, whose
  // system prompt must carry rules 17 and 18.
  const calls = [];
  const planning = async (init) => {
    calls.push(init);
    return JSON.stringify({ steps: [], refusal: "Je ne peux pas compter sans une requête précise." });
  };
  await planInstruction("Combien d'élèves avons-nous ?", makeDeps({ modelTransport: planning }));
  eq(calls.length, 1, "one planning call");
  const system = String(calls[0].system ?? "");
  includes(system, "plan web_search", "rule 17 names the research tool");
  includes(system, "Do NOT search", "rule 17 says when NOT to search");
  includes(system, "publication date", "rule 17 demands dates");
  includes(system, "Institutional answers come from REAL records", "rule 18 grounds answers in records");
  includes(system, "never fill the gap", "rule 18 forbids fabrication");
});

await test("the deterministic router plans a data tool for an institutional ask — never a search", async () => {
  stubFetch(() => htmlResponse("must not be fetched"));
  try {
    const run = await runInstruction("List the students in the school", makeDeps({ env: {} }));
    eq(run.plan.steps.length, 1, JSON.stringify(run.plan));
    eq(run.plan.steps[0].tool, "list_students", "routed to the real data tool");
    eq(run.outcomes[0]?.ok, true, JSON.stringify(run.outcomes[0]).slice(0, 200));
    eq(fetchLog.length, 0, "no Internet search for a data question");
  } finally {
    unstubFetch();
  }
});

/* ═══ C. Organization data grounding + tenant isolation ══════════════════ */

await test("organization data retrieval returns only the active organization's real rows", async () => {
  shared.tables.set("students", [
    { id: crypto.randomUUID(), organization_id: ORG, full_name: "Amara Okonkwo", status: "active", student_ref: "S-001" },
    { id: crypto.randomUUID(), organization_id: OTHER_ORG, full_name: "Should Never Appear", status: "active", student_ref: "S-999" },
  ]);
  const run = await runInstruction("List the students in the school", makeDeps({ env: {} }));
  const outcome = run.outcomes[0];
  eq(outcome.ok, true, JSON.stringify(outcome).slice(0, 300));
  includes(outcome.summary, "1 student(s) found", "one student — the other tenant's row filtered out");
  const names = outcome.data.students.map((s) => s.full_name);
  ok(names.includes("Amara Okonkwo"), "the organization's own student returned");
  ok(!names.includes("Should Never Appear"), "the other organization's student never returned");
});

await test("missing records are reported honestly — no invented results", async () => {
  // The real tool, a well-formed id, no such record: the answer must be the
  // record's absence, never plausible-looking numbers.
  const outcome = await runTool("get_exam_results", { examination_id: crypto.randomUUID() }, {});
  ok(!outcome.error, "engine returns an outcome");
  eq(outcome.value.ok, false, "no fabricated results");
  includes(outcome.value.detail ?? outcome.value.summary ?? "", "exists in this organization", "honest not-found detail");
  ok(!/\d+ student|average|pass rate|\d+ %/.test(msg(outcome)), "no invented figures");
});

await test("web_search honors the caller's permission — denied without ai.use", async () => {
  stubFetch(() => htmlResponse("must not be fetched"));
  try {
    const outcome = await executeTool(
      { tool: "web_search", args: { query: "anything" }, actor: ACTOR, scope: SCOPE, execute: true },
      { hasPermission: async (p) => p !== "ai.use", admin, supabase: requestClient, env: ENV },
    ).then((v) => ({ value: v }), (e) => ({ error: e }));
    // The engine refuses authorization failures by throwing before the journal.
    ok(outcome.error, "the engine refuses with an error");
    eq(outcome.error.code, "permission_denied");
    includes(outcome.error.message, "ai.use", "names the missing permission");
    eq(fetchLog.length, 0, "nothing searched without the permission");
  } finally {
    unstubFetch();
  }
});

/* ═══ D. SaaS platform grounding + context partition ═════════════════════ */

await test("platform statistics aggregate real platform-wide rows", async () => {
  shared.tables.set("organizations", [
    { id: ORG, name: "Greenfield", type: "school", status: "active", is_demo: false, created_at: new Date().toISOString() },
    { id: OTHER_ORG, name: "Hillside", type: "school", status: "active", is_demo: false, created_at: new Date().toISOString() },
    { id: PLATFORM_ORG, name: "Platform", type: "internal", status: "active", is_demo: false, created_at: new Date().toISOString() },
  ]);
  shared.tables.set("subscriptions", [
    { id: crypto.randomUUID(), status: "active", created_at: new Date().toISOString() },
    { id: crypto.randomUUID(), status: "trialing", created_at: new Date().toISOString() },
  ]);
  shared.tables.set("plans", [{ id: crypto.randomUUID(), name: "Pro", is_active: true, sort: 1 }]);
  shared.tables.set("profiles", [
    { id: crypto.randomUUID(), platform_role: "super_admin" },
    { id: crypto.randomUUID(), platform_role: "user" },
    { id: crypto.randomUUID(), platform_role: "user" },
  ]);
  const outcome = await runSaasTool("platform_stats", {});
  eq(outcome.value.ok, true, JSON.stringify(outcome.value).slice(0, 200));
  includes(outcome.value.summary, "3 organization(s)", "all platform organizations counted");
  includes(outcome.value.summary, "2 subscription(s)", "subscriptions counted");
  includes(outcome.value.summary, "3 registered user(s)", "users counted");
});

await test("the institution list is platform-wide for the super admin", async () => {
  const outcome = await runSaasTool("list_institutions", {});
  eq(outcome.value.ok, true);
  includes(outcome.value.summary, "3 institution(s)", "every registered organization visible to the platform operator");
  const names = (outcome.value.data.institutions ?? []).map((i) => i.name);
  ok(names.includes("Greenfield") && names.includes("Hillside"), "individual organizations listed");
});

await test("the context partition holds: each research tool refuses the other context", async () => {
  stubFetch(() => htmlResponse("must not be fetched"));
  try {
    // Org tool in the SaaS console → refused by the engine.
    const inSaas = await executeTool(
      { tool: "web_search", args: { query: "x" }, actor: SUPER_ACTOR, scope: SAAS_SCOPE, execute: true },
      { hasPermission: async () => true, admin, supabase: requestClient, env: ENV },
    ).then((v) => ({ value: v }), (e) => ({ error: e }));
    ok(inSaas.error, "org tool refused in the SaaS console");
    eq(inSaas.error.code, "permission_denied");
    includes(inSaas.error.message, "organization operation", "names the partition");
    // Platform tool in the organization workspace → refused.
    const inOrg = await executeTool(
      { tool: "platform_web_search", args: { query: "x" }, actor: ACTOR, scope: SCOPE, execute: true },
      { hasPermission: async () => true, admin, supabase: requestClient, env: ENV },
    ).then((v) => ({ value: v }), (e) => ({ error: e }));
    ok(inOrg.error, "platform tool refused in the organization workspace");
    includes(inOrg.error.message, "platform operation", "names the partition");
    eq(fetchLog.length, 0, "neither call reached the network");
  } finally {
    unstubFetch();
  }
});

await test("platform research refuses a non-super-admin even inside the SaaS scope", async () => {
  stubFetch(() => htmlResponse("must not be fetched"));
  try {
    const outcome = await executeTool(
      { tool: "platform_web_search", args: { query: "x" }, actor: ACTOR, scope: SAAS_SCOPE, execute: true },
      { hasPermission: async () => true, admin, supabase: requestClient, env: ENV },
    ).then((v) => ({ value: v }), (e) => ({ error: e }));
    ok(outcome.error, "defense in depth holds");
    eq(outcome.error.code, "permission_denied");
    includes(outcome.error.message, "super admin", "honest refusal");
    eq(fetchLog.length, 0, "no search for an unauthorized caller");
  } finally {
    unstubFetch();
  }
});

await test("the SaaS assistant really searches the web with its own tool", async () => {
  stubFetch((url) => {
    if (url.includes("lite.duckduckgo.com")) return htmlResponse(LITE_HTML);
    if (url.includes("education.example.org")) return htmlResponse(PAGE_ONE);
    if (url.includes("news.example.com")) return htmlResponse(PAGE_TWO);
    return htmlResponse("nf", 404);
  });
  try {
    const outcome = await runSaasTool("platform_web_search", { query: "curriculum 2026", max_results: 1 }, {
      modelTransport: researchTransport({ plan: {}, synthesis: "Platform note: the curriculum update was published on 4 May 2026 [1]. Sources:\n1. Curriculum 2026 — https://education.example.org/curriculum-2026", authoring: null }),
    });
    eq(outcome.value.ok, true, JSON.stringify(outcome.value).slice(0, 300));
    includes(outcome.value.summary, "https://education.example.org/curriculum-2026", "SaaS reply cites the source");
    eq(outcome.value.data.findings.length, 1, "max_results respected");
  } finally {
    unstubFetch();
  }
});

/* ═══ E. Research → document: sources cited in the produced file ═════════ */

await test("web_search then produce_document: the DOCX cites every real source", async () => {
  stubFetch((url) => {
    if (url.includes("lite.duckduckgo.com")) return htmlResponse(LITE_HTML);
    if (url.includes("education.example.org")) return htmlResponse(PAGE_ONE);
    if (url.includes("news.example.com")) return htmlResponse(PAGE_TWO);
    return htmlResponse("nf", 404);
  });
  try {
    const AUTHORING_SPEC = {
      title: "Synthèse — calendrier scolaire 2026",
      subtitle: "Document fondé sur des sources web réelles",
      cover: true,
      sections: [
        {
          heading: "Ce que disent les sources",
          blocks: [
            {
              kind: "paragraph",
              text: "Le ministère a publié le calendrier scolaire mis à jour le 4 mai 2026 : les heures de classe restent de 8h00 à 14h00 et le calendrier des examens commence le 15 juin 2026. Le rapport annuel confirme l'agrégation des résultats soumis par les établissements.",
            },
            { kind: "bullets", items: ["Publication du programme : 4 mai 2026 (source [1]).", "Rapport annuel des résultats : agrégation par région (source [2]).", "Aucune donnée contradictoire n'a été trouvée entre les deux sources."] },
          ],
        },
        {
          heading: "Points à vérifier",
          blocks: [
            { kind: "paragraph", text: "La date de publication du rapport annuel n'est pas indiquée sur la page : elle est donc considérée comme non documentée et doit être confirmée auprès de la source avant toute communication officielle." },
          ],
        },
        {
          heading: "Sources",
          blocks: [
            { kind: "bullets", items: ["[1] Curriculum 2026 — Ministry of Education — https://education.example.org/curriculum-2026 (published 2026-05-04)", "[2] Annual results report — https://news.example.com/report/annual-results (publication date not stated)"] },
          ],
        },
      ],
    };
    const transport = researchTransport({
      plan: {
        steps: [
          { tool: "web_search", args: { query: "calendrier scolaire 2026", max_results: 2 }, why: "The calendar lives outside Evalora." },
          { tool: "produce_document", args: { title: "Synthèse — calendrier scolaire 2026", brief: "Synthèse fondée sur les sources web trouvées, avec section Sources.", document_type: "research_brief", format: "docx" }, why: "A deliverable citing the sources." },
        ],
      },
      synthesis:
        "Le calendrier scolaire 2026 a été publié le 4 mai 2026 [1].\n\nSources:\n1. Curriculum 2026 — https://education.example.org/curriculum-2026 (published 2026-05-04)",
      authoring: AUTHORING_SPEC,
    });
    const stages = [];
    const run = await runInstruction(
      "Produis un document Word sur le calendrier scolaire 2026 en t'appuyant sur des sources vérifiées",
      makeDeps({ modelTransport: transport, onProgress: (e) => stages.push(e.stage) }),
    );
    eq(run.plan.steps.length, 2, JSON.stringify(run.plan.steps.map((s) => s.tool)));
    eq(run.outcomes.length, 2, "both steps ran");
    eq(run.outcomes[0].ok, true, "research ran first");
    eq(run.outcomes[1].ok, true, `document produced: ${JSON.stringify(run.outcomes[1]).slice(0, 400)}`);

    // The authoring call really received the research findings.
    const authoringCall = transport.calls.find((c) => String(c.system).includes("authoring"));
    ok(authoringCall, "authoring call happened");
    includes(authoringCall.user, "RESEARCH FINDINGS", "findings passed as data");
    includes(authoringCall.user, "https://education.example.org/curriculum-2026", "source URL passed");
    includes(authoringCall.system, "factual basis", "system rule demands citation");

    // The reply cites the sources.
    const reply = composeTranscriptReply(run);
    includes(reply, "https://education.example.org/curriculum-2026", "reply cites the source");

    // The stored DOCX really contains the Sources section and the URLs.
    const rows = shared.tables.get("ai_deliverables") ?? [];
    const row = rows.find((r) => r.filename.endsWith(".docx"));
    ok(row, "a DOCX row exists");
    eq(row.format, "docx");
    const stored = [...shared.storage.entries()].find(([p]) => p === row.path);
    ok(stored, "file stored");
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(stored[1]) });
    includes(value, "Sources", "Sources section in the document");
    includes(value, "https://education.example.org/curriculum-2026", "URL 1 cited in the document");
    includes(value, "https://news.example.com/report/annual-results", "URL 2 cited in the document");
    includes(value, "2026-05-04", "publication date in the document");
    includes(value, "publication date not stated", "missing date stated honestly");

    // Live progress reported the real stages while this ran.
    ok(stages.includes("planning"), `planning stage: ${stages.join(",")}`);
    ok(stages.includes("running"), "running stage for the steps");
    ok(stages.includes("authoring"), "authoring stage from the pipeline");
    ok(stages.includes("storing"), "storing stage from the pipeline");

    const evidenceDir = path.join(root, "evidence", "cycle3-research");
    mkdirSync(evidenceDir, { recursive: true });
    writeFileSync(path.join(evidenceDir, "synthese-calendrier-sources.docx"), stored[1]);
  } finally {
    unstubFetch();
  }
});

await test("registry: both catalogues expose research with unique names and honest counts", () => {
  eq(new Set(TOOLS.map((t) => t.name)).size, TOOLS.length, "tool names unique");
  // 75 = 72 research-era tools + cycle-6's read_competition_rankings,
  // read_certificate_eligibility and prepare_competition_certificates.
  eq(TOOLS.length, 79, "75 + web_search + read_webpage + platform_web_search + platform_read_webpage");
  eq(toolsForPermissions(() => true).length, 79, "permitted caller sees all tools");
  const orgSearch = TOOLS.find((t) => t.name === "web_search");
  const saasSearch = TOOLS.find((t) => t.name === "platform_web_search");
  ok(orgSearch && !orgSearch.risk.context, "org search has no platform context");
  eq(saasSearch?.risk.context, "saas", "platform search is SaaS-scoped");
  eq(orgSearch.risk.writes, false);
  eq(saasSearch.risk.writes, false);
});

unstubFetch();
console.log(`\n${n} cycle-3 research & grounding checks passed.`);
rmSync(outDir, { recursive: true, force: true });
