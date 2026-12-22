/**
 * EVALORA AI CORE — visual quality control for produced documents (cycle 5).
 *
 * Two layers, honestly labelled:
 *
 *  1. LAYOUT AUDIT (always runs, no external dependency): reads the real file
 *     back and checks the things a layout engine can prove — content outside
 *     the page/slide box (clipped), empty or nearly-empty pages/sheets/slides,
 *     broken tables, tables wider than the page, cells that will be clipped in
 *     the grid, shapes outside the slide, orphaned section headings.
 *
 *  2. RENDERED INSPECTION (only when a reliable renderer is actually
 *     available): rasterises the real pages and measures ink — a page with
 *     almost no rendered content, ink reaching the page edge (possible
 *     clipping), or a content margin that is a clear outlier across the
 *     document. The renderer is detected at runtime (PyMuPDF via `python3`,
 *     optionally LibreOffice for the Office formats) and is NEVER faked: when
 *     none is available the result says `level: "layout"` and the delivery
 *     text makes no visual claim.
 *
 * Nothing here invents a renderer: no dependency is added to claim a
 * capability. A renderer that fails to run degrades to the layout level with
 * the failure recorded.
 */

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { DocumentSpec } from "./authoring";
import type { DocumentFormat } from "./validate";
import { loadPdfjs } from "./validate";

export type VisualLevel = "layout" | "rendered";

export interface VisualIssue {
  code: string;
  severity: "error" | "warning";
  message: string;
}

export interface VisualQcResult {
  /** What was ACTUALLY performed — never "rendered" unless pages were rendered. */
  level: VisualLevel;
  /** Renderer name when level === "rendered". */
  renderer?: string;
  pagesRendered?: number;
  issues: VisualIssue[];
  /** One honest line for the delivery/preview text. */
  note: string;
}

const OFF = "off";

/* ════════════════════════════════════════════════════════════════════════
   1. Layout audit — from the real bytes, per format
   ════════════════════════════════════════════════════════════════════════ */

