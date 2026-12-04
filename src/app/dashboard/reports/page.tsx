import {
  DashboardEmptyState,
  DashboardMetricStrip,
  DashboardPageHeader,
  DashboardTableContainer,
} from "@/components/dashboard/DashboardPage";
import { PageNavigation } from "@/components/PageNavigation";
import { Badge, ButtonLink } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createClient } from "@/lib/supabase/server";
import { ArrowUpRight, BarChart3 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Reports" };
export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ sessionsPage?: string; examsPage?: string }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const { dateTime: fmtDateTime } = await requestFormatter(org?.id ?? null);
  const sp = await searchParams;
  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "org_reports", "/dashboard?e=module");
  const pageSize = 12;
  const sessionsPage = Math.max(1, Number.parseInt(sp.sessionsPage ?? "1", 10) || 1);
  const examsPage = Math.max(1, Number.parseInt(sp.examsPage ?? "1", 10) || 1);

  const [sessionResult, examResult] = await Promise.all([
    supabase
      .from("quiz_sessions")
      .select("*, quizzes(title), session_participants(id)", { count: "exact" })
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false })
      .range((sessionsPage - 1) * pageSize, sessionsPage * pageSize - 1),
    supabase
      .from("exams")
      .select("*, exam_attempts(id, status)", { count: "exact" })
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false })
      .range((examsPage - 1) * pageSize, examsPage * pageSize - 1),
  ]);
  const sessions = sessionResult.data ?? [];
  const exams = examResult.data ?? [];
  const submittedOnPage = exams.reduce((sum, e) => {
    const attempts = (e.exam_attempts as { status: string }[]) ?? [];
    return sum + attempts.filter((a) => a.status !== "in_progress").length;
  }, 0);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Grading & Results · Analytics"
        title="Reports & Analytics"
        description="Institutional performance across live sessions and formal examinations. Every report exports to Excel-ready CSV and prints cleanly to PDF."
        actions={
          <>
            <ButtonLink href="/dashboard/myp-results" variant="outline" className="text-xs">
              MYP results
            </ButtonLink>
            <ButtonLink href="/dashboard/results" variant="outline" className="text-xs">
              Results management
            </ButtonLink>
          </>
        }
      />

      {/* Executive Leadership Overview Callout */}
      <section className="flex flex-col justify-between gap-4 rounded-xl border border-[#0b2b1e]/15 bg-[#0b2b1e] px-5 py-5 text-white shadow-sm sm:flex-row sm:items-center sm:px-6">
        <div className="min-w-0 max-w-2xl">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[#dfc46c]">
            Executive Analytics
          </p>
          <h2 className="mt-1 font-display text-lg font-semibold tracking-tight text-white">
            Leadership overview
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[#cfe0d5]">
            Class, subject, and marking performance across the whole institution — with every rate stated against the
            exact population it was computed over.
          </p>
        </div>
        <Link
          href="/dashboard/leadership"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-[#062518] shadow-sm transition-colors hover:bg-[#eef4f0]"
        >
          Open leadership overview
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </section>

      <DashboardMetricStrip
        items={[
          { label: "Examination reports", value: examResult.count ?? 0, tone: "emerald" },
          { label: "Live quiz sessions", value: sessionResult.count ?? 0 },
          { label: "Submitted attempts (page)", value: submittedOnPage, tone: "muted" },
        ]}
      />

      {sessions.length === 0 && exams.length === 0 ? (
        <DashboardEmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="Nothing to report yet"
          description="Run a live quiz session or open an examination — downloadable performance reports appear here automatically."
          action={<ButtonLink href="/dashboard/exams" variant="primary" className="text-xs">Go to Examinations</ButtonLink>}
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
          <DashboardTableContainer
            className="min-w-0"
            title="Examination reports"
            subtitle={`${examResult.count ?? 0} total examinations · CSV & printable PDF`}
          >
            {exams.length === 0 ? (
              <p className="px-5 py-8 text-sm text-ink-soft">No examinations yet.</p>
            ) : (
              <ul className="divide-y divide-evergreen-950/[0.07]">
                {exams.map((e) => {
                  const attempts = (e.exam_attempts as { status: string }[]) ?? [];
                  const submitted = attempts.filter((a) => a.status !== "in_progress").length;
                  const sitting = attempts.filter((a) => a.status === "in_progress").length;
                  return (
                    <li key={e.id} className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-[#f7faf8]">
                      <div className="min-w-0">
                        <Link
                          href={`/dashboard/reports/exam/${e.id}`}
                          className="block truncate text-[13.5px] font-semibold text-[#062518] underline-offset-2 hover:text-evergreen-800 hover:underline"
                        >
                          {e.title}
                        </Link>
                        <p className="mt-0.5 tabular-nums text-xs text-ink-soft">
                          {submitted} submitted · {sitting} in progress
                        </p>
                      </div>
                      <Link
                        href={`/dashboard/reports/exam/${e.id}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-evergreen-950/[0.1] bg-white px-2.5 py-1.5 text-xs font-semibold text-evergreen-800 transition-colors hover:bg-evergreen-50"
                      >
                        Report
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="border-t border-evergreen-950/[0.06] px-4 py-2">
              <PageNavigation
                page={examsPage}
                pageSize={pageSize}
                total={examResult.count ?? 0}
                pathname="/dashboard/reports"
                query={{ sessionsPage: String(sessionsPage) }}
                pageParam="examsPage"
                label="examinations"
              />
            </div>
          </DashboardTableContainer>

          <DashboardTableContainer
            className="min-w-0"
            title="Live quiz sessions"
            subtitle={`${sessionResult.count ?? 0} total sessions`}
          >
            {sessions.length === 0 ? (
              <p className="px-5 py-8 text-sm text-ink-soft">No live quiz sessions yet.</p>
            ) : (
              <ul className="divide-y divide-evergreen-950/[0.07]">
                {sessions.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[#f7faf8]">
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-semibold text-[#062518]">
                        {s.title || (s.quizzes as { title: string } | null)?.title}
                      </p>
                      <p className="mt-0.5 tabular-nums text-xs text-ink-soft">
                        {(s.session_participants as unknown[])?.length ?? 0} participants · {fmtDateTime(s.created_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge tone={s.status === "ended" ? "gray" : "green"}>{s.status}</Badge>
                      <Link
                        href={`/dashboard/reports/session/${s.id}`}
                        className="text-xs font-semibold text-evergreen-800 underline-offset-2 hover:underline"
                      >
                        Open
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t border-evergreen-950/[0.06] px-4 py-2">
              <PageNavigation
                page={sessionsPage}
                pageSize={pageSize}
                total={sessionResult.count ?? 0}
                pathname="/dashboard/reports"
                query={{ examsPage: String(examsPage) }}
                pageParam="sessionsPage"
                label="quiz sessions"
              />
            </div>
          </DashboardTableContainer>
        </div>
      )}
    </div>
  );
}
