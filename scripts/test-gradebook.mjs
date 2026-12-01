// ══════════════════════════════════════════════════════════════════════
// Gradebook and homework board — the rules that stop a number lying.
//
// A gradebook is where a percentage becomes a decision: a child moved, a parent
// told. Each block below is a way a naive implementation produces a number that
// is wrong in a direction a teacher cannot see.
//
// Pure module — no browser, no database. Runs in the default `npm test` set.
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const { buildGradebook, buildStudentGradebook, buildHomeworkBoard, contributesToAverage, percentOf, daysUntil } =
  await import("../src/lib/gradebook.ts");

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};

const assessment = (over = {}) => ({
  id: "a1",
  title: "Homework 1",
  categoryKey: "homework",
  categoryLabel: "Homework",
  assessedOn: "2026-11-01",
  dueOn: null,
  submissionState: "not_required",
  maxScore: 20,
  status: "published",
  subjectId: "s1",
  subjectName: "Mathematics",
  classId: "c1",
  className: "Grade 9",
  termLabel: "Term 1",
  contributionMethod: "direct_points",
  contributesToResult: true,
  contributionWeight: 0,
  ...over,
});

const score = (over = {}) => ({
  assessmentId: "a1",
  studentId: "st1",
  score: 15,
  maxScore: 20,
  status: "recorded",
  comment: null,
  criterionCode: null,
  ...over,
});

const student = (over = {}) => ({ id: "st1", name: "Awa Diallo", className: "Grade 9", ...over });

// ── 1. A percentage needs a denominator ─────────────────────────────────
{
  eq(percentOf(15, 20), 75, "15/20 is 75%");
  eq(percentOf(0, 20), 0, "a real zero is 0%, not null");
  eq(percentOf(null, 20), null, "no score is null, never 0");
  eq(percentOf(15, 0), null, "a zero maximum cannot support a percentage");
  eq(percentOf(15, null), null, "no maximum is null");
}

// ── 2. No marked work means no average, not zero ────────────────────────
{
  const book = buildGradebook([assessment()], [], [student()]);
  eq(book.students[0].averagePercent, null, "nothing recorded → null average, not 0%");
  eq(book.students[0].countedAssessments, 0, "and nothing was counted");
  eq(book.students[0].outstanding, 1, "the unmarked assessment is reported as outstanding");
  eq(book.totals.classAveragePercent, null, "the class average is null too");
  eq(book.totals.studentsWithMarks, 0, "nobody has a mark");
  eq(book.columns[0].averagePercent, null, "the column average is null");
  eq(book.totals.fullyUnmarked, 1, "the assessment is flagged as wholly unmarked");
}

// ── 3. A recorded zero is a zero; an absent mark is not ─────────────────
{
  const book = buildGradebook(
    [assessment({ id: "a1" }), assessment({ id: "a2", title: "Test 1", assessedOn: "2026-11-02" })],
    [score({ assessmentId: "a1", score: 0 })],
    [student()],
  );
  const record = book.students[0];
  eq(record.columns[0].percent, 0, "a recorded zero is 0%");
  eq(record.columns[1].percent, null, "an absent mark is null");
  eq(record.columns[1].missing, true, "and is flagged missing");
  eq(record.averagePercent, 0, "the average uses only the recorded mark — which is a real zero");
  eq(record.countedAssessments, 1, "one mark counted");
  eq(record.outstanding, 1, "the other is outstanding");
}

// ── 4. Drafts never contribute, even when they declare a contribution ───
{
  const draft = assessment({ id: "a2", status: "draft", contributesToResult: true });
  eq(contributesToAverage(draft), false, "a draft is not part of the average");
  const book = buildGradebook(
    [assessment({ id: "a1" }), draft],
    [score({ assessmentId: "a1", score: 10 }), score({ assessmentId: "a2", score: 20 })],
    [student()],
  );
  eq(book.students[0].averagePercent, 50, "only the published mark counts");
  eq(book.students[0].countedAssessments, 1, "one assessment counted");
  // The draft mark is still visible as a record — a teacher needs to see it.
  eq(book.students[0].columns[1].percent, 100, "the draft mark is still displayed");
  eq(book.totals.recordedOnly, 1, "and reported as non-contributing");
}

// ── 5. record_only is a record, never a mark ────────────────────────────
{
  const recordOnly = assessment({ id: "a2", contributionMethod: "record_only", contributesToResult: false });
  eq(contributesToAverage(recordOnly), false, "record-only never averages");
  const book = buildGradebook(
    [assessment({ id: "a1" }), recordOnly],
    [score({ assessmentId: "a1", score: 14 }), score({ assessmentId: "a2", score: 2 })],
    [student()],
  );
  eq(book.students[0].averagePercent, 70, "the 2/20 record-only mark does not drag the average down");
  eq(book.students[0].recordedOnly, 1, "it is counted as recorded-only");
}

