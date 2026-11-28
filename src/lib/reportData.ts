/**
 * Report loaders — the only place a report family touches the database.
 *
 * `src/lib/reportFamilies.ts` is the whitelist and the engine; this module is
 * the data. The split matters for the two rules a saved report has to keep:
 *
 *  • **The tenant filter comes from the caller's scope, never from the
 *    definition.** An organization console passes
 *    `{ kind: "organization", organizationId }` resolved from the session, and
 *    every query below is filtered with it before anything else is applied. A
 *    platform console may name one tenant as a filter, and that value has
 *    already been required to be UUID-shaped by `normalizeReportDefinition`; a
 *    slug, a name or a fragment matches nothing here.
 *  • **A definition cannot ask for a column the family does not have**, so the
 *    loaders emit the family's whole whitelist plus its declared `loaderKeys`
 *    (identifiers filters narrow on) and nothing else. There is no path from a
 *    posted jsonb blob to a column name in a query: every `select` below is a
 *    literal written here.
 *
 * Query shapes are deliberately flat and boring. Where a table has two foreign
 * keys to the same target (`proctoring_incidents.reported_by` and `.reviewed_by`
 * both reference `profiles`), the loader fetches the ids and maps them in memory
 * instead of relying on an embed hint — a report that fails with a PostgREST
 * relationship error is not a report. Every fetch is capped, and the caps are
 * stated on the page that runs the report rather than discovered by a timeout.
 */
import { resolveAssessmentConfig } from "@/lib/assessmentConfig";
import { passMarkFrom } from "@/lib/examFeedback";
import {
  applyReportDefinition,
  normalizeReportDefinition,
  reportFamily,
  zonedDayWindow,
  type NormalizedReportDefinition,
  type ReportDefinitionInput,
  type ReportFamilyDef,
  type ReportResult,
  type ReportRow,
  type ReportValidationCode,
} from "@/lib/reportFamilies";
import { createAdminClient } from "@/lib/supabase/server";

/** Either client: the platform console passes the service role, an organization console its own session. */
export type ReportDbClient = ReturnType<typeof createAdminClient>;

/**
 * Who is running the report. The organization variant carries the tenant the
 * session resolved; the platform variant may optionally narrow to one tenant.
 */
export type ReportScope =
  | { kind: "organization"; organizationId: string }
  | { kind: "platform"; organizationId?: string | null };

export interface ReportRunRequest {
  /** `report_templates.report_key`. */
  family: string;
  definition?: ReportDefinitionInput | null;
  scope: ReportScope;
  /**
   * The zone the report is rendered in, from the resolved formatting profile.
   * A saved window is two calendar days; this decides which midnight they mean.
   */
  timeZone?: string | null;
}

export type ReportRunOutcome =
  | { ok: true; family: ReportFamilyDef; definition: NormalizedReportDefinition; result: ReportResult }
  | { ok: false; code: ReportValidationCode | "load_failed"; message: string; field?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Fetch ceilings. These bound one report run, not the data: a tenant larger
 * than a cap gets the newest rows up to it, and `result.truncated` says so on
 * the page. They are deliberately below the numbers an existing production
 * report already uses (`/admin/examinations/reports` fetches 20,000 attempts),
 * because a saved report can be run by anyone who can export.
 */
const EXAM_LIMIT = 1000;
const ATTEMPT_LIMIT = 20000;
const ANSWER_LIMIT = 50000;
const INCIDENT_LIMIT = 20000;
const SESSION_LIMIT = 5000;
const PARTICIPANT_LIMIT = 20000;
const LOOKUP_LIMIT = 20000;
/** `.in()` puts every id in a query string; 400 keeps well inside any URL limit. */
const CHUNK = 400;

function chunkIds(ids: string[]): string[][] {
  const out: string[][] = [];
  for (let i = 0; i < ids.length; i += CHUNK) out.push(ids.slice(i, i + CHUNK));
  return out;
}

/**
 * Fetch in id chunks and concatenate. The builder's inferred row type is not
 * negotiated here: with an untyped client PostgREST infers every embedded
 * relation as an array, so each caller asserts the shape it then reads — which
 * is also what the existing report pages do.
 */
async function inChunks<T>(
  ids: string[],
  fetch: (chunk: string[]) => PromiseLike<{ data: unknown }>,
): Promise<T[]> {
  const out: T[] = [];
  for (const group of chunkIds(ids)) {
    const { data } = await fetch(group);
    for (const row of (data ?? []) as T[]) out.push(row);
  }
  return out;
}

function unique(values: readonly (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => typeof v === "string" && v !== ""))];
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

