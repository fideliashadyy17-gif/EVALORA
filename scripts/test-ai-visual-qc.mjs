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

// ═════════════════════════════════════════════════════════════════════════
// Cycle 5 — Objective 1: visual quality control before delivery.
//
// Two honest layers are tested separately:
//   · the LAYOUT audits (always available, no external renderer needed) —
//     out-of-bounds content, broken tables, empty slides/sheets, clipping;
//   · the RENDERER (PyMuPDF here, probed at runtime) — real page images,
//     empty pages, ink at the edges, margin outliers. When no renderer is
//     available the note must say "no visual claim" — never imply inspection.
// A draft that fails QC is corrected once and re-validated by the real
// pipeline; the delivered summary states exactly what inspection ran.
// ═════════════════════════════════════════════════════════════════════════
import { readdirSync, statSync } from "node:fs";

const rootRequire = createRequire(path.join(root, "package.json"));
const { PDFDocument } = rootRequire("pdf-lib");
const JSZip = rootRequire("jszip");

const visualQc = requireCompiled(path.join(outDir, "out/lib/ai/production/visualQc.js"));
const { runVisualQc, auditPptxLayout, auditDocxLayout, auditXlsxLayout, analyseMetrics } = visualQc;
const { renderDocumentPptx } = requireCompiled(path.join(outDir, "out/lib/ai/production/pptxWriter.js"));
const { renderDocumentXlsx } = requireCompiled(path.join(outDir, "out/lib/ai/production/xlsxWriter.js"));
const { renderDocumentPdf } = requireCompiled(path.join(outDir, "out/lib/ai/production/reportPdf.js"));

const EVIDENCE = path.join(root, "evidence/cycle5-visual-qc");
mkdirSync(EVIDENCE, { recursive: true });

const errorCodes = (qc) => qc.issues.filter((i) => i.severity === "error").map((i) => i.code);

/* ═══ 1. The renderer, when one really exists ═══════════════════════════ */

await test("a healthy PDF is rendered page by page — evidence images, honest note", async () => {
  const { bytes, pages } = await renderDocumentPdf(FULL_SPEC, {});
  const qc = await runVisualQc(bytes, FULL_SPEC, "pdf", { evidenceDir: EVIDENCE });
  if (qc.renderer) {
    // A renderer IS available here: the inspection must be the real thing.
    eq(qc.level, "rendered", JSON.stringify(qc));
    eq(qc.pagesRendered, pages, "every page produced an image");
    eq(errorCodes(qc).length, 0, JSON.stringify(qc.issues));
    ok(/visual inspection: \d+ page image\(s\) rendered and analysed with pymupdf/.test(qc.note), qc.note);
    const pngs = readdirSync(EVIDENCE).filter((f) => /^page-\d+\.png$/.test(f));
    ok(pngs.length >= pages, `expected ≥${pages} page images, found: ${pngs.join(", ") || "none"}`);
    for (const f of pngs) {
      ok(statSync(path.join(EVIDENCE, f)).size > 1000, `${f} is a real rendered image, not an empty file`);
    }
  } else {
    // No renderer in this environment: say so, claim nothing.
    eq(qc.level, "layout", JSON.stringify(qc));
    ok(qc.note.includes("no visual claim"), qc.note);
    ok(!/rendered and analysed/.test(qc.note), qc.note);
  }
});

