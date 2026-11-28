/**
 * Report families — the whitelist behind saved report definitions.
 *
 * Audit item 5.9 (`docs/PLATFORM_CONTROL_CENTER_AUDIT_2026-11-26.md`): report
 * definitions were hardcoded. `/admin/examinations/reports` computes eighteen
 * columns per examination and exports exactly those columns; the organization
 * report pages export a fixed candidate table. Nobody could keep the columns
 * they care about, add the filter they always apply, or group by class instead
 * of reading a register sorted somebody else's way.
 *
 * `report_templates` (table + RLS + `reports.templates.manage`) shipped in
 * Phase 2 with nothing reading it. This file is the code-defined half the table
 * was designed around: `report_key` names a family below, and the family fixes
 * what a saved `definition` may ask for.
 *
 * Three rules this module exists to enforce:
 *
 *  1. **A definition may only choose from its family's whitelist.** Fields,
 *     filters, grouping keys, aggregates and the sort column are each matched
 *     against the family; anything else is rejected with a named code, never
 *     quietly ignored. `definition` is jsonb written by a browser, so "drop what
 *     we do not recognise" would let the saved report and the report that runs
 *     disagree — and a silent difference in a report somebody signs is worse
 *     than a refusal.
 *  2. **The tenant filter is not part of a definition.** `normalizeDefinition`
 *     takes the caller's scope and rejects an `organization` filter under an
 *     organization scope (`scope_filter_forbidden`) instead of stripping it, so
 *     a posted definition cannot widen what a tenant sees. The scope reaches the
 *     data loader separately and is applied to the query itself.
 *  3. **No family exposes a credential.** Every family lists in `excluded` the
 *     columns it deliberately does not offer — join codes, access codes, invite
 *     tokens, guest key hashes — with the reason. A report is exported to a
 *     spreadsheet by whoever can export, so an admission secret must never be a
 *     selectable column, however useful it would be in one.
 *
 * Import-free on purpose, like `src/lib/notificationTemplates.ts`: several
 * suites in `scripts/` compile a single source file with a bare `tsc`, where an
 * `@/…` import does not resolve. The formatter this module formats with is
 * therefore described structurally rather than imported.
 */

// ─────────────────────────────── value domains ───────────────────────────────

/**
 * Each list below is the column's CHECK constraint domain, taken from the schema
 * rather than from whatever the live data happens to contain — a filter that
 * offers only values in use would silently stop matching the day a new one
 * appears, and one that offers values the column forbids would be a dead
 * control. Constraint names are cited so a schema change is traceable.
 */

/** `exams_status_check`. */
export const EXAM_STATUS_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "scheduled", label: "Scheduled" },
  { value: "open", label: "Open" },
  { value: "paused", label: "Paused" },
  { value: "closed", label: "Closed" },
] as const;

/** `exam_attempts_status_check`. */
export const ATTEMPT_STATUS_OPTIONS = [
  { value: "in_progress", label: "In progress" },
  { value: "submitted", label: "Submitted" },
  { value: "auto_submitted", label: "Auto-submitted at the deadline" },
  { value: "marked", label: "Marked" },
] as const;

/** `exam_attempts_grading_status_check`. */
export const ATTEMPT_GRADING_STATUS_OPTIONS = [
  { value: "not_started", label: "Not started" },
  { value: "grading", label: "Grading" },
  { value: "awaiting_manual_grading", label: "Awaiting manual grading" },
  { value: "graded", label: "Graded" },
  { value: "grading_failed", label: "Grading failed" },
] as const;

/** `proctoring_incidents_severity_check`. */
export const INCIDENT_SEVERITY_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
] as const;

/** `proctoring_incidents_status_check`. */
export const INCIDENT_STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "investigating", label: "Investigating" },
  { value: "valid", label: "Confirmed" },
  { value: "invalid", label: "Dismissed" },
] as const;

/** `proctoring_incidents_retention_state_check`. */
export const INCIDENT_RETENTION_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "anonymized", label: "Anonymized" },
] as const;

/** `quiz_sessions_mode_check`. */
export const SESSION_MODE_OPTIONS = [
  { value: "synchronized", label: "Synchronized" },
  { value: "self_paced", label: "Self-paced" },
] as const;

/** `quiz_sessions_status_check`. */
export const SESSION_STATUS_OPTIONS = [
  { value: "lobby", label: "Lobby" },
  { value: "live", label: "Live" },
  { value: "paused", label: "Paused" },
  { value: "ended", label: "Ended" },
] as const;

/**
 * The pass/fail verdict a results report shows. Computed in the loader from the
 * attempt's percentage against the pass mark that applies to that examination
 * (`passMarkFrom(exam.settings, resolveAssessmentConfig(org).defaultPassPercent)`),
 * so a report cannot disagree with the report page for the same paper.
 */
export const RESULT_VERDICT_OPTIONS = [
  { value: "pass", label: "Pass" },
  { value: "fail", label: "Fail" },
  { value: "unmarked", label: "Not yet marked" },
] as const;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CALENDAR_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A free-text filter value is compared in memory, never interpolated — but it is still bounded. */
export const REPORT_FILTER_TEXT_MAX = 120;
/** A select value with no declared domain (a tenant, an examination, a class name). */
export const REPORT_FILTER_VALUE_MAX = 160;
/** Grouping beyond three columns stops being a report and becomes a pivot table nobody reads. */
export const REPORT_GROUP_MAX = 3;

// ─────────────────────────────── shapes ──────────────────────────────────────

export type ReportFieldType = "text" | "number" | "percent" | "datetime" | "boolean";
export type ReportAggregateFn = "sum" | "avg" | "min" | "max";
export type ReportFilterKind = "select" | "text";

export interface ReportFieldDef {
  key: string;
  label: string;
  type: ReportFieldType;
  /** Rendered even when a definition omits it — the subject of a row. */
  always?: boolean;
  /** May be used as a grouping key. */
  groupable?: boolean;
  /** One line for the builder, where a label alone is ambiguous. */
  hint?: string;
}

