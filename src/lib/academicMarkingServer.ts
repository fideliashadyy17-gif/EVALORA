import type { SupabaseClient } from "@supabase/supabase-js";
import { buildMarkingQueue, queueSummary, type MarkingQueue } from "@/lib/markingQueue";

/**
 * The marking queues behind the academic workspace, per class and per assessment.
 *
 * This is a read-only index, not a second marking path: it counts what
 * `buildMarkingQueue` — the same function the dedicated grading route uses —
 * already says is owed, and every link it produces goes to that route. Nothing
 * here awards a mark, and no queue is rebuilt from a different definition of
 * "unmarked", because two definitions would drift apart and a script would go
 * missing between them.
 */
export interface ClassQueueSummary {
  classId: string;
  className: string;
  examCount: number;
  awaiting: number;
  /** The first script owed, so the teacher can go straight there. */
  firstHref: string | null;
  firstExamTitle: string | null;
}

interface ExamRow {
  id: string;
  title: string;
  class_id: string | null;
  class: { name: string | null } | null;
}

export async function loadClassQueueSummary(
  supabase: SupabaseClient,
  organizationId: string,
  classIds: readonly string[],
): Promise<Map<string, ClassQueueSummary>> {
  const summary = new Map<string, ClassQueueSummary>();
  if (classIds.length === 0) return summary;

  const { data: exams } = await supabase
    .from("exams")
    .select("id, title, class_id, class:classes(name)")
    .eq("organization_id", organizationId)
    .in("class_id", classIds)
    .in("status", ["open", "closed", "paused"])
    .limit(200);

  const rows = (exams ?? []) as unknown as ExamRow[];
  if (rows.length === 0) return summary;

  const { data: attempts } = await supabase
    .from("exam_attempts")
    .select("id, exam_id, status, submitted_at, started_at, exam_answers(question_id, is_correct, points_awarded, questions(type))")
    .in(
      "exam_id",
      rows.map((row) => row.id),
    )
    .in("status", ["submitted", "auto_submitted"])
    .limit(2000);

  const byExam = new Map<string, unknown[]>();
  for (const attempt of (attempts ?? []) as unknown as {
    id: string;
    exam_id: string;
    status: string;
    submitted_at: string | null;
    started_at: string | null;
    exam_answers: { question_id: string; is_correct: boolean | null; points_awarded: number | null; questions: { type: string } | null }[] | null;
  }[]) {
    const answers = (attempt.exam_answers ?? []).map((ans) => ({
      id: `${attempt.id}:${ans.question_id}`,
      questionId: String(ans.question_id),
      questionType: ans.questions?.type ?? "",
      prompt: "",
      maxPoints: 0,
      isCorrect: ans.is_correct === null || ans.is_correct === undefined ? null : Boolean(ans.is_correct),
      pointsAwarded: ans.points_awarded === null ? null : Number(ans.points_awarded),
      markerNote: null,
    }));
    const list = byExam.get(attempt.exam_id) ?? [];
    list.push({
      id: attempt.id,
      status: attempt.status,
      submittedAt: attempt.submitted_at,
      startedAt: attempt.started_at,
      candidateName: null,
      answers,
    });
    byExam.set(attempt.exam_id, list);
  }

  for (const row of rows) {
    const input = (byExam.get(row.id) ?? []) as Parameters<typeof buildMarkingQueue>[0];
    const queue: MarkingQueue = buildMarkingQueue(input);
    const owed = queue.scripts.filter((script) => script.unmarkedCount > 0);
    if (owed.length === 0) continue;
    const classId = row.class_id ? String(row.class_id) : null;
    if (!classId) continue;
    const existing = summary.get(classId);
    const first = owed[0];
    const next: ClassQueueSummary = {
      classId,
      className: row.class?.name ?? existing?.className ?? "Class",
      examCount: (existing?.examCount ?? 0) + 1,
      awaiting: (existing?.awaiting ?? 0) + owed.length,
      firstHref: existing?.firstHref ?? `/dashboard/exams/${row.id}/grade/${first.attemptId}`,
      firstExamTitle: existing?.firstExamTitle ?? row.title,
    };
    summary.set(classId, next);
  }

  return summary;
}

/** One line a teacher can act on: "12 scripts awaiting marking in 3 examinations." */
export function queueLine(summary: ClassQueueSummary | undefined): string | null {
  if (!summary || summary.awaiting === 0) return null;
  return `${summary.awaiting} script${summary.awaiting === 1 ? "" : "s"} awaiting marking in ${summary.examCount} examination${
    summary.examCount === 1 ? "" : "s"
  }`;
}

export { queueSummary };
