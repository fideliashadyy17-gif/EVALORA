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
   * Optional LaTeX used ONLY to draw this run in the visual editor.
   *
   * A structure's fixed glyphs are stored as balanced fragments of the whole
   * formula, and a fragment can be invalid on its own: `\left(` with no
   * `\right)` renders as a red KaTeX error, and the editor draws each literal
   * independently. `face` lets such a run draw as a bare `(` while the stored
   * and printed LaTeX keeps the sizing pair. Absent means "draw `text`".
   */
  face?: string;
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
  /**
   * Where the author's insertion point sits INSIDE this slot's text, as an
   * index into `value`.
   *
   * Why this exists: a structure clicked on the keypad has to land where the
   * caret is, not at the end of the document. The authoring surface rendered
   * the slot as a real `<input>`, so it looked like an ordinary text field and
   * a teacher quite reasonably put the caret between two characters and
   * clicked `x²`. The key was appended after the whole formula instead, because
   * nothing recorded where inside the slot the caret was. `<input>` cannot hold
   * nested editable content, so the caret has to live in the model: every
   * insertion is made in the TEXT of the active slot (`insertAtCaret`).
   */
  caret?: number;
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
  /**
   * What the editor DRAWS for each row suffix, when the stored LaTeX is only
   * valid inside the grid's environment (`& \text{if } x>0` in a cases block).
   * The stored value — and therefore the paper and the PDF — is unchanged.
   */
  rowSuffixFace?: string[];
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

export const literal = (text: string, plain?: string, face?: string): LiteralNode => {
  const node: LiteralNode = { kind: "literal", text };
  if (plain !== undefined) node.plain = plain;
  if (face !== undefined) node.face = face;
  return node;
};

/** The LaTeX a literal is DRAWN with (falls back to what it serialises to). */
export const literalFace = (node: LiteralNode): string => node.face ?? node.text;

export const slot = (
  meaning: SlotMeaning = "expression",
  value = "",
  mode: "latex" | "plain" = "latex",
): SlotNode => ({ kind: "slot", id: nextId("s"), meaning, value, mode, caret: value.length });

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
    rowSuffixFace?: string[];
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
    ...(options.rowSuffixFace ? { rowSuffixFace: options.rowSuffixFace } : {}),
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
      case "slot": {
        // A reopened structure carries the author's text verbatim, including
        // any LaTeX inside the slot (`\lim_{x\to 0}` puts `x \to 0` in the
        // condition). A plain-text field must never read a backslash, so a
        // slot that looks like LaTeX is projected the same way a literal is;
        // a slot holding ordinary characters (`x^2`, `12.5`) is untouched.
        const value = node.value.trim();
        out.push(value ? (/\\[a-zA-Z]/.test(value) ? plainOf(value) : value) : "□");
        return;
      }
      case "template": {
        // A fraction projects to `(a)/(b)`, not to its two slots run together.
        // The module's contract says the plain projection is what a text-scored
        // field reads and what `canonicalExpression` folds, so `x + 12` for
        // `\frac{x+1}{2}` — which is what concatenating the parts produced —
        // would silently change the answer a candidate was marked on.
        const slotValues = node.parts
          .filter((part): part is SlotNode => part.kind === "slot")
          .map((part) => {
            const value = part.value.trim();
            if (!value) return "□";
            return /\\[a-zA-Z]/.test(value) ? plainOf(value) : value;
          });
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
        const lines = node.rows.map((row) =>
          row
            .map((cell) => {
              const value = cell.value.trim();
              if (!value) return "□";
              return /\\[a-zA-Z]/.test(value) ? plainOf(value) : value;
            })
            .join(" "),
        );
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

/** Read a slot by id, or null. Used by the caret walk and by the surface. */
export function findSlot(nodes: MathNode[], id: string): SlotNode | null {
  for (const node of nodes) {
    if (node.kind === "slot" && node.id === id) return node;
    if (node.kind === "template") {
      for (const part of node.parts) if (part.kind === "slot" && part.id === id) return part;
    }
    if (node.kind === "grid") {
      for (const row of node.rows) for (const cell of row) if (cell.id === id) return cell;
    }
  }
  return null;
}

/** Record where the caret sits inside a slot. Returns new nodes. */
export function setSlotCaret(nodes: MathNode[], id: string, caret: number): MathNode[] {
  const patch = (target: SlotNode): SlotNode => {
    const clamped = Math.max(0, Math.min(target.value.length, caret));
    return { ...target, caret: clamped };
  };
  return nodes.map((node) => {
    if (node.kind === "slot") return node.id === id ? patch(node) : node;
    if (node.kind === "template") {
      return { ...node, parts: node.parts.map((part) => (part.kind === "slot" && part.id === id ? patch(part) : part)) };
    }
    if (node.kind === "grid") {
      return { ...node, rows: node.rows.map((row) => row.map((cell) => (cell.id === id ? patch(cell) : cell))) };
    }
    return node;
  });
}

/** Where the caret is for a slot: the recorded index, else just after the text. */
function caretOf(target: SlotNode): number {
  const raw = typeof target.caret === "number" ? target.caret : target.value.length;
  return Math.max(0, Math.min(target.value.length, raw));
}

/**
 * Insert `text` into a slot at the caret that slot remembers.
 *
 * This is what makes "place the caret between two characters, click `x²`" put
 * the structure where the author is looking. A slot that has a recorded
 * selection replaces it — so highlighting `b` in `ab` and clicking a square
 * gives `a□b²`-style replacement rather than an append.
 */
export function insertAtCaret(
  nodes: MathNode[],
  id: string,
  text: string,
  options: { selection?: { start: number; end: number } } = {},
): MathNode[] {
  const target = findSlot(nodes, id);
  if (!target) return nodes;
  const caret = caretOf(target);
  const start = Math.max(0, Math.min(target.value.length, options.selection?.start ?? caret));
  const end = Math.max(start, Math.min(target.value.length, options.selection?.end ?? start));
  // A slot's text is LaTeX, and a newline is not whitespace to KaTeX: pasting
  // or typing one mid-expression produced `abx^{...}` split across lines, which
  // renders as a red parse error. Inside an expression a line break is a space.
  const insert = text.replace(/[\r\n]+/g, " ");
  const nextValue = `${target.value.slice(0, start)}${insert}${target.value.slice(end)}`;
  const nextCaret = start + insert.length;
  return nodes.map((node) => {
    if (node.kind === "slot") {
      return node.id === id ? { ...node, value: nextValue, caret: nextCaret } : node;
    }
    if (node.kind === "template") {
      return {
        ...node,
        parts: node.parts.map((part) =>
          part.kind === "slot" && part.id === id ? { ...part, value: nextValue, caret: nextCaret } : part,
        ),
      };
    }
    if (node.kind === "grid") {
      return {
        ...node,
        rows: node.rows.map((row) =>
          row.map((cell) => (cell.id === id ? { ...cell, value: nextValue, caret: nextCaret } : cell)),
        ),
      };
    }
    return node;
  });
}

/**
 * Add a structure to a slot's text at the caret. `fragment` is a small node
 * document (a palette entry's `build()`); its slots are renumbered first so two
 * fractions in the same formula never share slot ids — which would make typing
 * into the second one edit the first.
 *
 * The fragment is embedded in the slot as LaTeX, which is what the formula is:
 * a slot's content IS the author's expression string. Editing inside a
 * NESTED structure is a separate step (reopen the formula), so typing never
 * silently rewrites a structure above it.
 */
export function insertNodesAtCaret(nodes: MathNode[], id: string, fragment: MathNode[]): MathNode[] {
  const latex = toLatex(fragment).trim();
  if (!latex) return nodes;
  return insertAtCaret(nodes, id, latex);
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
      return { ...node, id: nextId("s"), value: "", caret: 0 };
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
        rows: node.rows.map((row) => row.map((cell) => ({ ...cell, id: nextId("s"), value: "", caret: 0 }))),
      };
  }
}

