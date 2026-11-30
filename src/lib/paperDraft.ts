/**
 * Paper-builder draft stash (pure, import-free, no React).
 *
 * The paper builder holds the teacher's entire unsaved paper in client state.
 * Navigating to the standalone question editor (to author a question in
 * context) unmounts the builder and would silently discard everything the
 * teacher had selected. That is exactly the moment this module exists for:
 * the builder serialises its draft to sessionStorage before unmounting (and
 * on every change while it is mounted), and restores it on the next mount.
 *
 * Rules:
 *   - keyed by paper path, never shared between papers;
 *   - schema-versioned; anything unexpected parses to null, never to half a
 *     paper;
 *   - restoration is total or nothing — a corrupt stash cannot merge with
 *     live state to produce a paper that matches neither source;
 *   - the stash dies with the browser session (sessionStorage, not
 *     localStorage) and is deleted on a successful save;
 *   - this module cannot throw: parse and validate, then hand the builder a
 *     plain, complete snapshot or null.
 */

/**
 * Structural stand-in for the Tiptap root document. Deliberately NOT imported
 * from `./content`: this module stays import-free so it can be compiled and
 * tested standalone. The shape check below is all the trust the stash needs —
 * the renderer never sees a doc it did not validate at write time.
 */
export type DraftPromptDoc = { type: "doc"; content: unknown[] } & Record<string, unknown>;

export const PAPER_DRAFT_VERSION = 1 as const;

export interface PaperDraftSection {
  id: string;
  title: string;
  instructions: string;
}

export interface PaperDraftBankRow {
  id: string;
  type: string;
  prompt: string;
  prompt_doc?: DraftPromptDoc | null;
  points: number;
  status: string;
  topic: string | null;
  subtopic?: string | null;
  subject_id?: string | null;
  class_id?: string | null;
  curriculum?: string | null;
  difficulty?: string | null;
}

export interface PaperDraft {
  v: typeof PAPER_DRAFT_VERSION;
  title: string;
  description: string;
  status: "draft" | "published" | "archived";
  randomize_questions: boolean;
  randomize_options: boolean;
  time_per_question_seconds: number;
  selected: string[];
  section_of: Record<string, string>;
  assessment_of: Record<string, unknown>;
  sections: PaperDraftSection[];
  calculator: boolean;
  calculator_mode: "scientific" | "basic";
  calculator_angle_mode: "deg" | "rad";
  exam_period: string;
  academic_year: string;
  grade_label: string;
  subject: string;
  instructions: string;
  template_id: string;
  known: PaperDraftBankRow[];
}

const STATUSES = new Set(["draft", "published", "archived"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const asString = (value: unknown, max: number): string =>
  typeof value === "string" ? value.slice(0, max) : "";

const asBool = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

const asBoundedNumber = (value: unknown, fallback: number, min: number, max: number): number => {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

const questionUuidStringMap = (value: unknown, maxEntries: number, maxLength: number): Record<string, string> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>).slice(0, maxEntries)) {
    if (!UUID.test(key)) continue;
    if (typeof entry !== "string") continue;
    out[key] = entry.slice(0, maxLength);
  }
  return out;
};

const uuidList = (value: unknown, max: number): string[] => {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string" || !UUID.test(entry)) continue;
    if (!out.includes(entry)) out.push(entry);
    if (out.length >= max) break;
  }
  return out;
};

const questionIdMap = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>).slice(0, 300)) {
    if (!UUID.test(key)) continue;
    if (entry !== null && (typeof entry !== "object" || Array.isArray(entry))) continue;
    out[key] = entry ?? null;
  }
  return out;
};

const sectionList = (value: unknown): PaperDraftSection[] => {
  if (!Array.isArray(value)) return [];
  const out: PaperDraftSection[] = [];
  for (const entry of value.slice(0, 12)) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const id = asString(row.id, 8).toUpperCase();
    if (!/^[A-Z]$/.test(id)) continue;
    out.push({
      id,
      title: asString(row.title, 200),
      instructions: asString(row.instructions, 500),
    });
  }
  return out;
};

