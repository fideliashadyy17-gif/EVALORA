/**
 * Structured mathematics input — the single insertion model behind every
 * authoring surface in EVALORA.
 *
 * Three surfaces need the same thing: a teacher clicks a mathematical structure
 * (a fraction, a root, a matrix, an integral) and types into its slots without
 * ever seeing LaTeX. Before this module each surface had its own arrangement of
 * shortcut buttons that appended raw snippets (`\frac{a}{b}`) to the END of a
 * text field, which meant typing a two-part formula pushed the cursor to the
 * wrong place and forced the teacher to repair the source by hand.
 *
 * The model here is deliberately key-model-independent:
 *
 *   - `literal` nodes are plain characters the teacher sees exactly as typed.
 *   - `slot` nodes are placeholders. A slot remembers *what its content means*,
 *     so the same document can be serialised as LaTeX for storage/rendering and
 *     as plain text for the fields the scoring engine already understands
 *     (see src/components/editor/plainMathKeyboard.ts).
 *   - `template` nodes are structures with one or more slots, plus optional
 *     fixed text (a fraction bar's "(", a matrix's row separator).
 *   - `raw` nodes keep LaTeX fragments that only exist as LaTeX (matrices,
 *     cases, chemistry formulae). They are atomic: the caret cannot enter them,
 *     so nothing is ever half-edited.
 *
 * Serialisation is the important part. `toLatex()` must never emit a MathLive
 * placeholder and never emit unbalanced braces, because the stored value is
 * re-rendered by KaTeX for candidates, printed papers and PDFs.
 */

/** What a slot's content means. Decides the plain-text rendering. */
export type SlotMeaning =
  /** Free algebra/arithmetic expression. */
  | "expression"
  /** A number, including decimals and signs. */
  | "number"
  /** A unit such as `m/s²`. */
  | "unit";

export interface LiteralNode {
  kind: "literal";
  /** LaTeX this run serialises to. */
  text: string;
  /**
   * Plain-text equivalent for the scored-answer projection. Defaults to a
   * Unicode rendering of `text` (see `plainOf`), so a keypad entry never has to
   * supply it twice just to be readable.
   */
  plain?: string;
}

export interface SlotNode {
  kind: "slot";
  id: string;
  meaning: SlotMeaning;
  /** What the author typed. Empty string means "not filled yet". */
  value: string;
  /** Insertion mode used if the author types into an empty slot. */
  mode?: "latex" | "plain";
}

export interface TemplateNode {
  kind: "template";
  id: string;
  /** Structure identifier, e.g. `frac`, `sqrt`, `int`, `matrix`, `cases`. */
  template: string;
  title: string;
  /** Ordered children: literals and slots interleaved. */
  parts: (LiteralNode | SlotNode)[];
}

export interface RawNode {
  kind: "raw";
  id: string;
  /** Atomic LaTeX the author cannot split. */
  latex: string;
  /** Readable label for the structure (used in plain-text projection). */
  label: string;
  /** Plain-text stand-in for projections that cannot show LaTeX. */
  plain: string;
}

/**
 * A grid of slots: a matrix, a determinant, a column vector, a piecewise brace.
 *
 * This exists because the alternative was `raw`: a matrix was a single atomic
 * LaTeX blob of four `\square` placeholders that a teacher could not type into,
 * so pressing "2×2 matrix" produced a formula that could never be finished. A
 * grid is editable, and it serialises to the same `\begin{pmatrix}…\end{pmatrix}`
 * that KaTeX already renders, so storage, the candidate's paper and the printed
 * PDF are unchanged.
 */
export interface GridNode {
  kind: "grid";
  id: string;
  /** `pmatrix` | `bmatrix` | `vmatrix` | `cases` — the KaTeX environment. */
  environment: string;
  title: string;
  rows: SlotNode[][];
  /** Text drawn after each row's cells, e.g. `& \text{if } x>0` in a case. */
  rowSuffix?: string[];
  /** Readable label for the plain-text projection. */
  label?: string;
}

export type MathNode = LiteralNode | SlotNode | TemplateNode | RawNode | GridNode;

/** Where a slot id came from, for the caret walk and for validation. */
export interface SlotRef {
  id: string;
  template: string;
  title: string;
  meaning: SlotMeaning;
  value: string;
}

let counter = 0;
const nextId = (prefix: string): string => {
  counter += 1;
  return `${prefix}${counter}`;
};

/** Reset the id counter. Tests use this so ids stay predictable. */
export function resetMathInputIds(): void {
  counter = 0;
}

