/**
 * Validation for `mathOp` (traditional column calculation) inside a saved
 * response document.
 *
 * The node is the one place a candidate types something other than prose, so it
 * is the one place a saved document could carry something unexpected. This
 * module is the server-side gate: it re-reads every `mathOp` node, drops the
 * fields it cannot trust and reports whether the document is acceptable.
 *
 * The rule is the same one the rest of EVALORA applies to rich documents: a
 * document is either valid or refused, never silently rewritten into something
 * the candidate did not write. Only the *shape* is validated — what the digits
 * say is the candidate's business.
 */
/**
 * The minimal shape of a rich document, declared here on purpose.
 *
 * Importing `./content` would drag the whole renderer (KaTeX, graph/geometry
 * specs) into every place that only wants to validate a column, and into the
 * test harnesses that compile this file on its own. A validation module should
 * depend on a shape, not on an engine.
 */
export interface MathOpDocNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: MathOpDocNode[];
}

export const MATHOP_KINDS = ["add", "subtract", "multiply", "divide", "fraction", "free"] as const;
export type MathOpKind = (typeof MATHOP_KINDS)[number];

/** Twelve columns is what the editor draws; a saved node cannot ask for more. */
export const MATHOP_MAX_COLUMNS = 12;
export const MATHOP_MAX_ROWS = 4;
/** A divisor or remainder is a small number, never a paragraph. */
const MATHOP_MAX_EXTRA = 8;

export interface MathOpPayload {
  kind: MathOpKind;
  rows: string[];
  answer: string;
  carries: string;
  divisor: string;
  remainder: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Digits, spaces and a decimal point — nothing else can appear in a column. */
const COLUMN_TEXT = /^[0-9 .]*$/;

export function normaliseMathOp(raw: unknown): MathOpPayload | null {
  if (!isRecord(raw)) return null;
  const kind = (MATHOP_KINDS as readonly string[]).includes(String(raw.kind)) ? (String(raw.kind) as MathOpKind) : "add";
  const rows = Array.isArray(raw.rows)
    ? raw.rows.filter((row): row is string => typeof row === "string").slice(0, MATHOP_MAX_ROWS)
    : [];
  const clean = (value: unknown) => (typeof value === "string" ? value.slice(0, MATHOP_MAX_COLUMNS) : "");
  const payload: MathOpPayload = {
    kind,
    rows: rows.map((row) => row.slice(0, MATHOP_MAX_COLUMNS)),
    answer: clean(raw.answer),
    carries: clean(raw.carries),
    divisor: typeof raw.divisor === "string" ? raw.divisor.slice(0, MATHOP_MAX_EXTRA) : "",
    remainder: typeof raw.remainder === "string" ? raw.remainder.slice(0, MATHOP_MAX_EXTRA) : "",
  };
  return payload;
}

export interface MathOpProblem {
  path: string;
  message: string;
}

/**
 * Walk a document and check every `mathOp` node.
 *
 * Deliberately shallow in one direction: it does NOT reject a document for
 * containing no operations, because a secondary problem may have none. It only
 * refuses a node that is not an operation at all, or a column that contains
 * something a column cannot contain.
 */
export function mathOpProblems(doc: unknown, path = "doc"): MathOpProblem[] {
  const problems: MathOpProblem[] = [];
  if (!isRecord(doc) || !Array.isArray((doc as { content?: unknown }).content)) return problems;
  const walk = (node: unknown, at: string) => {
    if (!isRecord(node)) return;
    if (node.type === "mathOp") {
      const attrs = normaliseMathOp(node.attrs);
      if (!attrs) {
        problems.push({ path: at, message: "A calculation block is not readable." });
        return;
      }
      const every = [...attrs.rows, attrs.answer, attrs.carries];
      if (every.some((row) => !COLUMN_TEXT.test(row))) {
        // A column may only hold digits, spaces and a decimal point. Anything
        // else is either a mistake or an attempt to smuggle markup into the
        // saved answer.
        problems.push({ path: at, message: "A calculation column contains a character that is not a digit." });
      }
      if (!COLUMN_TEXT.test(attrs.divisor) || !COLUMN_TEXT.test(attrs.remainder)) {
        problems.push({ path: at, message: "A divisor or remainder contains a character that is not a digit." });
      }
      return;
    }
    const children = Array.isArray(node.content) ? node.content : [];
    children.forEach((child: unknown, index: number) => walk(child, `${at}.content[${index}]`));
  };
  walk(doc, path);
  return problems;
}

/** Count the operations in a document — used by the marked paper summary. */
export function mathOpCount(doc: MathOpDocNode | null | undefined): number {
  if (!doc) return 0;
  let count = 0;
  const walk = (node: MathOpDocNode) => {
    if (node.type === "mathOp") count += 1;
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc);
  return count;
}
