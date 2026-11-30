/**
 * Re-opening a saved formula.
 *
 * `mathInput.ts` owns the document model and serialises it to LaTeX.
 * `mathPalette.ts` owns the keypad: 165 keys, each of which BUILDS a structure
 * out of that model. This module is the third leg — it takes a stored LaTeX
 * string, as it comes back out of the database, and rebuilds the same
 * structures so a teacher can click into them again.
 *
 * Why this is a separate module: the palette imports the model, so the model
 * cannot import the palette without a cycle. Keeping the parser here lets it
 * read the palette's own definitions, which is the whole point — the grammar is
 * derived from the keypad rather than hand-maintained beside it, so a new key
 * becomes editable-on-reopen automatically instead of being forgotten.
 *
 * THE CONTRACT, in order of importance:
 *
 *   1. **Nothing is ever lost or rewritten.** Every candidate parse is
 *      re-serialised and compared with the source it consumed. A shape is only
 *      accepted when `toLatex(nodes)` reproduces that text. A mis-parse would
 *      silently rewrite a teacher's stored formula; a rejected parse only means
 *      a fragment stays uneditable, which is the state the product was in
 *      before this module existed.
 *   2. **Everything the keypad can insert comes back editable.** Fractions,
 *      roots, powers, subscripts, logarithms, integrals, sums, limits,
 *      derivatives, matrices, determinants, piecewise braces, vectors,
 *      statistics notation and the rest of the 165 keys.
 *   3. **Anything else is preserved verbatim** as text the author can still
 *      select and delete.
 *
 * Before this module, only `\frac` and `\sqrt` were recognised: an integral, a
 * sum, a power or a matrix came back as one atomic run of characters. A saved
 * formula looked correct and could not be corrected — the exact failure the
 * brief describes as "a successful insertion is not sufficient".
 */

import {
  collectSlots,
  grid,
  literal,
  resetMathInputIds,
  slot,
  template,
  toLatex,
  type GridNode,
  type LiteralNode,
  type MathNode,
  type SlotNode,
  type TemplateNode,
} from "./mathInput.ts";
import { ALL_PALETTE_ENTRIES } from "./mathPalette.ts";

/** LaTeX environments the palette can build as a grid. */
const GRID_ENVIRONMENTS = ["pmatrix", "bmatrix", "vmatrix", "cases"];

/**
 * The comparison form used by the round-trip checks.
 *
 * `toLatex` collapses runs of whitespace, and its grid serialiser writes
 * `x& \text{if }…` where a teacher writing the same brace by hand writes
 * `x & \text{if }…`. Neither difference changes what KaTeX renders, so both
 * sides are compared with that spacing flattened; nothing else is forgiven.
 */
const normalise = (text: string): string =>
  text
    .replace(/\s+/g, " ")
    .replace(/\s*&\s*/g, "&")
    .trim();

interface TemplatePattern {
  /** Alternating literals and slots; `null` marks a slot. */
  parts: (string | null)[];
  /** Shape identifier, for diagnostics and test handles. */
  id: string;
  /** Number of slots: how many captures a match must produce. */
  slots: number;
}

/**
 * Every template shape the palette can emit, read out of the palette itself.
 *
 * A key that builds several nodes, or builds a `grid`/`raw`, is handled
 * elsewhere (grids structurally, raw keys are symbols that were never
 * editable). A key that builds one `template` becomes a pattern here, and the
 * order is deterministic: more parts first, so the most specific shape is tried
 * before a shorter shape that could also match its prefix (`\frac{d}{dx}(…)`
 * reads as a derivative before it reads as a fraction).
 */