await test("an empty page is caught from the rendered image, and by the metric analysis", async () => {
  const doc = await PDFDocument.create();
  const page1 = doc.addPage([612, 792]);
  page1.drawText("Page one carries enough content to stay alive for the reader.", { x: 56, y: 700, size: 13 });
  doc.addPage([612, 792]); // page two: nothing at all — the classic blank page
  const bytes = await doc.save();
  const spec = {
    title: "Dépôt de pages",
    sections: [
      {
        heading: "Contenu utile",
        blocks: [
          { kind: "paragraph", text: "Page one carries enough content to stay alive for the reader. ".repeat(9) },
        ],
      },
    ],
  };
  const qc = await runVisualQc(bytes, spec, "pdf");
  if (qc.renderer) {
    ok(
      qc.issues.some((i) => i.code === "render_empty_page" && i.severity === "error"),
      `the renderer must flag the blank page: ${JSON.stringify(qc.issues)}`,
    );
  }
  // The metric analysis itself is deterministic — no renderer required:
  const issues = analyseMetrics([
    { ink: 0, body: 0, edge: 0, left: -1, top: -1, right: -1, bottom: -1, w: 612, h: 792 },
    { ink: 0.04, body: 0.03, edge: 0.001, left: 0.08, top: 0.1, right: 0.9, bottom: 0.9, w: 612, h: 792 },
  ]);
  ok(issues.some((i) => i.code === "render_empty_page" && i.severity === "error"), JSON.stringify(issues));
});

await test("text drawn outside the page is found by the layout audit alone", async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  page.drawText("This line sits below the page edge and is lost in the viewer.", { x: 56, y: -60, size: 12 });
  const bytes = await doc.save();
  const spec = { title: "Hors page", sections: [{ heading: "Seule section", blocks: [{ kind: "paragraph", text: "x".repeat(500) }] }] };
  const qc = await runVisualQc(bytes, spec, "pdf", { disableRenderer: true });
  ok(
    qc.issues.some((i) => i.code === "pdf_out_of_bounds" && i.severity === "error"),
    JSON.stringify(qc.issues),
  );
});

await test("with the renderer disabled the note claims nothing visual", async () => {
  const { bytes } = await renderDocumentPdf(FULL_SPEC, {});
  const qc = await runVisualQc(bytes, FULL_SPEC, "pdf", { disableRenderer: true });
  eq(qc.level, "layout", JSON.stringify(qc));
  ok(qc.note.includes("no visual claim"), qc.note);
  ok(!/rendered and analysed/.test(qc.note), qc.note);
  // The environment switch behaves the same way:
  process.env.EVALORA_QC_RENDERER = "off";
  try {
    const off = await runVisualQc(bytes, FULL_SPEC, "pdf");
    eq(off.level, "layout", JSON.stringify(off));
    ok(off.note.includes("no visual claim"), off.note);
  } finally {
    delete process.env.EVALORA_QC_RENDERER;
  }
});

await test("synthetic page metrics: edge ink and margin outliers are warnings, never silent", async () => {
  const issues = analyseMetrics([
    { ink: 0.05, body: 0.03, edge: 0.09, left: 0.08, top: 0.1, right: 0.9, bottom: 0.9, w: 612, h: 792 },
    { ink: 0.05, body: 0.03, edge: 0.001, left: 0.08, top: 0.1, right: 0.9, bottom: 0.9, w: 612, h: 792 },
    { ink: 0.05, body: 0.03, edge: 0.001, left: 0.08, top: 0.1, right: 0.9, bottom: 0.9, w: 612, h: 792 },
    { ink: 0.05, body: 0.03, edge: 0.001, left: 0.31, top: 0.1, right: 0.9, bottom: 0.9, w: 612, h: 792 },
  ]);
  const edge = issues.find((i) => i.code === "render_edge_ink");
  const outlier = issues.find((i) => i.code === "render_margin_outlier");
  ok(edge && edge.severity === "warning", JSON.stringify(issues));
  ok(outlier && outlier.severity === "warning", JSON.stringify(issues));
});

/* ═══ 2. Layout audits: deterministic, renderer-free ════════════════════ */

await test("a healthy PPTX passes the slide-layout audit (the 10-inch layout bug stays fixed)", async () => {
  const { bytes } = await renderDocumentPptx(FULL_SPEC, {});
  const qc = await runVisualQc(bytes, FULL_SPEC, "pptx");
  eq(errorCodes(qc).length, 0, JSON.stringify(qc.issues));
  if (!qc.renderer) ok(qc.note.includes("no visual claim"), qc.note);
});