export interface ReportFilterOption {
  value: string;
  label: string;
}

export interface ReportFilterDef {
  key: string;
  label: string;
  kind: ReportFilterKind;
  /** The field this filter reads. Must be in the family's whitelist. */
  field: string;
  /** Declared domain. Absent for values the surface offers from live data. */
  options?: readonly ReportFilterOption[];
  /** Value must be UUID-shaped — used for identifiers, never for names. */
  uuid?: boolean;
  /** Only the platform console may set this filter; an organization is always scoped by the caller. */
  platformOnly?: boolean;
}

export interface ReportExclusion {
  column: string;
  reason: string;
}

export interface ReportFamilyDef {
  key: string;
  label: string;
  /** What one row of this report is. */
  grain: string;
  description: string;
  /** Where the rows come from — the tables the loader reads, for the console's honesty line. */
  source: string;
  /**
   * `both` — an organization runs it on its own rows and the platform console
   * runs it across tenants. No family is platform-only: every report here is
   * about a tenant's own data, and the platform view is the same computation
   * with the tenant filter optional instead of forced.
   */
  scope: "both";
  fields: ReportFieldDef[];
  filters: ReportFilterDef[];
  defaultFields: string[];
  /** The datetime column a saved window applies to, or null when the family has none. */
  dateField: string | null;
  defaultSort: { field: string; direction: "asc" | "desc" } | null;
  /** Hard server-side cap on emitted rows. Not configurable by a definition. */
  rowCap: number;
  excluded: ReportExclusion[];
  /**
   * Row keys the loader supplies that are deliberately NOT columns: the
   * identifiers a filter narrows on (`organization_id`, `exam_id`) without
   * putting a raw uuid on a printed report. A suite walks these against the rows
   * a loader actually produces, so a filter cannot silently stop matching.
   */
  loaderKeys: string[];
  /**
   * What this report does not tell you, printed next to the table it produces.
   * A report is read as evidence, so its limits belong on the page rather than
   * in a docstring nobody opens.
   */
  caveats: string[];
}

/** One raw row as a family loader produces it, keyed by whitelist field key. */
export type ReportCellValue = string | number | boolean | null;
export type ReportRow = Record<string, ReportCellValue>;

/** What a browser posts / what `report_templates.definition` holds. */
export interface ReportDefinitionInput {
  fields?: unknown;
  filters?: unknown;
  groupBy?: unknown;
  aggregates?: unknown;
  sort?: unknown;
  dateRange?: unknown;
}

export interface NormalizedFilter {
  key: string;
  field: string;
  kind: ReportFilterKind;
  value: string;
}

export interface NormalizedAggregate {
  fn: ReportAggregateFn | "count";
  /** `"*"` for the row count. */
  field: string;
  /** Projected column key, e.g. `score_sum` or `row_count`. */
  key: string;
  label: string;
  type: ReportFieldType;
}

export interface NormalizedReportDefinition {
  fields: string[];
  filters: NormalizedFilter[];
  groupBy: string[];
  /** Always contains the row count when `groupBy` is non-empty. */
  aggregates: NormalizedAggregate[];
  sort: { field: string; direction: "asc" | "desc" } | null;
  /** Calendar days, zone-free. The runner turns them into instants. */
  dateRange: { from: string | null; to: string | null } | null;
}

export type ReportValidationCode =
  | "unknown_family"
  | "empty_fields"
  | "unknown_field"
  | "unknown_filter"
  | "scope_filter_forbidden"
  | "bad_filter_value"
  | "unknown_group"
  | "too_many_groups"
  | "unknown_aggregate"
  | "aggregate_not_numeric"
  | "aggregate_without_group"
  | "unknown_sort"
  | "bad_sort_direction"
  | "bad_date"
  | "no_date_field"
  | "bad_scope";

export type ReportDefinitionValidation =
  | { ok: true; definition: NormalizedReportDefinition }
  | { ok: false; code: ReportValidationCode; message: string; field?: string };

export interface ReportColumn {
  key: string;
  label: string;
  type: ReportFieldType;
  /** True for a column produced by grouping rather than read from a row. */
  aggregate?: boolean;
}

export interface ReportResult {
  columns: ReportColumn[];
  rows: ReportRow[];
  /** Rows the family loader produced before filtering. */
  loadedRows: number;
  /** Rows left after filters and the window. */
  matchedRows: number;
  grouped: boolean;
  truncated: boolean;
  sortedBy: { field: string; direction: "asc" | "desc" } | null;
}

/**
 * The part of the resolved formatting profile a report needs, described
 * structurally so this module stays import-free. `src/lib/formatting.ts`'s
 * bound `Formatter` satisfies it, which is how configured date, time and number
 * formats reach an exported report instead of a literal locale.
 */
export interface ReportFormatter {
  dateTime(value: string | number | Date | null | undefined): string;
  number(value: unknown, fractionDigits?: number): string;
  percent(value: unknown, fractionDigits?: number): string;
}

// ─────────────────────────────── the families ────────────────────────────────

/**
 * The admission secrets these tables actually hold, with the reason each is
 * refused. Shared by the families whose tables contain them, and asserted against
 * every loader's select string by `scripts/test-report-templates.mjs` — a report
 * is exported, so a column that admits somebody must not be in one.
 */
export const ADMISSION_SECRETS: ReportExclusion[] = [
  { column: "access_code", reason: "Admits a candidate to an examination; an exported spreadsheet would carry it off-platform." },
  { column: "access_code_hash", reason: "A hash of an admission secret is still a credential to brute-force offline." },
  { column: "access_token", reason: "Admits an attempt; the results link a candidate receives is derived from it." },
  { column: "invite_token", reason: "Accepting it creates an account. Existing links are shown on their own surfaces, behind their own permission." },
  { column: "guest_key_hash", reason: "A guest candidate's only credential." },
  { column: "join_code", reason: "Admits participants to a live room; a report reader must not be able to join it." },
];

