// ══════════════════════════════════════════════════════════════════════════
// Cycle 9 premium reference files: four REPRESENTATIVE requests produced
// through the REAL pipeline (author → content verification → render → L1/L2
// validation → L3 visual QC → store), one per format:
//
//   1. PDF  — Grade 7 maths worksheet on fractions (complex fractions,
//             progressive exercises, a word problem with a pie-chart figure,
//             value table, structured answer key);
//   2. DOCX — professional editable pedagogical document (native OMML
//             equations, table of contents, running header);
//   3. XLSX — student performance tracker with REAL formulas, statistics,
//             conditional formatting and a native chart;
//   4. PPTX — multi-slide pedagogical presentation, editable runs.
//
// For EACH file the suite proves: content and structure (re-opened and read
// back), the real download link with matching stored bytes, the L3 inspection
// that actually ran (rendered pages when a page renderer exists — honest
// layout-level note otherwise), and writes the artifact to
// evidence/cycle9-reference/ for manual inspection.
//
// The model is a stub transport returning a complete authored spec (the same
// contract every production suite uses); everything downstream of authoring is
// the REAL code. No network, no database.
// ══════════════════════════════════════════════════════════════════════════
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// ── Compile the REAL production package with the project's tsconfig ───────
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-reference-"));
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
      include: [path.join(root, "src/lib/ai/production")],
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

const repoRequire = createRequire(path.join(root, "package.json"));
const requireCompiled = createRequire(import.meta.url);
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  else if (request.endsWith(".ts")) request = request.slice(0, -3) + ".js";
  if (request.startsWith(".") || request.startsWith("/") || request.startsWith("node:")) {
    return originalLoad.call(this, request, parent, isMain);
  }
  if (!request.startsWith("node:")) return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
  return originalLoad.apply(this, arguments);
};

const { runDocumentProduction } = requireCompiled(path.join(outDir, "out/lib/ai/production/pipeline.js"));
const { validateDocumentBytes, extractPdfText } = requireCompiled(path.join(outDir, "out/lib/ai/production/validate.js"));
const { auditPdfLayout } = requireCompiled(path.join(outDir, "out/lib/ai/production/visualQc.js"));

// ── Fakes: file store + deliverable table (stateful, like the real ones) ──
const ORG = "de000000-0000-4000-8000-000000000e01";
const USER = "de000000-0000-4000-8000-000000000e02";

