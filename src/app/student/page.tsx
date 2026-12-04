import { CandidatePaperDownloadButton } from "@/components/CandidatePaperDownloadButton";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { LocalTime } from "@/components/LocalTime";
import { Logo } from "@/components/Logo";
import { RetakeDecisionWatcher } from "@/components/RetakeDecisionWatcher";
import { SignOutButton } from "@/components/SignOutButton";
import { Badge, Card } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { isAttemptEligibleForPaperPdf } from "@/lib/candidatePaper";
import { examLinkLifecycle } from "@/lib/examLink";
import { attemptLabel } from "@/lib/examRetake";
import { getI18n } from "@/lib/i18n/server";
import { isLearnerRole } from "@/lib/roleRouting";
import { createAdminClient } from "@/lib/supabase/server";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock3,
  FileCheck2,
  KeyRound,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Student workspace" };
export const dynamic = "force-dynamic";

interface AttemptRow {
  id: string;
  exam_id: string;
  status: string;
  attempt_number: number | null;
  submitted_at: string | null;
  started_at: string;
  score: number | null;
  max_score: number | null;
  exams: {
    id: string;
    title: string;
    status: string;
    invite_token: string;
    shared_link_enabled: boolean;
    invite_expires_at: string | null;
    invite_activates_at: string | null;
    invite_no_expiry: boolean;
    settings: Record<string, unknown> | null;
  } | null;
}

interface RequestRow {
  id: string;
  exam_id: string;
  status: string;
  created_at: string;
  decided_at: string | null;
  decision_note: string | null;
  access_expires_at: string | null;
  decision_seen_at: string | null;
  retake_code: string | null;
  retake_code_consumed_at: string | null;
  granted_attempts: number | null;
}

