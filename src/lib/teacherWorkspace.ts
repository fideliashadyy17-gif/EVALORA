/**
 * The teacher's daily workspace — what actually needs a teacher today.
 *
 * The Phase 1B audit measured the dashboard against what a teacher has to do
 * on a Monday morning and found it answered none of it. It showed five running
 * totals (Quizzes, Questions, Examinations, Live sessions, Team members), two
 * "recent" lists and a plan card. None of those tell a teacher *what to do*:
 * a total of 1738 questions is not a task, and "31 examinations" does not say
 * that eleven of them closed a week ago with 92 written answers still unmarked.
 *
 * This module is the derivation layer for the replacement. It is pure — no
 * server, no database, no React — so the same numbers drive the dashboard, the
 * test suite and (later) any export, and so a claim about "work waiting" can be
 * asserted without a browser.
 *
 * Design rules, in priority order:
 *
 *   1. Every row is actionable. An item either names work that a teacher must
 *      do, or it is not on the list. There is no "total questions" here.
 *   2. Nothing is invented. Each item is derived from columns that exist
 *      (`exams.status`, `exams.starts_at`/`ends_at`, `exam_attempts.status`,
 *      `exam_answers.is_correct`, `exams.grades_published_at`).
 *   3. Absence of work is stated, not padded. An empty queue says so.
 *   4. Ordering is by urgency, not by recency: a paper that closed with
 *      unmarked scripts outranks one that was created yesterday.
 */

import { deriveManagementStatus, type ManagementStatus } from "./resultsManagement.ts";

/** One examination as the dashboard needs it, already scoped to one class. */
export interface WorkspaceExam {
  id: string;
  title: string;
  status: string;
  /** Row creation time (ISO). */
  created_at: string;
  /** Scheduled window; both may be null on an assessment with no window. */
  starts_at?: string | null;
  ends_at?: string | null;
  /** Set once results are published to candidates. */
  grades_published_at?: string | null;
  settings?: Record<string, unknown> | null;
  class_id?: string | null;
  /** Joined class, for the row subtitle. */
  classes?: { name: string } | null;
  attempts?: WorkspaceAttempt[];
}

export interface WorkspaceAttempt {
  id: string;
  /** `in_progress` | `submitted` | `auto_submitted` | `marked` */
  status: string;
  submitted_at?: string | null;
  score?: number | null;
  max_score?: number | null;
  /** Written answers of this attempt: is_correct === null means unmarked. */
  writtenAwaitingMark?: number;
  writtenMarked?: number;
}

/**
 * The question types a human must mark.
 *
 * `open_ended` is marked from scratch. `assess_parts` earns typed-part credit
 * automatically but still lands in the exam page's marking queue for a marker
 * to inspect the construction and moderate — see `exams/[id]/page.tsx`, where
 * `answersOf` includes both types. Counting only `open_ended` (as the Results
 * page does) understates the real queue, so this module names both.
 */
export const MARKABLE_QUESTION_TYPES = ["open_ended", "assess_parts"] as const;

export type WorkspaceKind = "mark" | "publish" | "monitor" | "close" | "scheduled" | "draft";

export interface WorkspaceItem {
  examId: string;
  title: string;
  className: string | null;
  kind: WorkspaceKind;
  /** Short sentence stating the work, with the count already in it. */
  headline: string;
  /** Why it matters / what happens next. Never a restatement of the headline. */
  detail: string;
  /** How many units of work (answers to mark, submissions to publish...). */
  count: number;
  /** Higher sorts first. */
  urgency: number;
  statusKey: ManagementStatus["key"];
  statusLabel: string;
  /** Where the teacher acts. Always a route that exists. */
  href: string;
}

export interface WorkspaceSummary {
  /** Written answers awaiting a corrector, across every open paper. */
  awaitingMarking: number;
  /** Papers with at least one unmarked written answer. */
  papersAwaitingMarking: number;
  /** Submissions received but not yet published to candidates. */
  awaitingPublication: number;
  /** Attempts currently being sat. */
  liveAttempts: number;
  /** Papers open right now. */
  openPapers: number;
  /** Papers closed/ended with work still outstanding. */
  closedWithWork: number;
  /** Drafts never opened to candidates. */
  drafts: number;
}

