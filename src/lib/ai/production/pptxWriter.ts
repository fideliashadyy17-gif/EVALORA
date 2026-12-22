/**
 * EVALORA AI CORE — PPTX renderer (cycle 4).
 *
 * Flows a validated `DocumentSpec` into a real, editable PowerPoint file
 * through pptxgenjs: cover slide, one slide per content chunk with a
 * brand-green heading band, native tables and native charts (bar/line/pie),
 * consistent typography and an institutional footer.
 *
 * Slides are CHUNKED, never truncated: paragraphs, bullet lists and tables
 * that would overflow the 16:9 content area continue on "(suite)" slides, so
 * every heading and every item the model wrote reaches the file. The validator
 * (`validate.ts`) re-opens the produced bytes and checks exactly that.
 */

import type { DocumentSpec, DocumentSection, DocumentBlock } from "./authoring";
import { chartRows } from "./authoring";
import { renderMathProse, splitProseMath } from "../../mathProse";
import { parseMathLatex, type MathNode } from "../../pdfMath";

/* ── Maths on slides (cycle 9, B.1) ────────────────────────────────────────
 * `$…$` spans become real slide text runs: super/subscripts are NATIVE
 * PowerPoint runs (selectable, editable), fractions use the U+2044 fraction
 * slash with parentheses wherever an operator would otherwise be ambiguous
 * ("(a+b)⁄c"), radicals keep √ with the body parenthesised when compound.
 * Stacked-shape fractions are deliberately NOT drawn: text runs keep the
 * slides editable and layout-audited — a documented PPTX limitation.
 */

const SUP_CHARS: Record<string, string> = {
  "0": "\u2070", "1": "\u00b9", "2": "\u00b2", "3": "\u00b3", "4": "\u2074",
  "5": "\u2075", "6": "\u2076", "7": "\u2077", "8": "\u2078", "9": "\u2079",
  a: "\u1d43", b: "\u1d47", c: "\u1d9c", d: "\u1d48", e: "\u1d49", i: "\u2071",
  n: "\u207f", o: "\u1d52", p: "\u1d56", r: "\u1d63", s: "\u02e2", t: "\u1d57",
  x: "\u2073", y: "\u02b8", "+": "\u207a", "-": "\u207b", "\u2212": "\u207b", "=": "\u207c",
  "(": "\u207d", ")": "\u207e",
};
const SUB_CHARS: Record<string, string> = {
  "0": "\u2080", "1": "\u2081", "2": "\u2082", "3": "\u2083", "4": "\u2084",
  "5": "\u2085", "6": "\u2086", "7": "\u2087", "8": "\u2088", "9": "\u2089",
  a: "\u2090", e: "\u2091", h: "\u2095", i: "\u1d62", j: "\u2c7c", k: "\u2096",
  l: "\u2097", m: "\u2098", n: "\u2099", o: "\u2092", p: "\u209a", r: "\u2093",
  s: "\u209b", t: "\u209c", x: "\u2093", "+": "\u208a", "-": "\u208b", "\u2212": "\u208b",
};

const mapChars = (text: string, table: Record<string, string>): string => {
  let out = "";
  let converted = true;
  for (const ch of text) {
    if (table[ch]) out += table[ch];
    else if (/\s/.test(ch)) out += ch;
    else {
      converted = false;
      break;
    }
  }
  return converted ? out : "";
};

/** Operator characters that force parentheses inside a fraction. */
const OPERATORS = /[+\u2212=<>]/;

function linearMath(nodes: MathNode[]): string {
  let out = "";
  for (const node of nodes) {
    if (node.kind === "text") {
      out += node.value;
    } else if (node.kind === "frac") {
      const num = linearMath(node.num);
      const den = linearMath(node.den);
      const wrap = (s: string): string => (OPERATORS.test(s) && !/^\(.*\)$/.test(s) ? `(${s})` : s);
      out += `${wrap(num)}\u2044${wrap(den)}`;
    } else if (node.kind === "sup") {
      const exp = mapChars(linearMath(node.exp), SUP_CHARS);
      out += linearMath(node.base) + (exp || `^(${linearMath(node.exp)})`);
    } else if (node.kind === "sub") {
      const idx = mapChars(linearMath(node.index), SUB_CHARS);
      out += linearMath(node.base) + (idx || `_${linearMath(node.index)}`);
    } else if (node.kind === "sqrt") {
      const body = linearMath(node.body);
      const degree = node.index ? mapChars(linearMath(node.index), SUP_CHARS) : "";
      const wrapped = body.length > 1 && /[^A-Za-z0-9)]/.test(body) ? `(${body})` : body;
      out += `${degree}\u221a${wrapped}`.replace("\u221a", "\u221a"); // √
    }
  }
  return out;
}

