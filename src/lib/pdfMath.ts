/**
 * EVALORA AI CORE — composed mathematics for the PDF renderer (cycle 9, B.1).
 *
 * The platform already converts LaTeX to unicode for on-screen reading
 * (`latexToUnicode`), but a flat "3/4" is not a typeset fraction. This module
 * parses the SAME LaTeX the authoring prompt asks for — `$…$` spans — into a
 * small structure tree and lets the PDF flow engine DRAW it: stacked
 * fractions with a real rule, exponents and indices at true super/subscript
 * positions, and radicals with an overbar. Everything is vector text on the
 * page, so it stays selectable, searchable and print-sharp — never an image.
 *
 * Scope: the constructs a school document actually uses — \frac{a}{b}
 * (and dfrac/tfrac/cfrac), ^{…}/_{…}, \sqrt[n]{x}, groups, and every symbol
 * `latexToUnicode` knows. Anything else degrades to converted text rather
 * than leaking LaTeX source onto the page.
 */

import type { Color, PDFPage, PDFFont } from "pdf-lib";
import { latexToUnicode } from "./latexToUnicode";

export type MathNode =
  | { kind: "text"; value: string }
  | { kind: "frac"; num: MathNode[]; den: MathNode[] }
  | { kind: "sup"; base: MathNode[]; exp: MathNode[] }
  | { kind: "sub"; base: MathNode[]; index: MathNode[] }
  | { kind: "sqrt"; index: MathNode[] | null; body: MathNode[] };

/* ── Parsing ─────────────────────────────────────────────────────────────── */

const FRAC_COMMANDS = new Set(["frac", "dfrac", "tfrac", "cfrac"]);

/** Structural commands the parser consumes itself. */
const SPACE_COMMANDS: Record<string, string> = {
  ",": " ",
  ";": " ",
  " ": " ",
  quad: "    ",
  qquad: "        ",
  "!": "",
  left: "", // \left( — the delimiter char follows as plain text
  right: "",
  text: "",
  mathrm: "",
  mathbf: "",
  operatorname: "",
};

class MathParser {
  private readonly src: string;
  private pos = 0;

  constructor(src: string) {
    this.src = src;
  }

  private readGroup(): MathNode[] {
    // At '{': read the balanced group.
    if (this.src[this.pos] !== "{") {
      // A single token (letter, digit, command or symbol) stands for a group.
      return this.parseAtom();
    }
    this.pos += 1; // consume '{'
    const nodes = this.parseUntil("}");
    if (this.src[this.pos] === "}") this.pos += 1;
    return nodes;
  }

  private parseUntil(stop: string): MathNode[] {
    const out: MathNode[] = [];
    while (this.pos < this.src.length && this.src[this.pos] !== stop) {
      this.parseInto(out);
    }
    return out;
  }

  private parseAtom(): MathNode[] {
    const ch = this.src[this.pos];
    if (ch === "\\") {
      this.pos += 1;
      const nameMatch = /^[a-zA-Z]+/.exec(this.src.slice(this.pos));
      const name = nameMatch?.[0] ?? "";
      if (name) {
        this.pos += name.length;
        if (FRAC_COMMANDS.has(name)) {
          const num = this.readGroup();
          const den = this.readGroup();
          return [{ kind: "frac", num, den }];
        }
        if (name === "sqrt") {
          let index: MathNode[] | null = null;
          if (this.src[this.pos] === "[") {
            this.pos += 1;
            index = this.parseUntil("]");
            if (this.src[this.pos] === "]") this.pos += 1;
          }
          const body = this.readGroup();
          return [{ kind: "sqrt", index, body }];
        }
        if (name in SPACE_COMMANDS) {
          const text = SPACE_COMMANDS[name];
          return text ? [{ kind: "text", value: text }] : [];
        }
        // A symbol or unknown command: keep the source for the text pass
        // (`latexToUnicode` converts the known ones, the sanitizer drops the
        // rest) — LaTeX never reaches the page.
        return [{ kind: "text", value: `\\${name}` }];
      }
      // A escaped single char: \% \$ \& \# \_ \{ \}
      const next = this.src[this.pos] ?? "";
      this.pos += 1;
      return [{ kind: "text", value: next }];
    }
    if (ch === "{") return this.readGroup();
    if (ch === "}") return []; // stray — the caller loop stops anyway
    if (ch === "^" || ch === "_") {
      this.pos += 1;
      const target = this.parseAtom();
      // Attach to the previous node of the CURRENT list (LaTeX semantics:
      // x^2_3 parses as (x^2)_3 — the subscript pops the superscript).
      const prev = this.currentList.pop();
      const node: MathNode =
        ch === "^"
          ? { kind: "sup", base: prev ? [prev] : [], exp: target }
          : { kind: "sub", base: prev ? [prev] : [], index: target };
      return [node];
    }
    // Ordinary character.
    this.pos += 1;
    return [{ kind: "text", value: ch }];
  }

  /** The list currently being built — ^ and _ attach to its last node. */
  private currentList: MathNode[] = [];