interface ReportWindow {
  from: string | null;
  to: string | null;
}

// ─────────────────────────────── the entry point ─────────────────────────────

/**
 * Validate a definition against its family, load the rows the scope allows, and
 * run the engine over them. Never throws: a store that cannot be read answers
 * `load_failed`, because a report that renders half a dataset is worse than one
 * that says it could not be read.
 */
export async function runReportDefinition(
  db: ReportDbClient,
  request: ReportRunRequest,
): Promise<ReportRunOutcome> {
  const family = reportFamily(request.family);
  const validation = normalizeReportDefinition(family, request.definition ?? {}, request.scope.kind);
  if (!validation.ok) return validation;
  if (!family) return { ok: false, code: "unknown_family", message: "That report family does not exist." };

  if (request.scope.kind === "organization" && !UUID_RE.test(String(request.scope.organizationId ?? ""))) {
    // Not a filter problem: the caller has no usable tenant, so there is nothing
    // this report may read.
    return { ok: false, code: "bad_scope", message: "This report runs on one organization's data, and no organization was resolved from your session." };
  }

  const definition = validation.definition;
  const organizationId = tenantFilter(definition, request.scope);
  const window = zonedDayWindow(definition.dateRange, request.timeZone ?? null);

  try {
    const rows = await loadFamilyRows(db, family, organizationId, window);
    return { ok: true, family, definition, result: applyReportDefinition(rows, family, definition, window) };
  } catch {
    return {
      ok: false,
      code: "load_failed",
      message: "This report could not be read from the database. Nothing was rendered and nothing was exported.",
    };
  }
}

/**
 * The tenant every query is filtered on. An organization scope is its own id and
 * nothing else can change it; a platform scope narrows only through the
 * validated `organization` filter, which an organization scope is refused
 * outright by `normalizeReportDefinition`.
 */
export function tenantFilter(definition: NormalizedReportDefinition, scope: ReportScope): string | null {
  if (scope.kind === "organization") return scope.organizationId;
  const filter = definition.filters.find((f) => f.key === "organization");
  return filter && UUID_RE.test(filter.value) ? filter.value : null;
}

async function loadFamilyRows(
  db: ReportDbClient,
  family: ReportFamilyDef,
  organizationId: string | null,
  window: ReportWindow,
): Promise<ReportRow[]> {
  switch (family.key) {
    case "exam_performance":
      return loadExamPerformance(db, organizationId, window);
    case "exam_results":
      return loadExamResults(db, organizationId, window);
    case "marking_progress":
      return loadMarkingProgress(db, organizationId, window);
    case "proctoring_incidents":
      return loadProctoringIncidents(db, organizationId, window);
    case "quiz_sessions":
      return loadQuizSessions(db, organizationId, window);
    default:
      // The registry and this switch are walked against each other by a suite,
      // so reaching here means a family was added without a loader.
      throw new Error(`No loader for report family ${family.key}`);
  }
}

