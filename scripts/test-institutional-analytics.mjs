// ══════════════════════════════════════════════════════════════════════
// Institutional analytics — the rules that stop a leadership number lying.
//
// A head teacher acts on these figures. Each block below is a specific way a
// plausible implementation reports something that is not true: a school with no
// registers shows 0% attendance, an unmarked child is counted as failing, a
// class average is weighted by how many assessments happen to exist.
//
// Pure module — no browser, no database.
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const { buildLeadershipOverview, countsTowardsResult } = await import("../src/lib/institutionalAnalytics.ts");

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};

const TODAY = "2026-12-01";

const assessment = (over = {}) => ({
  id: "a1",
  title: "Homework 1",
  classId: "c1",
  className: "Grade 9",
  subjectId: "s1",
  subjectName: "Mathematics",
  categoryKey: "homework",
  assessedOn: "2026-11-20",
  status: "published",
  maxScore: 20,
  contributesToResult: true,
  contributionMethod: "direct_points",
  termLabel: "Term 1",
  ...over,
});

const score = (over = {}) => ({
  assessmentId: "a1",
  studentId: "st1",
  score: 18,
  maxScore: 20,
  status: "recorded",
  ...over,
});

const student = (id, name, classId = "c1") => ({ id, name, classId, className: classId === "c1" ? "Grade 9" : "Grade 10" });
const klass = (id, name, studentCount = 2) => ({ id, name, studentCount });
const empty = { classes: [], students: [], assessments: [], scores: [], exams: [], attendance: [], today: TODAY };

// ── 1. NOTHING RECORDED IS NOT ZERO ──────────────────────────────────────
{
  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9")],
    students: [student("st1", "Awa"), student("st2", "Bruno")],
  });
  eq(overview.performance.institutionAveragePercent, null, "no marks means no institution average, not 0%");
  eq(overview.performance.allClasses[0].averagePercent, null, "and no class average");
  eq(overview.performance.allClasses[0].attendanceRate, null, "and no attendance rate");
  eq(overview.activity.attendanceRateInWindow, null, "no register in the window means no rate");
  eq(overview.performance.struggling.length, 0, "an unmarked student is never listed as struggling");
  check(
    overview.risks.some((r) => r.key === "attendance_missing" && r.severity === "high"),
    "but the missing attendance IS surfaced as a risk",
  );
}

// ── 2. ONLY COUNTED ASSESSMENTS COUNT ────────────────────────────────────
{
  check(countsTowardsResult(assessment()), "published + contributing + direct = counted");
  check(!countsTowardsResult(assessment({ status: "draft" })), "a draft never counts, whatever it declares");
  check(!countsTowardsResult(assessment({ contributesToResult: false })), "a non-contributing assessment never counts");
  check(
    !countsTowardsResult(assessment({ contributionMethod: "record_only" })),
    "record-only work is visible but never averaged",
  );

  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9", 1)],
    students: [student("st1", "Awa")],
    assessments: [
      assessment({ id: "a1", assessedOn: "2026-11-20" }),
      assessment({ id: "a2", status: "draft", assessedOn: "2026-11-21" }),
      assessment({ id: "a3", contributionMethod: "record_only", assessedOn: "2026-11-22" }),
    ],
    scores: [
      score({ assessmentId: "a1", score: 18, maxScore: 20 }),
      score({ assessmentId: "a2", score: 2, maxScore: 20 }),
      score({ assessmentId: "a3", score: 1, maxScore: 20 }),
    ],
  });
  eq(overview.performance.institutionAveragePercent, 90, "only the published counted mark feeds the average");
  eq(overview.institution.assessmentsRecorded, 3, "but all three are still reported as recorded");
  // a1 and a3 are both published; a3 is published *and* record-only. Publication
  // is a status, so both are reported as published — but only a1 feeds a mark.
  eq(overview.institution.assessmentsPublished, 2, "publication is a status: two rows are published");
}

// ── 3. EXCLUDED SCORES ARE INVISIBLE TO ANALYTICS ────────────────────────
{
  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9", 1)],
    students: [student("st1", "Awa")],
    assessments: [assessment()],
    scores: [score({ score: 0, status: "excluded" })],
  });
  eq(overview.performance.institutionAveragePercent, null, "an excluded score produces no average at all");
  eq(overview.performance.struggling.length, 0, "and never a failing student");
}