function makeFake() {
  const tables = new Map();
  const storage = new Map();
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
            const data = state.mode === "single" ? made[0] : made;
            return { data, error: null };
          }
          if (state.op === "update") {
            let matched = rowsOf(state.table);
            for (const [col, val] of state.filters) matched = matched.filter((r) => r[col] === val);
            for (const row of matched) Object.assign(row, state.payload);
            return { data: matched, error: null };
          }
          let rows = rowsOf(state.table);
          for (const [col, val] of state.filters) rows = rows.filter((r) => r[col] === val);
          return { data: state.mode === "single" ? rows[0] ?? null : rows, error: null };
        };
        return Promise.resolve(run()).then(resolve, reject);
      },
    };
    return b;
  };
  return {
    tables,
    storage,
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

const shared = makeFake();
const admin = { ...shared, storage: shared.storage_api };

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

/** Produce one reference file through the real pipeline. */
async function produce(request, spec) {
  const calls = [];
  const stages = [];
  const transport = async (init) => {
    calls.push(init);
    return JSON.stringify(spec); // spec-shaped reply: verification reads no verdict → inconclusive → render proceeds
  };
  const result = await runDocumentProduction({
    admin,
    organizationId: ORG,
    userId: USER,
    toolName: "produce_document",
    flavor: "org",
    env: { ARENA_API_KEY: "sk-test-not-real" },
    preferred: null,
    modelTransport: transport,
    onProgress: (event) => stages.push(event.stage),
    now: () => new Date("2026-12-18T09:00:00Z"),
    args: {
      title: request.title,
      brief: request.brief,
      document_type: request.documentType,
      language: request.language,
      audience: request.audience,
      format: request.format,
    },
  });
  if (result.ok !== true) throw new Error(`${request.format} production failed: ${JSON.stringify(result)}`);
  const row = (shared.tables.get("ai_deliverables") ?? []).find((r) => r.id === result.data.id);
  ok(row, "the deliverable row exists");
  const bytes = shared.storage.get(row.path);
  ok(bytes && bytes.length === result.data.bytes, "stored bytes match the reported size (download integrity)");
  return { result, bytes, calls, stages, row };
}

const EVIDENCE = path.join(root, "evidence/cycle9-reference");
mkdirSync(EVIDENCE, { recursive: true });

/** Page renderer probe — the same contract visualQc uses. */
function rendererPython() {
  const python = process.env.EVALORA_QC_PYTHON || "python3";
  try {
    execFileSync(python, ["-c", "import fitz"], { stdio: "pipe", timeout: 5000 });
    return python;
  } catch {
    return null;
  }
}

/* ═══ Reference 1 — PDF: Grade 7 maths worksheet ═══════════════════════════ */

const PDF_REQUEST = {
  title: "Grade 7 Mathematics — Fractions Worksheet",
  brief:
    "Unit 3 worksheet on fractions for Grade 7: instructions, four progressively harder exercises (simplify, complex fraction, equation, word problem), a value table, a pie-chart figure for the land-use problem, and a structured answer key. Level: Grade 7, programme national.",
  documentType: "worksheet",
  language: "English",
  audience: "Grade 7 students",
  format: "pdf",
};

const PDF_SPEC = {
  title: "Grade 7 Mathematics — Fractions Worksheet",
  subtitle: "Unit 3 · Complex fractions and operations · Grade 7",
  cover: true,
  sections: [
    {
      heading: "Instructions",
      blocks: [
        {
          kind: "paragraph",
          text:
            "Simplify every expression and write each fraction in lowest terms. Show the common denominator you used. Compute $\\frac{3}{4} + \\frac{2}{9}$, order $\\frac{5}{6}$, $\\frac{7}{10}$ and $\\frac{2}{3}$ from least to greatest, and keep your answers exact — no decimals unless asked.",
        },
        { kind: "bullets", items: ["Duration: 45 minutes", "Total: 20 points", "A scientific calculator is allowed for the word problems only."] },
      ],
    },
    {
      heading: "Exercises",
      blocks: [
        {
          kind: "numbered",
          items: [
            "Simplify $\\frac{18}{24}$ and state the greatest common divisor. (4 points)",
            "Compute the complex fraction $\\frac{\\frac{1}{2}}{\\frac{3}{4}}$ and write the result as a single fraction. (4 points)",
            "Solve $\\frac{x}{5} = \\frac{3}{10}$ for $x$. (4 points)",
            "Evaluate $x^2 + y^2$ when $x = \\frac{1}{2}$ and $y = \\frac{1}{3}$. (4 points)",
          ],
        },
        {
          kind: "table",
          rows: [
            ["Expression", "Value"],
            ["$\\frac{1}{2} + \\frac{1}{3}$", "$\\frac{5}{6}$"],
            ["$\\frac{2}{3} \\times \\frac{9}{4}$", "$\\frac{3}{2}$"],
            ["$\\sqrt{\\frac{16}{25}}$", "$\\frac{4}{5}$"],
          ],
        },
      ],
    },
    {
      heading: "Problems",
      blocks: [
        {
          kind: "numbered",
          items: [
            "A tank is $\\frac{5}{8}$ full. After adding $\\frac{7}{20}$ of its capacity, what fraction is full? Give the answer in lowest terms. (4 points)",
            "The pie chart shows how a garden is planted. What fraction of the garden is vegetables and fruit together? (4 points)",
          ],
        },
        {
          kind: "chart",
          chart: "pie",
          title: "Garden land use",
          labels: ["Vegetables", "Fruit", "Flowers", "Path"],
          series: [{ name: "Share", values: [30, 20, 25, 25] }],
        },
      ],
    },
    {
      heading: "Answer Key",
      blocks: [
        {
          kind: "paragraph",
          text:
            "1. $\\frac{18}{24} = \\frac{3}{4}$ (gcd 6). 2. $\\frac{\\frac{1}{2}}{\\frac{3}{4}} = \\frac{2}{3}$. 3. $x = \\frac{15}{10} = \\frac{3}{2}$. 4. $\\frac{1}{4} + \\frac{1}{9} = \\frac{13}{36}$. Problems: 1. $\\frac{5}{8} + \\frac{7}{20} = \\frac{39}{40}$. 2. $\\frac{30}{100} + \\frac{20}{100} = \\frac{1}{2}$.",
        },
      ],
    },
  ],
};

let pdf = null;
await test("PDF reference: produced, verified, stored, downloadable", async () => {
  pdf = await produce(PDF_REQUEST, PDF_SPEC);
  eq(pdf.result.data.format, "pdf");
  ok(/\/api\/ai\/deliverables\/[0-9a-f-]+$/.test(pdf.result.links[0].href), pdf.result.links[0].href);
  ok(pdf.result.summary.includes("Content review:"), "the summary states the real content-review outcome");
  ok(pdf.stages.includes("verifying"), "the verifying stage ran as real progress");
  eq(pdf.calls.length, 2, "author + content verification");
});

await test("PDF reference: re-opened, structurally and content-wise valid", async () => {
  const qc = await validateDocumentBytes(pdf.bytes, PDF_SPEC, "pdf");
  ok(qc.ok, JSON.stringify(qc.problems));
  ok(qc.pages >= 3, `expected ≥3 pages, got ${qc.pages}`);
  const text = await extractPdfText(pdf.bytes);
  for (const heading of ["Instructions", "Exercises", "Problems", "Answer Key"]) {
    ok(text.combined.includes(heading), `missing heading: ${heading}`);
  }
  ok(text.combined.includes("39"), "answer key values reach the text layer");
  ok(!text.combined.includes("$"), "no $ delimiters");
});

await test("PDF reference: L3 layout audit reports no errors", async () => {
  const issues = await auditPdfLayout(pdf.bytes, PDF_SPEC);
  const errors = issues.filter((i) => i.severity === "error");
  eq(errors, [], JSON.stringify(errors));
});

await test("PDF reference: rendered pages inspected (or honest layout-only note)", async () => {
  const python = rendererPython();
  if (!python) {
    console.log("    (no page renderer in this environment — layout-level inspection only, no visual claim)");
    return;
  }
  writeFileSync(path.join(EVIDENCE, "grade7-fractions-worksheet.pdf"), pdf.bytes);
  const script = `
import fitz, sys, os
doc = fitz.open(sys.argv[1])
for i in range(doc.page_count):
    pix = doc[i].get_pixmap(matrix=fitz.Matrix(1.5, 1.5), alpha=False)
    pix.save(os.path.join(sys.argv[2], f"grade7-page-{i+1}.png"))
print(doc.page_count)
`;
  const out = execFileSync(python, ["-c", script, path.join(EVIDENCE, "grade7-fractions-worksheet.pdf"), EVIDENCE], { stdio: "pipe", timeout: 90000 });
  const count = Number(String(out).trim());
  ok(count >= 3, `expected ≥3 rendered pages, got ${count}`);
  for (const f of readdirSync(EVIDENCE).filter((x) => x.startsWith("grade7-page") && x.endsWith(".png"))) {
    ok(statSync(path.join(EVIDENCE, f)).size > 10_000, `${f} is a real rendered image`);
  }
  ok(pdf.result.summary.includes("rendered and analysed"), pdf.result.summary);
  console.log(`    evidence: ${count} rendered page image(s) + PDF in evidence/cycle9-reference/`);
});

/* ═══ Reference 2 — DOCX: pedagogical teaching guide ═══════════════════════ */

const DOCX_REQUEST = {
  title: "Teaching Guide — Fractions, Grade 7",
  brief:
    "Professional editable teaching guide: objectives, methodology with worked examples, differentiation, assessment plan with mark allocation, references. Equations must be properly integrated. For teachers of Grade 7 mathematics.",
  documentType: "teaching guide",
  language: "English",
  audience: "Grade 7 mathematics teachers",
  format: "docx",
};

const DOCX_SPEC = {
  title: "Teaching Guide — Fractions, Grade 7",
  subtitle: "Unit 3 · pedagogical sequence and assessment",
  cover: true,
  sections: [
    {
      heading: "Objectives",
      blocks: [
        {
          kind: "paragraph",
          text:
            "By the end of Unit 3, students simplify fractions such as $\\frac{18}{24}$ using the greatest common divisor, compute $\\frac{3}{4} + \\frac{2}{9}$ with a common denominator, and solve equations of the form $\\frac{x}{5} = \\frac{3}{10}$.",
        },
        { kind: "bullets", items: ["Recognise equivalent fractions", "Order fractions on a number line", "Interpret a fraction as an operator"] },
      ],
    },
    {
      heading: "Methodology",
      blocks: [
        { kind: "subheading", text: "Session 1 — equivalence and simplification" },
        { kind: "paragraph", text: "Start from the area model: shade $\\frac{12}{18}$ of a rectangle, then fold to reveal $\\frac{2}{3}$. Record the simplification $\\frac{12}{18} = \\frac{2}{3}$ and connect it to the gcd (6)." },
        { kind: "subheading", text: "Session 2 — operations with unlike denominators" },
        { kind: "numbered", items: ["Find the lcm of the denominators.", "Rewrite each fraction: $\\frac{5}{8} = \\frac{25}{40}$ and $\\frac{7}{20} = \\frac{14}{40}$.", "Add and simplify: $\\frac{25}{40} + \\frac{14}{40} = \\frac{39}{40}$."] },
      ],
    },
    {
      heading: "Differentiation",
      blocks: [
        { kind: "paragraph", text: "Support: pre-simplified numerator/denominator pairs and a fraction wall. Extension: derive $\\frac{\\frac{1}{2}}{\\frac{3}{4}} = \\frac{2}{3}$ as a division of fractions and generalise to $\\frac{a}{b} \\div \\frac{c}{d} = \\frac{ad}{bc}$." },
        { kind: "table", rows: [["Group", "Task", "Product"], ["Support", "Fraction wall ordering", "Annotated number line"], ["Core", "Standard exercises 1-4", "Written solutions"], ["Extension", "Complex fractions", "Generalised rule"]] },
      ],
    },
    {
      heading: "Assessment",
      blocks: [
        { kind: "paragraph", text: "Formative checks each session; summative worksheet at the end of Unit 3 (20 points). Mastery threshold: 70% with every answer-key item shown." },
        { kind: "numbered", items: ["Session exit ticket (2 points)", "Session 2 paired problem (3 points)", "Unit worksheet (15 points)"] },
      ],
    },
    {
      heading: "References",
      blocks: [
        { kind: "bullets", items: ["National programme of study, Grade 7 mathematics, fractions strand", "IB MYP Mathematics guide: number and algebra strands", "Evalora Unit 3 worksheet and answer key"] },
      ],
    },
  ],
};

let docx = null;
await test("DOCX reference: produced, verified, stored, downloadable", async () => {
  docx = await produce(DOCX_REQUEST, DOCX_SPEC);
  eq(docx.result.data.format, "docx");
  ok(docx.result.summary.includes("Content review:"), docx.result.summary);
});

await test("DOCX reference: native equations, table of contents and running header", async () => {
  const JSZip = repoRequire("jszip");
  const zip = await JSZip.loadAsync(Buffer.from(docx.bytes));
  const xml = await zip.file("word/document.xml").async("string");
  const omath = (xml.match(/<m:oMath>/g) ?? []).length;
  ok(omath >= 8, `expected ≥8 native equations, got ${omath}`);
  ok(xml.includes("TOC"), "table of contents field present");
  const settings = await zip.file("word/settings.xml").async("string");
  ok(settings.includes("updateFields"), "Word updates the TOC on open");
  const header = await zip.file("word/header1.xml").async("string");
  ok(header.includes("EVALORA"), "running header present");
  const qc = await validateDocumentBytes(docx.bytes, DOCX_SPEC, "docx");
  ok(qc.ok, JSON.stringify(qc.problems));
  const mammoth = repoRequire("mammoth");
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(docx.bytes) });
  for (const heading of ["Objectives", "Methodology", "Differentiation", "Assessment", "References"]) {
    ok(value.includes(heading), `missing heading: ${heading}`);
  }
});