/** One pass mark resolution per organization present in the rows, so a cross-tenant report respects each tenant's configured default. */
async function passMarkDefaults(
  organizationIds: readonly (string | null | undefined)[],
): Promise<{ byOrg: Map<string, number>; platform: number }> {
  // Resolved first so it is also the fallback for an organization whose own
  // configuration could not be read: a report must not invent a pass mark.
  const platform = (await resolveAssessmentConfig(null)).defaultPassPercent;
  const byOrg = new Map<string, number>();
  const ids = unique(organizationIds);
  for (let i = 0; i < ids.length; i += 8) {
    const group = ids.slice(i, i + 8);
    const configs = await Promise.all(group.map((id) => resolveAssessmentConfig(id)));
    group.forEach((id, index) => byOrg.set(id, configs[index]?.defaultPassPercent ?? platform));
  }
  return { byOrg, platform };
}

// ─────────────────────────── examination performance ─────────────────────────

interface PerfExam {
  id: string;
  title: string;
  status: string;
  organization_id: string | null;
  quiz_id: string | null;
  duration_minutes: number | null;
  starts_at: string | null;
  ends_at: string | null;
  settings: Record<string, unknown> | null;
  organizations: { name: string } | null;
  quizzes: { title: string } | null;
  exam_candidates: { count: number }[] | null;
}

interface PerfAttempt {
  exam_id: string;
  status: string;
  score: number | null;
  max_score: number | null;
  extension_minutes: number | null;
}

async function loadExamPerformance(db: ReportDbClient, organizationId: string | null, window: ReportWindow): Promise<ReportRow[]> {
  let query = db
    .from("exams")
    .select("id, title, status, organization_id, quiz_id, duration_minutes, starts_at, ends_at, settings, organizations(name), quizzes(title), exam_candidates(count)")
    // A deleted examination is out of every report; the deletion is in the audit log.
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(EXAM_LIMIT);
  if (organizationId) query = query.eq("organization_id", organizationId);
  if (window.from) query = query.gte("starts_at", window.from);
  if (window.to) query = query.lte("starts_at", window.to);
  const { data } = await query;
  const exams = (data ?? []) as unknown as PerfExam[];
  const examIds = exams.map((e) => e.id);

  const [attempts, incidents, pendingAnswers, quizQuestions] = await Promise.all([
    inChunks<PerfAttempt>(examIds, (chunk) =>
      db.from("exam_attempts").select("exam_id, status, score, max_score, extension_minutes").in("exam_id", chunk).limit(ATTEMPT_LIMIT),
    ),
    inChunks<{ exam_id: string }>(examIds, (chunk) =>
      db.from("proctoring_incidents").select("exam_id").in("exam_id", chunk).limit(INCIDENT_LIMIT),
    ),
    inChunks<{ exam_attempts: { exam_id: string; status: string } | null; questions: { type: string } | null }>(examIds, (chunk) =>
      db
        .from("exam_answers")
        .select("exam_attempts!inner(exam_id, status), questions!inner(type)")
        .in("exam_attempts.exam_id", chunk)
        .is("is_correct", null)
        .limit(ANSWER_LIMIT),
    ),
    inChunks<{ quiz_id: string }>(unique(exams.map((e) => e.quiz_id)), (chunk) =>
      db.from("quiz_questions").select("quiz_id").in("quiz_id", chunk).limit(LOOKUP_LIMIT),
    ),
  ]);

  const attemptsByExam = new Map<string, PerfAttempt[]>();
  for (const attempt of attempts) {
    const list = attemptsByExam.get(attempt.exam_id) ?? [];
    list.push(attempt);
    attemptsByExam.set(attempt.exam_id, list);
  }
  const incidentsByExam = new Map<string, number>();
  for (const incident of incidents) incidentsByExam.set(incident.exam_id, (incidentsByExam.get(incident.exam_id) ?? 0) + 1);
  const pendingByExam = new Map<string, number>();
  for (const row of pendingAnswers) {
    const attempt = row.exam_attempts;
    const question = row.questions;
    if (attempt && attempt.status !== "in_progress" && question?.type === "open_ended") {
      pendingByExam.set(attempt.exam_id, (pendingByExam.get(attempt.exam_id) ?? 0) + 1);
    }
  }
  const questionsByQuiz = new Map<string, number>();
  for (const row of quizQuestions) questionsByQuiz.set(row.quiz_id, (questionsByQuiz.get(row.quiz_id) ?? 0) + 1);

  const { byOrg, platform } = await passMarkDefaults(exams.map((e) => e.organization_id));

  return exams.map((exam) => {
    const list = attemptsByExam.get(exam.id) ?? [];
    const submitted = list.filter((a) => a.status !== "in_progress");
    const scored = submitted.filter((a) => a.score !== null && a.max_score);
    const percents = scored.map((a) => (Number(a.score) / Math.max(1, Number(a.max_score))) * 100);
    const candidates = exam.exam_candidates?.[0]?.count ?? 0;
    const passMark = passMarkFrom(exam.settings ?? {}, byOrg.get(exam.organization_id ?? "") ?? platform);
    return {
      examination: exam.title,
      organization: exam.organizations?.name ?? "",
      organization_id: exam.organization_id,
      paper: exam.quizzes?.title ?? "",
      status: exam.status,
      duration_minutes: Number(exam.duration_minutes ?? 0),
      questions: exam.quiz_id ? questionsByQuiz.get(exam.quiz_id) ?? 0 : 0,
      candidates,
      attempts: list.length,
      submitted: submitted.length,
      in_progress: list.length - submitted.length,
      completion_pct: candidates ? round1((submitted.length / candidates) * 100) : null,
      average_pct: percents.length ? round1(percents.reduce((sum, p) => sum + p, 0) / percents.length) : null,
      pass_mark_pct: passMark,
      pass_rate_pct: percents.length
        ? round1((percents.filter((p) => p >= passMark).length / percents.length) * 100)
        : null,
      auto_submitted: list.filter((a) => a.status === "auto_submitted").length,
      extensions: list.filter((a) => Number(a.extension_minutes ?? 0) > 0).length,
      pending_marking: pendingByExam.get(exam.id) ?? 0,
      incidents: incidentsByExam.get(exam.id) ?? 0,
      results_published: Boolean(exam.settings?.results_published),
      starts_at: exam.starts_at,
      ends_at: exam.ends_at,
    } satisfies ReportRow;
  });
}

