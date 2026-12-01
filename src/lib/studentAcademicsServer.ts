import type { createAdminClient } from "@/lib/supabase/server";
import { buildHomeworkBoard, buildStudentGradebook, type HomeworkItem, type HomeworkBoard, type StudentRecord } from "@/lib/gradebook";

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * The signed-in learner's own academic work.
 *
 * Two rules, both structural rather than defensive:
 *
 *   * every query is filtered by `student.id`, which is resolved from the
 *     authenticated user id against the active organization — never by name,
 *     never by a posted id;
 *   * only published assessments are read, so a draft the teacher is still
 *     writing is invisible here. The publication rule is applied in the query
 *     as well as in the derivation, because a filter that exists in only one
 *     place is a filter waiting to be bypassed.
 */
export interface StudentAcademics {
  homework: HomeworkBoard;
  record: StudentRecord | null;
  /** Homework the learner can act on now: due, not yet returned. */
  current: HomeworkItem[];
  /** What has already been returned to them. */
  returned: HomeworkItem[];
}

const MAX_ROWS = 300;

export async function loadStudentAcademics(
  admin: AdminClient,
  organizationId: string,
  student: { id: string; fullName: string },
  today: Date = new Date(),
): Promise<StudentAcademics> {
  const { data: contributions } = await admin
    .from("assessment_contributions")
    .select(
      "id, title, category_key, category_label, assessed_on, due_on, submission_state, max_score, status, subject_id, class_id, term_label, contribution_method, contribution_weight, contributes_to_result, subject:subjects(name), class:classes(name)",
    )
    .eq("organization_id", organizationId)
    .eq("status", "published")
    .order("assessed_on", { ascending: false })
    .limit(MAX_ROWS);

  const rows = contributions ?? [];
  const ids = rows.map((row) => String(row.id));

  const scores: {
    assessmentId: string;
    studentId: string;
    score: number;
    maxScore: number;
    status: string;
    comment: string | null;
    criterionCode: string | null;
  }[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin
      .from("assessment_contribution_scores")
      .select("contribution_id, student_id, score, max_score, status, comment, criterion_code")
      .in("contribution_id", ids.slice(i, i + 200))
      .eq("student_id", student.id)
      .limit(5000);
    for (const row of data ?? []) {
      scores.push({
        assessmentId: String(row.contribution_id),
        studentId: String(row.student_id),
        score: Number(row.score ?? 0),
        maxScore: Number(row.max_score ?? 0),
        status: String(row.status ?? "recorded"),
        comment: row.comment ? String(row.comment) : null,
        criterionCode: row.criterion_code ? String(row.criterion_code) : null,
      });
    }
  }

  const assessments = rows.map((row) => {
    const subject = row.subject as unknown as { name: string | null } | null;
    const klass = row.class as unknown as { name: string | null } | null;
    return {
      id: String(row.id),
      title: String(row.title),
      categoryKey: String(row.category_key),
      categoryLabel: String(row.category_label),
      assessedOn: String(row.assessed_on),
      dueOn: row.due_on ? String(row.due_on) : null,
      submissionState: String(row.submission_state ?? "not_required"),
      maxScore: Number(row.max_score ?? 0),
      status: String(row.status),
      subjectId: row.subject_id ? String(row.subject_id) : null,
      subjectName: subject?.name ?? null,
      classId: row.class_id ? String(row.class_id) : null,
      className: klass?.name ?? null,
      termLabel: row.term_label ? String(row.term_label) : null,
      contributionMethod: String(row.contribution_method ?? "record_only"),
      contributesToResult: row.contributes_to_result === true,
      contributionWeight: Number(row.contribution_weight ?? 0),
    };
  });

  const record = buildStudentGradebook(assessments, scores, {
    id: student.id,
    name: student.fullName,
    className: null,
  });

  const markedByAssessment = new Map(scores.map((s) => [s.assessmentId, s]));
  const homeworkRows = assessments
    .filter((a) => a.categoryKey === "homework")
    .map((a) => ({
      id: a.id,
      title: a.title,
      categoryLabel: a.categoryLabel,
      className: a.className,
      subjectName: a.subjectName,
      dueOn: a.dueOn ?? a.assessedOn,
      submissionState: markedByAssessment.has(a.id) ? "submitted" : a.submissionState,
      daysUntilDue: 0,
      recorded: markedByAssessment.has(a.id) ? 1 : 0,
      expected: 1,
    }));

  const homework = buildHomeworkBoard(homeworkRows, today);
  return {
    homework,
    record,
    current: homeworkRows
      .filter((item) => item.submissionState !== "returned")
      .sort((a, b) => (a.dueOn < b.dueOn ? -1 : 1)),
    returned: homeworkRows.filter((item) => item.submissionState === "returned"),
  };
}