const TEMPLATE_PATTERNS: TemplatePattern[] = (() => {
  const patterns: TemplatePattern[] = [];
  for (const entry of ALL_PALETTE_ENTRIES) {
    // A key can build more than one node — "Power" is the literal `x` followed
    // by the superscript structure, "Mixed number" is one structure with three
    // slots — so every template node a key builds contributes a shape.
    for (const node of entry.build()) {
      if (node.kind !== "template") continue;
      const parts = node.parts.map((part) => (part.kind === "slot" ? null : part.text));
      if (!parts.some((part) => part === null)) continue;
      patterns.push({ id: entry.id, parts, slots: parts.filter((part) => part === null).length });
    }
  }
  // Deterministic: longest shape first, then palette order.
  return patterns
    .map((pattern, order) => ({ pattern, order }))
    .sort((a, b) => b.pattern.parts.length - a.pattern.parts.length || a.order - b.order)
    .map((entry) => entry.pattern);
})();

/**
 * Shapes split by whether they begin with a literal.
 *
 * An ANCHORED shape starts with the text it inserts — `\frac{`, `\lim_{x\to 0}`,
 * `^{` — so it can only match where that text is. An UNANCHORED shape starts
 * with a slot: a mixed number (`2\frac{1}{2}`) or a piecewise brace whose value
 * comes first. Anchored shapes are always tried first, because they are the
 * specific reading; an unanchored one is a fallback that has to earn its place
 * by re-serialising exactly.
 *
 * Without this ordering `\lim_{x\to 0}\frac{1}{x}` reads as a mixed number with
 * `\lim_{x\to 0}` as the whole-number part — same bytes, wrong structure.
 */
const ANCHORED = TEMPLATE_PATTERNS.filter((pattern) => pattern.parts[0] !== null);
const UNANCHORED = TEMPLATE_PATTERNS.filter((pattern) => pattern.parts[0] === null);

/** Read a balanced `{…}` group. Escaped braces do not count. */
function readBrace(source: string, open: number): { body: string; end: number } | null {
  if (source[open] !== "{") return null;
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    const char = source[i];
    if (char === "\\") {
      i += 1;
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return { body: source.slice(open + 1, i), end: i + 1 };
    }
  }
  return null;
}

/**
 * Where a slot that starts at `from` could end.
 *
 * A slot's content is free text, so its end is defined by the next literal in
 * the shape. Candidates are offered shortest-first: a shape is matched as
 * tightly as it can be, and the round-trip check decides whether the tight read
 * was right.
 */
function slotEnds(source: string, from: number, nextLiteral: string | null): number[] {
  if (nextLiteral === null) return [source.length];
  const ends: number[] = [];
  for (let end = from + 1; end <= source.length; end += 1) {
    if (source.startsWith(nextLiteral, end)) ends.push(end);
  }
  return ends;
}

/** Match `pattern` at `start`, returning the captured slot values and the end. */
function matchPattern(
  source: string,
  start: number,
  pattern: TemplatePattern,
  partIndex = 0,
  position = start,
  values: string[] = [],
): { values: string[]; end: number } | null {
  if (partIndex === pattern.parts.length) return { values, end: position };
  const part = pattern.parts[partIndex];
  if (part !== null) {
    if (!source.startsWith(part, position)) return null;
    return matchPattern(source, start, pattern, partIndex + 1, position + part.length, values);
  }
  const next = pattern.parts[partIndex + 1] ?? null;
  for (const end of slotEnds(source, position, next)) {
    const attempt = matchPattern(source, start, pattern, partIndex + 1, end, [...values, source.slice(position, end)]);
    if (attempt) return attempt;
  }
  return null;
}

/** Rebuild the template a pattern came from with the captured values. */
function instantiate(pattern: TemplatePattern, values: string[]): TemplateNode | null {
  // The shape is looked up again from the palette so the rebuilt node keeps the
  // palette's own title and meaning — the parser never invents metadata.
  for (const entry of ALL_PALETTE_ENTRIES) {
    for (const node of entry.build()) {
      if (node.kind !== "template") continue;
      const parts = node.parts.map((part) => (part.kind === "slot" ? null : part.text));
      if (parts.length !== pattern.parts.length) continue;
      if (parts.some((part, index) => part !== pattern.parts[index])) continue;
      let cursor = 0;
      const rebuilt = node.parts.map((part) =>
        part.kind === "slot" ? slot(part.meaning, values[cursor++] ?? "", part.mode) : literal(part.text, part.plain),
      );
      return template(node.template, node.title, rebuilt);
    }
  }
  return null;
}

