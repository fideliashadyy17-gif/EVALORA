import {
  AreaTrendChart,
  DonutDistributionChart,
  HorizontalBarChart,
  SegmentedBarChart,
} from "@/components/charts/InteractiveCharts";
import { DashboardMetricStrip } from "@/components/dashboard/DashboardPage";
import {
  CorrectorDashboardOverview,
  OrganizerDashboardOverview,
  SupervisorDashboardOverview,
  TeacherDashboardOverview,
  type RoleAssignedClass,
  type RoleCompetitionSummary,
} from "@/components/dashboard/RoleOverviews";
import {
  WorkspaceLive,
  WorkspaceQueue,
  WorkspaceUpcoming,
} from "@/components/dashboard/TeacherWorkspace";
import { PlatformUrlActions } from "@/components/platform/PlatformUrlActions";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { buildDailyTrend, computeScoreBands, computeWindowDelta } from "@/lib/analyticsHelpers";
import { activeOrg, requireUser } from "@/lib/auth";
import { getEntitlementFor } from "@/lib/entitlements";
import { requestFormatter } from "@/lib/formattingRequest";
import { canOperateMany } from "@/lib/operationalAccess";
import { chunkIds } from "@/lib/requestUtils";
import { createClient } from "@/lib/supabase/server";
import { loadTeacherWorkspace } from "@/lib/teacherWorkspaceServer";
import { organizationPlatformAccess } from "@/lib/tenant";
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  FileCheck2,
  Globe,
  Plus,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const ORG_CHART_COLORS = ["#0a5c36", "#c9a227", "#1e7a4e", "#2d6a4f", "#8a6d14", "#40916c"];