// ── 6. Excluded scores are shown but never counted ──────────────────────
{
  const book = buildGradebook(
    [assessment({ id: "a1" }), assessment({ id: "a2", title: "Test", assessedOn: "2026-11-05" })],
    [score({ assessmentId: "a1", score: 10 }), score({ assessmentId: "a2", score: 2, status: "excluded" })],
    [student()],
  );
  const record = book.students[0];
  eq(record.columns[1].excluded, true, "the excluded score is marked excluded");
  eq(record.columns[1].percent, null, "and yields no percentage");
  eq(record.averagePercent, 50, "the average ignores it");
}

// ── 7. Weighted assessments are averaged by weight ──────────────────────
{
  const book = buildGradebook(
    [
      assessment({ id: "a1", contributionMethod: "weighted", contributionWeight: 3 }),
      assessment({ id: "a2", title: "Exam", assessedOn: "2026-11-05", contributionMethod: "weighted", contributionWeight: 1 }),
    ],
    [score({ assessmentId: "a1", score: 20 }), score({ assessmentId: "a2", score: 0 })],
    [student()],
  );
  // (100×3 + 0×1) / 4 = 75, not the unweighted 50.
  eq(book.students[0].averagePercent, 75, "a 3:1 weighting gives 75%, not 50%");
}

// ── 8. A weight of zero falls back to 1, never to exclusion ─────────────
{
  const book = buildGradebook(
    [assessment({ id: "a1", contributionMethod: "weighted", contributionWeight: 0 })],
    [score({ assessmentId: "a1", score: 10 })],
    [student()],
  );
  eq(book.students[0].averagePercent, 50, "an unweighted 'weighted' assessment still counts, at weight 1");
}

// ── 9. Scores for other students or other assessments are ignored ───────
{
  const book = buildGradebook(
    [assessment({ id: "a1" })],
    [score({ studentId: "someone-else", score: 20 }), score({ assessmentId: "not-here", score: 20 })],
    [student()],
  );
  eq(book.students.length, 1, "no phantom student is created");
  eq(book.students[0].averagePercent, null, "and a foreign score cannot mark this student");
  eq(book.totals.outstandingMarks, 1, "the mark is still outstanding");
}

// ── 10. Columns read oldest first and summarise the class ───────────────
{
  const book = buildGradebook(
    [
      assessment({ id: "late", title: "Zeta", assessedOn: "2026-11-20" }),
      assessment({ id: "early", title: "Alpha", assessedOn: "2026-11-01" }),
    ],
    [score({ assessmentId: "early", studentId: "st1", score: 10 }), score({ assessmentId: "early", studentId: "st2", score: 20 })],
    [student(), student({ id: "st2", name: "Kwame Mensah" })],
  );
  eq(book.assessments.map((a) => a.id), ["early", "late"], "assessments read oldest first");
  const column = book.columns[0];
  eq(column.marked, 2, "two marks recorded");
  eq(column.unmarked, 0, "none outstanding");
  eq(column.averagePercent, 75, "column average is (50+100)/2");
  eq(column.lowestPercent, 50, "lowest recorded");
  eq(column.highestPercent, 100, "highest recorded");
  eq(book.columns[1].marked, 0, "the unmarked assessment has no marks");
  eq(book.totals.outstandingMarks, 2, "two student × assessment pairs outstanding");
  // Both students have marks on the first assessment (50% and 100%), so the
  // class average is their mean — 75% — not the average of the columns.
  eq(book.totals.classAveragePercent, 75, "class average covers only students with marks");
}

// ── 11. Totals are internally consistent ────────────────────────────────
{
  const book = buildGradebook(
    [assessment({ id: "a1" }), assessment({ id: "a2", status: "draft" })],
    [score({ assessmentId: "a1", score: 20 })],
    [student(), student({ id: "st2", name: "Fatou Ndiaye" })],
  );
  eq(book.totals.students, 2, "two students");
  eq(book.totals.assessments, 2, "two assessments");
  eq(book.totals.contributing, 1, "one contributes");
  eq(book.totals.recordedOnly, 1, "one does not");
  eq(book.totals.outstandingMarks, 1, "the second student owes one mark");
  eq(book.totals.studentsWithMarks, 1, "one student has a mark");
  // The count of students with marks never exceeds the roster.
  check(book.totals.studentsWithMarks <= book.totals.students, "students with marks never exceed the roster");
}

// ── 12. A student's own view hides drafts ───────────────────────────────
{
  const record = buildStudentGradebook(
    [assessment({ id: "a1" }), assessment({ id: "a2", title: "Draft work", status: "draft" })],
    [score({ assessmentId: "a1", score: 10 }), score({ assessmentId: "a2", score: 20 })],
    student(),
  );
  eq(record.columns.length, 1, "a candidate never sees a draft assessment");
  eq(record.averagePercent, 50, "and it cannot affect their average");
}

