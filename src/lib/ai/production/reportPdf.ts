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
import { splitProseMath, renderMathProse } from "@/lib/mathProse";
import { drawMath, measureMath, parseMathLatex, type MathNode } from "@/lib/pdfMath";
import { chartRows, type DocumentBlock, type DocumentSpec } from "./authoring";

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

/* ── Rich flow: words + composed mathematics (cycle 9, B.1) ────────────────
 * A line that carries `$…$` maths is wrapped with its maths as unbreakable
 * tokens and DRAWN composed — stacked fractions, true super/subscripts,
 * radicals — while a line without maths is drawn exactly as before, so the
 * layout of every existing document is unchanged. */

type RichPart =
  | { type: "text"; text: string; width: number }
  | { type: "space"; width: number }
  | { type: "math"; nodes: MathNode[]; width: number; ascent: number; descent: number };

interface RichLine {
  parts: RichPart[];
  /** Paragraph gap marker (parity with wrapText's empty lines). */
  gap?: boolean;
}

const spaceWidth = (font: PDFFont, size: number): number => font.widthOfTextAtSize(" ", size);

/** Tokenise one text segment into words with their leading-space flags. */
function textWords(value: string): { text: string; spaceBefore: boolean }[] {
  const words: { text: string; spaceBefore: boolean }[] = [];
  const pieces = value.split(/\s+/).filter(Boolean);
  pieces.forEach((text, i) => words.push({ text, spaceBefore: i > 0 || /^\s/.test(value.slice(0, 1)) }));
  // A leading space on the very first piece: split removes it, so recompute.
  if (pieces.length && /^\s/.test(value)) words[0].spaceBefore = true;
  return words;
}

/** Tokenise one paragraph (no newlines) into space-aware rich tokens. */
function paragraphTokens(value: string, font: PDFFont, size: number): { part: RichPart; spaceBefore: boolean }[] {
  const tokens: { part: RichPart; spaceBefore: boolean }[] = [];
  let pendingSpace = false;
  for (const seg of splitProseMath(value)) {
    if (seg.kind === "text") {
      // Spacing is read from the RAW segment: renderMathProse trims, which
      // would erase the whitespace around a `$…$` span and glue e.g. "2/9and".
      if (/^\s/.test(seg.value)) pendingSpace = true;
      const cleaned = renderMathProse(seg.value);
      if (!cleaned.trim()) {
        if (/\s$/.test(seg.value)) pendingSpace = true;
        continue;
      }
      const words = textWords(cleaned);
      words.forEach((w, i) => {
        tokens.push({
          part: { type: "text", text: w.text, width: font.widthOfTextAtSize(w.text, size) },
          spaceBefore: pendingSpace || w.spaceBefore || i > 0,
        });
        pendingSpace = false;
      });
      if (/\s$/.test(seg.value)) pendingSpace = true;
    } else {
      const nodes = parseMathLatex(seg.value);
      const box = measureMath(nodes, font, size);
      tokens.push({
        part: { type: "math", nodes, width: box.width, ascent: box.ascent, descent: box.descent },
        spaceBefore: pendingSpace,
      });
      pendingSpace = false;
    }
  }
  return tokens;
}

/**
 * Wrap `text` into rich lines at `width`. Text goes through the platform's
 * normal math prose conversion first (currency guard, bare-LaTeX fallback),
 * so only `$…$` spans become composed mathematics. Paragraph breaks become
 * gap lines exactly like `wrapText`.
 */