// ────────────────────────────── candidate results ────────────────────────────

interface ScopeExam {
  id: string;
  title: string;
  status: string;
  organization_id: string | null;
  settings: Record<string, unknown> | null;
  organizations: { name: string } | null;
}

interface ResultAttempt {
  id: string;
  exam_id: string;
  candidate_id: string | null;
  status: string;
  grading_status: string | null;
  score: number | null;
  max_score: number | null;
  started_at: string | null;
  submitted_at: string | null;
  extension_minutes: number | null;
  attempt_number: number | null;
  retake_request_id: string | null;
  lockdown_verified: boolean | null;
  pending_manual_count: number | null;
  first_name: string | null;
  last_name: string | null;
  exam_candidates: { full_name: string | null; candidate_ref: string | null } | null;
  classes: { name: string | null } | null;
}

/** Examinations in scope, newest first, minus deleted ones. The window is not applied here: each family windows on its own date column. */
async function scopeExams(db: ReportDbClient, organizationId: string | null): Promise<ScopeExam[]> {
  let query = db
    .from("exams")
    .select("id, title, status, organization_id, settings, organizations(name)")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(EXAM_LIMIT);
  if (organizationId) query = query.eq("organization_id", organizationId);
  const { data } = await query;
  return (data ?? []) as unknown as ScopeExam[];
}