export async function auditPdfLayout(bytes: Uint8Array, spec: DocumentSpec): Promise<VisualIssue[]> {
  const issues: VisualIssue[] = [];
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(bytes);
  const doc = await pdfjs.getDocument({ data, useSystemFonts: true, isEvalSupported: false }).promise;
  try {
    const headings = spec.sections.map((s) => s.heading.trim().toLowerCase()).filter((h) => h.length >= 4);
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const items = content.items.filter((i) => typeof i.str === "string" && i.str.trim().length > 0);
      // Clipping: pdf-lib draws outside the crop box without complaining — the
      // viewer simply hides it. Text whose box leaves the page is lost ink.
      let lastOnPage: { y: number; str: string } | null = null;
      let flagged = false;
      // Cycle 9 (L3): every text run's conservative box, for overlap + tiny-text.
      const boxes: { x0: number; y0: number; x1: number; y1: number; size: number; str: string }[] = [];
      for (const item of items) {
        const str = item.str ?? "";
        const t = item.transform ?? [0, 0, 0, 0, 0, 0];
        const x = t[4];
        const y = t[5];
        const w = item.width ?? 0;
        const h = item.height ?? t[3] ?? 0;
        const size = Math.abs(t[3]) || h;
        if (x < -0.5 || y - h < -0.5 || x + w > viewport.width + 0.5 || y > viewport.height + 0.5) {
          issues.push({
            code: "pdf_out_of_bounds",
            severity: "error",
            message: `page ${n}: text extends beyond the page edge and would be clipped ("${str.slice(0, 48)}")`,
          });
          flagged = true;
          break; // one report per page is enough to drive a correction
        }
        if (w > 0 && h > 0) {
          // Baseline-anchored box: descender to ascender. Stacked-fraction runs
          // sit on different baselines, so their boxes stay disjoint — only a
          // real collision (overprinting lines, a stray overlay) reaches 50%.
          boxes.push({ x0: x, y0: y - h * 0.3, x1: x + w, y1: y + h * 0.8, size, str });
        }
        if (size > 0 && size < 6) {
          issues.push({
            code: "pdf_tiny_text",
            severity: "warning",
            message: `page ${n}: text is printed at ${size.toFixed(1)}pt ("${str.slice(0, 40)}") — below the 6pt readability floor`,
          });
        }
        if (!lastOnPage || y < lastOnPage.y) lastOnPage = { y, str };
      }
      // Overlapping text: two runs whose boxes share more than half of the
      // smaller box are printing on top of each other — unreadable on screen
      // and in print.
      if (!flagged) {
        outer: for (let a = 0; a < boxes.length; a++) {
          for (let b = a + 1; b < boxes.length; b++) {
            const p = boxes[a];
            const q = boxes[b];
            const ix = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0);
            const iy = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
            if (ix <= 0.5 || iy <= 0.5) continue;
            const intersection = ix * iy;
            const areaP = (p.x1 - p.x0) * (p.y1 - p.y0);
            const areaQ = (q.x1 - q.x0) * (q.y1 - q.y0);
            const smaller = Math.min(areaP, areaQ);
            if (smaller > 0 && intersection > 0.5 * smaller) {
              issues.push({
                code: "pdf_text_overlap",
                severity: "error",
                message: `page ${n}: two text runs print on top of each other ("${p.str.slice(0, 28)}" over "${q.str.slice(0, 28)}")`,
              });
              break outer;
            }
          }
        }
      }
      // Text completely outside the page never reaches getTextContent (pdfjs
      // filters it out — verified: a line at y=-60 returns no item at all), so
      // the bounds check also walks the operator list, where every text matrix
      // survives. pdf-lib writes one Tm per drawn line, which is exactly how
      // the platform's own PDFs are produced.
      if (!flagged) {
        const ops = await page.getOperatorList();
        const OPS = pdfjs.OPS;
        for (let i = 0; i < ops.fnArray.length; i++) {
          if (ops.fnArray[i] !== OPS.setTextMatrix) continue;
          // The Tm argument arrives either as the matrix itself or wrapped
          // as its single argument — accept both shapes.
          const raw = ops.argsArray[i] as unknown;
          const m = (
            Array.isArray(raw) && raw.length === 1 && raw[0] && typeof raw[0] === "object" ? raw[0] : raw
          ) as Record<string, unknown> | undefined;
          if (!m) continue;
          const x = Number(m[4]);
          const y = Number(m[5]);
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          if (x < -0.5 || y < -0.5 || x > viewport.width + 0.5 || y > viewport.height + 0.5) {
            issues.push({
              code: "pdf_out_of_bounds",
              severity: "error",
              message: `page ${n}: a text line is positioned outside the page (x=${Math.round(x)}, y=${Math.round(y)} of ${Math.round(viewport.width)}×${Math.round(viewport.height)}) and would be clipped`,
            });
            break;
          }
        }
      }
      // Orphaned heading: a section heading alone in the bottom quarter of a
      // page, with the body continuing on the next page — a classic bad break.
      if (n < doc.numPages && lastOnPage && lastOnPage.y < viewport.height * 0.25) {
        const flat = lastOnPage.str.trim().toLowerCase();
        if (headings.some((h) => flat === h || (flat.length < 80 && h.startsWith(flat)))) {
          issues.push({
            code: "pdf_orphan_heading",
            severity: "warning",
            message: `page ${n}: section heading "${lastOnPage.str.trim().slice(0, 60)}" sits alone at the bottom of the page`,
          });
        }
      }
    }
  } finally {
    try {
      if (typeof doc.destroy === "function") await doc.destroy();
      else if (typeof doc.cleanup === "function") doc.cleanup();
    } catch {
      /* teardown is best-effort */
    }
  }
  return issues;
}

interface PptxBox {
  x: number;
  y: number;
  cx: number;
  cy: number;
  text: string;
  isFrame: boolean;
}

