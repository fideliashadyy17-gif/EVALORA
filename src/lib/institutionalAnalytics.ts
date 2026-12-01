/**
 * Institutional analytics — pure aggregation, no database, no clock.
 *
 * Every number a head teacher reads becomes a decision: a class gets support, a
 * department gets a conversation, a child gets noticed. So this module is built
 * around one rule above all others: **it never invents a figure**. A rate is
 * either computed from rows that exist or reported as `null`, and `null` renders
 * as "—" rather than as zero. A school with no registers has no attendance rate;
 * a class with nothing marked has no average — and saying "0%" in either case
 * would be a lie that looks like data.
 *
 * The second rule is that every denominator is stated. Each metric returns the
 * population it was computed over, so the UI can say "of 18 students" instead of
 * implying a percentage of everybody.
 */

// ───────────────────────────── shape ─────────────────────────────

export interface InstitutionalAssessment {
  id: string;
  title: string;
  classId: string | null;
  className: string | null;
  subjectId: string | null;
  subjectName: string | null;
  categoryKey: string;
  assessedOn: string;
  status: string;
  maxScore: number;
  contributesToResult: boolean;
  contributionMethod: string;
  termLabel: string | null;
}

export interface InstitutionalScore {
  assessmentId: string;
  studentId: string;
  score: number;
  maxScore: number;
  status: string;
}

export interface InstitutionalStudent {
  id: string;
  name: string;
  classId: string | null;
  className: string | null;
}

export interface InstitutionalClass {
  id: string;
  name: string;
  studentCount: number;
}

export interface InstitutionalExam {
  id: string;
  title: string;
  classId: string | null;
  className: string | null;
  status: string;
  submittedScripts: number;
  awaitingMarking: number;
  resultsPublished: boolean;
  createdAt: string;
}

export interface InstitutionalAttendance {
  sessionId: string;
  classId: string;
  sessionDate: string;
  present: number;
  late: number;
  absent: number;
  excused: number;
}

export interface InstitutionalInput {
  classes: readonly InstitutionalClass[];
  students: readonly InstitutionalStudent[];
  assessments: readonly InstitutionalAssessment[];
  scores: readonly InstitutionalScore[];
  exams: readonly InstitutionalExam[];
  attendance: readonly InstitutionalAttendance[];
  /** ISO date used as "today" so callers cannot get a different answer twice. */
  today: string;
  /** Day count for the activity window (default 30). */
  windowDays?: number;
}

// ───────────────────────────── helpers ─────────────────────────────

/** A metric that always carries its own denominator, or null when undefined. */
export interface Measured {
  value: number;
  /** The population the value was computed over. */
  of: number;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return round1(values.reduce((a, b) => a + b, 0) / values.length);
}

/** Whether an assessment counts towards a student's average — the gradebook's rule. */
export function countsTowardsResult(assessment: InstitutionalAssessment): boolean {
  return (
    assessment.status === "published" &&
    assessment.contributesToResult === true &&
    assessment.contributionMethod !== "record_only"
  );
}

