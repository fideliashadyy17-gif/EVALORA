/**
 * Examination categories — one taxonomy, shared by the organisation workspace
 * and the Super Admin console so the two screens cannot drift apart.
 *
 * WHY THESE CATEGORIES AND NOT OTHERS
 * -----------------------------------
 * Every rule below reads a stored field. Nothing is inferred from an
 * examination title: titles are free text written by humans, so any rule that
 * matched on them would silently misclassify the moment somebody typed
 * "Mathematics Mock" instead of setting the field. The fields used are:
 *
 *   exams.event_id                       a real competition event link
 *   exams.settings->>'assessment_kind'   'formative' | 'mock' | …
 *   exams.deleted_at                     archived (retained, not destroyed)
 *
 * Archived and Competition read the real columns, matching the server-side
 * predicates in `examBrowserQuery.ts` exactly. Two older JSON markers
 * (`settings->>'archived'`, `settings->>'abacus'`) are still honoured here as a
 * lenient fallback, because a row carrying them is genuinely an archived or
 * competition record and should not be shown as something else. They are not
 * used to build SQL: nothing in this codebase writes them, so a database-wide
 * predicate on them would be dead weight.
 *
 * The three live buckets are mutually exclusive and partition the set, so
 * their counts sum to "All examinations". That property is asserted in
 * `scripts/test-exam-taxonomy.mjs` and, against the real database shape, in
 * `docs/examination-browser-category-partition.sql`.
 *
 * A competition is NEVER also "regular" OR "an assessment": the event link wins.
 * That ordering is what stops the Abacus competitions being filed as ordinary
 * examinations — and what stops a competition paper that happens to carry
 * `assessment_kind` in its settings from appearing in two tabs at once.
 *
 * This ordering is mirrored in `categoryFilter()` in `examBrowserQuery.ts`. The
 * two are deliberately kept in step: `classifyExam` decides badges and
 * `categoryFilter` decides SQL, so a divergence between them would show a row
 * under one tab and label it as another. `scripts/test-exam-taxonomy.mjs`
 * asserts they agree.
 */

/** Filter value carried in the URL. Deliberately stable — these appear in links. */
export type ExamCategoryKey = "all" | "regular" | "competitions" | "assessments" | "archived";

export const EXAM_CATEGORY_KEYS: ExamCategoryKey[] = [
  "all",
  "regular",
  "competitions",
  "assessments",
  "archived",
];

export interface ExamCategoryMeta {
  key: ExamCategoryKey;
  label: string;
  /** Short line shown under the tab label / in the empty state. */
  hint: string;
}

export const EXAM_CATEGORIES: ExamCategoryMeta[] = [
  { key: "all", label: "All examinations", hint: "Everything in scope, including archived" },
  { key: "regular", label: "Regular", hint: "Ordinary subject examinations" },
  { key: "competitions", label: "Competitions", hint: "Multi-phase competition papers" },
  { key: "assessments", label: "Assessments", hint: "Formative, mock and classroom tests" },
  { key: "archived", label: "Archived", hint: "Retained with their student records" },
];

export function parseExamCategory(value: string | undefined | null): ExamCategoryKey {
  const normalised = (value ?? "").trim().toLowerCase();
  return (EXAM_CATEGORY_KEYS as string[]).includes(normalised) ? (normalised as ExamCategoryKey) : "all";
}

/**
 * True when a row is archived.
 *
 * `deleted_at` is the product's archive mechanism. The settings flag is honoured
 * too if an older row carries it, which keeps such a row out of the live
 * categories rather than misfiling it. Where it can disagree with SQL — a row
 * flagged only in settings — it does so in the direction of showing the user
 * "archived", never in the direction of silently mixing it into live results.
 */
export function isArchivedRow(row: {
  deleted_at?: string | null;
  settings?: Record<string, unknown> | null;
}): boolean {
  return Boolean(row.deleted_at) || row.settings?.archived === true;
}

/** True when a row belongs to a competition event, by link or by marker. */
export function isCompetitionRow(row: {
  event_id?: string | null;
  settings?: Record<string, unknown> | null;
}): boolean {
  if (row.event_id) return true;
  return row.settings?.abacus === true || row.settings?.abacus === "true";
}

/** True when the row's stored assessment kind marks it as a test/assessment. */
export function isAssessmentRow(row: { settings?: Record<string, unknown> | null }): boolean {
  const kind = row.settings?.assessment_kind;
  return kind === "formative" || kind === "mock";
}

/**
 * The bucket a row falls into. Archived is checked FIRST: an archived
 * competition belongs under "Archived", because that is where a user looks for
 * something they archived, regardless of what it was before.
 */
export function classifyExam(row: {
  event_id?: string | null;
  deleted_at?: string | null;
  settings?: Record<string, unknown> | null;
}): Exclude<ExamCategoryKey, "all"> {
  if (isArchivedRow(row)) return "archived";
  if (isCompetitionRow(row)) return "competitions";
  if (isAssessmentRow(row)) return "assessments";
  return "regular";
}

/**
 * The stored assessment kind, normalised.
 *
 * Kept here rather than beside the query builder because the badge renderer and
 * the classifier must agree on what counts as an assessment: if this returned a
 * value `isAssessmentRow` rejected, a row would be filed under Assessments and
 * then labelled something else.
 */
export function parseAssessmentKind(settings: unknown): "formative" | "mock" | null {
  const kind = (settings as Record<string, unknown> | null | undefined)?.assessment_kind;
  return kind === "formative" || kind === "mock" ? kind : null;
}

/** Human label for an assessment kind. */
export function assessmentKindLabel(kind: "formative" | "mock" | null | undefined): string | null {
  if (kind === "formative") return "Formative";
  if (kind === "mock") return "Mock";
  return null;
}