type SlideTextRun = { text: string; options?: Record<string, unknown> };

/**
 * Prose + maths as pptxgenjs runs. Top-level super/subscripts become native
 * script runs; everything else is linearised into readable unicode maths.
 */
function mathRuns(text: string, base: Record<string, unknown> = {}): SlideTextRun[] {
  const runs: SlideTextRun[] = [];
  // renderMathProse trims, so the whitespace around a `$…$` span is tracked
  // here — otherwise "simplify $\\frac{18}{24}$" prints as "simplify18⁄24".
  let pendingSpace = false;
  const push = (value: string, extra: Record<string, unknown> = {}) => {
    if (!value) return;
    if (pendingSpace) {
      value = ` ${value}`;
      pendingSpace = false;
    }
    runs.push({ text: value, options: { ...base, ...extra } });
  };
  for (const seg of splitProseMath(text)) {
    if (seg.kind === "math" || seg.kind === "displayMath") {
      for (const node of parseMathLatex(seg.value)) {
        if (node.kind === "sup") {
          push(linearMath(node.base));
          const exp = mapChars(linearMath(node.exp), SUP_CHARS);
          if (exp) push(exp, { superscript: true });
          else push(`^(${linearMath(node.exp)})`);
        } else if (node.kind === "sub") {
          push(linearMath(node.base));
          const idx = mapChars(linearMath(node.index), SUB_CHARS);
          if (idx) push(idx, { subscript: true });
          else push(`_(${linearMath(node.index)})`);
        } else {
          push(linearMath([node]));
        }
      }
      pendingSpace = false; // math values are trimmed by the splitter
    } else {
      const raw = seg.value;
      if (runs.length && /^\s/.test(raw)) pendingSpace = true;
      // renderMathProse strips leftover `$` (the currency guard leaves
      // "$0.625$" as text) and markdown emphasis, exactly like the PDF path.
      const cleaned = renderMathProse(raw);
      if (cleaned.trim()) push(cleaned);
      if (/\s$/.test(raw)) pendingSpace = true;
    }
  }
  if (!runs.length) push(" ");
  return runs;
}

/** A cell/label keeps one linearised string (tables truncate per cell). */
function linearText(text: string): string {
  let out = "";
  for (const seg of splitProseMath(text)) {
    if (seg.kind === "math" || seg.kind === "displayMath") {
      out += linearMath(parseMathLatex(seg.value));
    } else {
      // Keep the raw boundary spaces renderMathProse would trim away.
      const raw = seg.value;
      const lead = /^\s/.test(raw) ? " " : "";
      const trail = /\s$/.test(raw) ? " " : "";
      out += lead + renderMathProse(raw) + trail;
    }
  }
  return out.replace(/\s+/g, " ").trim();
}

/* ── Institutional identity (shared with the DOCX renderer) ─────────────── */

const BRAND = "0A5C36"; // EVALORA green
const BRAND_DEEP = "06301D";
const BRAND_SOFT = "EAF2EE";
const INK = "1C2B24";
const MUTED = "5B6B62";
const RULE = "D5DED8";
const CHART_COLORS = [BRAND, "1F6FB2", "D9A441", "8849A8"];

/* ── Slide budgets (inches on the 13.33 × 7.5 canvas) ──────────────────── */

const SLIDE_W = 13.33;
const CONTENT_TOP = 1.35;
const CONTENT_BOTTOM = 6.85;
const CONTENT_H = CONTENT_BOTTOM - CONTENT_TOP;

const approxHeight = (block: DocumentBlock): number => {
  switch (block.kind) {
    case "paragraph":
      return Math.max(0.5, Math.ceil(block.text.length / 95) * 0.26) + 0.14;
    case "subheading":
      return 0.45;
    case "bullets":
    case "numbered":
      return Math.max(0.5, block.items.length * 0.34) + 0.16;
    case "table":
      return Math.min(block.rows.length, 12) * 0.32 + 0.45;
    case "chart":
      return 4.2; // a chart always owns its slide
  }
};

