// The server-side pdf.js worker pin — the production fix for the reported
// Organization AI Assistant failure ("Produce a PDF of Grade 7 worksheet on
// fractions" → "Setting up fake worker failed: Cannot find module
// …/pdf.worker.mjs" → "Nothing was saved").
//
// The defect only appears when pdf.js cannot resolve its RELATIVE runtime
// `workerSrc` ("./pdf.worker.mjs") — exactly the state of a Vercel lambda,
// where the server bundle ships only statically traceable files, and exactly
// what every local test masked because the file exists inside node_modules.
// This suite recreates that condition faithfully in a FRESH process, before
// anything loads pdf.js: `GlobalWorkerOptions.workerSrc` is poisoned with an
// impossible path. It then proves that every server-side PDF reader still
// re-opens REAL bytes — served by the statically imported worker module
// through `globalThis.pdfjsWorker` — while a genuinely invalid PDF still
// fails QC honestly. Nothing here disables, fakes or weakens inspection.
//
// No network and no database: bytes are generated with pdf-lib, the modules
// are the project's own, compiled with the project's tsconfig.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// ── Compile the three server-side pdf.js readers + the pin ─────────────────
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-pdfpin-"));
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
        path.join(root, "src/lib/ai/production/validate.ts"),
        path.join(root, "src/lib/ai/attachments.ts"),
        path.join(root, "src/lib/extractServer.ts"),
        path.join(root, "src/lib/pdfjsWorkerPin.ts"),
        // Ambient declarations the project's own tsconfig picks up via
        // "**/*.ts" but this narrow suite include must list explicitly.
        path.join(root, "src/types/word-extractor.d.ts"),
        path.join(root, "src/types/pdfjs-worker.d.ts"),
      ],
    },
    null,
    2,
  ),
);
try {
  const tsc = path.join(root, "node_modules", "typescript", "lib", "tsc.js");
  execFileSync(process.execPath, [tsc, "-p", tsconfigPath], { stdio: "pipe", cwd: root });
} catch (error) {
  console.error(String(error.stdout ?? "") || String(error));
  throw new Error("tsc failed for the pdf-worker pin suite");
}

// ── Bare specifiers resolve against the repo (the suites' shared seam) ─────
const repoRequire = createRequire(path.join(root, "package.json"));
const requireCompiled = createRequire(import.meta.url);
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request.startsWith(".") || request.startsWith("/") || request.startsWith("node:")) {
    return originalLoad.apply(this, arguments);
  }
  return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
};

// ── Poison FIRST: pdf.js must never be loaded before this line ─────────────
// Same defect as production: the worker file cannot be reached through the
// runtime-relative `workerSrc`. A pre-fix build fails every check below.
const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
const POISON = "file:///nonexistent-evalora-worker/pdf.worker.mjs";
pdfjs.GlobalWorkerOptions.workerSrc = POISON;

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

// ── Real PDF bytes (generated, never faked) ────────────────────────────────
const { PDFDocument, StandardFonts } = await import("pdf-lib");
const doc = await PDFDocument.create();
doc.setTitle("Grade 7 Mathematics — Fractions Worksheet");
doc.setAuthor("EVALORA QC");
const page = doc.addPage([595, 842]);
const font = await doc.embedFont(StandardFonts.Helvetica);
const lines = [
  "Grade 7 Mathematics — Fractions Worksheet",
  "Exercises",
  "Simplify 18/24 to lowest terms.",
  "Order 5/6, 7/10 and 2/3 from least to greatest.",
  "Compute 3/4 + 2/9 and simplify the result.",
  "Compute 7/8 - 5/12 and simplify the result.",
  "Compare 4/9 and 5/12 with the <, > or = symbol.",
  "Express 0.625 as a fraction in lowest terms.",
  "Build two fractions equivalent to 3/5 with denominators 15 and 40.",
  "A recipe needs 2/3 cup of sugar; you have 3/4 cup.",
  "Show the common denominator you chose at each step of the procedure.",
  "Rewrite every fraction before combining and simplify the final result.",
  "Use the number line sketches to justify the order you give.",
  "Answer key: 18/24 = 3/4; 3/4 + 2/9 = 35/36; 7/8 - 5/12 = 11/24.",
  "Answer key: order is 7/10 < 2/3 < 5/6; 0.625 = 5/8 = 25/40.",
  "Simplify each fraction to lowest terms before you begin the ordering work.",
  "Write the least common denominator above each pair of fractions first.",
  "Check every step against the procedure printed at the top of this sheet.",
  "Challenge: find two unit fractions whose sum is 5/6 using denominator 30.",
  "Challenge: a tank 5/8 full after 7/20 more is filled to 39/40 of capacity.",
  "Hand in the sheet with the answer key section completed and self-marked.",
];
lines.forEach((text, i) => page.drawText(text, { x: 50, y: 780 - i * 28, size: 12, font }));
// More pages of real exercise text: the QC gate rejects files under
// 5000 bytes as "too small to be a real document".
const extra = [
  "Simplify each fraction and write the greatest common divisor you used.",
  "Order the group from least to greatest using a common denominator.",
  "Rewrite both fractions with denominator 36 before you add them.",
  "Check that your final answer is in lowest terms before moving on.",
  "Explain in one sentence why 5/8 is greater than 3/5.",
  "Sketch the two fractions on the number line to justify the order.",
];
for (let p = 2; p <= 4; p += 1) {
  const pg = doc.addPage([595, 842]);
  for (let i = 0; i < 24; i += 1) {
    pg.drawText(`${extra[i % extra.length]} (page ${p}, item ${i + 1})`, {
      x: 50,
      y: 780 - i * 28,
      size: 12,
      font,
    });
  }
}
const goodBytes = await doc.save();