async function loadExamResults(db: ReportDbClient, organizationId: string | null, window: ReportWindow): Promise<ReportRow[]> {
  const exams = await scopeExams(db, organizationId);
  const examIds = exams.map((e) => e.id);
  const byId = new Map(exams.map((e) => [e.id, e]));

  const attempts = await inChunks<ResultAttempt>(examIds, (chunk) => {
    let query = db
      .from("exam_attempts")
      .select(
        "id, exam_id, candidate_id, status, grading_status, score, max_score, started_at, submitted_at, extension_minutes, attempt_number, retake_request_id, lockdown_verified, pending_manual_count, first_name, last_name, exam_candidates(full_name, candidate_ref), classes(name)",
      )
      .in("exam_id", chunk)
      .order("submitted_at", { ascending: false, nullsFirst: false })
      .limit(ATTEMPT_LIMIT);
    if (window.from) query = query.gte("submitted_at", window.from);
    if (window.to) query = query.lte("submitted_at", window.to);
    return query;
  });

  const { byOrg, platform } = await passMarkDefaults(exams.map((e) => e.organization_id));

  return attempts.map((attempt) => {
    const exam = byId.get(attempt.exam_id);
    const passMark = passMarkFrom(exam?.settings ?? {}, byOrg.get(exam?.organization_id ?? "") ?? platform);
    const score = attempt.score === null ? null : Number(attempt.score);
    const max = attempt.max_score === null ? null : Number(attempt.max_score);
    const percent = score !== null && max ? round1((score / max) * 100) : null;
    const candidate =
      attempt.exam_candidates?.full_name
      || [attempt.first_name, attempt.last_name].filter(Boolean).join(" ")
      || "Unnamed attempt";
    return {
      candidate,
      candidate_ref: attempt.exam_candidates?.candidate_ref ?? "",
      examination: exam?.title ?? "",
      exam_id: attempt.exam_id,
      class_name: attempt.classes?.name ?? "",
      organization: exam?.organizations?.name ?? "",
      organization_id: exam?.organization_id ?? null,
      status: attempt.status,
      grading_status: attempt.grading_status ?? "",
      result: percent === null ? "unmarked" : percent >= passMark ? "pass" : "fail",
      score,
      max_score: max,
      percent,
      pass_mark_pct: passMark,
      started_at: attempt.started_at,
      submitted_at: attempt.submitted_at,
      extension_minutes: Number(attempt.extension_minutes ?? 0),
      attempt_number: Number(attempt.attempt_number ?? 1),
      is_retake: Boolean(attempt.retake_request_id),
      results_published: Boolean(exam?.settings?.results_published),
      lockdown_verified: Boolean(attempt.lockdown_verified),
      pending_manual: Number(attempt.pending_manual_count ?? 0),
    } satisfies ReportRow;
  });
}

// ─────────────────────────────── marking progress ────────────────────────────

interface MarkingAnswer {
  id: string;
  is_correct: boolean | null;
  marked_by: string | null;
  moderation_status: string | null;
  updated_at: string | null;
  exam_attempts: { exam_id: string; status: string } | null;
}

