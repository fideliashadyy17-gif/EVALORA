import { AdminMetricStrip } from "@/components/admin/AdminPage";
import {
  AreaTrendChart,
  DonutDistributionChart,
  HorizontalBarChart,
  SegmentedBarChart,
} from "@/components/charts/InteractiveCharts";
import { buildDailyTrend, computeWindowDelta, humanizeAuditAction } from "@/lib/analyticsHelpers";
import { requireSuperAdmin } from "@/lib/auth";
import { requestFormatter } from "@/lib/formattingRequest";
import { getI18n } from "@/lib/i18n/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Building2,
  ClipboardCheck,
  CreditCard,
  FileCheck2,
  GraduationCap,
  Library,
  LifeBuoy,
  Link2,
  Plus,
  Repeat,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
  Video,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { enterOrgWorkspace } from "./actions/orgs";
import { loadAdminShellData } from "./shellData";

export const metadata: Metadata = { title: "Platform Command Center" };
export const dynamic = "force-dynamic";

const QUERY_TIMEOUT_MS = 5_000;

function safeQuery<T>(promise: PromiseLike<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    Promise.resolve(promise).catch(() => fallback),
    new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallback), QUERY_TIMEOUT_MS);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

const PLAN_COLORS = ["#0f172a", "#0f766e", "#c9a227", "#475569", "#0284c7", "#64748b"];