  private parseInto(out: MathNode[]): void {
    const prevList = this.currentList;
    this.currentList = out;
    const nodes = this.parseAtom();
    this.currentList = prevList;
    for (const n of nodes) out.push(n);
  }

  parse(): MathNode[] {
    return this.parseUntil("");
  }
}

/** Post-pass: known symbols become unicode, stray commands lose their backslash. */
function sanitizeText(nodes: MathNode[]): MathNode[] {
  return nodes.map((node) => {
    switch (node.kind) {
      case "text": {
        // Whitespace runs survive verbatim: latexToUnicode trims, which would
        // swallow the spaces around an operator (" + " → "+").
        if (!node.value.trim()) return node;
        const converted = latexToUnicode(node.value);
        return { kind: "text", value: converted.replace(/\\[a-zA-Z]+/g, (m) => m.slice(1)) };
      }
      case "frac":
        return { ...node, num: sanitizeText(node.num), den: sanitizeText(node.den) };
      case "sup":
        return { ...node, base: sanitizeText(node.base), exp: sanitizeText(node.exp) };
      case "sub":
        return { ...node, base: sanitizeText(node.base), index: sanitizeText(node.index) };
      case "sqrt":
        return { ...node, index: node.index ? sanitizeText(node.index) : null, body: sanitizeText(node.body) };
    }
  });
}

/** Coalesce adjacent text nodes ("8" + "1" → "81") so measurement and draw
 *  see one run per text stretch instead of one per source character. */
function mergeText(nodes: MathNode[]): MathNode[] {
  const out: MathNode[] = [];
  for (const node of nodes) {
    const merged: MathNode =
      node.kind === "frac"
        ? { ...node, num: mergeText(node.num), den: mergeText(node.den) }
        : node.kind === "sup"
          ? { ...node, base: mergeText(node.base), exp: mergeText(node.exp) }
          : node.kind === "sub"
            ? { ...node, base: mergeText(node.base), index: mergeText(node.index) }
            : node.kind === "sqrt"
              ? { ...node, index: node.index ? mergeText(node.index) : null, body: mergeText(node.body) }
              : node;
    const prev = out[out.length - 1];
    if (merged.kind === "text" && prev && prev.kind === "text") {
      out[out.length - 1] = { kind: "text", value: prev.value + merged.value };
    } else {
      out.push(merged);
    }
  }
  return out;
}

/** Parse one LaTeX maths body (no `$` delimiters) into drawable structure. */
export function parseMathLatex(latex: string): MathNode[] {
  try {
    const parsed = new MathParser(latex ?? "").parse();
    return mergeText(sanitizeText(parsed));
  } catch {
    // Never let a parse bug print source: fall back to converted plain text.
    return [{ kind: "text", value: latexToUnicode(latex ?? "").replace(/\\[a-zA-Z]+/g, (m) => m.slice(1)) }];
  }
}

/* ── Measurement & drawing ───────────────────────────────────────────────── */

export interface MathBox {
  width: number;
  /** Above the baseline (positive). */
  ascent: number;
  /** Below the baseline (positive). */
  descent: number;
}

const ASCENT_RATIO = 0.78;
const DESCENT_RATIO = 0.24;
const SUP_RATIO = 0.68;
const SUP_RISE = 0.42;
const SUB_DROP = 0.3;
const FRAC_SIZE_RATIO = 0.92;
const FRAC_PAD = 0.16; // side padding around a fraction, in em

const textWidth = (value: string, font: PDFFont, size: number): number =>
  value ? font.widthOfTextAtSize(value, size) : 0;

function measureNode(node: MathNode, font: PDFFont, size: number): MathBox {
  switch (node.kind) {
    case "text":
      return {
        width: textWidth(node.value, font, size),
        ascent: size * ASCENT_RATIO,
        descent: size * DESCENT_RATIO,
      };
    case "sup": {
      const base = measureSeq(node.base, font, size);
      const expSize = size * SUP_RATIO;
      const exp = measureSeq(node.exp, font, expSize);
      return {
        width: base.width + exp.width + size * 0.04,
        ascent: Math.max(base.ascent, exp.ascent + size * SUP_RISE),
        descent: base.descent,
      };
    }
    case "sub": {
      const base = measureSeq(node.base, font, size);
      const idxSize = size * SUP_RATIO;
      const idx = measureSeq(node.index, font, idxSize);
      return {
        width: base.width + idx.width + size * 0.04,
        ascent: base.ascent,
        descent: Math.max(base.descent, idx.descent + size * SUB_DROP),
      };
    }
    case "frac": {
      const fracSize = size * FRAC_SIZE_RATIO;
      const num = measureSeq(node.num, font, fracSize);
      const den = measureSeq(node.den, font, fracSize);
      const width = Math.max(num.width, den.width) + size * FRAC_PAD * 2;
      // den on the baseline, rule above it, num above the rule.
      const ruleY = den.ascent + size * 0.1;
      const numBaseline = ruleY + size * 0.1 + num.descent;
      return {
        width,
        ascent: numBaseline + num.ascent,
        descent: den.descent,
      };
    }
    case "sqrt": {
      const body = measureSeq(node.body, font, size);
      const radicalW = textWidth("\u221a", font, size) + size * 0.1;
      const indexSize = size * 0.55;
      const index = node.index ? measureSeq(node.index, font, indexSize) : null;
      return {
        width: radicalW + body.width + size * 0.14,
        ascent: Math.max(body.ascent, size * ASCENT_RATIO) + (index ? index.ascent * 0.7 : 0) + size * 0.1,
        descent: body.descent,
      };
    }
  }
}

