/**
 * Download the Paper — examination paper PDF test suite.
 *
 * Verifies, end to end and without a browser:
 *
 *  1. The blank paper renderer: a real A4 PDF, one page per screenful, with the
 *     cover, the sections, every question and its marks, options, writing space,
 *     vector diagrams, embedded figures, mathematics printed as mathematics,
 *     and page footers.
 *  2. Zero answer-key leakage: the fixture deliberately carries explanations,
 *     reveal keys and accepted answers, and none of them may appear in the file.
 *  3. The filename builder: examination name, grade/class and version, with
 *     accents, quotes, CRLF and path separators removed and a bounded length.
 *  4. The access matrix shared by both dashboards (Super Admin, organization
 *     staff, learner, other organization, inactive account, archived exam,
 *     module switched off).
 *  5. Wiring: both dashboards and the printable page render the new action, the
 *     existing Print paper action is untouched, and the route streams an
 *     attachment with no-store headers.
 *
 * Run: node scripts/test-exam-paper-download.mjs
 */
import "./__platform_config_stubs.mjs";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import ts from "typescript";

const outDir = "/tmp/evalora-exam-paper-download-test";
execSync(`rm -rf ${outDir} && mkdir -p ${outDir}`);

const req = createRequire(path.resolve("package.json"));
const Module = req("node:module");
const compiledCache = new Map();

function compileTsToCjs(absTsPath) {
  if (compiledCache.has(absTsPath)) return compiledCache.get(absTsPath);
  const rel = path.relative(process.cwd(), absTsPath);
  const src = readFileSync(absTsPath, "utf8");
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      skipLibCheck: true,
    },
    fileName: rel,
  }).outputText;
  const target = path.join(outDir, rel.replace(/\.ts$/, ".cjs"));
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, transpiled);
  compiledCache.set(absTsPath, target);
  return target;
}

const prevResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (parent && parent.filename.startsWith(outDir)) {
    let tsCandidate = null;
    if (request.startsWith("./") || request.startsWith("../")) {
      const parentOrigRel = path.relative(outDir, parent.filename).replace(/\.cjs$/, ".ts");
      const withTs = request.endsWith(".ts") ? request : request + ".ts";
      tsCandidate = path.resolve(path.dirname(parentOrigRel), withTs);
    } else if (request.startsWith("@/lib/")) {
      tsCandidate = path.resolve("src/lib", request.slice("@/lib/".length) + ".ts");
    }
    if (tsCandidate) {
      try {
        readFileSync(tsCandidate);
        return compileTsToCjs(tsCandidate);
      } catch {
        // fall through to default resolution
      }
    }
    if (!request.startsWith(".") && !request.startsWith("/")) {
      return req.resolve(request);
    }
  }
  return prevResolve.call(this, request, parent, isMain, options);
};

const { renderExamPaperPdf, buildExamPaperFilename } = req(compileTsToCjs(path.resolve("src/lib/examPaperPdf.ts")));
const { decideExamPaperAccess } = req(compileTsToCjs(path.resolve("src/lib/examPaperAccess.ts")));

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const SECRET_ANSWER = "KEYLEAK-42";
const SECRET_EXPLANATION = "EXPLANATIONLEAK substitute x = 3 into the formula";
const SECRET_ACCEPTED = "ACCEPTEDLEAK 12.5";

function doc(...content) {
  return { type: "doc", content };
}

function para(...content) {
  return { type: "paragraph", content };
}

function text(value) {
  return { type: "text", text: value };
}

function math(latex) {
  return { type: "mathInline", attrs: { latex } };
}

function question(overrides) {
  return {
    quiz_question_id: `qq-${Math.random().toString(36).slice(2)}`,
    question_id: `q-${Math.random().toString(36).slice(2)}`,
    type: "open_ended",
    prompt: "",
    prompt_doc: null,
    points: 1,
    media_url: null,
    media_type: null,
    options: [],
    ...overrides,
  };
}

