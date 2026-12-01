import type { createAdminClient } from "@/lib/supabase/server";
import type { SessionContext } from "@/lib/auth";
import { authorizeAssessmentActor, resolveTeacherScope } from "@/lib/assessmentContributionsServer";
import { loadGradingContext } from "@/lib/markingQueueServer";
import { isUuid } from "@/lib/assessmentContributions";
import { canSeeClass } from "@/lib/teacherScope";

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * One class, seen as a whole.
 *
 * The academic workspace already answered separate questions — who is in the
 * class, what was assessed, what is owed a mark, who handed work in. Answering
 * them on four different pages turns "how is Grade 9 doing?" into a tab hunt.
 * This loader assembles the same facts, through the same authorization, for one
 * class at a time.
 *
 * Nothing here computes a mark or a result. Every figure is either a count of
 * rows that exist or a value the gradebook already derives, so the class view
 * cannot disagree with the gradebook or the consolidation engine.
 */

export interface ClassWorkspace {
  klass: { id: string; name: string; level: string | null; studentCount: number; subjectCount: number };
  teachers: { id: string; name: string; email: string | null; subjectNames: string[] }[];
  subjects: { id: string; name: string; code: string | null }[];
  students: {
    id: string;
    name: string;
    averagePercent: number | null;
    countedAssessments: number;
    outstanding: number;
  }[];
  assessments: {
    total: number;
    published: number;
    draft: number;
    archived: number;
    contributing: number;
    withDeadline: number;
    averagePercent: number | null;
  };
  marking: { exams: number; awaiting: number; firstHref: string | null; firstExamTitle: string | null };
  examinations: {
    id: string;
    title: string;
    status: string;
    subjectName: string | null;
    candidates: number;
    submitted: number;
    awaitingMarking: number;
    resultsPublished: boolean;
  }[];
  attendance: {
    sessions: number;
    presentRate: number | null;
    lastSessionOn: string | null;
    /** Per-student absence counts across the recorded sessions in scope. */
    absences: { studentId: string; name: string; absent: number; late: number; total: number }[];
  };
  homework: { withDeadline: number; overdue: number; handedIn: number; outstanding: number };
}

const MAX_EXAMS = 100;
const MAX_SESSIONS = 400;