export const literal = (text: string, plain?: string): LiteralNode =>
  plain === undefined ? { kind: "literal", text } : { kind: "literal", text, plain };

export const slot = (
  meaning: SlotMeaning = "expression",
  value = "",
  mode: "latex" | "plain" = "latex",
): SlotNode => ({ kind: "slot", id: nextId("s"), meaning, value, mode });

export const template = (
  name: string,
  title: string,
  parts: (LiteralNode | SlotNode)[],
): TemplateNode => ({ kind: "template", id: nextId("t"), template: name, title, parts });

export const grid = (
  environment: string,
  title: string,
  rows: number,
  columns: number,
  options: {
    values?: string[][];
    rowSuffix?: string[];
    meaning?: SlotMeaning;
    label?: string;
  } = {},
): GridNode => {
  const height = Math.max(1, Math.min(6, rows));
  const width = Math.max(1, Math.min(4, columns));
  const built: SlotNode[][] = [];
  for (let row = 0; row < height; row += 1) {
    const line: SlotNode[] = [];
    for (let column = 0; column < width; column += 1) {
      const value = options.values?.[row]?.[column] ?? "";
      line.push(slot(options.meaning ?? "expression", value));
    }
    built.push(line);
  }
  return {
    kind: "grid",
    id: nextId("g"),
    environment,
    title,
    rows: built,
    ...(options.rowSuffix ? { rowSuffix: options.rowSuffix } : {}),
    ...(options.label ? { label: options.label } : {}),
  };
};

export const raw = (latex: string, label: string, plain: string): RawNode => ({
  kind: "raw",
  id: nextId("r"),
  latex,
  label,
  plain,
});

/* ------------------------------------------------------------------ *
 * LaTeX → readable text
 * ------------------------------------------------------------------ */

/**
 * LaTeX commands that have a single Unicode counterpart. Used only for the
 * plain-text projection, so it can never leak `\le` into a field a student
 * reads or a scoring routine parses. Anything not listed is stripped by
 * `plainOf`.
 */
const LATEX_TO_UNICODE: Record<string, string> = {
  "\\times": "×", "\\div": "÷", "\\pm": "±", "\\mp": "∓", "\\cdot": "·",
  "\\ne": "≠", "\\neq": "≠", "\\le": "≤", "\\leq": "≤", "\\ge": "≥", "\\geq": "≥",
  "\\approx": "≈", "\\equiv": "≡", "\\propto": "∝", "\\sim": "~",
  "\\Rightarrow": "⇒", "\\Leftrightarrow": "⇔", "\\rightarrow": "→", "\\to": "→",
  "\\therefore": "∴", "\\because": "∵", "\\infty": "∞",
  "\\pi": "π", "\\alpha": "α", "\\beta": "β", "\\gamma": "γ", "\\delta": "δ",
  "\\epsilon": "ε", "\\theta": "θ", "\\lambda": "λ", "\\mu": "µ", "\\nu": "ν",
  "\\rho": "ρ", "\\sigma": "σ", "\\tau": "τ", "\\phi": "φ", "\\omega": "ω",
  "\\Delta": "Δ", "\\Sigma": "Σ", "\\Omega": "Ω", "\\Gamma": "Γ", "\\Theta": "Θ",
  "\\Pi": "Π", "\\Lambda": "Λ", "\\Phi": "Φ",
  "\\in": "∈", "\\notin": "∉", "\\subset": "⊂", "\\subseteq": "⊆", "\\cup": "∪",
  "\\cap": "∩", "\\setminus": "∖", "\\emptyset": "∅", "\\forall": "∀", "\\exists": "∃",
  "\\land": "∧", "\\lor": "∨", "\\neg": "¬", "\\nabla": "∇",
  "\\angle": "∠", "\\parallel": "∥", "\\perp": "⊥", "\\triangle": "△", "\\cong": "≅",
  "\\square": "□",
  "\\mathbb{R}": "ℝ", "\\mathbb{Z}": "ℤ", "\\mathbb{N}": "ℕ", "\\mathbb{Q}": "ℚ",
  "\\mathbb{C}": "ℂ",
  "\\circ": "°", "\\cdotp": "·", "\\rightleftharpoons": "⇌", "\\uparrow": "↑",
  "\\downarrow": "↓", "\\chi": "χ", "\\zeta": "ζ", "\\eta": "η", "\\psi": "ψ",
  // Big operators keep a visible glyph so a projected summation still reads as
  // one instead of collapsing to its body.
  "\\int": "∫", "\\iint": "∬", "\\iiint": "∭", "\\oint": "∮",
  "\\sum": "Σ", "\\prod": "∏", "\\lim": "lim", "\\sqrt": "√",
  "\\ln": "ln", "\\log": "log", "\\binom": "C", "\\det": "det",
  "\\sin": "sin", "\\cos": "cos", "\\tan": "tan", "\\csc": "csc", "\\sec": "sec",
  "\\cot": "cot", "\\sinh": "sinh", "\\cosh": "cosh", "\\tanh": "tanh",
  "\\overbrace": "", "\\underbrace": "", "\\boxed": "", "\\overline": "", "\\bar": "",
  "\\hat": "", "\\vec": "", "\\widehat": "", "\\overrightarrow": "", "\\text": "",
  "\\lfloor": "", "\\rfloor": "", "\\lceil": "", "\\rceil": "",
};

