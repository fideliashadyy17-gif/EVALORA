// ══════════════════════════════════════════════════════════════════════
// Leadership at scale — a measured budget, not a claim.
//
// The first version of buildLeadershipOverview() filtered the whole student,
// assessment and score arrays inside its loop over classes, and rebuilt a Set of
// scored students for every assessment. It was correct, and at a real institution
// it took 928 ms per render on this machine (200 classes, 6 000 students,
// 1 500 assessments, 45 000 scores, 300 examinations, 2 000 registers). The
// indexed version takes ~90 ms.
//
// The budget below is deliberately generous: it is not a performance target, it
// is a tripwire for the quadratic access pattern coming back. On this machine the
// old code fails it by 30%; the new code passes with several times the headroom,
// so a slow CI runner does not turn this into a flaky failure.
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const { buildLeadershipOverview } = await import("../src/lib/institutionalAnalytics.ts");

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};

const CLASSES = 200;
const PER_CLASS = 30;
const ASSESSMENTS = 1500;
const EXAMS = 300;
const SESSIONS = 2000;
const BUDGET_MS = 700;

const classes = Array.from({ length: CLASSES }, (_, i) => ({ id: `c${i}`, name: `Class ${i}`, studentCount: PER_CLASS }));
const students = classes.flatMap((klass, ci) =>
  Array.from({ length: PER_CLASS }, (_, si) => ({
    id: `s${ci}_${si}`,
    name: `Student ${ci}-${si}`,
    classId: klass.id,
    className: klass.name,
  })),
);
const studentsByClass = new Map();
for (const student of students) {
  const list = studentsByClass.get(student.classId) ?? [];
  list.push(student);
  studentsByClass.set(student.classId, list);
}
const assessments = Array.from({ length: ASSESSMENTS }, (_, i) => ({
  id: `a${i}`,
  title: `Assessment ${i}`,
  classId: classes[i % CLASSES].id,
  className: null,
  subjectId: `sub${i % 10}`,
  subjectName: `Subject ${i % 10}`,
  categoryKey: "homework",
  assessedOn: "2026-11-20",
  status: "published",
  maxScore: 20,
  contributesToResult: true,
  contributionMethod: "direct_points",
  termLabel: null,
}));
const scores = [];
for (const assessment of assessments) {
  // A deterministic mark per student, so the expected averages below are exact.
  for (const student of studentsByClass.get(assessment.classId).slice(0, 30)) {
    scores.push({
      assessmentId: assessment.id,
      studentId: student.id,
      score: (student.id.length * 7) % 20,
      maxScore: 20,
      status: "recorded",
    });
  }
}
const exams = Array.from({ length: EXAMS }, (_, i) => ({
  id: `e${i}`,
  title: `Exam ${i}`,
  classId: classes[i % CLASSES].id,
  className: null,
  status: "closed",
  submittedScripts: 30,
  awaitingMarking: 5,
  resultsPublished: false,
  createdAt: "2026-11-01",
}));
const attendance = Array.from({ length: SESSIONS }, (_, i) => ({
  sessionId: `sess${i}`,
  classId: classes[i % CLASSES].id,
  sessionDate: "2026-11-28",
  present: 28,
  late: 1,
  absent: 1,
  excused: 0,
}));

const input = { classes, students, assessments, scores, exams, attendance, today: "2026-12-01" };

// ── 1. CORRECT AT SCALE ──────────────────────────────────────────────────
const first = buildLeadershipOverview(input);
eq(first.performance.allClasses.length, CLASSES, "every class is reported");
eq(first.institution.classes, CLASSES, "the institution counts them all");
eq(first.institution.students, students.length, "and every student exactly once");
eq(first.marking.scriptsAwaitingMarking, EXAMS * 5, "the marking backlog is summed, not sampled");
eq(first.activity.attendanceSessionsInWindow, SESSIONS, "every register falls inside the window");
eq(first.performance.allSubjects.length, 10, "ten subjects, from the assessments that declare them");