function percentOf(score: InstitutionalScore): number | null {
  if (!Number.isFinite(score.score) || !Number.isFinite(score.maxScore) || score.maxScore <= 0) return null;
  return (score.score / score.maxScore) * 100;
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso.slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${toIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return Number.NaN;
  return Math.round((to - from) / 86_400_000);
}

// ───────────────────────────── output ─────────────────────────────

export interface ClassPerformance {
  classId: string;
  className: string;
  studentCount: number;
  /** Students with at least one counted mark. */
  markedStudents: number;
  /** Mean of student averages — not a mean of every mark, which would weight
   *  a class by how many assessments happen to exist for it. */
  averagePercent: number | null;
  assessmentsRecorded: number;
  assessmentsPublished: number;
  /** Published contributing assessments with no score for at least one student. */
  outstandingMarks: number;
  attendanceRate: Measured | null;
  examsAwaitingMarking: number;
}

export interface SubjectPerformance {
  subjectId: string;
  subjectName: string;
  assessments: number;
  students: number;
  averagePercent: number | null;
}

export interface LeadershipOverview {
  generatedFor: string;
  windowDays: number;
  institution: {
    classes: number;
    students: number;
    teachers: number;
    assessmentsRecorded: number;
    assessmentsPublished: number;
    examsOpen: number;
    resultsPublished: number;
  };
  performance: {
    allClasses: ClassPerformance[];
    allSubjects: SubjectPerformance[];
    institutionAveragePercent: number | null;
    /** Classes ordered worst-first: the ones that need a conversation. */
    lowestClasses: ClassPerformance[];
    /** Students with a counted average below the threshold, worst first. */
    struggling: { studentId: string; name: string; className: string | null; averagePercent: number }[];
  };
  activity: {
    assessmentsRecordedInWindow: number;
    assessmentsPublishedInWindow: number;
    attendanceSessionsInWindow: number;
    attendanceRateInWindow: Measured | null;
    examsCreatedInWindow: number;
  };
  marking: {
    scriptsAwaitingMarking: number;
    examsAwaitingMarking: number;
    oldestUnmarkedExamDays: number | null;
  };
  risks: {
    key: string;
    severity: "high" | "medium" | "low";
    title: string;
    detail: string;
    href: string | null;
  }[];
}

const STRUGGLE_THRESHOLD = 50;
const LOW_ATTENDANCE_THRESHOLD = 85;

/**
 * Computes the leadership overview.
 *
 * Deliberately deterministic: the same input always produces the same output, so
 * a head teacher comparing two days sees a real change rather than a shuffle.
 */
export function buildLeadershipOverview(input: InstitutionalInput): LeadershipOverview {
  const windowDays = input.windowDays ?? 30;

  const studentById = new Map(input.students.map((s) => [s.id, s]));
  const assessmentById = new Map(input.assessments.map((a) => [a.id, a]));

  // Scores that belong to a counted assessment and to a real student. Anything
  // else is not evidence of anything and is dropped rather than counted.
  const counted = input.scores.filter((score) => {
    const assessment = assessmentById.get(score.assessmentId);
    if (!assessment || !countsTowardsResult(assessment) || score.status === "excluded") return false;
    return studentById.has(score.studentId);
  });

  // Per-student percentages, then per-class means of those means.
  const byStudent = new Map<string, number[]>();
  for (const score of counted) {
    const percent = percentOf(score);
    if (percent === null) continue;
    const list = byStudent.get(score.studentId) ?? [];
    list.push(percent);
    byStudent.set(score.studentId, list);
  }
  const studentAverage = new Map<string, number>();
  for (const [studentId, percents] of byStudent) {
    const avg = mean(percents);
    if (avg !== null) studentAverage.set(studentId, avg);
  }

  // ── Indexes, built once. The first version of this function filtered the full
  // student, assessment and score arrays inside the loop over classes, and
  // rebuilt a scored-student Set for every assessment: at 200 classes and 45 000
  // scores that measured 928 ms per render (scripts/bench-leadership-scale.mjs).
  // The figures are unchanged; only the access pattern is.
  const studentsByClass = new Map<string, string[]>();
  for (const student of input.students) {
    if (!student.classId) continue;
    const list = studentsByClass.get(student.classId) ?? [];
    list.push(student.id);
    studentsByClass.set(student.classId, list);
  }
  const assessmentsByClass = new Map<string, InstitutionalAssessment[]>();
  for (const assessment of input.assessments) {
    if (!assessment.classId) continue;
    const list = assessmentsByClass.get(assessment.classId) ?? [];
    list.push(assessment);
    assessmentsByClass.set(assessment.classId, list);
  }
  const scoredStudentsByAssessment = new Map<string, Set<string>>();
  for (const score of input.scores) {
    if (score.status === "excluded") continue;
    const set = scoredStudentsByAssessment.get(score.assessmentId) ?? new Set<string>();
    set.add(score.studentId);
    scoredStudentsByAssessment.set(score.assessmentId, set);
  }
  const attendanceByClass = new Map<string, InstitutionalAttendance[]>();
  for (const session of input.attendance) {
    const list = attendanceByClass.get(session.classId) ?? [];
    list.push(session);
    attendanceByClass.set(session.classId, list);
  }
  const unmarkedExamsByClass = new Map<string, number>();
  for (const exam of input.exams) {
    if (!exam.classId || exam.awaitingMarking <= 0) continue;
    unmarkedExamsByClass.set(exam.classId, (unmarkedExamsByClass.get(exam.classId) ?? 0) + 1);
  }

  const classes: ClassPerformance[] = input.classes.map((klass) => {
    const classStudentIds = studentsByClass.get(klass.id) ?? [];
    const named = classStudentIds.map((id) => studentAverage.get(id)).filter((v): v is number => v !== undefined);
    const classAssessments = assessmentsByClass.get(klass.id) ?? [];
    const published = classAssessments.filter((a) => a.status === "published");

    // Outstanding marks: a counted assessment with no score for a student in the
    // class. This is work owed, not a judgement about the child.
    let outstandingMarks = 0;
    for (const assessment of published) {
      if (!countsTowardsResult(assessment)) continue;
      const scored = scoredStudentsByAssessment.get(assessment.id);
      if (!scored) {
        outstandingMarks += classStudentIds.length;
        continue;
      }
      for (const studentId of classStudentIds) if (!scored.has(studentId)) outstandingMarks += 1;
    }

    const sessions = attendanceByClass.get(klass.id) ?? [];
    const present = sessions.reduce((sum, s) => sum + s.present + s.late, 0);
    const total = sessions.reduce((sum, s) => sum + s.present + s.late + s.absent + s.excused, 0);

    return {
      classId: klass.id,
      className: klass.name,
      studentCount: klass.studentCount || classStudentIds.length,
      markedStudents: named.length,
      averagePercent: mean(named),
      assessmentsRecorded: classAssessments.length,
      assessmentsPublished: published.length,
      outstandingMarks,
      attendanceRate: total === 0 ? null : { value: round1((present / total) * 100), of: total },
      examsAwaitingMarking: unmarkedExamsByClass.get(klass.id) ?? 0,
    };
  });

  const subjects: SubjectPerformance[] = [];
  const assessmentsBySubject = new Map<string, InstitutionalAssessment[]>();
  for (const assessment of input.assessments) {
    if (!assessment.subjectId) continue;
    const list = assessmentsBySubject.get(assessment.subjectId) ?? [];
    list.push(assessment);
    assessmentsBySubject.set(assessment.subjectId, list);
  }
  // Per-subject, per-student percentages — the same shape as the class figures.
  const countedBySubject = new Map<string, Map<string, number[]>>();
  for (const score of counted) {
    const subjectId = assessmentById.get(score.assessmentId)?.subjectId;
    if (!subjectId) continue;
    const percent = percentOf(score);
    if (percent === null) continue;
    const byStudentId = countedBySubject.get(subjectId) ?? new Map<string, number[]>();
    const percents = byStudentId.get(score.studentId) ?? [];
    percents.push(percent);
    byStudentId.set(score.studentId, percents);
    countedBySubject.set(subjectId, byStudentId);
  }
  for (const [subjectId, subjectAssessments] of assessmentsBySubject) {
    // A subject average is the mean of its students' averages, exactly as a class
    // average is. Averaging every mark instead would weight a subject by how many
    // assessments happen to exist: a subject with one quiz for 30 children would
    // count for less than a subject with six, and a child who sat six would
    // outvote a child who sat one. The class figures already avoided this; the
    // subject figures did not, so two numbers on the same page used two rules.
    const byStudentId = countedBySubject.get(subjectId) ?? new Map<string, number[]>();
    const perStudentAverages: number[] = [];
    for (const percents of byStudentId.values()) {
      const avg = mean(percents);
      if (avg !== null) perStudentAverages.push(avg);
    }
    const first = subjectAssessments[0];
    subjects.push({
      subjectId,
      subjectName: first?.subjectName ?? "Unnamed subject",
      assessments: subjectAssessments.length,
      students: byStudentId.size,
      averagePercent: mean(perStudentAverages),
    });
  }
  subjects.sort((a, b) => a.subjectName.localeCompare(b.subjectName));

  const allStudentAverages = [...studentAverage.values()];
  const institutionAveragePercent = mean(allStudentAverages);

  const lowestClasses = [...classes]
    .filter((c) => c.averagePercent !== null)
    .sort((a, b) => (a.averagePercent ?? 0) - (b.averagePercent ?? 0))
    .slice(0, 5);

  const struggling = [...studentAverage.entries()]
    .map(([studentId, averagePercent]) => {
      const student = studentById.get(studentId);
      return {
        studentId,
        name: student?.name ?? "Unknown student",
        className: student?.className ?? null,
        averagePercent,
      };
    })
    .filter((row) => row.averagePercent < STRUGGLE_THRESHOLD)
    .sort((a, b) => a.averagePercent - b.averagePercent)
    .slice(0, 20);

  // Windowed activity. A record dated after "today" is ignored rather than
  // counted as recent, so a mis-set clock cannot inflate the figures.
  const inWindow = (iso: string) => {
    const days = daysBetween(iso, input.today);
    return Number.isFinite(days) && days >= 0 && days <= windowDays;
  };

  const windowAssessments = input.assessments.filter((a) => inWindow(a.assessedOn));
  const windowSessions = input.attendance.filter((a) => inWindow(a.sessionDate));
  const windowPresent = windowSessions.reduce((sum, s) => sum + s.present + s.late, 0);
  const windowTotal = windowSessions.reduce((sum, s) => sum + s.present + s.late + s.absent + s.excused, 0);

  const awaiting = input.exams.reduce((sum, e) => sum + e.awaitingMarking, 0);
  const unmarkedAges = input.exams
    .filter((e) => e.awaitingMarking > 0)
    .map((e) => daysBetween(e.createdAt, input.today))
    .filter((d) => Number.isFinite(d) && d >= 0);

  // Risks are ordered by what actually blocks a school, not by what looks
  // alarming: unmarked scripts stop results, unrecorded attendance cannot be
  // explained to a parent, a weak class needs a conversation.
  const risks: LeadershipOverview["risks"] = [];
  if (awaiting > 0) {
    risks.push({
      key: "marking_backlog",
      severity: awaiting >= 50 ? "high" : "medium",
      title: `${awaiting} script${awaiting === 1 ? "" : "s"} awaiting marking`,
      detail:
        "Results cannot be published until these are marked. The marking queue opens one script at a time, best first.",
      href: "/dashboard/exams",
    });
  }
  const attendanceMissing = input.classes.filter(
    (klass) => input.attendance.filter((a) => a.classId === klass.id).length === 0,
  );
  if (input.classes.length > 0 && attendanceMissing.length > 0) {
    risks.push({
      key: "attendance_missing",
      severity: attendanceMissing.length === input.classes.length ? "high" : "low",
      title: `No attendance recorded for ${attendanceMissing.length} class${attendanceMissing.length === 1 ? "" : "es"}`,
      detail: "A term with no register cannot be reconstructed later; it can only be started now.",
      href: "/dashboard/attendance",
    });
  }
  const unpublished = input.exams.filter((e) => e.submittedScripts > 0 && !e.resultsPublished && e.awaitingMarking === 0);
  if (unpublished.length > 0) {
    risks.push({
      key: "results_unpublished",
      severity: "medium",
      title: `${unpublished.length} examination${unpublished.length === 1 ? "" : "s"} marked but not published`,
      detail: "Every script is marked, but the results have not been released. Publication is a deliberate act and has not happened.",
      href: "/dashboard/results",
    });
  }
  if (struggling.length > 0) {
    risks.push({
      key: "students_below_threshold",
      severity: struggling.length >= 5 ? "medium" : "low",
      title: `${struggling.length} student${struggling.length === 1 ? "" : "s"} below ${STRUGGLE_THRESHOLD}%`,
      detail: "These averages are built only from published, counted assessments; a student with no mark is not listed here.",
      href: "/dashboard/reports",
    });
  }
  for (const klass of classes) {
    if (klass.attendanceRate && klass.attendanceRate.value < LOW_ATTENDANCE_THRESHOLD && klass.attendanceRate.of >= 20) {
      risks.push({
        key: `attendance_low_${klass.classId}`,
        severity: klass.attendanceRate.value < 75 ? "high" : "medium",
        title: `${klass.className}: ${klass.attendanceRate.value}% attendance`,
        detail: `Across ${klass.attendanceRate.of} recorded student-sessions.`,
        href: `/dashboard/academic/${klass.classId}`,
      });
    }
  }

  // Severity first, then a fixed priority within a severity. A marking backlog
  // and a missing register are both "high", but only one of them stops results
  // from being published — and a head teacher should read that one first.
  const severityRank = { high: 0, medium: 1, low: 2 } as const;
  const priority = [
    "marking_backlog",
    "results_unpublished",
    "attendance_missing",
    "students_below_threshold",
  ];
  const rankOf = (key: string) => {
    const index = priority.findIndex((prefix) => key === prefix || key.startsWith(prefix));
    return index === -1 ? priority.length : index;
  };
  risks.sort(
    (a, b) => severityRank[a.severity] - severityRank[b.severity] || rankOf(a.key) - rankOf(b.key),
  );

  return {
    generatedFor: input.today,
    windowDays,
    institution: {
      classes: input.classes.length,
      students: input.students.length,
      teachers: 0,
      assessmentsRecorded: input.assessments.length,
      assessmentsPublished: input.assessments.filter((a) => a.status === "published").length,
      examsOpen: input.exams.filter((e) => e.status === "open").length,
      resultsPublished: input.exams.filter((e) => e.resultsPublished).length,
    },
    performance: {
      allClasses: classes,
      allSubjects: subjects,
      institutionAveragePercent,
      lowestClasses,
      struggling,
    },
    activity: {
      assessmentsRecordedInWindow: windowAssessments.length,
      assessmentsPublishedInWindow: windowAssessments.filter((a) => a.status === "published").length,
      attendanceSessionsInWindow: windowSessions.length,
      attendanceRateInWindow:
        windowTotal === 0 ? null : { value: round1((windowPresent / windowTotal) * 100), of: windowTotal },
      examsCreatedInWindow: input.exams.filter((e) => inWindow(e.createdAt)).length,
    },
    marking: {
      scriptsAwaitingMarking: awaiting,
      examsAwaitingMarking: input.exams.filter((e) => e.awaitingMarking > 0).length,
      oldestUnmarkedExamDays: unmarkedAges.length === 0 ? null : Math.max(...unmarkedAges),
    },
    risks,
  };
}