/** Student & Guardian hub for the authenticated learner's own examinations, homework and released results. */
export default async function StudentWorkspace() {
  const { t } = await getI18n();
  const ctx = await requireUser();
  if (ctx.profile.platform_role === "super_admin") redirect("/admin");
  if (ctx.tenantDenied) redirect("/dashboard");
  const org = activeOrg(ctx);
  if (!org) redirect(ctx.memberships.length ? "/workspaces" : "/onboarding");
  if (ctx.memberships.length > 1 && !ctx.workspaceSelected) redirect("/workspaces");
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

  // Only the signed-in learner's OWN attempts and requests are read, and they
  // are read with an explicit `student_id` filter — never by name or email.
  const admin = createAdminClient();
  const studentUserId = ctx.profile.id;
  const student = studentUserId
    ? (
        await admin
          .from("students")
          .select("id,full_name")
          .eq("user_id", studentUserId)
          .eq("organization_id", org.id)
          .maybeSingle()
      ).data
    : null;

  let attempts: AttemptRow[] = [];
  let requestsByExam = new Map<string, RequestRow[]>();
  let homeworkDueCount = 0;

  if (student) {
    const [{ data: attemptRows }, { data: requestRows }, hwRes] = await Promise.all([
      admin
        .from("exam_attempts")
        .select(
          "id,exam_id,status,attempt_number,submitted_at,started_at,score,max_score,exams(id,title,status,invite_token,shared_link_enabled,invite_expires_at,invite_activates_at,invite_no_expiry,settings)",
        )
        .eq("student_id", student.id)
        .order("started_at", { ascending: false })
        .limit(60),
      admin
        .from("exam_retake_requests")
        .select(
          "id,exam_id,status,created_at,decided_at,decision_note,access_expires_at,decision_seen_at,retake_code,retake_code_consumed_at,granted_attempts",
        )
        .eq("student_id", student.id)
        .order("created_at", { ascending: false })
        .limit(60),
      (async () => {
        try {
          const res = await admin
            .from("assessment_contributions")
            .select("id", { count: "exact", head: true })
            .eq("organization_id", org.id)
            .eq("status", "published")
            .eq("category_key", "homework")
            .neq("submission_state", "returned");
          return res ?? { count: 0 };
        } catch {
          return { count: 0 };
        }
      })(),
    ]);
    attempts = (attemptRows ?? []) as unknown as AttemptRow[];
    homeworkDueCount = (hwRes as { count?: number | null } | null)?.count ?? 0;
    requestsByExam = (requestRows ?? []).reduce((map, row) => {
      const list = map.get(row.exam_id as string) ?? [];
      list.push(row as unknown as RequestRow);
      map.set(row.exam_id as string, list);
      return map;
    }, new Map<string, RequestRow[]>());
  }

  // Unseen retake decisions automatically take the student to the decision screen once.
  const unseenDecision = [...requestsByExam.values()]
    .flat()
    .filter((r) => (r.status === "approved" || r.status === "rejected") && !r.decision_seen_at)
    .sort((a, b) => Date.parse(b.decided_at ?? b.created_at) - Date.parse(a.decided_at ?? a.created_at))[0];
  if (unseenDecision) redirect(`/retake/${unseenDecision.id}`);

  const nowMs = Date.now();
  const pendingRequestIds = [...requestsByExam.values()]
    .flat()
    .filter((r) => r.status === "pending")
    .map((r) => r.id);

  // Real, strictly publication-gated learner metrics (zero unpublished score exposure).
  const inProgressAttempts = attempts.filter((a) => a.status === "in_progress");
  const submittedAttempts = attempts.filter((a) => a.status !== "in_progress");
  const publishedScored = attempts.filter(
    (attempt) =>
      Boolean(attempt.exams?.settings?.results_published) &&
      attempt.score !== null &&
      typeof attempt.max_score === "number" &&
      attempt.max_score > 0,
  );
  const averagePct =
    publishedScored.length > 0
      ? publishedScored.reduce(
          (sum, attempt) => sum + Math.max(0, Math.min(100, (Number(attempt.score) / Number(attempt.max_score)) * 100)),
          0,
        ) / publishedScored.length
      : null;

  // Chronological published scores for encouraging progress sparkline (only rendered when >= 2 released scores exist).
  const progressSeries = [...publishedScored]
    .sort((a, b) => Date.parse(a.submitted_at ?? a.started_at) - Date.parse(b.submitted_at ?? b.started_at))
    .slice(-8)
    .map((attempt) => ({
      id: attempt.id,
      title: attempt.exams?.title ?? "Exam",
      pct: Math.round(Math.max(0, Math.min(100, (Number(attempt.score) / Number(attempt.max_score)) * 100))),
      scoreLabel: `${attempt.score} / ${attempt.max_score}`,
    }));

  const activeApprovedRetakes = [...requestsByExam.values()]
    .flat()
    .filter(
      (r) =>
        r.status === "approved" &&
        r.access_expires_at &&
        Date.parse(r.access_expires_at) > nowMs &&
        !r.retake_code_consumed_at,
    );

  const firstName = ctx.profile.full_name?.split(" ")[0] || (isGuardian ? "guardian" : "student");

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
                aria-current="page"
                className="rounded-lg bg-evergreen-900 px-3 py-1.5 text-xs font-semibold text-white shadow-xs"
              >
                Overview
              </Link>
              <Link
                href="/student/homework"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-evergreen-900/80 transition hover:bg-evergreen-50 hover:text-evergreen-950"
              >
                Homework
                {homeworkDueCount > 0 && (
                  <span className="rounded-full bg-gold-200 px-1.5 py-0.25 text-[10px] font-bold text-evergreen-950 tabular-nums">
                    {homeworkDueCount}
                  </span>
                )}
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
                {isGuardian ? "Guardian workspace" : t("student.studentPortal")}
              </p>
            </div>
            <SignOutButton />
          </div>
        </div>

        {/* Compact mobile tab strip */}
        <nav
          aria-label="Mobile student navigation"
          className="flex items-center gap-1 overflow-x-auto border-t border-evergreen-900/[0.06] px-4 py-1.5 sm:hidden"
        >
          <Link
            href="/student"
            aria-current="page"
            className="shrink-0 rounded-lg bg-evergreen-900 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Overview
          </Link>
          <Link
            href="/student/homework"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-evergreen-900 hover:bg-evergreen-50"
          >
            Homework
            {homeworkDueCount > 0 && (
              <span className="rounded-full bg-gold-200 px-1.5 text-[10px] font-bold text-evergreen-950 tabular-nums">
                {homeworkDueCount}
              </span>
            )}
          </Link>
          <Link
            href="/exam-access"
            className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-ink-soft hover:bg-evergreen-50"
          >
            Enter exam
          </Link>
          <Link
            href="/join"
            className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium text-ink-soft hover:bg-evergreen-50"
          >
            Join live
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {pendingRequestIds.length > 0 && <RetakeDecisionWatcher pendingIds={pendingRequestIds} />}

        {/* 1. Calm, Encouraging Learner Hero */}
        <section
          className={`${
            isGuardian ? "student-hero-guardian" : "student-hero"
          } relative isolate overflow-hidden rounded-[1.5rem] px-6 py-7 text-white sm:px-9 sm:py-9`}
        >
          <div className="student-hero-orbit" aria-hidden="true" />
          <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-200">
                  <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
                  {isGuardian ? "Guardian Workspace" : t("student.learningSpace")}
                </span>
                <span className="text-xs font-medium text-evergreen-100/80 md:hidden">{org.name}</span>
                {inProgressAttempts.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 ring-1 ring-inset ring-emerald-300/35">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
                    {inProgressAttempts.length} active paper{inProgressAttempts.length === 1 ? "" : "s"}
                  </span>
                )}
              </div>
              <h1 className="mt-3.5 font-display text-2xl font-semibold leading-tight tracking-tight sm:text-4xl">
                {t("student.welcomeBackName", { name: firstName })}
              </h1>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-evergreen-100/90">
                {isGuardian
                  ? `Signed in to ${org.name}. Only released examination records linked to your account are shown here.`
                  : t("student.heroBody")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/exam-access"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#e2c25f] px-4 py-2.5 text-xs font-bold text-evergreen-950 shadow-sm transition hover:bg-[#ebd07c]"
              >
                <FileCheck2 className="h-4 w-4" aria-hidden="true" />
                {t("student.enterCode")}
              </Link>
              <Link
                href="/join"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/18"
              >
                <Radio className="h-4 w-4 text-gold-200" aria-hidden="true" />
                {t("student.joinWithCode")}
              </Link>
            </div>
          </div>
          <div className="student-hero-mark" aria-hidden="true">
            E
          </div>
        </section>

        {/* 2. Urgent Action Strip (Active In-Progress Paper or Approved Retake Code) */}
        {(inProgressAttempts.length > 0 || activeApprovedRetakes.length > 0) && (
          <section aria-label="Active actions" className="grid gap-3 sm:grid-cols-2">
            {inProgressAttempts.slice(0, 2).map((attempt) => (
              <div
                key={`resume-${attempt.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-700/25 bg-emerald-50/85 px-4 py-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-700 text-white">
                    <Play className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-800">
                      Session in progress
                    </p>
                    <p className="truncate text-sm font-semibold text-evergreen-950">
                      {attempt.exams?.title ?? t("student.examFallback")}
                    </p>
                  </div>
                </div>
                {attempt.exams?.invite_token && (
                  <Link
                    href={`/exam/join/${attempt.exams.invite_token}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-evergreen-800 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-evergreen-900"
                  >
                    Continue <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            ))}
            {activeApprovedRetakes.slice(0, 2).map((req) => (
              <div
                key={`retake-${req.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-600/35 bg-gold-50/90 px-4 py-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold-600 text-white">
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-gold-900">
                      Retake approved
                    </p>
                    <p className="truncate text-xs text-evergreen-950">
                      {req.retake_code ? (
                        <>
                          Code:{" "}
                          <span className="font-mono font-bold tracking-[0.16em]">{req.retake_code}</span>
                        </>
                      ) : (
                        "Authorized attempt ready"
                      )}
                    </p>
                  </div>
                </div>
                <Link
                  prefetch={false}
                  href={`/retake/${req.id}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-gold-700/30 bg-white px-3.5 py-2 text-xs font-semibold text-evergreen-950 transition hover:bg-gold-100"
                >
                  Start retake <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </section>
        )}

        {/* 3. Real Learner Summary KPIs */}
        <section aria-label="Learning summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">In progress</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-evergreen-950">
              {inProgressAttempts.length}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-soft">
              {inProgressAttempts.length > 0 ? "Active sitting" : "No open sittings"}
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">Completed</span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-evergreen-50 text-evergreen-700">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-evergreen-950">
              {submittedAttempts.length}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-soft">Submitted &amp; locked papers</p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                Released results
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gold-50 text-gold-800">
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-evergreen-950">
              {publishedScored.length}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-soft">Published by your school</p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                Released average
              </span>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 text-teal-800">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-evergreen-950">
              {averagePct === null ? "—" : `${averagePct.toFixed(1)}%`}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-soft">
              {averagePct === null ? "Awaiting published marks" : `Across ${publishedScored.length} released`}
            </p>
          </Card>
        </section>

        {/* 4. Primary Access Tiles (Exam Access, Live Activity, Homework) */}
        <section className="grid gap-4 md:grid-cols-3">
          <Card className="student-entry-card group flex flex-col justify-between p-5">
            <div className="flex items-start gap-3.5">
              <span className="student-entry-icon">
                <FileCheck2 aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base font-semibold text-evergreen-950">
                  {t("student.examAccess")}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-soft">{t("student.examAccessBody")}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-evergreen-900/[0.06] pt-3">
              <Link
                href="/exam-access"
                className="inline-flex items-center gap-1 text-xs font-semibold text-evergreen-800 underline-offset-4 hover:underline"
              >
                {t("student.enterCode")} <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/exam"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-soft underline-offset-4 hover:text-evergreen-800 hover:underline"
              >
                {t("student.pasteInvite")}
              </Link>
            </div>
          </Card>

          <Card className="student-entry-card group flex flex-col justify-between p-5">
            <div className="flex items-start gap-3.5">
              <span className="student-entry-icon student-entry-icon-gold">
                <Radio aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-base font-semibold text-evergreen-950">
                  {t("student.liveActivity")}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-soft">{t("student.liveActivityBody")}</p>
              </div>
            </div>
            <div className="mt-4 border-t border-evergreen-900/[0.06] pt-3">
              <Link
                href="/join"
                className="inline-flex items-center gap-1 text-xs font-semibold text-evergreen-800 underline-offset-4 hover:underline"
              >
                {t("student.joinWithCode")} <span aria-hidden="true">→</span>
              </Link>
            </div>
          </Card>

          {/* Homework kept separate from timed examinations so deadlines stay visible */}
          <Card className="student-entry-card group flex flex-col justify-between p-5" aria-labelledby="homework-heading">
            <div className="flex items-start gap-3.5">
              <span className="student-entry-icon student-entry-icon-teal">
                <BookOpen aria-hidden="true" className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h2 id="homework-heading" className="font-display text-base font-semibold text-evergreen-950">
                    Homework
                  </h2>
                  {homeworkDueCount > 0 && <Badge tone="gold">{homeworkDueCount} due</Badge>}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                  Deadlines your teachers have set and returned classroom feedback.
                </p>
              </div>
            </div>
            <div className="mt-4 border-t border-evergreen-900/[0.06] pt-3">
              <Link
                href="/student/homework"
                className="inline-flex items-center gap-1 text-xs font-semibold text-evergreen-800 underline-offset-4 hover:underline"
              >
                Open my homework <span aria-hidden="true">→</span>
              </Link>
            </div>
          </Card>
        </section>

        {/* 5. Released Score Progress Visual (only when >= 2 published graded papers exist) */}
        {progressSeries.length >= 2 && (
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-evergreen-950">
                  Released results progress
                </h2>
                <p className="text-xs text-ink-soft">
                  Your latest {progressSeries.length} published examination scores (chronological).
                </p>
              </div>
              {averagePct !== null && <Badge tone="green">Mean {averagePct.toFixed(1)}%</Badge>}
            </div>
            <div
              className="mt-4 grid items-end gap-2.5 pt-2"
              style={{ gridTemplateColumns: `repeat(${progressSeries.length}, minmax(0, 1fr))` }}
            >
              {progressSeries.map((pt) => (
                <Link
                  key={pt.id}
                  prefetch={false}
                  href={`/student/results/${pt.id}`}
                  className="group flex flex-col items-center gap-1.5"
                >
                  <span className="text-[11px] font-semibold tabular-nums text-evergreen-950">{pt.pct}%</span>
                  <div className="flex h-24 w-full items-end overflow-hidden rounded-xl bg-evergreen-900/[0.06] p-1">
                    <div
                      className="w-full rounded-lg transition-transform duration-150 group-hover:scale-y-105"
                      style={{
                        height: `${Math.max(10, pt.pct)}%`,
                        backgroundColor: pt.pct >= 70 ? "#0a5c36" : pt.pct >= 50 ? "#c9a227" : "#b45309",
                        transformOrigin: "bottom",
                      }}
                    />
                  </div>
                  <span className="w-full truncate text-center text-[10px] font-medium text-ink-soft" title={`${pt.title} (${pt.scoreLabel})`}>
                    {pt.title}
                  </span>
                </Link>
              ))}
            </div>
          </Card>
        )}

        {/* 6. Examination Records & Released Results */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-evergreen-950">{t("student.records")}</h2>
              <p className="mt-0.5 text-xs text-ink-soft">{t("student.recordsBody")}</p>
            </div>
            {attempts.length > 0 && (
              <span className="text-xs font-medium text-ink-soft tabular-nums">
                {attempts.length} record{attempts.length === 1 ? "" : "s"}
              </span>
            )}
          </div>

          {attempts.length === 0 ? (
            <Card className="border-dashed p-8 text-center">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-evergreen-50 text-evergreen-800">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-3 font-display text-base font-semibold text-evergreen-950">
                {student ? "No examination records yet" : "Ready when you have a code"}
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-soft">
                {student
                  ? "When you begin or submit a formal examination with your school's access code, your sitting status and released results will appear here."
                  : "Use your personal examination code or live quiz join code above to participate. Your administrator can link a student roster record to display historical results here."}
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {attempts.map((attempt) => {
                const requests = requestsByExam.get(attempt.exam_id) ?? [];
                const pending = requests.find((r) => r.status === "pending") ?? null;
                const approved =
                  requests.find(
                    (r) => r.status === "approved" && r.access_expires_at && Date.parse(r.access_expires_at) > nowMs,
                  ) ?? null;
                const rejected = requests.find((r) => r.status === "rejected") ?? null;
                const link = attempt.exams ? examLinkLifecycle(attempt.exams) : null;
                const submitted = attempt.status !== "in_progress";
                const isPublished = Boolean(attempt.exams?.settings?.results_published) && attempt.score !== null;
                const scorePct =
                  isPublished && typeof attempt.max_score === "number" && attempt.max_score > 0
                    ? Math.round(Math.max(0, Math.min(100, (Number(attempt.score) / attempt.max_score) * 100)))
                    : null;

                return (
                  <Card key={attempt.id} className="p-5 transition hover:border-evergreen-900/20">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate font-semibold text-evergreen-950">
                            {attempt.exams?.title ?? t("student.examFallback")}
                          </h3>
                          <Badge tone={submitted ? (isPublished ? "gold" : "gray") : "green"}>
                            {submitted
                              ? isPublished
                                ? "Result released"
                                : t("student.submittedLocked")
                              : t("student.inProgress")}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-ink-soft">
                          {attemptLabel(Number(attempt.attempt_number ?? 1))}
                          {submitted ? (
                            <>
                              {" "}
                              · {t("student.submittedWord")} <LocalTime iso={attempt.submitted_at} />
                            </>
                          ) : (
                            <> · {t("student.inProgress").toLowerCase()}</>
                          )}
                          {link ? ` · Link: ${link.label}` : ""}
                        </p>
                      </div>

                      {isPublished && (
                        <div className="shrink-0 rounded-xl border border-evergreen-900/10 bg-cream px-3 py-1.5 text-right tabular-nums">
                          <p className="font-display text-base font-semibold leading-none text-evergreen-950">
                            {attempt.score} / {attempt.max_score ?? "—"}
                          </p>
                          {scorePct !== null && (
                            <p className="mt-0.5 text-[10.5px] font-semibold text-evergreen-800">{scorePct}%</p>
                          )}
                        </div>
                      )}
                    </div>

                    {scorePct !== null && (
                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-evergreen-900/[0.08]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${scorePct}%`,
                            backgroundColor: scorePct >= 70 ? "#0a5c36" : scorePct >= 50 ? "#c9a227" : "#b45309",
                          }}
                        />
                      </div>
                    )}

                    {pending && (
                      <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
                        <strong className="font-semibold">Pending.</strong> Retake request awaiting an administrator&apos;s
                        decision since <LocalTime iso={pending.created_at} />.
                      </p>
                    )}
                    {approved && (
                      <div className="mt-3 rounded-xl border border-evergreen-700/20 bg-evergreen-50 px-3.5 py-2.5 text-xs text-evergreen-950">
                        <p>
                          <strong className="font-semibold">Approved.</strong> Start the authorized attempt before{" "}
                          <LocalTime iso={approved.access_expires_at} />.
                        </p>
                        {approved.retake_code && !approved.retake_code_consumed_at && (
                          <p className="mt-1">
                            Retake code:{" "}
                            <span className="font-mono text-sm font-bold tracking-[0.2em] text-evergreen-950">
                              {approved.retake_code}
                            </span>
                          </p>
                        )}
                        <Link
                          prefetch={false}
                          className="mt-1.5 inline-flex font-semibold text-evergreen-800 underline underline-offset-2"
                          href={`/retake/${approved.id}`}
                        >
                          Open the retake access page →
                        </Link>
                      </div>
                    )}
                    {!pending && !approved && rejected && (
                      <div className="mt-3 rounded-xl border border-red-300/60 bg-red-50 px-3.5 py-2 text-xs text-red-900">
                        <p>
                          <strong className="font-semibold">Rejected.</strong>
                          {rejected.decision_note ? ` Reason: ${rejected.decision_note}` : " No reason was recorded."}
                        </p>
                        <Link
                          prefetch={false}
                          className="mt-1 inline-flex font-semibold text-red-800 underline underline-offset-2"
                          href={`/retake/${rejected.id}`}
                        >
                          See the decision →
                        </Link>
                      </div>
                    )}

                    <div className="mt-3.5 flex flex-wrap items-center gap-3 border-t border-evergreen-900/[0.06] pt-3 text-xs">
                      {attempt.exams?.invite_token && (
                        <Link
                          className="font-semibold text-evergreen-800 underline-offset-2 hover:underline"
                          href={`/exam/join/${attempt.exams.invite_token}`}
                        >
                          {submitted ? "Open examination access page" : "Continue examination →"}
                        </Link>
                      )}
                      {Boolean(attempt.exams?.settings?.results_published) && attempt.score !== null && (
                        <Link
                          prefetch={false}
                          className="inline-flex items-center gap-1 rounded-lg bg-evergreen-800 px-3 py-1.5 font-semibold text-white transition hover:bg-evergreen-900"
                          href={`/student/results/${attempt.id}`}
                        >
                          View criterion results &amp; MYP grade →
                        </Link>
                      )}
                      {isAttemptEligibleForPaperPdf(attempt.status) && attempt.exams?.settings?.archived !== true && (
                        <CandidatePaperDownloadButton
                          mode="student"
                          attemptId={attempt.id}
                          label="Download My Exam (PDF)"
                          variant="outline"
                        />
                      )}
                    </div>
                  </Card>
                );
              })}
              <p className="text-[11px] text-ink-soft">
                To request a retake, open your submitted confirmation page and choose &ldquo;Request a retake&rdquo;.
                Your institution&apos;s access code is required.
              </p>
            </div>
          )}
        </section>

        <footer className="student-footer flex flex-wrap items-center justify-between gap-3 border-t border-evergreen-900/12 pt-5 text-xs">
          <p className="text-ink-soft">Need help? Contact your institution for examination codes and instructions.</p>
          <div className="flex flex-wrap items-center gap-4">
            {ctx.memberships.length > 1 && !ctx.tenantSlug && (
              <Link href="/workspaces" className="font-semibold text-evergreen-800 underline underline-offset-4">
                Switch workspace
              </Link>
            )}
            <SignOutButton />
          </div>
        </footer>
      </main>
    </div>
  );
}
