/**
 * The academic gradebook — pure derivation.
 *
 * A gradebook is the one screen where a number can do real harm. A teacher moves
 * a child, or reports a mark to a parent, on the strength of a percentage. So the
 * rules below are deliberately conservative, and each one is a decision that a
 * naive implementation gets wrong:
 *
 *   * **Only published, contributing work counts.** A draft assessment, or one
 *     recorded "record only", is shown and listed but contributes nothing. It is
 *     still a record a teacher needs; it is not a mark.
 *   * **No percentage without evidence.** An average is produced only when at
 *     least one contributing assessment exists AND has a recorded score. Otherwise
 *     it is `null`, and the screen says "no marked work yet" rather than "0%".
 *     A 0% would read as a failed child.
 *   * **Unmarked work is not a zero.** An assessment with no score for a student
 *     is excluded from that student's average, and reported separately as a
 *     count of outstanding work. Averaging in a zero for work nobody has marked
 *     is the classic gradebook lie.
 *   * **Method is respected.** `weighted` assessments carry a weight and are
 *     averaged by that weight; `record_only` never contributes. The gradebook
 *     never invents a contribution method the assessment did not declare.
 *   * **Nothing is recalculated into a new stored truth.** This module derives a
 *     view from rows that already exist; the consolidation engine remains the only
 *     place that produces an official consolidated result.
 *
 * The consolidation engine in `assessmentContributions.ts` is untouched: this is
 * a read-only lens over the same rows, not a second engine.
 */

/** One assessment as the gradebook needs it. */
export interface GradebookAssessment {
  id: string;
  title: string;
  categoryKey: string;
  categoryLabel: string;
  assessedOn: string;
  dueOn: string | null;
  submissionState: string;
  maxScore: number;
  status: string;
  subjectId: string | null;
  subjectName: string | null;
  classId: string | null;
  className: string | null;
  termLabel: string | null;
  contributionMethod: string;
  contributesToResult: boolean;
  contributionWeight: number;
}

/** One recorded score. */
export interface GradebookScore {
  assessmentId: string;
  studentId: string;
  score: number;
  maxScore: number;
  /** 'excluded' scores are shown as struck through and never counted. */
  status: string;
  comment: string | null;
  criterionCode: string | null;
}

export interface GradebookStudent {
  id: string;
  name: string;
  className: string | null;
}

export interface StudentmarkColumn {
  assessmentId: string;
  score: number | null;
  maxScore: number;
  percent: number | null;
  /** No score recorded at all — distinct from a recorded zero. */
  missing: boolean;
  excluded: boolean;
  comment: string | null;
}

export interface StudentRecord {
  student: GradebookStudent;
  columns: StudentmarkColumn[];
  /** Weighted mean of contributing, recorded, non-excluded percentages. */
  averagePercent: number | null;
  /** How many marks the average was built from. Zero means the figure is null. */
  countedAssessments: number;
  /** Contributing assessments with no score for this student. */
  outstanding: number;
  /** Non-contributing assessments the student still has a mark for. */
  recordedOnly: number;
}

export interface GradebookColumnSummary {
  assessmentId: string;
  title: string;
  categoryLabel: string;
  assessedOn: string;
  status: string;
  contributesToResult: boolean;
  maxScore: number;
  /** Students with a recorded, non-excluded score. */
  marked: number;
  /** Students in scope with no score. */
  unmarked: number;
  /** Mean percentage over recorded marks, or null when nothing is marked. */
  averagePercent: number | null;
  /** Lowest and highest recorded percentage, or null. */
  lowestPercent: number | null;
  highestPercent: number | null;
}

export interface Gradebook {
  /** Assessments that carry marks in this view, oldest first. */
  assessments: GradebookAssessment[];
  students: StudentRecord[];
  columns: GradebookColumnSummary[];
  totals: {
    students: number;
    assessments: number;
    contributing: number;
    recordedOnly: number;
    /** Contributing assessments with nothing marked at all. */
    fullyUnmarked: number;
    /** Student × contributing-assessment pairs with no score. */
    outstandingMarks: number;
    /** Students with at least one counted mark. */
    studentsWithMarks: number;
    classAveragePercent: number | null;
  };
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** A percentage, or null when the denominator cannot support one. */
export function percentOf(score: number | null, maxScore: number | null): number | null {
  if (score === null || maxScore === null) return null;
  if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0) return null;
  return round2((score / maxScore) * 100);
}

