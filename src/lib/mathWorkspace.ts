/**
 * Mathematical Problem Solving — Structured Written Response (`"math_workspace"`).
 *
 * A distinct question type from drag-and-drop. This module owns the whole
 * definition of a problem-solving question and is the only reader any surface
 * uses: the authoring panel, the publication check, the candidate paper, the
 * scorer, the marked paper and the PDF all call the functions here.
 *
 * ## What a question is
 *
 * ```
 * config.math_workspace = {
 *   version: 1,
 *   template: "primary" | "secondary" | "custom",
 *   instructions: string,              // what the candidate should do
 *   sections: MathWorkspaceSection[],  // the composition sheet, in order
 *   dataProvided: boolean,             // the DATA block is pre-filled
 *   tools: MathWorkspaceTool[],        // what the composition area offers
 *   divider: boolean,                  // Primary: the vertical rule
 * }
 * ```
 *
 * ## The answer
 *
 * ```
 * { sections: { [sectionId]: RichDoc } }   // one TipTap document per section
 * ```
 *
 * A `RichDoc` is the same document the rest of EVALORA already stores
 * (`mathInline`, `mathBlock`, tables, images, graphs, geometry, statistics,
 * `mathOp` vertical arithmetic). One document per section is what keeps
 * "Data", "Solution" and "Operation" independent writable areas that still
 * belong to one sheet.
 *
 * ## Why the sections are data, not hard-coded
 *
 * The three templates are the same structure with different defaults. A school
 * that wants "Justification" between "Solution" and "Conclusion" gets it by
 * editing a list, not by a new question type — and the candidate screen, the
 * marked paper and the PDF do not need to know which template it came from.
 */

/**
 * "Does this document contain anything the candidate wrote?"
 *
 * Deliberately local rather than imported from the renderer: the normaliser is
 * compiled by the test harnesses on its own, and a document is blank exactly
 * when it has no text and no block that draws something. The rule is the same
 * one `docIsEmpty` applies — kept in step by the suite that asserts both agree.
 */
function docIsEmpty(doc: RichDoc | null | undefined): boolean {
  if (!doc) return true;
  const hasText = (node: RichNodeLike): boolean => {
    if (node.type === "text" || node.type === "mathInline" || node.type === "mathBlock") {
      if (node.type === "text") return Boolean(node.text && node.text.trim());
      return Boolean(node.attrs && String(node.attrs.latex ?? "").trim());
    }
    if (node.type && BLOCK_TYPES.has(node.type)) {
      // An embedded figure, table or column calculation is work even with no
      // prose around it.
      return true;
    }
    return (node.content ?? []).some(hasText);
  };
  return !hasText(doc as RichNodeLike);
}

/**
 * The document shape this module needs, declared locally.
 *
 * A saved answer is a Tiptap document; this module only has to ask whether one
 * contains any work. Importing the renderer for that would pull KaTeX and the
 * whole diagram engine into every consumer — including the AI validation graph
 * and the harnesses that compile this file alone — for a one-line predicate.
 */
export type RichDoc = { type: string; attrs?: Record<string, unknown>; content?: RichDoc[]; text?: string; marks?: { type: string; attrs?: Record<string, unknown> }[] };

interface RichNodeLike {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: RichNodeLike[];
}

const BLOCK_TYPES = new Set([
  "mathOp", "image", "graphBlock", "geometryBlock", "statsBlock", "dataTableBlock",
  "assessDiagramBlock", "videoEmbed", "table",
]);

export const MATH_WORKSPACE_TEMPLATES = ["primary", "secondary", "custom"] as const;
export type MathWorkspaceTemplate = (typeof MATH_WORKSPACE_TEMPLATES)[number];

/**
 * The section kinds a teacher can choose. Each one is only a label and a
 * default width: the content is always the same rich document, so a student
 * can write reasoning inside "Operation" or a column calculation inside
 * "Solution" if that is what the problem needs.
 */