export const REPORT_FAMILIES: readonly ReportFamilyDef[] = [
  {
    key: "exam_performance",
    label: "Examination performance",
    grain: "One row per examination",
    description:
      "Participation, performance, marking backlog and integrity per examination — the portfolio register the platform report already computes, with the columns, filters and grouping you choose.",
    source: "exams · exam_attempts · exam_answers · proctoring_incidents · quiz_questions",
    scope: "both",
    fields: [
      { key: "examination", label: "Examination", type: "text", always: true },
      { key: "organization", label: "Organization", type: "text", groupable: true },
      { key: "paper", label: "Question paper", type: "text" },
      { key: "status", label: "Status", type: "text", groupable: true },
      { key: "duration_minutes", label: "Duration (min)", type: "number" },
      { key: "questions", label: "Questions", type: "number" },
      { key: "candidates", label: "Candidates", type: "number" },
      { key: "attempts", label: "Attempts", type: "number" },
      { key: "submitted", label: "Submitted", type: "number" },
      { key: "in_progress", label: "In progress", type: "number" },
      { key: "completion_pct", label: "Completion", type: "percent", hint: "Submitted attempts as a share of candidates." },
      { key: "average_pct", label: "Average score", type: "percent" },
      { key: "pass_mark_pct", label: "Pass mark", type: "percent", hint: "The paper's own override, else the configured default for that organization." },
      { key: "pass_rate_pct", label: "Pass rate", type: "percent" },
      { key: "auto_submitted", label: "Auto-submitted", type: "number" },
      { key: "extensions", label: "Extensions granted", type: "number" },
      { key: "pending_marking", label: "Answers awaiting marking", type: "number" },
      { key: "incidents", label: "Proctoring incidents", type: "number" },
      { key: "results_published", label: "Results published", type: "boolean", groupable: true },
      { key: "starts_at", label: "Window opens", type: "datetime" },
      { key: "ends_at", label: "Window closes", type: "datetime" },
    ],
    filters: [
      { key: "status", label: "Examination status", kind: "select", field: "status", options: EXAM_STATUS_OPTIONS },
      { key: "organization", label: "Organization", kind: "select", field: "organization_id", uuid: true, platformOnly: true },
      { key: "search", label: "Examination title contains", kind: "text", field: "examination" },
    ],
    defaultFields: [
      "examination", "organization", "status", "candidates", "submitted", "completion_pct",
      "average_pct", "pass_rate_pct", "pending_marking", "incidents", "starts_at",
    ],
    dateField: "starts_at",
    defaultSort: { field: "starts_at", direction: "desc" },
    rowCap: 5000,
    excluded: ADMISSION_SECRETS,
    loaderKeys: ["organization_id"],
    caveats: [
      "Deleted examinations are excluded: a deletion is recorded in the audit log, not resurrected in an export.",
      "Percentages are computed over submitted attempts, so an examination nobody has sat yet shows no average and no pass rate.",
      "The pass mark is the paper's own override where it has one, otherwise the configured default for that examination's organization.",
    ],
  },
  {
    key: "exam_results",
    label: "Candidate results",
    grain: "One row per attempt",
    description:
      "Every attempt with its score, the pass mark that applied to it, its marking state and its integrity flags — the candidate register behind an examination report.",
    source: "exam_attempts · exams · exam_candidates · classes",
    scope: "both",
    fields: [
      { key: "candidate", label: "Candidate", type: "text", always: true },
      { key: "candidate_ref", label: "Reference", type: "text" },
      { key: "examination", label: "Examination", type: "text", groupable: true },
      { key: "class_name", label: "Class", type: "text", groupable: true },
      { key: "organization", label: "Organization", type: "text", groupable: true },
      { key: "status", label: "Attempt status", type: "text", groupable: true },
      { key: "grading_status", label: "Grading status", type: "text", groupable: true },
      { key: "result", label: "Result", type: "text", groupable: true, hint: "Pass or fail against the pass mark that applied to this paper; unmarked when no score exists yet." },
      { key: "score", label: "Score", type: "number" },
      { key: "max_score", label: "Maximum", type: "number" },
      { key: "percent", label: "Score", type: "percent" },
      { key: "pass_mark_pct", label: "Pass mark", type: "percent" },
      { key: "started_at", label: "Started", type: "datetime" },
      { key: "submitted_at", label: "Submitted", type: "datetime" },
      { key: "extension_minutes", label: "Extension (min)", type: "number" },
      { key: "attempt_number", label: "Attempt number", type: "number" },
      { key: "is_retake", label: "Retake", type: "boolean" },
      { key: "results_published", label: "Results published", type: "boolean" },
      { key: "lockdown_verified", label: "Secure browser verified", type: "boolean", groupable: true },
      { key: "pending_manual", label: "Answers awaiting marking", type: "number" },
    ],
    filters: [
      { key: "examination", label: "Examination", kind: "select", field: "exam_id", uuid: true },
      { key: "status", label: "Attempt status", kind: "select", field: "status", options: ATTEMPT_STATUS_OPTIONS },
      { key: "grading_status", label: "Grading status", kind: "select", field: "grading_status", options: ATTEMPT_GRADING_STATUS_OPTIONS },
      { key: "result", label: "Result", kind: "select", field: "result", options: RESULT_VERDICT_OPTIONS },
      { key: "class_name", label: "Class", kind: "select", field: "class_name" },
      { key: "organization", label: "Organization", kind: "select", field: "organization_id", uuid: true, platformOnly: true },
      { key: "search", label: "Candidate contains", kind: "text", field: "candidate" },
    ],
    defaultFields: [
      "candidate", "candidate_ref", "examination", "class_name", "status", "result",
      "score", "max_score", "percent", "submitted_at",
    ],
    dateField: "submitted_at",
    defaultSort: { field: "percent", direction: "desc" },
    rowCap: 10000,
    excluded: ADMISSION_SECRETS,
    loaderKeys: ["organization_id", "exam_id"],
    caveats: [
      "One row per attempt: a candidate who sat a retake appears once per attempt, and the retake column says which.",
      "Result is pass or fail against the pass mark that applied to that paper, and “not yet marked” while no score exists.",
      "The window filters on submission time, so an attempt still in progress has no submission and falls outside every window.",
      "Deleted examinations are excluded.",
    ],
  },
  {
    key: "marking_progress",
    label: "Marking progress",
    grain: "One row per examination",
    description:
      "Written answers against marks saved: what is left to mark, how much of it is moderated, how many correctors touched it and when the last mark landed.",
    source: "exams · exam_answers · exam_attempts · questions",
    scope: "both",
    fields: [
      { key: "examination", label: "Examination", type: "text", always: true },
      { key: "organization", label: "Organization", type: "text", groupable: true },
      { key: "status", label: "Status", type: "text", groupable: true },
      { key: "written_answers", label: "Written answers", type: "number", hint: "Open-ended answers on submitted attempts." },
      { key: "marked", label: "Marked", type: "number" },
      { key: "pending", label: "Awaiting marking", type: "number" },
      { key: "moderated", label: "Moderated", type: "number", hint: "Marks a second reviewer approved or adjusted." },
      { key: "mark_rate_pct", label: "Marked", type: "percent" },
      { key: "distinct_markers", label: "Correctors", type: "number" },
      { key: "last_marked_at", label: "Last mark saved", type: "datetime" },
      { key: "results_published", label: "Results published", type: "boolean", groupable: true },
      { key: "starts_at", label: "Window opens", type: "datetime" },
    ],
    filters: [
      { key: "status", label: "Examination status", kind: "select", field: "status", options: EXAM_STATUS_OPTIONS },
      { key: "organization", label: "Organization", kind: "select", field: "organization_id", uuid: true, platformOnly: true },
      { key: "search", label: "Examination title contains", kind: "text", field: "examination" },
    ],
    defaultFields: [
      "examination", "organization", "status", "written_answers", "marked", "pending",
      "mark_rate_pct", "distinct_markers", "last_marked_at",
    ],
    dateField: "starts_at",
    // The backlog first: a marking report is read to find what is left.
    defaultSort: { field: "pending", direction: "desc" },
    rowCap: 5000,
    excluded: ADMISSION_SECRETS,
    loaderKeys: ["organization_id", "exam_id"],
    caveats: [
      "Counts written (open-ended) answers on submitted attempts only — objective items mark themselves and are not a backlog.",
      "“Correctors” counts distinct reviewers who saved a mark, not everyone assigned to the paper.",
      "Deleted examinations are excluded.",
    ],
  },
  {
    key: "proctoring_incidents",
    label: "Proctoring incidents",
    grain: "One row per incident",
    description:
      "Integrity evidence as recorded: what happened, how severe it was rated, who reviewed it and what the retention state of the record is.",
    source: "proctoring_incidents · exams · quiz_sessions · exam_candidates · profiles",
    scope: "both",
    fields: [
      { key: "created_at", label: "Reported", type: "datetime", always: true },
      { key: "examination", label: "Examination or session", type: "text", groupable: true },
      { key: "organization", label: "Organization", type: "text", groupable: true },
      { key: "candidate", label: "Candidate", type: "text" },
      { key: "type", label: "Incident type", type: "text", groupable: true },
      { key: "severity", label: "Severity", type: "text", groupable: true },
      { key: "status", label: "Review status", type: "text", groupable: true },
      { key: "note", label: "Evidence note", type: "text", hint: "Free text recorded with the incident. Not in the default columns: it leaves the platform when a report is exported." },
      { key: "reported_by", label: "Reported by", type: "text" },
      { key: "reviewed_by", label: "Reviewed by", type: "text" },
      { key: "reviewed_at", label: "Reviewed", type: "datetime" },
      { key: "review_note", label: "Review note", type: "text" },
      { key: "retention_state", label: "Retention", type: "text", groupable: true },
      { key: "source", label: "Source", type: "text", groupable: true, hint: "Whether the incident was raised in an examination or a live quiz session." },
    ],
    filters: [
      { key: "severity", label: "Severity", kind: "select", field: "severity", options: INCIDENT_SEVERITY_OPTIONS },
      { key: "status", label: "Review status", kind: "select", field: "status", options: INCIDENT_STATUS_OPTIONS },
      { key: "retention_state", label: "Retention", kind: "select", field: "retention_state", options: INCIDENT_RETENTION_OPTIONS },
      // `type` has no CHECK constraint — twelve values live today, all
      // `integrity_*`. A contains-filter is honest about that; a select would
      // pretend the domain is closed and stop matching the day a new type lands.
      { key: "type", label: "Incident type contains", kind: "text", field: "type" },
      { key: "organization", label: "Organization", kind: "select", field: "organization_id", uuid: true, platformOnly: true },
      { key: "search", label: "Candidate contains", kind: "text", field: "candidate" },
    ],
    defaultFields: [
      "created_at", "examination", "candidate", "type", "severity", "status", "reviewed_by", "reviewed_at",
    ],
    dateField: "created_at",
    defaultSort: { field: "created_at", direction: "desc" },
    rowCap: 10000,
    excluded: ADMISSION_SECRETS,
    loaderKeys: ["organization_id", "exam_id"],
    caveats: [
      "Evidence and review notes are free text written by supervisors, and they leave the platform when a report is exported — they are not in the default columns.",
      "An incident raised in a live quiz session names the session; one raised in an examination names the examination.",
      "An anonymized record keeps its review history, and the retention column says so.",
      "A reviewer name is shown when your role may read it; an empty cell means the record exists but the name is not visible to you.",
    ],
  },
  {
    key: "quiz_sessions",
    label: "Live quiz sessions",
    grain: "One row per session",
    description:
      "Participation and scoring per live session: how many joined, how the room scored, how often devices dropped and whether results were published.",
    source: "quiz_sessions · quizzes · session_participants",
    scope: "both",
    fields: [
      { key: "session", label: "Session", type: "text", always: true },
      { key: "quiz", label: "Quiz", type: "text", groupable: true },
      { key: "organization", label: "Organization", type: "text", groupable: true },
      { key: "mode", label: "Mode", type: "text", groupable: true },
      { key: "status", label: "Status", type: "text", groupable: true },
      { key: "phase", label: "Phase", type: "text", groupable: true },
      { key: "participants", label: "Participants", type: "number" },
      { key: "average_score", label: "Average score", type: "number" },
      { key: "top_score", label: "Top score", type: "number" },
      { key: "reconnects", label: "Reconnections", type: "number", hint: "Dropped connections across the room — the number that says a session was fought for." },
      { key: "results_published", label: "Results published", type: "boolean", groupable: true },
      { key: "created_at", label: "Opened", type: "datetime" },
      { key: "ended_at", label: "Ended", type: "datetime" },
    ],
    filters: [
      { key: "mode", label: "Mode", kind: "select", field: "mode", options: SESSION_MODE_OPTIONS },
      { key: "status", label: "Session status", kind: "select", field: "status", options: SESSION_STATUS_OPTIONS },
      { key: "organization", label: "Organization", kind: "select", field: "organization_id", uuid: true, platformOnly: true },
      { key: "search", label: "Session title contains", kind: "text", field: "session" },
    ],
    defaultFields: [
      "session", "quiz", "mode", "status", "participants", "average_score", "top_score", "created_at",
    ],
    dateField: "created_at",
    defaultSort: { field: "created_at", direction: "desc" },
    rowCap: 5000,
    excluded: [
      ...ADMISSION_SECRETS,
      { column: "display_token_version", reason: "Presenter-screen plumbing, not a report column." },
      { column: "qualification_token_hash", reason: "A participant's qualification credential." },
    ],
    loaderKeys: ["organization_id", "session_id"],
    caveats: [
      "A session nobody joined reports zero participants and no scores.",
      "Reconnections are summed across the room: a high number says the session was fought for, not that a participant cheated.",
      "Join codes are never a column, so a report reader cannot enter a live room from a spreadsheet.",
    ],
  },
];

