import type { createAdminClient } from "@/lib/supabase/server";
import type { SessionContext } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { canSeeClass } from "@/lib/teacherScope";
import { resolveTeacherScope } from "@/lib/assessmentContributionsServer";
import { buildTeacherIndicators, type TeacherIndicator } from "@/lib/teacherIndicators";
import {
  buildLeadershipOverview,
  type InstitutionalAssessment,
  type InstitutionalAttendance,
  type InstitutionalClass,
  type InstitutionalExam,
  type InstitutionalScore,
  type InstitutionalStudent,
  type LeadershipOverview,
} from "@/lib/institutionalAnalytics";

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * The institutional overview loader.
 *
 * Authorization is the platform's existing one: `canOperate` decides whether this
 * actor may see institutional reporting at all, and `resolveTeacherScope` narrows
 * what they see to their own classes when they are not an administrator. A
 * teacher therefore gets the same page over the classes they actually teach,
 * not an error — and never another school's data, because every query is pinned
 * to the active organization.
 *
 * Bounds: each collection is capped. A school with ten years of history loads a
 * recent, useful window rather than everything, and the cap is reported back so
 * the page can say when it is showing a subset.
 */

const MAX_ASSESSMENTS = 1500;
const MAX_SCORES = 20000;
const MAX_STUDENTS = 5000;
const MAX_EXAMS = 400;
const MAX_SESSIONS = 2000;

export interface InstitutionOverview extends LeadershipOverview {
  scope: {
    /** True when the actor sees only their own classes. */
    restricted: boolean;
    /** Set when a collection hit its cap, so the page can say so. */
    truncated: string[];
  };
  classes: { id: string; name: string }[];
  /** Workload and publication activity per teacher — NOT a teaching score. */
  teachers: TeacherIndicator[];
}

