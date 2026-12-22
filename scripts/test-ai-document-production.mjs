// The document-production workflow (cycle 1 of the universal agent): a real
// instruction reaches `produce_document`, the REAL pipeline authors (stub
// transport), renders a real PDF, inspects it page by page, stores it in the
// fake file store, and the REAL download route streams the exact bytes back
// after its authorization checks. The SaaS twin shares the same pipeline.
//
// Nothing is asserted from a mock's opinion alone: the produced bytes are
// re-opened with pdf-lib and pdfjs (title, every section heading, footer,
// page count) and written to evidence/ as the cycle's artifact.
//
// No network and no database: the model is a stub transport, the Supabase
// clients are stateful fakes. The planner, the engine, the handlers, the
// production package and the route are the REAL modules, compiled with the
// project's own tsconfig.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// ── Compile the planner/engine closure + the deliverable route ─────────────
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-docprod-"));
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
        // The real server action under test (cycle 2 progress wiring).
        path.join(root, "src/app/dashboard/ai/actions.ts"),
        // Directory includes: "[id]" segments are glob character classes, so
        // the files must be reached through their parents.
        path.join(root, "src/app/api/ai/deliverables"),
        path.join(root, "src/app/api/ai/progress"),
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
  // Same allowance as the routing suite: pre-existing ".ts extension" import
  // warnings in unrelated files still emit the JavaScript we need.
}

// ── Stateful fakes: tables persist, storage round-trips real bytes ─────────
const ORG = "de000000-0000-4000-8000-000000000d01";
const PLATFORM_ORG = "b5d3df2e-d4fd-42c3-ab9a-d57ce4fde4fd";
const OTHER_ORG = "de000000-0000-4000-8000-000000000d02";
const USER = "de000000-0000-4000-8000-000000000d03";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };
const SUPER_ACTOR = { kind: "human", userId: USER, userEmail: "owner@example.org", isPlatformSuperAdmin: true };
const SCOPE = { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() };
const SAAS_SCOPE = { surface: "native", organizationId: PLATFORM_ORG, requestId: crypto.randomUUID(), context: "saas" };
const ENV = { ARENA_API_KEY: "sk-test-not-real" };

function makeFake() {
  const tables = new Map(); // name -> rows[]
  const storage = new Map(); // path -> Uint8Array
  const journal = [];
  // Every progress upsert in order — the live-progress assertions read THIS,
  // i.e. the exact stage sequence the real code emitted.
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
      eq(col, val) { state.filters.push([col, val]); return b; },
      is(col, val) { state.filters.push([col, val]); return b; },
      gte() { return b; }, in() { return b; }, order() { return b; }, limit() { return b; },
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
              if (state.table === "ai_execution_progress") progressWrites.push({ ...p });
            }
            return { data: list, error: null };
          }
          if (state.op === "update") {
            // The engine's journal finish() and progress updates: apply the
            // payload to every row matching the eq() filters, like PostgREST.
            let matched = rowsOf(state.table);
            for (const [col, val] of state.filters) matched = matched.filter((r) => r[col] === val);
            for (const row of matched) Object.assign(row, state.payload);
            return { data: matched, error: null };
          }
          if (state.op === "insert") {
            const list = Array.isArray(state.payload) ? state.payload : [state.payload];
            const made = list.map((p) => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...p }));
            rowsOf(state.table).push(...made);
            if (state.table === "ai_executions") journal.push({ table: state.table, payload: state.payload });
            const data = state.mode === "single" ? made[0] : state.mode === "maybeSingle" ? made[0] ?? null : made;
            return { data, error: null };
          }
          if (state.op === "select") {
            let rows = rowsOf(state.table);
            for (const [col, val] of state.filters) rows = rows.filter((r) => r[col] === val);
            const data = state.mode === "single" ? rows[0] ?? null : state.mode === "maybeSingle" ? rows[0] ?? null : rows;
            return { data, error: rows.length || state.mode !== "single" ? null : null };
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
          return {
            data: { arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) },
            error: null,
          };
        },
        async remove(paths) {
          for (const p of paths) storage.delete(p);
          return { data: [], error: null };
        },
      }),
    },
  };
}
// Supabase clients expose .storage.from(...): graft the storage API on.
const withStorage = (fake) => ({ ...fake, storage: fake.storage_api });

const shared = makeFake();
const admin = withStorage(shared);
const requestClient = withStorage(shared);

// ── Load the REAL modules through the routing suite's seams ────────────────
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
  // The real server action only READS through these; the fakes answer with
  // empty-but-valid shapes so the turn reaches the real planner and engine.
  "@/lib/operationalAccess": { canOperate: async () => true },
  "@/lib/ai/context": {
    loadOrganizationContext: async () => ({
      classes: [],
      subjects: [],
      counts: { questions: 0, exams: 0 },
      modules: [],
      notes: [],
    }),
    renderContextForModel: () => "",
  },
  "@/lib/admin": { audit: async () => undefined },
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

const engine = requireCompiled(path.join(outDir, "out/lib/ai/engine.js"));
const tools = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));
const { executeTool } = engine;
const { getTool } = tools;
const { NextRequest } = repoRequire("next/server");
const route = requireCompiled(path.join(outDir, "out/app/api/ai/deliverables/[id]/route.js"));
const progressRoute = requireCompiled(path.join(outDir, "out/app/api/ai/progress/[id]/route.js"));
const OTHER_USER = "de000000-0000-4000-8000-000000000d04";

