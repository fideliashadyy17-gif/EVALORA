import type { SupabaseClient } from "@supabase/supabase-js";
import { buildMarkingQueue, type MarkableScript, type MarkingQueue, type QueueInputAttempt } from "@/lib/markingQueue";

/**
 * Loads one examination's marking queue for the grading surface.
 *
 * Every query is filtered by the examination id, and the caller has already
 * verified that the examination belongs to the active organization — nothing
 * here is authorized by the shape of the query alone.
 *
 * Two things are deliberately bounded:
 *
 *   * attempts are capped at `MAX_ATTEMPTS`. A grading surface that tries to
 *     load 900 scripts at once is not a grading surface, it is a timeout.
 *   * answers are selected down to the two columns the queue needs beyond the
 *     answer itself. The full response payload is read per-script when the
 *     marker opens it, so the queue never pays for 900 essays up front.
 */

const MAX_ATTEMPTS = 400;

export interface GradingExam {
  id: string;
  title: string;
  status: string;
  quizId: string | null;
  subjectName: string | null;
  className: string | null;
  resultsPublished: boolean;
  resultsValidated: boolean;
}

export interface GradingContext {
  exam: GradingExam;
  queue: MarkingQueue;
  paperOrder: Map<string, number>;
  /** Set of question ids that this examination actually put on the paper. */
  paperQuestions: Set<string>;
  /** Question prompts for answers whose question row was not joined. */
  questionMeta: Map<string, { prompt: string; type: string; points: number }>;
  /** True when the attempt cap was reached, so the queue is not the whole exam. */
  truncated: boolean;
}

interface AttemptRow {
  id: string;
  status: string;
  submitted_at: string | null;
  started_at: string | null;
  exam_candidates: { full_name: string | null } | null;
  exam_answers:
    | {
        id: string;
        question_id: string;
        is_correct: boolean | null;
        points_awarded: number | null;
        marker_note: string | null;
        questions: { prompt: string; type: string; points: number } | null;
      }[]
    | null;
}

export async function loadGradingContext(
  supabase: SupabaseClient,
  organizationId: string,
  examId: string,
): Promise<GradingContext | null> {
  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id, title, status, quiz_id, settings, subject:subjects(name), class:classes(name)")
    .eq("id", examId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (examError || !exam) return null;

  const settings = (exam.settings ?? {}) as Record<string, unknown>;
  const subject = exam.subject as unknown as { name: string | null } | null;
  const klass = exam.class as unknown as { name: string | null } | null;

  const { data: attemptRows } = await supabase
    .from("exam_attempts")
    .select(
      "id, status, submitted_at, started_at, exam_candidates(full_name), exam_answers(id, question_id, is_correct, points_awarded, marker_note, questions(prompt, type, points))",
    )
    .eq("exam_id", examId)
    .order("started_at")
    .limit(MAX_ATTEMPTS);

  const rows = (attemptRows ?? []) as unknown as AttemptRow[];

  // Paper order. `quiz_questions` is the authored order of the paper; a question
  // that is absent from it (a detached question, a legacy paper) sorts last
  // rather than being dropped.
  const paperOrder = new Map<string, number>();
  const paperScore = new Map<string, number>();
  if (exam.quiz_id) {
    const { data: paperRows } = await supabase
      .from("quiz_questions")
      .select("question_id, points, position")
      .eq("quiz_id", exam.quiz_id);
    (paperRows ?? []).forEach((row, index) => {
      const position = typeof row.position === "number" ? row.position : index;
      paperOrder.set(String(row.question_id), position);
      if (row.points !== null && row.points !== undefined) paperScore.set(String(row.question_id), Number(row.points));
    });
  }

  const questionMeta = new Map<string, { prompt: string; type: string; points: number }>();
  const input: QueueInputAttempt[] = rows.map((row) => {
    const answers = (row.exam_answers ?? []).map((ans) => {
      const question = ans.questions as unknown as { prompt: string; type: string; points: number } | null;
      if (question) questionMeta.set(String(ans.question_id), question);
      return {
        id: String(ans.id),
        questionId: String(ans.question_id),
        questionType: question?.type ?? "",
        prompt: question?.prompt ?? "Question text unavailable",
        // The paper's points win over the question bank's: an examination may
        // weight a question differently from its bank value.
        maxPoints: Number(paperScore.get(String(ans.question_id)) ?? question?.points ?? 0),
        isCorrect: ans.is_correct === null || ans.is_correct === undefined ? null : Boolean(ans.is_correct),
        pointsAwarded: ans.points_awarded === null ? null : Number(ans.points_awarded),
        markerNote: ans.marker_note ?? null,
      };
    });
    return {
      id: String(row.id),
      status: String(row.status),
      submittedAt: row.submitted_at,
      startedAt: row.started_at,
      candidateName: row.exam_candidates?.full_name ?? null,
      answers,
      paperOrder,
    };
  });

  const queue = buildMarkingQueue(input);

  return {
    exam: {
      id: String(exam.id),
      title: String(exam.title),
      status: String(exam.status),
      quizId: exam.quiz_id ? String(exam.quiz_id) : null,
      subjectName: subject?.name ?? null,
      className: klass?.name ?? null,
      resultsPublished: settings.results_published === true,
      resultsValidated: settings.results_validated === true,
    },
    queue,
    paperOrder,
    paperQuestions: new Set(paperOrder.keys()),
    questionMeta,
    truncated: rows.length >= MAX_ATTEMPTS,
  };
}

export type { MarkableScript, MarkingQueue };
