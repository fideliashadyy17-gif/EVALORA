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
    { tool, args, actor: ACTOR, scope: SCOPE, execute: true },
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
  eq(transport.calls.length, 2, "one failed draft + one corrected draft");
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
  eq(transport.calls.length, 2, "both attempts were made before refusing");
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
  eq(transport.calls.length, 2, "one failed draft + one corrected draft");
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

await test("registry counts: 76 tools, both production tools included", () => {
  const { TOOLS, toolsForPermissions } = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));
  eq(TOOLS.length, 76);
  eq(toolsForPermissions(() => true).length, 76);
});

console.log(`\n${n} checks passed — document production (cycle 1) verified against real generated PDFs.`);
rmSync(outDir, { recursive: true, force: true });