export async function auditPptxLayout(bytes: Uint8Array): Promise<VisualIssue[]> {
  const issues: VisualIssue[] = [];
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(Buffer.from(bytes));

  // Exact slide size from the package (never hard-code the layout).
  let slideW = 12_192_000;
  let slideH = 6_858_000;
  const pres = zip.file("ppt/presentation.xml");
  if (pres) {
    const presXml = await pres.async("string");
    const m = presXml.match(/<p:sldSz cx="(\d+)" cy="(\d+)"/);
    if (m) {
      slideW = Number(m[1]);
      slideH = Number(m[2]);
    }
  }

  const slideNames = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => parseInt(a.replace(/\D/g, ""), 10) - parseInt(b.replace(/\D/g, ""), 10));

  const chartSlides = new Set<number>();
  for (const name of slideNames) {
    const num = parseInt(name.replace(/\D/g, ""), 10);
    const rels = zip.file(`ppt/slides/_rels/slide${num}.xml.rels`);
    if (rels && /charts\/chart\d+\.xml/.test(await rels.async("string"))) chartSlides.add(num);
  }

  for (const name of slideNames) {
    const num = parseInt(name.replace(/\D/g, ""), 10);
    const xml = await zip.files[name].async("string");

    // Nearly-empty slide: the whole slide carries almost no words.
    const chars = [...xml.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)]
      .map((m) => m[1])
      .join("")
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&")
      .trim();
    if (chars.length < 60) {
      issues.push({
        code: "pptx_empty_slide",
        severity: "error",
        message: `slide ${num}: is empty or nearly empty (${chars.length} characters of text)`,
      });
    }

    // Shape boxes with their text, in document order: one entry per
    // <p:sp>/<p:graphicFrame> (pptxgenjs emits off then ext inside each).
    const shapeBlocks = [...xml.matchAll(/<p:(sp|graphicFrame)>[\s\S]*?<\/p:\1>/g)];
    const boxes: (PptxBox & { body: string })[] = [];
    for (const block of shapeBlocks) {
      const body = block[0];
      const off = body.match(/<a:off x="(-?\d+)" y="(-?\d+)"\s*\/>/);
      const ext = body.match(/<a:ext cx="(-?\d+)" cy="(-?\d+)"\s*\/>/);
      if (!off || !ext) continue;
      boxes.push({
        x: Number(off[1]),
        y: Number(off[2]),
        cx: Number(ext[1]),
        cy: Number(ext[2]),
        text: [...body.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(""),
        isFrame: block[1] === "graphicFrame",
        body,
      });
    }

    for (const box of boxes) {
      // Full-width brand bands starting at the top are design, not overflow —
      // but a band placed below the slide is still out of bounds.
      const designBand = box.x === 0 && Math.abs(box.cx - slideW) <= 4096 && box.y >= 0 && box.y < slideH;
      const designCover = box.x === 0 && box.y === 0 && box.cy <= 1_100_000;
      const outside =
        box.x < -4096 || box.y < -4096 || box.x + box.cx > slideW + 4096 || box.y + box.cy > slideH + 4096;
      if (outside && !designBand && !designCover) {
        issues.push({
          code: "pptx_out_of_bounds",
          severity: "error",
          message: `slide ${num}: a shape extends beyond the slide edge (would be cut off)`,
        });
        break;
      }
      if (box.cx <= 0 || box.cy <= 0) {
        issues.push({
          code: "pptx_zero_size",
          severity: "error",
          message: `slide ${num}: a shape has zero or negative size`,
        });
        break;
      }
      // Chart readability: a chart smaller than one inch in either dimension
      // cannot be read on a projected slide.
      if (box.isFrame && chartSlides.has(num) && box.text === "" && (box.cx < 914_400 || box.cy < 914_400)) {
        issues.push({
          code: "pptx_chart_too_small",
          severity: "error",
          message: `slide ${num}: the chart area is smaller than one inch and would not be readable`,
        });
        break;
      }
      // Text overflow estimate: text much taller than its box spills over the
      // next element (pptxgenjs boxes do not clip or autofit by default).
      if (box.text.length > 0 && box.cx > 0 && box.cy > 0 && !box.isFrame) {
        const estimated = estimateTextHeight(box, box.body);
        if (estimated > box.cy * 1.5) {
          issues.push({
            code: "pptx_text_overflow",
            severity: "error",
            message: `slide ${num}: text is estimated at ${Math.round((estimated / box.cy) * 100)}% of its box height and would spill over neighbouring content`,
          });
          break;
        } else if (estimated > box.cy * 1.15) {
          issues.push({
            code: "pptx_text_tight",
            severity: "warning",
            message: `slide ${num}: text is tight in its box (estimated ${Math.round((estimated / box.cy) * 100)}% of the height)`,
          });
        }
      }
    }
  }
  return dedupe(issues);
}