const callProgress = (id) =>
  progressRoute.GET(new NextRequest(`http://localhost/api/ai/progress/${id}`), {
    params: Promise.resolve({ id }),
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

// ── Stub transports: canned DocumentSpec JSON, call-counted ────────────────
const FULL_SPEC = {
  title: "Rapport trimestriel — Mathématiques Grade 5",
  subtitle: "Bilan du premier trimestre 2026",
  cover: true,
  sections: [
    {
      heading: "Synthèse générale",
      blocks: [
        {
          kind: "paragraph",
          text: "Ce rapport présente les résultats du premier trimestre en mathématiques pour la classe de Grade 5. La maîtrise des fractions progresse régulièrement, avec une couverture attendue de x² et des opérations sur les décimaux dès la semaine 4. Le taux de participation aux évaluations formatives atteint 94 %, au-dessus de la visée de 90 % fixée en conseil pédagogique. Les élèves ont montré une meilleure autonomie dans la résolution de problèmes, notamment lors des mises en situation reliant le calcul mental aux applications concrètes de la vie courante.",
        },
        {
          kind: "paragraph",
          text: "L'analyse des copies montre que les erreurs se concentrent sur la conversion entre fractions équivalentes et sur la lecture des tables proportionnelles. Les remédiations engagées en semaines 5 et 7 ont produit une progression mesurable : la part des élèves maîtrisant l'objectif « comparer deux fractions » est passée de 61 % à 82 % en huit semaines. Le travail de groupe en atelier rotatif reste le levier le plus efficace pour les élèves en difficulté, à condition d'être accompagné d'une fiche de synthèse remise à chaque séance.",
        },
        { kind: "bullets", items: ["Progression constante sur les quatre périodes observées, sans régression sur les objectifs déjà acquis.", "Les élèves les plus en difficulté bénéficient d'un suivi hebdomadaire individualisé, documenté dans le cahier de suivi.", "Les supports visuels et les manipulatifs améliorent nettement la compréhension des fractions comparées.", "La coopération par binômes réduit les erreurs de procédure de 18 % par rapport au travail individuel."] },
      ],
    },
    {
      heading: "Résultats par compétence",
      blocks: [
        {
          kind: "paragraph",
          text: "Le tableau ci-dessous répartit les acquis par compétence travaillée pendant le trimestre, avec la tendance observée depuis l'évaluation initiale de septembre. Les trois compétences sous 80 % feront l'objet d'un bloc de remédiation dédié dans le planning du second trimestre.",
        },
        {
          kind: "table",
          rows: [
            ["Compétence", "Maîtrise", "Tendance"],
            ["Fractions", "82 %", "+4 points"],
            ["Géométrie", "76 %", "+2 points"],
            ["Calcul mental", "91 %", "+1 point"],
            ["Résolution de problèmes", "74 %", "+6 points"],
            ["Mesures et unités", "88 %", "+3 points"],
          ],
        },
        {
          kind: "paragraph",
          text: "La compétence « résolution de problèmes » progresse le plus vite mais reste la plus inégale : l'écart entre le premier et le dernier décile se maintient à 29 points. Un protocole d'étayage commun — lecture à voix haute du énoncé, surlignage des données utiles, schéma obligatoire — sera généralisé à toutes les séances de problèmes.",
        },
      ],
    },
    {
      heading: "Observations et retour des familles",
      blocks: [
        {
          kind: "paragraph",
          text: "Les rencontres parents-professeurs de la semaine 9 ont confirmé l'appropriation des devoirs guidés à la maison : 87 % des familles déclarent un accompagnement possible sans aide extérieure. Plusieurs familles ont demandé des exercices complémentaires imprimés pour les vacances ; une sélection différenciée sera envoyée dans le sac à documents la semaine avant la rupture.",
        },
        { kind: "bullets", items: ["Les familles souhaitent davantage d'exemples concrets liés au quotidien.", "Le rythme des évaluations est jugé adapté par 92 % des répondants.", "Deux familles demandent un point individuel sur la table de multiplication : rendez-vous proposé en semaine 11."] },
      ],
    },
    {
      heading: "Plan d'action du second trimestre",
      blocks: [
        { kind: "numbered", items: ["Renforcer les ateliers de fractions deux fois par semaine, avec fiche de synthèse remise à chaque séance.", "Introduire la résolution de problèmes en contexte réel dès la semaine 2, avec schéma obligatoire.", "Organiser une évaluation formative à la semaine 6, puis un point de remédiation groupe entier en semaine 7.", "Envoyer les exercices différenciés de vacances dans le sac à documents avant la rupture.", "Planifier deux rendez-vous parents individuels pour les élèves sous 60 % à la compétence problèmes."] },
        { kind: "paragraph", text: "Ce plan sera révisé à mi-trimestre à partir des données de progression collectées en classe, et le présent rapport sera rediffusé aux familles avec la synthèse des mesures retenues." },
      ],
    },
  ],
};

const THIN_SPEC = {
  title: "Rapport trimestriel — Mathématiques Grade 5",
  subtitle: "Bilan du premier trimestre 2026",
  cover: true,
  sections: [
    { heading: "Synthèse générale", blocks: [{ kind: "paragraph", text: "Courte note." }] },
    { heading: "Résultats par compétence", blocks: [{ kind: "paragraph", text: "Courte note." }] },
    { heading: "Plan d'action du second trimestre", blocks: [{ kind: "paragraph", text: "Courte note." }] },
  ],
};

const transportOf = (specOrFn) => {
  const fn = typeof specOrFn === "function" ? specOrFn : () => specOrFn;
  const calls = [];
  const transport = async (init) => {
    calls.push(init);
    return JSON.stringify(fn(calls.length, init));
  };
  transport.calls = calls;
  return transport;
};

const runTool = (tool, args, extra = {}) =>
  executeTool(
    // Fresh request id per call: each test is its own submission, exactly as
    // the composer sends a new id per message (the engine's replay guard
    // keys on it — reusing one id across tests would replay instead of run).
    { tool, args, actor: ACTOR, scope: { ...SCOPE, requestId: crypto.randomUUID() }, execute: true },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, modelTransport: transportOf(FULL_SPEC), ...extra },
  ).then((v) => ({ value: v }), (e) => ({ error: e }));

const DOC_ARGS = {
  title: "Rapport trimestriel — Mathématiques Grade 5",
  brief: "Bilan du trimestre : progression, compétences, plan d'action.",
  document_type: "report",
  language: "fr",
};

/* ═══ 1. Registry: both tools, correct risk and context ═══════════════════ */

await test("registry: produce_document is an ordinary org write with a model hint", () => {
  const t = getTool("produce_document");
  ok(t, "produce_document must exist");
  eq(t.risk.risk, "ordinary");
  eq(t.risk.writes, true);
  eq(t.risk.permission, "paper_builder.create");
  ok(!t.risk.context, "the org tool must not be context-tagged saas");
  ok(t.modelHint.length > 40);
  ok(t.input.required.includes("title") && t.input.required.includes("brief"));
});

await test("registry: produce_platform_report is context-gated to the SaaS console", () => {
  const t = getTool("produce_platform_report");
  ok(t, "produce_platform_report must exist");
  eq(t.risk.context, "saas");
  eq(t.risk.permission, "platform.manage");
  eq(t.risk.writes, true);
  eq(t.risk.risk, "ordinary");
});

/* ═══ 2. The happy path: author → render → inspect → store → links ════════ */

let happyBytes = null;
let happyRow = null;

await test("produce_document produces a real validated PDF and stores it", async () => {
  const outcome = await runTool("produce_document", DOC_ARGS);
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));
  const links = outcome.value.links ?? [];
  eq(links.length, 2, "a download link and a preview link");
  ok(links[0].href.startsWith("/api/ai/deliverables/"), links[0].href);
  ok(links[1].href.includes("?view=1"), links[1].href);
  ok(/validated 5-page PDF|validated \d+-page PDF/.test(outcome.value.summary), outcome.value.summary);

  const rows = shared.tables.get("ai_deliverables") ?? [];
  eq(rows.length, 1, "exactly one deliverable row");
  happyRow = rows[0];
  eq(happyRow.organization_id, ORG);
  eq(happyRow.user_id, USER);
  eq(happyRow.tool, "produce_document");
  ok(happyRow.pages >= 3, `expected a multi-page document, got ${happyRow.pages}`);
  ok(happyRow.bytes > 10_000, `expected a real file, got ${happyRow.bytes} bytes`);

  // The stored object IS the produced file.
  const stored = [...shared.storage.entries()].find(([p]) => p.includes(ORG));
  ok(stored, "the bucket holds the organization's file");
  happyBytes = stored[1];
  eq(happyBytes.length, happyRow.bytes, "row bytes must match the stored object");

  // Real artifact on disk for the record.
  const evidenceDir = path.join(root, "evidence", "cycle1-document-production");
  mkdirSync(evidenceDir, { recursive: true });
  writeFileSync(path.join(evidenceDir, "rapport-trimestriel-grade5.pdf"), happyBytes);

  // The journal records the execution.
  ok(shared.journal.some((j) => j.table === "ai_executions"), "the engine journaled the run");
});