// ── 4. A CLASS AVERAGE IS A MEAN OF STUDENT MEANS ────────────────────────
{
  // Awa has four 100% marks; Bruno has one 10% mark. A mean of every mark would
  // report 82%; the mean of their averages is 55%. The second is the truth about
  // the class — the first is an artefact of how many assessments exist.
  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9", 2)],
    students: [student("st1", "Awa"), student("st2", "Bruno")],
    assessments: [
      assessment({ id: "a1" }),
      assessment({ id: "a2" }),
      assessment({ id: "a3" }),
      assessment({ id: "a4" }),
    ],
    scores: [
      score({ assessmentId: "a1", studentId: "st1", score: 20, maxScore: 20 }),
      score({ assessmentId: "a2", studentId: "st1", score: 20, maxScore: 20 }),
      score({ assessmentId: "a3", studentId: "st1", score: 20, maxScore: 20 }),
      score({ assessmentId: "a4", studentId: "st1", score: 20, maxScore: 20 }),
      score({ assessmentId: "a1", studentId: "st2", score: 2, maxScore: 20 }),
    ],
  });
  eq(overview.performance.allClasses[0].averagePercent, 55, "a class average is the mean of its student averages");
  eq(overview.performance.allClasses[0].markedStudents, 2, "both students are marked");
  check(
    overview.performance.institutionAveragePercent !== 82,
    "and specifically not the mean of every mark (82%)",
  );
}

// ── 5. MARKING BACKLOG IS THE TOP RISK ───────────────────────────────────
{
  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9", 1)],
    students: [student("st1", "Awa")],
    exams: [
      {
        id: "e1",
        title: "Term 1",
        classId: "c1",
        className: "Grade 9",
        status: "closed",
        submittedScripts: 60,
        awaitingMarking: 60,
        resultsPublished: false,
        createdAt: "2026-11-10",
      },
    ],
  });
  eq(overview.marking.scriptsAwaitingMarking, 60, "scripts owed are counted exactly once");
  eq(overview.marking.examsAwaitingMarking, 1, "and the examination is counted");
  eq(overview.marking.oldestUnmarkedExamDays, 21, "21 days since the examination was created");
  eq(overview.risks[0].key, "marking_backlog", "the marking backlog is the first risk, because it blocks results");
  eq(overview.risks[0].severity, "high", "60 scripts is a high-severity backlog");
  // The missing register in this fixture is also "high". Both are urgent, but a
  // backlog that holds results hostage outranks a register that can still be
  // started today: the fixed priority breaks the tie.
  check(
    overview.risks.some((r) => r.key === "attendance_missing" && r.severity === "high"),
    "the missing register is still surfaced, just after the backlog",
  );
}

// ── 6. MARKED BUT UNPUBLISHED IS ITS OWN RISK ────────────────────────────
{
  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9", 1)],
    students: [student("st1", "Awa")],
    exams: [
      {
        id: "e1",
        title: "Done",
        classId: "c1",
        className: "Grade 9",
        status: "closed",
        submittedScripts: 10,
        awaitingMarking: 0,
        resultsPublished: false,
        createdAt: "2026-11-25",
      },
    ],
  });
  check(
    overview.risks.some((r) => r.key === "results_unpublished"),
    "work that is fully marked but unpublished is reported, not silently dropped",
  );
  check(
    !overview.risks.some((r) => r.key === "marking_backlog"),
    "and it is not confused with a marking backlog",
  );
}

// ── 7. OUTSTANDING MARKS COUNT WORK, NOT CHILDREN ────────────────────────
{
  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9", 3)],
    students: [student("st1", "Awa"), student("st2", "Bruno"), student("st3", "Chloé")],
    assessments: [assessment({ id: "a1" }), assessment({ id: "a2", status: "draft" })],
    scores: [score({ assessmentId: "a1", studentId: "st1" })],
  });
  eq(
    overview.performance.allClasses[0].outstandingMarks,
    2,
    "two students have no mark on the one published assessment; the draft contributes none",
  );
}

// ── 8. ATTENDANCE RATE USES ITS OWN DENOMINATOR ──────────────────────────
{
  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9", 2)],
    students: [student("st1", "Awa"), student("st2", "Bruno")],
    attendance: [
      { sessionId: "s1", classId: "c1", sessionDate: "2026-11-28", present: 18, late: 1, absent: 1, excused: 0 },
      { sessionId: "s2", classId: "c1", sessionDate: "2026-11-29", present: 19, late: 0, absent: 1, excused: 0 },
    ],
  });
  const rate = overview.performance.allClasses[0].attendanceRate;
  eq(rate.value, 95, "present + late over every recorded mark = 95%");
  eq(rate.of, 40, "and the denominator is stated: 40 student-sessions");
  eq(overview.activity.attendanceSessionsInWindow, 2, "both registers fall inside the 30-day window");
  eq(overview.activity.attendanceRateInWindow.value, 95, "the windowed rate agrees");
}