/** Estimated rendered height of a text box from ITS OWN runs and geometry. */
function estimateTextHeight(box: PptxBox, shapeBody: string): number {
  // Font size: this shape's first run sz (hundredths of a point); default 18 pt.
  const sz = shapeBody.match(/<a:rPr[^>]*\ssz="(\d+)"/);
  const pt = sz ? Number(sz[1]) / 100 : 18;
  const charW = Math.max(1, pt * 0.52) * 12_700; // EMU per average character
  const lineH = pt * 1.25 * 12_700;
  const segments = box.text.split("\n");
  let lines = 0;
  for (const seg of segments) {
    const width = Math.max(1, seg.length) * charW;
    lines += Math.max(1, Math.ceil(width / box.cx));
  }
  return lines * lineH;
}

export async function auditDocxLayout(bytes: Uint8Array): Promise<VisualIssue[]> {
  const issues: VisualIssue[] = [];
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(Buffer.from(bytes));
  const file = zip.file("word/document.xml");
  if (!file) return issues;
  const xml = await file.async("string");

  // Page geometry: A4 content width in twips (pgSz − margins).
  const pgSz = xml.match(/<w:pgSz w:w="(\d+)"/);
  const pgMarL = xml.match(/<w:pgMar[^>]*w:left="(\d+)"/);
  const pgMarR = xml.match(/<w:pgMar[^>]*w:right="(\d+)"/);
  const pageW = pgSz ? Number(pgSz[1]) : 11_906;
  const contentW = pageW - (pgMarL ? Number(pgMarL[1]) : 1440) - (pgMarR ? Number(pgMarR[1]) : 1440);

  const tables = [...xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)];
  for (let t = 0; t < tables.length; t++) {
    const body = tables[t][0];
    const rows = [...body.matchAll(/<w:tr[\s>][\s\S]*?<\/w:tr>/g)];
    const cellCounts = rows.map((r) => (r[0].match(/<w:tc>/g) ?? []).length);
    const gridCols = (body.match(/<w:gridCol /g) ?? []).length;
    const maxCells = Math.max(0, ...cellCounts);
    const minCells = Math.min(...cellCounts);

    if (rows.length && minCells !== maxCells) {
      issues.push({
        code: "docx_broken_table",
        severity: "error",
        message: `table ${t + 1}: rows have different cell counts (${minCells}–${maxCells}) — the table would render broken`,
      });
    }
    if (gridCols && maxCells > gridCols) {
      issues.push({
        code: "docx_broken_table",
        severity: "error",
        message: `table ${t + 1}: ${maxCells} cells exceed the ${gridCols} declared columns`,
      });
    }
    const tblW = body.match(/<w:tblW w:w="(\d+)" w:type="(dxa|pct|auto)"/);
    if (tblW && tblW[2] === "dxa" && Number(tblW[1]) > contentW) {
      issues.push({
        code: "docx_table_overflow",
        severity: "error",
        message: `table ${t + 1}: is ${tblW[1]} twips wide but only ${contentW} twips fit on the page`,
      });
    }
    if (tblW && tblW[2] === "pct" && Number(tblW[1]) > 5000) {
      issues.push({
        code: "docx_table_overflow",
        severity: "error",
        message: `table ${t + 1}: is wider than the page (${(Number(tblW[1]) / 50).toFixed(0)}%)`,
      });
    }
    const tableText = [...body.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join("").trim();
    if (rows.length && tableText.length === 0) {
      issues.push({
        code: "docx_empty_table",
        severity: "error",
        message: `table ${t + 1}: has rows but no content`,
      });
    }
  }
  return dedupe(issues);
}

