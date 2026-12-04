import { Badge, Card, EmptyState } from "@/components/ui";
import type { Gradebook, StudentRecord } from "@/lib/gradebook";
import Link from "next/link";
import { AlertTriangle, ClipboardList, PenLine, Users } from "lucide-react";

/**
 * The gradebook grid: students down, assessments across, one average per student.
 *
 * Two rendering decisions carry the honesty of the screen:
 *
 *   * a missing mark renders as a dash in a muted cell, never as "0" — the
 *     difference between "not marked" and "scored nothing" is the difference
 *     between a clerical gap and a failed child;
 *   * a student's average with nothing counted renders as "—" with a reason, not
 *     as 0%.
 */

function pct(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 10) / 10}%`;
}

/** A traffic tone that is about the mark, not about the child. */
function tone(percent: number | null): "green" | "gold" | "red" | "gray" {
  if (percent === null) return "gray";
  if (percent >= 70) return "green";
  if (percent >= 50) return "gold";
  return "red";
}

export function GradebookTable({
  gradebook,
  studentHref,
}: {
  gradebook: Gradebook;
  /** Where a student's name leads. `/dashboard/students/[id]` in the app. */
  studentHref?: (studentId: string) => string;
}) {
  const { assessments, students, columns, totals } = gradebook;

  if (students.length === 0 || assessments.length === 0) {
    return (
      <EmptyState
        title={students.length === 0 ? "No students in this view" : "No assessments in this view"}
        body={
          students.length === 0
            ? "Choose a class, or record an assessment against an individual student, and the marks appear here."
            : "Record a homework, test or project score and this grid fills in. Draft assessments are listed but never counted."
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <dl className="grid divide-y divide-evergreen-950/[0.07] overflow-hidden rounded-xl border border-evergreen-950/[0.09] bg-white shadow-[0_1px_2px_rgba(6,37,24,0.03)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="px-5 py-4">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-soft">Class average</dt>
          <dd className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-[#062518]">
            {pct(totals.classAveragePercent)}
          </dd>
          <p className="mt-1 text-xs text-ink-soft">
            {totals.studentsWithMarks === 0
              ? "Nothing marked yet"
              : `${totals.studentsWithMarks} of ${totals.students} students with marks`}
          </p>
        </div>
        <div className="px-5 py-4">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-soft">Assessments</dt>
          <dd className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-[#062518]">
            {totals.assessments}
          </dd>
          <p className="mt-1 text-xs text-ink-soft">
            {totals.contributing} counting · {totals.recordedOnly} record only
          </p>
        </div>
        <div className="px-5 py-4">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-soft">Marks outstanding</dt>
          <dd className={`mt-1.5 font-display text-2xl font-semibold tabular-nums ${totals.outstandingMarks > 0 ? "text-amber-800" : "text-[#062518]"}`}>
            {totals.outstandingMarks}
          </dd>
          <p className="mt-1 text-xs text-ink-soft">Unscored student × assessment cells</p>
        </div>
        <div className="px-5 py-4">
          <dt className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-soft">Nothing marked</dt>
          <dd className="mt-1.5 font-display text-2xl font-semibold tabular-nums text-ink-soft">
            {totals.fullyUnmarked}
          </dd>
          <p className="mt-1 text-xs text-ink-soft">Counting assessments without scores</p>
        </div>
      </dl>

      {totals.outstandingMarks > 0 && (
        <div role="status" className="flex items-start gap-2.5 rounded-xl border border-amber-300/60 bg-amber-50/75 px-4 py-3 text-[13px] text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <p>
            <strong>{totals.outstandingMarks} mark{totals.outstandingMarks === 1 ? "" : "s"} outstanding.</strong> A
            missing mark is left out of every average here rather than counted as zero — an unmarked student never looks
            like a failing one.
          </p>
        </div>
      )}

      {/* On a phone the grid is wider than the screen by design: the student
          column stays pinned and the marks scroll. Without this line the right
          edge simply looks truncated and the average is never discovered. */}
      <p className="text-xs text-ink-soft sm:hidden" data-scroll-hint="gradebook">
        Marks scroll sideways — the student column stays put and the average is at the end.
      </p>

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto" data-scroll-region="gradebook">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <caption className="sr-only">
              Gradebook: {students.length} students and {assessments.length} assessments, with each student&apos;s
              counted average
            </caption>
            <thead>
              <tr className="border-b border-evergreen-950/[0.09] bg-[#f2f4f0] text-left text-[11px] uppercase tracking-[0.06em] text-[#46574c]">
                <th scope="col" className="sticky left-0 z-10 min-w-[200px] border-r border-evergreen-950/[0.08] bg-[#f2f4f0] px-4 py-3 font-semibold">
                  Student
                </th>
                {columns.map((column) => (
                  <th
                    key={column.assessmentId}
                    scope="col"
                    className="min-w-[132px] px-3.5 py-3 font-semibold"
                    title={`${column.title} · ${column.categoryLabel} · ${column.assessedOn}${
                      column.contributesToResult ? "" : " · recorded only"
                    }`}
                  >
                    <span className="block max-w-[150px] truncate text-[#062518]">{column.title}</span>
                    <span className="mt-0.5 block font-normal normal-case tracking-normal text-[11px] text-ink-soft">
                      /{column.maxScore}
                      {column.contributesToResult ? "" : " · record only"}
                    </span>
                  </th>
                ))}
                <th scope="col" className="min-w-[116px] border-l border-evergreen-950/[0.08] bg-[#eef1ec] px-3.5 py-3 font-semibold text-[#062518]">
                  Average
                </th>
              </tr>
            </thead>
            <tbody>
              {students.map((record) => (
                <tr key={record.student.id} className="border-b border-evergreen-950/[0.07] last:border-0 hover:bg-[#f6faf7]">
                  <th scope="row" className="sticky left-0 z-10 border-r border-evergreen-950/[0.08] bg-white px-4 py-3 text-left font-medium">
                    {studentHref ? (
                      <Link
                        href={studentHref(record.student.id)}
                        className="font-semibold text-[#062518] underline-offset-2 hover:text-evergreen-800 hover:underline"
                      >
                        {record.student.name}
                      </Link>
                    ) : (
                      <span className="text-evergreen-950">{record.student.name}</span>
                    )}
                    {record.student.className && (
                      <span className="block text-xs font-normal text-ink-soft">{record.student.className}</span>
                    )}
                  </th>
                  {record.columns.map((cell) => (
                    <td key={cell.assessmentId} className="px-3 py-3 tabular-nums">
                      {cell.excluded ? (
                        <span className="text-ink-soft line-through" title="Excluded from the average">
                          {cell.score ?? "—"}
                        </span>
                      ) : cell.missing ? (
                        <span className="text-ink-soft" title="No mark recorded" aria-label="No mark recorded">
                          —
                        </span>
                      ) : (
                        <span className="text-evergreen-950">{cell.score}</span>
                      )}
                      {cell.comment && (
                        <span className="mt-0.5 block max-w-[150px] truncate text-[11px] text-ink-soft" title={cell.comment}>
                          {cell.comment}
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-3">
                    <Badge tone={tone(record.averagePercent)}>{pct(record.averagePercent)}</Badge>
                    {record.averagePercent === null ? (
                      <span className="mt-1 block text-[11px] text-ink-soft">
                        {record.outstanding > 0 ? `${record.outstanding} unmarked` : "no marked work"}
                      </span>
                    ) : (
                      <span className="mt-1 block text-[11px] text-ink-soft">
                        {record.countedAssessments} mark{record.countedAssessments === 1 ? "" : "s"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-4 text-xs text-ink-soft">
        <p className="font-semibold text-evergreen-900">How these figures are produced</p>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>Only published assessments that declare a contribution count towards an average. Drafts and record-only work are shown but never counted.</li>
          <li>A mark with no score is omitted from the average and reported as outstanding — it is never entered as zero.</li>
          <li>Weighted assessments are averaged by their own declared weight.</li>
          <li>This grid derives from the marks already recorded. The official consolidated result is still produced by the consolidation engine, which is unchanged.</li>
        </ul>
      </Card>
    </div>
  );
}

/** One student's academic record: their marks, newest first, plus what is owed. */
export function StudentRecordView({
  record,
  gradebook,
  assessmentHref,
}: {
  record: StudentRecord;
  gradebook: Gradebook;
  assessmentHref?: (assessmentId: string) => string;
}) {
  const withMarks = gradebook.assessments
    .map((assessment) => ({
      assessment,
      cell: record.columns.find((c) => c.assessmentId === assessment.id),
      column: gradebook.columns.find((c) => c.assessmentId === assessment.id),
    }))
    .sort((a, b) => (a.assessment.assessedOn < b.assessment.assessedOn ? 1 : -1));

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Average</p>
          <p className="mt-1 font-display text-2xl font-semibold text-evergreen-950">
            {pct(record.averagePercent)}
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            {record.averagePercent === null
              ? "No marked work yet — no average is claimed."
              : `From ${record.countedAssessments} mark${record.countedAssessments === 1 ? "" : "s"}.`}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Outstanding</p>
          <p className="mt-1 font-display text-2xl font-semibold text-evergreen-950">{record.outstanding}</p>
          <p className="mt-1 text-xs text-ink-soft">Work expecting a mark that has not been entered.</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Recorded only</p>
          <p className="mt-1 font-display text-2xl font-semibold text-evergreen-950">{record.recordedOnly}</p>
          <p className="mt-1 text-xs text-ink-soft">Marks kept as a record, not counted in the average.</p>
        </Card>
      </div>

      {withMarks.length === 0 ? (
        <EmptyState
          title="No assessments yet"
          body="When work is recorded for this student, it appears here in date order with the mark and any feedback."
        />
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-evergreen-900/10">
            {withMarks.map(({ assessment, cell }) => (
              <li key={assessment.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-evergreen-950">
                    {assessmentHref ? (
                      <Link
                        href={assessmentHref(assessment.id)}
                        className="text-evergreen-800 underline-offset-2 hover:underline"
                      >
                        {assessment.title}
                      </Link>
                    ) : (
                      assessment.title
                    )}
                  </p>
                  <p className="text-xs text-ink-soft">
                    {assessment.categoryLabel} · {assessment.assessedOn}
                    {assessment.subjectName ? ` · ${assessment.subjectName}` : ""}
                    {assessment.dueOn ? ` · due ${assessment.dueOn}` : ""}
                  </p>
                  {cell?.comment && <p className="mt-1 text-xs text-evergreen-900">“{cell.comment}”</p>}
                </div>
                <div className="text-right">
                  {cell?.excluded ? (
                    <Badge tone="gray">excluded</Badge>
                  ) : cell?.percent === null || !cell ? (
                    <Badge tone="gray">not marked</Badge>
                  ) : (
                    <Badge tone={tone(cell.percent)}>
                      {cell.score} / {cell.maxScore}
                    </Badge>
                  )}
                  <p className="mt-1 text-[11px] text-ink-soft">
                    {assessment.status === "published"
                      ? assessment.contributesToResult
                        ? "counts towards the result"
                        : "record only"
                      : "draft — not counted"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

/** The class overview: who is in it, what has been recorded, what is owed. */
export function ClassOverview({
  gradebook,
  className,
  classHref,
  marking,
}: {
  gradebook: Gradebook;
  className: string;
  classHref?: (studentId: string) => string;
  /**
   * Scripts the marking queue already says are owed, with the link to the
   * existing dedicated grading route. Read-only: this view never marks.
   */
  marking?: { awaiting: number; examCount: number; firstHref: string | null; firstExamTitle: string | null } | null;
}) {
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Users className="h-4 w-4 text-evergreen-700" aria-hidden />
          <p className="font-display text-lg font-semibold text-evergreen-950">{className}</p>
          <Badge tone="gray">{gradebook.totals.students} students</Badge>
          <Badge tone={gradebook.totals.outstandingMarks > 0 ? "gold" : "green"}>
            {gradebook.totals.outstandingMarks} marks outstanding
          </Badge>
        </div>
        <p className="mt-2 text-sm text-ink-soft">
          Class average {pct(gradebook.totals.classAveragePercent)} across {gradebook.totals.contributing} counting
          assessment{gradebook.totals.contributing === 1 ? "" : "s"}.
        </p>
      </Card>

      {marking && marking.awaiting > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4" data-marking-card>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-semibold text-evergreen-950">
              <PenLine className="h-4 w-4 text-evergreen-700" aria-hidden />
              {marking.awaiting} script{marking.awaiting === 1 ? "" : "s"} awaiting marking
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              In {marking.examCount} examination{marking.examCount === 1 ? "" : "s"}
              {marking.firstExamTitle ? ` · next: ${marking.firstExamTitle}` : ""}. Opening one shows that script, its
              response and its mark field on their own page, then the next unmarked script.
            </p>
          </div>
          {marking.firstHref && (
            <Link
              href={marking.firstHref}
              className="inline-flex min-h-11 items-center rounded-lg bg-evergreen-700 px-4 text-sm font-semibold text-white hover:bg-evergreen-800"
              data-marking-link
            >
              Mark the next script →
            </Link>
          )}
        </Card>
      )}

      {gradebook.totals.fullyUnmarked > 0 && (
        <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {gradebook.totals.fullyUnmarked} assessment{gradebook.totals.fullyUnmarked === 1 ? " has" : "s have"} no
            marks at all. They are listed, and left out of every average until a mark is entered.
          </span>
        </p>
      )}

      {gradebook.students.length === 0 ? (
        <EmptyState title="No students enrolled" body="Enrol students in this class to see their academic record here." />
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-evergreen-900/10">
            {gradebook.students.map((record) => (
              <li key={record.student.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  {classHref ? (
                    <Link
                      href={classHref(record.student.id)}
                      className="font-medium text-evergreen-800 underline-offset-2 hover:underline"
                    >
                      {record.student.name}
                    </Link>
                  ) : (
                    <span className="font-medium text-evergreen-950">{record.student.name}</span>
                  )}
                  <p className="text-xs text-ink-soft">
                    {record.countedAssessments} counted · {record.outstanding} outstanding
                  </p>
                </div>
                <Badge tone={tone(record.averagePercent)}>{pct(record.averagePercent)}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {gradebook.totals.assessments > 0 && (
        <Card className="p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-evergreen-950">
            <ClipboardList className="h-4 w-4 text-evergreen-700" aria-hidden /> Recent assessments
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {gradebook.columns
              .slice()
              .sort((a, b) => (a.assessedOn < b.assessedOn ? 1 : -1))
              .slice(0, 6)
              .map((column) => (
                <li key={column.assessmentId} className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-evergreen-950">{column.title}</span>
                  <span className="text-xs text-ink-soft">
                    {column.marked}/{column.marked + column.unmarked} marked · avg {pct(column.averagePercent)}
                  </span>
                </li>
              ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