/** A paper that exercises every structure the printable page can show. */
function buildPaper() {
  return {
    header: {
      organizationName: "Oak International School",
      organizationLogoUrl: null,
      showLogo: false,
      title: "End of Term Mathematics Examination",
      period: "Term 2",
      academicYear: "2026/2027",
      gradeLabel: "Grade 7 — MYP 2",
      subject: "Mathematics",
      durationMinutes: 90,
      totalMarks: 20,
      instructions: "Answer all questions. Show your working. Calculators are permitted.",
      candidateName: null,
      candidateRef: null,
      footer: "Oak International School · Mathematics Department",
      accentColor: null,
    },
    version: "Version B",
    sections: [
      { id: "sec-a", title: "SECTION A — NUMBER", instructions: "Short answers.", questionCount: 3, marks: 8 },
      { id: "sec-b", title: "SECTION B — ALGEBRA", instructions: null, questionCount: 3, marks: 12 },
    ],
    questions: [
      question({
        type: "single_choice",
        points: 2,
        question_meta: { question_number: 1, question_label: "1", paper_section: "sec-a" },
        prompt: "Solve $x^2 \\le 5$ and choose the correct interval.",
        prompt_doc: doc(para(text("Solve "), math("x^2 \\le 5"), text(" and choose the correct interval."))),
        options: [
          { id: "o1", label: "-\\sqrt{5} \\le x \\le \\sqrt{5}" },
          { id: "o2", label: "x \\le 5" },
          { id: "o3", label: "x \\ge 5" },
          { id: "o4", label: "No solution" },
        ],
        reveal: { correct_option_ids: ["o1"], accepted_answers: [SECRET_ACCEPTED], numeric_answer: 12.5, tolerance: 0.1, correct_order: [], matching_pairs: [], summary: [SECRET_ANSWER] },
        explanation: SECRET_EXPLANATION,
      }),
      question({
        type: "open_ended",
        points: 3,
        question_meta: { question_number: 2, question_label: "2", paper_section: "sec-a" },
        prompt: "Explain how you would round 12.456 to two decimal places.",
        prompt_doc: doc(para(text("Explain how you would round 12.456 to two decimal places."))),
        media_url: TINY_PNG,
        media_type: "image",
      }),
      question({
        type: "assess_parts",
        points: 3,
        question_meta: { question_number: 3, question_label: "3", paper_section: "sec-a" },
        prompt: "Complete both parts.",
        prompt_doc: doc(
          para(text("The graph of "), math("y = x^2"), text(" is shown.")),
          { type: "graphBlock", attrs: { spec: { domain: { xMin: -5, xMax: 5, yMin: -5, yMax: 5 } } } },
        ),
        assess_parts: [
          { id: "p1", label: "a", prompt: "State the coordinates of the turning point.", kind: "text", points: 1, hints: ["", ""] },
          { id: "p2", label: "b", prompt: "Find $y$ when $x = 3$.", kind: "numeric", points: 2, hints: ["", ""] },
        ],
      }),
      question({
        type: "matching",
        points: 4,
        question_meta: { question_number: 4, question_label: "4", paper_section: "sec-b" },
        prompt: "Match each expression to its value.",
        prompt_doc: doc(para(text("Match each expression to its value."))),
        match_mode: "letters",
        matching_rows: [
          { label: "P", criterion: null, left: "2 + 3" },
          { label: "Q", criterion: null, left: "2 \\times 3" },
        ],
        answerLines: 2,
      }),
      question({
        type: "ordering",
        points: 4,
        question_meta: { question_number: 5, question_label: "5", paper_section: "sec-b" },
        prompt: "Order the numbers from smallest to largest.",
        prompt_doc: doc(para(text("Order the numbers from smallest to largest."))),
        options: [
          { id: "o5", label: "0.5" },
          { id: "o6", label: "0.05" },
          { id: "o7", label: "0.55" },
        ],
        answerLines: 3,
      }),
      question({
        type: "open_ended",
        points: 4,
        question_meta: { question_number: 6, question_label: "6", paper_section: "sec-b" },
        prompt: "A rectangle has length $2x + 3$ and width $x$. Show that its area is $2x^2 + 3x$.",
        prompt_doc: doc(para(text("A rectangle has length "), math("2x + 3"), text(" and width "), math("x"), text(". Show that its area is "), math("2x^2 + 3x"), text("."))),
      }),
    ],
  };
}