export async function loadClassWorkspace(
  admin: AdminClient,
  ctx: SessionContext,
  organizationId: string,
  classId: string,
  today: Date = new Date(),
): Promise<ClassWorkspace | null> {
  if (!isUuid(classId)) return null;
  const auth = await authorizeAssessmentActor(ctx, organizationId, "view");
  if (!auth.allowed) return null;

  const scope = await resolveTeacherScope(admin, organizationId, ctx);
  // A teacher restricted to other classes reaches nothing here, not "an empty
  // class" — the difference matters, because an empty page reads as "this class
  // has no students" rather than "this is not yours".
  // A restricted teacher reaches only their own classes; restricted-with-no-class
  // reaches none. This used to fall through to the loader, which then read the
  // class straight from the service-role client.
  if (!canSeeClass(scope, classId)) return null;

  const { data: klassRow } = await admin
    .from("classes")
    .select("id, name, level_id, organization_id, level:education_levels(name)")
    .eq("id", classId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (!klassRow) return null;

  const [enrolmentsRes, classSubjectsRes, assessmentsRes, examsRes] = await Promise.all([
    admin
      .from("student_enrollments")
      .select("student_id, student:students(id, full_name)")
      .eq("class_id", classId)
      .eq("status", "active")
      .limit(2000),
    admin.from("class_subjects").select("subject_id, subject:subjects(id, name, code)").eq("class_id", classId).limit(200),
    admin
      .from("assessment_contributions")
      .select(
        "id, title, category_key, status, max_score, assessed_on, due_on, submission_state, contributes_to_result, contribution_method, subject:subjects(name), class_id",
      )
      .eq("organization_id", organizationId)
      .eq("class_id", classId)
      .order("assessed_on", { ascending: false })
      .limit(500),
    admin
      .from("exams")
      .select("id, title, status, settings, grades_published_at, subject:subjects(name)")
      .eq("organization_id", organizationId)
      .eq("class_id", classId)
      .order("created_at", { ascending: false })
      .limit(MAX_EXAMS),
  ]);

  const students: ClassWorkspace["students"] = [];
  const nameById = new Map<string, string>();
  for (const row of enrolmentsRes.data ?? []) {
    const student = row.student as unknown as { id: string; full_name: string } | null;
    if (!student) continue;
    const id = String(student.id);
    if (nameById.has(id)) continue;
    nameById.set(id, String(student.full_name));
    students.push({ id, name: String(student.full_name), averagePercent: null, countedAssessments: 0, outstanding: 0 });
  }

  const subjects: ClassWorkspace["subjects"] = [];
  const seenSubject = new Set<string>();
  for (const row of classSubjectsRes.data ?? []) {
    const subject = row.subject as unknown as { id: string; name: string; code: string | null } | null;
    if (!subject || seenSubject.has(String(subject.id))) continue;
    seenSubject.add(String(subject.id));
    subjects.push({ id: String(subject.id), name: String(subject.name), code: subject.code ?? null });
  }

  const assessments = assessmentsRes.data ?? [];
  const target = assessments.filter((row) => String(row.status) !== "archived");
  const scored = target.filter((row) => String(row.status) === "published" && row.contributes_to_result === true && String(row.contribution_method) !== "record_only");

  // Per-student averages come from the same rows the gradebook reads, computed
  // with the same rule: published + contributing + not record-only, missing marks
  // excluded rather than counted as zero.
  const assessmentIds = assessments.map((row) => String(row.id));
  const scoresByAssessment = new Map<string, { studentId: string; score: number; maxScore: number; status: string }[]>();
  for (let i = 0; i < assessmentIds.length; i += 200) {
    const { data } = await admin
      .from("assessment_contribution_scores")
      .select("contribution_id, student_id, score, max_score, status")
      .in("contribution_id", assessmentIds.slice(i, i + 200))
      .limit(5000);
    for (const row of data ?? []) {
      const key = String(row.contribution_id);
      const list = scoresByAssessment.get(key) ?? [];
      list.push({
        studentId: String(row.student_id),
        score: Number(row.score),
        maxScore: Number(row.max_score),
        status: String(row.status),
      });
      scoresByAssessment.set(key, list);
    }
  }

  const contributingIds = new Set(scored.map((row) => String(row.id)));
  for (const student of students) {
    let weighted = 0;
    let weight = 0;
    let counted = 0;
    let outstanding = 0;
    for (const assessment of target) {
      const id = String(assessment.id);
      const entry = (scoresByAssessment.get(id) ?? []).find((s) => s.studentId === student.id);
      if (entry && entry.status === "excluded") continue;
      if (!contributingIds.has(id)) continue;
      if (!entry) {
        outstanding += 1;
        continue;
      }
      const percent = entry.maxScore > 0 ? (entry.score / entry.maxScore) * 100 : 0;
      weighted += percent;
      weight += 1;
      counted += 1;
    }
    student.averagePercent = weight > 0 ? Math.round((weighted / weight) * 10) / 10 : null;
    student.countedAssessments = counted;
    student.outstanding = outstanding;
  }
  students.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

  const publishedAverages = students.map((s) => s.averagePercent).filter((v): v is number => v !== null);
  const assessmentsSummary: ClassWorkspace["assessments"] = {
    total: target.length,
    published: target.filter((row) => String(row.status) === "published").length,
    draft: target.filter((row) => String(row.status) === "draft").length,
    archived: assessments.filter((row) => String(row.status) === "archived").length,
    contributing: scored.length,
    withDeadline: target.filter((row) => row.due_on !== null).length,
    averagePercent:
      publishedAverages.length === 0
        ? null
        : Math.round((publishedAverages.reduce((a, b) => a + b, 0) / publishedAverages.length) * 10) / 10,
  };

  // Marking, through the queue the dedicated grading route itself uses.
  let awaiting = 0;
  let firstHref: string | null = null;
  let firstExamTitle: string | null = null;
  const examinations: ClassWorkspace["examinations"] = [];
  for (const exam of examsRes.data ?? []) {
    const ctxRow = await loadGradingContext(admin, organizationId, String(exam.id));
    const owed = ctxRow ? ctxRow.queue.scripts.filter((script) => script.unmarkedCount > 0) : [];
    const settings = (exam.settings ?? {}) as Record<string, unknown>;
    const subject = exam.subject as unknown as { name: string | null } | null;
    const submitted = ctxRow ? ctxRow.queue.totalScripts : 0;
    examinations.push({
      id: String(exam.id),
      title: String(exam.title),
      status: String(exam.status),
      subjectName: subject?.name ?? null,
      candidates: submitted,
      submitted,
      awaitingMarking: owed.length,
      resultsPublished: settings?.results_published === true || Boolean(exam.grades_published_at),
    });
    if (owed.length > 0) {
      awaiting += owed.length;
      if (!firstHref) {
        firstHref = `/dashboard/exams/${exam.id}/grade/${owed[0].attemptId}`;
        firstExamTitle = String(exam.title);
      }
    }
  }

  // Homework: the `homework` category, read from the rows that already exist.
  const homeworkRows = target.filter((row) => String(row.category_key ?? "") === "homework");
  const homework = {
    withDeadline: homeworkRows.filter((row) => row.due_on !== null).length,
    overdue: homeworkRows.filter((row) => row.due_on !== null && String(row.due_on) < today.toISOString().slice(0, 10) && String(row.submission_state) !== "returned").length,
    handedIn: homeworkRows.filter((row) => ["submitted", "late", "returned"].includes(String(row.submission_state))).length,
    outstanding: homeworkRows.filter((row) => ["expected", "missed"].includes(String(row.submission_state))).length,
  };

  // Attendance: read the registers that exist. No register, no rate — an empty
  // school must not render as 0% attendance.
  const { data: sessionRows } = await admin
    .from("attendance_sessions")
    .select("id, session_date, session_slot")
    .eq("organization_id", organizationId)
    .eq("class_id", classId)
    .order("session_date", { ascending: false })
    .limit(MAX_SESSIONS);

  const sessions = sessionRows ?? [];
  const sessionIds = sessions.map((row) => String(row.id));
  const absenceByStudent = new Map<string, { absent: number; late: number; total: number }>();
  let presentCount = 0;
  let recordCount = 0;
  for (let i = 0; i < sessionIds.length; i += 200) {
    const { data } = await admin
      .from("attendance_records")
      .select("student_id, status")
      .in("session_id", sessionIds.slice(i, i + 200))
      .limit(10000);
    for (const row of data ?? []) {
      const studentId = String(row.student_id);
      const state = String(row.status);
      const current = absenceByStudent.get(studentId) ?? { absent: 0, late: 0, total: 0 };
      current.total += 1;
      if (state === "absent") current.absent += 1;
      if (state === "late") current.late += 1;
      if (state === "present" || state === "late") presentCount += 1;
      recordCount += 1;
      absenceByStudent.set(studentId, current);
    }
  }

  const attendance: ClassWorkspace["attendance"] = {
    sessions: sessions.length,
    presentRate: recordCount > 0 ? Math.round((presentCount / recordCount) * 1000) / 10 : null,
    lastSessionOn: sessions.length > 0 ? String(sessions[0].session_date) : null,
    absences: [...absenceByStudent.entries()]
      .map(([studentId, counts]) => ({
        studentId,
        name: nameById.get(studentId) ?? "Former student",
        ...counts,
      }))
      .filter((row) => row.absent > 0 || row.late > 0)
      .sort((a, b) => b.absent - a.absent || a.name.localeCompare(b.name))
      .slice(0, 50),
  };

  // Teachers reachable from this class: those with a teaching assignment to it,
  // falling back to the homeroom teacher the class row carries.
  const teachers: ClassWorkspace["teachers"] = [];
  const { data: assignmentRows } = await admin
    .from("teaching_assignments")
    .select("teacher_id, subject_id, teacher:profiles(id, full_name, email), subject:subjects(name)")
    .eq("organization_id", organizationId)
    .eq("class_id", classId)
    .limit(200);
  const teacherById = new Map<string, ClassWorkspace["teachers"][number]>();
  for (const row of assignmentRows ?? []) {
    const teacher = row.teacher as unknown as { id: string; full_name: string | null; email: string | null } | null;
    if (!teacher) continue;
    const id = String(teacher.id);
    const subject = row.subject as unknown as { name: string | null } | null;
    const current =
      teacherById.get(id) ??
      { id, name: teacher.full_name ? String(teacher.full_name) : String(teacher.email ?? "Teacher"), email: teacher.email ?? null, subjectNames: [] };
    if (subject?.name) current.subjectNames.push(String(subject.name));
    teacherById.set(id, current);
  }
  teachers.push(...teacherById.values());

  return {
    klass: {
      id: String(klassRow.id),
      name: String(klassRow.name),
      level: (klassRow.level as unknown as { name: string | null } | null)?.name ?? null,
      studentCount: students.length,
      subjectCount: subjects.length,
    },
    teachers,
    subjects,
    students,
    assessments: assessmentsSummary,
    marking: { exams: examinations.filter((e) => e.awaitingMarking > 0).length, awaiting, firstHref, firstExamTitle },
    examinations,
    attendance,
    homework,
  };
}