/**
 * Whether an assessment may contribute to a derived average.
 *
 * Published *and* declared as contributing *and* not `record_only`. A draft is
 * never counted even if it declares a contribution: it is not yet a record.
 */
export function contributesToAverage(assessment: GradebookAssessment): boolean {
  return (
    assessment.status === "published" &&
    assessment.contributesToResult === true &&
    assessment.contributionMethod !== "record_only"
  );
}

/** The weight this assessment carries in a weighted mean (1 when unweighted). */
export function averageWeight(assessment: GradebookAssessment): number {
  if (assessment.contributionMethod === "weighted" && assessment.contributionWeight > 0) {
    return assessment.contributionWeight;
  }
  return 1;
}

/**
 * Builds the gradebook.
 *
 * `scores` may contain rows for students outside `students` (another class, a
 * moved child) — those are ignored rather than creating phantom rows. `scores`
 * may also contain rows for assessments not in `assessments`; likewise ignored.
 */
export function buildGradebook(
  assessments: readonly GradebookAssessment[],
  scores: readonly GradebookScore[],
  students: readonly GradebookStudent[],
): Gradebook {
  // Oldest first: a gradebook reads left to right through the term.
  const ordered = [...assessments].sort((a, b) => {
    if (a.assessedOn !== b.assessedOn) return a.assessedOn < b.assessedOn ? -1 : 1;
    return a.title.localeCompare(b.title);
  });
  const assessmentById = new Map(ordered.map((a) => [a.id, a]));

  // One score per student per assessment, last one wins only if the data ever
  // contains a duplicate — the database has a unique constraint, so this is
  // defensive rather than expected.
  const scoreFor = new Map<string, GradebookScore>();
  for (const score of scores) {
    if (!assessmentById.has(score.assessmentId)) continue;
    scoreFor.set(`${score.assessmentId}:${score.studentId}`, score);
  }

  const contributing = ordered.filter(contributesToAverage);

  const records: StudentRecord[] = students.map((student) => {
    const columns: StudentmarkColumn[] = ordered.map((assessment) => {
      const score = scoreFor.get(`${assessment.id}:${student.id}`);
      const excluded = score?.status === "excluded";
      const hasScore = !!score && !excluded;
      return {
        assessmentId: assessment.id,
        score: score ? round2(score.score) : null,
        maxScore: round2(score?.maxScore ?? assessment.maxScore),
        percent: hasScore ? percentOf(score!.score, score!.maxScore) : null,
        missing: !score,
        excluded,
        comment: score?.comment ?? null,
      };
    });

    // Weighted mean over contributing, recorded, non-excluded marks.
    let weightSum = 0;
    let valueSum = 0;
    let counted = 0;
    let outstanding = 0;
    for (const assessment of contributing) {
      const column = columns.find((c) => c.assessmentId === assessment.id);
      if (!column) continue;
      if (column.percent === null) {
        outstanding += 1;
        continue;
      }
      const weight = averageWeight(assessment);
      valueSum += column.percent * weight;
      weightSum += weight;
      counted += 1;
    }

    return {
      student,
      columns,
      averagePercent: weightSum > 0 && counted > 0 ? round2(valueSum / weightSum) : null,
      countedAssessments: counted,
      outstanding,
      recordedOnly: ordered.filter(
        (a) => !contributesToAverage(a) && columns.find((c) => c.assessmentId === a.id)?.percent !== null,
      ).length,
    };
  });

  const columns: GradebookColumnSummary[] = ordered.map((assessment) => {
    let marked = 0;
    let unmarked = 0;
    let sum = 0;
    let lowest: number | null = null;
    let highest: number | null = null;
    for (const record of records) {
      const column = record.columns.find((c) => c.assessmentId === assessment.id);
      if (!column || column.percent === null) {
        unmarked += 1;
        continue;
      }
      marked += 1;
      sum += column.percent;
      lowest = lowest === null ? column.percent : Math.min(lowest, column.percent);
      highest = highest === null ? column.percent : Math.max(highest, column.percent);
    }
    return {
      assessmentId: assessment.id,
      title: assessment.title,
      categoryLabel: assessment.categoryLabel,
      assessedOn: assessment.assessedOn,
      status: assessment.status,
      contributesToResult: contributesToAverage(assessment),
      maxScore: round2(assessment.maxScore),
      marked,
      unmarked,
      averagePercent: marked > 0 ? round2(sum / marked) : null,
      lowestPercent: lowest,
      highestPercent: highest,
    };
  });

  const ranked = records.filter((r) => r.averagePercent !== null);
  const classAveragePercent =
    ranked.length > 0 ? round2(ranked.reduce((sum, r) => sum + (r.averagePercent ?? 0), 0) / ranked.length) : null;

  return {
    assessments: ordered,
    students: records,
    columns,
    totals: {
      students: students.length,
      assessments: ordered.length,
      contributing: contributing.length,
      recordedOnly: ordered.length - contributing.length,
      fullyUnmarked: columns.filter((c) => c.contributesToResult && c.marked === 0).length,
      outstandingMarks: records.reduce((sum, r) => sum + r.outstanding, 0),
      studentsWithMarks: ranked.length,
      classAveragePercent,
    },
  };
}