// The exact arithmetic, recomputed independently: each student has one mark per
// assessment in their class, so their average is the mean of their own marks and
// the institution average is the mean of those means.
const expectedStudentPercents = students.map((student) => {
  const mine = scores.filter((s) => s.studentId === student.id);
  return mine.reduce((sum, s) => sum + (s.score / s.maxScore) * 100, 0) / mine.length;
});
const expectedInstitution = Math.round((expectedStudentPercents.reduce((a, b) => a + b, 0) / expectedStudentPercents.length) * 10) / 10;
eq(first.performance.institutionAveragePercent, expectedInstitution, "the institution average matches an independent computation");

// ── 2. GROWTH IS NOT QUADRATIC — AND THIS IS THE REAL TRIPWIRE ───────────
// An absolute millisecond budget is machine-dependent; a *ratio* is not. If the
// data is quadrupled, linear work costs about 4x and the quadratic access pattern
// this suite exists for costs about 16x. The threshold of 8 sits between them with
// room for noise on a loaded runner.
function timed(multiplier) {
  const mClasses = Array.from({ length: CLASSES * multiplier }, (_, i) => ({
    id: `mc${i}`,
    name: `Class ${i}`,
    studentCount: PER_CLASS,
  }));
  const mStudents = mClasses.flatMap((klass, ci) =>
    Array.from({ length: PER_CLASS }, (_, si) => ({
      id: `ms${ci}_${si}`,
      name: `S${ci}-${si}`,
      classId: klass.id,
      className: klass.name,
    })),
  );
  const byClass = new Map();
  for (const student of mStudents) {
    const list = byClass.get(student.classId) ?? [];
    list.push(student);
    byClass.set(student.classId, list);
  }
  const mAssessments = Array.from({ length: ASSESSMENTS * multiplier }, (_, i) => ({
    ...assessments[i % assessments.length],
    id: `ma${i}`,
    classId: mClasses[i % mClasses.length].id,
  }));
  const mScores = [];
  for (const assessment of mAssessments) {
    for (const student of byClass.get(assessment.classId).slice(0, 30)) {
      mScores.push({ assessmentId: assessment.id, studentId: student.id, score: 12, maxScore: 20, status: "recorded" });
    }
  }
  const mInput = {
    ...input,
    classes: mClasses,
    students: mStudents,
    assessments: mAssessments,
    scores: mScores,
    exams: [],
    attendance: [],
  };
  buildLeadershipOverview(mInput); // warm-up
  const t0 = performance.now();
  buildLeadershipOverview(mInput);
  return { ms: performance.now() - t0, scores: mScores.length };
}

const small = timed(1);
const large = timed(4);
const growth = large.ms / Math.max(small.ms, 1);
check(
  growth < 8,
  `quadrupling the data (${small.scores} → ${large.scores} scores) must not cost more than 8x ` +
    `(linear ≈ 4x, the old quadratic pattern ≈ 16x). Measured ${growth.toFixed(1)}x ` +
    `(${small.ms.toFixed(0)} ms → ${large.ms.toFixed(0)} ms).`,
);

// ── 3. WITHIN THE BUDGET ─────────────────────────────────────────────────
// One warm-up run, then the measurement: the first call pays JIT costs that a
// second render of the same page does not.
buildLeadershipOverview(input);
const started = performance.now();
buildLeadershipOverview(input);
const elapsed = performance.now() - started;
check(
  elapsed <= BUDGET_MS,
  `the overview must stay within ${BUDGET_MS} ms at ${CLASSES} classes / ${scores.length} scores — took ${elapsed.toFixed(0)} ms. ` +
    "This is the quadratic-access tripwire, not a performance target.",
);

// ── 4. AND DETERMINISTIC UNDER LOAD ──────────────────────────────────────
const again = buildLeadershipOverview(input);
eq(JSON.stringify(again), JSON.stringify(first), "the same 45 000 scores produce the same report twice");

console.log(
  `\n✓ leadership at scale — ${n} checks passed (200 classes, ${students.length} students, ${scores.length} scores in ${elapsed.toFixed(0)} ms / ${BUDGET_MS} ms budget; growth ${growth.toFixed(1)}x for 4x data)\n`,
);