export default async function AdminOverview() {
  const ctx = await requireSuperAdmin();
  const [{ t }, { dateTime: fmtDateTime, money, number: fmtNum }, shell] = await Promise.all([
    getI18n(),
    requestFormatter(null),
    loadAdminShellData(ctx.user.id),
  ]);

  const admin = createAdminClient();
  const head = { count: "exact" as const, head: true };
  const c = (q: PromiseLike<{ count: number | null }>) => safeQuery(q.then((r) => r.count ?? 0), 0);
  const rows = <T,>(q: PromiseLike<{ data: unknown }>) =>
    safeQuery(q.then((r) => (Array.isArray(r.data) ? (r.data as T[]) : [])), [] as T[]);
  const since30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [
    orgsTotal,
    orgsActive,
    usersTotal,
    usersActive,
    studentsActive,
    classesTotal,
    examsTotal,
    examsOpen,
    attemptsTotal,
    pendingMarkingAttempts,
    questionsTotal,
    quizzesTotal,
    competitionsTotal,
    liveSessionsCount,
    activeSubsCount,
    trialSubsCount,
    incHigh,
    incMedium,
    incLow,
    approvedPayments,
    subDist,
    examStatuses,
    recentAttempts,
    recentAuditDates,
    topOrgs,
    auditFeed,
  ] = await Promise.all([
    c(admin.from("organizations").select("id", head)),
    c(admin.from("organizations").select("id", head).eq("status", "active")),
    c(admin.from("profiles").select("id", head)),
    c(admin.from("profiles").select("id", head).eq("status", "active")),
    c(admin.from("students").select("id", head).eq("status", "active")),
    c(admin.from("classes").select("id", head)),
    c(admin.from("exams").select("id", head).is("deleted_at", null)),
    c(admin.from("exams").select("id", head).eq("status", "open").is("deleted_at", null)),
    c(admin.from("exam_attempts").select("id", head)),
    c(admin.from("exam_attempts").select("id", head).gt("pending_manual_count", 0)),
    c(admin.from("questions").select("id", head)),
    c(admin.from("quizzes").select("id", head)),
    c(admin.from("competitions").select("id", head)),
    c(admin.from("quiz_sessions").select("id", head).eq("status", "live")),
    c(admin.from("subscriptions").select("id", head).eq("status", "active")),
    c(admin.from("subscriptions").select("id", head).eq("status", "trialing")),
    c(admin.from("proctoring_incidents").select("id", head).in("status", ["open", "investigating"]).eq("severity", "high")),
    c(admin.from("proctoring_incidents").select("id", head).in("status", ["open", "investigating"]).eq("severity", "medium")),
    c(admin.from("proctoring_incidents").select("id", head).in("status", ["open", "investigating"]).eq("severity", "low")),
    rows<{ amount_cents: number; currency: string }>(
      admin.from("payment_requests").select("amount_cents, currency").eq("status", "approved").limit(2000),
    ),
    rows<{ organization_id: string; status: string; plans: { name?: string } | { name?: string }[] | null }>(
      admin.from("subscriptions").select("organization_id, status, plans(name)").in("status", ["active", "trialing"]).limit(500),
    ),
    rows<{ id: string; organization_id: string; status: string }>(
      admin.from("exams").select("id, organization_id, status").is("deleted_at", null).limit(2000),
    ),
    rows<{ started_at: string | null; exam_id: string }>(
      admin.from("exam_attempts").select("started_at, exam_id").gte("started_at", since30).limit(3000),
    ),
    rows<{ created_at: string | null }>(
      admin.from("audit_logs").select("created_at").gte("created_at", since30).limit(3000),
    ),
    rows<{ id: string; name: string; slug: string | null; status: string; is_demo: boolean | null }>(
      admin.from("organizations").select("id, name, slug, status, is_demo").order("created_at", { ascending: true }).limit(50),
    ),
    rows<{ id: string; action: string; entity: string | null; created_at: string }>(
      admin.from("audit_logs").select("id, action, entity, created_at").order("created_at", { ascending: false }).limit(8),
    ),
  ]);

  const pendingPayments = shell.counts.payments;
  const openTickets = shell.counts.tickets;
  const openIncidents = shell.counts.incidents;
  const platformOrgId = shell.platformOrg?.id ?? null;

  // Verified approved revenue only — pending submissions never count.
  const revByCurrency = new Map<string, number>();
  for (const p of approvedPayments) {
    const cur = p.currency || "USD";
    revByCurrency.set(cur, (revByCurrency.get(cur) ?? 0) + (p.amount_cents ?? 0));
  }
  const revenueLabel = [...revByCurrency.entries()].map(([cur, cents]) => money(cents, cur)).join(" · ") || money(0, "USD");

  // Daily velocity series (30-day real buckets)
  const attemptPoints = buildDailyTrend(
    recentAttempts.map((r) => r.started_at),
    30,
  );
  const auditPoints = buildDailyTrend(
    recentAuditDates.map((r) => r.created_at),
    30,
  );
  const attemptDelta = computeWindowDelta(attemptPoints, 7);
  const auditDelta = computeWindowDelta(auditPoints, 7);

  // Plan / Subscription mix
  const planCounts = new Map<string, number>();
  const subscribedOrgIds = new Set<string>();
  for (const s of subDist) {
    subscribedOrgIds.add(s.organization_id);
    const rel = Array.isArray(s.plans) ? s.plans[0] : s.plans;
    const planName = rel?.name?.trim() || "Assigned Plan";
    planCounts.set(planName, (planCounts.get(planName) ?? 0) + 1);
  }
  const unsubscribedOrgs = Math.max(0, orgsTotal - subscribedOrgIds.size);
  const planSlices = [
    ...[...planCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, value], idx) => ({
        id: name.toLowerCase(),
        label: name,
        value,
        color: PLAN_COLORS[idx % PLAN_COLORS.length],
        href: "/admin/subscriptions",
      })),
    ...(unsubscribedOrgs > 0
      ? [
          {
            id: "free-unassigned",
            label: "Free / Unassigned",
            value: unsubscribedOrgs,
            color: "#cbd5e1",
            href: "/admin/subscriptions#assign",
          },
        ]
      : []),
  ];

  // Examination lifecycle distribution & exam→org map
  const examStatusMap = new Map<string, number>();
  const examToOrg = new Map<string, string>();
  const examsPerOrg = new Map<string, number>();
  for (const ex of examStatuses) {
    examStatusMap.set(ex.status, (examStatusMap.get(ex.status) ?? 0) + 1);
    examToOrg.set(ex.id, ex.organization_id);
    examsPerOrg.set(ex.organization_id, (examsPerOrg.get(ex.organization_id) ?? 0) + 1);
  }
  const examSlices = [
    { id: "open", label: "Open", value: examStatusMap.get("open") ?? 0, color: "#0f766e", href: "/admin/examinations?status=open" },
    { id: "draft", label: "Draft", value: examStatusMap.get("draft") ?? 0, color: "#94a3b8", href: "/admin/examinations?status=draft" },
    { id: "scheduled", label: "Scheduled", value: examStatusMap.get("scheduled") ?? 0, color: "#0284c7", href: "/admin/examinations?status=scheduled" },
    { id: "paused", label: "Paused", value: examStatusMap.get("paused") ?? 0, color: "#c9a227", href: "/admin/examinations?status=paused" },
    { id: "closed", label: "Closed", value: examStatusMap.get("closed") ?? 0, color: "#1e293b", href: "/admin/examinations?status=closed" },
  ].filter((s) => s.value > 0);

  // Top institutions by 30d attempts (fallback to total exams)
  const attempts30PerOrg = new Map<string, number>();
  for (const a of recentAttempts) {
    const orgId = examToOrg.get(a.exam_id);
    if (orgId) attempts30PerOrg.set(orgId, (attempts30PerOrg.get(orgId) ?? 0) + 1);
  }
  const orgBars = topOrgs
    .map((org) => {
      const exCount = examsPerOrg.get(org.id) ?? 0;
      const att30 = attempts30PerOrg.get(org.id) ?? 0;
      return {
        id: org.id,
        label: org.name,
        value: att30 > 0 ? att30 : exCount,
        valueLabel: `${fmtNum(att30)} attempts (30d)`,
        meta: `${fmtNum(exCount)} exam${exCount === 1 ? "" : "s"}${org.slug ? ` · ${org.slug}` : ""}${org.is_demo ? " · DEMO" : ""}`,
        color: org.is_demo ? "#c9a227" : "#0f172a",
        href: `/admin/organizations/${org.id}`,
        sortScore: att30 * 100 + exCount,
      };
    })
    .sort((a, b) => b.sortScore - a.sortScore)
    .slice(0, 6);

  // Severity matrix
  const severityBars = [
    { id: "high", label: "High severity", shortLabel: "High", value: incHigh, color: "#be123c", href: "/admin/proctoring?severity=high", hint: "Priority review" },
    { id: "medium", label: "Medium severity", shortLabel: "Medium", value: incMedium, color: "#d97706", href: "/admin/proctoring?severity=medium", hint: "Verify signal" },
    { id: "low", label: "Low severity", shortLabel: "Low", value: incLow, color: "#475569", href: "/admin/proctoring?severity=low", hint: "Routine log" },
  ];

  // Actionable attention alerts (only show real non-zero items!)
  const alerts: {
    id: string;
    label: string;
    count: string;
    detail: string;
    href: string;
    tone: "rose" | "amber" | "teal";
    icon: typeof AlertTriangle;
  }[] = [];

  if (pendingPayments > 0) {
    alerts.push({
      id: "payments",
      label: "Pending payments",
      count: fmtNum(pendingPayments),
      detail: "Awaiting proof review",
      href: "/admin/payments?status=pending",
      tone: "teal",
      icon: CreditCard,
    });
  }
  if (incHigh > 0 || openIncidents > 0) {
    alerts.push({
      id: "incidents",
      label: incHigh > 0 ? "High-priority proctoring" : "Open proctoring alerts",
      count: fmtNum(openIncidents),
      detail: incHigh > 0 ? `${fmtNum(incHigh)} high · ${fmtNum(incMedium)} medium` : "Open observations",
      href: "/admin/proctoring",
      tone: incHigh > 0 ? "rose" : "amber",
      icon: Video,
    });
  }
  if (openTickets > 0) {
    alerts.push({
      id: "tickets",
      label: "Open support tickets",
      count: fmtNum(openTickets),
      detail: "Needs response",
      href: "/admin/support?status=open",
      tone: "amber",
      icon: LifeBuoy,
    });
  }
  if (pendingMarkingAttempts > 0) {
    alerts.push({
      id: "marking",
      label: "Scripts awaiting marking",
      count: fmtNum(pendingMarkingAttempts),
      detail: "Constructed responses",
      href: "/admin/examinations/marking",
      tone: "amber",
      icon: ClipboardCheck,
    });
  }

  const paidCoveragePct = orgsTotal > 0 ? Math.round(((activeSubsCount + trialSubsCount) / orgsTotal) * 100) : 0;
  const activeOrgPct = orgsTotal > 0 ? Math.round((orgsActive / orgsTotal) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* 1. Executive Obsidian Status Banner */}
      <section className="admin-command-hero rounded-2xl px-6 py-6 text-white sm:px-7">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e2c25f]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
              {t("admin.controlPlane")}
            </div>
            <h1 className="mt-3 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Platform Command Center
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300 tabular-nums">
              <span>
                <strong className="text-white">{fmtNum(orgsActive)}</strong> active institutions
              </span>
              <span className="text-slate-600" aria-hidden>•</span>
              <span>
                <strong className="text-white">{fmtNum(examsOpen)}</strong> open exams
              </span>
              <span className="text-slate-600" aria-hidden>•</span>
              <span>
                <strong className="text-white">{fmtNum(attemptsTotal)}</strong> recorded attempts
              </span>
              {liveSessionsCount > 0 && (
                <>
                  <span className="text-slate-600" aria-hidden>•</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    {fmtNum(liveSessionsCount)} live quiz session{liveSessionsCount === 1 ? "" : "s"}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/organizations/new"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#e2c25f] px-3.5 py-2.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-[#ebd07c]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              New organization
            </Link>
            <Link
              href="/admin/examinations/monitoring"
              prefetch={false}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/[0.15]"
            >
              <Activity className="h-3.5 w-3.5 text-teal-300" aria-hidden />
              Live supervision
            </Link>
            {platformOrgId && (
              <form action={enterOrgWorkspace}>
                <input type="hidden" name="organization_id" value={platformOrgId} />
                <input type="hidden" name="next" value="/dashboard" />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-transparent px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.08] hover:text-white"
                >
                  Open workspace
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* 2. Attention Center (actionable real alerts only) */}
      {alerts.length > 0 && (
        <section aria-label="Items requiring attention">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {alerts.map((al) => {
              const Icon = al.icon;
              const palette =
                al.tone === "rose"
                  ? "border-rose-200/90 bg-rose-50/75 text-rose-950 hover:border-rose-300"
                  : al.tone === "teal"
                    ? "border-teal-200/90 bg-teal-50/75 text-teal-950 hover:border-teal-300"
                    : "border-amber-200/90 bg-amber-50/80 text-amber-950 hover:border-amber-300";
              const iconBg =
                al.tone === "rose"
                  ? "bg-rose-100 text-rose-700"
                  : al.tone === "teal"
                    ? "bg-teal-100 text-teal-800"
                    : "bg-amber-100 text-amber-800";
              return (
                <Link
                  key={al.id}
                  href={al.href}
                  prefetch={false}
                  className={`group flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition ${palette}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{al.label}</p>
                      <p className="truncate text-[11px] opacity-80">{al.detail}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-display text-lg font-bold tabular-nums">{al.count}</span>
                    <ArrowRight className="h-3.5 w-3.5 opacity-55 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Essential Executive KPIs (100% live counts & real shares) */}
      <AdminMetricStrip
        columns={6}
        items={[
          {
            label: "Organizations",
            value: fmtNum(orgsTotal),
            badge: `${activeOrgPct}% active`,
            hint: `${fmtNum(classesTotal)} classes`,
            href: "/admin/organizations",
            icon: <Building2 className="h-4 w-4" />,
            tone: "default",
          },
          {
            label: "Platform Users",
            value: fmtNum(usersTotal),
            badge: `${fmtNum(usersActive)} active`,
            hint: `${fmtNum(studentsActive)} student roster`,
            href: "/admin/users",
            icon: <Users className="h-4 w-4" />,
            tone: "teal",
          },
          {
            label: "Examinations",
            value: fmtNum(examsTotal),
            badge: `${fmtNum(examsOpen)} open`,
            hint: `${fmtNum(attemptsTotal)} attempts total`,
            href: "/admin/examinations",
            icon: <FileCheck2 className="h-4 w-4" />,
            tone: "emerald",
          },
          {
            label: "Question Bank",
            value: fmtNum(questionsTotal),
            hint: `${fmtNum(quizzesTotal)} quizzes · ${fmtNum(competitionsTotal)} comps`,
            href: "/admin/questions",
            icon: <Library className="h-4 w-4" />,
            tone: "default",
          },
          {
            label: "Subscriptions",
            value: fmtNum(activeSubsCount),
            badge: `${paidCoveragePct}% orgs`,
            hint: trialSubsCount > 0 ? `${fmtNum(trialSubsCount)} trialing` : "Active plans",
            href: "/admin/subscriptions",
            icon: <Repeat className="h-4 w-4" />,
            tone: "brass",
          },
          {
            label: "Verified Revenue",
            value: revenueLabel,
            hint: pendingPayments > 0 ? `${fmtNum(pendingPayments)} pending review` : "Approved manual only",
            href: "/admin/revenue",
            icon: <CreditCard className="h-4 w-4" />,
            tone: "brass",
          },
        ]}
      />

      {/* 4. Interactive Analytics Row 1: Velocity Trend + Plan Mix */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <AreaTrendChart
            theme="admin"
            title="Platform activity velocity"
            subtitle="Daily live volume over the trailing 30 days — switch metrics or hover any day."
            action={
              <Link
                href="/admin/statistics"
                prefetch={false}
                className="text-xs font-semibold text-teal-800 hover:underline"
              >
                Full analytics →
              </Link>
            }
            series={[
              {
                id: "attempts",
                label: "Exam attempts",
                unit: "attempts",
                color: "#0f766e",
                points: attemptPoints,
                deltaLabel: attemptDelta?.label ?? null,
                deltaTone: attemptDelta?.tone,
              },
              {
                id: "audit",
                label: "Audited events",
                unit: "events",
                color: "#c9a227",
                points: auditPoints,
                deltaLabel: auditDelta?.label ?? null,
                deltaTone: auditDelta?.tone,
              },
            ]}
          />
        </div>

        <div className="lg:col-span-4">
          <DonutDistributionChart
            theme="admin"
            title="Plan & tier mix"
            subtitle="Active subscriptions across organizations."
            centerLabel="Orgs"
            slices={planSlices}
            action={
              <Link
                href="/admin/plans"
                prefetch={false}
                className="text-xs font-semibold text-teal-800 hover:underline"
              >
                Plans →
              </Link>
            }
          />
        </div>
      </section>

      {/* 5. Interactive Analytics Row 2: Exam Lifecycle + Proctoring Severity + Top Institutions */}
      <section className="grid gap-4 lg:grid-cols-3">
        <DonutDistributionChart
          theme="admin"
          title="Examination lifecycle"
          subtitle="Non-archived assessments by current status."
          centerLabel="Exams"
          slices={examSlices}
          action={
            <Link
              href="/admin/examinations"
              prefetch={false}
              className="text-xs font-semibold text-teal-800 hover:underline"
            >
              Manage →
            </Link>
          }
        />

        <SegmentedBarChart
          theme="admin"
          title="Proctoring severity"
          subtitle="Open & investigating integrity observations."
          items={severityBars}
          emptyText="No open proctoring incidents."
          action={
            <Link
              href="/admin/proctoring"
              prefetch={false}
              className="text-xs font-semibold text-teal-800 hover:underline"
            >
              Review →
            </Link>
          }
        />

        <HorizontalBarChart
          theme="admin"
          title="Institution activity"
          subtitle="Ranked by 30-day exam attempts."
          items={orgBars}
          emptyText="No organizations created yet."
          action={
            <Link
              href="/admin/organizations"
              prefetch={false}
              className="text-xs font-semibold text-teal-800 hover:underline"
            >
              Directory →
            </Link>
          }
        />
      </section>

      {/* 6. Compact Recent Activity Feed + Contextual Quick Actions */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-900/[0.08] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.12)] lg:col-span-7">
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[1.02rem] font-semibold tracking-tight text-slate-900">
                Recent audit activity
              </h2>
              <p className="text-xs text-slate-500">Latest immutable control-plane operations.</p>
            </div>
            <Link
              href="/admin/audit"
              prefetch={false}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <ScrollText className="h-3.5 w-3.5" aria-hidden />
              Full log
            </Link>
          </div>

          {auditFeed.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500">
              No audit events recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {auditFeed.map((row) => {
                const act = row.action.toLowerCase();
                const dotColor = act.includes("delete") || act.includes("revoke") || act.includes("reject")
                  ? "bg-rose-500"
                  : act.includes("create") || act.includes("approve") || act.includes("publish")
                    ? "bg-emerald-500"
                    : act.includes("update") || act.includes("adjust") || act.includes("assign")
                      ? "bg-[#c9a227]"
                      : "bg-slate-400";
                return (
                  <li key={row.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} aria-hidden />
                      <span className="truncate font-semibold text-slate-900">
                        {humanizeAuditAction(row.action)}
                      </span>
                      {row.entity && (
                        <span className="hidden shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 sm:inline-block">
                          {row.entity}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 text-[11px] tabular-nums text-slate-500">
                      {fmtDateTime(row.created_at)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-900/[0.08] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.12)] lg:col-span-5">
          <div className="mb-3.5">
            <h2 className="font-display text-[1.02rem] font-semibold tracking-tight text-slate-900">
              Quick launch
            </h2>
            <p className="text-xs text-slate-500">Direct access to frequent SaaS workflows.</p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { href: "/admin/organizations/access", label: "Platform URLs", hint: "Subdomains & access", icon: Link2 },
              { href: "/admin/examinations/results", label: "Results & Links", hint: "Publish & review", icon: FileCheck2 },
              { href: "/admin/rbac", label: "RBAC Matrix", hint: "Roles & permissions", icon: ShieldCheck },
              { href: "/admin/subscriptions", label: "Subscriptions", hint: "Grants & overrides", icon: Repeat },
              { href: "/admin/classes", label: "Classes", hint: `${fmtNum(classesTotal)} total`, icon: GraduationCap },
              { href: "/admin/competitions", label: "Competitions", hint: `${fmtNum(competitionsTotal)} events`, icon: Trophy },
              { href: "/admin/control-center", label: "Control Center", hint: "Global settings", icon: SlidersHorizontal },
              { href: "/admin/demo", label: "DEMO School", hint: "Seed & migrate", icon: Sparkles },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  className="group flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 transition hover:border-slate-900/20 hover:bg-white hover:shadow-xs"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-slate-700 ring-1 ring-slate-900/8 transition group-hover:bg-slate-900 group-hover:text-[#e2c25f]">
                    <Icon className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">{item.label}</p>
                    <p className="truncate text-[10.5px] text-slate-500">{item.hint}</p>
                  </div>
                </Link>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
            <Link href="/admin/system" prefetch={false} className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-slate-950">
              <TrendingUp className="h-3.5 w-3.5 text-teal-700" aria-hidden />
              System health &amp; storage
            </Link>
            <Link href="/admin/support" prefetch={false} className="font-semibold text-teal-800 hover:underline">
              Support desk ({fmtNum(openTickets)}) →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