/** Minimal shape check for a stored Tiptap document — never trusts structure beyond this. */
const isRichDocLike = (value: unknown): value is DraftPromptDoc => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const doc = value as Record<string, unknown>;
  return doc.type === "doc" && Array.isArray(doc.content);
};

const bankRows = (value: unknown): PaperDraftBankRow[] => {
  if (!Array.isArray(value)) return [];
  const out: PaperDraftBankRow[] = [];
  for (const entry of value.slice(0, 500)) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const id = asString(row.id, 64);
    if (!UUID.test(id)) continue;
    out.push({
      id,
      type: asString(row.type, 64),
      prompt: asString(row.prompt, 2000),
      prompt_doc: isRichDocLike(row.prompt_doc) ? row.prompt_doc : null,
      points: asBoundedNumber(row.points, 0, 0, 10000),
      status: asString(row.status, 32),
      topic: typeof row.topic === "string" ? row.topic.slice(0, 200) : null,
      subtopic: typeof row.subtopic === "string" ? row.subtopic.slice(0, 200) : null,
      subject_id: typeof row.subject_id === "string" ? row.subject_id.slice(0, 64) : null,
      class_id: typeof row.class_id === "string" ? row.class_id.slice(0, 64) : null,
      curriculum: typeof row.curriculum === "string" ? row.curriculum.slice(0, 120) : null,
      difficulty: typeof row.difficulty === "string" ? row.difficulty.slice(0, 32) : null,
    });
  }
  return out;
};

/**
 * Build a draft snapshot from live builder state. Callers pass exactly what
 * the builder already keeps in memory; nothing is invented here.
 */
export function buildPaperDraft(input: Omit<PaperDraft, "v">): PaperDraft {
  return { v: PAPER_DRAFT_VERSION, ...input };
}

/**
 * Parse a stored draft. Total validation, byte-bounded at the edges: anything
 * unrecognisable is dropped field-by-field, and a stash whose critical parts
 * (selection order, sections) cannot be salvaged is refused wholesale.
 */
export function parsePaperDraft(raw: string | null | undefined): PaperDraft | null {
  if (!raw || typeof raw !== "string") return null;
  // A corrupt multi-megabyte stash must never reach JSON.parse.
  if (raw.length > 512 * 1024) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const d = value as Record<string, unknown>;
  if (d.v !== PAPER_DRAFT_VERSION) return null;

  const selected = uuidList(d.selected, 600);
  const sections = sectionList(d.sections);
  if (sections.length === 0) return null; // sections are the paper's skeleton; without them it is not a paper

  const status = typeof d.status === "string" && STATUSES.has(d.status) ? (d.status as PaperDraft["status"]) : "draft";
  const known = bankRows(d.known);

  return {
    v: PAPER_DRAFT_VERSION,
    title: asString(d.title, 300),
    description: asString(d.description, 2000),
    status,
    randomize_questions: asBool(d.randomize_questions, true),
    randomize_options: asBool(d.randomize_options, true),
    time_per_question_seconds: asBoundedNumber(d.time_per_question_seconds, 30, 5, 3600),
    selected,
    section_of: questionUuidStringMap(d.section_of, 600, 8),
    assessment_of: questionIdMap(d.assessment_of),
    sections,
    calculator: asBool(d.calculator, true),
    calculator_mode: d.calculator_mode === "basic" ? "basic" : "scientific",
    calculator_angle_mode: d.calculator_angle_mode === "rad" ? "rad" : "deg",
    exam_period: asString(d.exam_period, 120),
    academic_year: asString(d.academic_year, 40),
    grade_label: asString(d.grade_label, 80),
    subject: asString(d.subject, 120),
    instructions: asString(d.instructions, 2000),
    template_id: UUID.test(asString(d.template_id, 64)) ? asString(d.template_id, 64) : "",
    known,
  };
}

/** sessionStorage key for one paper (path-based so two papers in parallel tabs never mix). */
export function paperDraftKey(paperPath: string): string {
  return `evalora-paper-draft:${paperPath}`;
}