/**
 * Readable text for a LaTeX run. Braces and sizing commands disappear; known
 * commands become Unicode; unknown ones are dropped rather than shown.
 */
export function plainOf(text: string): string {
  let out = text;
  // Longest first so `\le` never eats the prefix of `\leq`.
  const commands = Object.keys(LATEX_TO_UNICODE).sort((a, b) => b.length - a.length);
  for (const command of commands) {
    out = out.split(command).join(LATEX_TO_UNICODE[command]);
  }
  out = out
    .replace(/\\left|\\right/g, "")
    .replace(/\\[,;:!]/g, " ")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}$_^]/g, "")
    .replace(/\s+/g, " ");
  return out;
}

/* ------------------------------------------------------------------ *
 * Serialisation
 * ------------------------------------------------------------------ */

const isExpressionSafe = (value: string): boolean => value.length > 0;

/**
 * Serialise nodes to LaTeX for storage and KaTeX rendering.
 *
 * Empty slots are rendered as `\square`, the conventional "fill me in" mark.
 * That keeps the expression valid for KaTeX at every intermediate state — an
 * author who inserts a fraction and stops still sees a correct formula
 * (`□/□`) rather than a parse error — while `firstEmptySlot()` lets the host
 * refuse to save something that is visibly unfinished. `strict` drops the
 * markers entirely and refuses to serialise empty slots at all.
 */
export function toLatex(nodes: MathNode[], options: { strict?: boolean } = {}): string {
  const { strict = false } = options;
  const out: string[] = [];
  const emit = (node: MathNode): void => {
    switch (node.kind) {
      case "literal":
        out.push(node.text);
        return;
      case "raw":
        out.push(node.latex);
        return;
      case "slot": {
        const value = node.value.trim();
        if (!value) {
          if (strict) return;
          // `\square` is undefined inside `\text{}`, which would break KaTeX
          // for the "text inside mathematics" structure only. `\Box` is in
          // base KaTeX and renders identically.
          out.push(/\\text\{[^}]*$/.test(out.join("")) ? "\\text{?}" : "\\square");
          return;
        }
        out.push(value);
        return;
      }
      case "template": {
        // Strict mode refuses a structure that still has an empty slot rather
        // than emitting `\\frac{}{}`: the host uses this form to decide whether
        // the document may be saved, and a half-typed structure must read as
        // "not finished" instead of as a formula that happens to parse.
        const unfinished = node.parts.some((part) => part.kind === "slot" && !part.value.trim());
        if (strict && unfinished) return;
        node.parts.forEach(emit);
        return;
      }
      case "grid": {
        // A cell is emitted as written; an empty cell becomes the fill-me-in
        // mark exactly like a bare slot, so an unfinished matrix still renders
        // (`\begin{pmatrix}\square&\square\end{pmatrix}`) instead of failing
        // to parse. `strict` refuses to serialise it at all, which is what the
        // host uses to keep an unfinished formula out of a saved paper.
        const rows: string[] = [];
        let blocked = false;
        node.rows.forEach((row, rowIndex) => {
          const cells = row.map((cell) => cell.value.trim());
          if (cells.some((value) => value.length === 0)) {
            if (strict) blocked = true;
            rows.push(cells.map(() => "\\square").join(" & "));
            return;
          }
          const suffix = node.rowSuffix?.[rowIndex] ?? "";
          rows.push(`${cells.join(" & ")}${suffix}`);
        });
        if (blocked) return;
        out.push(`\\begin{${node.environment}}${rows.join(" \\\\ ")}\\end{${node.environment}}`);
        return;
      }
    }
  };
  nodes.forEach(emit);
  return out.join("").replace(/\s+/g, " ").trim();
}

