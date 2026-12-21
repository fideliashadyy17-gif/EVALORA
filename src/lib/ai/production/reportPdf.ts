/**
 * EVALORA AI CORE — document renderer (the "build + render" steps).
 *
 * Flows a validated `DocumentSpec` into a real A4 PDF: cover page, section
 * headings, paragraphs with word wrap and page breaks, bullet/numbered lists,
 * wrapping tables with repeating headers, and a footer with "Page n of m".
 *
 * Built on the same foundations as the exam/candidate papers — the vendored
 * DejaVu faces (`embedPaperFonts`) and `formatProseWithMath` (math notation
 * and font-safe sanitizing) — so every glyph the platform can print elsewhere
 * prints here too. Layout is a small flow engine rather than the exam grid:
 * documents are prose, not question rows.
 */

import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { embedPaperFonts, type PaperFonts } from "@/lib/pdfFonts";
import { formatProseWithMath } from "@/lib/candidatePaperPdf";
import { chartRows, type DocumentSpec } from "./authoring";

const A4: [number, number] = [595.28, 841.89];
const MX = 56; // side margins
const MT = 64; // top margin
const MB = 68; // bottom margin (footer lives below it)
const CONTENT_W = A4[0] - MX * 2;

const INK = rgb(0.1, 0.12, 0.14);
const GREEN = rgb(0.024, 0.376, 0.302);
const GREEN_LIGHT = rgb(0.906, 0.945, 0.933);
const GRAY = rgb(0.42, 0.45, 0.47);
const HAIRLINE = rgb(0.85, 0.88, 0.87);
const WHITE = rgb(1, 1, 1);

const BODY_SIZE = 10.5;
const BODY_LEAD = 15.6;

const fmt = (text: string): string => formatProseWithMath(text);

interface WrapOpts {
  font: PDFFont;
  size: number;
  width: number;
}

/** Word-wrap with a hard break for any single token wider than the column. */
function wrapText(text: string, { font, size, width }: WrapOpts): string[] {
  const paragraphs = fmt(text).split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const lines: string[] = [];
  for (const para of paragraphs) {
    let current = "";
    const words = para.split(/\s+/).filter(Boolean);
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      // A token wider than the column: break it by character.
      if (font.widthOfTextAtSize(word, size) > width) {
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, size) > width && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
    if (current) lines.push(current);
    lines.push(""); // paragraph gap marker
  }
  // Trailing gap marker is fine: the drawer skips a final empty line.
  if (lines[lines.length - 1] === "") lines.pop();
  return lines.length ? lines : [""];
}

class FlowDoc {
  private readonly pdf: PDFDocument;
  private readonly fonts: PaperFonts;
  private page!: PDFPage;
  private y = 0;
  private pageCount = 0;
  private readonly contentPages: PDFPage[] = [];

  constructor(pdf: PDFDocument, fonts: PaperFonts) {
    this.pdf = pdf;
    this.fonts = fonts;
  }

  get pages(): number {
    return this.pageCount;
  }

  newPage(): void {
    this.page = this.pdf.addPage(A4);
    this.contentPages.push(this.page);
    this.pageCount += 1;
    this.y = A4[1] - MT;
  }

  /** Start a new page when the next `h` points would cross the bottom margin. */
  private ensure(h: number): void {
    if (this.y - h < MB) this.newPage();
  }

  private line(text: string, font: PDFFont, size: number, color: ReturnType<typeof rgb>, x: number, y: number): void {
    if (!text) return;
    this.page.drawText(text, { x, y, size, font, color });
  }