export async function auditXlsxLayout(bytes: Uint8Array): Promise<VisualIssue[]> {
  const issues: VisualIssue[] = [];
  const XLSX = await import("@e965/xlsx");
  const wb = XLSX.read(bytes, { type: "array" });

  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(Buffer.from(bytes));

  // Which style indexes wrap their text (styles.xml cellXfs, in order).
  const wrapStyles = new Set<number>();
  const stylesFile = zip.file("xl/styles.xml");
  if (stylesFile) {
    const stylesXml = await stylesFile.async("string");
    const cellXfs = stylesXml.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? "";
    const xfs = cellXfs.match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) ?? [];
    xfs.forEach((xf, i) => {
      if (xf.includes('wrapText="1"')) wrapStyles.add(i);
    });
  }

  const decode = (t: string) =>
    t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const colIndex = (letters: string): number => {
    let n = 0;
    for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  };

  for (let index = 0; index < wb.SheetNames.length; index++) {
    const name = wb.SheetNames[index];
    const ws = wb.Sheets[name];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: "" });
    const nonEmpty = rows.filter((r) => r.some((c) => String(c ?? "").trim().length > 0));
    // The first sheet is the cover sheet; a content sheet with no data rows
    // is an empty sheet — a blank tab delivered to the reader.
    if (index > 0 && nonEmpty.length <= 1) {
      issues.push({
        code: "xlsx_empty_sheet",
        severity: "error",
        message: `sheet "${name}": is empty (no data rows)`,
      });
      continue;
    }
    const headerWidth = Math.max(1, (rows[0] ?? []).length);
    for (const row of nonEmpty) {
      if (row.length > headerWidth + 1) {
        issues.push({
          code: "xlsx_ragged_row",
          severity: "warning",
          message: `sheet "${name}": a row has ${row.length} cells but the header declares ${headerWidth}`,
        });
        break;
      }
    }

    // ── Clipping, from the real worksheet XML ────────────────────────────
    // Widths (`<col>`), merges, wrap styles and each cell's own style are
    // read directly: a long value is only clipped when it does NOT wrap, its
    // right neighbour is occupied (so Excel cannot spill into it), and it
    // exceeds twice the effective width — merged title cells count their
    // full merged width.
    const sheetFile = zip.file(`xl/worksheets/sheet${index + 1}.xml`);
    if (!sheetFile) continue;
    const xml = await sheetFile.async("string");
    const widths = new Map<number, number>();
    for (const m of xml.matchAll(/<col min="(\d+)" max="(\d+)" width="([\d.]+)"/g)) {
      const min = Number(m[1]);
      const max = Math.min(Number(m[2]), min + 64);
      for (let c = min; c <= max; c++) widths.set(c - 1, Number(m[3]));
    }
    const merges: { c0: number; r0: number; c1: number; r1: number }[] = [];
    for (const m of xml.matchAll(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)) {
      merges.push({ c0: colIndex(m[1]), r0: Number(m[2]), c1: colIndex(m[3]), r1: Number(m[4]) });
    }
    const cells = new Map<string, { text: string; style: number }>();
    // `[^>/]` (not `[^>]`) keeps the first branch from swallowing a
    // self-closing `<c …/>` and then running to the NEXT cell's `</c>` — that
    // latent bug used to attribute one cell's text (and style) to its neighbour.
    for (const m of xml.matchAll(/<c r="([A-Z]+)(\d+)"(?: s="(\d+)")?[^>/]*>([\s\S]*?)<\/c>|<c r="([A-Z]+)(\d+)"(?: s="(\d+)")?\s*\/>/g)) {
      const letters = m[1] ?? m[5];
      const rowNum = m[2] ?? m[6];
      if (!letters || !rowNum) continue;
      const style = Number(m[3] ?? m[7] ?? 0);
      const inner = m[4] ?? "";
      const text = [...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decode(t[1])).join("");
      if (text) cells.set(`${colIndex(letters)},${rowNum}`, { text, style });
    }

    for (const [key, cell] of cells) {
      const [c, r] = key.split(",").map(Number);
      if (cell.text.length < 40) continue; // short values never clip
      const wrapped = wrapStyles.has(cell.style);
      const merge = merges.find((mg) => mg.c0 <= c && c <= mg.c1 && mg.r0 <= r && r <= mg.r1);
      let effectiveWidth: number;
      if (merge) {
        effectiveWidth = 0;
        for (let mc = merge.c0; mc <= merge.c1; mc++) effectiveWidth += widths.get(mc) ?? 12;
      } else {
        effectiveWidth = widths.get(c) ?? 12;
      }
      if (wrapped) {
        // Wrapping saves horizontal space, but Excel caps a row at ~409 pt
        // (≈27 lines at the default height): beyond width × 25 characters the
        // tail of the value is cut off vertically even though it "wraps".
        const cap = effectiveWidth * 25;
        if (cell.text.length > cap) {
          issues.push({
            code: "xlsx_cell_clipped",
            severity: "error",
            message: `sheet "${name}": cell ${columnName(c)}${r} holds ${cell.text.length} characters in a ${effectiveWidth}-character wrapping column — beyond the row-height limit it would be cut off`,
          });
          break;
        }
        continue;
      }
      // Non-wrapping cell: Excel spills into an empty right neighbour, so it
      // is only clipped when that neighbour is occupied.
      if (!merge && !cells.has(`${c + 1},${r}`)) continue;
      const limit = Math.max(50, effectiveWidth * 2);
      if (cell.text.length > limit) {
        issues.push({
          code: "xlsx_cell_clipped",
          severity: "error",
          message: `sheet "${name}": cell ${columnName(c)}${r} holds ${cell.text.length} characters in a ${effectiveWidth}-character column with no room to spill — it would be clipped`,
        });
        break; // one report per sheet is enough to drive a correction
      }
    }
  }
  return dedupe(issues);
}

