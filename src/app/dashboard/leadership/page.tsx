import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { loadInstitutionOverview } from "@/lib/institutionServer";
import { integrationStatus } from "@/lib/integrationStatus";
import { HorizontalBarChart } from "@/components/charts/InteractiveCharts";
import { DashboardFilterBar, DashboardMetricStrip, DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink, Card, DataTable, EmptyState, Select } from "@/components/ui";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { AlertTriangle, GraduationCap, Plug, TrendingDown } from "lucide-react";
import { PageNavigation } from "@/components/PageNavigation";

export const metadata: Metadata = { title: "Leadership" };
export const dynamic = "force-dynamic";

const pct = (value: number | null) => (value === null ? "—" : `${value}%`);
const SEVERITY_TONE = { high: "red", medium: "amber", low: "gray" } as const;

/**
 * The leadership workspace.
 *
 * Every figure on this page is computed from rows that exist, over a stated
 * population. Nothing is a decorative card: each tile answers "how many, out of
 * how many", and anything undefined renders as "—" rather than as zero. Risks at
 * the top are ordered by what actually blocks a school — unmarked scripts stop
 * results — not by what looks alarming.
 */
export default async function LeadershipPage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string; window?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const PAGE_SIZE = 25;
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "org_reports", "/dashboard?e=module");

  const today = new Date().toISOString().slice(0, 10);
  const windowDays = sp.window === "7" ? 7 : sp.window === "90" ? 90 : 30;

  const admin = createAdminClient();
  const view = await loadInstitutionOverview(admin, ctx, org.id, {
    today,
    windowDays,
    classId: sp.class,
  });
  if (!view) redirect("/dashboard?e=forbidden");

  const { institution, performance, activity, marking, risks } = view;
  const selectedClass = view.classes.find((c) => c.id === sp.class);

  // Ordered lowest average first — the classes that need a conversation — and
  // paged, because a group of schools can have hundreds of classes and a table
  // that renders all of them is slow to paint and impossible to read.
  // A class with no average sorts last rather than first: "unmarked" is not
  // "worst", and it must not top a list of classes that need attention.
  const integrations = integrationStatus(process.env);

  const sortedClasses = [...performance.allClasses].sort(
    (a, b) => (a.averagePercent ?? 999) - (b.averagePercent ?? 999) || a.className.localeCompare(b.className),
  );

  const scoredClassBars = sortedClasses
    .filter((k) => k.averagePercent !== null)
    .slice(0, 6)
    .map((k) => ({
      id: k.classId,
      label: k.className,
      value: k.averagePercent ?? 0,
      valueLabel: `${k.averagePercent}%`,
      meta: `${k.markedStudents}/${k.studentCount} marked · ${k.assessmentsRecorded} assessments`,
      color: (k.averagePercent ?? 0) >= 70 ? "#0a5c36" : (k.averagePercent ?? 0) >= 50 ? "#c9a227" : "#b91c1c",
      href: `/dashboard/academic/${k.classId}`,
    }));

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Institution · Leadership"
        title={selectedClass ? `Leadership — ${selectedClass.name}` : "Leadership overview"}
        description="Academic activity across this institution, with every rate stated against its actual population. Undefined figures render as “—”, never as zero."
        actions={
          <span className="flex flex-wrap gap-2">
            <ButtonLink href="/dashboard/reports" variant="outline">
              Reports
            </ButtonLink>
            <ButtonLink href="/dashboard/gradebook" variant="outline">
              Gradebook
            </ButtonLink>
            <ButtonLink href="/dashboard/academic" variant="gold">
              Classes
            </ButtonLink>
            <a
              href={`/dashboard/leadership/export?window=${windowDays}${sp.class ? `&class=${sp.class}` : ""}`}
              className="inline-flex min-h-9 items-center rounded-xl border border-evergreen-900/18 bg-white px-3.5 text-xs font-semibold text-evergreen-900 transition hover:bg-cream"
            >
              Export CSV
            </a>
          </span>
        }
      />

      <DashboardFilterBar>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium text-ink-soft">
            Class
            <Select name="class" defaultValue={sp.class ?? ""} className="mt-1 min-w-48">
              <option value="">All classes in scope</option>
              {view.classes.map((klass) => (
                <option key={klass.id} value={klass.id}>
                  {klass.name}
                </option>
              ))}
            </Select>
          </label>
          <label className="text-xs font-medium text-ink-soft">
            Activity window
            <Select name="window" defaultValue={String(windowDays)} className="mt-1 min-w-40">
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </Select>
          </label>
          <button
            type="submit"
            className="inline-flex min-h-10 items-center rounded-xl bg-evergreen-800 px-4 text-xs font-semibold text-white transition hover:bg-evergreen-900"
          >
            Apply
          </button>
        </form>
      </DashboardFilterBar>

      {view.scope.restricted && (
        <p className="rounded-xl border border-amber-400/40 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950">
          You are scoped to your own classes: every figure below covers only those. Institution-wide totals belong to an
          administrator.
        </p>
      )}
      {view.scope.truncated.length > 0 && (
        <p className="rounded-xl bg-cream px-4 py-3 text-xs text-ink-soft">
          Showing a bounded slice: {view.scope.truncated.join(", ")} reached its limit. Narrow the class or the window to
          see older data.
        </p>
      )}

      <DashboardMetricStrip
        items={[
          {
            label: "Institution average",
            value: pct(performance.institutionAveragePercent),
            hint:
              performance.institutionAveragePercent === null
                ? "No published assessment has a mark yet."
                : "Mean of each student's counted average.",
          },
          {
            label: "Students",
            value: institution.students,
            hint: `across ${institution.classes} class${institution.classes === 1 ? "" : "es"}`,
          },
          {
            label: "Scripts awaiting marking",
            value: marking.scriptsAwaitingMarking,
            tone: marking.scriptsAwaitingMarking > 0 ? "gold" : "emerald",
            hint:
              marking.oldestUnmarkedExamDays === null
                ? "Nothing is waiting."
                : `oldest examination waiting ${marking.oldestUnmarkedExamDays} day(s)`,
          },
          {
            label: `Attendance (${view.windowDays}d)`,
            value: activity.attendanceRateInWindow === null ? "—" : `${activity.attendanceRateInWindow.value}%`,
            hint:
              activity.attendanceRateInWindow === null
                ? "No register filled in during this window."
                : `of ${activity.attendanceRateInWindow.of} student-sessions in ${activity.attendanceSessionsInWindow} register(s)`,
          },
        ]}
      />

      {scoredClassBars.length >= 2 && (
        <HorizontalBarChart
          title="Class average comparison (lowest first)"
          subtitle="Real counted averages across scored classes — click any class to open its academic detail."
          items={scoredClassBars}
          theme="org"
        />
      )}

      {risks.length > 0 && (
        <Card className="p-4">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
            <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden /> What needs attention
          </h2>
          <ul className="mt-3 space-y-2">
            {risks.slice(0, 8).map((risk) => (
              <li key={risk.key} className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-cream px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-evergreen-950">{risk.title}</p>
                  <p className="text-xs text-ink-soft">{risk.detail}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={SEVERITY_TONE[risk.severity]}>{risk.severity}</Badge>
                  {risk.href && (
                    <Link
                      href={risk.href}
                      className="inline-flex min-h-11 items-center text-xs font-medium text-evergreen-800 underline underline-offset-2"
                    >
                      Open
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="p-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
          <TrendingDown className="h-4 w-4 text-evergreen-700" aria-hidden /> Classes that need a conversation
        </h2>
        <p className="mt-1 text-xs text-ink-soft">
          Ordered lowest average first. A class average is the mean of its students&apos; counted averages, so a class
          with one assessment is not weighted the same as a class with ten.
        </p>
        {performance.allClasses.length === 0 ? (
          <EmptyState
            title="No class in scope"
            body="Create a class and record an assessment, and this table reports its performance against the others."
          />
        ) : (
          <div className="mt-3">
            <DataTable head={["Class", "Students", "Average", "Assessments", "Marks owed", "Attendance"]}>
              {sortedClasses
                .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
                .map((klass) => (
                  <tr key={klass.classId}>
                    <td>
                      <Link
                        href={`/dashboard/academic/${klass.classId}`}
                        className="font-medium text-evergreen-800 underline-offset-2 hover:underline"
                      >
                        {klass.className}
                      </Link>
                    </td>
                    <td className="tabular-nums">
                      {klass.studentCount}
                      <span className="ml-1 text-xs text-ink-soft">({klass.markedStudents} marked)</span>
                    </td>
                    <td className="tabular-nums">
                      {klass.averagePercent === null ? (
                        <span className="text-ink-soft">—</span>
                      ) : (
                        <Badge tone={klass.averagePercent >= 70 ? "green" : klass.averagePercent >= 50 ? "amber" : "red"}>
                          {klass.averagePercent}%
                        </Badge>
                      )}
                    </td>
                    <td className="tabular-nums">
                      {klass.assessmentsRecorded}
                      <span className="ml-1 text-xs text-ink-soft">({klass.assessmentsPublished} published)</span>
                    </td>
                    <td className="tabular-nums">
                      {klass.outstandingMarks > 0 ? <Badge tone="amber">{klass.outstandingMarks}</Badge> : "—"}
                    </td>
                    <td className="tabular-nums">
                      {klass.attendanceRate === null ? (
                        <span className="text-ink-soft">—</span>
                      ) : (
                        <span className={klass.attendanceRate.value < 85 ? "text-red-700" : ""}>
                          {klass.attendanceRate.value}%
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
            </DataTable>
            <PageNavigation
              page={page}
              pageSize={PAGE_SIZE}
              total={sortedClasses.length}
              pathname="/dashboard/leadership"
              query={{ class: sp.class, window: sp.window }}
              label="classes"
            />
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">By subject</h2>
          {performance.allSubjects.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">No subject has a recorded assessment yet.</p>
          ) : (
            <div className="mt-3">
              <DataTable head={["Subject", "Assessments", "Students", "Average"]}>
                {performance.allSubjects.map((subject) => (
                  <tr key={subject.subjectId}>
                    <td className="font-medium text-evergreen-950">{subject.subjectName}</td>
                    <td className="tabular-nums">{subject.assessments}</td>
                    <td className="tabular-nums">{subject.students}</td>
                    <td className="tabular-nums">
                      {subject.averagePercent === null ? (
                        <span className="text-ink-soft">—</span>
                      ) : (
                        <Badge tone={subject.averagePercent >= 70 ? "green" : subject.averagePercent >= 50 ? "amber" : "red"}>
                          {subject.averagePercent}%
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </DataTable>
            </div>
          )}
        </Card>

        <Card className="p-4">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
            <GraduationCap className="h-4 w-4 text-evergreen-700" aria-hidden /> Students below 50%
          </h2>
          <p className="mt-1 text-xs text-ink-soft">
            Only students with at least one published, counted mark appear here. A student with no mark is not failing —
            they are unmarked, and never zero.
          </p>
          {performance.struggling.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">No counted average is below 50%.</p>
          ) : (
            <div className="mt-3">
              <DataTable head={["Student", "Class", "Average"]}>
                {performance.struggling.map((student) => (
                  <tr key={student.studentId}>
                    <td>
                      <Link
                        href={`/dashboard/students/${student.studentId}`}
                        className="font-medium text-evergreen-800 underline-offset-2 hover:underline"
                      >
                        {student.name}
                      </Link>
                    </td>
                    <td className="text-ink-soft">{student.className ?? "—"}</td>
                    <td>
                      <Badge tone="red">{student.averagePercent}%</Badge>
                    </td>
                  </tr>
                ))}
              </DataTable>
            </div>
          )}
        </Card>
      </div>

      <Card className="p-4">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">Teacher activity</h2>
        <p className="mt-1 text-xs text-ink-soft">
          This is workload and publication discipline, not a teaching score. An assessment records who created and who
          published it; it does not record who taught the class, who marked a given script, or what the class looked
          like beforehand — so ranking teachers by their students&apos; averages would be an invention. Figures below are
          the activity that is actually recorded.
        </p>
        {view.teachers.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">No teaching assignment is recorded for the classes in scope.</p>
        ) : (
          <div className="mt-3">
            <DataTable
              head={["Teacher", "Classes", "Assessments entered", "Published", "Exams authored", "Scripts owed"]}
            >
              {view.teachers.map((teacher) => (
                <tr key={teacher.teacherId}>
                  <td className="font-medium text-evergreen-950">
                    {teacher.name}
                    {teacher.roles.length > 0 && (
                      <span className="ml-1 text-xs text-ink-soft">({teacher.roles.join(", ")})</span>
                    )}
                  </td>
                  <td className="max-w-64 truncate text-ink-soft">{teacher.classes.join(", ") || "—"}</td>
                  <td className="tabular-nums">{teacher.assessmentsRecorded}</td>
                  <td className="tabular-nums">{teacher.assessmentsPublished}</td>
                  <td className="tabular-nums">{teacher.examsAuthored}</td>
                  <td className="tabular-nums">
                    {teacher.scriptsAwaitingMarking > 0 ? (
                      <Badge tone="amber">{Math.round(teacher.scriptsAwaitingMarking)}</Badge>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
          <Plug className="h-4 w-4 text-evergreen-700" aria-hidden /> Integrations on this deployment
        </h2>
        <p className="mt-1 text-xs text-ink-soft">
          Stated once, so no tile on this page implies a capability the deployment does not have.
        </p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {integrations.map((integration) => (
            <li key={integration.key} className="rounded-lg bg-cream px-3 py-2">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-evergreen-950">
                {integration.label}
                <Badge tone={integration.state === "absent" ? "gray" : "green"}>
                  {integration.state === "built_in" ? "built in" : integration.state}
                </Badge>
              </p>
              <p className="mt-0.5 text-xs text-ink-soft">{integration.detail}</p>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-4">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">
          Activity in the last {view.windowDays} days
        </h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Assessments recorded", activity.assessmentsRecordedInWindow],
            ["Assessments published", activity.assessmentsPublishedInWindow],
            ["Attendance registers", activity.attendanceSessionsInWindow],
            ["Examinations created", activity.examsCreatedInWindow],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-lg bg-cream px-3 py-2">
              <dt className="text-xs text-ink-soft">{label}</dt>
              <dd className="font-display text-2xl font-semibold text-evergreen-950">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-ink-soft">
          Institution totals: {institution.assessmentsRecorded} assessment(s) recorded, {institution.assessmentsPublished}{" "}
          published, {institution.examsOpen} examination(s) open, {institution.resultsPublished} with published results.
        </p>
      </Card>
    </div>
  );
}