await test("the produced PDF re-opens: title, headings, footer, page count", async () => {
  const pdfLib = await import("pdf-lib");
  const doc = await pdfLib.PDFDocument.load(happyBytes);
  eq(doc.getPageCount(), happyRow.pages, "pdf-lib page count must match the row");
  ok(doc.getTitle().includes("Math"), `metadata title: ${doc.getTitle()}`);

  const { extractPdfText } = requireCompiled(path.join(outDir, "out/lib/ai/production/validate.js"));
  const text = await extractPdfText(happyBytes);
  eq(text.pages, happyRow.pages, "pdfjs sees the same page count");
  const flat = text.combined.replace(/\s+/g, " ");
  ok(flat.includes("Rapport trimestriel"), "the title is on the page");
  for (const heading of ["Synthèse générale", "Résultats par compétence", "Plan d'action du second trimestre"]) {
    ok(flat.includes(heading), `section heading rendered: ${heading}`);
  }
  ok(flat.includes("Fractions") && flat.includes("82 %"), "the table's cells are extractable");
  ok(flat.includes("Page 2 of"), "footer page numbering is stamped");
  eq(text.perPage.filter((t) => t.trim().length > 40).length, text.pages, "every page (cover included) carries real text");
});

/* ═══ 3. The mandatory QC loop: detect → correct once ══════════════════════ */

await test("a draft that fails page-by-page QC is corrected once, then delivered", async () => {
  const transport = transportOf((call) => (call === 1 ? THIN_SPEC : FULL_SPEC));
  const outcome = await runTool("produce_document", DOC_ARGS, { modelTransport: transport });
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));
  eq(transport.calls.length, 4, "author + verify per attempt, two attempts");
});

await test("when QC keeps failing, nothing is stored and the failure is honest", async () => {
  const before = (shared.tables.get("ai_deliverables") ?? []).length;
  const transport = transportOf(THIN_SPEC);
  const outcome = await runTool("produce_document", DOC_ARGS, { modelTransport: transport });
  const res = outcome.value ?? outcome.error;
  eq(res.ok ?? false, false, "must not claim success");
  eq(res.code, "internal");
  ok(/quality control/i.test(res.summary ?? res.detail ?? res.message ?? ""), res.summary ?? res.detail ?? res.message);
  eq((shared.tables.get("ai_deliverables") ?? []).length, before, "no row written");
  eq(transport.calls.length, 4, "author + verify on both attempts before refusing");
});

/* ═══ 4. Honest limitation: no model credential → unconfigured, no file ═══ */

await test("without a model credential the tool refuses and saves nothing", async () => {
  const before = (shared.tables.get("ai_deliverables") ?? []).length;
  const outcome = await runTool("produce_document", DOC_ARGS, { env: {}, modelTransport: undefined });
  const res = outcome.value ?? outcome.error;
  eq(res.ok ?? false, false);
  eq(res.code, "unconfigured");
  ok(/Nothing was saved/i.test(res.summary ?? res.detail ?? res.message ?? ""), res.summary ?? res.detail ?? res.message);
  eq((shared.tables.get("ai_deliverables") ?? []).length, before, "no row written");
});

/* ═══ 5. Preview: real render + inspection, zero writes ════════════════════ */

await test("preview renders and inspects for real but stores nothing", async () => {
  const before = (shared.tables.get("ai_deliverables") ?? []).length;
  const storageBefore = shared.storage.size;
  const outcome = await executeTool(
    { tool: "produce_document", args: DOC_ARGS, actor: ACTOR, scope: SCOPE, execute: false },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, modelTransport: transportOf(FULL_SPEC) },
  ).then((v) => ({ value: v }), (e) => ({ error: e }));
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true);
  ok(/Preview only/i.test(outcome.value.summary), outcome.value.summary);
  ok(/NOT saved/i.test(outcome.value.summary), "preview must say it was not saved");
  eq(outcome.value.preview?.kind, "analysis");
  ok((outcome.value.preview?.sections?.[0]?.rows ?? []).some((r) => /Pages/.test(r.label)), "the preview shows the real page count");
  eq((shared.tables.get("ai_deliverables") ?? []).length, before, "no row in preview");
  eq(shared.storage.size, storageBefore, "no object in preview");
});

/* ═══ 6. Permission gate and context partition ═════════════════════════════ */

await test("without the permission the document is never produced", async () => {
  const before = shared.storage.size;
  const outcome = await runTool("produce_document", DOC_ARGS, { hasPermission: async () => false });
  const res = outcome.value ?? outcome.error;
  eq(res.code ?? res.error?.code, "permission_denied");
  ok(/paper_builder\.create/.test(res.detail ?? res.message ?? res.error?.message ?? ""), "the message names the missing permission");
  eq(shared.storage.size, before, "nothing stored");
});

await test("the SaaS twin runs in the SaaS context and tags the platform org", async () => {
  const outcome = await executeTool(
    { tool: "produce_platform_report", args: DOC_ARGS, actor: SUPER_ACTOR, scope: SAAS_SCOPE, execute: true },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, modelTransport: transportOf(FULL_SPEC) },
  ).then((v) => ({ value: v }), (e) => ({ error: e }));
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));
  const rows = shared.tables.get("ai_deliverables") ?? [];
  const saasRow = rows.find((r) => r.tool === "produce_platform_report");
  ok(saasRow, "the SaaS report row exists");
  eq(saasRow.organization_id, PLATFORM_ORG, "tagged with the platform organization");
});

await test("context partition: each tool refuses the other context", async () => {
  const inOrg = await runTool("produce_platform_report", DOC_ARGS);
  const orgRes = inOrg.value ?? inOrg.error;
  eq(orgRes.code ?? orgRes.error?.code, "permission_denied");
  ok(/organization workspace/.test(orgRes.detail ?? orgRes.message ?? orgRes.error?.message ?? ""));

  const inSaaS = await executeTool(
    { tool: "produce_document", args: DOC_ARGS, actor: SUPER_ACTOR, scope: SAAS_SCOPE, execute: true },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, modelTransport: transportOf(FULL_SPEC) },
  ).then((v) => ({ value: v }), (e) => ({ error: e }));
  const saasRes = inSaaS.value ?? inSaaS.error;
  eq(saasRes.code ?? saasRes.error?.code, "permission_denied");
  ok(/organization operation/.test(saasRes.detail ?? saasRes.message ?? saasRes.error?.message ?? ""));
});

/* ═══ 7. The download route: authorization + exact-bytes streaming ═════════ */

const callRoute = (id, url) =>
  route.GET(new NextRequest(url ?? `http://localhost/api/ai/deliverables/${id}`), { params: Promise.resolve({ id }) });