  /** Wrapped block; returns the space it consumed. */
  block(text: string, opts: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; indent?: number; width?: number } = {}): number {
    const font = opts.font ?? this.fonts.regular;
    const size = opts.size ?? BODY_SIZE;
    const color = opts.color ?? INK;
    const indent = opts.indent ?? 0;
    const width = opts.width ?? CONTENT_W - indent;
    const lead = size * 1.5;
    const lines = wrapText(text, { font, size, width });
    let consumed = 0;
    for (const l of lines) {
      this.ensure(lead);
      this.line(l, font, size, color, MX + indent, this.y - size);
      this.y -= lead;
      consumed += lead;
    }
    this.y -= 4; // paragraph gap
    return consumed + 4;
  }

  sectionHeading(heading: string): void {
    const text = fmt(heading);
    const lead = 20;
    this.ensure(lead * 2 + 12);
    this.y -= 14; // space before
    this.ensure(lead + 12);
    for (const l of wrapText(heading, { font: this.fonts.bold, size: 15, width: CONTENT_W })) {
      this.ensure(22);
      this.line(l, this.fonts.bold, 15, GREEN, MX, this.y - 15);
      this.y -= 22;
    }
    // Accent rule under the heading.
    this.ensure(10);
    this.page.drawLine({
      start: { x: MX, y: this.y - 2 },
      end: { x: MX + Math.min(140, this.fonts.bold.widthOfTextAtSize(text.slice(0, 24), 15) + 8), y: this.y - 2 },
      thickness: 1.4,
      color: GREEN,
    });
    this.y -= 12;
  }

  subheading(text: string): void {
    this.y -= 8;
    for (const l of wrapText(text, { font: this.fonts.bold, size: 11.5, width: CONTENT_W })) {
      this.ensure(18);
      this.line(l, this.fonts.bold, 11.5, INK, MX, this.y - 11.5);
      this.y -= 17;
    }
    this.y -= 2;
  }

  list(items: string[], numbered: boolean): void {
    const indent = 16;
    items.forEach((item, i) => {
      const prefix = numbered ? `${i + 1}.  ` : "•  ";
      const lines = wrapText(item, { font: this.fonts.regular, size: BODY_SIZE, width: CONTENT_W - indent });
      lines.forEach((l, li) => {
        this.ensure(BODY_LEAD);
        if (li === 0) this.line(prefix, this.fonts.regular, BODY_SIZE, numbered ? GRAY : GREEN, MX, this.y - BODY_SIZE);
        this.line(l, this.fonts.regular, BODY_SIZE, INK, MX + indent, this.y - BODY_SIZE);
        this.y -= BODY_LEAD;
      });
      this.y -= 3;
    });
    this.y -= 4;
  }

  table(rows: string[][]): void {
    if (rows.length < 2) return;
    const cols = Math.min(6, Math.max(...rows.map((r) => r.length)));
    const colW = CONTENT_W / cols;
    const size = 9.5;
    const lead = 12.4;
    const padX = 5;
    const padY = 5;

    const cellLines = (row: string[]): string[][] =>
      Array.from({ length: cols }, (_, c) =>
        wrapText(row[c] ?? "", { font: this.fonts.regular, size, width: colW - padX * 2 }),
      );

    const drawRow = (row: string[], opts: { header: boolean; zebra: boolean }): void => {
      const lines = cellLines(row);
      const maxLines = Math.max(...lines.map((l) => Math.max(1, l.length)));
      const rowH = maxLines * lead + padY * 2;
      this.ensure(rowH);
      const top = this.y;
      const { header, zebra } = opts;
      if (header) {
        this.page.drawRectangle({ x: MX, y: top - rowH, width: CONTENT_W, height: rowH, color: GREEN });
      } else if (zebra) {
        this.page.drawRectangle({ x: MX, y: top - rowH, width: CONTENT_W, height: rowH, color: GREEN_LIGHT });
      }
      const font = header ? this.fonts.bold : this.fonts.regular;
      const color = header ? WHITE : INK;
      for (let c = 0; c < cols; c++) {
        const x = MX + c * colW + padX;
        const cell = lines[c] ?? [""];
        cell.slice(0, maxLines).forEach((l, li) => {
          this.line(l, font, size, color, x, top - padY - size - li * lead);
        });
        if (c > 0) {
          this.page.drawLine({
            start: { x: MX + c * colW, y: top },
            end: { x: MX + c * colW, y: top - rowH },
            thickness: 0.5,
            color: header ? GREEN : HAIRLINE,
          });
        }
      }
      if (!header) {
        this.page.drawLine({ start: { x: MX, y: top - rowH }, end: { x: MX + CONTENT_W, y: top - rowH }, thickness: 0.5, color: HAIRLINE });
      }
      this.y = top - rowH;
    };

    const rowHeightOf = (row: string[]): number => {
      const lines = cellLines(row);
      const maxLines = Math.max(...lines.map((l) => Math.max(1, l.length)));
      return maxLines * lead + padY * 2;
    };

    let headerDrawnForPage = -1;
    rows.forEach((row, i) => {
      const isHeader = i === 0;
      if (!isHeader) {
        // Page broke mid-table (or the row does not fit): turn the page FIRST,
        // then repeat the header so the rows below it stay readable.
        if (this.y - rowHeightOf(row) < MB) this.newPage();
        if (headerDrawnForPage !== -1 && this.pageCount !== headerDrawnForPage) {
          drawRow(rows[0], { header: true, zebra: false });
        }
      }
      drawRow(row, { header: isHeader, zebra: !isHeader && i % 2 === 0 });
      if (isHeader) headerDrawnForPage = this.pageCount;
      this.y -= 2;
    });
    this.y -= 8;
  }

  /** First-page title block for coverless documents. */
  titleBlock(title: string, subtitle?: string): void {
    for (const l of wrapText(title, { font: this.fonts.bold, size: 21, width: CONTENT_W })) {
      this.ensure(28);
      this.line(l, this.fonts.bold, 21, INK, MX, this.y - 21);
      this.y -= 28;
    }
    this.y -= 4;
    this.page.drawLine({ start: { x: MX, y: this.y }, end: { x: MX + 90, y: this.y }, thickness: 2, color: GREEN });
    this.y -= 16;
    if (subtitle) this.block(subtitle, { font: this.fonts.italic, size: 12, color: GRAY });
    this.y -= 6;
  }

  coverPage(title: string, subtitle: string | undefined, byline: string | undefined, dateLabel: string): void {
    const page = this.pdf.addPage(A4);
    this.page = page;
    this.contentPages.push(page); // footers skip the cover (index 0)
    this.pageCount += 1;

    // Brand band.
    page.drawRectangle({ x: 0, y: A4[1] - 168, width: A4[0], height: 168, color: GREEN });
    page.drawText("EVALORA", { x: MX, y: A4[1] - 56, size: 13, font: this.fonts.bold, color: WHITE });
    page.drawText("Document production", { x: MX, y: A4[1] - 76, size: 10, font: this.fonts.regular, color: WHITE });

    let y = A4[1] - 168 - 64;
    for (const l of wrapText(title, { font: this.fonts.bold, size: 27, width: CONTENT_W })) {
      page.drawText(l, { x: MX, y: y - 27, size: 27, font: this.fonts.bold, color: INK });
      y -= 36;
    }
    y -= 6;
    page.drawLine({ start: { x: MX, y }, end: { x: MX + 120, y }, thickness: 3, color: GREEN });
    y -= 30;
    if (subtitle) {
      for (const l of wrapText(subtitle, { font: this.fonts.italic, size: 14, width: CONTENT_W })) {
        page.drawText(l, { x: MX, y: y - 14, size: 14, font: this.fonts.italic, color: GRAY });
        y -= 21;
      }
      y -= 10;
    }
    if (byline) {
      page.drawText(fmt(byline).slice(0, 120), { x: MX, y: y - 11, size: 11, font: this.fonts.regular, color: INK });
      y -= 24;
    }
    page.drawText(fmt(dateLabel).slice(0, 60), { x: MX, y: y - 11, size: 11, font: this.fonts.regular, color: GRAY });

    page.drawText("Produced with EVALORA", { x: MX, y: 44, size: 9, font: this.fonts.regular, color: GRAY });
  }

  /** Stamp "Page n of m" and the document title; the cover (when present) stays clean. */
  stampFooters(title: string, skipFirst: boolean): void {
    const pages = this.pdf.getPages();
    const total = pages.length;
    pages.forEach((page, i) => {
      if (skipFirst && i === 0) return;
      const y = 44;
      page.drawLine({ start: { x: MX, y: y + 12 }, end: { x: A4[0] - MX, y: y + 12 }, thickness: 0.5, color: HAIRLINE });
      const left = fmt(title).slice(0, 58);
      page.drawText(left, { x: MX, y, size: 8, font: this.fonts.regular, color: GRAY });
      const label = `Page ${i + 1} of ${total}`;
      const w = this.fonts.regular.widthOfTextAtSize(label, 8);
      page.drawText(label, { x: A4[0] - MX - w, y, size: 8, font: this.fonts.regular, color: GRAY });
    });
  }
}