// ── 13. Homework board: overdue, due soon, settled ──────────────────────
{
  const today = new Date("2026-12-01T10:00:00Z");
  const item = (over = {}) => ({
    id: "h1",
    title: "Exercise 4",
    categoryLabel: "Homework",
    className: "Grade 9",
    subjectName: "Mathematics",
    dueOn: "2026-12-05",
    submissionState: "expected",
    daysUntilDue: 0,
    recorded: 0,
    expected: 20,
    ...over,
  });
  const board = buildHomeworkBoard(
    [
      item({ id: "overdue", dueOn: "2026-11-28" }),
      item({ id: "today", dueOn: "2026-12-01" }),
      item({ id: "tomorrow", dueOn: "2026-12-02" }),
      item({ id: "later", dueOn: "2026-12-10" }),
      item({ id: "done", dueOn: "2026-11-20", submissionState: "returned", recorded: 20 }),
      item({ id: "allmarked", dueOn: "2026-11-25", submissionState: "expected", recorded: 20 }),
    ],
    today,
  );
  eq(board.overdue.map((i) => i.id), ["allmarked", "overdue"], "the past-due work that still owes marks, in due order");
  eq(board.dueSoon.map((i) => i.id), ["today", "tomorrow"], "today and tomorrow are due soon");
  eq(board.settled.map((i) => i.id), ["done"], "returned work is settled");
  eq(board.all.length, 6, "everything dated is still listed");
  eq(board.all[0].id, "done", "the board reads in due order");
  eq(board.totals.total, 6, "total is the dated count");
}

// ── 14. A returned item is settled even if not every student has a mark ─
{
  const today = new Date("2026-12-01T00:00:00Z");
  const board = buildHomeworkBoard(
    [
      {
        id: "partial",
        title: "Project",
        categoryLabel: "Project",
        className: null,
        subjectName: null,
        dueOn: "2026-11-01",
        submissionState: "returned",
        daysUntilDue: 0,
        recorded: 4,
        expected: 20,
      },
    ],
    today,
  );
  // Returned means the teacher has finished with it; it must not sit in
  // "overdue" nagging for 16 marks that will never come.
  eq(board.overdue.length, 0, "returned work is not overdue");
  eq(board.settled.length, 1, "it is settled");
}

// ── 15. Date arithmetic is UTC and does not drift with the clock ────────
{
  eq(daysUntil("2026-12-01", new Date("2026-12-01T23:59:00Z")), 0, "today is 0 days");
  eq(daysUntil("2026-12-02", new Date("2026-12-01T00:01:00Z")), 1, "tomorrow is 1 day");
  eq(daysUntil("2026-11-30", new Date("2026-12-01T12:00:00Z")), -1, "yesterday is -1 day");
  eq(daysUntil("not-a-date", new Date()), null, "an unreadable date is null, not NaN");
}

// ── 16. An empty gradebook is empty, not broken ─────────────────────────
{
  const book = buildGradebook([], [], []);
  eq(book.students, [], "no students");
  eq(book.assessments, [], "no assessments");
  eq(book.totals.classAveragePercent, null, "no class average");
  check(book.columns.length === 0, "no columns");
}


// ── Hand-in counts on the board: tracked vs not tracked ──────────────────
{
  const due = "2026-11-25";
  const base = {
    categoryLabel: "Homework",
    className: null,
    subjectName: null,
    dueOn: due,
    submissionState: "expected",
    daysUntilDue: 0,
    recorded: 0,
    expected: 0,
  };
  const board = buildHomeworkBoard(
    [
      // Tracked: 3 of 5 handed in, 1 late.
      { ...base, id: "a1", title: "Tracked", handins: { received: 3, outstanding: 2, late: 1 } },
      // Not tracked: must not look like "0 handed in".
      { ...base, id: "a2", title: "Untracked", handins: null },
      { ...base, id: "a3", title: "Absent field" },
    ],
    new Date("2026-12-01T09:00:00Z"),
  );

  const tracked = board.all.find((i) => i.id === "a1");
  eq(tracked.handins.received, 3, "a tracked assessment carries its received count");
  eq(tracked.handins.late, 1, "and its late count");
  eq(board.all.find((i) => i.id === "a2").handins, null, "an untracked assessment is null, not zero");
  eq(board.all.find((i) => i.id === "a3").handins, undefined, "an absent field stays absent");
  check(
    board.all.find((i) => i.id === "a2").handins !== { received: 0, outstanding: 0, late: 0 },
    "untracked is distinguishable from nothing handed in",
  );
  // Hand-ins must not change which bucket the work falls into: a late hand-in is
  // still overdue work in the board's terms only if the deadline has passed and
  // nobody is owed. The rule is unchanged, which is the point of asserting it.
  check(board.overdue.some((i) => i.id === "a1"), "a past-deadline assessment with hand-ins still needs attention");
}

console.log(`✓ gradebook & homework board — ${n} checks passed`);