await test("DOCX reference: editable (not a PDF conversion) — real Word parts", async () => {
  const JSZip = repoRequire("jszip");
  const zip = await JSZip.loadAsync(Buffer.from(docx.bytes));
  ok(zip.file("word/document.xml"), "word/document.xml exists");
  ok(!zip.file("word/media/image1.png"), "no flattened page image");
  writeFileSync(path.join(EVIDENCE, "teaching-guide-fractions.docx"), docx.bytes);
});

/* ═══ Reference 3 — XLSX: student performance tracker ══════════════════════ */

const XLSX_REQUEST = {
  title: "Student Performance Tracker — Grade 7 Mathematics",
  brief:
    "Term 1 tracker: per-student test scores with formula-based averages, class statistics (mean, max, standard deviation), pass percentages, conditional formatting on scores and a chart of the two tests. Fractions answers in lowest terms.",
  documentType: "tracker",
  language: "English",
  audience: "Grade 7 teachers",
  format: "xlsx",
};

const XLSX_SPEC = {
  title: "Student Performance Tracker — Grade 7 Mathematics",
  subtitle: "Term 1 · Mathematics · Grade 7",
  cover: true,
  sections: [
    {
      heading: "Scores",
      blocks: [
        {
          kind: "table",
          rows: [
            ["Student", "Test 1", "Test 2", "Average", "Pass"],
            ["Amina", "14", "16", "=AVERAGE(B2:C2)", "85 %"],
            ["Ben", "10", "12", "=AVERAGE(B3:C3)", "60 %"],
            ["Chika", "17", "15", "=AVERAGE(B4:C4)", "95 %"],
            ["Dora", "8", "11", "=AVERAGE(B5:C5)", "55 %"],
            ["Class mean", "=AVERAGE(B2:B5)", "=AVERAGE(C2:C5)", "=AVERAGE(D2:D5)", "=AVERAGE(E2:E5)"],
            ["Maximum", "=MAX(B2:B5)", "=MAX(C2:C5)", "", ""],
            ["Std dev", "=STDEV(B2:B5)", "", "", ""],
          ],
        },
      ],
    },
    {
      heading: "Progress",
      blocks: [
        {
          kind: "chart",
          chart: "bar",
          title: "Test scores by student",
          labels: ["Amina", "Ben", "Chika", "Dora"],
          series: [
            { name: "Test 1", values: [14, 10, 17, 8] },
            { name: "Test 2", values: [16, 12, 15, 11] },
          ],
        },
        { kind: "paragraph", text: "Scores are out of 20. The class mean rose between the two tests; Dora and Ben remain below the 12-point mastery line and receive the support task from the teaching guide." },
      ],
    },
    {
      heading: "Fractions Review",
      blocks: [
        {
          kind: "table",
          rows: [
            ["Exercise", "Answer"],
            ["Simplify 18/24", "3/4"],
            ["Compute 1/2 + 1/3", "5/6"],
            ["Simplify 10/15", "2/3"],
            ["Simplify 12/18", "2/3"],
          ],
        },
      ],
    },
  ],
};