export interface WorkspaceModel {
  summary: WorkspaceSummary;
  /** Actionable items, most urgent first. */
  queue: WorkspaceItem[];
  /** Papers running now, for the "live" strip. */
  live: WorkspaceItem[];
  /** Assessments whose window opens later, soonest first. */
  upcoming: WorkspaceItem[];
  /** Human sentence for the queue; used as the empty state too. */
  queueSentence: string;
}

/** An attempt counts as submitted once it is no longer being sat. */
const isSubmitted = (a: WorkspaceAttempt) => a.status !== "in_progress";

export function deriveWorkspace(exams: WorkspaceExam[], now: Date = new Date()): WorkspaceModel {
  const items: WorkspaceItem[] = [];
  const liveItems: WorkspaceItem[] = [];
  const upcomingItems: WorkspaceItem[] = [];

  const summary: WorkspaceSummary = {
    awaitingMarking: 0,
    papersAwaitingMarking: 0,
    awaitingPublication: 0,
    liveAttempts: 0,
    openPapers: 0,
    closedWithWork: 0,
    drafts: 0,
  };

  for (const exam of exams) {
    const attempts = exam.attempts ?? [];
    const submitted = attempts.filter(isSubmitted);
    const live = attempts.filter((a) => a.status === "in_progress");
    const awaitingMarking = attempts.reduce((n, a) => n + (a.writtenAwaitingMark ?? 0), 0);
    const marked = attempts.reduce((n, a) => n + (a.writtenMarked ?? 0), 0);
    const missingScores = submitted.filter((a) => a.score == null).length;
    const settings = (exam.settings ?? {}) as Record<string, unknown>;
    const examStatus = deriveManagementStatus({
      examStatus: exam.status,
      attemptCount: attempts.length,
      submittedCount: submitted.length,
      awaitingMarking,
      markedCount: marked,
      missingScores,
      resultsValidated: settings.results_validated === true,
      resultsPublished: settings.results_published === true,
    });

    const className = exam.classes?.name ?? null;
    const base = {
      examId: exam.id,
      title: exam.title,
      className,
      statusKey: examStatus.key,
      statusLabel: examStatus.label,
      href: `/dashboard/exams/${exam.id}`,
    };

    summary.awaitingMarking += awaitingMarking;
    summary.liveAttempts += live.length;
    if (exam.status === "open") summary.openPapers += 1;
    if (exam.status === "draft") summary.drafts += 1;

    const published = exam.grades_published_at != null || settings.results_published === true;

    // ── 1. Unmarked written answers: the only work that blocks a result ─────
    if (awaitingMarking > 0) {
      summary.papersAwaitingMarking += 1;
      const plural = awaitingMarking === 1;
      items.push({
        ...base,
        kind: "mark",
        headline: `${awaitingMarking} written answer${plural ? "" : "s"} to mark`,
        detail: plural
          ? "One script is waiting for a corrector. The paper's results cannot be validated until it is marked."
          : `${awaitingMarking} scripts across ${submitted.length} submission${submitted.length === 1 ? "" : "s"}. Objective questions marked themselves; these need a person.`,
        count: awaitingMarking,
        // Marking is what unblocks publication, so it outranks everything that
        // is merely "waiting for the clock".
        urgency: 100 + Math.min(awaitingMarking, 60),
        ...base,
      });
      if (exam.status === "closed" || exam.status === "paused") summary.closedWithWork += 1;
    } else if (submitted.length > 0 && !published && exam.status !== "open") {
      // ── 2. Marking finished, candidates see nothing yet ──────────────────
      // One row for this, not two: an earlier draft of this module ALSO had a
      // "closed with results still with you" branch below, and a closed paper
      // that was fully marked produced both rows. A duplicated task on a
      // dashboard is worse than no task — it teaches the reader to distrust the
      // list.
      summary.awaitingPublication += 1;
      const closed = exam.status === "closed";
      items.push({
        ...base,
        kind: "publish",
        headline: closed ? "Closed, results still unpublished" : "Ready to validate and publish",
        // "All 1 submission are marked" is the kind of sentence that makes a
        // dashboard feel machine-written. Singular and plural read differently.
        detail:
          submitted.length === 1
            ? "The single submission is marked. Validate, then publish so the candidate can see their result."
            : `All ${submitted.length} submissions are marked. Validate, then publish so candidates can see their results.`,
        count: submitted.length,
        urgency: (closed ? 85 : 80) + Math.min(submitted.length, 15),
      });
    }

    // ── 3. Papers running right now ────────────────────────────────────────
    if (exam.status === "open") {
      const item: WorkspaceItem = {
        ...base,
        kind: "monitor",
        headline: live.length
          ? `${live.length} candidate${live.length === 1 ? "" : "s"} sitting now`
          : "Open, no candidate has started",
        detail:
          examinationWindowSentence(exam, now) ??
          (live.length ? "Monitoring shows who is connected and who has dropped." : "The link is live. Nobody has joined yet."),
        count: live.length,
        urgency: 60 + Math.min(live.length, 20),
      };
      liveItems.push(item);
    }

    // ── 3. Scheduled for later ─────────────────────────────────────────────
    const start = exam.starts_at ? new Date(exam.starts_at) : null;
    if (start && start.getTime() > now.getTime() && exam.status !== "open" && exam.status !== "closed") {
      upcomingItems.push({
        ...base,
        kind: "scheduled",
        headline: "Scheduled",
        detail: examinationWindowSentence(exam, now) ?? "Opens later.",
        count: 0,
        urgency: -start.getTime(),
      });
    }

    // ── 4. Draft with no candidates yet is NOT urgent; it is a reminder ────
    if (exam.status === "draft" && attempts.length === 0) {
      items.push({
        ...base,
        kind: "draft",
        headline: "Draft, never opened",
        detail: "No candidate has been added. Add candidates and open it when the class is ready.",
        count: 0,
        urgency: 10,
      });
    }
  }

  items.sort(byUrgency);
  upcomingItems.sort((a, b) => a.urgency - b.urgency);

  const queueSentence =
    items.length === 0
      ? summary.liveAttempts > 0
        ? "Nothing to mark. Candidates are sitting — monitoring is on the left."
        : "Nothing needs you today. Create an assessment or open the question bank to get ahead."
      : `${summary.awaitingMarking} written answer${summary.awaitingMarking === 1 ? "" : "s"} across ${summary.papersAwaitingMarking} paper${summary.papersAwaitingMarking === 1 ? "" : "s"} need marking, and ${summary.awaitingPublication} paper${summary.awaitingPublication === 1 ? "" : "s"} can be published.`;

  return { summary, queue: items, live: liveItems, upcoming: upcomingItems, queueSentence };
}

