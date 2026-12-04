import { PlatformUrlActions } from "@/components/platform/PlatformUrlActions";
import {
  WorkspaceActions,
  WorkspaceLive,
  WorkspaceQueue,
  WorkspaceUpcoming,
} from "@/components/dashboard/TeacherWorkspace";
import { DashboardMetricStrip } from "@/components/dashboard/DashboardPage";
import { loadTeacherWorkspace } from "@/lib/teacherWorkspaceServer";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { getEntitlementFor } from "@/lib/entitlements";
import { createClient } from "@/lib/supabase/server";
import { organizationPlatformAccess } from "@/lib/tenant";
import type { Metadata } from "next";
import Link from "next/link";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the session's own organization.
  const { date: fmtDate, dateTime: fmtDateTime } = await requestFormatter(org?.id ?? null);
  const sp = await searchParams;
  const supabase = await createClient();

  type Overview = {
    counts: { quizzes: number; questions: number; exams: number; members: number; sessions: number };
    recentSessions: {
      id: string; title: string | null; join_code: string; created_at: string; status: string;
      quizzes: { title: string } | null;
    }[];
    recentExams: {
      id: string; title: string; duration_minutes: number; access_code: string; status: string;
    }[];
    platform: {
      slug: string; name: string; status: string; portal_enabled: boolean | null;
      custom_domain: string | null; platform_domain_status: string | null;
    } | null;
  };

  const emptyOverview: Overview = {
    counts: { quizzes: 0, questions: 0, exams: 0, members: 0, sessions: 0 },
    recentSessions: [],
    recentExams: [],
    platform: null,
  };

  // One SECURITY DEFINER RPC returns the whole dashboard payload (counts,
  // recent sessions/exams, platform row). It validates the caller's active
  // membership of `org.id` and scopes every aggregate to that organisation.
  // The old path issued 8 parallel REST queries plus a ninth subscription
  // query, and each exact count evaluated per-row RLS predicates.
  let degradedMetrics = false;
  const [overviewResult, entitlement, perms] = await Promise.all([
    supabase.rpc("workspace_overview", { p_org: org.id }),
    getEntitlementFor(supabase, ctx, org.id).catch(() => ({
      planName: "Standard",
      status: "active" as const,
      trialEndsAt: null,
      currentPeriodEnd: null,
    })),
    canOperateMany(ctx, org.id, {
      canCreateQuestion: { permission: "questions.create", module: "question_bank" },
      canCreateQuiz: { permission: "quizzes.create", module: "quizzes" },
      canCreateExam: { permission: "exams.create", module: "examinations" },
      canHostSession: { permission: "competitions.edit", module: "competitions" },
      canViewExamCodes: { permission: "candidate_links.edit", module: "exam_share_codes" },
      canViewBilling: { permission: "billing.view", module: "billing" },
      canManageOrg: { permission: "organizations.edit", module: "org_settings" },
      canManageMembers: { permission: "organizations.manage_members", module: "accounts" },
      canViewRoles: { permission: "roles.view", module: "accounts" },
      canManageTeam: { permission: "organizations.manage_members", module: "team" },
      canManageTeachers: { permission: "organizations.manage_members", module: "teachers" },
    }),
  ]);
  const isFounder = org.role === "school_founder";
  const isSchoolAdmin = !isFounder && (org.role === "admin" || org.role === "owner");

  let overview: Overview | null = overviewResult.error
    ? null
    : (overviewResult.data as Overview | null);

  // The signed-in teacher's subject specializations for THIS organization
  // (teacher_subjects). Shown on the workspace home so the platform treats
  // teachers as subject specialists rather than generic accounts.
  const { data: mySubjectRows } = await supabase
    .from("teacher_subjects")
    .select("subjects(id, name)")
    .eq("organization_id", org.id)
    .eq("profile_id", ctx.user.id)
    .order("created_at");
  const mySubjects = (mySubjectRows ?? [])
    .map((row) => (row.subjects as unknown as { id: string; name: string } | null) ?? null)
    .filter((subject): subject is { id: string; name: string } => Boolean(subject));

  // ── The teacher's actual work ─────────────────────────────────────────────
  // Phase 1B replaced five running totals with this. It answers "what needs me
  // today", scoped to this organization, and it is the first thing rendered
  // below the greeting. A founder reads the same queue (they supervise the same
  // papers) but gets no authoring shortcuts — see `actions` below.
  const workspace = await loadTeacherWorkspace(supabase, org.id);

  if (!overview) {
    // Backward-compatible fallback: if the migration has not reached the
    // database yet, render the same dashboard from direct, tenant-scoped reads
    // rather than showing empty metrics.
    degradedMetrics = true;
    const [quizCount, questionCount, examCount, memberCount, sessionCount, recent, upcoming, platformRow] =
      await Promise.all([
        supabase.from("quizzes").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
        supabase.from("questions").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
        supabase.from("exams").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
        supabase.from("organization_members").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
        supabase.from("quiz_sessions").select("id", { count: "exact", head: true }).eq("organization_id", org.id).in("status", ["lobby", "live"]),
        supabase.from("quiz_sessions").select("*, quizzes(title)").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(5),
        supabase.from("exams").select("*").eq("organization_id", org.id).order("created_at", { ascending: false }).limit(5),
        supabase
          .from("organizations")
          .select("slug, name, status, portal_enabled, custom_domain, platform_domain_status")
          .eq("id", org.id)
          .maybeSingle(),
      ]);
    overview = {
      counts: {
        quizzes: quizCount.count ?? 0,
        questions: questionCount.count ?? 0,
        exams: examCount.count ?? 0,
        members: memberCount.count ?? 0,
        sessions: sessionCount.count ?? 0,
      },
      recentSessions: (recent.data ?? []) as Overview["recentSessions"],
      recentExams: (upcoming.data ?? []) as Overview["recentExams"],
      platform: (platformRow.data ?? null) as Overview["platform"],
    };
  }

  const data = overview ?? emptyOverview;
  const quizzes = { count: data.counts.quizzes };
  const questions = { count: data.counts.questions };
  const exams = { count: data.counts.exams };
  const members = { count: data.counts.members };
  const sessions = { count: data.counts.sessions };
  const recentSessions = { data: data.recentSessions };
  const upcomingExams = { data: data.recentExams };

  const platform = organizationPlatformAccess(
    data.platform ?? { slug: org.slug, status: org.status },
  );

  return (
    <>
      {sp?.e === "module" && (
        <p role="alert" className="mb-6 rounded-lg bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          That module is disabled for this organization. Its page, navigation entry and direct links are all
          restricted by the current plan configuration — a Super Admin can enable it in Plan &amp; Module Management.
        </p>
      )}
      {sp?.e === "forbidden" && (
        <p role="alert" className="mb-6 rounded-lg bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          Your role does not include access to that administrative section. Use the operational oversight modules in the sidebar.
        </p>
      )}
      {/* Command Center Header */}
      <section className="mb-6 flex flex-col gap-5 border-b border-evergreen-950/[0.08] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="green">
              {isFounder
                ? "Institutional Supervision"
                : isSchoolAdmin
                  ? "School Administration"
                  : "Assessment Workspace"}
            </Badge>
            <Badge tone="gold">{entitlement.planName} plan</Badge>
            <span className="text-xs text-ink-soft">
              {entitlement.status === "trialing" && entitlement.trialEndsAt
                ? `Trial until ${fmtDate(entitlement.trialEndsAt)}`
                : entitlement.status === "active" && entitlement.currentPeriodEnd
                  ? `Active until ${fmtDate(entitlement.currentPeriodEnd)}`
                  : "Standard"}
            </span>
          </div>
          <h1 className="mt-2.5 font-display text-[1.75rem] font-semibold leading-tight tracking-[-0.025em] text-[#062518] sm:text-[2rem]">
            Welcome back, {ctx.profile.full_name?.split(" ")[0] || "there"}
          </h1>
          <p className="mt-1 text-[13.5px] leading-relaxed text-ink-soft">
            {org.name} ·{" "}
            {isFounder
              ? "Read-only operational overview across examinations, results, classes, and activities."
              : "Command center for assessments, academics, and institutional operations."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {perms.canCreateQuestion && (
            <ButtonLink href="/dashboard/questions/new" variant="outline" className="text-xs">
              New question
            </ButtonLink>
          )}
          {perms.canCreateQuiz && (
            <ButtonLink href="/dashboard/quizzes/new" variant="outline" className="text-xs">
              New quiz
            </ButtonLink>
          )}
          {perms.canCreateExam && (
            <ButtonLink href="/dashboard/exams/new" variant="primary" className="text-xs">
              Schedule an exam
            </ButtonLink>
          )}
          {perms.canViewBilling && (
            <ButtonLink href="/dashboard/billing" variant="ghost" className="text-xs">
              Plan &amp; billing
            </ButtonLink>
          )}
          {isFounder && (
            <>
              <ButtonLink href="/supervision" variant="gold" className="text-xs">
                Executive summary
              </ButtonLink>
              <ButtonLink href="/dashboard/results" variant="outline" className="text-xs">
                Results &amp; validation
              </ButtonLink>
              <ButtonLink href="/dashboard/exams" variant="outline" className="text-xs">
                Examinations
              </ButtonLink>
            </>
          )}
        </div>
      </section>

      {degradedMetrics && (
        <div role="status" className="mb-5 rounded-xl border border-amber-500/40 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Some workspace summary counters are still refreshing. Examinations and live monitoring remain accessible from the sidebar.
        </div>
      )}

      {/* The workspace comes before the counters. What needs doing outranks
          what exists, so a teacher reads a task list before a total. */}
      {workspace.degraded && (
        <div role="status" className="mb-5 rounded-xl border border-amber-500/40 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          The marking queue could not be loaded just now, so nothing is listed below. Your examinations and results are
          unaffected — open <Link href="/dashboard/results" className="font-semibold underline">Results &amp; grading</Link> to see them directly.
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <WorkspaceQueue model={workspace.model} />
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-6">
          <WorkspaceLive model={workspace.model} />
          <WorkspaceUpcoming model={workspace.model} />
        </div>
      </div>

      {!isFounder && (
        <div className="mt-6">
          <WorkspaceActions
            actions={[
              ...(perms.canCreateExam ? [{ label: "New examination", href: "/dashboard/exams/new", hint: "Schedule a timed, server-owned sitting" }] : []),
              ...(perms.canCreateQuestion ? [{ label: "New question", href: "/dashboard/questions/new", hint: "Author into this subject's bank" }] : []),
              { label: "Question bank", href: "/dashboard/questions", hint: "Find, preview and reuse existing questions" },
              { label: "Results & grading", href: "/dashboard/results", hint: "Mark scripts, validate and publish" },
            ]}
          />
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[17px] font-semibold tracking-tight text-[#062518]">
          Your workspace in numbers
        </h2>
        <p className="text-xs text-ink-soft">Running totals for context — the queue above is what needs action.</p>
      </div>
      <DashboardMetricStrip
        className="mt-2.5"
        items={[
          { label: "Examinations", value: exams.count ?? 0, tone: "emerald" },
          { label: "Quizzes", value: quizzes.count ?? 0 },
          { label: "Questions in bank", value: questions.count ?? 0 },
          { label: "Live / open sessions", value: sessions.count ?? 0, tone: (sessions.count ?? 0) > 0 ? "emerald" : "muted" },
          { label: "Team members", value: members.count ?? 0 },
        ]}
      />

      {mySubjects.length > 0 && (
        <Card className="mt-6 p-5" data-testid="my-subjects">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-evergreen-950">My subjects</h2>
              <p className="mt-1 text-sm text-ink-soft">
                Your teaching specializations in {org.name}. These preselect the subject when you author questions and
                examinations.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {mySubjects.map((subject) => (
                <Badge key={subject.id} tone="green">{subject.name}</Badge>
              ))}
            </div>
          </div>
        </Card>
      )}

      <Card className="mt-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-evergreen-950">My Institution&apos;s Platform</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Your institution&apos;s official platform address — share it with students, teachers and parents.
            </p>
            {platform.url ? (
              <a
                href={platform.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 block max-w-xl break-all rounded-lg border border-evergreen-900/15 bg-cream px-3 py-2 font-mono text-sm text-evergreen-900 underline-offset-2 hover:underline"
              >
                {platform.url}
              </a>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">{platform.detail}</p>
            )}
          </div>
          <Badge tone={platform.tone}>{platform.label}</Badge>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <PlatformUrlActions
            url={platform.url}
            size="sm"
            openLabel="Open My Platform"
            copyLabel="Copy Platform Link"
            shareLabel="Share Platform Link"
          />
          {perms.canManageOrg && (
            <Link href="/dashboard/platform" className="text-sm font-medium text-evergreen-700 underline-offset-2 hover:underline">
              Platform details →
            </Link>
          )}
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-evergreen-950">Recent live sessions</h2>
            <Link href="/dashboard/reports" className="text-sm font-medium text-evergreen-700 underline-offset-2 hover:underline">All reports</Link>
          </div>
          {(recentSessions.data ?? []).length === 0 ? (
            <p className="text-sm text-ink-soft">No sessions yet.</p>
          ) : (
            <ul className="divide-y divide-evergreen-900/10">
              {(recentSessions.data ?? []).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-ink">{s.title || (s.quizzes as { title: string } | null)?.title || "Live session"}</p>
                    <p className="text-xs text-ink-soft">
                      {perms.canHostSession && s.join_code ? `Code ${s.join_code} · ` : ""}
                      {fmtDateTime(s.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={s.status === "live" ? "amber" : s.status === "ended" ? "gray" : "green"}>{s.status}</Badge>
                    {s.status !== "ended" && perms.canHostSession ? (
                      <Link href={`/dashboard/sessions/${s.id}/host`} className="text-sm font-medium text-evergreen-700 underline-offset-2 hover:underline">Host</Link>
                    ) : (
                      <Link href={`/dashboard/reports/session/${s.id}`} className="text-sm font-medium text-evergreen-700 underline-offset-2 hover:underline">Report</Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-evergreen-950">Examinations</h2>
            <Link href="/dashboard/exams" className="text-sm font-medium text-evergreen-700 underline-offset-2 hover:underline">View all</Link>
          </div>
          {(upcomingExams.data ?? []).length === 0 ? (
            <p className="text-sm text-ink-soft">No examinations yet.</p>
          ) : (
            <ul className="divide-y divide-evergreen-900/10">
              {(upcomingExams.data ?? []).map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-ink">{e.title}</p>
                    <p className="text-xs text-ink-soft">
                      {e.duration_minutes} min
                      {perms.canViewExamCodes && e.access_code ? ` · Code ${e.access_code}` : " · Access credentials protected"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={e.status === "open" ? "amber" : "gray"}>{e.status}</Badge>
                    <Link href={`/dashboard/exams/${e.id}`} className="text-sm font-medium text-evergreen-700 underline-offset-2 hover:underline">Open</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {isSchoolAdmin && (perms.canManageMembers || perms.canViewRoles || perms.canManageOrg) && (
        <Card className="mt-6 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-evergreen-950">School administration</h2>
              <p className="mt-1 text-sm text-ink-soft">
                Direct access to authorized institutional management modules for {org.name}.
              </p>
            </div>
            <Badge tone="green">School Administrator</Badge>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              perms.canManageMembers
                ? [
                    "Accounts & permissions",
                    "Provision teachers, School Administrators, and School Founder accounts from the centralized RBAC catalog.",
                    "/dashboard/accounts",
                  ]
                : null,
              perms.canViewRoles
                ? [
                    "Role & access management",
                    "Review organization roles, manage permitted RBAC assignments, and inspect effective permissions.",
                    "/dashboard/rbac",
                  ]
                : null,
              perms.canManageTeachers
                ? [
                    "Teachers & faculty",
                    "Manage teaching accounts, class assignments, and subject specializations.",
                    "/dashboard/teachers",
                  ]
                : null,
              perms.canManageTeam
                ? [
                    "Staff & invitations",
                    "Review workspace members, create invitation links, and manage active roles.",
                    "/dashboard/team",
                  ]
                : null,
              perms.canManageOrg
                ? [
                    "Organization settings",
                    "Configure school branding, examination templates, proctoring retention, and portal access.",
                    "/dashboard/settings",
                  ]
                : null,
              [
                "Institutional supervision",
                "Open the read-only executive oversight summary across all institutional domains.",
                "/supervision",
              ],
            ]
              .filter((entry): entry is [string, string, string] => Boolean(entry))
              .map(([title, description, href]) => (
                <Link
                  key={href}
                  href={href}
                  className="rounded-xl border border-evergreen-900/10 bg-cream p-4 transition hover:border-evergreen-600/40 hover:shadow-[var(--shadow-card)]"
                >
                  <p className="font-semibold text-evergreen-950">{title}</p>
                  <p className="mt-1 text-sm text-ink-soft">{description}</p>
                </Link>
              ))}
          </div>
        </Card>
      )}

      {isFounder ? (
        <Card className="mt-6 p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Institutional oversight shortcuts</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              ["Results & validation", "Inspect published & unpublished results, awaiting validation, and marking progress.", "/dashboard/results"],
              ["Academic structure & classes", "Review classes, subjects, student participation, and MYP results.", "/dashboard/academics/classes"],
              ["Executive supervision summary", "View the unified 17-domain institutional supervision summary.", "/supervision"],
            ].map(([t, b, href]) => (
              <Link key={t} href={href} className="rounded-xl border border-evergreen-900/10 bg-cream p-4 transition hover:border-evergreen-600/40 hover:shadow-[var(--shadow-card)]">
                <p className="font-semibold text-evergreen-950">{t}</p>
                <p className="mt-1 text-sm text-ink-soft">{b}</p>
              </Link>
            ))}
          </div>
        </Card>
      ) : (perms.canCreateQuestion || perms.canCreateQuiz) ? (
        <Card className="mt-6 p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Quick start</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              ["1 · Add questions", "Build your bank with mathematics, media and explanations.", "/dashboard/questions/new"],
              ["2 · Assemble a quiz", "Pick questions, set timing and randomization, publish.", "/dashboard/quizzes/new"],
              ["3 · Go live or examine", "Start a live session with a join code — or schedule a formal exam.", "/dashboard/quizzes"],
            ].map(([t, b, href]) => (
              <Link key={t} href={href} className="rounded-xl border border-evergreen-900/10 bg-cream p-4 transition hover:border-evergreen-600/40 hover:shadow-[var(--shadow-card)]">
                <p className="font-semibold text-evergreen-950">{t}</p>
                <p className="mt-1 text-sm text-ink-soft">{b}</p>
              </Link>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}