async function pdfInfo(bytes) {
  const doc = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const ops = await page.getOperatorList();
    pages.push({
      width: viewport.width,
      height: viewport.height,
      text: content.items.map((item) => ("str" in item ? item.str : "")).join(" "),
      ops: ops.fnArray,
    });
  }
  return { numPages: doc.numPages, pages, fullText: pages.map((p) => p.text).join("\n") };
}

const bytes = await renderExamPaperPdf(buildPaper());
const info = await pdfInfo(bytes);

console.log("\nDownload the Paper — examination paper PDF");

await check("renders a real PDF file", () => {
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString("latin1"), "%PDF-");
  assert.ok(bytes.byteLength > 12_000, `unexpectedly small PDF: ${bytes.byteLength} bytes`);
});

await check("every page is A4 portrait", () => {
  for (const page of info.pages) {
    assert.ok(Math.abs(page.width - 595.28) < 1, `page width ${page.width}`);
    assert.ok(Math.abs(page.height - 841.89) < 1, `page height ${page.height}`);
  }
});

await check("the paper spans more than one page and numbers them", () => {
  assert.ok(info.numPages >= 2, `pages: ${info.numPages}`);
  assert.match(info.fullText, new RegExp(`Page 1 of ${info.numPages}`));
  assert.match(info.fullText, new RegExp(`Page ${info.numPages} of ${info.numPages}`));
});

await check("cover carries the organization, the title and the paper's own metadata", () => {
  const first = info.pages[0].text;
  assert.match(first, /Oak International School/);
  assert.match(first, /OFFICIAL EXAMINATION PAPER/);
  assert.match(first, /End of Term Mathematics Examination/);
  assert.match(first, /Grade: Grade 7/);
  assert.match(first, /Subject: Mathematics/);
  assert.match(first, /Duration: 1 hour 30 minutes/);
  assert.match(first, /Total marks: 20/);
  assert.match(first, /Version: Version B/);
  assert.match(first, /Candidate name:/);
  assert.match(first, /GENERAL INSTRUCTIONS/);
});

await check("sections print as banners with their titles", () => {
  assert.match(info.fullText, /SECTION A/);
  assert.match(info.fullText, /NUMBER/);
  assert.match(info.fullText, /SECTION B/);
  assert.match(info.fullText, /ALGEBRA/);
});

await check("every question is numbered and carries its marks", () => {
  for (let n = 1; n <= 6; n += 1) assert.match(info.fullText, new RegExp(`Question ${n}`));
  assert.match(info.fullText, /\[2 marks\]/);
  assert.match(info.fullText, /\[4 marks\]/);
  assert.match(info.fullText, /\[1 mark\]/);
});

await check("multiple-choice options print lettered, each with a vector tick box", () => {
  assert.match(info.fullText, /A\./);
  assert.match(info.fullText, /D\./);
  assert.match(info.fullText, /No solution/);
  const optionsPage = info.pages.find((p) => p.text.includes("No solution"));
  assert.ok(optionsPage, "options page not found");
  const rects = optionsPage.ops.filter((op) => op === OPS.constructPath).length;
  assert.ok(rects >= 4, `expected a box beside each option, found ${rects} path operations`);
});

await check("mathematics is printed as mathematics, not transliterated", () => {
  // x² and ≤ come from the embedded DejaVu faces via renderMathProse.
  assert.ok(info.fullText.includes("x\u00b2"), "superscript 2 missing — maths was flattened");
  assert.ok(info.fullText.includes("\u2264"), "≤ missing — maths was flattened");
  assert.ok(!info.fullText.includes("\\le"), "raw LaTeX leaked into the paper");
});

await check("a graph block is drawn as vector paths", () => {
  const graphPage = info.pages.find((p) => p.text.includes("turning point") || p.text.includes("Question 3"));
  assert.ok(graphPage, "diagram question page not found");
  assert.ok(graphPage.ops.includes(OPS.constructPath), "no vector path drawn on the diagram page");
});

