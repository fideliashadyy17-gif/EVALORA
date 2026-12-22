/**
 * EVALORA AI CORE — document validator (the "inspect + detect" QC steps).
 *
 * Renders are never trusted because they "completed": the produced bytes are
 * re-opened with pdfjs and the TEXT IS READ BACK page by page, then checked
 * against the spec that was requested — title present, every section heading
 * present, no blank pages, a body of real length. A render that lies (blank
 * page, dropped glyphs, missing section) fails here, before anything is
 * stored or offered as a download.
 *
 * The extraction mirrors `attachments.ts`: pdfjs-dist's legacy ESM build,
 * loaded dynamically, worker disabled — the same proven server-side path the
 * platform already uses to read uploaded PDFs.
 */

import type { DocumentSpec } from "./authoring";
import { pinServerPdfjsWorker } from "../../pdfjsWorkerPin";

export interface QcProblem {
  problem: string;
}

export interface QcResult {
  ok: boolean;
  pages: number;
  chars: number;
  problems: string[];
  /**
   * Format-specific unit count: PDF pages, DOCX paragraphs, XLSX sheets,
   * PPTX slides. `pages` stays the PDF page count (0 for other formats).
   */
  units?: number;
  /**
   * What visual quality control actually performed (cycle 5): `rendered`
   * means real page images were rendered and analysed; `layout` means only
   * the layout audit ran — the delivery text must not claim more.
   */
  visual?: {
    level: "layout" | "rendered";
    renderer?: string;
    pagesRendered?: number;
    warnings: string[];
    note: string;
  };
}

export type DocumentFormat = "pdf" | "docx" | "xlsx" | "pptx";

export const DOCUMENT_FORMATS: DocumentFormat[] = ["pdf", "docx", "xlsx", "pptx"];

/**
 * L2 content check (cycle 9): LaTeX that survived to the delivered text would
 * print as source instead of maths. Only unambiguous TeX shapes are flagged —
 * a command run (`\frac`), a delimiter pair whose body carries `_ ^ \`
 * (`$x^2$`), or a braced group (`_{`, `^{`) — so currency ("$25") and plain
 * identifiers ("report_v2") never trip it.
 */
