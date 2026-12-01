import { Logo } from "@/components/Logo";
import { SignOutButton } from "@/components/SignOutButton";
import { Badge, Card, EmptyState, PageTitle } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { isLearnerRole } from "@/lib/roleRouting";
import { createAdminClient } from "@/lib/supabase/server";
import { loadStudentAcademics } from "@/lib/studentAcademicsServer";
import { daysUntil } from "@/lib/gradebook";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Homework" };
export const dynamic = "force-dynamic";

/** "in 2 days" / "today" / "3 days late" — the phrase a learner actually reads. */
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
 * The learner's homework.
 *
 * Homework is separated from examinations on purpose: the student hub is about
 * sitting papers, and a homework deadline drowned in that list is a deadline
 * missed. This page reads only this learner's own published assessments.
 */
export default async function StudentHomeworkPage() {
  const ctx = await requireUser();
  if (ctx.profile.platform_role === "super_admin") redirect("/admin");
  const org = activeOrg(ctx);
  if (!org) redirect(ctx.memberships.length ? "/workspaces" : "/onboarding");
  if (!isLearnerRole(org.role)) redirect("/dashboard");
  if (org.status !== "active") {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <Card className="p-6">
          <h1 className="font-display text-2xl font-semibold">Organization unavailable</h1>
          <p className="mt-2 text-sm">This workspace is {org.status}. Contact your institution for assistance.</p>
        </Card>
      </main>
    );
  }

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

  return (
    <main className="min-h-screen bg-cream">
      <header className="border-b border-evergreen-900/10 bg-paper">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Logo href="/student" />
          <div className="flex items-center gap-3">
            <Link
              href="/student"
              className="inline-flex min-h-11 items-center text-sm font-medium text-evergreen-800 underline underline-offset-2"
            >
              My examinations
            </Link>
            <SignOutButton />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 py-8">
        <PageTitle
          eyebrow="Academic"
          title="Homework"
          subtitle="Work your teachers have set, with its deadline and what they have returned to you."
        />

        {!student ? (
          <EmptyState
            title="No student record linked to this account"
            body="Your account is signed in but is not yet linked to a student record in this school. Ask your teacher to link it, then reload this page."
          />
        ) : (
          <div className="space-y-6">
            <section aria-labelledby="current-heading">
              <h2 id="current-heading" className="font-display text-lg font-semibold text-evergreen-950">
                To do <Badge tone={academics!.current.length > 0 ? "gold" : "green"}>{academics!.current.length}</Badge>
              </h2>
              {academics!.current.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">Nothing is waiting on you right now.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {academics!.current.map((item) => {
                    const days = daysUntil(item.dueOn, today);
                    const late = days !== null && days < 0;
                    const mark = academics!.record?.columns.find((c) => c.assessmentId === item.id);
                    return (
                      <li key={item.id}>
                        <Card className="p-4">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-medium text-evergreen-950">{item.title}</p>
                              <p className="text-xs text-ink-soft">
                                {item.subjectName ?? "Subject not set"}
                                {item.className ? ` · ${item.className}` : ""} · {item.dueOn}
                              </p>
                            </div>
                            <Badge tone={late ? "red" : days !== null && days <= 1 ? "gold" : "gray"}>
                              {dueLabel(item.dueOn, today)}
                            </Badge>
                          </div>
                          {mark?.percent !== null && mark !== undefined && (
                            <p className="mt-2 text-sm text-evergreen-900">
                              Marked: <strong>{mark.score} / {mark.maxScore}</strong>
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

            {academics!.returned.length > 0 && (
              <section aria-labelledby="returned-heading">
                <h2 id="returned-heading" className="font-display text-lg font-semibold text-evergreen-950">
                  Returned to you <Badge tone="green">{academics!.returned.length}</Badge>
                </h2>
                <ul className="mt-3 space-y-2">
                  {academics!.returned.map((item) => {
                    const mark = academics!.record?.columns.find((c) => c.assessmentId === item.id);
                    return (
                      <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-evergreen-900/10 bg-paper px-4 py-3">
                        <div className="min-w-0">
                          <p className="font-medium text-evergreen-950">{item.title}</p>
                          <p className="text-xs text-ink-soft">
                            {item.subjectName ?? ""} · {item.dueOn}
                          </p>
                          {mark?.comment && <p className="mt-1 text-xs text-evergreen-900">“{mark.comment}”</p>}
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

            {academics!.record && academics!.record.countedAssessments > 0 && (
              <Card className="p-4">
                <p className="font-semibold text-evergreen-950">Your classroom assessment average</p>
                <p className="mt-1 font-display text-3xl font-semibold text-evergreen-950">
                  {academics!.record.averagePercent === null
                    ? "—"
                    : `${Math.round(academics!.record.averagePercent * 10) / 10}%`}
                </p>
                <p className="mt-1 text-xs text-ink-soft">
                  From {academics!.record.countedAssessments} marked assessment
                  {academics!.record.countedAssessments === 1 ? "" : "s"} that count towards your result. Work that has
                  not been marked yet is left out rather than counted as a zero.
                </p>
              </Card>
            )}

            <p className="text-xs text-ink-soft">
              Examination papers, timings and results are in{" "}
              <Link href="/student" className="font-medium text-evergreen-800 underline underline-offset-2">
                My examinations
              </Link>
              . A published examination result is shown there, on your own result link.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