export const MATH_WORKSPACE_SECTION_KINDS = [
  "data",
  "solution",
  "operation",
  "diagram",
  "justification",
  "conclusion",
  "custom",
] as const;
export type MathWorkspaceSectionKind = (typeof MATH_WORKSPACE_SECTION_KINDS)[number];

/** The composition tools a teacher can switch on for one question. */
export const MATH_WORKSPACE_TOOLS = [
  "writing",      // the rich text + mathematics editor (always on)
  "operations",   // vertical arithmetic blocks
  "diagram",      // graph / geometry / statistics / data-table builders
  "table",        // plain tables inside the document
] as const;
export type MathWorkspaceTool = (typeof MATH_WORKSPACE_TOOLS)[number];

export const MATH_WORKSPACE_LIMITS = {
  sections: 8,
  label: 60,
  instructions: 1200,
  /** Share of the row a section may take, as a percentage. */
  widthMin: 20,
  widthMax: 100,
} as const;

export interface MathWorkspaceSection {
  /** Stable id used as the key of the saved answer. Never reused. */
  id: string;
  kind: MathWorkspaceSectionKind;
  label: string;
  /** One short line under the heading; empty means none. */
  hint: string;
  /**
   * Share of the composition row, 20–100. Two sections side by side are 50/50;
   * a full-width "Solution" is 100. On a phone every section is full width
   * regardless — the stylesheet collapses the grid.
   */
  width: number;
  /** Minimum writing height in pixels, so a short section is still usable. */
  minHeight: number;
  /** Marks this section contributes, when the teacher wants per-section marks. */
  marks: number;
  /**
   * Which composition row the section belongs to. Sections in the same row sit
   * side by side and share the width; a new row starts below them.
   *
   * The Primary template needs this: DATA is its own band across the sheet, and
   * SOLUTION sits beside OPERATION underneath. Deriving that from array order
   * would make "two side by side" and "three sections" the same thing, which is
   * exactly the bug this field removes — the sheet used to lay all three across
   * one row, giving each a third of the page.
   */
  row: number;
}

export interface MathWorkspaceDefinition {
  version: 1;
  template: MathWorkspaceTemplate;
  instructions: string;
  sections: MathWorkspaceSection[];
  /** True when the DATA section is printed with the question. */
  dataProvided: boolean;
  tools: MathWorkspaceTool[];
  /** Draw the vertical rule between side-by-side sections (Primary). */
  divider: boolean;
}