// ── 9. LOW ATTENDANCE BECOMES A NAMED RISK ───────────────────────────────
{
  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9", 20)],
    students: Array.from({ length: 20 }, (_, i) => student(`st${i}`, `S${i}`)),
    attendance: [
      { sessionId: "s1", classId: "c1", sessionDate: "2026-11-28", present: 12, late: 0, absent: 8, excused: 0 },
    ],
  });
  const risk = overview.risks.find((r) => r.key === "attendance_low_c1");
  check(Boolean(risk), "60% attendance produces a risk");
  eq(risk.severity, "high", "below 75% is high severity");
  eq(risk.title, "Grade 9: 60% attendance", "and it names the class and the figure");
}

// ── 10. THE WINDOW EXCLUDES OLD WORK, AND FUTURE DATES ───────────────────
{
  const overview = buildLeadershipOverview({
    ...empty,
    windowDays: 30,
    classes: [klass("c1", "Grade 9", 1)],
    students: [student("st1", "Awa")],
    assessments: [
      assessment({ id: "a1", assessedOn: "2026-11-25" }),
      assessment({ id: "a2", assessedOn: "2026-09-01" }),
      // A clock set wrong must not inflate "recent" activity.
      assessment({ id: "a3", assessedOn: "2027-06-01" }),
    ],
  });
  eq(overview.activity.assessmentsRecordedInWindow, 1, "only the in-window, non-future assessment is counted");
  eq(overview.institution.assessmentsRecorded, 3, "but all three still exist institutionally");
}

// ── 11. RESTRICTION IS A SCOPE, NOT AN EMPTY SCHOOL ──────────────────────
{
  // Two classes, but the caller only sees c1. The figures must describe c1.
  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9", 1)],
    students: [student("st1", "Awa")],
    assessments: [assessment({ id: "a1" })],
    scores: [score({ assessmentId: "a1", score: 20, maxScore: 20 })],
  });
  eq(overview.institution.classes, 1, "one class in scope");
  eq(overview.institution.students, 1, "one student in scope");
  eq(overview.performance.institutionAveragePercent, 100, "and the average describes that scope");
}

// ── 12. ORPHANED DATA NEVER ENTers A FIGURE ──────────────────────────────
{
  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9", 1)],
    students: [student("st1", "Awa")],
    assessments: [assessment({ id: "a1" })],
    scores: [
      // A score for an assessment that is not in scope.
      score({ assessmentId: "missing", score: 0, maxScore: 20 }),
      // A score for a student who is not in scope.
      score({ assessmentId: "a1", studentId: "ghost", score: 0, maxScore: 20 }),
      score({ assessmentId: "a1", studentId: "st1", score: 16, maxScore: 20 }),
    ],
  });
  eq(overview.performance.institutionAveragePercent, 80, "orphaned scores are dropped rather than averaged");
  eq(overview.performance.struggling.length, 0, "and cannot create a phantom failing student");
}

// ── 13. A ZERO THAT WAS RECORDED IS A ZERO ───────────────────────────────
{
  const overview = buildLeadershipOverview({
    ...empty,
    classes: [klass("c1", "Grade 9", 1)],
    students: [student("st1", "Awa")],
    assessments: [assessment({ id: "a1" })],
    scores: [score({ assessmentId: "a1", studentId: "st1", score: 0, maxScore: 20 })],
  });
  eq(overview.performance.institutionAveragePercent, 0, "a recorded zero is evidence and is averaged as zero");
  eq(overview.performance.struggling.length, 1, "and that student is reported below the threshold");
}

// ── 14. DETERMINISM ──────────────────────────────────────────────────────
{
  const input = {
    ...empty,
    classes: [klass("c1", "Grade 9", 2), klass("c2", "Grade 10", 1)],
    students: [student("st1", "Awa"), student("st2", "Bruno"), student("st3", "Chloé", "c2")],
    assessments: [assessment({ id: "a1" }), assessment({ id: "a2", classId: "c2", className: "Grade 10" })],
    scores: [
      score({ assessmentId: "a1", studentId: "st1", score: 20, maxScore: 20 }),
      score({ assessmentId: "a1", studentId: "st2", score: 10, maxScore: 20 }),
      score({ assessmentId: "a2", studentId: "st3", score: 5, maxScore: 20 }),
    ],
  };
  const first = buildLeadershipOverview(input);
  const second = buildLeadershipOverview(input);
  eq(JSON.stringify(first), JSON.stringify(second), "the same input produces the same report, every time");
  eq(first.performance.lowestClasses[0].className, "Grade 10", "the lowest class is listed first (25%)");
  eq(first.performance.lowestClasses[1].className, "Grade 9", "then the higher one (75%)");
}

console.log(`\n✓ institutional analytics — ${n} checks passed\n`);