await test("download: an org member gets the exact stored bytes as an attachment", async () => {
  const res = await callRoute(happyRow.id);
  eq(res.status, 200);
  ok(res.headers.get("content-type")?.includes("application/pdf"), res.headers.get("content-type"));
  const cd = res.headers.get("content-disposition") ?? "";
  ok(cd.startsWith("attachment;"), cd);
  ok(cd.includes(happyRow.filename), `filename in disposition: ${cd}`);
  const body = new Uint8Array(await res.arrayBuffer());
  eq(body.length, happyBytes.length, "streamed length must match the stored object");
  ok(Buffer.from(body).equals(Buffer.from(happyBytes)), "streamed bytes must be identical to the produced file");
});

await test("preview link streams the same PDF inline", async () => {
  const res = await callRoute(happyRow.id, `http://localhost/api/ai/deliverables/${happyRow.id}?view=1`);
  eq(res.status, 200);
  ok((res.headers.get("content-disposition") ?? "").startsWith("inline;"), res.headers.get("content-disposition"));
  const body = new Uint8Array(await res.arrayBuffer());
  ok(Buffer.from(body).equals(Buffer.from(happyBytes)), "inline body identical");
});

await test("tenant isolation: another organization's session gets 404, never the file", async () => {
  const savedSession = routeSession;
  const savedOrg = routeOrg;
  routeOrg = { id: OTHER_ORG };
  try {
    const res = await callRoute(happyRow.id);
    eq(res.status, 404, "cross-tenant read must look like not-found");
  } finally {
    routeSession = savedSession;
    routeOrg = savedOrg;
  }
});

await test("no session → 401; malformed id → 404", async () => {
  const saved = routeSession;
  routeSession = null;
  try {
    const res = await callRoute(happyRow.id);
    eq(res.status, 401);
  } finally {
    routeSession = saved;
  }
  const bad = await callRoute("not-a-uuid");
  eq(bad.status, 404);
});

/* ═══ 8. DOCX: real Word file, reopened with mammoth, downloaded ══════════ */

let docxBytes = null;
let docxRow = null;

await test("produce_document (docx) stores a real Word file validated with mammoth", async () => {
  const stages = [];
  const outcome = await runTool("produce_document", { ...DOC_ARGS, format: "docx" }, {
    onProgress: async (e) => stages.push(e.stage),
  });
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));

  const rows = shared.tables.get("ai_deliverables") ?? [];
  docxRow = rows.find((r) => r.format === "docx");
  ok(docxRow, "a DOCX row exists");
  eq(docxRow.filename.endsWith(".docx"), true, docxRow.filename);
  const stored = [...shared.storage.entries()].find(([p]) => p === docxRow.path);
  ok(stored, "the DOCX object is in the bucket");
  docxBytes = stored[1];
  // ZIP package magic (a .docx is an OOXML zip).
  eq(docxBytes[0], 0x50, "PK zip magic byte 1");
  eq(docxBytes[1], 0x4b, "PK zip magic byte 2");

  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(docxBytes) });
  ok(value.includes("Rapport trimestriel"), "title re-opened from the DOCX");
  for (const heading of ["Synthèse générale", "Résultats par compétence", "Plan d'action du second trimestre"]) {
    ok(value.includes(heading), `section heading re-opened: ${heading}`);
  }
  ok(value.includes("Fractions") && value.includes("82 %"), "table cells re-opened");
  ok(value.length > 800, `body length: ${value.length}`);

  // Exactly one link — DOCX has no browser preview, and none is faked.
  eq(outcome.value.links.length, 1, "download link only");
  ok(outcome.value.links[0].href.startsWith("/api/ai/deliverables/"));
  eq(outcome.value.summary.includes("DOCX"), true, outcome.value.summary);

  // Real pipeline stages were reported while it ran.
  for (const stage of ["authoring", "constructing", "validating", "storing"]) {
    ok(stages.includes(stage), `progress stage emitted: ${stage}`);
  }

  const evidenceDir = path.join(root, "evidence", "cycle1-document-production");
  mkdirSync(evidenceDir, { recursive: true });
  writeFileSync(path.join(evidenceDir, "rapport-trimestriel-grade5.docx"), docxBytes);
});

await test("DOCX download: correct content type, exact bytes, no fake inline preview", async () => {
  const res = await callRoute(docxRow.id);
  eq(res.status, 200);
  ok(
    res.headers.get("content-type")?.includes("wordprocessingml"),
    res.headers.get("content-type"),
  );
  ok((res.headers.get("content-disposition") ?? "").startsWith("attachment;"));
  const body = new Uint8Array(await res.arrayBuffer());
  ok(Buffer.from(body).equals(Buffer.from(docxBytes)), "streamed DOCX identical to the stored object");

  // ?view=1 must NOT pretend Word has a browser viewer.
  const inline = await callRoute(docxRow.id, `http://localhost/api/ai/deliverables/${docxRow.id}?view=1`);
  eq(inline.status, 200);
  ok((inline.headers.get("content-disposition") ?? "").startsWith("attachment;"), inline.headers.get("content-disposition"));
});

await test("DOCX quality control corrects a thin draft exactly once", async () => {
  const before = (shared.tables.get("ai_deliverables") ?? []).length;
  const transport = transportOf((call) => (call === 1 ? THIN_SPEC : FULL_SPEC));
  const outcome = await runTool("produce_document", { ...DOC_ARGS, format: "docx" }, { modelTransport: transport });
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true);
  eq(transport.calls.length, 4, "author + verify per attempt, two attempts");
  eq((shared.tables.get("ai_deliverables") ?? []).length, before + 1, "exactly one corrected file stored");
});

/* ═══ 9. XLSX: real workbook, reopened with @e965/xlsx, downloaded ════════ */

let xlsxBytes = null;
let xlsxRow = null;

await test("produce_document (xlsx) stores a real workbook validated with the platform reader", async () => {
  const stages = [];
  const outcome = await runTool("produce_document", { ...DOC_ARGS, format: "xlsx" }, {
    onProgress: async (e) => stages.push(e.stage),
  });
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));

  const rows = shared.tables.get("ai_deliverables") ?? [];
  xlsxRow = rows.find((r) => r.format === "xlsx");
  ok(xlsxRow, "an XLSX row exists");
  eq(xlsxRow.filename.endsWith(".xlsx"), true, xlsxRow.filename);
  const stored = [...shared.storage.entries()].find(([p]) => p === xlsxRow.path);
  ok(stored, "the XLSX object is in the bucket");
  xlsxBytes = stored[1];
  eq(xlsxBytes[0], 0x50, "PK zip magic byte 1");

  const XLSX = await import("@e965/xlsx");
  const wb = XLSX.read(xlsxBytes, { type: "array" });
  // Cover sheet carries the title; one sheet per section.
  const cover = wb.Sheets[wb.SheetNames[0]];
  const coverText = XLSX.utils.sheet_to_json(cover, { header: 1, raw: false, defval: "" }).flat().join(" ");
  ok(coverText.includes("Rapport trimestriel"), "title re-opened from the workbook");
  for (const heading of ["Synthèse générale", "Résultats par compétence", "Plan d'action du second trimestre"]) {
    ok(wb.SheetNames.some((n) => n.includes(heading.slice(0, 20))), `section sheet present: ${heading}`);
  }
  const allCells = wb.SheetNames
    .map((n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: "" }).flat().join(" "))
    .join(" ");
  ok(allCells.includes("Fractions") && allCells.includes("82 %"), "table cells re-opened");
  ok(allCells.length > 500, `workbook text length: ${allCells.length}`);

  eq(outcome.value.links.length, 1, "download link only (no spreadsheet preview)");
  eq(outcome.value.summary.includes("XLSX"), true, outcome.value.summary);
  for (const stage of ["authoring", "constructing", "validating", "storing"]) {
    ok(stages.includes(stage), `progress stage emitted: ${stage}`);
  }

  const evidenceDir = path.join(root, "evidence", "cycle1-document-production");
  writeFileSync(path.join(evidenceDir, "rapport-trimestriel-grade5.xlsx"), xlsxBytes);
});