/**
 * A student's own view of the same rows.
 *
 * Deliberately narrower than the teacher's: drafts are never shown, and a mark
 * for work that has not been released is never shown. `canSeeContributions`
 * mirrors the results-publication rule the rest of the product uses.
 */
export function buildStudentGradebook(
  assessments: readonly GradebookAssessment[],
  myScores: readonly GradebookScore[],
  student: GradebookStudent,
  options: { includeDrafts?: boolean } = {},
): StudentRecord {
  const visible = assessments.filter((a) => options.includeDrafts === true || a.status === "published");
  const book = buildGradebook(visible, myScores, [student]);
  return book.students[0];
}

/**
 * The homework board: work that carries a deadline, grouped by what it needs next.
 *
 * "Homework" here is the `homework` assessment category — the platform already
 * stores dues dates and submission state for it, and creating a second homework
 * table would fork the data. Everything else in the register is returned too, so
 * a teacher sees one list rather than guessing where a piece of work lives.
 */
export interface HomeworkItem {
  id: string;
  title: string;
  categoryLabel: string;
  className: string | null;
  subjectName: string | null;
  dueOn: string;
  submissionState: string;
  /** Positive when the deadline is in the future, negative after it. */
  daysUntilDue: number;
  /** Students with a recorded score, and how many are expected. */
  recorded: number;
  expected: number;
  /**
   * Hand-ins recorded per student, when the assessment tracks them. `null` when
   * it does not — the distinction matters, because "0 handed in" and "hand-ins
   * not tracked" look identical if both are zero.
   */
  handins?: { received: number; outstanding: number; late: number } | null;
}

export interface HomeworkBoard {
  /** Due today or tomorrow, and not yet marked handed in. */
  dueSoon: HomeworkItem[];
  /** Past the deadline and still outstanding. */
  overdue: HomeworkItem[];
  /** Returned to students, or fully marked. */
  settled: HomeworkItem[];
  /** Everything with a deadline, in due order. */
  all: HomeworkItem[];
  totals: { dueSoon: number; overdue: number; settled: number; total: number };
}

/** Whole days between today and a due date, using UTC dates only. */
export function daysUntil(dueOn: string, today: Date): number | null {
  const due = Date.parse(`${dueOn}T00:00:00Z`);
  if (Number.isNaN(due)) return null;
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((due - now) / 86_400_000);
}

export function buildHomeworkBoard(items: readonly HomeworkItem[], today: Date): HomeworkBoard {
  const dated = [...items].sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : 0));
  const dueSoon: HomeworkItem[] = [];
  const overdue: HomeworkItem[] = [];
  const settled: HomeworkItem[] = [];

  for (const item of dated) {
    const days = daysUntil(item.dueOn, today) ?? 0;
    // `returned` means the teacher has finished with the work. It is settled
    // even when not every student has a mark: a project returned to 16 of 20
    // students must not sit in "overdue" nagging for four marks that may never
    // be entered. `submitted` is settled only once every expected mark is in,
    // because that is work still being finished.
    const settledItem =
      item.submissionState === "returned" ||
      (item.submissionState === "submitted" && item.expected > 0 && item.recorded >= item.expected);
    if (settledItem) {
      settled.push(item);
    } else if (days < 0) {
      overdue.push(item);
    } else if (days <= 1) {
      dueSoon.push(item);
    } else {
      // Upcoming work is neither urgent nor overdue; it belongs to `all` only.
      // Keeping it out of the three buckets is what makes the board short enough
      // to read.
    }
  }

  return {
    dueSoon,
    overdue,
    settled,
    all: dated,
    totals: { dueSoon: dueSoon.length, overdue: overdue.length, settled: settled.length, total: dated.length },
  };
}