/* Re-opening a saved formula lives in `mathReopen.ts`: the parser has to read
   the palette's definitions, and the palette imports this module, so putting it
   here would make the two files import each other. Consumers import
   `latexToNodes` from `@/lib/mathReopen`; the model stays free of the keypad. */

/* ------------------------------------------------------------------ *
 * Validation
 * ------------------------------------------------------------------ */

/**
 * Human-readable problems with the current document. The host uses these to
 * disable "Apply"/"Save" and to explain why, rather than silently saving a
 * formula that renders as `□`.
 */
/**
 * Markers that mean "this formula is not finished" once it is serialised.
 *
 * `\square` is what `toLatex` emits for an empty slot, and it can also arrive
 * INSIDE a slot's text: clicking `x²` while the caret is within an expression
 * inserts a structure whose exponent is still empty, and that text is stored as
 * `x^{\square}`. The slot itself is non-empty, so counting slots alone would
 * let a formula with a visible box in it be saved and printed.
 */
const UNFINISHED_MARKERS = /\\square|\\Box|\\placeholder|#\?/;

/** True when any slot's own text still contains an unfinished marker. */
export function hasUnfinishedText(nodes: MathNode[]): boolean {
  return collectSlots(nodes).some((ref) => UNFINISHED_MARKERS.test(ref.value));
}

export function mathInputProblems(nodes: MathNode[], options: { maxLatex?: number } = {}): string[] {
  const problems: string[] = [];
  const empty = emptySlotCount(nodes);
  if (empty > 0) {
    problems.push(
      empty === 1 ? "One slot is still empty." : `${empty} slots are still empty.`,
    );
  }
  if (hasUnfinishedText(nodes)) {
    // Named "empty part" because the author sees a box, and "slot" because the
    // rest of this module and the older suites speak in slots. Both are the
    // same thing and the message has to be greppable in either vocabulary.
    problems.push("A structure inserted inside an expression still has an empty part — one slot inside the expression is not filled.");
  }
  if (!nodes.length) problems.push("The formula is empty.");
  const latex = toLatex(nodes, { strict: true });
  if (options.maxLatex && latex.length > options.maxLatex) {
    problems.push(`Formulas must be ${options.maxLatex} characters or fewer.`);
  }
  if (latex.includes("#")) problems.push("An editing placeholder was left in the formula.");
  return problems;
}