await test("XLSX download: correct content type and exact bytes", async () => {
  const res = await callRoute(xlsxRow.id);
  eq(res.status, 200);
  ok(res.headers.get("content-type")?.includes("spreadsheetml"), res.headers.get("content-type"));
  ok((res.headers.get("content-disposition") ?? "").startsWith("attachment;"));
  const body = new Uint8Array(await res.arrayBuffer());
  ok(Buffer.from(body).equals(Buffer.from(xlsxBytes)), "streamed XLSX identical to the stored object");
});

/* ═══ 10. Both contexts: SaaS twin produces a real XLSX with real stages ══ */

await test("SaaS context: produce_platform_report (xlsx) stores under the platform org", async () => {
  const stages = [];
  const outcome = await executeTool(
    { tool: "produce_platform_report", args: { ...DOC_ARGS, format: "xlsx" }, actor: SUPER_ACTOR, scope: SAAS_SCOPE, execute: true },
    {
      hasPermission: async () => true, admin, supabase: requestClient, env: ENV,
      modelTransport: transportOf(FULL_SPEC),
      onProgress: async (e) => stages.push(e.stage),
    },
  ).then((v) => ({ value: v }), (e) => ({ error: e }));
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));
  const rows = shared.tables.get("ai_deliverables") ?? [];
  const saasRow = rows.find((r) => r.tool === "produce_platform_report" && r.format === "xlsx");
  ok(saasRow, "the SaaS XLSX row exists");
  eq(saasRow.organization_id, PLATFORM_ORG, "tagged with the platform organization");
  eq(saasRow.filename.endsWith(".xlsx"), true);
  for (const stage of ["authoring", "constructing", "validating", "storing"]) {
    ok(stages.includes(stage), `SaaS progress stage emitted: ${stage}`);
  }
  // And the real workbook re-opens.
  const XLSX = await import("@e965/xlsx");
  const stored = [...shared.storage.entries()].find(([p]) => p === saasRow.path);
  const wb = XLSX.read(stored[1], { type: "array" });
  ok(wb.SheetNames.length >= 4, `cover + sections: ${wb.SheetNames.join(", ")}`);
});

/* ═══ 11. Truthful live progress through an actual assistant task ═════════ */

await test("the real server action reports real progress stages end to end", async () => {
  const actions = requireCompiled(path.join(outDir, "out/app/dashboard/ai/actions.js"));
  const REQ = crypto.randomUUID();
  shared.progressWrites.length = 0;

  // A rules-routed instruction — no model needed — runs through the REAL
  // runAssistant: starting → planning → running(step) → complete, each write
  // produced by the code point it names.
  const turn = await actions.runAssistant({
    instruction: "Crée une compétition",
    mode: "execute",
    requestId: REQ,
  });
  ok(!turn.error, `unexpected turn error: ${turn.error ?? ""}`);
  eq(turn.executed.length, 1, JSON.stringify(turn.executed));
  eq(turn.executed[0].ok, true, JSON.stringify(turn.executed[0]));

  const stages = shared.progressWrites.map((w) => w.stage);
  eq(stages[0], "starting", `sequence: ${stages.join(" → ")}`);
  eq(stages[1], "planning", `sequence: ${stages.join(" → ")}`);
  eq(stages[2], "running", `sequence: ${stages.join(" → ")}`);
  eq(stages[stages.length - 1], "complete", `sequence: ${stages.join(" → ")}`);
  const running = shared.progressWrites.find((w) => w.stage === "running");
  ok(/competition/i.test(running.detail ?? ""), `running detail names the operation: ${running.detail}`);
  eq(running.steps_done, 1);
  eq(running.steps_total, 1);
  const final = shared.progressWrites[shared.progressWrites.length - 1];
  eq(final.status, "done");
  eq(final.id, REQ, "row id is the submission's requestId");
  eq(final.user_id, USER);
});

await test("the progress route serves the submitter's own row and nobody else's", async () => {
  const REQ = [...shared.progressWrites].reverse().find((w) => w.status === "done")?.id;
  ok(REQ, "a completed progress row exists");

  const res = await callProgress(REQ);
  eq(res.status, 200);
  const row = await res.json();
  eq(row.status, "done");
  eq(row.stage, "complete");
  ok(typeof row.updatedAt === "string" && row.updatedAt.length > 10, "real timestamp");

  // Another user's session gets 404 — progress is per-submitting-user.
  const saved = routeSession;
  routeSession = { ...saved, user: { id: OTHER_USER, email: "other@example.org" } };
  try {
    const denied = await callProgress(REQ);
    eq(denied.status, 404);
  } finally {
    routeSession = saved;
  }
  const bad = await callProgress("not-a-uuid");
  eq(bad.status, 404);
});

/* ═══ 12. Regression: the pre-existing suites still describe the registry ══ */

/* ═══ Cycle 4: PPTX — a real PowerPoint, reopened slide by slide ════════ */

const PPTX_SPEC = {
  title: "Présentation trimestrielle — Mathématiques Grade 5",
  subtitle: "Bilan et plan d'action du premier trimestre 2026",
  cover: true,
  sections: [
    {
      heading: "Bilan du trimestre",
      blocks: [
        {
          kind: "paragraph",
          text: "Le premier trimestre en mathématiques confirme la progression des élèves de Grade 5 sur les fractions et le calcul mental. La participation aux évaluations formatives atteint 94 %, au-dessus de la visée de 90 % fixée en conseil pédagogique, et les remédiations des semaines 5 et 7 ont produit un gain mesurable sur l'objectif « comparer deux fractions ».",
        },
        {
          kind: "bullets",
          items: [
            "Maîtrise des fractions en progression constante sur les quatre périodes observées.",
            "Atelier rotatif : le levier le plus efficace pour les élèves en difficulté.",
            "Suivi hebdomadaire individualisé pour les élèves les plus en difficulté.",
          ],
        },
      ],
    },
    {
      heading: "Résultats par compétence",
      blocks: [
        {
          kind: "table",
          rows: [
            ["Compétence", "Maîtrise", "Tendance"],
            ["Fractions", "82 %", "+4 points"],
            ["Géométrie", "76 %", "+2 points"],
            ["Calcul mental", "91 %", "+1 point"],
          ],
        },
        {
          kind: "chart",
          chart: "bar",
          title: "Maîtrise par compétence",
          labels: ["Fractions", "Géométrie", "Calcul mental"],
          series: [{ name: "Maîtrise", values: [82, 76, 91] }],
        },
      ],
    },
    {
      heading: "Plan d'action du second trimestre",
      blocks: [
        {
          kind: "numbered",
          items: [
            "Ateliers de fractions deux fois par semaine avec fiche de synthèse.",
            "Résolution de problèmes en contexte réel dès la semaine 2.",
            "Évaluation formative à la semaine 6 puis point de remédiation en semaine 7.",
          ],
        },
        {
          kind: "paragraph",
          text: "Ce plan sera révisé à mi-trimestre à partir des données de progression collectées en classe, et la présentation sera rediffusée en conseil pédagogique avec la synthèse des mesures retenues pour chaque compétence travaillée.",
        },
      ],
    },
  ],
};

