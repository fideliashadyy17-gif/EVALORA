/**
 * Teacher indicators for the leadership surface.
 *
 * The temptation here is a "teacher performance" table: rank staff by their
 * students' averages. That number would be an invention. An assessment row
 * records who *created* it and who *published* it — it does not record who
 * taught the class in a given term, who marked which script, or what the class
 * looked like before that teacher arrived. Attributing a class average to a
 * teacher mixes all three and calls the result performance.
 *
 * So this module reports activity that is actually recorded, at the grain it is
 * recorded: how much assessed work a teacher entered, how much they published,
 * how many examinations they authored, and — separately, per class rather than
 * per person — how much marking is still owed. The page shows workload and
 * publication discipline, and says plainly that it does not measure teaching.
 *
 * Pure: no database, no clock, no ordering by anything but the given figures.
 */

export interface TeacherAssignmentInput {
  teacherId: string;
  teacherName: string | null;
  classId: string;
  className: string | null;
  role: string | null;
}

export interface TeacherWorkInput {
  /** profiles.id of the teacher who recorded the assessment, when recorded. */
  recordedBy: string | null;
  publishedBy: string | null;
  examCreatedBy: string | null;
  /** Set for examinations: scripts still awaiting a mark on that examination. */
  awaitingMarking: number;
}

export interface TeacherIndicator {
  teacherId: string;
  name: string;
  /** Classes the teacher is assigned to, in scope. */
  classes: string[];
  roles: string[];
  assessmentsRecorded: number;
  assessmentsPublished: number;
  examsAuthored: number;
  /** Scripts awaiting marking on the examinations this teacher authored. */
  scriptsOnAuthoredExamsAwaitingMarking: number;
}

export interface TeacherIndicatorsInput {
  assignments: TeacherAssignmentInput[];
  assessments: TeacherWorkInput[];
  exams: TeacherWorkInput[];
}

export const UNNAMED_TEACHER = "Unnamed teacher";

export function buildTeacherIndicators(input: TeacherIndicatorsInput): TeacherIndicator[] {
  const byId = new Map<string, TeacherIndicator>();

  const ensure = (id: string, name: string | null): TeacherIndicator => {
    const existing = byId.get(id);
    if (existing) {
      if (existing.name === UNNAMED_TEACHER && name) existing.name = name;
      return existing;
    }
    const created: TeacherIndicator = {
      teacherId: id,
      // A profile with no name still exists: it is reported as unnamed rather
      // than dropped, because an unnamed teacher still has a workload.
      name: name?.trim() || UNNAMED_TEACHER,
      classes: [],
      roles: [],
      assessmentsRecorded: 0,
      assessmentsPublished: 0,
      examsAuthored: 0,
      scriptsOnAuthoredExamsAwaitingMarking: 0,
    };
    byId.set(id, created);
    return created;
  };

  // Someone who teaches a class in scope appears even with no activity yet:
  // "nothing recorded" is itself the finding, and a teacher missing from the
  // page would look like they had no classes.
  for (const assignment of input.assignments) {
    if (!assignment.classId) continue;
    const teacher = ensure(assignment.teacherId, assignment.teacherName);
    if (assignment.className && !teacher.classes.includes(assignment.className)) {
      teacher.classes.push(assignment.className);
    }
    const role = assignment.role?.trim();
    if (role && !teacher.roles.includes(role)) teacher.roles.push(role);
  }

  for (const work of input.assessments) {
    // Authorship is only counted when it was recorded. A null `created_by` is
    // not assigned to anybody — guessing would put work on the wrong desk.
    if (work.recordedBy) ensure(work.recordedBy, null).assessmentsRecorded += 1;
    if (work.publishedBy) ensure(work.publishedBy, null).assessmentsPublished += 1;
  }

  for (const exam of input.exams) {
    if (!exam.examCreatedBy) continue;
    const teacher = ensure(exam.examCreatedBy, null);
    teacher.examsAuthored += 1;
    if (exam.awaitingMarking > 0) {
      teacher.scriptsOnAuthoredExamsAwaitingMarking += exam.awaitingMarking;
    }
  }

  return [...byId.values()].sort(
    (a, b) =>
      b.assessmentsRecorded + b.examsAuthored - (a.assessmentsRecorded + a.examsAuthored) ||
      a.name.localeCompare(b.name) ||
      a.teacherId.localeCompare(b.teacherId),
  );
}