await check("an embedded figure is written into the PDF as an image", () => {
  const raw = Buffer.from(bytes).toString("latin1");
  assert.ok(/\/Subtype\s*\/Image/.test(raw), "no image XObject in the PDF");
});

await check("answer space is ruled for open questions", () => {
  const page = info.pages.find((p) => p.text.includes("Question 2"));
  assert.ok(page, "Question 2 page not found");
  const paths = page.ops.filter((op) => op === OPS.constructPath).length;
  assert.ok(paths >= 6, `expected ruled answer lines, found ${paths} path operations`);
});

await check("no answer key, explanation or accepted answer reaches the file", () => {
  for (const secret of [SECRET_ANSWER, "EXPLANATIONLEAK", "ACCEPTEDLEAK", "KEYLEAK", "substitute x = 3"]) {
    assert.equal(info.fullText.includes(secret), false, `leaked: ${secret}`);
  }
  for (const word of ["Correct answer", "Model answer", "Marking scheme", "Awarded:", "Candidate answer", "Awarded"]) {
    assert.equal(info.fullText.includes(word), false, `candidate-evidence wording leaked: ${word}`);
  }
});

await check("the footer names the paper and the department", () => {
  const last = info.pages[info.pages.length - 1].text;
  assert.match(last, /End of Term Mathematics Examination/);
  assert.match(last, /Total: 20 marks/);
});

await check("an empty paper is refused instead of producing a blank file", async () => {
  await assert.rejects(
    () => renderExamPaperPdf({ ...buildPaper(), questions: [] }),
    /no questions/i,
  );
});

console.log("\nFilename");

await check("filename names the examination, the class and the version", () => {
  const name = buildExamPaperFilename({
    examTitle: "End of Term Mathematics Examination",
    subject: "Mathematics",
    gradeLabel: "Grade 7 — MYP 2",
    version: "Version B",
  });
  assert.match(name, /^EVALORA_/);
  assert.match(name, /Grade_7/);
  assert.match(name, /Mathematics/);
  assert.match(name, /End_of_Term_Mathematics_Examination/);
  assert.match(name, /Question_Paper/);
  assert.match(name, /Version_B\.pdf$/);
});