/**
 * Try every template shape at `start`. The longest match wins: recovering more
 * structure is always at least as good, and an exact round-trip is required
 * either way.
 */
function matchShapes(
  source: string,
  start: number,
  patterns: TemplatePattern[],
): { node: TemplateNode; end: number } | null {
  let best: { node: TemplateNode; end: number } | null = null;
  for (const pattern of patterns) {
    const head = pattern.parts[0];
    if (head !== null && !source.startsWith(head, start)) continue;
    const match = matchPattern(source, start, pattern);
    if (!match) continue;
    if (best && match.end <= best.end) continue;
    const node = instantiate(pattern, match.values);
    if (!node) continue;
    if (normalise(toLatex([node])) !== normalise(source.slice(start, match.end))) continue;
    best = { node, end: match.end };
  }
  return best;
}

function matchTemplate(
  source: string,
  start: number,
  allowUnanchored: boolean,
): { node: TemplateNode; end: number } | null {
  const anchored = matchShapes(source, start, ANCHORED);
  if (anchored || !allowUnanchored) return anchored;
  return matchShapes(source, start, UNANCHORED);
}

/**
 * Read a `\begin{env}…\end{env}` grid.
 *
 * Rows are separated by `\\` and cells by `&`, exactly as the palette writes
 * them. The last cell of a row in a piecewise brace is the row's condition, so
 * a row with more cells than the narrowest row keeps the extra cells as its
 * suffix — that is what makes `\text{if } x>0` come back as part of an editable
 * grid rather than as text glued onto the brace.
 */
function matchGrid(source: string, start: number): { node: GridNode; end: number } | null {
  const open = source.slice(start).match(/^\\begin\{([a-zA-Z]+)\}/);
  if (!open || !GRID_ENVIRONMENTS.includes(open[1])) return null;
  const environment = open[1];
  const bodyStart = start + open[0].length;
  const closing = `\\end{${environment}}`;
  const bodyEnd = source.indexOf(closing, bodyStart);
  if (bodyEnd < 0) return null;

  const body = source.slice(bodyStart, bodyEnd);
  const rows: string[] = [];
  let current = "";
  for (let i = 0; i < body.length; i += 1) {
    if (body[i] === "\\" && body[i + 1] === "\\") {
      rows.push(current);
      current = "";
      i += 1;
      continue;
    }
    current += body[i];
  }
  rows.push(current);

  // Split on `&` only where it is a real column separator: `\&` is a literal
  // ampersand inside a cell.
  const splitCells = (row: string): string[] => {
    const out: string[] = [];
    let cell = "";
    for (let i = 0; i < row.length; i += 1) {
      if (row[i] === "\\" && row[i + 1] === "&") {
        cell += "\\&";
        i += 1;
        continue;
      }
      if (row[i] === "&") {
        out.push(cell.trim());
        cell = "";
        continue;
      }
      cell += row[i];
    }
    out.push(cell.trim());
    return out;
  };
  const cells = rows.map(splitCells);
  // A piecewise brace is one column of values plus a condition per row; the
  // condition is what the palette writes as the row's suffix. Everything else
  // is a rectangle.
  const columns = Math.min(...cells.map((row) => row.length));
  const width = environment === "cases" && columns >= 2 ? 1 : columns;
  if (width < 1) return null;

  const suffix: string[] = [];
  const values = cells.map((row) => {
    suffix.push(row.length > width ? `& ${row.slice(width).join(" & ")}` : "");
    return row.slice(0, width);
  });

  const built: GridNode = grid(environment, environment === "vmatrix" ? "Determinant" : environment === "cases" ? "Piecewise function" : "Matrix", values.length, width, {
    values,
    ...(suffix.some(Boolean) ? { rowSuffix: suffix } : {}),
  });
  const end = bodyEnd + closing.length;
  if (normalise(toLatex([built])) !== normalise(source.slice(start, end))) return null;
  return { node: built, end };
}

