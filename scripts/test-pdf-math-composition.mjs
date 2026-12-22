// ══════════════════════════════════════════════════════════════════════════
// Composed maths (cycle 9, B.1): the shared `pdfMath` engine parses LaTeX
// into a real AST and the PDF rich flow draws it — stacked fractions with
// rules, radicals with overbars, super/subscripts — instead of flattening
// "\frac{3}{4}" to "(x+1)/2".
//
// Layers proven against the REAL modules:
//   1. the parser: nesting, TeX implicit arguments, symbols, no LaTeX leak;
//   2. the renderer: a real PDF is produced, re-opened and its text is read
//      back — maths and prose keep their spacing, prefixes stay on the
//      content baseline, and the layout audit reports no overlap;
//   3. when a page renderer exists, pages are rendered to images and the
//      evidence is written to evidence/cycle9-math/ (honest layout-only
//      note otherwise — never a visual claim without inspection).
// ══════════════════════════════════════════════════════════════════════════
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const outDir = mkdtempSync(path.join(tmpdir(), "evalora-pdfmath-"));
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
        path.join(root, "src/lib/pdfMath.ts"),
        path.join(root, "src/lib/ai/production/reportPdf.ts"),
        path.join(root, "src/lib/ai/production/validate.ts"),
        path.join(root, "src/lib/ai/production/visualQc.ts"),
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

const { parseMathLatex } = requireCompiled(path.join(outDir, "out/lib/pdfMath.js"));
const { renderDocumentPdf } = requireCompiled(path.join(outDir, "out/lib/ai/production/reportPdf.js"));
const { extractPdfText, latexResidueProblem } = requireCompiled(path.join(outDir, "out/lib/ai/production/validate.js"));
const { auditPdfLayout } = requireCompiled(path.join(outDir, "out/lib/ai/production/visualQc.js"));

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

/** Flatten an AST the way a reader would see its glyphs. */
function flatten(nodes) {
  return nodes
    .map((node) => {
      if (node.kind === "text") return node.value;
      if (node.kind === "frac") return `${flatten(node.num)}/${flatten(node.den)}`;
      if (node.kind === "sup") return `${flatten(node.base)}^${flatten(node.exp)}`;
      if (node.kind === "sub") return `${flatten(node.base)}_${flatten(node.index)}`;
      if (node.kind === "sqrt") return `sqrt(${flatten(node.body)})`;
      return "";
    })
    .join("");
}

/* ── 1. The parser ───────────────────────────────────────────────────────── */

await test("a simple fraction parses to a frac node with both sides", () => {
  const nodes = parseMathLatex("\\frac{18}{24}");
  eq(nodes.length, 1);
  eq(nodes[0].kind, "frac");
  eq(flatten(nodes), "18/24");
});

await test("nested (complex) fractions parse recursively", () => {
  const nodes = parseMathLatex("\\frac{\\frac{1}{2}}{\\frac{3}{4}}");
  eq(nodes[0].kind, "frac");
  eq(flatten(nodes), "1/2/3/4");
});

await test("TeX implicit arguments: \\frac12 means 1 over 2", () => {
  eq(flatten(parseMathLatex("\\frac12")), "1/2");
});

await test("powers and indices attach to the previous atom (x^2_3 = (x^2)_3)", () => {
  const nodes = parseMathLatex("x^2_3");
  eq(nodes.length, 1);
  eq(nodes[0].kind, "sub");
  eq(nodes[0].base[0].kind, "sup");
  eq(flatten(nodes), "x^2_3");
});

await test("cube roots carry their degree", () => {
  const nodes = parseMathLatex("\\sqrt[3]{8}");
  eq(nodes[0].kind, "sqrt");
  eq(flatten(nodes[0].index), "3");
  eq(flatten(nodes[0].body), "8");
});

await test("greek and operator symbols become unicode, never backslashes", () => {
  const flat = flatten(parseMathLatex("\\alpha + \\beta \\leq \\frac{1}{2}"));
  ok(!flat.includes("\\"), flat);
  ok(flat.includes("α") && flat.includes("β"), flat);
});

await test("unknown commands are stripped of their backslash — no LaTeX leak", () => {
  const flat = flatten(parseMathLatex("\\unknowncommand x"));
  ok(!flat.includes("\\"), flat);
});

await test("\\dfrac and \\tfrac behave like \\frac", () => {
  eq(flatten(parseMathLatex("\\dfrac{3}{4}")), "3/4");
  eq(flatten(parseMathLatex("\\tfrac{5}{6}")), "5/6");
});

await test("groups and mixed equations survive: \\frac{x+1}{2} = 5", () => {
  const flat = flatten(parseMathLatex("\\frac{x+1}{2} = 5"));
  ok(flat.includes("x+1/2"), flat);
  ok(flat.includes("= 5"), flat);
});

await test("adjacent text nodes are merged (dfrac args never split digits)", () => {
  const nodes = parseMathLatex("\\dfrac{81}{12}");
  eq(nodes.length, 1);
  eq(flatten(nodes), "81/12");
});

await test("the parser returns no node carrying a raw backslash command", () => {
  const samples = ["\\frac{a}{b}", "\\sqrt{x}", "x^{-2}", "\\frac{\\sqrt{2}}{3}", "\\lim_{x \\to 0}"];
  for (const s of samples) {
    const flat = flatten(parseMathLatex(s));
    ok(!/\\[a-zA-Z]/.test(flat), `${s} -> ${flat}`);
  }
});

/* ── 2. A real PDF, re-opened and read back ──────────────────────────────── */

