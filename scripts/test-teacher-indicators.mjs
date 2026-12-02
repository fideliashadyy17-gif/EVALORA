// ══════════════════════════════════════════════════════════════════════
// Teacher indicators — activity, not a performance score.
//
// The failure this suite guards against is a "best teacher" league table built
// from unrecorded causality. Each check below pins one rule that keeps the
// table honest: unnamed work is not given to anybody, a teacher with no
// activity is not erased, and no mark is attributed to someone who never
// recorded it.
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const { buildTeacherIndicators, UNNAMED_TEACHER } = await import("../src/lib/teacherIndicators.ts");

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};

const assignment = (over = {}) => ({
  teacherId: "t1",
  teacherName: "Awa Teacher",
  classId: "c1",
  className: "Grade 9",
  role: "class_teacher",
  ...over,
});

const work = (over = {}) => ({ recordedBy: null, publishedBy: null, examCreatedBy: null, awaitingMarking: 0, ...over });

// ── 1. A TEACHER WITH NO ACTIVITY IS STILL REPORTED ──────────────────────
{
  const list = buildTeacherIndicators({ assignments: [assignment()], assessments: [], exams: [] });
  eq(list.length, 1, "teaching a class is enough to appear");
  eq(list[0].name, "Awa Teacher", "with their name");
  eq(list[0].classes, ["Grade 9"], "and the class they teach");
  eq(list[0].assessmentsRecorded, 0, "and a truthful zero for work not done");
  eq(list[0].assessmentsPublished, 0, "and for publication");
}

// ── 2. UNRECORDED AUTHORSHIP IS NOT ASSIGNED ─────────────────────────────
{
  const list = buildTeacherIndicators({
    assignments: [assignment()],
    assessments: [work(), work(), work({ recordedBy: "t1" })],
    exams: [work(), work({ examCreatedBy: "t1" })],
  });
  eq(list.length, 1, "only one teacher exists — two assessments have no recorded author");
  eq(list[0].assessmentsRecorded, 1, "the two unattributed assessments are not credited to anyone");
  eq(list[0].examsAuthored, 1, "nor is the unattributed examination");
  const total = list.reduce((sum, t) => sum + t.assessmentsRecorded, 0);
  eq(total, 1, "the credited total never exceeds what was attributed");
}

// ── 3. RECORDING AND PUBLISHING ARE TWO DIFFERENT FACTS ──────────────────
{
  const list = buildTeacherIndicators({
    assignments: [assignment()],
    assessments: [work({ recordedBy: "t1", publishedBy: "t1" }), work({ recordedBy: "t1", publishedBy: "t2" })],
    exams: [],
  });
  const t1 = list.find((t) => t.teacherId === "t1");
  eq(t1.assessmentsRecorded, 2, "t1 entered both assessments");
  eq(t1.assessmentsPublished, 1, "but published only one — the other was released by t2");
  const t2 = list.find((t) => t.teacherId === "t2");
  check(Boolean(t2), "the publisher appears even without a teaching assignment");
  eq(t2.assessmentsPublished, 1, "credited with the publication they actually did");
  eq(t2.assessmentsRecorded, 0, "and not with an assessment they did not enter");
}

// ── 4. SCRIPTS OWED FOLLOW THE CLASS, NOT THE AUTHOR ─────────────────────
// The column used to charge an examination's whole unmarked backlog to whoever
// created the paper. That is not who marks it: scripts are marked by the teachers
// of the class, several of them, and the author is often the head of department.
// The old rule also meant one author carried the entire school's backlog on a
// single row, which reads as personal failure.
{
  const list = buildTeacherIndicators({
    assignments: [
      { teacherId: "t1", teacherName: "A", classId: "c1", className: "Class 1", role: null },
      { teacherId: "t2", teacherName: "B", classId: "c1", className: "Class 1", role: null },
      { teacherId: "t3", teacherName: "C", classId: "c2", className: "Class 2", role: null },
    ],
    assessments: [],
    exams: [
      // Authored by t3, but it is c1's paper: the marking is c1's teachers' work.
      work({ examCreatedBy: "t3", classId: "c1", awaitingMarking: 10 }),
      work({ examCreatedBy: "t1", classId: "c2", awaitingMarking: 6 }),
    ],
  });
  const t1 = list.find((t) => t.teacherId === "t1");
  const t2 = list.find((t) => t.teacherId === "t2");
  const t3 = list.find((t) => t.teacherId === "t3");

  eq(t3.examsAuthored, 1, "the author is still credited with authoring");
  eq(t3.scriptsAwaitingMarking, 6, "and owes all of c2's queue, being its only recorded teacher");
  eq(t1.scriptsAwaitingMarking, 5, "t1 owes half of c1's queue, and nothing of c2's");
  eq(t2.scriptsAwaitingMarking, 5, "t2 owes the other half of c1's queue");

  // The queue is shared once, never double-counted: the rows sum back to what the
  // school actually owes, so the table cannot invent work.
  const total = list.reduce((sum, t) => sum + t.scriptsAwaitingMarking, 0);
  eq(total, 16, "the rows sum to exactly the marking the school owes");

  // An exam with no class, or a class with no recorded teacher, is not attributed.
  const orphan = buildTeacherIndicators({
    assignments: [{ teacherId: "t1", teacherName: "A", classId: "c1", className: "Class 1", role: null }],
    assessments: [],
    exams: [
      work({ examCreatedBy: "t1", classId: null, awaitingMarking: 50 }),
      work({ examCreatedBy: "t1", classId: "c9", awaitingMarking: 50 }),
    ],
  });
  eq(
    orphan.find((t) => t.teacherId === "t1").scriptsAwaitingMarking,
    0,
    "an exam whose class has no recorded teacher is left unattributed, not charged to the author",
  );
}