export const REPORT_FAMILY_KEYS: readonly string[] = REPORT_FAMILIES.map((f) => f.key);

export function reportFamily(key: unknown): ReportFamilyDef | null {
  const wanted = String(key ?? "").trim();
  return REPORT_FAMILIES.find((f) => f.key === wanted) ?? null;
}

export function reportField(family: ReportFamilyDef, key: string): ReportFieldDef | null {
  return family.fields.find((f) => f.key === key) ?? null;
}

/**
 * The columns no family may ever offer. Exported so a suite can walk the whole
 * registry and fail if a future family adds one of them — the rule is stated
 * once here rather than trusted to each author.
 */
export const REPORT_FORBIDDEN_FIELD_PATTERN =
  /(password|secret|token|api_key|access_token|access_code|join_code|key_hash|credential)/i;

// ─────────────────────────────── validation ──────────────────────────────────

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

function dedupe(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const key = v.trim();
    if (key && !seen.has(key)) {
      seen.add(key);
      out.push(key);
    }
  }
  return out;
}

const AGGREGATE_LABEL: Record<ReportAggregateFn, string> = {
  sum: "Total",
  avg: "Average",
  min: "Lowest",
  max: "Highest",
};

function fail(
  code: ReportValidationCode,
  message: string,
  field?: string,
): { ok: false; code: ReportValidationCode; message: string; field?: string } {
  return { ok: false, code, message, field };
}