const SPEC = {
  title: "Grade 7 Mathematics — Fractions (composition check)",
  subtitle: "Complex fractions, powers and roots",
  cover: false,
  sections: [
    {
      heading: "Exercises",
      blocks: [
        {
          kind: "numbered",
          items: [
            "Simplify $\\frac{18}{24}$ and state the greatest common divisor.",
            "Compute $\\frac{\\frac{1}{2}}{\\frac{3}{4}}$ (a complex fraction).",
            "Solve $\\frac{x}{5} = \\frac{3}{10}$ for $x$.",
            "Evaluate $x^2 + y^2$ when $x = \\frac{1}{2}$ and $y = \\frac{1}{3}$.",
            "Simplify $\\sqrt{\\frac{16}{25}}$ and $\\sqrt[3]{8}$.",
          ],
        },
        {
          kind: "table",
          rows: [
            ["Expression", "Value"],
            ["$\\frac{1}{2} + \\frac{1}{3}$", "$\\frac{5}{6}$"],
            ["$\\frac{2}{3} \\times \\frac{9}{4}$", "$\\frac{3}{2}$"],
          ],
        },
      ],
    },
    {
      heading: "Answer Key",
      blocks: [
        {
          kind: "paragraph",
          text: "1. $\\frac{18}{24} = \\frac{3}{4}$ (gcd 6). 2. $\\frac{2}{3}$. 3. $x = \\frac{3}{2}$. 4. $\\frac{1}{4} + \\frac{1}{9} = \\frac{13}{36}$. 5. $\\frac{4}{5}$ and $2$.",
        },
      ],
    },
  ],
};

let pdfBytes = null;
let extracted = "";

await test("a maths-heavy spec renders to a real, re-openable PDF", async () => {
  const { bytes, pages } = await renderDocumentPdf(SPEC, { dateLabel: "2026-12-18" });
  pdfBytes = bytes;
  ok(bytes.length > 5000, `only ${bytes.length} bytes`);
  ok(pages >= 1, `expected ≥1 pages, got ${pages}`);
  const text = await extractPdfText(bytes);
  extracted = text.combined;
  ok(text.pages >= 1, "every page re-opens");
});

await test("the extracted text carries no LaTeX residue or dollar delimiters", () => {
  eq(latexResidueProblem(extracted), null);
  ok(!extracted.includes("$"), "no $ delimiters in the delivered text");
  ok(!/\\frac|\\sqrt/.test(extracted), "no raw commands");
});

await test("headings, answer key and table values all reach the text layer", () => {
  ok(extracted.includes("Exercises"), "section heading");
  ok(extracted.includes("Answer Key"), "answer key heading");
  ok(extracted.includes("gcd 6"), "answer key content");
  // Stacked fractions extract as their parts on the same line region.
  ok(/\b18\b/.test(extracted) && /\b24\b/.test(extracted), "18/24 parts present");
  ok(/\b13\b/.test(extracted) && /\b36\b/.test(extracted), "13/36 parts present");
});

await test("the layout audit reports no overlap, clipping or tiny text", async () => {
  const issues = await auditPdfLayout(pdfBytes, SPEC);
  const errors = issues.filter((i) => i.severity === "error");
  eq(errors, [], JSON.stringify(errors));
});

await test("list prefixes stay on the content baseline (no floating numbers)", async () => {
  // Every "N." prefix must share a text line with its item's first words:
  // a prefix alone on its line would mean the baseline bug regressed.
  const lines = extracted.split("\n").map((l) => l.trim()).filter(Boolean);
  const orphanPrefixes = lines.filter((l) => /^\d+\.\s*$/.test(l));
  eq(orphanPrefixes, [], `orphaned list prefixes: ${orphanPrefixes.join(", ")}`);
});

/* ── 3. Real page rendering when a renderer exists ──────────────────────── */

const EVIDENCE = path.join(root, "evidence/cycle9-math");
mkdirSync(EVIDENCE, { recursive: true });

await test("pages are really rendered and inspected — or the note says otherwise", async () => {
  const python = process.env.EVALORA_QC_PYTHON || "python3";
  let fitz = false;
  try {
    execFileSync(python, ["-c", "import fitz"], { stdio: "pipe", timeout: 5000 });
    fitz = true;
  } catch {
    fitz = false;
  }
  if (!fitz) {
    console.log("    (no page renderer in this environment — layout-level inspection only)");
    return;
  }
  writeFileSync(path.join(EVIDENCE, "fractions-worksheet.pdf"), pdfBytes);
  const script = `
import fitz, sys, os
doc = fitz.open(sys.argv[1])
for i in range(doc.page_count):
    pix = doc[i].get_pixmap(matrix=fitz.Matrix(1.5, 1.5), alpha=False)
    pix.save(os.path.join(sys.argv[2], f"page-{i+1}.png"))
print(doc.page_count)
`;
  const out = execFileSync(python, ["-c", script, path.join(EVIDENCE, "fractions-worksheet.pdf"), EVIDENCE], {
    stdio: "pipe",
    timeout: 60000,
  });
  const count = Number(String(out).trim());
  ok(count >= 1, `expected ≥1 rendered pages, got ${count}`);
  const { statSync, readdirSync } = await import("node:fs");
  const pngs = readdirSync(EVIDENCE).filter((f) => f.endsWith(".png"));
  ok(pngs.length >= count, `expected ${count} page images, found ${pngs.length}`);
  for (const f of pngs) {
    ok(statSync(path.join(EVIDENCE, f)).size > 10_000, `${f} is a real rendered image`);
  }
  console.log(`    evidence: ${count} page image(s) written to evidence/cycle9-math/`);
});

rmSync(outDir, { recursive: true, force: true });
console.log(`\n${n} checks passed — composed maths (cycle 9, B.1) verified against real PDFs.`);