function richWrap(text: string, font: PDFFont, size: number, width: number): RichLine[] {
  const paragraphs = text.replace(/\r\n/g, "\n").split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const lines: RichLine[] = [];
  paragraphs.forEach((para, pi) => {
    if (pi > 0) lines.push({ parts: [], gap: true });
    const tokens = paragraphTokens(para, font, size);
    let current: RichPart[] = [];
    let currentWidth = 0;
    const flush = () => {
      if (current.length) lines.push({ parts: current });
      current = [];
      currentWidth = 0;
    };
    for (const { part, spaceBefore } of tokens) {
      const sw = spaceBefore && current.length ? spaceWidth(font, size) : 0;
      if (current.length && currentWidth + sw + part.width > width) {
        flush();
        current.push(part);
        currentWidth = part.width;
        continue;
      }
      if (sw) {
        current.push({ type: "space", width: sw });
        currentWidth += sw;
      }
      current.push(part);
      currentWidth += part.width;
    }
    flush();
  });
  return lines.length ? lines : [{ parts: [], gap: true }];
}

/** Does this text need the rich path at all? */
const needsRich = (text: string): boolean => text.includes("$");

function lineBox(line: RichLine, font: PDFFont, size: number): { ascent: number; descent: number } {
  let ascent = 0;
  let descent = 0;
  let hasMath = false;
  for (const part of line.parts) {
    if (part.type === "math") {
      hasMath = true;
      ascent = Math.max(ascent, part.ascent);
      descent = Math.max(descent, part.descent);
    }
  }
  if (!hasMath) return { ascent: size, descent: 0 };
  return { ascent: Math.max(size, ascent), descent: Math.max(size * 0.3, descent) };
}