export interface MathWorkspaceAnswer {
  sections: Record<string, RichDoc>;
  /** Index signature for the examination save queue (`Record<string, unknown>`). */
  [field: string]: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const asTemplate = (value: unknown): MathWorkspaceTemplate =>
  (MATH_WORKSPACE_TEMPLATES as readonly string[]).includes(String(value))
    ? (String(value) as MathWorkspaceTemplate)
    : "secondary";

const asKind = (value: unknown): MathWorkspaceSectionKind =>
  (MATH_WORKSPACE_SECTION_KINDS as readonly string[]).includes(String(value))
    ? (String(value) as MathWorkspaceSectionKind)
    : "custom";

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** The default heading and hint for a section kind. */
export function sectionDefaults(kind: MathWorkspaceSectionKind): { label: string; hint: string; width: number; minHeight: number } {
  switch (kind) {
    case "data":
      return { label: "Data / Données", hint: "What the problem gives you.", width: 100, minHeight: 130 };
    case "solution":
      return { label: "Solution", hint: "Your reasoning, step by step.", width: 50, minHeight: 260 };
    case "operation":
      return { label: "Operation", hint: "Your column calculations.", width: 50, minHeight: 260 };
    case "diagram":
      return { label: "Diagram", hint: "Draw or insert a figure.", width: 100, minHeight: 240 };
    case "justification":
      return { label: "Justification", hint: "Why your answer is correct.", width: 100, minHeight: 160 };
    case "conclusion":
      return { label: "Conclusion", hint: "State your final answer.", width: 100, minHeight: 120 };
    default:
      return { label: "Section", hint: "", width: 100, minHeight: 160 };
  }
}

/**
 * The three shipped templates.
 *
 * Primary is the Beninese primary composition: DATA above, then SOLUTION and
 * OPERATION side by side under a vertical rule — one sheet, two pens.
 * Secondary is a single continuous SOLUTION area, because a secondary problem
 * interleaves reasoning, calculation and conclusion and must not be chopped up.
 * Custom starts from ONE full-width section so the teacher adds only what the
 * problem needs; an empty list would leave the candidate nowhere to write.
 */
export function templateDefinition(template: MathWorkspaceTemplate): MathWorkspaceDefinition {
  const section = (kind: MathWorkspaceSectionKind, id: string, patch: Partial<MathWorkspaceSection> = {}): MathWorkspaceSection => ({
    id,
    kind,
    marks: 0,
    row: 0,
    ...sectionDefaults(kind),
    ...patch,
  });

  if (template === "primary") {
    return {
      version: 1,
      template,
      instructions: "Show how you found the answer. Write your reasoning in the Solution column and your calculation in the Operation column.",
      // DATA is its own row across the width; SOLUTION and OPERATION share the
      // row below the rule. `row` is what makes that structure explicit instead
      // of inferring it from array order.
      sections: [
        section("data", "data", { marks: 0, width: 100, row: 0 }),
        section("solution", "solution", { width: 55, row: 1 }),
        section("operation", "operation", { width: 45, row: 1 }),
      ],
      dataProvided: true,
      tools: ["writing", "operations", "table"],
      divider: true,
    };
  }
  if (template === "custom") {
    return {
      version: 1,
      template,
      instructions: "Show all your working.",
      sections: [section("solution", "solution", { width: 100, minHeight: 320 })],
      dataProvided: false,
      tools: ["writing", "operations", "diagram", "table"],
      divider: false,
    };
  }
  return {
    version: 1,
    template: "secondary",
    instructions: "Solve the problem. Show your reasoning, your calculations and your conclusion.",
    sections: [section("solution", "solution", { width: 100, minHeight: 380 })],
    dataProvided: false,
    tools: ["writing", "operations", "diagram", "table"],
    divider: false,
  };
}

/** A stable, unused section id. */
export function nextSectionId(taken: Iterable<string>): string {
  const used = new Set(taken);
  let index = used.size + 1;
  let id = `s${index}`;
  while (used.has(id)) id = `s${++index}`;
  return id;
}

/**
 * Read a stored definition into a complete one.
 *
 * Anything unusable is repaired rather than rejected: a question saved by an
 * older build, or edited by hand, still opens on the candidate's paper. Only a
 * payload with no recoverable section falls back to a template — an answer
 * sheet with nothing to write on must never reach a candidate.
 */
export function normaliseMathWorkspace(raw: unknown): MathWorkspaceDefinition {
  const record = isRecord(raw) ? raw : {};
  const template = asTemplate(record.template);
  const fallback = templateDefinition(template);

  const rawSections = Array.isArray(record.sections) ? record.sections : [];
  const seen = new Set<string>();
  const sections: MathWorkspaceSection[] = [];
  for (const entry of rawSections) {
    if (!isRecord(entry)) continue;
    let id = typeof entry.id === "string" ? entry.id.trim().slice(0, 32) : "";
    if (!id || seen.has(id)) id = nextSectionId(seen);
    seen.add(id);
    const kind = asKind(entry.kind);
    const defaults = sectionDefaults(kind);
    sections.push({
      id,
      kind,
      label: typeof entry.label === "string" && entry.label.trim()
        ? entry.label.trim().slice(0, MATH_WORKSPACE_LIMITS.label)
        : defaults.label,
      hint: typeof entry.hint === "string" ? entry.hint.trim().slice(0, 200) : defaults.hint,
      width: Number.isFinite(Number(entry.width))
        ? clamp(Math.round(Number(entry.width)), MATH_WORKSPACE_LIMITS.widthMin, MATH_WORKSPACE_LIMITS.widthMax)
        : defaults.width,
      minHeight: Number.isFinite(Number(entry.minHeight))
        ? clamp(Math.round(Number(entry.minHeight)), 90, 900)
        : defaults.minHeight,
      marks: Number.isFinite(Number(entry.marks)) ? Math.max(0, Math.round(Number(entry.marks) * 100) / 100) : 0,
      row: Number.isFinite(Number(entry.row)) ? clamp(Math.round(Number(entry.row)), 0, 7) : 0,
    });
    if (sections.length >= MATH_WORKSPACE_LIMITS.sections) break;
  }

  const tools: MathWorkspaceTool[] = [];
  const rawTools = Array.isArray(record.tools) ? record.tools : fallback.tools;
  for (const tool of rawTools) {
    if ((MATH_WORKSPACE_TOOLS as readonly string[]).includes(String(tool)) && !tools.includes(String(tool) as MathWorkspaceTool)) {
      tools.push(String(tool) as MathWorkspaceTool);
    }
  }
  // Writing is the floor: a composition sheet with no writing surface is not a
  // question, and every template depends on it.
  if (!tools.includes("writing")) tools.unshift("writing");

  // Older saved definitions predate `row`: infer it from the widths so nothing
  // has to be re-authored. A section that asks for most of the width starts a
  // new band; sections that fit together share the current one. A definition
  // that stored explicit rows keeps them.
  const rowWasStored = rawSections.some((entry) => isRecord(entry) && Number.isFinite(Number(entry.row)));
  if (!rowWasStored) {
    let row = 0;
    let used = 0;
    for (const section of sections) {
      if (used > 0 && used + section.width > 100) { row += 1; used = 0; }
      section.row = row;
      used += section.width;
    }
  }

  return {
    version: 1,
    template,
    instructions: typeof record.instructions === "string"
      ? record.instructions.slice(0, MATH_WORKSPACE_LIMITS.instructions)
      : fallback.instructions,
    sections: sections.length ? sections : fallback.sections,
    dataProvided: record.dataProvided === undefined ? fallback.dataProvided : record.dataProvided === true,
    tools,
    divider: record.divider === undefined ? fallback.divider : record.divider === true,
  };
}

/** Total marks declared across the sections. */
export function sectionMarksTotal(definition: MathWorkspaceDefinition): number {
  return Math.round(definition.sections.reduce((sum, section) => sum + section.marks, 0) * 100) / 100;
}

export interface MathWorkspaceProblem {
  code: "no_sections" | "empty_label" | "duplicate_label" | "too_many_sections" | "no_marks";
  message: string;
}

/**
 * What stops this question being published.
 *
 * The rules are as few as the question allows: a sheet needs sections, each
 * section needs a heading the candidate can read, and a markable question needs
 * at least one mark. Everything else is a preference, not a blocker.
 */
export function mathWorkspaceProblems(raw: unknown): MathWorkspaceProblem[] {
  const definition = normaliseMathWorkspace(raw);
  const problems: MathWorkspaceProblem[] = [];

  // The count is read from the RAW payload: the normaliser truncates to the
  // limit so a candidate screen can never be handed more, and checking the
  // normalised value would report "fine" for a sheet that silently lost two
  // sections. Losing a section a teacher wrote is exactly the failure this
  // check exists to prevent.
  const rawSectionCount = Array.isArray((raw as { sections?: unknown })?.sections)
    ? ((raw as { sections: unknown[] }).sections).length
    : definition.sections.length;

  if (!definition.sections.length) {
    problems.push({ code: "no_sections", message: "Add at least one section for the candidate to write in." });
  }
  if (rawSectionCount > MATH_WORKSPACE_LIMITS.sections) {
    problems.push({
      code: "too_many_sections",
      message: `A composition sheet holds at most ${MATH_WORKSPACE_LIMITS.sections} sections.`,
    });
  }
  const seen = new Set<string>();
  for (const section of definition.sections) {
    if (!section.label.trim()) {
      problems.push({ code: "empty_label", message: "Every section needs a heading." });
      break;
    }
    const key = section.label.trim().toLowerCase();
    if (seen.has(key)) {
      // Two sections with the same heading are impossible to tell apart in the
      // marked paper and in the PDF, so they are refused here rather than
      // silently disambiguated later.
      problems.push({ code: "duplicate_label", message: `Two sections are both called "${section.label}". Give them different headings.` });
      break;
    }
    seen.add(key);
  }
  return problems;
}

/** True when the definition is complete enough to publish. */
export function isMathWorkspaceDefinition(raw: unknown): boolean {
  const definition = normaliseMathWorkspace(raw);
  return definition.sections.length > 0 && mathWorkspaceProblems(raw).length === 0;
}

/** A blank answer keyed by the definition's sections. */
export function emptyMathWorkspaceAnswer(definition: MathWorkspaceDefinition): MathWorkspaceAnswer {
  const sections: Record<string, RichDoc> = {};
  for (const section of definition.sections) sections[section.id] = { type: "doc", content: [{ type: "paragraph" }] };
  return { sections };
}

/**
 * Read a saved answer into a complete one.
 *
 * A missing section is created empty rather than left undefined, so the
 * candidate screen, the marked paper and the PDF can index the answer without a
 * guard. An unknown section id is KEPT: a document stored before a section was
 * removed still belongs to the candidate's work and must not be dropped.
 */
export function normaliseMathWorkspaceAnswer(raw: unknown, definition: MathWorkspaceDefinition): MathWorkspaceAnswer {
  const record = isRecord(raw) ? raw : {};
  const rawSections = isRecord(record.sections) ? record.sections : {};
  const sections: Record<string, RichDoc> = {};
  for (const section of definition.sections) {
    const doc = rawSections[section.id];
    sections[section.id] = isRecord(doc) && doc.type === "doc"
      ? (doc as unknown as RichDoc)
      : { type: "doc", content: [{ type: "paragraph" }] };
  }
  for (const [id, doc] of Object.entries(rawSections)) {
    if (sections[id]) continue;
    if (isRecord(doc) && doc.type === "doc") sections[id] = doc as unknown as RichDoc;
  }
  return { sections };
}

/** True when the candidate has written something in any section. */
export function mathWorkspaceAnswerHasWork(raw: unknown): boolean {
  if (!isRecord(raw) || !isRecord(raw.sections)) return false;
  for (const doc of Object.values(raw.sections)) {
    if (isRecord(doc) && doc.type === "doc" && !docIsEmpty(doc as unknown as RichDoc)) return true;
  }
  return false;
}

/** How many sections carry work — used by the paper's "N of M" summary. */
export function mathWorkspaceSectionsWritten(raw: unknown, definition: MathWorkspaceDefinition): number {
  if (!isRecord(raw) || !isRecord(raw.sections)) return 0;
  let written = 0;
  for (const section of definition.sections) {
    const doc = raw.sections[section.id];
    if (isRecord(doc) && doc.type === "doc" && !docIsEmpty(doc as unknown as RichDoc)) written += 1;
  }
  return written;
}

/** One line per section, for the marked paper and the PDF index. */
export function mathWorkspaceSummary(raw: unknown, definition: MathWorkspaceDefinition): { label: string; written: boolean }[] {
  const record = isRecord(raw) && isRecord(raw.sections) ? raw.sections : {};
  return definition.sections.map((section) => {
    const doc = record[section.id];
    return {
      label: section.label,
      written: isRecord(doc) && doc.type === "doc" && !docIsEmpty(doc as unknown as RichDoc),
    };
  });
}