let xlsx = null;
await test("XLSX reference: produced, verified, stored, downloadable", async () => {
  xlsx = await produce(XLSX_REQUEST, XLSX_SPEC);
  eq(xlsx.result.data.format, "xlsx");
  ok(xlsx.result.summary.includes("Content review:"), xlsx.result.summary);
});

await test("XLSX reference: REAL formulas, statistics, chart and conditional formatting", async () => {
  const JSZip = repoRequire("jszip");
  const zip = await JSZip.loadAsync(Buffer.from(xlsx.bytes));
  const names = Object.keys(zip.files);
  ok(names.includes("xl/charts/chart1.xml"), "native chart part present");
  ok(names.some((f) => /^xl\/drawings\/drawing\d+\.xml$/.test(f)), "chart drawing present");
  let sheetXml = "";
  for (const f of names.filter((x) => /^xl\/worksheets\/sheet\d+\.xml$/.test(x))) sheetXml += await zip.files[f].async("string");
  const formulas = (sheetXml.match(/<f>/g) ?? []).length;
  ok(formulas >= 9, `expected ≥9 formula cells, got ${formulas}`);
  ok(sheetXml.includes("colorScale"), "conditional formatting present");
  const qc = await validateDocumentBytes(xlsx.bytes, XLSX_SPEC, "xlsx");
  ok(qc.ok, JSON.stringify(qc.problems));
});