function drawRichLine(
  page: PDFPage,
  line: RichLine,
  opts: { x: number; baseline: number; font: PDFFont; size: number; color: ReturnType<typeof rgb> },
): void {
  // No maths on this line: draw it as ONE string, exactly like the flat path.
  if (!line.parts.some((p) => p.type === "math")) {
    const flat = line.parts.filter((p): p is Extract<RichPart, { type: "text" }> => p.type === "text").map((p) => p.text).join(" ");
    if (flat) page.drawText(flat, { x: opts.x, y: opts.baseline, size: opts.size, font: opts.font, color: opts.color });
    return;
  }
  let x = opts.x;
  for (const part of line.parts) {
    if (part.type === "text") {
      if (part.text) page.drawText(part.text, { x, y: opts.baseline, size: opts.size, font: opts.font, color: opts.color });
      x += part.width;
    } else if (part.type === "space") {
      x += part.width;
    } else {
      drawMath(page, part.nodes, { x, baseline: opts.baseline, font: opts.font, size: opts.size, color: opts.color });
      x += part.width;
    }
  }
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
    let consumed = 0;
    if (needsRich(text)) {
      for (const line of richWrap(text, font, size, width)) {
        if (line.gap) {
          this.ensure(lead);
          this.y -= lead;
          consumed += lead;
          continue;
        }
        const hasMath = line.parts.some((p) => p.type === "math");
        if (!hasMath) {
          const flat = line.parts.filter((p): p is Extract<RichPart, { type: "text" }> => p.type === "text").map((p) => p.text).join(" ");
          this.ensure(lead);
          this.line(flat, font, size, color, MX + indent, this.y - size);
          this.y -= lead;
          consumed += lead;
          continue;
        }
        const box = lineBox(line, font, size);
        const need = box.ascent + box.descent + 4;
        this.ensure(need);
        drawRichLine(this.page, line, { x: MX + indent, baseline: this.y - box.ascent, font, size, color });
        const advance = Math.max(lead, need + 1);
        this.y -= advance;
        consumed += advance;
      }
    } else {
      const lines = wrapText(text, { font, size, width });
      for (const l of lines) {
        this.ensure(lead);
        this.line(l, font, size, color, MX + indent, this.y - size);
        this.y -= lead;
        consumed += lead;
      }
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
      if (needsRich(item)) {
        let prefixDrawn = false;
        richWrap(item, this.fonts.regular, BODY_SIZE, CONTENT_W - indent).forEach((line) => {
          if (line.gap) return;
          const hasMath = line.parts.some((p) => p.type === "math");
          if (!hasMath) {
            const flat = line.parts.filter((p): p is Extract<RichPart, { type: "text" }> => p.type === "text").map((p) => p.text).join(" ");
            this.ensure(BODY_LEAD);
            if (!prefixDrawn) { this.line(prefix, this.fonts.regular, BODY_SIZE, numbered ? GRAY : GREEN, MX, this.y - BODY_SIZE); prefixDrawn = true; }
            this.line(flat, this.fonts.regular, BODY_SIZE, INK, MX + indent, this.y - BODY_SIZE);
            this.y -= BODY_LEAD;
            return;
          }
          const box = lineBox(line, this.fonts.regular, BODY_SIZE);
          const need = box.ascent + box.descent + 4;
          this.ensure(Math.max(BODY_LEAD, need));
          // The prefix shares the CONTENT baseline (this.y - box.ascent), not the
          // flat y - size one: with a tall fraction the two differ by up to 30pt
          // and the number floated above its line.
          if (!prefixDrawn) { this.line(prefix, this.fonts.regular, BODY_SIZE, numbered ? GRAY : GREEN, MX, this.y - box.ascent); prefixDrawn = true; }
          drawRichLine(this.page, line, { x: MX + indent, baseline: this.y - box.ascent, font: this.fonts.regular, size: BODY_SIZE, color: INK });
          this.y -= Math.max(BODY_LEAD, need + 1);
        });
      } else {
        const lines = wrapText(item, { font: this.fonts.regular, size: BODY_SIZE, width: CONTENT_W - indent });
        lines.forEach((l, li) => {
          this.ensure(BODY_LEAD);
          if (li === 0) this.line(prefix, this.fonts.regular, BODY_SIZE, numbered ? GRAY : GREEN, MX, this.y - BODY_SIZE);
          this.line(l, this.fonts.regular, BODY_SIZE, INK, MX + indent, this.y - BODY_SIZE);
          this.y -= BODY_LEAD;
        });
      }
      this.y -= 3;
    });
    this.y -= 4;
  }

  /**
   * A real figure for chart blocks (cycle 9, A.2/B.1): horizontal bars with
   * value labels, a baseline and a legend — pie specs render their shares as
   * bars (the share values are the data; the figure stays editable in the
   * source spec). Falls back to the readable table when there is no numeric
   * series to draw.
   */
  chartFigure(block: Extract<DocumentBlock, { kind: "chart" }>): void {
    const labels = block.labels ?? [];
    const series = (block.series ?? []).filter((s) =>
      (s.values ?? []).some((v) => typeof v === "number" && Number.isFinite(v)),
    );
    if (!labels.length || !series.length) {
      this.table(chartRows(block));
      return;
    }
    const numbers = series.flatMap((s) => s.values.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : 0)));
    const maxV = Math.max(...numbers, 1);
    const grouped = series.length > 1;
    const rowH = grouped ? 22 : 16;
    const labelW = Math.min(140, CONTENT_W * 0.24);
    const chartX = MX + labelW;
    const chartW = Math.max(80, CONTENT_W - labelW - 46);
    const titleH = block.title ? 18 : 0;
    const legendH = grouped ? 14 : 0;
    const totalH = titleH + legendH + labels.length * rowH + 8;
    this.ensure(totalH + 4);
    if (block.title) {
      this.line(block.title, this.fonts.bold, 11, INK, MX, this.y - 11);
      this.y -= titleH;
    }
    if (grouped) {
      let chipX = MX;
      const chipY = this.y - 9;
      series.slice(0, 2).forEach((s, si) => {
        this.page.drawRectangle({
          x: chipX,
          y: chipY,
          width: 8,
          height: 8,
          color: si === 0 ? GREEN : GRAY,
        });
        this.line(s.name || `Series ${si + 1}`, this.fonts.regular, 8, GRAY, chipX + 12, chipY + 1);
        chipX += 12 + Math.max(70, (s.name ?? "").length * 4.4 + 26);
      });
      this.y -= legendH;
    }
    const top = this.y;
    const pct = block.chart === "pie" ? "%" : "";
    labels.forEach((label, i) => {
      const rowTop = this.y;
      this.line(String(label), this.fonts.regular, 9, INK, MX, rowTop - (grouped ? 14 : 11));
      series.slice(0, 2).forEach((s, si) => {
        const v = s.values[i];
        const num = typeof v === "number" && Number.isFinite(v) ? v : 0;
        const w = Math.max(1.5, (num / maxV) * chartW);
        const barH = grouped ? 6.5 : 9;
        const barY = grouped ? rowTop - (si === 0 ? 15 : 7.5) : rowTop - 13;
        this.page.drawRectangle({
          x: chartX,
          y: barY,
          width: w,
          height: barH,
          color: si === 0 ? GREEN : GRAY,
        });
        this.line(`${num}${pct}`, this.fonts.regular, 8, GRAY, chartX + w + 4, barY + (grouped ? 0 : 1.5));
      });
      this.y -= rowH;
    });
    // Baseline axis under the bars.
    this.page.drawLine({
      start: { x: chartX, y: top },
      end: { x: chartX, y: this.y + 2 },
      thickness: 0.6,
      color: HAIRLINE,
    });
    this.y -= 6;
  }

  table(rows: string[][]): void {
    if (rows.length < 2) return;
    const cols = Math.min(6, Math.max(...rows.map((r) => r.length)));
    const colW = CONTENT_W / cols;
    const size = 9.5;
    const lead = 12.4;
    const padX = 5;
    const padY = 5;

    const cellLines = (row: string[]): RichLine[][] =>
      Array.from({ length: cols }, (_, c) => {
        const text = row[c] ?? "";
        if (needsRich(text)) return richWrap(text, this.fonts.regular, size, colW - padX * 2);
        return wrapText(text, { font: this.fonts.regular, size, width: colW - padX * 2 }).map((l) => ({
          parts: [{ type: "text" as const, text: l, width: 0 }],
        }));
      });

    const cellHeight = (lines: RichLine[]): number =>
      lines.reduce((sum, line) => {
        if (line.gap) return sum + lead;
        const hasMath = line.parts.some((p) => p.type === "math");
        if (!hasMath) return sum + lead;
        const box = lineBox(line, this.fonts.regular, size);
        return sum + Math.max(lead, box.ascent + box.descent + 5);
      }, 0);

    const drawRow = (row: string[], opts: { header: boolean; zebra: boolean }): void => {
      const lines = cellLines(row);
      const heights = lines.map(cellHeight);
      const maxLines = Math.max(...lines.map((l) => Math.max(1, l.length)));
      const rowH = Math.max(...lines.map((l, c) => heights[c])) + padY * 2;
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
        const cell = lines[c] ?? [{ parts: [{ type: "text" as const, text: "", width: 0 }] }];
        let cellY = top - padY;
        cell.slice(0, maxLines + 2).forEach((line) => {
          if (line.gap) {
            cellY -= lead;
            return;
          }
          const hasMath = line.parts.some((p) => p.type === "math");
          if (!hasMath) {
            const flat = line.parts.filter((p): p is Extract<RichPart, { type: "text" }> => p.type === "text").map((p) => p.text).join(" ");
            this.line(flat, font, size, color, x, cellY - size);
            cellY -= lead;
            return;
          }
          const box = lineBox(line, font, size);
          const need = box.ascent + box.descent + 4;
          drawRichLine(this.page, line, { x, baseline: cellY - box.ascent, font, size, color });
          cellY -= Math.max(lead, need + 1);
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
      return Math.max(...lines.map((l, c) => cellHeight(l))) + padY * 2;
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
          // Remember the new page, otherwise EVERY row after the break would
          // redraw its own header (seen as one header per chart row).
          headerDrawnForPage = this.pageCount;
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
      else if (block.kind === "chart") flow.chartFigure(block);
    }
  }

  flow.stampFooters(spec.title, withCover);

  const bytes = await pdf.save();
  return { bytes: new Uint8Array(bytes), pages: pdf.getPageCount() };
}