export interface RenderedDocument {
  bytes: Uint8Array;
  pages: number;
}

/**
 * Render a validated spec to PDF bytes. Pure with respect to the platform:
 * nothing is stored here — the pipeline validates the bytes before saving.
 */
export async function renderDocumentPdf(
  spec: DocumentSpec,
  opts: { byline?: string; dateLabel?: string; withCover?: boolean } = {},
): Promise<RenderedDocument> {
  const pdf = await PDFDocument.create();
  const fonts = await embedPaperFonts(pdf);
  pdf.setTitle(formatProseWithMath(spec.title).slice(0, 160));
  pdf.setAuthor("EVALORA");
  pdf.setCreator("EVALORA document production");
  pdf.setProducer("EVALORA document production");

  const flow = new FlowDoc(pdf, fonts);
  const withCover = opts.withCover !== false && spec.cover !== false;
  const dateLabel = opts.dateLabel ?? "";

  if (withCover) {
    flow.coverPage(spec.title, spec.subtitle, opts.byline, dateLabel);
    flow.newPage();
  }

  if (!withCover) {
    flow.newPage();
    flow.titleBlock(spec.title, spec.subtitle);
  }

  for (const section of spec.sections) {
    flow.sectionHeading(section.heading);
    for (const block of section.blocks) {
      if (block.kind === "paragraph") flow.block(block.text);
      else if (block.kind === "subheading") flow.subheading(block.text);
      else if (block.kind === "bullets") flow.list(block.items, false);
      else if (block.kind === "numbered") flow.list(block.items, true);
      else if (block.kind === "table") flow.table(block.rows);
      else if (block.kind === "chart") flow.table(chartRows(block));
    }
  }

  flow.stampFooters(spec.title, withCover);

  const bytes = await pdf.save();
  return { bytes: new Uint8Array(bytes), pages: pdf.getPageCount() };
}