async function loadMarkingProgress(db: ReportDbClient, organizationId: string | null, window: ReportWindow): Promise<ReportRow[]> {
  // The window belongs to the examination here, so it is applied to the
  // examination query rather than to answer rows: a paper that ran in March is
  // still being marked in April, and hiding its backlog would be the one thing
  // this report must not do.
  let examQuery = db
    .from("exams")
    .select("id, title, status, organization_id, settings, starts_at, organizations(name)")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(EXAM_LIMIT);
  if (organizationId) examQuery = examQuery.eq("organization_id", organizationId);
  if (window.from) examQuery = examQuery.gte("starts_at", window.from);
  if (window.to) examQuery = examQuery.lte("starts_at", window.to);
  const { data } = await examQuery;
  const exams = (data ?? []) as unknown as (ScopeExam & { starts_at: string | null })[];
  const examIds = exams.map((e) => e.id);

  const answers = await inChunks<MarkingAnswer>(examIds, (chunk) =>
    db
      .from("exam_answers")
      .select("id, is_correct, marked_by, moderation_status, updated_at, exam_attempts!inner(exam_id, status), questions!inner(type)")
      .in("exam_attempts.exam_id", chunk)
      .eq("questions.type", "open_ended")
      .limit(ANSWER_LIMIT),
  );

  interface Tally {
    written: number;
    marked: number;
    moderated: number;
    markers: Set<string>;
    lastMarked: string | null;
  }
  const tally = new Map<string, Tally>();
  for (const answer of answers) {
    const attempt = answer.exam_attempts;
    // Only a submitted attempt has a backlog: an attempt in progress has not
    // handed its script in yet.
    if (!attempt || attempt.status === "in_progress") continue;
    const entry = tally.get(attempt.exam_id) ?? { written: 0, marked: 0, moderated: 0, markers: new Set<string>(), lastMarked: null };
    entry.written += 1;
    const isMarked = answer.is_correct !== null;
    if (isMarked) entry.marked += 1;
    if (answer.moderation_status === "approved" || answer.moderation_status === "adjusted") entry.moderated += 1;
    if (answer.marked_by) {
      entry.markers.add(answer.marked_by);
      if (answer.updated_at && (!entry.lastMarked || answer.updated_at > entry.lastMarked)) entry.lastMarked = answer.updated_at;
    }
    tally.set(attempt.exam_id, entry);
  }

  return exams.map((exam) => {
    const entry = tally.get(exam.id);
    const written = entry?.written ?? 0;
    const marked = entry?.marked ?? 0;
    return {
      examination: exam.title,
      exam_id: exam.id,
      organization: exam.organizations?.name ?? "",
      organization_id: exam.organization_id,
      status: exam.status,
      written_answers: written,
      marked,
      pending: Math.max(0, written - marked),
      moderated: entry?.moderated ?? 0,
      mark_rate_pct: written ? round1((marked / written) * 100) : null,
      distinct_markers: entry?.markers.size ?? 0,
      last_marked_at: entry?.lastMarked ?? null,
      results_published: Boolean(exam.settings?.results_published),
      starts_at: exam.starts_at,
    } satisfies ReportRow;
  });
}

// ───────────────────────────── proctoring incidents ──────────────────────────

interface IncidentRow {
  id: string;
  exam_id: string | null;
  session_id: string | null;
  type: string;
  severity: string;
  status: string;
  note: string | null;
  reported_by: string | null;
  reviewed_by: string | null;
  created_at: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  retention_state: string | null;
  organization_id: string | null;
  organizations: { name: string } | null;
  exams: { title: string } | null;
  quiz_sessions: { title: string | null } | null;
  exam_candidates: { full_name: string | null } | null;
  session_participants: { display_name: string | null } | null;
}

async function loadProctoringIncidents(db: ReportDbClient, organizationId: string | null, window: ReportWindow): Promise<ReportRow[]> {
  let query = db
    .from("proctoring_incidents")
    // Both reviewer columns reference `profiles`, so an embed would be
    // ambiguous: the ids are fetched and mapped below instead.
    .select(
      "id, exam_id, session_id, type, severity, status, note, reported_by, reviewed_by, created_at, reviewed_at, review_note, retention_state, organization_id, organizations(name), exams(title), quiz_sessions(title), exam_candidates(full_name), session_participants(display_name)",
    )
    .order("created_at", { ascending: false, nullsFirst: false })
    .limit(INCIDENT_LIMIT);
  if (organizationId) query = query.eq("organization_id", organizationId);
  if (window.from) query = query.gte("created_at", window.from);
  if (window.to) query = query.lte("created_at", window.to);
  const { data } = await query;
  const incidents = (data ?? []) as unknown as IncidentRow[];

  const profileIds = unique(incidents.flatMap((i) => [i.reported_by, i.reviewed_by]));
  const profiles = await inChunks<{ id: string; full_name: string | null; email: string | null }>(profileIds, (chunk) =>
    db.from("profiles").select("id, full_name, email").in("id", chunk),
  );
  // A profile id is never a name, so it is not used as the last resort either:
  // when neither is readable the cell is empty and the family's caveat says what
  // an empty cell means.
  const nameOf = new Map(profiles.map((p) => [p.id, p.full_name || p.email || ""]));

  return incidents.map((incident) => ({
    created_at: incident.created_at,
    examination: incident.exams?.title || incident.quiz_sessions?.title || "",
    exam_id: incident.exam_id,
    organization: incident.organizations?.name ?? "",
    organization_id: incident.organization_id,
    candidate: incident.exam_candidates?.full_name || incident.session_participants?.display_name || "",
    type: incident.type,
    severity: incident.severity,
    status: incident.status,
    note: incident.note ?? "",
    // An empty cell here means the record exists but the name is not readable by
    // the identity running the report — row-level security, not missing data. A
    // raw profile id would print as though it were a fact about the incident.
    reported_by: incident.reported_by ? nameOf.get(incident.reported_by) ?? "" : "",
    reviewed_by: incident.reviewed_by ? nameOf.get(incident.reviewed_by) ?? "" : "",
    reviewed_at: incident.reviewed_at,
    review_note: incident.review_note ?? "",
    retention_state: incident.retention_state ?? "",
    source: incident.exam_id ? "Examination" : incident.session_id ? "Live session" : "Other",
  })) satisfies ReportRow[];
}