function columnName(index: number): string {
  let name = "";
  let n = index;
  do {
    name = String.fromCharCode(65 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return name;
}

/* ════════════════════════════════════════════════════════════════════════
   2. Rendered inspection — only when a real renderer is available
   ════════════════════════════════════════════════════════════════════════ */

export interface PageMetrics {
  /** Fraction of sampled pixels with ink (any channel < 245). */
  ink: number;
  /** Ink inside the central body region (inset 6%). */
  body: number;
  /** Ink in the 2-pixel page frame. */
  edge: number;
  /** Content bounding box as page fractions (−1 when the page is blank). */
  left: number;
  top: number;
  right: number;
  bottom: number;
  w: number;
  h: number;
}

interface Renderer {
  name: string;
  /** Rasterise + measure every page of the document. */
  run: (bytes: Uint8Array, evidenceDir?: string) => Promise<PageMetrics[]>;
}

/** The measurement script: renders each page at 72 dpi and measures ink. */
const FITZ_SCRIPT = `
import sys, json, fitz
step = 2
doc = fitz.open(sys.argv[1])
evidence = sys.argv[2] if len(sys.argv) > 2 else ""  # argv: [-c, pdfPath, evidenceDir]
pages = []
for pno in range(doc.page_count):
    page = doc[pno]
    pix = page.get_pixmap(matrix=fitz.Matrix(1, 1), alpha=False)
    w, h, n = pix.width, pix.height, pix.n
    data = pix.samples
    if evidence:
        with open(evidence + "/page-%d.png" % (pno + 1), "wb") as f:
            f.write(pix.tobytes("png"))
    ink = body = edge = edge_total = 0
    minx, miny, maxx, maxy = w, h, -1, -1
    bodyx0, bodyx1 = int(w * 0.06), int(w * 0.94)
    bodyy0, bodyy1 = int(h * 0.06), int(h * 0.94)
    frame = 2
    y = 0
    while y < h:
        row = y * w * n
        x = 0
        while x < w:
            on_frame = x < frame or x >= w - frame or y < frame or y >= h - frame
            if on_frame:
                edge_total += 1
            i = row + x * n
            if data[i] < 245 or data[i + 1] < 245 or data[i + 2] < 245:
                ink += 1
                if bodyx0 <= x < bodyx1 and bodyy0 <= y < bodyy1:
                    body += 1
                if on_frame:
                    edge += 1
                if x < minx: minx = x
                if x > maxx: maxx = x
                if y < miny: miny = y
                if y > maxy: maxy = y
            x += step
        y += step
    total = ((h + step - 1) // step) * ((w + step - 1) // step)
    pages.append({
        "ink": ink / max(1, total),
        "body": body / max(1, total),
        "edge": edge / max(1, edge_total),
        "left": (minx / w) if maxx >= 0 else -1,
        "top": (miny / h) if maxy >= 0 else -1,
        "right": (maxx / w) if maxx >= 0 else -1,
        "bottom": (maxy / h) if maxy >= 0 else -1,
        "w": w, "h": h,
    })
print(json.dumps(pages))
`;

function runProcess(command: string, args: string[], timeoutMs: number): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, timeoutMs);
    child.stdout.on("data", (d) => {
      stdout += String(d);
    });
    child.stderr.on("data", (d) => {
      stderr += String(d);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr: stderr || String(error) });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

async function probeFitz(python: string): Promise<boolean> {
  const res = await runProcess(python, ["-c", "import fitz"], 4_000);
  return res.code === 0;
}

/** soffice (LibreOffice) converts Office files to PDF; fitz then measures it. */
async function probeSoffice(): Promise<string | null> {
  const configured = process.env.EVALORA_QC_SOFFICE;
  const candidates = configured ? [configured] : ["soffice", "libreoffice"];
  for (const bin of candidates) {
    const res = await runProcess(bin, ["--version"], 5_000);
    if (res.code === 0) return bin;
  }
  return null;
}

/** Positive results are memoised; the "unavailable" answer is re-probed with a short TTL. */
const rendererCache = new Map<string, { renderer: Renderer | null; at: number }>();
const NEGATIVE_TTL_MS = 60_000;

async function detectRenderer(format: DocumentFormat): Promise<Renderer | null> {
  if (process.env.EVALORA_QC_RENDERER === OFF) return null;
  const cached = rendererCache.get(format);
  if (cached && (cached.renderer || Date.now() - cached.at < NEGATIVE_TTL_MS)) return cached.renderer;

  let renderer: Renderer | null = null;
  const python = process.env.EVALORA_QC_PYTHON || "python3";
  const fitzOk = await probeFitz(python);
  if (fitzOk && format === "pdf") {
    renderer = { name: "pymupdf", run: (bytes, evidenceDir) => runFitz(python, bytes, evidenceDir) };
  } else if (fitzOk && (format === "docx" || format === "xlsx" || format === "pptx")) {
    const soffice = await probeSoffice();
    if (soffice) {
      renderer = {
        name: "libreoffice+pymupdf",
        run: (bytes, evidenceDir) => runSofficeFitz(soffice, python, format, bytes, evidenceDir),
      };
    }
  }
  rendererCache.set(format, { renderer, at: Date.now() });
  return renderer;
}

async function runFitz(python: string, bytes: Uint8Array, evidenceDir?: string): Promise<PageMetrics[]> {
  const dir = mkdtempSync(path.join(tmpdir(), "evalora-qc-"));
  try {
    const pdfPath = path.join(dir, "document.pdf");
    writeFileSync(pdfPath, Buffer.from(bytes));
    const args = ["-c", FITZ_SCRIPT, pdfPath];
    if (evidenceDir) args.push(evidenceDir);
    const res = await runProcess(python, args, 30_000);
    if (res.code !== 0) throw new Error(`renderer failed (${res.stderr.slice(0, 160) || `exit ${res.code}`})`);
    const parsed = JSON.parse(res.stdout.trim()) as PageMetrics[];
    if (!Array.isArray(parsed) || !parsed.length) throw new Error("renderer produced no page metrics");
    return parsed;
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* temp cleanup is best-effort */
    }
  }
}