/**
 * Turn what a browser posted (or what a saved row holds) into the only shape the
 * engine accepts. Nothing survives that is not on the family's whitelist, and
 * nothing that would widen the caller's scope is stripped silently — it is
 * refused with a code the console can name.
 *
 * `scope` is the caller's, resolved from the session upstream: an organization
 * console passes `"organization"`, the platform console `"platform"`.
 */
export function normalizeReportDefinition(
  family: ReportFamilyDef | null,
  input: ReportDefinitionInput | null | undefined,
  scope: "organization" | "platform",
): ReportDefinitionValidation {
  if (!family) return fail("unknown_family", "That report family does not exist.");
  const raw = input ?? {};

  // ── fields ──
  const requested = isStringArray(raw.fields) ? raw.fields : [];
  // A blank entry is not a column somebody chose — it is a form that posted an
  // empty value, and answering "unknown_field" for it would blame the reader.
  if (requested.some((key) => String(key).trim() === "")) {
    return fail("empty_fields", `Choose at least one column. Every ${family.label} report includes its subject.`);
  }
  const known = requested.filter((key) => reportField(family, key));
  for (const key of requested) {
    if (!reportField(family, key)) {
      return fail("unknown_field", `“${key}” is not a column of the ${family.label} report.`, key);
    }
  }
  // The subject of a row is always present, so a report can never emit a number
  // with nothing to attribute it to.
  const forced = family.fields.filter((f) => f.always).map((f) => f.key);
  const fields = dedupe([...forced, ...known]);
  if (!fields.length) {
    return fail("empty_fields", `Choose at least one column. Every ${family.label} report includes ${forced.join(", ") || "its subject"}.`);
  }

  // ── filters ──
  const filters: NormalizedFilter[] = [];
  const rawFilters = raw.filters && typeof raw.filters === "object" && !Array.isArray(raw.filters)
    ? (raw.filters as Record<string, unknown>)
    : {};
  for (const [key, value] of Object.entries(rawFilters)) {
    if (value === null || value === undefined || String(value).trim() === "") continue;
    const def = family.filters.find((f) => f.key === key);
    if (!def) return fail("unknown_filter", `“${key}” is not a filter of the ${family.label} report.`, key);
    if (def.platformOnly && scope !== "platform") {
      return fail(
        "scope_filter_forbidden",
        "This report runs on your own organization's data. The organization filter is set by your session, not by the report.",
        key,
      );
    }
    const text = String(value).trim();
    if (def.uuid && !UUID_PATTERN.test(text)) {
      return fail("bad_filter_value", `“${def.label}” must be one of the choices offered.`, key);
    }
    if (def.options && !def.options.some((o) => o.value === text)) {
      return fail("bad_filter_value", `“${text}” is not a value of ${def.label}.`, key);
    }
    const max = def.kind === "text" ? REPORT_FILTER_TEXT_MAX : REPORT_FILTER_VALUE_MAX;
    if (text.length > max) return fail("bad_filter_value", `“${def.label}” must be ${max} characters or fewer.`, key);
    filters.push({ key, field: def.field, kind: def.kind, value: text });
  }

  // ── window ──
  let dateRange: NormalizedReportDefinition["dateRange"] = null;
  const rawRange = raw.dateRange && typeof raw.dateRange === "object" ? (raw.dateRange as Record<string, unknown>) : null;
  const from = rawRange?.from === null || rawRange?.from === undefined || String(rawRange.from).trim() === "" ? null : String(rawRange.from).trim();
  const to = rawRange?.to === null || rawRange?.to === undefined || String(rawRange.to).trim() === "" ? null : String(rawRange.to).trim();
  if (from || to) {
    if (!family.dateField) {
      return fail("no_date_field", `The ${family.label} report has no date column to window on.`);
    }
    for (const [label, value] of [["From", from], ["To", to]] as const) {
      if (!value) continue;
      if (!CALENDAR_DAY.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
        return fail("bad_date", `${label} must be a calendar date (YYYY-MM-DD).`, value);
      }
    }
    if (from && to && Date.parse(`${from}T00:00:00Z`) > Date.parse(`${to}T00:00:00Z`)) {
      return fail("bad_date", "The window ends before it starts.");
    }
    dateRange = { from, to };
  }

  // ── grouping ──
  const requestedGroups = isStringArray(raw.groupBy) ? dedupe(raw.groupBy) : [];
  for (const key of requestedGroups) {
    const def = reportField(family, key);
    if (!def || !def.groupable) {
      return fail("unknown_group", `“${key}” cannot be grouped on in the ${family.label} report.`, key);
    }
  }
  if (requestedGroups.length > REPORT_GROUP_MAX) {
    return fail("too_many_groups", `Group on at most ${REPORT_GROUP_MAX} columns.`);
  }

  // ── aggregates ──
  const aggregates: NormalizedAggregate[] = [];
  const rawAggregates = Array.isArray(raw.aggregates) ? raw.aggregates : [];
  for (const entry of rawAggregates) {
    if (!entry || typeof entry !== "object") return fail("unknown_aggregate", "An aggregate needs a column and a function.");
    const fn = String((entry as Record<string, unknown>).fn ?? "").trim();
    const field = String((entry as Record<string, unknown>).field ?? "").trim();
    if (!requestedGroups.length) {
      return fail("aggregate_without_group", "Aggregates need a grouping: without one, every row is its own group.");
    }
    if (!["sum", "avg", "min", "max"].includes(fn)) {
      return fail("unknown_aggregate", `“${fn || "(no function)"}” is not one of sum, avg, min, max.`, field);
    }
    const def = reportField(family, field);
    if (!def) return fail("unknown_field", `“${field}” is not a column of the ${family.label} report.`, field);
    if (def.type !== "number" && def.type !== "percent") {
      return fail("aggregate_not_numeric", `${def.label} is ${def.type}, so it cannot be ${fn === "avg" ? "averaged" : fn === "sum" ? "totalled" : fn + "ed"}.`, field);
    }
    aggregates.push({
      fn: fn as ReportAggregateFn,
      field,
      key: `${field}_${fn}`,
      label: `${AGGREGATE_LABEL[fn as ReportAggregateFn]} of ${def.label}`,
      type: def.type,
    });
  }
  const uniqueAggregates: NormalizedAggregate[] = [];
  const seenAggregate = new Set<string>();
  for (const a of aggregates) {
    if (seenAggregate.has(a.key)) continue;
    seenAggregate.add(a.key);
    uniqueAggregates.push(a);
  }
  if (requestedGroups.length) {
    // A grouped report always says how many rows it collapsed, or a total with
    // no denominator reads as a fact about one row.
    uniqueAggregates.unshift({ fn: "count", field: "*", key: "row_count", label: "Rows", type: "number" });
  }

  // ── sort ──
  let sort: NormalizedReportDefinition["sort"] = null;
  const rawSort = raw.sort && typeof raw.sort === "object" ? (raw.sort as Record<string, unknown>) : null;
  const projectedKeys = requestedGroups.length
    ? [...requestedGroups, ...uniqueAggregates.map((a) => a.key)]
    : fields;
  if (rawSort?.field) {
    const field = String(rawSort.field).trim();
    const direction = String(rawSort.direction ?? "asc").trim().toLowerCase();
    if (!projectedKeys.includes(field)) {
      return fail("unknown_sort", `“${field}” is not a column of this report, so it cannot be sorted on.`, field);
    }
    if (direction !== "asc" && direction !== "desc") {
      return fail("bad_sort_direction", "Sort direction is ascending or descending.", direction);
    }
    sort = { field, direction: direction as "asc" | "desc" };
  }

  return { ok: true, definition: { fields, filters, groupBy: requestedGroups, aggregates: uniqueAggregates, sort, dateRange } };
}