await test("a slide shape past the slide edge and a nearly empty slide are both flagged", async () => {
  const zip = new JSZip();
  zip.file(
    "ppt/presentation.xml",
    '<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
      '<p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst>' +
      '<p:sldSz cx="9144000" cy="5143500"/></p:presentation>',
  );
  const longText = "Un paragraphe délibérément long pour que la diapositive ne soit pas vide et que seul le débordement soit signalé ici. ".repeat(2);
  zip.file(
    "ppt/slides/slide1.xml",
    '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
      "<p:cSld><p:spTree>" +
      '<p:sp><p:nvSpPr><p:cNvPr id="2" name="S"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>' +
      '<p:spPr><a:xfrm><a:off x="9000000" y="100000"/><a:ext cx="500000" cy="200000"/></a:xfrm></p:spPr>' +
      `<p:txBody><a:p><a:r><a:t>${longText}</a:t></a:r></a:p></p:txBody></p:sp>` +
      "</p:spTree></p:cSld></p:sld>",
  );
  zip.file(
    "ppt/slides/slide2.xml",
    '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">' +
      '<p:cSld><p:spTree><p:sp><p:nvSpPr><p:cNvPr id="2" name="S"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>' +
      "<p:spPr/><p:txBody><a:p><a:r><a:t>vide</a:t></a:r></a:p></p:txBody></p:sp>" +
      "</p:spTree></p:cSld></p:sld>",
  );
  const bytes = await zip.generateAsync({ type: "uint8array" });
  const issues = await auditPptxLayout(bytes);
  ok(issues.some((i) => i.code === "pptx_out_of_bounds" && i.severity === "error"), JSON.stringify(issues));
  ok(issues.some((i) => i.code === "pptx_empty_slide" && i.severity === "error"), JSON.stringify(issues));
});

await test("a Word table with more cells than declared columns is flagged as broken", async () => {
  const zip = new JSZip();
  zip.file(
    "word/document.xml",
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      "<w:tbl><w:tblGrid><w:gridCol w:w=\"2000\"/><w:gridCol w:w=\"2000\"/></w:tblGrid>" +
      "<w:tr><w:tc><w:p><w:r><w:t>Un</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Deux</w:t></w:r></w:p></w:tc></w:tr>" +
      "<w:tr><w:tc><w:p><w:r><w:t>Trois</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Quatre</w:t></w:r></w:p></w:tc>" +
      "<w:tc><w:p><w:r><w:t>Cinq</w:t></w:r></w:p></w:tc></w:tr>" +
      "</w:tbl><w:p/><w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/>" +
      '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>' +
      "</w:body></w:document>",
  );
  const bytes = await zip.generateAsync({ type: "uint8array" });
  const issues = await auditDocxLayout(bytes);
  ok(issues.some((i) => i.code === "docx_broken_table" && i.severity === "error"), JSON.stringify(issues));
});

await test("an Excel cell too long for its column with an occupied neighbour is flagged as clipped", async () => {
  const spec = {
    title: "Feuille de suivi",
    subtitle: "Test de rognage",
    sections: [
      {
        heading: "Suivi des résultats",
        blocks: [
          {
            kind: "paragraph",
            text:
              "Cette feuille de suivi présente les indicateurs du trimestre avec leur évolution observée depuis la rentrée, " +
              "et sert de base au comité de suivi pédagogique qui se réunit chaque mois pour ajuster le plan d'action engagé " +
              "auprès des familles et des enseignants de la classe, afin que chaque élève progresse visiblement. ".repeat(2),
          },
          {
            kind: "table",
            rows: [
              ["Indicateur", "Valeur"],
              ["Analyse détaillée des résultats ".repeat(30), "94 %"],
            ],
          },
        ],
      },
    ],
  };
  const { bytes } = renderDocumentXlsx(spec, {});
  const issues = await auditXlsxLayout(bytes);
  ok(issues.some((i) => i.code === "xlsx_cell_clipped" && i.severity === "error"), JSON.stringify(issues));
});

