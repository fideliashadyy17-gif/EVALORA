import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { Logo } from "@/components/Logo";
import { SignOutButton } from "@/components/SignOutButton";
import { Badge, Card, EmptyState } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { daysUntil } from "@/lib/gradebook";
import { isLearnerRole } from "@/lib/roleRouting";
import { loadStudentAcademics } from "@/lib/studentAcademicsServer";
import { createAdminClient } from "@/lib/supabase/server";
import { AlertTriangle, Award, BookOpen, CalendarClock, CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Homework" };
export const dynamic = "force-dynamic";

function dueLabel(dueOn: string, today: Date): string {
  const days = daysUntil(dueOn, today);
  if (days === null) return dueOn;
  if (days < -1) return `${Math.abs(days)} days late`;
  if (days === -1) return "1 day late";
  if (days === 0) return "due today";
  if (days === 1) return "due tomorrow";
  return `due in ${days} days`;
}

/**
 * The learner's homework — deliberately separated from timed examinations so
 * homework deadlines and returned feedback are easy to scan.
 */
export default async function StudentHomeworkPage() {
  const ctx = await requireUser();
  if (ctx.profile.platform_role === "super_admin") redirect("/admin");
  const org = activeOrg(ctx);
  if (!org) redirect(ctx.memberships.length ? "/workspaces" : "/onboarding");
  if (!isLearnerRole(org.role)) redirect("/dashboard");
  if (org.status !== "active") {
    return (
      <main className="student-hub flex min-h-screen items-center justify-center px-4 py-16">
        <Card className="max-w-lg p-7 text-center">
          <Badge tone="amber">{org.status}</Badge>
          <h1 className="mt-3 font-display text-2xl font-semibold text-evergreen-950">Organization unavailable</h1>
          <p className="mt-2 text-sm text-ink-soft">
            This workspace is {org.status}. Contact your institution for assistance.
          </p>
        </Card>
      </main>
    );
  }

  const isGuardian = org.role === "parent";
  const admin = createAdminClient();
  const { data: student } = await admin
    .from("students")
    .select("id, full_name")
    .eq("user_id", ctx.profile.id)
    .eq("organization_id", org.id)
    .maybeSingle();

  const today = new Date();
  const academics = student
    ? await loadStudentAcademics(
        admin,
        org.id,
        { id: String(student.id), fullName: String(student.full_name) },
        today,
      )
    : null;

  const overdueCount = academics
    ? academics.current.filter((item) => {
        const d = daysUntil(item.dueOn, today);
        return d !== null && d < 0;
      }).length
    : 0;
  const dueSoonCount = academics
    ? academics.current.filter((item) => {
        const d = daysUntil(item.dueOn, today);
        return d !== null && d >= 0 && d <= 2;
      }).length
    : 0;
  const avgPct =
    academics?.record && academics.record.averagePercent !== null
      ? Math.round(academics.record.averagePercent * 10) / 10
      : null;

  return (
    <div className="student-hub flex min-h-screen flex-col">
      {/* Unified Sticky Student Portal Topbar */}
      <header className="student-topbar sticky top-0 z-30 border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-4">
            <Logo href="/student" />
            <nav aria-label="Student portal navigation" className="hidden items-center gap-1 sm:flex">
              <Link
                href="/student"
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-evergreen-900/80 transition hover:bg-evergreen-50 hover:text-evergreen-950"
              >
                Overview
              </Link>
              <Link
                href="/student/homework"
                aria-current="page"
                className="rounded-lg bg-evergreen-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs"
              >
                Homework
              </Link>
              <Link
                href="/exam-access"
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-soft transition hover:bg-evergreen-50 hover:text-evergreen-950"
              >
                Enter exam
              </Link>
              <Link
                href="/join"
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-ink-soft transition hover:bg-evergreen-50 hover:text-evergreen-950"
              >
                Join live
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher />
            <div className="hidden rounded-xl border border-evergreen-900/10 bg-white px-3 py-1.5 text-right md:block">
              <p className="max-w-[12rem] truncate text-xs font-semibold text-evergreen-950">{org.name}</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.11em] text-evergreen-700">
                {isGuardian ? "Guardian workspace" : "Student portal"}
              </p>
            </div>
            <SignOutButton />
          </div>
        </div>
        <nav
          aria-label="Mobile student navigation"
          className="flex items-center gap-1 overflow-x-auto border-t border-evergreen-900/[0.06] px-4 py-1.5 sm:hidden"
        >
          <Link href="/student" className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold text-evergreen-900">
            Overview
          </Link>
          <Link
            href="/student/homework"
            aria-current="page"
            className="shrink-0 rounded-lg bg-evergreen-900 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Homework
          </Link>
          <Link href="/exam-access" className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-ink-soft">
            Enter exam
          </Link>
          <Link href="/join" className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-ink-soft">
            Join live
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-evergreen-900/[0.08] pb-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-evergreen-700">
              Academic · Deadlines &amp; Feedback
            </p>
            <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-evergreen-950 sm:text-3xl">
              Homework
            </h1>
            <p className="mt-1 text-xs text-ink-soft">
              Work your teachers have set, upcoming deadlines, and returned marks.
            </p>
          </div>
          <Link
            href="/student"
            className="inline-flex min-h-10 items-center rounded-xl border border-evergreen-900/15 bg-white px-3.5 text-xs font-semibold text-evergreen-900 transition hover:bg-evergreen-50"
          >
            ← My examinations
          </Link>
        </div>

        {!student ? (
          <EmptyState
            title="No student record linked to this account"
            body="Your account is signed in but is not yet linked to a student record in this school. Ask your teacher to link it, then reload this page."
          />
        ) : (
          <>
            {/* Real Homework Summary KPIs */}
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">Overdue</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-evergreen-950">
                  {overdueCount}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-soft">Past deadline</p>
              </Card>
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">Due soon</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gold-50 text-gold-800">
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-evergreen-950">
                  {dueSoonCount}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-soft">Next 48 hours</p>
              </Card>
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">Returned</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-evergreen-50 text-evergreen-700">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-evergreen-950">
                  {academics!.returned.length}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-soft">Reviewed by teachers</p>
              </Card>
              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                    Classroom average
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 text-teal-800">
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-evergreen-950">
                  {avgPct === null ? "—" : `${avgPct}%`}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-soft">
                  {academics!.record && academics!.record.countedAssessments > 0
                    ? `${academics!.record.countedAssessments} counted marks`
                    : "No counted marks yet"}
                </p>
              </Card>
            </section>

            {/* To Do */}
            <section aria-labelledby="current-heading" className="space-y-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-evergreen-700" aria-hidden="true" />
                <h2 id="current-heading" className="font-display text-lg font-semibold text-evergreen-950">
                  To do
                </h2>
                <Badge tone={academics!.current.length > 0 ? "gold" : "green"}>{academics!.current.length}</Badge>
              </div>
              {academics!.current.length === 0 ? (
                <Card className="border-dashed p-7 text-center text-xs text-ink-soft">
                  Nothing is waiting on you right now.
                </Card>
              ) : (
                <ul className="space-y-2.5">
                  {academics!.current.map((item) => {
                    const days = daysUntil(item.dueOn, today);
                    const late = days !== null && days < 0;
                    const mark = academics!.record?.columns.find((c) => c.assessmentId === item.id);
                    return (
                      <li key={item.id}>
                        <Card
                          className={`p-4 ${
                            late ? "border-rose-300/80 bg-rose-50/30" : ""
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-evergreen-950">{item.title}</p>
                              <p className="mt-0.5 text-xs text-ink-soft">
                                {item.subjectName ?? "Subject not set"}
                                {item.className ? ` · ${item.className}` : ""} · Due {item.dueOn}
                              </p>
                            </div>
                            <Badge tone={late ? "red" : days !== null && days <= 1 ? "gold" : "gray"}>
                              {dueLabel(item.dueOn, today)}
                            </Badge>
                          </div>
                          {mark?.percent !== null && mark !== undefined && (
                            <p className="mt-2.5 rounded-lg bg-evergreen-50/80 px-3 py-1.5 text-xs text-evergreen-950">
                              Marked: <strong className="tabular-nums">{mark.score} / {mark.maxScore}</strong>
                              {mark.comment ? ` — “${mark.comment}”` : ""}
                            </p>
                          )}
                        </Card>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Returned */}
            {academics!.returned.length > 0 && (
              <section aria-labelledby="returned-heading" className="space-y-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-evergreen-700" aria-hidden="true" />
                  <h2 id="returned-heading" className="font-display text-lg font-semibold text-evergreen-950">
                    Returned to you
                  </h2>
                  <Badge tone="green">{academics!.returned.length}</Badge>
                </div>
                <ul className="space-y-2">
                  {academics!.returned.map((item) => {
                    const mark = academics!.record?.columns.find((c) => c.assessmentId === item.id);
                    return (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-evergreen-900/10 bg-paper px-4 py-3.5 shadow-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-evergreen-950">{item.title}</p>
                          <p className="text-xs text-ink-soft">
                            {item.subjectName ?? "General"} · {item.dueOn}
                          </p>
                          {mark?.comment && (
                            <p className="mt-1 text-xs italic text-evergreen-900">&ldquo;{mark.comment}&rdquo;</p>
                          )}
                        </div>
                        {mark?.percent !== null && mark !== undefined ? (
                          <Badge tone="green">
                            {mark.score} / {mark.maxScore}
                          </Badge>
                        ) : (
                          <Badge tone="gray">no mark</Badge>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {academics!.record && academics!.record.countedAssessments > 0 && avgPct !== null && (
              <Card className="p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-evergreen-950">Your classroom assessment average</p>
                  <p className="font-display text-2xl font-semibold tabular-nums text-evergreen-950">{avgPct}%</p>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-evergreen-900/10">
                  <div
                    className="h-full rounded-full bg-evergreen-700"
                    style={{ width: `${Math.max(0, Math.min(100, avgPct))}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-ink-soft">
                  From {academics!.record.countedAssessments} marked assessment
                  {academics!.record.countedAssessments === 1 ? "" : "s"} that count towards your result. Unmarked work
                  is excluded rather than counted as zero.
                </p>
              </Card>
            )}

            <p className="text-xs text-ink-soft">
              Formal examinations and released result links are in{" "}
              <Link href="/student" className="font-semibold text-evergreen-800 underline underline-offset-2">
                My examinations
              </Link>
              .
            </p>
          </>
        )}
      </main>
    </div>
  );
}