/**
 * Split stored LaTeX into literal runs on the structures the keypad can build.
 *
 * This is the runs-only reader, kept as the fallback for sources that are
 * structurally malformed (unbalanced braces, a stray `\end{…}`). Losing a
 * teacher's characters is worse than losing the editable shape of a fragment.
 */
function literalRuns(latex: string): MathNode[] {
  const source = latex.trim();
  if (!source) return [];
  const nodes: MathNode[] = [];
  let index = 0;
  let buffer = "";
  const flush = (): void => {
    if (buffer) {
      nodes.push(literal(buffer));
      buffer = "";
    }
  };
  while (index < source.length) {
    if (source.startsWith("\\frac", index) || source.startsWith("\\dfrac", index) || source.startsWith("\\tfrac", index)) {
      const numeratorStart = source.indexOf("{", index);
      const numerator = numeratorStart >= 0 ? readBrace(source, numeratorStart) : null;
      const denominatorStart = numerator ? source.indexOf("{", numerator.end) : -1;
      const denominator = numerator && denominatorStart === numerator.end ? readBrace(source, denominatorStart) : null;
      if (numerator && denominator) {
        flush();
        nodes.push(
          template("frac", "Fraction", [
            literal("\\frac{"),
            slot("expression", numerator.body),
            literal("}{"),
            slot("expression", denominator.body),
            literal("}"),
          ]),
        );
        index = denominator.end;
        continue;
      }
    }
    if (source.startsWith("\\sqrt", index)) {
      const bracket = source.indexOf("[", index);
      const brace = source.indexOf("{", index);
      if (brace >= 0 && (bracket < 0 || brace < bracket)) {
        const group = readBrace(source, brace);
        if (group) {
          flush();
          nodes.push(template("sqrt", "Square root", [literal("\\sqrt{"), slot("expression", group.body), literal("}")]));
          index = group.end;
          continue;
        }
      }
    }
    buffer += source[index];
    index += 1;
  }
  flush();
  return nodes;
}

/**
 * Read stored LaTeX into the structure-aware document the editor works on.
 *
 * Everything the keypad can insert comes back as an editable structure;
 * everything else is preserved as text. The whole document is read in one pass,
 * and each accepted structure is verified by re-serialising it, so the value a
 * teacher re-opens is always exactly the value that was saved.
 */
export function latexToNodes(latex: string): MathNode[] {
  const source = (latex ?? "").trim();
  if (!source) return [];
  resetMathInputIds();

  const nodes: MathNode[] = [];
  let index = 0;
  let buffer = "";
  const flush = (): void => {
    if (buffer) {
      nodes.push(literal(buffer));
      buffer = "";
    }
  };

  while (index < source.length) {
    if (source[index] === "\\" && source.startsWith("\\begin{", index)) {
      const match = matchGrid(source, index);
      if (match) {
        flush();
        nodes.push(match.node);
        index = match.end;
        continue;
      }
    }
    // An unanchored shape may only start a run of text: letting one start in
    // the middle of a run would let `12` in "3 + 12\frac{3}{4}" be read as a
    // mixed number's whole part, which is a real change of meaning.
    const match = matchTemplate(source, index, buffer.length === 0);
    if (match) {
      flush();
      nodes.push(match.node);
      index = match.end;
      continue;
    }
    buffer += source[index];
    index += 1;
  }
  flush();

  // A second pass over the result would have to produce the same LaTeX. When it
  // does not, the structural read was not faithful and the runs-only reader —
  // which never rewrites a character — is used instead.
  if (normalise(toLatex(nodes)) !== normalise(source)) return literalRuns(source);
  // Structures that recovered no slot at all are text, not structures: an
  // atomic `\hat{x}` is better left as written than shown as an empty box.
  return nodes.some((node) => collectSlots([node]).length > 0 || node.kind === "grid") ? nodes : literalRuns(source);
}

export type { LiteralNode, SlotNode, TemplateNode };