const QTYPE_SHORT: Record<string, string> = {
  single_choice: "MCQ",
  multiple_choice: "Multi",
  assess_parts: "Parts",
  open_ended: "Open",
  numeric: "Num",
  true_false: "T/F",
  short_answer: "Short",
  matching: "Match",
  ordering: "Order",
  fill_blank: "Blank",
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const [{ date: fmtDate, dateTime: fmtDateTime, number: fmtNum }, sp, supabase] = await Promise.all([
    requestFormatter(org?.id ?? null),
    searchParams,
    createClient(),
  ]);

  type Overview = {
    counts: { quizzes: number; questions: number; exams: number; members: number; sessions: number };
    recentSessions: {
      id: string;
      title: string | null;
      join_code: string;
      created_at: string;
      status: string;
      quizzes: { title: string } | null;
    }[];
    recentExams: {
      id: string;
      title: string;
      duration_minutes: number;
      access_code: string;
      status: string;
    }[];
    platform: {
      slug: string;
      name: string;
      status: string;
      portal_enabled: boolean | null;
      custom_domain: string | null;
      platform_domain_status: string | null;
    } | null;
  };

  const emptyOverview: Overview = {
    counts: { quizzes: 0, questions: 0, exams: 0, members: 0, sessions: 0 },
    recentSessions: [],
    recentExams: [],
    platform: null,
  };

  let degradedMetrics = false;

  // Wave 1: RPC overview, entitlement, RBAC checks, teacher subjects, action queue,
  // and lightweight tenant-scoped analytics summaries — all in parallel (RLS enforced).
  const [
    overviewResult,
    entitlement,
    perms,
    mySubjectsRes,
    workspace,
    classesCountRes,
    studentsCountRes,
    orgExamsRes,
    questionTypesRes,
    attendanceRes,
  ] = await Promise.all([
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
    supabase
      .from("teacher_subjects")
      .select("subjects(id, name)")
      .eq("organization_id", org.id)
      .eq("profile_id", ctx.user.id)
      .order("created_at"),
    loadTeacherWorkspace(supabase, org.id),
    supabase.from("classes").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
    supabase
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", org.id)
      .eq("status", "active"),
    supabase
      .from("exams")
      .select("id, title, status")
      .eq("organization_id", org.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(120),
    supabase.from("questions").select("type").eq("organization_id", org.id).limit(5000),
    supabase.from("attendance_records").select("status").eq("organization_id", org.id).limit(2000),
  ]);

  const isFounder = org.role === "school_founder";
  const isSchoolAdmin = !isFounder && (org.role === "admin" || org.role === "owner");

  let overview: Overview | null = overviewResult.error ? null : (overviewResult.data as Overview | null);

  const mySubjects = (mySubjectsRes.data ?? [])
    .map((row) => (row.subjects as unknown as { id: string; name: string } | null) ?? null)
    .filter((subject): subject is { id: string; name: string } => Boolean(subject));

  // Wave 2: Bounded, chunked (.in 50/batch) org exam attempts for live analytics charts.
  const orgExams = (orgExamsRes.data ?? []) as { id: string; title: string; status: string }[];
  const examIds = orgExams.map((e) => e.id);
  type AttemptMetricRow = {
    exam_id: string;
    started_at: string | null;
    status: string | null;
    score: number | null;
    max_score: number | null;
    pending_manual_count: number | null;
  };

  const [fallbackOverview, attemptRows] = await Promise.all([
    !overview
      ? (async (): Promise<Overview> => {
          degradedMetrics = true;
          const [quizCount, questionCount, examCount, memberCount, sessionCount, recent, upcoming, platformRow] =
            await Promise.all([
              supabase.from("quizzes").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
              supabase.from("questions").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
              supabase.from("exams").select("id", { count: "exact", head: true }).eq("organization_id", org.id),
              supabase
                .from("organization_members")
                .select("id", { count: "exact", head: true })
                .eq("organization_id", org.id),
              supabase
                .from("quiz_sessions")
                .select("id", { count: "exact", head: true })
                .eq("organization_id", org.id)
                .in("status", ["lobby", "live"]),
              supabase
                .from("quiz_sessions")
                .select("*, quizzes(title)")
                .eq("organization_id", org.id)
                .order("created_at", { ascending: false })
                .limit(5),
              supabase
                .from("exams")
                .select("*")
                .eq("organization_id", org.id)
                .order("created_at", { ascending: false })
                .limit(5),
              supabase
                .from("organizations")
                .select("slug, name, status, portal_enabled, custom_domain, platform_domain_status")
                .eq("id", org.id)
                .maybeSingle(),
            ]);
          return {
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
        })()
      : Promise.resolve(null),
    examIds.length > 0
      ? Promise.all(
          chunkIds(examIds).map((batch) =>
            supabase
              .from("exam_attempts")
              .select("exam_id, started_at, status, score, max_score, pending_manual_count")
              .in("exam_id", batch)
              .limit(1000)
              .then((r) => (r.data ?? []) as AttemptMetricRow[]),
          ),
        )
          .then((chunks) => chunks.flat())
          .catch(() => [] as AttemptMetricRow[])
      : Promise.resolve([] as AttemptMetricRow[]),
  ]);

  if (fallbackOverview) overview = fallbackOverview;

  const data = overview ?? emptyOverview;
  const platform = organizationPlatformAccess(data.platform ?? { slug: org.slug, status: org.status });

  // ── Real org-scoped analytics computations (zero fabricated numbers) ────
  const classesCount = classesCountRes.count ?? 0;
  const studentsCount = studentsCountRes.count ?? 0;
  const openExamsCount = orgExams.filter((e) => e.status === "open").length;
  const scheduledExamsCount = orgExams.filter((e) => e.status === "scheduled").length;
  const totalAttempts = attemptRows.length;
  const pendingMarkingCount = attemptRows.filter((a) => (a.pending_manual_count ?? 0) > 0).length;

  // Daily attempt trend (trailing 30 days)
  const attemptTrend = buildDailyTrend(
    attemptRows.map((a) => a.started_at),
    30,
  );
  const attemptDelta = computeWindowDelta(attemptTrend, 7);

  // Score distribution bands (submitted/graded with max_score > 0)
  const bands = computeScoreBands(attemptRows);
  const scoreSlices = [
    { id: "excellent", label: "85–100%", value: bands.excellent, color: "#0a5c36" },
    { id: "proficient", label: "70–84%", value: bands.proficient, color: "#2d8a5e" },
    { id: "developing", label: "50–69%", value: bands.developing, color: "#c9a227" },
    { id: "below", label: "Under 50%", value: bands.below, color: "#b45309" },
  ];

  // Top examinations by participation & real average %
  const examStats = new Map<string, { count: number; pctSum: number; graded: number }>();
  for (const a of attemptRows) {
    const cur = examStats.get(a.exam_id) ?? { count: 0, pctSum: 0, graded: 0 };
    cur.count += 1;
    if (a.status !== "in_progress" && typeof a.score === "number" && typeof a.max_score === "number" && a.max_score > 0) {
      cur.pctSum += Math.max(0, Math.min(100, (a.score / a.max_score) * 100));
      cur.graded += 1;
    }
    examStats.set(a.exam_id, cur);
  }
  const examTitleMap = new Map(orgExams.map((e) => [e.id, e]));
  const topExamBars = [...examStats.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 6)
    .map(([examId, st], idx) => {
      const ex = examTitleMap.get(examId);
      return {
        id: examId,
        label: ex?.title ?? "Examination",
        value: st.count,
        valueLabel: `${fmtNum(st.count)} att.`,
        secondaryPct: st.graded > 0 ? st.pctSum / st.graded : null,
        meta: ex?.status ? `Status: ${ex.status}${st.graded > 0 ? ` · ${fmtNum(st.graded)} graded` : ""}` : undefined,
        color: idx === 0 ? "#0a5c36" : idx === 1 ? "#1e7a4e" : "#2d6a4f",
        href: `/dashboard/exams/${examId}`,
      };
    });

  // Question bank composition
  const qTypeMap = new Map<string, number>();
  for (const row of (questionTypesRes.data ?? []) as { type: string | null }[]) {
    const key = row.type || "other";
    qTypeMap.set(key, (qTypeMap.get(key) ?? 0) + 1);
  }
  const qTypeBars = [...qTypeMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([type, count], idx) => ({
      id: type,
      label: type.replace(/_/g, " "),
      shortLabel: QTYPE_SHORT[type] ?? type.replace(/_/g, " ").slice(0, 6),
      value: count,
      color: ORG_CHART_COLORS[idx % ORG_CHART_COLORS.length],
      href: `/dashboard/questions?type=${encodeURIComponent(type)}`,
    }));

  // Optional attendance snapshot — ONLY rendered when this org has real attendance rows
  const attRows = (attendanceRes.data ?? []) as { status: string | null }[];
  const attMap = new Map<string, number>();
  for (const r of attRows) {
    const s = (r.status || "unknown").toLowerCase();
    attMap.set(s, (attMap.get(s) ?? 0) + 1);
  }
  const hasAttendance = attRows.length > 0;
  const attPresent = attMap.get("present") ?? 0;
  const attRatePct = hasAttendance ? Math.round((attPresent / attRows.length) * 100) : null;

  // Compact actionable attention alerts (only real non-zero items!)
  const queueTotal = workspace.model.queue.length;
  const attentionPills: { id: string; label: string; value: string; href: string; tone: "emerald" | "amber" | "gold" }[] = [];
  if (pendingMarkingCount > 0) {
    attentionPills.push({
      id: "marking",
      label: "Scripts awaiting marking",
      value: fmtNum(pendingMarkingCount),
      href: "/dashboard/results",
      tone: "amber",
    });
  }
  if (openExamsCount > 0) {
    attentionPills.push({
      id: "open-exams",
      label: "Open examinations",
      value: fmtNum(openExamsCount),
      href: "/dashboard/exams?status=open",
      tone: "emerald",
    });
  }
  if (data.counts.sessions > 0) {
    attentionPills.push({
      id: "live-sessions",
      label: "Live / lobby quiz sessions",
      value: fmtNum(data.counts.sessions),
      href: "/dashboard/competitions",
      tone: "gold",
    });
  }
  if (scheduledExamsCount > 0) {
    attentionPills.push({
      id: "scheduled",
      label: "Upcoming scheduled exams",
      value: fmtNum(scheduledExamsCount),
      href: "/dashboard/exams?status=scheduled",
      tone: "emerald",
    });
  }

  const role = org.role;
  const firstName = ctx.profile.full_name?.split(" ")[0] || "there";

  // Dedicated role-tailored Overviews for non-owner/admin staff roles.
  // Owner, Admin, and School Founder keep the completed PR #210 Executive Overview untouched.
  if (role === "teacher" || role === "supervisor" || role === "corrector" || role === "organizer") {
    const sharedProps = {
      orgName: org.name,
      planName: entitlement.planName,
      firstName,
      degradedMetrics,
      moduleBlocked: sp?.e === "module",
      workspaceModel: workspace.model,
      workspaceLiveHref: "/dashboard/monitoring",
      counts: data.counts,
      recentExams: data.recentExams,
      recentSessions: data.recentSessions,
      perms: {
        canCreateQuestion: perms.canCreateQuestion,
        canCreateQuiz: perms.canCreateQuiz,
        canCreateExam: perms.canCreateExam,
        canHostSession: perms.canHostSession,
        canViewExamCodes: perms.canViewExamCodes,
      },
      platformUrl: platform.url ?? "",
      platformLabel: platform.label,
      platformTone: platform.tone,
      fmtNum,
      fmtDateTime,
    };

    if (role === "teacher") {
      const [taRes, hwDueRes] = await Promise.all([
        supabase
          .from("teaching_assignments")
          .select("class_id, role, classes(id, name), subjects(name)")
          .eq("organization_id", org.id)
          .eq("teacher_id", ctx.user.id)
          .limit(60),
        supabase
          .from("assessment_contributions")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org.id)
          .eq("status", "published")
          .eq("category_key", "homework")
          .neq("submission_state", "returned"),
      ]);

      type TaRow = {
        class_id: string;
        role: string | null;
        classes: { id: string; name: string } | null;
        subjects: { name: string } | null;
      };
      const taRows = (taRes.data ?? []) as unknown as TaRow[];
      const assignedClassIds = [...new Set(taRows.map((r) => r.class_id).filter(Boolean))];
      const enrollCountByClass = new Map<string, number>();

      if (assignedClassIds.length > 0) {
        const enrollChunks = await Promise.all(
          chunkIds(assignedClassIds).map((batch) =>
            supabase
              .from("student_enrollments")
              .select("class_id")
              .eq("organization_id", org.id)
              .eq("status", "active")
              .in("class_id", batch)
              .limit(2000)
              .then((r) => (r.data ?? []) as { class_id: string }[]),
          ),
        ).catch(() => [] as { class_id: string }[][]);
        for (const row of enrollChunks.flat()) {
          enrollCountByClass.set(row.class_id, (enrollCountByClass.get(row.class_id) ?? 0) + 1);
        }
      }

      const classMap = new Map<string, RoleAssignedClass>();
      for (const r of taRows) {
        const cid = r.class_id;
        const cname = r.classes?.name;
        if (!cid || !cname) continue;
        const cur = classMap.get(cid) ?? {
          id: cid,
          name: cname,
          subjects: [],
          studentCount: enrollCountByClass.get(cid) ?? 0,
          role: r.role ?? "teacher",
        };
        if (r.subjects?.name && !cur.subjects.includes(r.subjects.name)) {
          cur.subjects.push(r.subjects.name);
        }
        classMap.set(cid, cur);
      }

      const deltaLabel = attemptDelta?.label ?? null;

      return (
        <TeacherDashboardOverview
          {...sharedProps}
          mySubjects={mySubjects}
          assignedClasses={[...classMap.values()]}
          orgClassesCount={classesCount}
          orgStudentsCount={studentsCount}
          homeworkDueCount={hwDueRes.count ?? 0}
          openExamsCount={openExamsCount}
          scheduledExamsCount={scheduledExamsCount}
          pendingMarkingCount={pendingMarkingCount}
          gradedMeanPct={bands.averagePct}
          gradedCount={bands.gradedCount}
          attemptTrend={attemptTrend}
          attemptDeltaLabel={deltaLabel}
          scoreSlices={scoreSlices}
          topExamBars={topExamBars}
          totalAttempts={totalAttempts}
        />
      );
    }

    if (role === "supervisor") {
      const [retakesRes, incHighRes, incMedRes, incLowRes] = await Promise.all([
        supabase
          .from("exam_retake_requests")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org.id)
          .eq("status", "pending"),
        supabase
          .from("proctoring_incidents")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org.id)
          .in("status", ["open", "investigating"])
          .eq("severity", "high"),
        supabase
          .from("proctoring_incidents")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org.id)
          .in("status", ["open", "investigating"])
          .eq("severity", "medium"),
        supabase
          .from("proctoring_incidents")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", org.id)
          .in("status", ["open", "investigating"])
          .eq("severity", "low"),
      ]);

      const inProgressAttemptsCount = attemptRows.filter((a) => a.status === "in_progress").length;

      return (
        <SupervisorDashboardOverview
          {...sharedProps}
          openExamsCount={openExamsCount}
          scheduledExamsCount={scheduledExamsCount}
          inProgressAttemptsCount={inProgressAttemptsCount}
          pendingRetakesCount={retakesRes.count ?? 0}
          incidentsHigh={incHighRes.count ?? 0}
          incidentsMedium={incMedRes.count ?? 0}
          incidentsLow={incLowRes.count ?? 0}
        />
      );
    }

    if (role === "corrector") {
      const gaRes = await supabase
        .from("grading_assignments")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", org.id)
        .eq("grader_id", ctx.user.id);

      const inProgressCount = attemptRows.filter((a) => a.status === "in_progress").length;
      const pendingByExam = new Map<string, number>();
      for (const a of attemptRows) {
        if ((a.pending_manual_count ?? 0) > 0) {
          pendingByExam.set(a.exam_id, (pendingByExam.get(a.exam_id) ?? 0) + 1);
        }
      }
      const pendingExamBars = [...pendingByExam.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([examId, cnt]) => {
          const ex = examTitleMap.get(examId);
          return {
            id: examId,
            label: ex?.title ?? "Examination",
            value: cnt,
            valueLabel: `${fmtNum(cnt)} pending`,
            color: "#c9a227",
            href: `/dashboard/exams/${examId}`,
          };
        });

      return (
        <CorrectorDashboardOverview
          {...sharedProps}
          pendingMarkingCount={pendingMarkingCount}
          gradedCount={bands.gradedCount}
          inProgressCount={inProgressCount}
          assignedGradingCount={gaRes.count ?? 0}
          gradedMeanPct={bands.averagePct}
          scoreSlices={scoreSlices}
          pendingExamBars={pendingExamBars}
        />
      );
    }

    // organizer
    const compsRes = await supabase
      .from("competitions")
      .select("id, title, status, created_at")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false })
      .limit(40);

    return (
      <OrganizerDashboardOverview
        {...sharedProps}
        competitions={(compsRes.data ?? []) as RoleCompetitionSummary[]}
        qTypeBars={qTypeBars}
      />
    );
  }

  return (
    <div className="space-y-6">
      {sp?.e === "module" && (
        <p role="alert" className="rounded-xl border border-amber-500/35 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          That module is disabled for this organization by the current plan configuration — a Super Admin can enable it in Plan &amp; Module Management.
        </p>
      )}
      {sp?.e === "forbidden" && (
        <p role="alert" className="rounded-xl border border-amber-500/35 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          Your role does not include access to that administrative section. Use the operational oversight modules in the sidebar.
        </p>
      )}

      {/* 1. Concise Executive Greeting Header */}
      <section className="flex flex-col gap-4 border-b border-evergreen-950/[0.08] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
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
                  : "Active"}
            </span>
          </div>
          <h1 className="mt-2 font-display text-[1.7rem] font-semibold leading-tight tracking-[-0.025em] text-[#062518] sm:text-[2rem]">
            Welcome back, {ctx.profile.full_name?.split(" ")[0] || "there"}
          </h1>
          <p className="mt-0.5 text-xs text-ink-soft">
            {org.name}
            {classesCount > 0 ? ` · ${fmtNum(classesCount)} classes` : ""}
            {studentsCount > 0 ? ` · ${fmtNum(studentsCount)} students` : ""}
            {bands.averagePct != null ? ` · ${bands.averagePct.toFixed(1)}% graded mean` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {perms.canCreateQuestion && (
            <ButtonLink href="/dashboard/questions/new" variant="outline" className="text-xs">
              <Plus className="h-3.5 w-3.5" aria-hidden /> Question
            </ButtonLink>
          )}
          {perms.canCreateQuiz && (
            <ButtonLink href="/dashboard/quizzes/new" variant="outline" className="text-xs">
              <Plus className="h-3.5 w-3.5" aria-hidden /> Quiz
            </ButtonLink>
          )}
          {perms.canCreateExam && (
            <ButtonLink href="/dashboard/exams/new" variant="primary" className="text-xs">
              <Plus className="h-3.5 w-3.5" aria-hidden /> Schedule exam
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

      {(degradedMetrics || workspace.degraded) && (
        <div role="status" className="rounded-xl border border-amber-500/35 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950">
          {degradedMetrics
            ? "Some summary counters are refreshing — all examinations and monitoring remain accessible from the sidebar."
            : (
              <>
                The marking queue could not be loaded just now. Open{" "}
                <Link href="/dashboard/results" className="font-semibold underline">
                  Results &amp; grading
                </Link>{" "}
                directly.
              </>
            )}
        </div>
      )}

      {/* 2. Executive KPI Strip */}
      <DashboardMetricStrip
        items={[
          {
            label: "Examinations",
            value: fmtNum(data.counts.exams),
            hint: openExamsCount > 0 ? `${fmtNum(openExamsCount)} open now` : "Total assessments",
            tone: openExamsCount > 0 ? "emerald" : "default",
          },
          {
            label: "Exam Attempts",
            value: fmtNum(totalAttempts),
            hint: bands.averagePct != null ? `${bands.averagePct.toFixed(1)}% mean (${fmtNum(bands.gradedCount)} graded)` : "Across active exams",
            tone: "default",
          },
          {
            label: "Pending Marking",
            value: fmtNum(pendingMarkingCount),
            hint: queueTotal > 0 ? `${fmtNum(queueTotal)} queue item${queueTotal === 1 ? "" : "s"}` : "All caught up",
            tone: pendingMarkingCount > 0 ? "gold" : "muted",
          },
          {
            label: "Question Bank",
            value: fmtNum(data.counts.questions),
            hint: `${fmtNum(data.counts.quizzes)} quizzes`,
            tone: "emerald",
          },
          {
            label: hasAttendance ? "Attendance Rate" : "Classes & Team",
            value: hasAttendance && attRatePct != null ? `${attRatePct}%` : fmtNum(classesCount || data.counts.members),
            hint: hasAttendance
              ? `${fmtNum(attRows.length)} marks recorded`
              : `${fmtNum(data.counts.members)} staff${studentsCount > 0 ? ` · ${fmtNum(studentsCount)} students` : ""}`,
            tone: "default",
          },
        ]}
      />

      {/* 3. Attention Alerts Strip (only when actionable items exist) */}
      {attentionPills.length > 0 && (
        <section aria-label="Items needing attention" className="flex flex-wrap items-center gap-2">
          {attentionPills.map((pill) => (
            <Link
              key={pill.id}
              href={pill.href}
              prefetch={false}
              className={`group inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                pill.tone === "amber"
                  ? "border-amber-500/35 bg-amber-50 text-amber-950 hover:border-amber-600/50"
                  : pill.tone === "gold"
                    ? "border-gold-600/35 bg-gold-50 text-evergreen-950 hover:border-gold-600/60"
                    : "border-evergreen-700/20 bg-evergreen-50/80 text-evergreen-950 hover:border-evergreen-700/40"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  pill.tone === "amber"
                    ? "bg-amber-600"
                    : pill.tone === "gold"
                      ? "bg-gold-600"
                      : "bg-evergreen-600"
                }`}
              />
              <span>{pill.label}</span>
              <span className="rounded-full bg-white/80 px-1.5 py-0.25 text-[11px] font-bold tabular-nums">
                {pill.value}
              </span>
              <ArrowRight className="h-3 w-3 opacity-60 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          ))}
        </section>
      )}

      {/* 4. Interactive Academic Analytics Row 1: Assessment Velocity + Score Bands */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <AreaTrendChart
            theme="org"
            title="Assessment activity (30 days)"
            subtitle="Daily student examination attempts across this institution."
            emptyTitle="No examination attempts in the last 30 days"
            emptyHint="Daily participation curves appear automatically once candidates begin assessments."
            action={
              <Link
                href="/dashboard/results"
                prefetch={false}
                className="text-xs font-semibold text-evergreen-700 hover:underline"
              >
                Results →
              </Link>
            }
            series={[
              {
                id: "attempts",
                label: "Attempts",
                unit: "attempts",
                color: "#0a5c36",
                points: attemptTrend,
                deltaLabel: attemptDelta?.label ?? null,
                deltaTone: attemptDelta?.tone,
              },
            ]}
          />
        </div>

        <div className="lg:col-span-4">
          <DonutDistributionChart
            theme="org"
            title="Score distribution"
            subtitle={
              bands.averagePct != null
                ? `Mean ${bands.averagePct.toFixed(1)}% across ${fmtNum(bands.gradedCount)} graded.`
                : "Submitted & graded attempts by band."
            }
            centerLabel="Graded"
            emptyText="No graded attempts yet."
            slices={scoreSlices}
            action={
              <Link
                href="/dashboard/reports"
                prefetch={false}
                className="text-xs font-semibold text-evergreen-700 hover:underline"
              >
                Reports →
              </Link>
            }
          />
        </div>
      </section>

      {/* 5. Interactive Analytics Row 2: Top Examinations + Question Bank Composition (+ Attendance if populated) */}
      <section className={`grid gap-4 ${hasAttendance ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
        <HorizontalBarChart
          theme="org"
          title="Top examinations by participation"
          subtitle="Click any exam to open overview, candidates & grading."
          items={topExamBars}
          emptyText="No examination attempts recorded yet."
          action={
            <Link
              href="/dashboard/exams"
              prefetch={false}
              className="text-xs font-semibold text-evergreen-700 hover:underline"
            >
              All exams →
            </Link>
          }
        />

        <SegmentedBarChart
          theme="org"
          title="Question bank composition"
          subtitle="Item count by format — click any bar to filter."
          items={qTypeBars}
          emptyText="No questions authored yet."
          action={
            <Link
              href="/dashboard/questions"
              prefetch={false}
              className="text-xs font-semibold text-evergreen-700 hover:underline"
            >
              Open bank →
            </Link>
          }
        />

        {hasAttendance && (
          <DonutDistributionChart
            theme="org"
            title="Attendance snapshot"
            subtitle={`${fmtNum(attRows.length)} recorded marks.`}
            centerLabel="Marks"
            slices={[
              { id: "present", label: "Present", value: attMap.get("present") ?? 0, color: "#0a5c36" },
              { id: "late", label: "Late", value: attMap.get("late") ?? 0, color: "#c9a227" },
              { id: "excused", label: "Excused", value: attMap.get("excused") ?? 0, color: "#40916c" },
              { id: "absent", label: "Absent", value: attMap.get("absent") ?? 0, color: "#b91c1c" },
            ].filter((s) => s.value > 0)}
            action={
              <Link
                href="/dashboard/attendance"
                prefetch={false}
                className="text-xs font-semibold text-evergreen-700 hover:underline"
              >
                Register →
              </Link>
            }
          />
        )}
      </section>

      {/* 6. Teacher's Live Action Queue + Live/Upcoming Sittings */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <WorkspaceQueue model={workspace.model} />
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-5">
          <WorkspaceLive model={workspace.model} />
          <WorkspaceUpcoming model={workspace.model} />
        </div>
      </section>

      {/* 7. Compact Activity Feed Row: Recent Exams + Recent Live Sessions */}
      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-evergreen-700" aria-hidden />
              <h2 className="font-display text-base font-semibold text-evergreen-950">Recent examinations</h2>
            </div>
            <Link href="/dashboard/exams" className="text-xs font-semibold text-evergreen-700 hover:underline">
              View all →
            </Link>
          </div>
          {(data.recentExams ?? []).length === 0 ? (
            <p className="rounded-xl border border-dashed border-evergreen-900/15 py-6 text-center text-xs text-ink-soft">
              No examinations yet.
            </p>
          ) : (
            <ul className="divide-y divide-evergreen-900/10">
              {(data.recentExams ?? []).map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <Link
                      href={`/dashboard/exams/${e.id}`}
                      className="block truncate font-semibold text-ink hover:text-evergreen-800 hover:underline"
                    >
                      {e.title}
                    </Link>
                    <p className="mt-0.5 text-[11px] text-ink-soft tabular-nums">
                      {e.duration_minutes} min
                      {perms.canViewExamCodes && e.access_code ? ` · Code ${e.access_code}` : " · Code protected"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={e.status === "open" ? "green" : e.status === "paused" ? "amber" : "gray"}>
                      {e.status}
                    </Badge>
                    <Link href={`/dashboard/exams/${e.id}`} className="font-semibold text-evergreen-700 hover:underline">
                      Open
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-evergreen-700" aria-hidden />
              <h2 className="font-display text-base font-semibold text-evergreen-950">Recent live sessions</h2>
            </div>
            <Link href="/dashboard/reports" className="text-xs font-semibold text-evergreen-700 hover:underline">
              All reports →
            </Link>
          </div>
          {(data.recentSessions ?? []).length === 0 ? (
            <p className="rounded-xl border border-dashed border-evergreen-900/15 py-6 text-center text-xs text-ink-soft">
              No live sessions yet.
            </p>
          ) : (
            <ul className="divide-y divide-evergreen-900/10">
              {(data.recentSessions ?? []).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">
                      {s.title || (s.quizzes as { title: string } | null)?.title || "Live session"}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-soft tabular-nums">
                      {perms.canHostSession && s.join_code ? `Code ${s.join_code} · ` : ""}
                      {fmtDateTime(s.created_at)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={s.status === "live" ? "amber" : s.status === "ended" ? "gray" : "green"}>
                      {s.status}
                    </Badge>
                    {s.status !== "ended" && perms.canHostSession ? (
                      <Link href={`/dashboard/sessions/${s.id}/host`} className="font-semibold text-evergreen-700 hover:underline">
                        Host
                      </Link>
                    ) : (
                      <Link href={`/dashboard/reports/session/${s.id}`} className="font-semibold text-evergreen-700 hover:underline">
                        Report
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      {/* 8. Compact Metadata Bars: Teaching Subjects + Institution Platform URL */}
      {mySubjects.length > 0 && (
        <div
          data-testid="my-subjects"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-evergreen-900/10 bg-paper px-5 py-3.5 shadow-[var(--shadow-card)]"
        >
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-evergreen-700" aria-hidden />
            <span className="text-xs font-semibold text-evergreen-950">My subjects</span>
            <span className="hidden text-xs text-ink-soft sm:inline">· auto-preselected on authoring</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {mySubjects.map((subject) => (
              <Badge key={subject.id} tone="green">
                {subject.name}
              </Badge>
            ))}
          </div>
        </div>
      )}

      <Card className="p-4 sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-evergreen-50 text-evergreen-800">
              <Globe className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-evergreen-950">Institution Platform</span>
                <Badge tone={platform.tone}>{platform.label}</Badge>
              </div>
              {platform.url ? (
                <a
                  href={platform.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block truncate font-mono text-xs text-evergreen-800 hover:underline"
                >
                  {platform.url}
                </a>
              ) : (
                <p className="text-xs text-ink-soft">{platform.detail}</p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <PlatformUrlActions
              url={platform.url}
              size="sm"
              openLabel="Open"
              copyLabel="Copy link"
              shareLabel="Share"
            />
            {perms.canManageOrg && (
              <Link href="/dashboard/platform" className="text-xs font-semibold text-evergreen-700 hover:underline">
                Details →
              </Link>
            )}
          </div>
        </div>
      </Card>

      {/* 9. Concise Role-Specific Shortcuts */}
      {isSchoolAdmin && (perms.canManageMembers || perms.canViewRoles || perms.canManageOrg) && (
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-evergreen-700" aria-hidden />
              <h2 className="font-display text-base font-semibold text-evergreen-950">School administration</h2>
            </div>
            <Badge tone="green">Administrator</Badge>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              perms.canManageMembers
                ? { title: "Accounts & permissions", hint: "Provision staff via RBAC catalog", href: "/dashboard/accounts", icon: Users }
                : null,
              perms.canViewRoles
                ? { title: "Role & access management", hint: "Roles & effective permissions", href: "/dashboard/rbac", icon: ShieldCheck }
                : null,
              perms.canManageTeachers
                ? { title: "Teachers & faculty", hint: "Classes & subject assignments", href: "/dashboard/teachers", icon: BookOpen }
                : null,
              perms.canManageTeam
                ? { title: "Staff & invitations", hint: "Workspace members & invites", href: "/dashboard/team", icon: Users }
                : null,
              perms.canManageOrg
                ? { title: "Organization settings", hint: "Branding, templates & retention", href: "/dashboard/settings", icon: Sparkles }
                : null,
              { title: "Institutional supervision", hint: "Executive oversight summary", href: "/supervision", icon: ClipboardCheck },
            ]
              .filter((e): e is NonNullable<typeof e> => Boolean(e))
              .map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group flex items-center gap-3 rounded-xl border border-evergreen-900/10 bg-cream/70 px-3.5 py-2.5 transition hover:border-evergreen-700/35 hover:bg-white"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-evergreen-800 ring-1 ring-evergreen-900/10 group-hover:bg-evergreen-800 group-hover:text-white">
                      <Icon className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-evergreen-950">{item.title}</p>
                      <p className="truncate text-[11px] text-ink-soft">{item.hint}</p>
                    </div>
                  </Link>
                );
              })}
          </div>
        </Card>
      )}

      {isFounder && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            ["Results & validation", "Marking progress & publish status", "/dashboard/results"],
            ["Classes & academics", "MYP results, subjects & rosters", "/dashboard/academics/classes"],
            ["Supervision summary", "17-domain institutional view", "/supervision"],
          ].map(([title, hint, href]) => (
            <Link
              key={href}
              href={href}
              className="group flex items-center justify-between gap-2 rounded-2xl border border-evergreen-900/10 bg-paper px-4 py-3.5 shadow-[var(--shadow-card)] transition hover:border-evergreen-700/35"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-evergreen-950">{title}</p>
                <p className="truncate text-[11px] text-ink-soft">{hint}</p>
              </div>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-evergreen-700 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