// ─────────────────────────────── the window ──────────────────────────────────

/**
 * A saved window is two calendar days, because that is what a person means by
 * "November" — and a calendar day has no zone of its own. The rows are instants.
 * This converts one into the other in the zone the report is rendered with (the
 * tenant's configured `localization.default_timezone`, resolved by
 * `requestFormatter`), so "from 1 November" starts at midnight in Cotonou for a
 * Beninese institution and not at midnight in UTC, which would quietly drop the
 * first hour of every day.
 *
 * The offset is measured at the instant being converted and then re-measured
 * once at the corrected instant, which converges across a daylight-saving
 * boundary instead of landing an hour off on the two days a year it moves.
 */
export function zonedDayWindow(
  dateRange: { from: string | null; to: string | null } | null,
  timeZone?: string | null,
): { from: string | null; to: string | null } {
  if (!dateRange || (!dateRange.from && !dateRange.to)) return { from: null, to: null };
  const zone = String(timeZone ?? "").trim() || "UTC";
  return {
    from: dateRange.from ? dayBoundary(dateRange.from, "00:00:00", zone).toISOString() : null,
    // The end day is included whole: a report that says "to 30 November" and
    // omits everything after midnight on the 30th is not the report asked for.
    to: dateRange.to ? dayBoundary(dateRange.to, "23:59:59.999", zone).toISOString() : null,
  };
}