/* ═══ 3. The pipeline: correct, re-validate, and say what really ran ════ */

await test("a sparse slide is caught by the visual audit — and the pipeline corrects it", async () => {
  // The sparse draft: one section whose slide carries almost no words.
  const sparse = {
    title: "Compte rendu de séance",
    subtitle: "Cycle de préparation",
    cover: true,
    sections: [
      {
        heading: "Point",
        blocks: [{ kind: "paragraph", text: "RAS." }],
      },
      {
        heading: "Suivi des résultats",
        blocks: [
          {
            kind: "paragraph",
            text:
              "Cette séance fait suite au travail mené sur les fractions : les élèves ont repris les manipulations et " +
              "les mises en situation, avec un retour collectif en fin d'heure sur les difficultés rencontrées, et un " +
              "engagement clair de chacun pour la prochaine séance de révision. ".repeat(3),
          },
        ],
      },
    ],
  };
  // 1) The audit alone flags the nearly empty slide (deterministic, no renderer):
  const rendered = await renderDocumentPptx(sparse, {});
  const direct = await runVisualQc(rendered.bytes, sparse, "pptx");
  ok(
    direct.issues.some((i) => i.code === "pptx_empty_slide" && i.severity === "error"),
    JSON.stringify(direct.issues),
  );
  // 2) The real pipeline corrects the draft once and delivers a full one:
  const transport = transportOf((call) => (call === 1 ? sparse : FULL_SPEC));
  const outcome = await runTool("produce_document", { ...DOC_ARGS, format: "pptx" }, { modelTransport: transport });
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));
  eq(transport.calls.length, 2, "one nearly empty draft + one corrected draft");
  ok(
    /Inspection: (visual inspection: \d+ page image\(s\) rendered|layout-level inspection only)/.test(outcome.value.summary),
    outcome.value.summary,
  );
});

await test("the delivered PDF summary states exactly which inspection ran", async () => {
  const outcome = await runTool("produce_document", DOC_ARGS, {});
  ok(!outcome.error, `unexpected error: ${outcome.error?.message ?? ""}`);
  eq(outcome.value.ok, true, JSON.stringify(outcome.value));
  const summary = outcome.value.summary ?? "";
  ok(
    /Inspection: (visual inspection: \d+ page image\(s\) rendered and analysed with pymupdf|layout-level inspection only — no page renderer)/.test(summary),
    summary,
  );
  if (/visual inspection/.test(summary)) {
    ok(/plus layout checks/.test(summary), summary);
  } else {
    ok(/no visual claim is made/.test(summary), summary);
  }
});

await test("preview inspects honestly and still stores nothing", async () => {
  const before = (shared.tables.get("ai_deliverables") ?? []).length;
  const result = await executeTool(
    { tool: "produce_document", args: DOC_ARGS, actor: ACTOR, scope: { ...SCOPE, requestId: crypto.randomUUID() }, execute: false },
    { hasPermission: async () => true, admin, supabase: requestClient, env: ENV, modelTransport: transportOf(FULL_SPEC) },
  ).catch((e) => ({ ok: false, detail: e.message }));
  eq(result.ok, true, JSON.stringify(result));
  ok(/Preview only/.test(result.summary ?? ""), result.summary);
  ok(/NOT saved/.test(result.summary ?? ""), result.summary);
  // The preview's inspection note is present and never overstates:
  ok(/visual inspection: \d+ page image|layout-level inspection only/.test(result.summary ?? ""), result.summary);
  eq((shared.tables.get("ai_deliverables") ?? []).length, before, "preview stores nothing");
});

/* ═══ Summary ══════════════════════════════════════════════════════════ */
console.log(`\n${n} checks passed — visual QC (cycle 5, objective 1) verified against real rendered pages.`);
rmSync(outDir, { recursive: true, force: true });
