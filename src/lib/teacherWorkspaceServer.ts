/**
 * Server loader for the teacher workspace.
 *
 * Kept out of `page.tsx` so the dashboard stays readable and so the query shape
 * is reviewable on its own. Two rules matter here:
 *
 *   1. **Everything is scoped to one organization.** The caller passes the
 *      active org id; every query carries `.eq("organization_id", org.id)` in
 *      addition to RLS. Neither alone is trusted.
 *   2. **Written-answer counts are counted, not listed.** The previous approach
 *      (see `dashboard/results/page.tsx`) downloaded every answer row of every
 *      attempt to count unmarked ones — 300 exams × N attempts. Here the
 *      unmarked answers are fetched as ids only, in bounded chunks, and folded
 *      into per-attempt counters.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  MARKABLE_QUESTION_TYPES,
  deriveWorkspace,
  type WorkspaceAttempt,
  type WorkspaceExam,
  type WorkspaceModel,
} from "@/lib/teacherWorkspace";

/** Bound on how many examinations the workspace reasons about. */
const MAX_EXAMS = 120;
const CHUNK = 50;

export interface WorkspaceLoadResult {
  model: WorkspaceModel;
  /** true when the aggregate query failed and the caller should say so. */
  degraded: boolean;
}

/**
 * Load the workspace for one organization.
 *
 * `exams` is restricted to the ones a teacher can act on: everything not
 * soft-deleted, newest first, capped. A closed paper from two years ago is not
 * today's work, and loading it would only slow the page down.
 */
export async function loadTeacherWorkspace(
  supabase: SupabaseClient,
  orgId: string,
  now: Date = new Date(),
): Promise<WorkspaceLoadResult> {
  const { data: rawExams, error } = await supabase
    .from("exams")
    .select(
      "id, title, status, created_at, starts_at, ends_at, grades_published_at, settings, class_id, classes(name), exam_attempts(id, status, submitted_at, score, max_score)",
    )
    .eq("organization_id", orgId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(MAX_EXAMS);

  if (error || !rawExams) {
    return { model: deriveWorkspace([], now), degraded: true };
  }

  type RawExam = Omit<WorkspaceExam, "attempts"> & {
    exam_attempts?: { id: string; status: string; submitted_at: string | null; score: number | null; max_score: number | null }[];
  };
  const exams = rawExams as unknown as RawExam[];

  const attemptIds = exams.flatMap((e) => (e.exam_attempts ?? []).map((a) => a.id));

  // Written answers only, ids only. `is_correct === null` is what "unmarked"
  // means for an open-ended answer (see `markAnswer`, which sets
  // `is_correct: points > 0` on save).
  const awaiting = new Map<string, number>();
  const marked = new Map<string, number>();
  if (attemptIds.length) {
    const slices: string[][] = [];
    for (let i = 0; i < attemptIds.length; i += CHUNK) {
      slices.push(attemptIds.slice(i, i + CHUNK));
    }
    const batchResults = await Promise.all(
      slices.map((slice) =>
        supabase
          .from("exam_answers")
          .select("attempt_id, is_correct, questions!inner(type)")
          .in("attempt_id", slice)
          .in("questions.type", [...MARKABLE_QUESTION_TYPES]),
      ),
    );
    for (const { data: answers, error: answersError } of batchResults) {
      // A failed answer query must not be read as "nothing to mark": that would
      // tell a teacher their queue is empty when it is not. Bail to degraded.
      if (answersError) return { model: deriveWorkspace([], now), degraded: true };
      for (const row of (answers ?? []) as unknown as { attempt_id: string; is_correct: boolean | null; questions: { type: string } | { type: string }[] | null }[]) {
        const q = Array.isArray(row.questions) ? row.questions[0] : row.questions;
        if (!q || !(MARKABLE_QUESTION_TYPES as readonly string[]).includes(q.type)) continue;
        if (row.is_correct === null) awaiting.set(row.attempt_id, (awaiting.get(row.attempt_id) ?? 0) + 1);
        else marked.set(row.attempt_id, (marked.get(row.attempt_id) ?? 0) + 1);
      }
    }
  }

  const model = deriveWorkspace(
    exams.map((exam) => ({
      ...exam,
      attempts: (exam.exam_attempts ?? []).map(
        (a): WorkspaceAttempt => ({
          id: a.id,
          status: a.status,
          submitted_at: a.submitted_at,
          score: a.score,
          max_score: a.max_score,
          writtenAwaitingMark: awaiting.get(a.id) ?? 0,
          writtenMarked: marked.get(a.id) ?? 0,
        }),
      ),
    })),
    now,
  );

  return { model, degraded: false };
}
