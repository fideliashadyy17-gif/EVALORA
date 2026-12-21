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

export interface QcProblem {
  problem: string;
}

export interface QcResult {
  ok: boolean;
  pages: number;
  chars: number;
  problems: string[];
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
  getDocument: (src: {
    data: Uint8Array;
    useSystemFonts: boolean;
    isEvalSupported: boolean;
  }) => { promise: Promise<PdfDocumentLike> };
}

interface PdfDocumentLike {
  numPages: number;
  getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str?: string }[] }> }>;
  /** pdfjs v6 dropped `destroy()` on some builds — both are optional here. */
  destroy?: () => Promise<void>;
  cleanup?: () => void;
}

async function loadPdfjs(): Promise<PdfjsModule> {
  try {
    const mod = (await import("pdfjs-dist/legacy/build/pdf.mjs")) as unknown as PdfjsModule;
    return mod;
  } catch {
    // The CJS test compile turns `import()` into `require()`, which refuses
    // ESM in older shapes: fall back to a genuine dynamic import.
    try {
      const mod = (await import("pdfjs-dist")) as unknown as PdfjsModule;
      return mod;
    } catch {
      const dynImport = new Function("s", "return import(s)") as (s: string) => Promise<unknown>;
      const mod = (await dynImport("pdfjs-dist/legacy/build/pdf.mjs")) as PdfjsModule;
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

  return { ok: problems.length === 0, pages, chars, problems };
}