let pptxBytes = null;
let pptxRow = null;

await test("produce_document (pptx) stores a real presentation and QC reopens its slides", async () => {
  const stages = [];
  const outcome = await runTool("produce_document", { ...DOC_ARGS, format: "pptx" }, {
    modelTransport: transportOf(PPTX_SPEC),
    onProgress: async (e) => stages.push(e.stage),
  });
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));

  pptxRow = (shared.tables.get("ai_deliverables") ?? []).find((r) => r.format === "pptx");
  ok(pptxRow, "a PPTX row exists");
  eq(pptxRow.filename.endsWith(".pptx"), true, pptxRow.filename);
  const stored = [...shared.storage.entries()].find(([p]) => p === pptxRow.path);
  ok(stored, "the PPTX object is in the bucket");
  pptxBytes = stored[1];
  // ZIP package magic (a .pptx is an OOXML zip).
  eq(pptxBytes[0], 0x50, "PK zip magic byte 1");
  eq(pptxBytes[1], 0x4b, "PK zip magic byte 2");

  // Independent reopen — the slides and the chart part really exist.
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(Buffer.from(pptxBytes));
  const slideNames = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
  // cover + 3 sections; the chart section continues onto its own slide.
  eq(slideNames.length, 5, `cover + 3 sections (+ chart slide), got: ${slideNames.join(", ")}`);
  let slideText = "";
  const decodeXml = (t) =>
    t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  for (const name of slideNames) {
    const xml = await zip.files[name].async("string");
    for (const m of xml.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)) slideText += decodeXml(m[1]) + "\n";
  }
  ok(slideText.includes("Présentation trimestrielle"), "title slide carries the title");
  for (const heading of ["Bilan du trimestre", "Résultats par compétence", "Plan d'action du second trimestre"]) {
    ok(slideText.includes(heading), `heading on its own slide: ${heading}`);
  }
  ok(slideText.includes("Fractions") && slideText.includes("82"), "table cells reach the slides");
  ok(slideText.includes("Maîtrise des fractions"), "paragraph text reaches the slides");
  const chartParts = Object.keys(zip.files).filter((f) => /^ppt\/charts\/chart\d+\.xml$/.test(f));
  eq(chartParts.length, 1, `a real chart part must exist: ${chartParts.join(", ")}`);
  const chartXml = decodeXml(await zip.files[chartParts[0]].async("string"));
  ok(chartXml.includes("Fractions"), "chart carries its real category labels");

  // The summary reports the true slide count — never a page or sheet count.
  ok(/5 slides/.test(outcome.value.summary), outcome.value.summary);
  ok(!/sheets/.test(outcome.value.summary), `no spreadsheet wording for slides: ${outcome.value.summary}`);
  eq(outcome.value.links.length, 1, "download link only — PPTX has no browser preview");
  eq(outcome.value.summary.includes("PPTX"), true, outcome.value.summary);
  for (const stage of ["authoring", "constructing", "validating", "storing"]) {
    ok(stages.includes(stage), `progress stage emitted: ${stage}`);
  }

  const evidenceDir = path.join(root, "evidence", "cycle4-pptx");
  mkdirSync(evidenceDir, { recursive: true });
  writeFileSync(path.join(evidenceDir, "presentation-trimestrielle-grade5.pptx"), pptxBytes);
});

await test("PPTX download: correct content type, exact bytes, no fake inline preview", async () => {
  const res = await callRoute(pptxRow.id);
  eq(res.status, 200);
  ok(
    res.headers.get("content-type")?.includes("presentationml"),
    res.headers.get("content-type"),
  );
  ok((res.headers.get("content-disposition") ?? "").startsWith("attachment;"));
  const body = new Uint8Array(await res.arrayBuffer());
  ok(Buffer.from(body).equals(Buffer.from(pptxBytes)), "streamed PPTX identical to the stored object");

  const inline = await callRoute(pptxRow.id, `http://localhost/api/ai/deliverables/${pptxRow.id}?view=1`);
  eq(inline.status, 200);
  ok((inline.headers.get("content-disposition") ?? "").startsWith("attachment;"), "no fake browser preview for slides");
});

await test("PPTX preview: real render + real slide inspection, zero writes", async () => {
  const before = (shared.tables.get("ai_deliverables") ?? []).length;
  const storageBefore = shared.storage.size;
  const outcome = await executeTool(
    { tool: "produce_document", args: { ...DOC_ARGS, format: "pptx" }, actor: ACTOR, scope: SCOPE, execute: false },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, modelTransport: transportOf(PPTX_SPEC) },
  ).then((v) => ({ value: v }), (e) => ({ error: e }));
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));
  ok(/Preview only/i.test(outcome.value.summary), outcome.value.summary);
  ok(/NOT saved/i.test(outcome.value.summary), "preview must say it was not saved");
  ok(/5-slide PPTX/.test(outcome.value.summary), outcome.value.summary);
  eq(outcome.value.preview?.kind, "analysis");
  ok((outcome.value.preview?.sections?.[0]?.rows ?? []).some((r) => /Slides/.test(r.label)), JSON.stringify(outcome.value.preview));
  eq((shared.tables.get("ai_deliverables") ?? []).length, before, "no row in preview");
  eq(shared.storage.size, storageBefore, "no object in preview");
});

await test("SaaS context: produce_platform_report (pptx) stores under the platform org", async () => {
  const outcome = await executeTool(
    { tool: "produce_platform_report", args: { ...DOC_ARGS, format: "pptx" }, actor: SUPER_ACTOR, scope: SAAS_SCOPE, execute: true },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, modelTransport: transportOf(PPTX_SPEC) },
  ).then((v) => ({ value: v }), (e) => ({ error: e }));
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));
  const row = (shared.tables.get("ai_deliverables") ?? []).find((r) => r.tool === "produce_platform_report" && r.format === "pptx");
  ok(row, "the SaaS PPTX row exists");
  eq(row.organization_id, PLATFORM_ORG, "tagged with the platform organization");
  eq(row.filename.endsWith(".pptx"), true, row.filename);
  const stored = [...shared.storage.entries()].find(([p]) => p === row.path);
  ok(stored && stored[1][0] === 0x50 && stored[1][1] === 0x4b, "stored bytes are a real OOXML zip");
});