/**
 * Plain-text projection for fields that are scored as text.
 *
 * Fractions become `(a)/(b)` — the shape `canonicalExpression` in
 * src/lib/scoring.ts already folds — and structures with no plain equivalent
 * fall back to the readable label the keypad shows, never to LaTeX.
 */
export function toPlainText(nodes: MathNode[]): string {
  const out: string[] = [];
  const emit = (node: MathNode): void => {
    switch (node.kind) {
      case "literal":
        out.push(node.plain ?? plainOf(node.text));
        return;
      case "raw":
        out.push(node.plain);
        return;
      case "slot":
        out.push(node.value.trim() || "□");
        return;
      case "template": {
        // A fraction projects to `(a)/(b)`, not to its two slots run together.
        // The module's contract says the plain projection is what a text-scored
        // field reads and what `canonicalExpression` folds, so `x + 12` for
        // `\frac{x+1}{2}` — which is what concatenating the parts produced —
        // would silently change the answer a candidate was marked on.
        const slotValues = node.parts
          .filter((part): part is SlotNode => part.kind === "slot")
          .map((part) => part.value.trim() || "□");
        if (node.template === "frac" && slotValues.length >= 2) {
          out.push(`(${slotValues[0]})/(${slotValues[1]})`);
          return;
        }
        if (node.template === "recip" && slotValues.length >= 1) {
          out.push(`1/(${slotValues[0]})`);
          return;
        }
        if (node.template === "power" && slotValues.length >= 2) {
          out.push(`(${slotValues[0]})^(${slotValues[1]})`);
          return;
        }
        if (node.template === "sqrt" && slotValues.length >= 1) {
          out.push(`√(${slotValues[0]})`);
          return;
        }
        node.parts.forEach(emit);
        return;
      }
      case "grid": {
        // A grid projects to something a reader — and the scoring engine —
        // can act on: rows of values separated by `;`, wrapped in straight
        // brackets for a matrix and a brace for a piecewise function.
        const lines = node.rows.map((row) => row.map((cell) => cell.value.trim() || "□").join(" "));
        const open = node.environment === "cases" ? "{" : node.environment === "vmatrix" ? "|" : "[";
        const close = node.environment === "cases" ? "}" : node.environment === "vmatrix" ? "|" : "]";
        out.push(`${open}${lines.join("; ")}${close}`);
        return;
      }
    }
  };
  nodes.forEach(emit);
  return out.join("");
}

/** Every slot in document order. */
export function collectSlots(nodes: MathNode[]): SlotRef[] {
  const found: SlotRef[] = [];
  const walk = (list: MathNode[]): void => {
    for (const node of list) {
      if (node.kind === "slot") {
        found.push({
          id: node.id,
          template: "",
          title: "value",
          meaning: node.meaning,
          value: node.value,
        });
      } else if (node.kind === "template") {
        for (const part of node.parts) {
          if (part.kind === "slot") {
            found.push({
              id: part.id,
              template: node.template,
              title: node.title,
              meaning: part.meaning,
              value: part.value,
            });
          }
        }
      } else if (node.kind === "grid") {
        node.rows.forEach((row, rowIndex) => {
          row.forEach((cell, columnIndex) => {
            found.push({
              id: cell.id,
              template: node.environment,
              // "1,2" rather than "row 1 column 2": this label is read aloud on
              // every focus move, so it stays short.
              title: `${node.title} ${rowIndex + 1},${columnIndex + 1}`,
              meaning: cell.meaning,
              value: cell.value,
            });
          });
        });
      }
    }
  };
  walk(nodes);
  return found;
}

/** The first slot that has not been filled, or null when the document is complete. */
export function firstEmptySlot(nodes: MathNode[]): SlotRef | null {
  return collectSlots(nodes).find((ref) => !isExpressionSafe(ref.value.trim())) ?? null;
}

/** How many slots are still empty — used for the "3 slots left" affordance. */
export function emptySlotCount(nodes: MathNode[]): number {
  return collectSlots(nodes).filter((ref) => !ref.value.trim()).length;
}

/* ------------------------------------------------------------------ *
 * Immutable editing
 * ------------------------------------------------------------------ */