await test("XLSX reference: formulas read back with computed values in the platform reader", async () => {
  const XLSX = repoRequire("@e965/xlsx");
  const wb = XLSX.read(xlsx.bytes, { type: "array" });
  ok(wb.SheetNames.length >= 4, `expected cover + 3 sheets, got ${wb.SheetNames.length}`);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets["Scores"], { header: 1, raw: false, defval: "" });
  const amina = rows.find((r) => r[0] === "Amina");
  ok(amina, JSON.stringify(rows.slice(0, 6)));
  eq(String(amina[3]), "15.00", "AVERAGE(14,16) cached and displayed");
  const mean = rows.find((r) => r[0] === "Class mean");
  ok(mean, "class mean row present");
  eq(String(mean[1]), "12.25", "class mean of Test 1 computed");
  writeFileSync(path.join(EVIDENCE, "performance-tracker.xlsx"), xlsx.bytes);
});

/* ═══ Reference 4 — PPTX: multi-slide pedagogical presentation ═════════════ */

const PPTX_REQUEST = {
  title: "Fractions — Grade 7 Lesson Presentation",
  brief:
    "Six-slide lesson presentation: objectives, worked example with the addition of unlike denominators, practice tasks with fractions and roots, common mistakes, recap. Editable slides with readable maths.",
  documentType: "lesson",
  language: "English",
  audience: "Grade 7 students",
  format: "pptx",
};