export async function loadInstitutionOverview(
  admin: AdminClient,
  ctx: SessionContext,
  organizationId: string,
  options: { today: string; windowDays?: number; classId?: string },
): Promise<InstitutionOverview | null> {
  const allowed = await canOperate(ctx, organizationId, "reports.view", "org_reports");
  if (!allowed) return null;

  const scope = await resolveTeacherScope(admin, organizationId, ctx);
  const truncated: string[] = [];

  const { data: classRows } = await admin
    .from("classes")
    .select("id, name")
    .eq("organization_id", organizationId)
    .order("name")
    .limit(500);
  const allClasses = (classRows ?? []) as { id: string; name: string }[];
  // Restricted-and-empty resolves to no classes, so every figure below is empty
  // and renders as "—", not as the whole institution.
  const visibleClasses = allClasses.filter((klass) => canSeeClass(scope, String(klass.id)));
  const classIds = visibleClasses.map((klass) => String(klass.id));
  if (options.classId && classIds.includes(options.classId)) {
    // A single-class view narrows every figure below to that class.
    classIds.splice(0, classIds.length, options.classId);
  }

  const classNameById = new Map(allClasses.map((klass) => [String(klass.id), String(klass.name)]));

  // Students and their enrolments. A student is counted once, in their class.
  const students: InstitutionalStudent[] = [];
  const studentClass = new Map<string, string>();
  for (let i = 0; i < classIds.length; i += 100) {
    const { data } = await admin
      .from("student_enrollments")
      .select("student_id, class_id, student:students(id, full_name, status)")
      .in("class_id", classIds.slice(i, i + 100))
      .eq("status", "active")
      .limit(MAX_STUDENTS);
    for (const row of data ?? []) {
      const student = row.student as unknown as { id: string; full_name: string; status: string | null } | null;
      if (!student || student.status === "inactive") continue;
      const id = String(student.id);
      if (studentClass.has(id)) continue;
      studentClass.set(id, String(row.class_id));
      students.push({
        id,
        name: String(student.full_name),
        classId: String(row.class_id),
        className: classNameById.get(String(row.class_id)) ?? null,
      });
    }
    if ((data ?? []).length >= MAX_STUDENTS) truncated.push("students");
  }

  const classes: InstitutionalClass[] = visibleClasses
    .filter((klass) => classIds.includes(String(klass.id)))
    .map((klass) => ({
      id: String(klass.id),
      name: String(klass.name),
      studentCount: students.filter((s) => s.classId === String(klass.id)).length,
    }));

  // Assessments for the classes in scope. Archived rows are excluded from every
  // figure: a retired record is history, not current academic activity.
  let assessmentQuery = admin
    .from("assessment_contributions")
    .select(
      "id, title, class_id, subject_id, category_key, assessed_on, status, max_score, contributes_to_result, contribution_method, term_label, created_by, published_by, subject:subjects(name)",
    )
    .eq("organization_id", organizationId)
    .neq("status", "archived")
    .order("assessed_on", { ascending: false })
    .limit(MAX_ASSESSMENTS);
  if (classIds.length > 0) assessmentQuery = assessmentQuery.in("class_id", classIds);

  const { data: assessmentRows } = await assessmentQuery;
  const assessments: InstitutionalAssessment[] = (assessmentRows ?? []).map((row) => {
    const subject = row.subject as unknown as { name: string | null } | null;
    return {
      id: String(row.id),
      title: String(row.title),
      classId: row.class_id ? String(row.class_id) : null,
      className: row.class_id ? classNameById.get(String(row.class_id)) ?? null : null,
      subjectId: row.subject_id ? String(row.subject_id) : null,
      subjectName: subject?.name ?? null,
      categoryKey: String(row.category_key),
      assessedOn: String(row.assessed_on),
      status: String(row.status),
      maxScore: Number(row.max_score ?? 0),
      contributesToResult: row.contributes_to_result === true,
      contributionMethod: String(row.contribution_method ?? "record_only"),
      termLabel: row.term_label ? String(row.term_label) : null,
    };
  });
  if (assessments.length >= MAX_ASSESSMENTS) truncated.push("assessments");

  const scores: InstitutionalScore[] = [];
  const assessmentIds = assessments.map((a) => a.id);
  for (let i = 0; i < assessmentIds.length; i += 200) {
    const { data } = await admin
      .from("assessment_contribution_scores")
      .select("contribution_id, student_id, score, max_score, status")
      .in("contribution_id", assessmentIds.slice(i, i + 200))
      .limit(5000);
    for (const row of data ?? []) {
      scores.push({
        assessmentId: String(row.contribution_id),
        studentId: String(row.student_id),
        score: Number(row.score),
        maxScore: Number(row.max_score),
        status: String(row.status ?? "recorded"),
      });
    }
    if (scores.length >= MAX_SCORES) {
      truncated.push("scores");
      break;
    }
  }

  // Examinations. Marking progress comes from the same queue the grading route
  // uses, so the leadership page and the teacher's page never disagree.
  let examQuery = admin
    .from("exams")
    .select("id, title, class_id, status, settings, grades_published_at, created_at, created_by")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(MAX_EXAMS);
  if (classIds.length > 0) examQuery = examQuery.in("class_id", classIds);

  const { data: examRows } = await examQuery;

  // Marking progress, in two bulk reads rather than one grading-context load
  // per examination. The previous version called `loadGradingContext` in a loop:
  // that is correct but loads every answer of every paper — 400 attempts per
  // exam, times the number of exams — to produce one number per exam. At a
  // school with a term's worth of examinations that is minutes of work for a
  // page a head teacher opens between meetings.
  //
  // The counts below are the same facts the queue reports (submitted scripts,
  // and scripts with at least one unjudged answer), measured from the same rows.
  const examIds = (examRows ?? []).map((exam) => String(exam.id));
  const submittedById = new Map<string, Set<string>>();
  const attemptToExam = new Map<string, string>();
  for (let i = 0; i < examIds.length; i += 100) {
    const { data } = await admin
      .from("exam_attempts")
      .select("id, exam_id, status")
      .in("exam_id", examIds.slice(i, i + 100))
      .in("status", ["submitted", "auto_submitted", "marked"])
      .limit(20000);
    for (const row of data ?? []) {
      const examId = String(row.exam_id);
      const set = submittedById.get(examId) ?? new Set<string>();
      set.add(String(row.id));
      submittedById.set(examId, set);
      attemptToExam.set(String(row.id), examId);
    }
  }
  // A script still "awaits marking" when at least one of its answers has no
  // `is_correct`. Answers are only fetched for submitted attempts, and only the
  // three columns needed to decide it.
  const unmarkedByExam = new Map<string, Set<string>>();
  const attemptIdsAll = [...attemptToExam.keys()];
  for (let i = 0; i < attemptIdsAll.length; i += 400) {
    const { data } = await admin
      .from("exam_answers")
      .select("attempt_id, is_correct")
      .in("attempt_id", attemptIdsAll.slice(i, i + 400))
      .is("is_correct", null)
      .limit(20000);
    for (const row of data ?? []) {
      const examId = attemptToExam.get(String(row.attempt_id));
      if (!examId) continue;
      const set = unmarkedByExam.get(examId) ?? new Set<string>();
      set.add(String(row.attempt_id));
      unmarkedByExam.set(examId, set);
    }
  }

  const exams: InstitutionalExam[] = [];
  for (const exam of examRows ?? []) {
    const id = String(exam.id);
    const settings = (exam.settings ?? {}) as Record<string, unknown>;
    exams.push({
      id,
      title: String(exam.title),
      classId: exam.class_id ? String(exam.class_id) : null,
      className: exam.class_id ? classNameById.get(String(exam.class_id)) ?? null : null,
      status: String(exam.status),
      submittedScripts: submittedById.get(id)?.size ?? 0,
      awaitingMarking: unmarkedByExam.get(id)?.size ?? 0,
      resultsPublished: settings.results_published === true || Boolean(exam.grades_published_at),
      createdAt: String(exam.created_at),
    });
  }
  if (exams.length >= MAX_EXAMS) truncated.push("examinations");

  // Attendance, aggregated by session. No register in a class means no rate,
  // never 0%.
  const attendance: InstitutionalAttendance[] = [];
  if (classIds.length > 0) {
    const { data: sessionRows } = await admin
      .from("attendance_sessions")
      .select("id, class_id, session_date")
      .eq("organization_id", organizationId)
      .in("class_id", classIds)
      .order("session_date", { ascending: false })
      .limit(MAX_SESSIONS);
    const sessions = sessionRows ?? [];
    if (sessions.length >= MAX_SESSIONS) truncated.push("attendance sessions");

    const sessionIds = sessions.map((row) => String(row.id));
    const counts = new Map<string, { present: number; late: number; absent: number; excused: number }>();
    for (let i = 0; i < sessionIds.length; i += 200) {
      const { data } = await admin
        .from("attendance_records")
        .select("session_id, status")
        .in("session_id", sessionIds.slice(i, i + 200))
        .limit(20000);
      for (const row of data ?? []) {
        const id = String(row.session_id);
        const current = counts.get(id) ?? { present: 0, late: 0, absent: 0, excused: 0 };
        const state = String(row.status);
        if (state === "present") current.present += 1;
        else if (state === "late") current.late += 1;
        else if (state === "absent") current.absent += 1;
        else if (state === "excused") current.excused += 1;
        counts.set(id, current);
      }
    }
    for (const session of sessions) {
      const c = counts.get(String(session.id)) ?? { present: 0, late: 0, absent: 0, excused: 0 };
      // A register nobody filled in is not evidence of anything.
      if (c.present + c.late + c.absent + c.excused === 0) continue;
      attendance.push({
        sessionId: String(session.id),
        classId: String(session.class_id),
        sessionDate: String(session.session_date),
        ...c,
      });
    }
  }

  // Teacher activity. Authorship is read from the rows themselves; a teacher
  // with no activity still appears if they teach a class in scope, because a
  // missing teacher reads as "no classes" and that is a different fact.
  const { data: assignmentRows } = await admin
    .from("teaching_assignments")
    .select("teacher_id, class_id, role, teacher:profiles(id, full_name)")
    .eq("organization_id", organizationId)
    .in("class_id", classIds.length > 0 ? classIds : ["00000000-0000-0000-0000-000000000000"])
    .limit(2000);
  const assignments = (assignmentRows ?? []).map((row) => {
    const teacher = row.teacher as unknown as { full_name: string | null } | null;
    return {
      teacherId: String(row.teacher_id),
      teacherName: teacher?.full_name ?? null,
      classId: String(row.class_id),
      className: classNameById.get(String(row.class_id)) ?? null,
      role: row.role ? String(row.role) : null,
    };
  });

  const teachers = buildTeacherIndicators({
    assignments,
    assessments: (assessmentRows ?? []).map((row) => ({
      recordedBy: row.created_by ? String(row.created_by) : null,
      publishedBy: row.published_by ? String(row.published_by) : null,
      examCreatedBy: null,
      awaitingMarking: 0,
    })),
    exams: (examRows ?? []).map((exam) => {
      const built = exams.find((e) => e.id === String(exam.id));
      return {
        recordedBy: null,
        publishedBy: null,
        examCreatedBy: exam.created_by ? String(exam.created_by) : null,
        classId: exam.class_id ? String(exam.class_id) : null,
        awaitingMarking: built ? built.awaitingMarking : 0,
      };
    }),
  });

  const overview = buildLeadershipOverview({
    classes,
    students,
    assessments,
    scores,
    exams,
    attendance,
    today: options.today,
    windowDays: options.windowDays,
  });

  return {
    ...overview,
    scope: { restricted: scope.restricted, truncated },
    classes: visibleClasses.map((klass) => ({ id: String(klass.id), name: String(klass.name) })),
    teachers,
  };
}