function byUrgency(a: WorkspaceItem, b: WorkspaceItem) {
  return b.urgency - a.urgency;
}

/**
 * "Closed 3 days ago", "Closes in 25 minutes", "Opens in 2 days".
 *
 * Deliberately coarse: a teacher reading a dashboard does not need seconds, and
 * a minute-accurate countdown on a page that re-renders on navigation is a lie
 * the moment it paints. Both directions are stated in the direction they point.
 *
 * The first version of this function reused a "past" formatter for future
 * dates and produced "Closes 2 days ago ahead" — caught by
 * `test-teacher-workspace.mjs`. Direction is now explicit.
 */
export function examinationWindowSentence(
  exam: Pick<WorkspaceExam, "starts_at" | "ends_at">,
  now: Date = new Date(),
): string | null {
  const end = exam.ends_at ? new Date(exam.ends_at) : null;
  const start = exam.starts_at ? new Date(exam.starts_at) : null;
  const nowMs = now.getTime();

  if (end) {
    const diff = end.getTime() - nowMs;
    // An exam whose window has closed reports the past; one that is still
    // running reports the time remaining. Same field, opposite tense.
    if (diff <= 0) return `Closed ${span(-diff)} ago`;
    return `Closes in ${span(diff)}`;
  }
  if (start) {
    const diff = start.getTime() - nowMs;
    if (diff <= 0) return "Window open";
    return `Opens in ${span(diff)}`;
  }
  return null;
}

/** "25 minutes", "3 hours", "2 days" — the coarsest unit that still reads true. */
function span(ms: number): string {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${Math.max(1, minutes)} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"}`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"}`;
}