async function runSofficeFitz(
  soffice: string,
  python: string,
  format: DocumentFormat,
  bytes: Uint8Array,
  evidenceDir?: string,
): Promise<PageMetrics[]> {
  const dir = mkdtempSync(path.join(tmpdir(), "evalora-qc-office-"));
  try {
    const ext = format === "docx" ? "docx" : format === "xlsx" ? "xlsx" : "pptx";
    const src = path.join(dir, `document.${ext}`);
    writeFileSync(src, Buffer.from(bytes));
    const convert = await runProcess(
      soffice,
      ["--headless", "--convert-to", "pdf", "--outdir", dir, src],
      60_000,
    );
    const pdfPath = path.join(dir, "document.pdf");
    if (convert.code !== 0) throw new Error(`LibreOffice conversion failed (${convert.stderr.slice(0, 160)})`);
    // Some builds write the file asynchronously; poll briefly.
    for (let i = 0; i < 20; i++) {
      try {
        const stat = await import("node:fs").then((fs) => fs.statSync(pdfPath));
        if (stat.size > 0) break;
      } catch {
        /* not written yet */
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    const pdfBytes = (await import("node:fs")).readFileSync(pdfPath);
    return await runFitz(python, new Uint8Array(pdfBytes), evidenceDir);
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* temp cleanup is best-effort */
    }
  }
}

/** Turn rendered page metrics into honest issues (outlier-aware, design-aware). */
export function analyseMetrics(pages: PageMetrics[]): VisualIssue[] {
  const issues: VisualIssue[] = [];
  pages.forEach((page, i) => {
    const n = i + 1;
    if (page.ink < 0.002) {
      issues.push({
        code: "render_empty_page",
        severity: "error",
        message: `page ${n}: renders as an empty page (${(page.ink * 100).toFixed(3)}% ink)`,
      });
      return;
    }
    if (page.body < 0.001) {
      issues.push({
        code: "render_empty_body",
        severity: "error",
        message: `page ${n}: has no content in its body when rendered (only margins/footers carry ink)`,
      });
      return;
    }
    // Full-bleed design pages (covers, brand bands) legitimately carry ink to
    // the edge; they are exempt from the clipping/outlier checks.
    if (page.ink > 0.12) return;
    if (page.edge > 0.04) {
      issues.push({
        code: "render_edge_ink",
        severity: "warning",
        message: `page ${n}: ink reaches the page edge (${(page.edge * 100).toFixed(1)}% of the frame) — possible clipping`,
      });
    }
  });

  // Left-margin outliers among the design pages: a page whose content starts
  // clearly left/right of the document's own baseline is misaligned.
  const candidates = pages
    .map((p, i) => ({ p, n: i + 1 }))
    .filter(({ p }) => p.ink >= 0.002 && p.ink <= 0.12 && p.left >= 0);
  if (candidates.length >= 3) {
    const sorted = candidates.map(({ p }) => p.left).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    for (const { p, n } of candidates) {
      if (Math.abs(p.left - median) > 0.04) {
        issues.push({
          code: "render_margin_outlier",
          severity: "warning",
          message: `page ${n}: content starts at ${(p.left * 100).toFixed(1)}% of the page width while the document baseline is ${(median * 100).toFixed(1)}% — alignment differs`,
        });
      }
    }
  }
  return issues;
}

/* ════════════════════════════════════════════════════════════════════════
   3. Orchestration
   ════════════════════════════════════════════════════════════════════════ */

export interface VisualQcOptions {
  /** Disable the renderer (tests the honest unavailable path; also `EVALORA_QC_RENDERER=off`). */
  disableRenderer?: boolean;
  /** When set, rendered page images are written here as evidence. */
  evidenceDir?: string;
}

export async function runVisualQc(
  bytes: Uint8Array,
  spec: DocumentSpec,
  format: DocumentFormat,
  opts: VisualQcOptions = {},
): Promise<VisualQcResult> {
  const issues: VisualIssue[] = [];
  try {
    if (format === "pdf") issues.push(...(await auditPdfLayout(bytes, spec)));
    else if (format === "pptx") issues.push(...(await auditPptxLayout(bytes)));
    else if (format === "docx") issues.push(...(await auditDocxLayout(bytes)));
    else issues.push(...(await auditXlsxLayout(bytes)));
  } catch (error) {
    issues.push({
      code: "layout_audit_failed",
      severity: "warning",
      message: `the layout audit could not read the file back (${error instanceof Error ? error.message : "unreadable"})`,
    });
  }

  let renderer: Renderer | null = null;
  let rendererFailure = "";
  if (!opts.disableRenderer) {
    try {
      renderer = await detectRenderer(format);
    } catch {
      renderer = null;
    }
    if (renderer) {
      try {
        const pages = await renderer.run(bytes, opts.evidenceDir);
        issues.push(...analyseMetrics(pages));
        const note = `visual inspection: ${pages.length} page image(s) rendered and analysed with ${renderer.name}, plus layout checks`;
        return { level: "rendered", renderer: renderer.name, pagesRendered: pages.length, issues, note };
      } catch (error) {
        rendererFailure = error instanceof Error ? error.message : String(error);
      }
    }
  }

  const failure = rendererFailure ? ` (the renderer was attempted and failed: ${rendererFailure.slice(0, 160)})` : "";
  return {
    level: "layout",
    issues,
    note: `layout-level inspection only — no page renderer is available here, so no visual claim is made${failure}`,
  };
}

function dedupe(issues: VisualIssue[]): VisualIssue[] {
  const seen = new Set<string>();
  return issues.filter((i) => {
    const key = `${i.code}|${i.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