/* ═══ Cycle 4: a chart block reaches every format (never dropped) ═══════ */

const CHART_SPEC = {
  title: "Maîtrise des compétences",
  cover: false,
  sections: [
    {
      heading: "Synthèse chiffrée",
      blocks: [
        {
          kind: "paragraph",
          text: "Répartition de la maîtrise par compétence à la fin du trimestre, mesurée sur les évaluations formatives de la période. Les quatre compétences travaillées en classe entière sont représentées ci-dessous avec la part d'élèves ayant atteint l'objectif visé. Les écarts les plus nets s'observent entre le calcul mental, solidement maîtrisé, et la résolution de problèmes, qui reste le point d'appui du plan de remédiation du second trimestre.",
        },
        {
          kind: "bullets",
          items: [
            "Calcul mental : objectif atteint par la très grande majorité de la classe, à consolider enRoutine quotidienne.",
            "Résolution de problèmes : atelier hebdomadaire dédié dès la semaine 2 du second trimestre.",
            "Géométrie : manipulations et schémas obligatoires pour ancrer les propriétés étudiées.",
          ],
        },
        {
          kind: "chart",
          chart: "bar",
          title: "Maîtrise par compétence",
          labels: ["Fractions", "Géométrie", "Calcul mental", "Problèmes"],
          series: [{ name: "Maîtrise", values: [82, 76, 91, 74] }],
        },
      ],
    },
  ],
};

await test("parseDocumentSpec: chart blocks parse with bounded labels and finite values", async () => {
  const { parseDocumentSpec, chartRows } = requireCompiled(path.join(outDir, "out/lib/ai/production/authoring.js"));
  const many = Array.from({ length: 15 }, (_, i) => `Sujet ${i + 1}`);
  const parsed = parseDocumentSpec({
    title: "T",
    sections: [{
      heading: "S",
      blocks: [
        { kind: "chart", chart: "line", title: "Tendance", labels: many, series: [{ name: "Série", values: many.map((_, i) => i) }] },
        { kind: "chart", chart: "pie", labels: ["A", "B"], series: [{ name: "Part", values: [60, "oops"] }] },
      ],
    }],
  });
  const line = parsed.sections[0].blocks[0];
  eq(line.kind, "chart");
  ok(line.labels.length <= 12, `labels are bounded: ${line.labels.length}`);
  ok(line.series[0].values.every((v) => typeof v === "number" && Number.isFinite(v)), "values stay finite");
  // The pie whose series carried a corrupt value is DROPPED — a half-filled
  // chart would render as a lie about the data.
  eq(parsed.sections[0].blocks.length, 1, "the corrupt chart must never reach a renderer");
  // The data-table fallback renders finite values and leaves corrupt ones blank.
  const rows = chartRows({ kind: "chart", chart: "pie", labels: ["A", "B"], series: [{ name: "Part", values: [60, NaN] }] });
  eq(rows[0], ["Chart", "Part"], "chart rows header");
  eq(rows[1], ["A", "60"], "finite value rendered");
  eq(rows[2][1], "", "a non-finite value renders as an empty cell, never a fake number");
});

await test("a chart block reaches DOCX, XLSX and PDF as its real data table", async () => {
  const { renderDocumentDocx } = requireCompiled(path.join(outDir, "out/lib/ai/production/docxWriter.js"));
  const { renderDocumentXlsx } = requireCompiled(path.join(outDir, "out/lib/ai/production/xlsxWriter.js"));
  const { renderDocumentPdf } = requireCompiled(path.join(outDir, "out/lib/ai/production/reportPdf.js"));
  const { validateDocumentDocx, validateDocumentXlsx, validateDocumentPdf } = requireCompiled(
    path.join(outDir, "out/lib/ai/production/validate.js"),
  );

  const docx = await renderDocumentDocx(CHART_SPEC, { dateLabel: "18 décembre 2026" });
  const docxQc = await validateDocumentDocx(docx.bytes, CHART_SPEC);
  ok(docxQc.ok, `docx QC: ${docxQc.problems.join("; ")}`);
  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(docx.bytes) });
  ok(value.includes("Fractions") && value.includes("91"), `chart data reaches the DOCX: ${value.slice(0, 400)}`);

  const xlsx = renderDocumentXlsx(CHART_SPEC, { dateLabel: "18 décembre 2026" });
  const xlsxQc = await validateDocumentXlsx(xlsx.bytes, CHART_SPEC);
  ok(xlsxQc.ok, `xlsx QC: ${xlsxQc.problems.join("; ")}`);
  const XLSX = await import("@e965/xlsx");
  const wb = XLSX.read(xlsx.bytes, { type: "array" });
  const cells = wb.SheetNames.flatMap((n) =>
    XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: "" }).flat(),
  ).map(String);
  ok(cells.some((c) => c.includes("Fractions")) && cells.some((c) => c.includes("74")), `chart data reaches the XLSX: ${cells.filter((c) => /Fractions|74/.test(c)).join(" | ")}`);

  const pdf = await renderDocumentPdf(CHART_SPEC, { dateLabel: "18 décembre 2026" });
  const pdfQc = await validateDocumentPdf(pdf.bytes, CHART_SPEC);
  ok(pdfQc.ok, `pdf QC: ${pdfQc.problems.join("; ")}`);
});

await test("PPTX format plumbing: content type, filename and tool hints", async () => {
  const { contentTypeFor, deliverableFilename } = requireCompiled(path.join(outDir, "out/lib/ai/production/store.js"));
  eq(contentTypeFor("pptx"), "application/vnd.openxmlformats-officedocument.presentationml.presentation");
  ok(deliverableFilename("Rapport trimestriel", "pptx").endsWith(".pptx"), deliverableFilename("Rapport trimestriel", "pptx"));
  const { TOOLS } = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));
  const orgTool = TOOLS.find((t) => t.name === "produce_document");
  const saasTool = TOOLS.find((t) => t.name === "produce_platform_report");
  for (const tool of [orgTool, saasTool]) {
    ok(tool, "the production tool exists");
    ok(/pptx/.test(tool.modelHint ?? ""), `${tool.name} modelHint teaches pptx: ${tool.modelHint}`);
    ok(/PPTX/.test(tool.description ?? ""), `${tool.name} description mentions PPTX`);
    ok(/pptx/.test(String(tool.input?.properties?.format?.description ?? tool.args?.format?.description ?? "")), `${tool.name} format enum teaches pptx`);
  }
});

/* ═══ 9. The user-reported production case: Grade 7 fractions worksheet ══ */