// ── 5. TWO ROLES ON ONE CLASS BECOME ONE ROW ─────────────────────────────
{
  const list = buildTeacherIndicators({
    assignments: [
      assignment({ role: "class_teacher" }),
      assignment({ role: "subject_teacher" }),
      // Same teacher, a second class.
      assignment({ classId: "c2", className: "Grade 10", role: "subject_teacher" }),
      // A duplicate assignment must not double the class list.
      assignment({ classId: "c2", className: "Grade 10", role: "subject_teacher" }),
    ],
    assessments: [],
    exams: [],
  });
  eq(list.length, 1, "one teacher, one row");
  eq(list[0].classes, ["Grade 9", "Grade 10"], "with both classes, listed once each");
  eq(list[0].roles, ["class_teacher", "subject_teacher"], "and both responsibilities");
}

// ── 6. AN UNNAMED PROFILE IS UNNAMED, NOT DROPPED ────────────────────────
{
  const list = buildTeacherIndicators({
    assignments: [assignment({ teacherId: "t9", teacherName: "   " })],
    assessments: [work({ recordedBy: "t9" })],
    exams: [],
  });
  eq(list.length, 1, "a teacher with a blank profile name is still a person with work");
  eq(list[0].name, UNNAMED_TEACHER, "reported as unnamed rather than invented");
  eq(list[0].assessmentsRecorded, 1, "and their work is counted");
}

// ── 7. A LATE NAME ARRIVES WITHOUT LOSING THE WORK ───────────────────────
{
  const list = buildTeacherIndicators({
    // The activity row is processed before the assignment that carries the name.
    assignments: [assignment()],
    assessments: [work({ recordedBy: "t1" })],
    exams: [work({ examCreatedBy: "t1", awaitingMarking: 2 })],
  });
  eq(list[0].name, "Awa Teacher", "the assignment supplies the name the work row lacked");
  eq(list[0].assessmentsRecorded, 1, "and neither figure is lost");
}

// ── 8. ORDERING IS WORKLOAD, AND IS STABLE ───────────────────────────────
{
  const input = {
    assignments: [
      assignment({ teacherId: "t1", teacherName: "Busy" }),
      assignment({ teacherId: "t2", teacherName: "Quiet" }),
      assignment({ teacherId: "t3", teacherName: "Same" }),
    ],
    assessments: [
      work({ recordedBy: "t1" }),
      work({ recordedBy: "t1" }),
      work({ recordedBy: "t1" }),
      work({ recordedBy: "t3" }),
    ],
    exams: [work({ examCreatedBy: "t3" })],
  };
  const first = buildTeacherIndicators(input);
  const second = buildTeacherIndicators(input);
  eq(first.map((t) => t.name), ["Busy", "Same", "Quiet"], "ordered by recorded activity, highest first");
  eq(JSON.stringify(first), JSON.stringify(second), "and the order is identical on every run");
}

// ── 9. AN EMPTY SCHOOL IS AN EMPTY LIST, NOT AN ERROR ────────────────────
{
  eq(buildTeacherIndicators({ assignments: [], assessments: [], exams: [] }), [], "no assignments, no rows");
  eq(
    buildTeacherIndicators({ assignments: [assignment({ classId: "", className: null })], assessments: [], exams: [] }),
    [],
    "an assignment with no class cannot describe workload and is skipped",
  );
}

// ── 10. NO SCORE IS EVER COMPUTED ────────────────────────────────────────
{
  // Guards against somebody later adding a "performance" field: the shape of a
  // teacher indicator is activity, and anything else must be a deliberate
  // decision, not a slip.
  const [teacher] = buildTeacherIndicators({
    assignments: [assignment()],
    assessments: [work({ recordedBy: "t1", publishedBy: "t1" })],
    exams: [work({ examCreatedBy: "t1", awaitingMarking: 1 })],
  });
  eq(
    Object.keys(teacher).sort(),
    [
      "assessmentsPublished",
      "assessmentsRecorded",
      "classes",
      "examsAuthored",
      "name",
      "roles",
      "scriptsAwaitingMarking",
      "teacherId",
    ],
    "the indicator carries activity only — no average, no rank, no score",
  );
}

console.log(`\n✓ teacher indicators — ${n} checks passed\n`);