function dayBoundary(day: string, clock: string, timeZone: string): Date {
  const asUtc = new Date(`${day}T${clock}Z`);
  if (Number.isNaN(asUtc.getTime())) return asUtc;
  let guess = asUtc;
  for (let i = 0; i < 2; i += 1) {
    const offset = zoneOffsetMs(guess, timeZone);
    if (offset === null) return asUtc;
    guess = new Date(asUtc.getTime() - offset);
  }
  return guess;
}

/**
 * Milliseconds to add to a UTC instant to read as wall-clock in `timeZone`, or
 * null if the zone is unusable.
 *
 * This is zone arithmetic, not presentation: the parts are read back into
 * `Date.UTC` to measure an offset, and no reader ever sees them. The locale is
 * pinned to `en-US` for that reason — a numeric `2-digit` month in one language
 * and a spelled-out one in another would make the offset depend on the interface
 * language, which is the one thing a day boundary must not do. Every date, time
 * and number a reader DOES see is rendered by the caller's configured formatter
 * (`formatReportValue`, `reportCsvRows`), resolved through Phase 4's
 * `requestFormatter` — this module stays import-free so it can.
 */
function zoneOffsetMs(instant: Date, timeZone: string): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(instant);
    const at = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? NaN);
    const wall = Date.UTC(at("year"), at("month") - 1, at("day"), at("hour") % 24, at("minute"), at("second"));
    if (Number.isNaN(wall)) return null;
    return wall - Math.floor(instant.getTime() / 1000) * 1000;
  } catch {
    // An unresolvable zone must not silently move a window: fall back to UTC.
    return null;
  }
}

// ─────────────────────────────── the engine ──────────────────────────────────

function cellText(value: ReportCellValue | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "yes" : "no";
  return String(value);
}