const WORKSHEET_SPEC = {
  title: "Grade 7 Mathematics — Fractions Worksheet",
  subtitle: "Unit 3 · Equivalent fractions, ordering and operations",
  cover: true,
  sections: [
    {
      heading: "Instructions",
      blocks: [
        {
          kind: "paragraph",
          text: "This worksheet covers the Grade 7 fractions unit end to end: simplifying a fraction to lowest terms, building equivalent fractions with a common denominator, comparing and ordering fractions on the number line, and adding or subtracting fractions with unlike denominators. Work each exercise in the space provided, show every step of the common-denominator procedure, and check your answers against the answer key on the last page before handing in the sheet.",
        },
        {
          kind: "bullets",
          items: [
            "Write every fraction in lowest terms unless the exercise says otherwise.",
            "Show the common denominator you chose for each addition or subtraction.",
            "Use the number line sketches to justify the order you give for comparing fractions.",
            "Challenge problems are optional but earn an extra mark toward the weekly quiz.",
          ],
        },
      ],
    },
    {
      heading: "Exercises",
      blocks: [
        {
          kind: "paragraph",
          text: "Simplify each fraction, then order the group from least to greatest. For the addition and subtraction items, find the least common denominator first, rewrite each fraction, and simplify the final result completely.",
        },
        {
          kind: "numbered",
          items: [
            "Simplify 18/24 to lowest terms and state the greatest common divisor you used.",
            "Build two fractions equivalent to 3/5 with denominators 15 and 40.",
            "Order 5/6, 7/10 and 2/3 from least to greatest using common denominators.",
            "Compute 3/4 + 2/9 and simplify the result.",
            "Compute 7/8 - 5/12 and simplify the result.",
            "A recipe needs 2/3 cup of sugar; you have 3/4 cup. How much sugar do you have left?",
            "Compare 4/9 and 5/12 with the <, > or = symbol and justify your choice.",
            "Express 0.625 as a fraction in lowest terms, then rename it with denominator 40.",
          ],
        },
      ],
    },
    {
      heading: "Challenge Problems",
      blocks: [
        {
          kind: "paragraph",
          text: "These two problems combine several skills from the unit. Attempt them after the exercises are complete; write a full explanation, not only the final number, because the reasoning is worth half of the marks on this section of the sheet.",
        },
        {
          kind: "numbered",
          items: [
            "A water tank is 5/8 full. After adding 7/20 of its capacity, what fraction of the tank is now full? Give the answer in lowest terms.",
            "Find two unit fractions whose sum is 5/6 and explain how you found them using a common denominator of 30.",
          ],
        },
      ],
    },
    {
      heading: "Answer Key",
      blocks: [
        {
          kind: "paragraph",
          text: "Answers for the exercises and the challenge problems are listed below. Mark your own work after you have completed the whole sheet: a correct final answer with no working earns half credit, and an incorrect final answer with correct method earns half credit as well.",
        },
        {
          kind: "bullets",
          items: [
            "1. 18/24 = 3/4, greatest common divisor 6.",
            "2. Equivalents of 3/5 include 9/15 and 24/40.",
            "3. Order: 7/10 < 2/3 < 5/6.",
            "4. 3/4 + 2/9 = 35/36.",
            "5. 7/8 - 5/12 = 11/24.",
            "6. 3/4 - 2/3 = 1/12 of a cup left.",
            "7. 4/9 < 5/12 because 48/108 < 45/108 is false: 4/9 = 48/108 and 5/12 = 45/108, so 5/12 is smaller — recheck with denominator 36.",
            "8. 0.625 = 5/8 = 25/40.",
          ],
        },
      ],
    },
  ],
};

await test("Grade 7 fractions worksheet: produced, reopened, QC-inspected, stored, downloadable", async () => {
  const transport = transportOf(WORKSHEET_SPEC);
  const outcome = await runTool(
    "produce_document",
    {
      ...DOC_ARGS,
      title: WORKSHEET_SPEC.title,
      brief:
        "Grade 7 worksheet on fractions: simplify, build equivalents, compare and order fractions, add and subtract with unlike denominators, plus challenge problems and a full answer key.",
      document_type: "worksheet",
      language: "en",
      audience: "Grade 7 class",
    },
    { modelTransport: transport },
  );
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));
  ok(/Inspection:/.test(outcome.value.summary ?? ""), `visual/layout QC must have run: ${outcome.value.summary}`);
  eq((outcome.value.links ?? []).length, 2, "a download link and a preview link");

  // The file was really stored for this organization.
  const rows = shared.tables.get("ai_deliverables") ?? [];
  const wsRow = rows.filter((r) => r.title === WORKSHEET_SPEC.title).pop();
  ok(wsRow, "the worksheet deliverable row exists");
  eq(wsRow.organization_id, ORG);
  const storedBytes = shared.storage.get(wsRow.path);
  ok(storedBytes, "the worksheet object is in the bucket");
  eq(storedBytes.length, wsRow.bytes, "row bytes match the stored object");

  // Reopen after generation: metadata with pdf-lib, text page by page with pdfjs.
  const pdfLib = await import("pdf-lib");
  const doc = await pdfLib.PDFDocument.load(storedBytes);
  eq(doc.getPageCount(), wsRow.pages, "pdf-lib page count must match the row");
  ok((doc.getTitle() ?? "").includes("Fractions"), `metadata title: ${doc.getTitle()}`);

  const { extractPdfText, validateDocumentPdf } = requireCompiled(path.join(outDir, "out/lib/ai/production/validate.js"));
  const text = await extractPdfText(storedBytes);
  eq(text.pages, wsRow.pages, "pdfjs sees the same page count as the store");
  const flat = text.combined.replace(/\s+/g, " ");
  for (const needle of [
    "Grade 7 Mathematics",
    "Fractions Worksheet",
    "Instructions",
    "Exercises",
    "Challenge Problems",
    "Answer Key",
  ]) {
    ok(flat.includes(needle), `worksheet content rendered: ${needle} — ${flat.slice(0, 240)}`);
  }
  ok(/3\/4/.test(flat) && /denominator/i.test(flat), "the fraction exercises are real extractable text");
  ok(text.perPage.every((t) => t.trim().length > 20), "every page (cover included) carries real text");

  // The QC gate re-opens the same bytes and passes them for real.
  const qc = await validateDocumentPdf(storedBytes, WORKSHEET_SPEC);
  ok(qc.ok, `worksheet QC: ${qc.problems.join("; ")}`);
  eq(qc.pages, wsRow.pages, "QC page count matches the stored row");

  // The stored file downloads as an exact-byte attachment.
  const res = await callRoute(wsRow.id);
  eq(res.status, 200);
  ok((res.headers.get("content-disposition") ?? "").startsWith("attachment;"), "attachment disposition");
  const body = new Uint8Array(await res.arrayBuffer());
  eq(body.length, storedBytes.length, "downloaded length matches the stored object");
  ok(Buffer.from(body).equals(Buffer.from(storedBytes)), "downloaded bytes are identical");
});

await test("registry counts: 89 tools, both production tools included", () => {
  const { TOOLS, toolsForPermissions } = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));
  eq(TOOLS.length, 89);
  eq(toolsForPermissions(() => true).length, 89);
});

console.log(`\n${n} checks passed — document production (cycle 1) verified against real generated PDFs.`);
rmSync(outDir, { recursive: true, force: true });