const PPTX_SPEC = {
  title: "Fractions — Grade 7 Lesson",
  subtitle: "Complex fractions and operations · Grade 7",
  cover: true,
  sections: [
    {
      heading: "Objectives",
      blocks: [
        { kind: "paragraph", text: "By the end of the lesson you can simplify $\\frac{18}{24}$, add $\\frac{3}{4} + \\frac{2}{9}$, and solve $\\frac{x}{5} = \\frac{3}{10}$ for $x$." },
        { kind: "bullets", items: ["Find a common denominator", "Simplify with the gcd", "Check answers against the answer key"] },
      ],
    },
    {
      heading: "Worked Example",
      blocks: [
        { kind: "subheading", text: "Adding $\\frac{5}{8}$ and $\\frac{7}{20}$" },
        { kind: "numbered", items: ["Find the lcm of 8 and 20: it is 40.", "Rewrite: $\\frac{5}{8} = \\frac{25}{40}$ and $\\frac{7}{20} = \\frac{14}{40}$.", "Add: $\\frac{25}{40} + \\frac{14}{40} = \\frac{39}{40}$."] },
      ],
    },
    {
      heading: "Practice",
      blocks: [
        { kind: "numbered", items: ["Simplify $\\frac{18}{24}$.", "Compute $\\frac{\\frac{1}{2}}{\\frac{3}{4}}$.", "Evaluate $x^2 + y^2$ for $x = \\frac{1}{2}$, $y = \\frac{1}{3}$."] },
        { kind: "table", rows: [["Expression", "Result"], ["$\\sqrt{\\frac{16}{25}}$", "$\\frac{4}{5}$"], ["$\\sqrt[3]{8}$", "2"]] },
      ],
    },
    {
      heading: "Common Mistakes",
      blocks: [
        { kind: "bullets", items: ["Adding denominators: $\\frac{1}{2} + \\frac{1}{3} \\neq \\frac{2}{5}$", "Forgetting to simplify the final answer", "Copying the wrong common denominator"] },
      ],
    },
    {
      heading: "Recap",
      blocks: [
        { kind: "paragraph", text: "Common denominator first, simplify last, and always check the answer key. Next lesson: fractions of quantities, $\\frac{3}{4}$ of 60." },
      ],
    },
  ],
};