function measureSeq(nodes: MathNode[], font: PDFFont, size: number): MathBox {
  let width = 0;
  let ascent = 0;
  let descent = 0;
  for (const node of nodes) {
    const box = measureNode(node, font, size);
    width += box.width;
    ascent = Math.max(ascent, box.ascent);
    descent = Math.max(descent, box.descent);
  }
  return { width, ascent, descent };
}

/** Width/height of a parsed maths sequence at `size`. */
export function measureMath(nodes: MathNode[], font: PDFFont, size: number): MathBox {
  return measureSeq(nodes, font, size);
}

interface DrawOpts {
  x: number;
  /** The baseline y on the PDF page. */
  baseline: number;
  font: PDFFont;
  size: number;
  color: Color;
}

function drawNode(page: PDFPage, node: MathNode, opts: DrawOpts): MathBox {
  const { x, baseline, font, size, color } = opts;
  switch (node.kind) {
    case "text": {
      if (node.value) {
        page.drawText(node.value, { x, y: baseline, size, font, color });
      }
      return measureNode(node, font, size);
    }
    case "sup": {
      const base = drawSeq(page, node.base, opts);
      const expSize = size * SUP_RATIO;
      const expBox = drawSeq(page, node.exp, {
        ...opts,
        x: x + base.width + size * 0.04,
        baseline: baseline + size * SUP_RISE,
        size: expSize,
      });
      void expBox;
      return measureNode(node, font, size);
    }
    case "sub": {
      const base = drawSeq(page, node.base, opts);
      const idxSize = size * SUP_RATIO;
      drawSeq(page, node.index, {
        ...opts,
        x: x + base.width + size * 0.04,
        baseline: baseline - size * SUB_DROP,
        size: idxSize,
      });
      return measureNode(node, font, size);
    }
    case "frac": {
      const fracSize = size * FRAC_SIZE_RATIO;
      const numBox = measureSeq(node.num, font, fracSize);
      const denBox = measureSeq(node.den, font, fracSize);
      const width = Math.max(numBox.width, denBox.width) + size * FRAC_PAD * 2;
      const left = x;
      const cx = left + width / 2;
      // Denominator on the baseline, rule above it, numerator above the rule.
      const ruleY = baseline + denBox.ascent + size * 0.1;
      drawSeq(page, node.den, { ...opts, x: cx - denBox.width / 2, size: fracSize });
      page.drawLine({
        start: { x: left + size * 0.06, y: ruleY },
        end: { x: left + width - size * 0.06, y: ruleY },
        thickness: Math.max(0.5, size * 0.055),
        color,
      });
      const numBaseline = ruleY + size * 0.1 + numBox.descent;
      drawSeq(page, node.num, { ...opts, x: cx - numBox.width / 2, baseline: numBaseline, size: fracSize });
      return measureNode(node, font, size);
    }
    case "sqrt": {
      const bodyBox = measureSeq(node.body, font, size);
      const radicalW = textWidth("\u221a", font, size);
      page.drawText("\u221a", { x, y: baseline, size, font, color });
      const bodyX = x + radicalW + size * 0.1;
      drawSeq(page, node.body, { ...opts, x: bodyX });
      const top = baseline + bodyBox.ascent + size * 0.08;
      page.drawLine({
        start: { x: x + radicalW * 0.85, y: top },
        end: { x: bodyX + bodyBox.width + size * 0.06, y: top },
        thickness: Math.max(0.5, size * 0.05),
        color,
      });
      if (node.index) {
        const idxSize = size * 0.55;
        const idxBox = measureSeq(node.index, font, idxSize);
        drawSeq(page, node.index, {
          ...opts,
          x: x + radicalW * 0.55 - idxBox.width / 2,
          baseline: baseline + bodyBox.ascent + size * 0.18,
          size: idxSize,
        });
      }
      return measureNode(node, font, size);
    }
  }
}

function drawSeq(page: PDFPage, nodes: MathNode[], opts: DrawOpts): MathBox {
  let x = opts.x;
  let ascent = 0;
  let descent = 0;
  for (const node of nodes) {
    const box = drawNode(page, node, { ...opts, x });
    x += box.width;
    ascent = Math.max(ascent, box.ascent);
    descent = Math.max(descent, box.descent);
  }
  return { width: x - opts.x, ascent, descent };
}

/** Draw a parsed maths sequence; returns the box it occupied. */
export function drawMath(page: PDFPage, nodes: MathNode[], opts: DrawOpts): MathBox {
  return drawSeq(page, nodes, opts);
}