// A roster PDF for the student-import extractor (two cells per row).
// Enough real text that the extractor does not classify it as a scan.
const roster = await PDFDocument.create();
const rpage = roster.addPage([400, 260]);
const rfont = await roster.embedFont(StandardFonts.Helvetica);
const rosterLines = [
  ["Name", "Class"],
  ["Alice", "7A"],
  ["Bob", "7B"],
  ["Carol", "7C"],
  ["Dave", "7D"],
];
rosterLines.forEach(([name, klass], i) => {
  const y = 220 - i * 30;
  rpage.drawText(name, { x: 40, y, size: 12, font: rfont });
  rpage.drawText(klass, { x: 220, y, size: 12, font: rfont });
});
const rosterBytes = await roster.save();

const validate = requireCompiled(path.join(outDir, "out/lib/ai/production/validate.js"));
const attachments = requireCompiled(path.join(outDir, "out/lib/ai/attachments.js"));
const extractServer = requireCompiled(path.join(outDir, "out/lib/extractServer.js"));

const spec = {
  title: "Grade 7 Mathematics — Fractions Worksheet",
  subtitle: "Unit 3",
  cover: false,
  sections: [
    {
      heading: "Exercises",
      blocks: [
        {
          kind: "paragraph",
          text:
            "Simplify each fraction to lowest terms, order the given groups from least to greatest with a common denominator, and compute every addition and subtraction of fractions with unlike denominators. Show the common denominator you chose at each step, rewrite every fraction before combining, and simplify the final result completely before writing it on the answer line of the sheet.",
        },
      ],
    },
  ],
};

/* ═══ 1. The production reader: reopen real bytes under a poisoned workerSrc ═ */

await test("extractPdfText re-opens a real PDF even when workerSrc cannot resolve (fresh process, poisoned first)", async () => {
  const text = await validate.extractPdfText(goodBytes);
  eq(text.pages, 4, "all four pages read back");
  const flat = text.combined.replace(/\s+/g, " ");
  ok(flat.includes("Fractions Worksheet"), `title read back: ${flat.slice(0, 200)}`);
  ok(/3\/4 \+ 2\/9/.test(flat), "the exercise text is really extracted");
  ok(flat.includes("35/36"), "the answer key line is really extracted");
});

await test("the pin is what served the load: globalThis.pdfjsWorker is set, workerSrc never consulted", () => {
  ok(globalThis.pdfjsWorker?.WorkerMessageHandler, "pdf.worker.mjs pinned its handler on globalThis");
  eq(pdfjs.GlobalWorkerOptions.workerSrc, POISON, "the poisoned workerSrc was in place the whole time");
});

await test("the QC gate re-opens the same bytes and passes them for real", async () => {
  const qc = await validate.validateDocumentPdf(goodBytes, spec);
  ok(qc.ok, `QC problems: ${qc.problems.join("; ")}`);
  eq(qc.pages, 4, "QC counted the pages");
});

/* ═══ 2. A genuinely invalid PDF still fails honestly — never a fake pass ══ */

const invalidBytes = new Uint8Array(2_200);
invalidBytes.set(new TextEncoder().encode("%PDF-1.7\n"), 0);
for (let i = 9; i < invalidBytes.length; i += 1) invalidBytes[i] = (i * 37) % 251;

await test("a genuinely invalid PDF fails QC with the reopen problem — no silent success", async () => {
  const qc = await validate.validateDocumentPdf(invalidBytes, spec);
  eq(qc.ok, false, "invalid bytes must never pass");
  ok(
    qc.problems.some((p) => /could not be re-opened for inspection/.test(p)),
    `expected the reopen problem, got: ${qc.problems.join("; ")}`,
  );
  let threw = false;
  try {
    await validate.extractPdfText(invalidBytes);
  } catch {
    threw = true;
  }
  ok(threw, "extractPdfText must reject invalid bytes instead of returning pages");
});

/* ═══ 3. The other two server-side readers: same pin, same proof ══════════ */

await test("attachment PDF extraction re-opens real bytes under the poisoned workerSrc", async () => {
  const decoded = await attachments.decodeAttachment({
    name: "fractions-worksheet.pdf",
    mime: "application/pdf",
    dataBase64: Buffer.from(goodBytes).toString("base64"),
  });
  eq(decoded.kind, "document");
  ok(decoded.text.includes("Fractions Worksheet"), `attachment text: ${decoded.text.slice(0, 200)}`);
  ok(/35\/36/.test(decoded.text), "the attachment reader extracted the answer key");
});

await test("the student-import PDF extractor re-opens real bytes under the poisoned workerSrc", async () => {
  const res = await extractServer.extractStudentRows("roster.pdf", Buffer.from(rosterBytes));
  eq(res.method, "pdf text layer");
  ok(!res.needsOcr, "a text-layer PDF must not be reported as a scan");
  const flat = res.rows.flat().join(" ");
  ok(flat.includes("Alice") && flat.includes("7A"), `roster rows: ${JSON.stringify(res.rows)}`);
});

console.log(`\n${n} checks passed — pdf.js worker pin verified with a poisoned workerSrc in a fresh process.`);
rmSync(outDir, { recursive: true, force: true });
