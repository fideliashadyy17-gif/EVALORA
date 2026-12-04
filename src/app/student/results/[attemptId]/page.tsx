import { CandidatePaperDownloadButton } from "@/components/CandidatePaperDownloadButton";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { Logo } from "@/components/Logo";
import { MypExportButton } from "@/components/myp/MypExportButton";
import { MypResultDetail } from "@/components/myp/MypResultDetail";
import { SignOutButton } from "@/components/SignOutButton";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { isMypLearner } from "@/lib/mypAccess";
import { loadMypResult } from "@/lib/mypResults";
import { createAdminClient } from "@/lib/supabase/server";
import { ChevronRight, Clock3 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "My result" };
export const dynamic = "force-dynamic";

/**
 * The learner's own released MYP result.
 *
 * Authorization is explicit and narrow: the signed-in profile is mapped to its
 * student record inside the active organization, the loader is given that
 * student id, and unreleased results are excluded.
 */
export default async function StudentResultPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  const ctx = await requireUser();
  if (ctx.profile.platform_role === "super_admin") redirect(`/admin/myp-results/${attemptId}`);
  const org = activeOrg(ctx);
  if (!org) redirect("/onboarding");
  if (!isMypLearner(org.role)) redirect("/dashboard");

  const isGuardian = org.role === "parent";
  const admin = createAdminClient();
  const { data: student } = await admin
    .from("students")
    .select("id, full_name")
    .eq("user_id", ctx.profile.id)
    .eq("organization_id", org.id)
    .maybeSingle();

  const result = student
    ? await loadMypResult(admin, {
        attemptId,
        organizationIds: [org.id],
        studentId: student.id as string,
        includeUnpublished: false,
      })
    : null;

  return (
    <div className="student-hub flex min-h-screen flex-col">
      <header className="student-topbar sticky top-0 z-30 border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-4">
            <Logo href="/student" />
            <nav aria-label="Student portal navigation" className="hidden items-center gap-1 sm:flex">
              <Link
                href="/student"
                className="rounded-lg bg-evergreen-900/10 px-3 py-1.5 text-xs font-semibold text-evergreen-950"
              >
                Overview
              </Link>
              <Link
                href="/student/homework"
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-evergreen-900/80 transition hover:bg-evergreen-50"
              >
                Homework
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
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-ink-soft">
          <Link href="/student" className="font-medium hover:text-evergreen-900 hover:underline">
            My workspace
          </Link>
          <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
          <span className="truncate font-semibold text-evergreen-950">
            {result ? result.examTitle : "Result"}
          </span>
        </nav>

        {!result ? (
          <Card className="p-9 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-800">
              <Clock3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <h1 className="mt-4 font-display text-2xl font-semibold text-evergreen-950">
              This result is not available yet
            </h1>
            <p className="mx-auto mt-2 max-w-lg text-sm text-ink-soft">
              Results appear here only after your institution releases them and only for your own examination. If you
              have just submitted the paper, marking may still be in progress.
            </p>
            <div className="mt-5 flex justify-center">
              <ButtonLink href="/student" variant="outline">
                ← Back to my workspace
              </ButtonLink>
            </div>
          </Card>
        ) : (
          <>
            <DashboardPageHeader
              breadcrumbs={[
                { label: "My workspace", href: "/student" },
                { label: result.examTitle },
              ]}
              eyebrow="My results · MYP"
              title={result.examTitle}
              badge={
                <Badge tone={result.published ? "green" : "gray"}>
                  {result.published ? "Released" : "Not released"}
                </Badge>
              }
              description={`${result.mypYearLabel ?? ""}${result.className ? ` · ${result.className}` : ""} · ${result.subjectLabel}`}
              actions={
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href="/student" variant="outline">
                    ← My workspace
                  </ButtonLink>
                  <CandidatePaperDownloadButton
                    mode="student"
                    attemptId={result.attemptId}
                    label="Download My Exam (PDF)"
                    variant="outline"
                  />
                  <MypExportButton
                    format="pdf"
                    scope="individual"
                    attemptId={result.attemptId}
                    label="⬇ Download PDF"
                    variant="primary"
                  />
                </div>
              }
            />
            <MypResultDetail result={result} organizationId={org.id} />
            <p className="mt-6 text-center text-xs text-ink-soft">
              Questions about a mark? Contact your subject teacher.{" "}
              <Link href="/student" className="font-semibold text-evergreen-800 underline underline-offset-2">
                Back to your examination records
              </Link>
              .
            </p>
          </>
        )}
      </main>
    </div>
  );
}
