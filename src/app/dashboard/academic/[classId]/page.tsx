import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { loadClassWorkspace } from "@/lib/classWorkspaceServer";
import { DashboardMetricStrip, DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink, Card, DataTable, EmptyState } from "@/components/ui";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, CalendarCheck, ClipboardList, Users } from "lucide-react";

export const metadata: Metadata = { title: "Class workspace" };
export const dynamic = "force-dynamic";

const pct = (value: number | null) => (value === null ? "—" : `${value}%`);

/**
 * One class, as a workspace rather than a set of tabs.
 *
 * Everything a teacher needs to answer "how is this class doing, and what needs
 * me?" is on one page: the roster with its marks, the assessments and their
 * publication state, the marking actually owed, the examinations, homework and
 * attendance. Each block links into the page that owns it — this hub never
 * becomes a second place to enter a mark.
 */
export default async function ClassWorkspacePage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "exam_results", "/dashboard?e=module");

  const admin = createAdminClient();
  const view = await loadClassWorkspace(admin, ctx, org.id, classId);
  // A class outside the caller's scope is not "an empty class": it is absent.
  if (!view) notFound();

  const { klass, students, assessments, marking, examinations, attendance, homework, teachers, subjects } = view;
  const marked = students.filter((s) => s.averagePercent !== null);
  const struggling = students.filter((s) => s.averagePercent !== null && s.averagePercent < 50);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <ButtonLink href="/dashboard/academic" variant="outline" className="min-h-11 text-xs">
          ← All classes
        </ButtonLink>
        <ButtonLink href={`/dashboard/gradebook?class=${klass.id}`} variant="outline" className="min-h-11 text-xs">
          Gradebook
        </ButtonLink>
        <ButtonLink href={`/dashboard/assessments`} variant="outline" className="min-h-11 text-xs">
          Assessments
        </ButtonLink>
        <ButtonLink href={`/dashboard/homework`} variant="outline" className="min-h-11 text-xs">
          Homework
        </ButtonLink>
        <ButtonLink href={`/dashboard/attendance?class=${klass.id}`} variant="outline" className="min-h-11 text-xs">
          Attendance
        </ButtonLink>
        <ButtonLink href={`/dashboard/exams`} variant="outline" className="min-h-11 text-xs">
          Examinations
        </ButtonLink>
      </div>

      <DashboardPageHeader
        breadcrumbs={[
          { label: "Academic", href: "/dashboard/academic" },
          { label: klass.name },
        ]}
        eyebrow="Academic · Class"
        title={klass.name}
        description={[
          klass.level,
          `${klass.studentCount} student${klass.studentCount === 1 ? "" : "s"}`,
          `${klass.subjectCount} subject${klass.subjectCount === 1 ? "" : "s"}`,
          teachers.length > 0 ? `taught by ${teachers.map((t) => t.name).join(", ")}` : "no teacher assigned",
        ]
          .filter(Boolean)
          .join(" · ")}
      />

      <DashboardMetricStrip
        items={[
          {
            label: "Class average",
            value: pct(assessments.averagePercent),
            hint:
              marked.length === 0
                ? "No marks recorded yet"
                : `${marked.length} of ${students.length} students marked`,
          },
          {
            label: "Marking owed",
            value: marking.awaiting,
            tone: marking.awaiting > 0 ? "gold" : "emerald",
            hint: marking.awaiting === 0 ? "Every script is marked" : `in ${marking.exams} exam(s)`,
          },
          {
            label: "Published assessments",
            value: assessments.published,
            hint: `${assessments.draft} draft · ${assessments.contributing} counted`,
          },
          {
            label: "Attendance",
            value: attendance.presentRate === null ? "—" : `${attendance.presentRate}%`,
            tone:
              attendance.presentRate !== null && attendance.presentRate < 85
                ? "danger"
                : attendance.presentRate !== null
                  ? "emerald"
                  : "default",
            hint:
              attendance.sessions === 0
                ? "No register recorded"
                : `${attendance.sessions} register(s)`,
          },
        ]}
      />

      {marking.firstHref && (
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4" data-marking-card>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-evergreen-950">
              {marking.awaiting} script{marking.awaiting === 1 ? "" : "s"} waiting for a mark
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              Next: {marking.firstExamTitle}. Opens that script, its response and its mark field on their own page, then
              the next unmarked one.
            </p>
          </div>
          <ButtonLink href={marking.firstHref} variant="gold" className="min-h-11">
            Mark the next script →
          </ButtonLink>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
              <Users className="h-4 w-4 text-evergreen-700" aria-hidden /> Students
            </h2>
            <Badge tone={struggling.length > 0 ? "amber" : "gray"}>
              {struggling.length} below 50%
            </Badge>
          </div>
          {students.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">No active enrolment in this class.</p>
          ) : (
            <div className="mt-3"><DataTable head={["Student", "Average", "Owed"]}>
              {students.map((student) => (
                <tr key={student.id}>
                  <td>
                    <Link
                      href={`/dashboard/students/${student.id}`}
                      className="font-medium text-evergreen-800 underline-offset-2 hover:underline"
                    >
                      {student.name}
                    </Link>
                  </td>
                  <td className="tabular-nums">
                    {student.averagePercent === null ? (
                      <span className="text-ink-soft" title="No marked assessment yet">
                        —
                      </span>
                    ) : (
                      <Badge tone={student.averagePercent >= 70 ? "green" : student.averagePercent >= 50 ? "amber" : "red"}>
                        {student.averagePercent}%
                      </Badge>
                    )}
                  </td>
                  <td className="tabular-nums text-ink-soft">{student.outstanding}</td>
                </tr>
              ))}
            </DataTable></div>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
            <ClipboardList className="h-4 w-4 text-evergreen-700" aria-hidden /> Assessments
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            {[
              ["Recorded", assessments.total],
              ["Published", assessments.published],
              ["Draft", assessments.draft],
              ["Count towards a result", assessments.contributing],
              ["With a deadline", assessments.withDeadline],
              ["Homework overdue", homework.overdue],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-lg bg-cream px-3 py-2">
                <dt className="text-xs text-ink-soft">{label}</dt>
                <dd className="font-display text-xl font-semibold text-evergreen-950">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-ink-soft">
            Homework: {homework.handedIn} handed in, {homework.outstanding} outstanding. Marks are entered on each
            assessment&apos;s own page — this workspace only reports them.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ButtonLink href="/dashboard/assessments" variant="outline" className="min-h-11 text-xs">
              Record an assessment
            </ButtonLink>
            <ButtonLink href={`/dashboard/gradebook?class=${klass.id}`} variant="outline" className="min-h-11 text-xs">
              Open gradebook
            </ButtonLink>
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">Examinations</h2>
        {examinations.length === 0 ? (
          <EmptyState
            title="No examination for this class"
            body="Examinations appear here once one is created against this class, with its marking progress and publication state."
          />
        ) : (
          <div className="mt-3"><DataTable head={["Examination", "Status", "Scripts", "Awaiting marking", "Results"]}>
            {examinations.map((exam) => (
              <tr key={exam.id}>
                <td>
                  <Link
                    href={`/dashboard/exams/${exam.id}`}
                    className="font-medium text-evergreen-800 underline-offset-2 hover:underline"
                  >
                    {exam.title}
                  </Link>
                  {exam.subjectName && <span className="ml-1 text-xs text-ink-soft">· {exam.subjectName}</span>}
                </td>
                <td>
                  <Badge tone={exam.status === "open" ? "green" : exam.status === "draft" ? "amber" : "gray"}>
                    {exam.status}
                  </Badge>
                </td>
                <td className="tabular-nums">{exam.submitted}</td>
                <td className="tabular-nums">
                  {exam.awaitingMarking === 0 ? (
                    <span className="text-ink-soft">none</span>
                  ) : (
                    <Badge tone="gold">{exam.awaitingMarking}</Badge>
                  )}
                </td>
                <td>
                  <Badge tone={exam.resultsPublished ? "green" : "gray"}>
                    {exam.resultsPublished ? "published" : "not published"}
                  </Badge>
                </td>
              </tr>
            ))}
          </DataTable></div>
        )}
      </Card>

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
            <CalendarCheck className="h-4 w-4 text-evergreen-700" aria-hidden /> Attendance
          </h2>
          <ButtonLink href={`/dashboard/attendance?class=${klass.id}`} variant="outline" className="min-h-11 text-xs">
            Open the register
          </ButtonLink>
        </div>
        {attendance.sessions === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">
            No register has been taken for this class yet. Attendance is recorded on the attendance page; this card only
            reports it.
          </p>
        ) : (
          <>
            <p className="mt-1 text-xs text-ink-soft">
              {attendance.presentRate === null
                ? "Registers exist but have no student rows yet."
                : `${attendance.presentRate}% of marks were present or late across ${attendance.sessions} register(s).`}{" "}
              Last register: {attendance.lastSessionOn}.
            </p>
            {attendance.absences.length > 0 && (
              <div className="mt-3"><DataTable head={["Student", "Absences", "Late", "Sessions recorded"]}>
                {attendance.absences.map((row) => (
                  <tr key={row.studentId}>
                    <td>
                      <Link
                        href={`/dashboard/students/${row.studentId}`}
                        className="font-medium text-evergreen-800 underline-offset-2 hover:underline"
                      >
                        {row.name}
                      </Link>
                    </td>
                    <td className="tabular-nums">
                      {row.absent > 0 ? <Badge tone={row.absent >= 3 ? "red" : "amber"}>{row.absent}</Badge> : "—"}
                    </td>
                    <td className="tabular-nums">{row.late || "—"}</td>
                    <td className="tabular-nums text-ink-soft">{row.total}</td>
                  </tr>
                ))}
              </DataTable></div>
            )}
          </>
        )}
      </Card>

      {subjects.length > 0 && (
        <Card className="p-4">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Subjects</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {subjects.map((subject) => (
              <Link
                key={subject.id}
                href={`/dashboard/gradebook?class=${klass.id}&subject=${subject.id}`}
                className="inline-flex min-h-11 items-center rounded-lg border border-evergreen-900/20 px-3 text-sm text-evergreen-800 hover:bg-cream"
              >
                {subject.name}
                {subject.code && <span className="ml-1 text-xs text-ink-soft">({subject.code})</span>}
              </Link>
            ))}
          </div>
        </Card>
      )}

      <p className="flex items-start gap-2 text-xs text-ink-soft">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          Every figure here is a count of rows that exist or a value the gradebook already derives. A student with no
          mark is shown as “—” and left out of the class average rather than counted as zero.
        </span>
      </p>
    </div>
  );
}