/** Replace the value of one slot, everywhere it appears. Returns new nodes. */
export function setSlotValue(nodes: MathNode[], id: string, value: string): MathNode[] {
  return nodes.map((node) => {
    if (node.kind === "slot") {
      return node.id === id ? { ...node, value } : node;
    }
    if (node.kind === "template") {
      return {
        ...node,
        parts: node.parts.map((part) => (part.kind === "slot" && part.id === id ? { ...part, value } : part)),
      };
    }
    if (node.kind === "grid") {
      return {
        ...node,
        rows: node.rows.map((row) => row.map((cell) => (cell.id === id ? { ...cell, value } : cell))),
      };
    }
    return node;
  });
}

/**
 * Remove one top-level node. Keyed on array position rather than id because a
 * plain literal run has no id — and the caller always holds the node it wants
 * removed.
 */
export function removeNodeAt(nodes: MathNode[], index: number): MathNode[] {
  return nodes.filter((_, current) => current !== index);
}

/**
 * Copy a node so the same structure can be inserted twice. The copy gets fresh
 * slot ids, otherwise typing into the second fraction would edit the first.
 */
export function cloneNode(node: MathNode): MathNode {
  switch (node.kind) {
    case "literal":
      return { ...node };
    case "raw":
      return { ...node, id: nextId("r") };
    case "slot":
      return { ...node, id: nextId("s"), value: "" };
    case "template":
      return {
        ...node,
        id: nextId("t"),
        parts: node.parts.map((part) =>
          part.kind === "slot" ? { ...part, id: nextId("s") } : { ...part },
        ),
      };
    case "grid":
      return {
        ...node,
        id: nextId("g"),
        rows: node.rows.map((row) => row.map((cell) => ({ ...cell, id: nextId("s"), value: "" }))),
      };
  }
}

/* ------------------------------------------------------------------ *
 * Legacy LaTeX ingestion
 * ------------------------------------------------------------------ */

/**
 * Split stored LaTeX into literal runs on the structures we can represent.
 *
 * This is intentionally conservative. Anything it does not recognise becomes a
 * literal, which means the author can still edit the surrounding expression and
 * delete the fragment — it is never lost and never mis-parsed into a structure
 * that would render differently from what was saved.
 */
export function latexToNodes(latex: string): MathNode[] {
  const source = latex.trim();
  if (!source) return [];
  const nodes: MathNode[] = [];
  let index = 0;
  let literalBuffer = "";

  const flush = (): void => {
    if (literalBuffer) {
      nodes.push(literal(literalBuffer));
      literalBuffer = "";
    }
  };

  /** Read a balanced `{...}` group starting at `open` (which must be "{"). */
  const readGroup = (open: number): { body: string; end: number } | null => {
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
  };

  while (index < source.length) {
    if (source.startsWith("\\frac", index) || source.startsWith("\\dfrac", index) || source.startsWith("\\tfrac", index)) {
      const afterCommand = source.indexOf("{", index);
      const numerator = afterCommand >= 0 ? readGroup(afterCommand) : null;
      const denominatorStart = numerator ? source.indexOf("{", numerator.end) : -1;
      const denominator = numerator && denominatorStart === numerator.end ? readGroup(denominatorStart) : null;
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
        const group = readGroup(brace);
        if (group) {
          flush();
          nodes.push(
            template("sqrt", "Square root", [
              literal("\\sqrt{"),
              slot("expression", group.body),
              literal("}"),
            ]),
          );
          index = group.end;
          continue;
        }
      }
    }
    // Everything else (matrices, cases, chemical formulae) is kept verbatim.
    literalBuffer += source[index];
    index += 1;
  }
  flush();
  return nodes;
}

/* ------------------------------------------------------------------ *
 * Validation
 * ------------------------------------------------------------------ */

/**
 * Human-readable problems with the current document. The host uses these to
 * disable "Apply"/"Save" and to explain why, rather than silently saving a
 * formula that renders as `□`.
 */
export function mathInputProblems(nodes: MathNode[], options: { maxLatex?: number } = {}): string[] {
  const problems: string[] = [];
  const empty = emptySlotCount(nodes);
  if (empty > 0) {
    problems.push(
      empty === 1 ? "One slot is still empty." : `${empty} slots are still empty.`,
    );
  }
  if (!nodes.length) problems.push("The formula is empty.");
  const latex = toLatex(nodes, { strict: true });
  if (options.maxLatex && latex.length > options.maxLatex) {
    problems.push(`Formulas must be ${options.maxLatex} characters or fewer.`);
  }
  if (latex.includes("#")) problems.push("An editing placeholder was left in the formula.");
  return problems;
}