export function latexResidueProblem(text: string): string | null {
  const command = text.match(/\\[a-zA-Z]{2,}/);
  if (command) return `raw LaTeX survived into the document: "${command[0]}"`;
  const delimiter = text.match(/\$\\|\$\{|\$\^|\$_|\^\{|\_\{/);
  if (delimiter) return `a maths delimiter survived into the document: "${delimiter[0]}"`;
  const pair = text.match(/\$([^$]{0,60})\$/);
  if (pair && /[_^\\]/.test(pair[1])) return `inline maths delimiters survived into the document: "$${pair[1]}$"`;
  return null;
}

/** Lowercase + strip combining marks + collapse space: tolerant of accents. */
function norm(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

interface PdfjsModule {
  /** Operator codes (pdfjs.OPS) — the layout audit walks the operator list. */
  OPS: Record<string, number>;
  getDocument: (src: {
    data: Uint8Array;
    useSystemFonts: boolean;
    isEvalSupported: boolean;
  }) => { promise: Promise<PdfDocumentLike> };
}

interface PdfDocumentLike {
  numPages: number;
  getPage: (n: number) => Promise<{
    getTextContent: () => Promise<{
      items: { str?: string; transform?: number[]; width?: number; height?: number }[];
    }>;
    getViewport: (opts: { scale: number }) => { width: number; height: number };
    /** pdfjs hides off-page text from getTextContent; the ops still carry it. */
    getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[] }>;
  }>;
  /** pdfjs v6 dropped `destroy()` on some builds — both are optional here. */
  destroy?: () => Promise<void>;
  cleanup?: () => void;
}

export async function loadPdfjs(): Promise<PdfjsModule> {
  // Every branch pins the matching worker module before returning: on the
  // server the fake-worker handler must come from `globalThis.pdfjsWorker`
  // (set by the statically traced worker import), never from pdf.js's
  // runtime resolution of the relative `workerSrc` default, which cannot be
  // traced into a Vercel lambda. See src/lib/pdfjsWorkerPin.ts for the
  // reproduced root cause.
  try {
    const mod = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as unknown as PdfjsModule;
    await pinServerPdfjsWorker("legacy");
    return mod;
  } catch {
    // The CJS test compile turns `import()` into `require()`, which refuses
    // ESM in older shapes: fall back to a genuine dynamic import.
    try {
      const mod = (await import("pdfjs-dist")) as unknown as PdfjsModule;
      await pinServerPdfjsWorker("standard");
      return mod;
    } catch {
      const dynImport = new Function("s", "return import(s)") as (s: string) => Promise<unknown>;
      const mod = (await dynImport("pdfjs-dist/legacy/build/pdf.mjs")) as PdfjsModule;
      await pinServerPdfjsWorker("legacy");
      return mod;
    }
  }
}

/** Read every page's text out of the produced bytes. */
export async function extractPdfText(bytes: Uint8Array): Promise<{ pages: number; perPage: string[]; combined: string }> {
  const pdfjs = await loadPdfjs();
  // Fresh copy: pdfjs takes ownership of the buffer it is handed.
  const data = new Uint8Array(bytes);
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise;
  try {
    const perPage: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      perPage.push(content.items.map((i) => i.str ?? "").join(" ").replace(/\s+/g, " ").trim());
    }
    return { pages: doc.numPages, perPage, combined: perPage.join("\n") };
  } finally {
    // pdfjs v6 dropped `destroy()` on the proxy in some builds: clean up what
    // exists, never let teardown fail an otherwise valid inspection.
    try {
      if (typeof doc.destroy === "function") await doc.destroy();
      else if (typeof doc.cleanup === "function") doc.cleanup();
    } catch {
      /* teardown is best-effort */
    }
  }
}

/**
 * The mandatory quality gate between "the bytes exist" and "the file may be
 * delivered": structure, length, title, every section heading, no blank page.
 */
export async function validateDocumentPdf(bytes: Uint8Array, spec: DocumentSpec): Promise<QcResult> {
  const problems: string[] = [];

  if (bytes.length < 5_000) {
    problems.push(`the file is only ${bytes.length} bytes — too small to be a real document`);
  }

  let pages = 0;
  let chars = 0;
  let combined = "";
  try {
    const text = await extractPdfText(bytes);
    pages = text.pages;
    combined = text.combined;
    chars = combined.length;
    const residue = latexResidueProblem(combined);
    if (residue) problems.push(residue);

    if (pages < 1) problems.push("the PDF has no pages");

    const titleInDoc = norm(spec.title).slice(0, 40);
    if (titleInDoc && !norm(combined).includes(titleInDoc)) {
      problems.push(`the title "${spec.title}" does not appear on any page`);
    }

    const combinedNorm = norm(combined);
    for (const section of spec.sections) {
      const heading = norm(section.heading).slice(0, 40);
      if (heading.length >= 4 && !combinedNorm.includes(heading)) {
        problems.push(`section heading missing from the rendered pages: "${section.heading}"`);
      }
    }

    const blank = text.perPage.filter((t) => t.replace(/\s/g, "").length < 20).length;
    if (pages > 1 && blank > 1) {
      problems.push(`${blank} pages contain no extractable text`);
    } else if (pages === 1 && blank > 0 && chars < 100) {
      problems.push("the only page contains almost no text");
    }

    const minBody = spec.sections.length * 120;
    if (chars < Math.max(400, minBody)) {
      problems.push(`the document body is too thin (${chars} characters of extracted text)`);
    }
  } catch (error) {
    problems.push(
      `the produced PDF could not be re-opened for inspection (${error instanceof Error ? error.message : "unreadable"})`,
    );
  }

  return { ok: problems.length === 0, pages, chars, problems, units: pages };
}

/* ── DOCX: re-open with mammoth (the platform's own DOCX reader) ─────────── */

export async function validateDocumentDocx(bytes: Uint8Array, spec: DocumentSpec): Promise<QcResult> {
  const problems: string[] = [];
  if (bytes.length < 2_000) problems.push(`the file is only ${bytes.length} bytes — too small to be a real document`);

  let chars = 0;
  let units = 0;
  try {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    // mammoth skips `m:oMath` entirely, so equation text is read straight
    // from document.xml — otherwise a maths-heavy document would look "thin"
    // and its equation text would escape the residue check.
    let mathText = "";
    try {
      const JSZip = (await import("jszip")).default;
      const zip = await JSZip.loadAsync(Buffer.from(bytes));
      const docXml = await zip.file("word/document.xml")?.async("string");
      if (docXml) mathText = Array.from(docXml.matchAll(/<m:t[^>]*>([^<]*)<\/m:t>/g), (m) => m[1]).join(" ");
    } catch {
      /* equation text is supplementary: mammoth's prose extraction still ran */
    }
    const fullText = `${value} ${mathText}`;
    chars = fullText.length;
    units = value.split(/\n{2,}/).filter((p) => p.trim()).length;
    const residue = latexResidueProblem(fullText);
    if (residue) problems.push(residue);
    const flat = norm(fullText);

    if (!flat.includes(norm(spec.title).slice(0, 40))) {
      problems.push(`the title "${spec.title}" does not appear in the document text`);
    }
    for (const section of spec.sections) {
      const heading = norm(section.heading).slice(0, 40);
      if (heading.length >= 4 && !flat.includes(heading)) {
        problems.push(`section heading missing from the document: "${section.heading}"`);
      }
    }
    const minBody = spec.sections.length * 120;
    if (chars < Math.max(400, minBody)) {
      problems.push(`the document body is too thin (${chars} characters of extracted text)`);
    }
  } catch (error) {
    problems.push(
      `the produced DOCX could not be re-opened for inspection (${error instanceof Error ? error.message : "unreadable"})`,
    );
  }
  return { ok: problems.length === 0, pages: 0, chars, problems, units };
}

/* ── XLSX: re-open with @e965/xlsx (the platform's own spreadsheet reader) ─ */

export async function validateDocumentXlsx(bytes: Uint8Array, spec: DocumentSpec): Promise<QcResult> {
  const problems: string[] = [];
  if (bytes.length < 2_000) problems.push(`the file is only ${bytes.length} bytes — too small to be a real workbook`);

  let chars = 0;
  let units = 0;
  try {
    const XLSX = await import("@e965/xlsx");
    const wb = XLSX.read(bytes, { type: "array" });
    units = wb.SheetNames.length;
    const cellText: string[] = [];
    for (const name of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[name], { header: 1, raw: false, defval: "" });
      for (const row of rows) for (const cell of row) if (cell != null) cellText.push(String(cell));
      cellText.push(name); // sheet names carry the section headings
    }
    const combined = cellText.join(" ");
    chars = combined.length;
    const residue = latexResidueProblem(combined);
    if (residue) problems.push(residue);
    const flat = norm(combined);

    // Cycle 9 (A.4): every "=" cell the spec asked for must exist as a REAL
    // <f> formula in the sheet XML — a flattened value is a failed delivery —
    // and every chart block must have its chart part.
    try {
      const JSZip = (await import("jszip")).default;
      const zip = await JSZip.loadAsync(Buffer.from(bytes));
      let formulaCount = 0;
      let sheetXmlText = "";
      for (const name of Object.keys(zip.files)) {
        if (/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) sheetXmlText += await zip.files[name].async("string");
      }
      formulaCount = (sheetXmlText.match(/<f>/g) ?? []).length;
      // Column 0 is the label column (always text), so a "=" there is literal
      // content by design — only value-column formulas must survive as <f>.
      const expectedFormulas = spec.sections
        .flatMap((s) => s.blocks)
        .filter((b) => b.kind === "table")
        .flatMap((b) => (b.kind === "table" ? b.rows : []))
        .flatMap((row) => row.slice(1))
        .filter((cell) => typeof cell === "string" && cell.startsWith("=") && cell.length > 1).length;
      if (formulaCount < expectedFormulas) {
        problems.push(`the spec asks for ${expectedFormulas} formula cell(s) but the file contains ${formulaCount}`);
      }
      const chartBlocks = spec.sections.flatMap((s) => s.blocks).filter((b) => b.kind === "chart");
      if (chartBlocks.length) {
        const chartParts = Object.keys(zip.files).filter((n) => /^xl\/charts\/chart\d+\.xml$/.test(n));
        if (chartParts.length < chartBlocks.length) {
          problems.push(`the spec asks for ${chartBlocks.length} chart(s) but the file contains ${chartParts.length}`);
        }
      }
    } catch {
      problems.push("the workbook package could not be re-opened for formula and chart inspection");
    }

    if (units < 2) problems.push(`the workbook has only ${units} sheet — a document needs its cover and content`);
    if (!flat.includes(norm(spec.title).slice(0, 40))) {
      problems.push(`the title "${spec.title}" does not appear in the workbook`);
    }
    for (const section of spec.sections) {
      const heading = norm(section.heading).slice(0, 40);
      if (heading.length >= 4 && !flat.includes(heading)) {
        problems.push(`section missing from the workbook: "${section.heading}"`);
      }
    }
    const minBody = spec.sections.length * 80;
    if (chars < Math.max(300, minBody)) {
      problems.push(`the workbook content is too thin (${chars} characters of extracted cells)`);
    }
  } catch (error) {
    problems.push(
      `the produced XLSX could not be re-opened for inspection (${error instanceof Error ? error.message : "unreadable"})`,
    );
  }
  return { ok: problems.length === 0, pages: 0, chars, problems, units };
}

/* ── PPTX: re-open the actual zip and inspect its real slides ───────────── */

export async function validateDocumentPptx(bytes: Uint8Array, spec: DocumentSpec): Promise<QcResult> {
  const problems: string[] = [];
  if (bytes.length < 3_000) problems.push(`the file is only ${bytes.length} bytes — too small to be a real presentation`);

  let chars = 0;
  let units = 0;
  try {
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(Buffer.from(bytes));
    const slideNames = Object.keys(zip.files)
      .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => (parseInt(a.replace(/\D/g, ""), 10) ?? 0) - (parseInt(b.replace(/\D/g, ""), 10) ?? 0));
    units = slideNames.length;

    const texts: string[] = [];
    // PowerPoint escapes XML inside the runs (an apostrophe arrives as
    // &apos;) — decode before matching, or every heading with an apostrophe
    // would look "missing".
    const decodeXml = (t: string) =>
      t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
    for (const name of slideNames) {
      const xml = await zip.files[name].async("string");
      for (const m of xml.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)) texts.push(decodeXml(m[1]));
    }
    const combined = texts.join("\n");
    chars = combined.length;
    const residue = latexResidueProblem(combined);
    if (residue) problems.push(residue);
    const flat = norm(combined);

    const expectedMin = spec.sections.length + (spec.cover !== false ? 1 : 0);
    if (units < expectedMin) {
      problems.push(`the presentation has ${units} slide(s) but the spec needs at least ${expectedMin} (cover + one per section)`);
    }
    if (units < 2) problems.push(`the presentation has only ${units} slide — nothing to present`);
    if (!flat.includes(norm(spec.title).slice(0, 40))) {
      problems.push(`the title \"${spec.title}\" does not appear on any slide`);
    }
    for (const section of spec.sections) {
      const heading = norm(section.heading).slice(0, 40);
      if (heading.length >= 4 && !flat.includes(heading)) {
        problems.push(`section heading missing from the slides: \"${section.heading}\"`);
      }
    }
    // Every chart must exist as a real chart part with its cached data.
    const chartParts = Object.keys(zip.files).filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n));
    const chartBlocks = spec.sections.flatMap((s) => s.blocks).filter((b) => b.kind === "chart");
    if (chartBlocks.length && chartParts.length < chartBlocks.length) {
      problems.push(`the spec asks for ${chartBlocks.length} chart(s) but the file contains ${chartParts.length}`);
    }
    if (chartBlocks.length) {
      let chartXml = "";
      for (const name of chartParts) chartXml += await zip.files[name].async("string");
      for (const block of chartBlocks) {
        if (block.kind !== "chart") continue;
        if (block.labels[0] && !norm(chartXml).includes(norm(block.labels[0]))) {
          problems.push(`the chart data for \"${block.title ?? block.labels[0]}\" is missing from the chart part`);
        }
      }
    }
    const minBody = spec.sections.length * 90;
    if (chars < Math.max(400, minBody)) {
      problems.push(`the slide text is too thin (${chars} characters extracted from the slides)`);
    }
  } catch (error) {
    problems.push(
      `the produced PPTX could not be re-opened for inspection (${error instanceof Error ? error.message : "unreadable"})`,
    );
  }
  return { ok: problems.length === 0, pages: 0, chars, problems, units };
}

/** Format dispatch — the pipeline's single QC entry point. */
export async function validateDocumentBytes(
  bytes: Uint8Array,
  spec: DocumentSpec,
  format: DocumentFormat,
): Promise<QcResult> {
  if (format === "docx") return validateDocumentDocx(bytes, spec);
  if (format === "xlsx") return validateDocumentXlsx(bytes, spec);
  if (format === "pptx") return validateDocumentPptx(bytes, spec);
  return validateDocumentPdf(bytes, spec);
}