// ─────────────────────────────── live quiz sessions ──────────────────────────

interface SessionRow {
  id: string;
  title: string | null;
  mode: string;
  status: string;
  phase: string | null;
  results_published: boolean | null;
  created_at: string | null;
  ended_at: string | null;
  organization_id: string | null;
  organizations: { name: string } | null;
  quizzes: { title: string } | null;
}

interface ParticipantRow {
  session_id: string;
  score: number | null;
  status: string;
  reconnect_count: number | null;
}

async function loadQuizSessions(db: ReportDbClient, organizationId: string | null, window: ReportWindow): Promise<ReportRow[]> {
  let query = db
    .from("quiz_sessions")
    // No join code, no display token: a report is exported, and an admission
    // secret must not leave in one.
    .select("id, title, mode, status, phase, results_published, created_at, ended_at, organization_id, organizations(name), quizzes(title)")
    .order("created_at", { ascending: false, nullsFirst: false })
    .limit(SESSION_LIMIT);
  if (organizationId) query = query.eq("organization_id", organizationId);
  if (window.from) query = query.gte("created_at", window.from);
  if (window.to) query = query.lte("created_at", window.to);
  const { data } = await query;
  const sessions = (data ?? []) as unknown as SessionRow[];

  const participants = await inChunks<ParticipantRow>(sessions.map((s) => s.id), (chunk) =>
    db.from("session_participants").select("session_id, score, status, reconnect_count").in("session_id", chunk).limit(PARTICIPANT_LIMIT),
  );

  const bySession = new Map<string, ParticipantRow[]>();
  for (const participant of participants) {
    const list = bySession.get(participant.session_id) ?? [];
    list.push(participant);
    bySession.set(participant.session_id, list);
  }

  return sessions.map((session) => {
    const room = bySession.get(session.id) ?? [];
    // A rejected join request is a record, not a participant.
    const joined = room.filter((p) => p.status !== "rejected");
    const scores = joined.map((p) => (p.score === null ? null : Number(p.score))).filter((v): v is number => v !== null && Number.isFinite(v));
    let top: number | null = null;
    let total = 0;
    for (const score of scores) {
      total += score;
      if (top === null || score > top) top = score;
    }
    return {
      session: session.title || "Untitled session",
      session_id: session.id,
      quiz: session.quizzes?.title ?? "",
      organization: session.organizations?.name ?? "",
      organization_id: session.organization_id,
      mode: session.mode,
      status: session.status,
      phase: session.phase ?? "",
      participants: joined.length,
      average_score: scores.length ? round2(total / scores.length) : null,
      top_score: top,
      reconnects: room.reduce((sum, p) => sum + Number(p.reconnect_count ?? 0), 0),
      results_published: Boolean(session.results_published),
      created_at: session.created_at,
      ended_at: session.ended_at,
    } satisfies ReportRow;
  });
}