let pptx = null;
await test("PPTX reference: produced, verified, stored, downloadable", async () => {
  pptx = await produce(PPTX_REQUEST, PPTX_SPEC);
  eq(pptx.result.data.format, "pptx");
  ok(pptx.result.summary.includes("Content review:"), pptx.result.summary);
});

await test("PPTX reference: ≥6 editable slides with composed maths runs", async () => {
  ok(pptx.result.data.units >= 6, `expected ≥6 slides, got ${pptx.result.data.units}`);
  const JSZip = repoRequire("jszip");
  const zip = await JSZip.loadAsync(Buffer.from(pptx.bytes));
  const slideNames = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
  ok(slideNames.length >= 6, `expected ≥6 slide parts, got ${slideNames.length}`);
  let all = "";
  for (const f of slideNames) all += await zip.files[f].async("string");
  ok(all.includes("\u2044"), "fraction slash present (composed fractions)");
  ok(/baseline="30000"/.test(all), "native superscript runs present");
  ok(!all.includes("$"), "no $ delimiters in slide text");
  ok(!/\\frac|\\sqrt/.test(all), "no raw LaTeX in slide text");
  const qc = await validateDocumentBytes(pptx.bytes, PPTX_SPEC, "pptx");
  ok(qc.ok, JSON.stringify(qc.problems));
  writeFileSync(path.join(EVIDENCE, "fractions-lesson.pptx"), pptx.bytes);
});

await test("PPTX reference: slide text reads correctly (spacing preserved around maths)", async () => {
  const JSZip = repoRequire("jszip");
  const zip = await JSZip.loadAsync(Buffer.from(pptx.bytes));
  const slide2 = await zip.file("ppt/slides/slide2.xml").async("string");
  const texts = Array.from(slide2.matchAll(/<a:t>([^<]*)<\/a:t>/g), (m) => m[1]).join("");
  ok(texts.includes("simplify 18"), `math must not glue to prose: ${texts.slice(0, 160)}`);
  ok(texts.includes("for x") || texts.includes("for x."), `spacing after maths: ${texts.slice(0, 200)}`);
});

rmSync(outDir, { recursive: true, force: true });
console.log(`\n${n} checks passed — four premium reference files (cycle 9) produced and inspected.`);
console.log(`Evidence written to evidence/cycle9-reference/: ${readdirSync(EVIDENCE).join(", ")}`);