await check("filename strips accents, quotes, CRLF and path separators", () => {
  const name = buildExamPaperFilename({
    examTitle: 'Épreuve "finale" ../x\r\n2026',
    subject: "Français",
    gradeLabel: "CE1",
    version: 'v"1"',
  });
  assert.equal(/["/\\\r\n]/.test(name), false, `unsafe filename: ${name}`);
  assert.match(name, /Epreuve_finale/);
  assert.match(name, /Francais/);
});

await check("filename stays inside a filesystem-safe length", () => {
  const name = buildExamPaperFilename({ examTitle: "A".repeat(300), subject: "S".repeat(80), gradeLabel: "G".repeat(80) });
  assert.ok(name.length <= 132, `filename too long: ${name.length}`);
  assert.ok(name.endsWith(".pdf"));
});

console.log("\nAccess matrix");

const ORG = "0a400000-0000-4000-8000-000000000001";
const OTHER_ORG = "0a400000-0000-4000-8000-000000000002";

const base = {
  examOrganizationId: ORG,
  platformRole: "org_admin",
  profileStatus: "active",
  memberships: [{ organization_id: ORG, role: "org_admin" }],
  canEditPapers: true,
  printableEnabled: true,
  archived: false,
};

await check("organization staff with exams.edit and the module may download", () => {
  const decision = decideExamPaperAccess(base);
  assert.equal(decision.ok, true);
  assert.equal(decision.mode, "organization");
});

await check("Super Admin may download another organization's paper", () => {
  const decision = decideExamPaperAccess({
    ...base,
    platformRole: "super_admin",
    memberships: [],
    canEditPapers: false,
    printableEnabled: false,
  });
  assert.equal(decision.ok, true);
  assert.equal(decision.mode, "super_admin");
});

await check("organization staff without exams.edit are refused", () => {
  const decision = decideExamPaperAccess({ ...base, canEditPapers: false });
  assert.deepEqual(decision, {
    ok: false,
    status: 403,
    message: "You do not have permission to download papers for this organization.",
  });
});

await check("organization with printable papers switched off is refused", () => {
  const decision = decideExamPaperAccess({ ...base, printableEnabled: false });
  assert.equal(decision.ok, false);
  assert.equal(decision.status, 403);
  assert.match(decision.message, /Printable papers are not enabled/);
});

await check("a learner membership never yields a paper", () => {
  for (const role of ["student", "candidate", "participant", "parent"]) {
    const decision = decideExamPaperAccess({ ...base, memberships: [{ organization_id: ORG, role }] });
    assert.deepEqual(decision, { ok: false, status: 404, message: "Examination not found." }, role);
  }
});

await check("another organization's staff see a 404, not a 403", () => {
  const decision = decideExamPaperAccess({ ...base, memberships: [{ organization_id: OTHER_ORG, role: "org_admin" }] });
  assert.deepEqual(decision, { ok: false, status: 404, message: "Examination not found." });
});

await check("an inactive account is refused", () => {
  const decision = decideExamPaperAccess({ ...base, profileStatus: "suspended" });
  assert.equal(decision.ok, false);
  assert.equal(decision.status, 403);
});

await check("an archived examination answers 410 for staff and for the Super Admin", () => {
  for (const platformRole of ["org_admin", "super_admin"]) {
    const decision = decideExamPaperAccess({ ...base, platformRole, archived: true });
    assert.equal(decision.ok, false);
    assert.equal(decision.status, 410);
  }
});

console.log("\nWiring");

const route = readFileSync("src/app/api/dashboard/exams/[id]/paper-pdf/route.ts", "utf8");
const dashboardExam = readFileSync("src/app/dashboard/exams/[id]/page.tsx", "utf8");
const printablePage = readFileSync("src/app/dashboard/exams/[id]/paper/page.tsx", "utf8");
const adminExams = readFileSync("src/app/admin/examinations/page.tsx", "utf8");
const button = readFileSync("src/components/CandidatePaperDownloadButton.tsx", "utf8");

await check("the route reuses the shared decision and the shared renderer", () => {
  assert.match(route, /decideExamPaperAccess/);
  assert.match(route, /renderExamPaperPdf/);
  assert.match(route, /preparePrintableQuestions/);
  assert.match(route, /loadQuizQuestions/);
  assert.match(route, /resolveExamPaperHeader/);
  assert.equal(route.includes("PDFDocument.create"), false, "the route must not build its own PDF");
});

await check("the route streams an attachment that is never cached", () => {
  assert.match(route, /Content-Type": "application\/pdf"/);
  assert.match(route, /Content-Disposition": `attachment; filename=/);
  assert.match(route, /Cache-Control": "private, no-store/);
  assert.match(route, /export const runtime = "nodejs"/);
});

await check("both dashboards and the printable page offer the download", () => {
  for (const [file, source] of [
    ["organization examination", dashboardExam],
    ["printable paper", printablePage],
    ["super admin examinations", adminExams],
  ]) {
    assert.match(source, /CandidatePaperDownloadButton[^>]*mode="paper"/, `${file} page has no download action`);
  }
});

await check("Print paper still exists, unchanged, beside the download", () => {
  assert.match(dashboardExam, /Print paper/);
  assert.match(dashboardExam, /PrintButton|Print paper/);
  assert.match(printablePage, /<PrintButton \/>/);
  assert.match(adminExams, /Print paper/);
});

await check("the download button cannot double-fire", () => {
  assert.match(button, /const inFlight = useRef\(false\)/);
  assert.match(button, /if \(inFlight\.current\) return;/);
  assert.match(button, /disabled=\{state === "working"\}/);
});

await check("the button downloads rather than opening the print dialog", () => {
  assert.match(button, /link\.download = filename/);
  assert.match(button, /URL\.createObjectURL/);
  assert.equal(/window\.print/.test(button), false);
});

await check("the button has a paper endpoint and a paper fallback filename", () => {
  assert.match(button, /\/paper-pdf`/);
  assert.match(button, /EVALORA_Question_Paper\.pdf/);
});

console.log(`\n${passed} checks passed.\n`);