function cellNumber(value: ReportCellValue | undefined): number | null {
  if (value === null || value === undefined || typeof value === "boolean") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function matchesFilters(row: ReportRow, filters: NormalizedFilter[]): boolean {
  for (const filter of filters) {
    // A filter may read a column the definition did not select: narrowing on
    // something you did not print is normal, and the loader supplies the whole
    // whitelist regardless of the projection.
    const value = row[filter.field];
    if (filter.kind === "text") {
      if (!cellText(value).toLowerCase().includes(filter.value.toLowerCase())) return false;
    } else if (cellText(value) !== filter.value) {
      return false;
    }
  }
  return true;
}

function insideWindow(row: ReportRow, dateField: string | null, window: { from: string | null; to: string | null }): boolean {
  if (!dateField || (!window.from && !window.to)) return true;
  const value = row[dateField];
  if (value === null || value === undefined || value === "") return false;
  const instant = Date.parse(String(value));
  if (Number.isNaN(instant)) return false;
  if (window.from && instant < Date.parse(window.from)) return false;
  if (window.to && instant > Date.parse(window.to)) return false;
  return true;
}

function compareValues(a: ReportCellValue | undefined, b: ReportCellValue | undefined, type: ReportFieldType): number {
  const aNull = a === null || a === undefined || a === "";
  const bNull = b === null || b === undefined || b === "";
  // Nulls sort last in both directions: a report sorted oldest-first must not
  // open with a page of blanks.
  if (aNull && bNull) return 0;
  if (aNull) return 1;
  if (bNull) return -1;
  if (type === "number" || type === "percent") {
    const an = Number(a);
    const bn = Number(b);
    return an === bn ? 0 : an < bn ? -1 : 1;
  }
  if (type === "datetime") {
    const at = Date.parse(String(a));
    const bt = Date.parse(String(b));
    if (Number.isNaN(at) && Number.isNaN(bt)) return 0;
    if (Number.isNaN(at)) return 1;
    if (Number.isNaN(bt)) return -1;
    return at === bt ? 0 : at < bt ? -1 : 1;
  }
  if (type === "boolean") return Number(Boolean(a)) === Number(Boolean(b)) ? 0 : Number(Boolean(a)) < Number(Boolean(b)) ? -1 : 1;
  const as = cellText(a).toLowerCase();
  const bs = cellText(b).toLowerCase();
  return as === bs ? 0 : as < bs ? -1 : 1;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Run a validated definition over the rows a family loader produced.
 *
 * Pure and total: it never throws on data, it never reads a configuration, and
 * the only thing it can refuse to do is emit fewer rows than the family's cap.
 * The window arrives as UTC instants — `zonedDayWindow` did the zone arithmetic,
 * because the engine has no business knowing which timezone a tenant configured.
 */
export function applyReportDefinition(
  rows: readonly ReportRow[],
  family: ReportFamilyDef,
  definition: NormalizedReportDefinition,
  window: { from: string | null; to: string | null } = { from: null, to: null },
): ReportResult {
  const matched = rows.filter(
    (row) => matchesFilters(row, definition.filters) && insideWindow(row, family.dateField, window),
  );

  const grouped = definition.groupBy.length > 0;
  let columns: ReportColumn[];
  let output: ReportRow[];

  if (grouped) {
    columns = [
      ...definition.groupBy.map((key) => {
        const def = reportField(family, key);
        return { key, label: def?.label ?? key, type: def?.type ?? "text" };
      }),
      ...definition.aggregates.map((a) => ({ key: a.key, label: a.label, type: a.type, aggregate: true })),
    ];

    const groups = new Map<string, ReportRow[]>();
    for (const row of matched) {
      const key = definition.groupBy.map((field) => cellText(row[field])).join("\u0000");
      const list = groups.get(key);
      if (list) list.push(row);
      else groups.set(key, [row]);
    }

    output = [...groups.entries()].map(([, group]) => {
      const first: ReportRow = group[0] ?? {};
      const out: ReportRow = {};
      for (const field of definition.groupBy) out[field] = first[field] ?? null;
      for (const aggregate of definition.aggregates) {
        if (aggregate.fn === "count") {
          out[aggregate.key] = group.length;
          continue;
        }
        const values = group.map((row) => cellNumber(row[aggregate.field])).filter((v): v is number => v !== null);
        if (!values.length) {
          out[aggregate.key] = null;
          continue;
        }
        let total = 0;
        let low = values[0] as number;
        let high = values[0] as number;
        for (const v of values) {
          total += v;
          if (v < low) low = v;
          if (v > high) high = v;
        }
        if (aggregate.fn === "sum") out[aggregate.key] = round2(total);
        if (aggregate.fn === "min") out[aggregate.key] = round2(low);
        if (aggregate.fn === "max") out[aggregate.key] = round2(high);
        if (aggregate.fn === "avg") out[aggregate.key] = round2(total / values.length);
      }
      return out;
    });
  } else {
    columns = definition.fields.map((key) => {
      const def = reportField(family, key);
      return { key, label: def?.label ?? key, type: def?.type ?? "text" };
    });
    output = matched.map((row) => {
      const out: ReportRow = {};
      for (const key of definition.fields) out[key] = row[key] ?? null;
      return out;
    });
  }

  const sortBy = definition.sort
    ?? (family.defaultSort && columns.some((c) => c.key === family.defaultSort?.field) ? family.defaultSort : null);
  if (sortBy) {
    const type = columns.find((c) => c.key === sortBy.field)?.type ?? "text";
    const factor = sortBy.direction === "desc" ? -1 : 1;
    // Nulls last in BOTH directions. Reversing the comparator would put them
    // first when sorting descending, and the highest scores would then arrive
    // after a page of blanks — the one ordering a reader would take for a bug.
    output = [...output].sort((a, b) => {
      const left = a[sortBy.field];
      const right = b[sortBy.field];
      const leftEmpty = left === null || left === undefined || left === "";
      const rightEmpty = right === null || right === undefined || right === "";
      if (leftEmpty && rightEmpty) return 0;
      if (leftEmpty) return 1;
      if (rightEmpty) return -1;
      return compareValues(left, right, type) * factor;
    });
  }

  const truncated = output.length > family.rowCap;
  return {
    columns,
    rows: truncated ? output.slice(0, family.rowCap) : output,
    loadedRows: rows.length,
    matchedRows: matched.length,
    grouped,
    truncated,
    sortedBy: sortBy,
  };
}

// ─────────────────────────────── presentation ────────────────────────────────

/**
 * Render one cell with the resolved formatting profile. Dates and amounts come
 * out in the tenant's configured format, which is the whole point of routing a
 * report through Phase 4's resolver instead of `toLocale*` literals.
 */
export function formatReportValue(
  value: ReportCellValue | undefined,
  type: ReportFieldType,
  fmt: ReportFormatter,
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (type === "datetime") return fmt.dateTime(String(value));
  if (type === "number") return fmt.number(value);
  if (type === "percent") return fmt.percent(value);
  if (type === "boolean") return value ? "Yes" : "No";
  return cellText(value);
}

/**
 * A CSV-ready grid: the header row plus one row per report row, formatted with
 * the same profile the screen used, so the spreadsheet and the page cannot
 * disagree about what a date or a percentage looked like. Hand the result to
 * `toCsv` from `@/lib/utils`.
 */
export function reportCsvRows(
  result: ReportResult,
  fmt: ReportFormatter,
): (string | number)[][] {
  return [
    result.columns.map((c) => c.label),
    ...result.rows.map((row) =>
      result.columns.map((c) => {
        const value = row[c.key];
        if (value === null || value === undefined) return "";
        // Numbers stay numbers in the export: a formatted "1 234,5" pastes into
        // Excel as text and cannot be totalled, which is the first thing anyone
        // does to a report.
        if ((c.type === "number" || c.type === "percent") && typeof value === "number") return value;
        return formatReportValue(value, c.type, fmt);
      }),
    ),
  ];
}

/**
 * One human line per part of a saved definition, for the template list — so a
 * reader can tell two saved reports apart without running either.
 */
export function describeReportDefinition(
  family: ReportFamilyDef,
  definition: NormalizedReportDefinition,
): string[] {
  const lines: string[] = [];
  lines.push(
    definition.groupBy.length
      ? `Grouped by ${definition.groupBy.map((key) => reportField(family, key)?.label ?? key).join(", ")} · ${definition.aggregates.map((a) => a.label).join(", ")}`
      : `${definition.fields.length} of ${family.fields.length} columns`,
  );
  for (const filter of definition.filters) {
    const def = family.filters.find((f) => f.key === filter.key);
    const label = def?.options?.find((o) => o.value === filter.value)?.label ?? filter.value;
    lines.push(`${def?.label ?? filter.key}: ${filter.kind === "text" ? `contains “${label}”` : label}`);
  }
  const range = definition.dateRange;
  if (range && (range.from || range.to)) {
    const fieldLabel = family.dateField ? reportField(family, family.dateField)?.label ?? family.dateField : "date";
    lines.push(`${fieldLabel}: ${range.from ?? "…"} → ${range.to ?? "…"}`);
  }
  const sort = definition.sort ?? family.defaultSort;
  if (sort) {
    const label = definition.groupBy.length
      ? definition.aggregates.find((a) => a.key === sort.field)?.label ?? reportField(family, sort.field)?.label ?? sort.field
      : reportField(family, sort.field)?.label ?? sort.field;
    lines.push(`Sorted by ${label} (${sort.direction === "desc" ? "highest first" : "lowest first"})`);
  }
  return lines;
}