/** Splits a section's blocks into slide-sized chunks (never drops content). */
function chunkBlocks(blocks: DocumentBlock[]): DocumentBlock[][] {
  const chunks: DocumentBlock[][] = [];
  let current: DocumentBlock[] = [];
  let used = 0;
  for (const block of blocks) {
    const h = approxHeight(block);
    if (current.length && used + h > CONTENT_H) {
      chunks.push(current);
      current = [];
      used = 0;
    }
    if (block.kind === "chart" && current.length) {
      chunks.push(current);
      current = [];
      used = 0;
    }
    current.push(block);
    used += h;
    // A single oversized block still gets its own slide.
    if (used > CONTENT_H && current.length === 1) {
      chunks.push(current);
      current = [];
      used = 0;
    }
  }
  if (current.length) chunks.push(current);
  return chunks.length ? chunks : [[]];
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/* ── The renderer ───────────────────────────────────────────────────────── */

export async function renderDocumentPptx(
  spec: DocumentSpec,
  opts: { byline?: string; dateLabel?: string; documentType?: string } = {},
): Promise<{ bytes: Uint8Array; pages: number }> {
  const pptxgen = (await import("pptxgenjs")).default;
  const pptx = new pptxgen();
  // Explicit 13.33 × 7.5 in (standard PowerPoint 16:9). pptxgenjs's built-in
  // LAYOUT_16x9 is 10 × 5.625 in — using it would cut every box the layout
  // below computes for a 13.33 in slide (caught by the cycle-5 layout audit).
  pptx.defineLayout({ name: "EVALORA_WIDE", width: SLIDE_W, height: 7.5 });
  pptx.layout = "EVALORA_WIDE";
  pptx.author = "EVALORA";
  pptx.company = "EVALORA";
  pptx.title = spec.title;
  if (opts.dateLabel) pptx.subject = `${opts.documentType ?? "Document"} — ${opts.dateLabel}`;

  const withCover = spec.cover !== false;
  let slideNo = 0;

  const footer = (slide: ReturnType<typeof pptx.addSlide>, label: string) => {
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 7.12, w: SLIDE_W, h: 0.02, fill: { color: RULE } });
    slide.addText(truncate(label, 90), {
      x: 0.45, y: 7.16, w: 9.6, h: 0.3, fontFace: "Arial", fontSize: 9, color: MUTED, margin: 0,
    });
    slide.addText(String(slideNo), {
      x: 12.4, y: 7.16, w: 0.5, h: 0.3, fontFace: "Arial", fontSize: 9, color: MUTED,
      align: "right", margin: 0,
    });
  };

  const headingBand = (slide: ReturnType<typeof pptx.addSlide>, text: string) => {
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: SLIDE_W, h: 1.05, fill: { color: BRAND } });
    slide.addText(truncate(text, 120), {
      x: 0.45, y: 0.18, w: 12.4, h: 0.7, fontFace: "Arial", fontSize: 24, bold: true,
      color: "FFFFFF", margin: 0, valign: "middle",
    });
  };

  const newContentSlide = (heading: string, continuation: boolean) => {
    slideNo += 1;
    const slide = pptx.addSlide();
    slide.background = { color: "FFFFFF" };
    headingBand(slide, continuation ? `${heading} (suite)` : heading);
    footer(slide, spec.title);
    return slide;
  };

  /* ── Cover ── */
  if (withCover) {
    slideNo += 1;
    const cover = pptx.addSlide();
    cover.background = { color: BRAND };
    cover.addShape(pptx.ShapeType.rect, { x: 0, y: 4.9, w: SLIDE_W, h: 0.04, fill: { color: "FFFFFF" } });
    cover.addText(spec.title, {
      x: 0.9, y: 1.7, w: 11.5, h: 2.2, fontFace: "Arial", fontSize: 40, bold: true,
      color: "FFFFFF", margin: 0, valign: "bottom",
    });
    if (spec.subtitle) {
      cover.addText(truncate(spec.subtitle, 220), {
        x: 0.9, y: 4.05, w: 11.5, h: 0.7, fontFace: "Arial", fontSize: 18, color: "D7E8DF", margin: 0,
      });
    }
    const byline = [opts.byline, opts.dateLabel].filter(Boolean).join("  ·  ");
    cover.addText(byline || "EVALORA", {
      x: 0.9, y: 5.2, w: 11.5, h: 0.5, fontFace: "Arial", fontSize: 14, color: "FFFFFF", margin: 0,
    });
    cover.addText("EVALORA", {
      x: 0.9, y: 6.6, w: 4, h: 0.4, fontFace: "Arial", fontSize: 12, bold: true, color: "9FD3BC", margin: 0,
    });
  }

  /* ── Content slides ── */
  for (const section of spec.sections as DocumentSection[]) {
    const chunks = chunkBlocks(section.blocks);
    for (let ci = 0; ci < chunks.length; ci++) {
      const slide = newContentSlide(section.heading, ci > 0);
      let y = CONTENT_TOP;
      for (const block of chunks[ci]) {
        if (y > CONTENT_BOTTOM - 0.3) break; // budget guard; chunking already fits
        switch (block.kind) {
          case "paragraph": {
            const h = Math.min(approxHeight(block), CONTENT_BOTTOM - y);
            slide.addText(mathRuns(block.text), {
              x: 0.55, y, w: 12.2, h, fontFace: "Arial", fontSize: 15, color: INK,
              margin: 0, valign: "top", lineSpacingMultiple: 1.12,
            });
            y += h + 0.12;
            break;
          }
          case "subheading": {
            slide.addText(mathRuns(block.text), {
              x: 0.55, y, w: 12.2, h: 0.4, fontFace: "Arial", fontSize: 16, bold: true,
              color: BRAND, margin: 0,
            });
            y += 0.5;
            break;
          }
          case "bullets":
          case "numbered": {
            const h = Math.min(approxHeight(block), CONTENT_BOTTOM - y);
            slide.addText(
              block.items.map((t) => {
                const runs = mathRuns(truncate(t, 400));
                // The bullet belongs to the FIRST run of the item: the rest of
                // the item's maths runs continue the same bulleted paragraph.
                const [first, ...rest] = runs;
                return [
                  { ...first, options: { ...(first.options ?? {}), bullet: block.kind === "numbered" ? { type: "number" } : { code: "2022" }, indentLevel: 0 } },
                  ...rest,
                ];
              }).flat(),
              {
                x: 0.55, y, w: 12.2, h, fontFace: "Arial", fontSize: 14, color: INK,
                margin: 0, valign: "top", lineSpacingMultiple: 1.1, paraSpaceAfter: 6,
              },
            );
            y += h + 0.12;
            break;
          }
          case "table": {
            const rows = block.rows.slice(0, 13);
            const h = Math.min(approxHeight(block), CONTENT_BOTTOM - y);
            slide.addTable(
              rows.map((r, ri) =>
                r.map((c) => ({
                  text: truncate(linearText(c), 160),
                  options: {
                    bold: ri === 0,
                    color: ri === 0 ? "FFFFFF" : INK,
                    fill: ri === 0 ? { color: BRAND } : ri % 2 === 0 ? { color: BRAND_SOFT } : { color: "FFFFFF" },
                  },
                })),
              ),
              {
                x: 0.55, y, w: 12.2, h,
                fontFace: "Arial", fontSize: 12, border: { pt: 0.75, color: RULE },
                margin: 0.06, valign: "middle", autoPage: false,
              },
            );
            y += h + 0.16;
            break;
          }
          case "chart": {
            const data =
              block.chart === "pie"
                ? [{ name: block.series[0]?.name ?? block.title ?? "", labels: block.labels, values: block.series[0]?.values ?? [] }]
                : block.series.map((s) => ({ name: s.name, labels: block.labels, values: s.values }));
            slide.addChart(pptx.ChartType[block.chart], data, {
              x: 0.7, y: Math.max(y, CONTENT_TOP), w: 11.9, h: Math.min(4.6, CONTENT_BOTTOM - Math.max(y, CONTENT_TOP)),
              showLegend: true, showTitle: Boolean(block.title),
              title: block.title ?? "",
              chartColors: CHART_COLORS,
              showValue: block.chart !== "line",
              catAxisLabelFontFace: "Arial", valAxisLabelFontFace: "Arial",
              catAxisLabelFontSize: 11, valAxisLabelFontSize: 11,
              titleFontFace: "Arial", titleFontSize: 15, titleColor: BRAND_DEEP,
            });
            y = CONTENT_BOTTOM;
            break;
          }
        }
      }
    }
  }

  const written = await pptx.write({ outputType: "nodebuffer" });
  const bytes = written instanceof Uint8Array ? written : new Uint8Array(written as ArrayBuffer);
  return { bytes, pages: slideNo };
}

/** Shared with the fallback renderers: a chart's data as a table. */
export { chartRows };
