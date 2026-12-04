import {
  AreaTrendChart,
  DonutDistributionChart,
  HorizontalBarChart,
  SegmentedBarChart,
  type ColumnBarItem,
  type DistributionSlice,
  type RankedBarItem,
  type TrendPoint,
} from "@/components/charts/InteractiveCharts";
import { DashboardMetricStrip } from "@/components/dashboard/DashboardPage";
import {
  WorkspaceLive,
  WorkspaceQueue,
  WorkspaceUpcoming,
} from "@/components/dashboard/TeacherWorkspace";
import { PlatformUrlActions } from "@/components/platform/PlatformUrlActions";
import { Badge, ButtonLink, Card } from "@/components/ui";
import type { WorkspaceModel } from "@/lib/teacherWorkspace";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileText,
  FunctionSquare,
  Globe,
  Layers,
  Plus,
  Radio,
  ShieldAlert,
  Sparkles,
  Trophy,
} from "lucide-react";
import Link from "next/link";

export interface RoleAssignedClass {
  id: string;
  name: string;
  subjects: string[];
  studentCount: number;
  role: string;
}

export interface RoleRecentExam {
  id: string;
  title: string;
  duration_minutes: number;
  access_code: string;
  status: string;
}

export interface RoleRecentSession {
  id: string;
  title: string | null;
  join_code: string;
  created_at: string;
  status: string;
  quizzes: { title: string } | null;
}

export interface RoleCompetitionSummary {
  id: string;
  title: string;
  status: string;
  created_at: string;
}

export interface SharedRoleOverviewProps {
  orgName: string;
  planName: string;
  firstName: string;
  degradedMetrics: boolean;
  moduleBlocked: boolean;
  workspaceModel: WorkspaceModel;
  workspaceLiveHref: string;
  counts: { quizzes: number; questions: number; exams: number; members: number; sessions: number };
  recentExams: RoleRecentExam[];
  recentSessions: RoleRecentSession[];
  perms: {
    canCreateQuestion: boolean;
    canCreateQuiz: boolean;
    canCreateExam: boolean;
    canHostSession: boolean;
    canViewExamCodes: boolean;
  };
  platformUrl: string;
  platformLabel: string;
  platformTone: "green" | "amber" | "gold" | "gray" | "red";
  fmtNum: (v: number) => string;
  fmtDateTime: (iso: string) => string;
}

function SharedBanners({
  moduleBlocked,
  degradedMetrics,
}: {
  moduleBlocked: boolean;
  degradedMetrics: boolean;
}) {
  return (
    <>
      {moduleBlocked && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/35 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-950"
        >
          That module is disabled for this organization or not available on the current plan.
        </div>
      )}
      {degradedMetrics && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/35 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-950"
        >
          Live metrics are running in fallback mode while workspace summary refreshes.
        </div>
      )}
    </>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   1. TEACHER WORKSPACE OVERVIEW
   ═══════════════════════════════════════════════════════════════════════════ */
export interface TeacherOverviewProps extends SharedRoleOverviewProps {
  mySubjects: { id: string; name: string }[];
  assignedClasses: RoleAssignedClass[];
  orgClassesCount: number;
  orgStudentsCount: number;
  homeworkDueCount: number;
  openExamsCount: number;
  scheduledExamsCount: number;
  pendingMarkingCount: number;
  gradedMeanPct: number | null;
  gradedCount: number;
  attemptTrend: TrendPoint[];
  attemptDeltaLabel: string | null;
  scoreSlices: DistributionSlice[];
  topExamBars: RankedBarItem[];
  totalAttempts: number;
}

export function TeacherDashboardOverview(props: TeacherOverviewProps) {
  const {
    orgName,
    planName,
    firstName,
    mySubjects,
    assignedClasses,
    orgClassesCount,
    orgStudentsCount,
    homeworkDueCount,
    openExamsCount,
    scheduledExamsCount,
    pendingMarkingCount,
    gradedMeanPct,
    gradedCount,
    attemptTrend,
    attemptDeltaLabel,
    scoreSlices,
    topExamBars,
    totalAttempts,
    workspaceModel,
    counts,
    recentExams,
    perms,
    platformUrl,
    platformLabel,
    platformTone,
    fmtNum,
  } = props;

  const myStudentTotal = assignedClasses.reduce((sum, c) => sum + c.studentCount, 0);
  const usingAssignedScope = assignedClasses.length > 0;

  return (
    <div className="space-y-6">
      <SharedBanners moduleBlocked={props.moduleBlocked} degradedMetrics={props.degradedMetrics} />

      {/* Teacher Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-evergreen-900/12 bg-gradient-to-br from-[#07271b] via-[#0b3a28] to-[#0e4a33] px-6 py-6 text-white shadow-lg sm:px-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-52 w-52 rounded-full bg-gold-400/12 blur-2xl"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-300/30 bg-gold-400/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#f2d679]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Teacher Workspace
              </span>
              <span className="text-xs font-medium text-emerald-100/80">
                {orgName} · {planName}
              </span>
            </div>
            <h1 className="mt-2.5 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Good to see you, {firstName}
            </h1>
            <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-emerald-100/85 sm:text-sm">
              Track your assigned classes, pending scripts, upcoming examinations, homework deadlines, and learner
              performance in one place.
            </p>
            {mySubjects.length > 0 && (
              <div data-testid="my-subjects" className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-200/75">
                  Subjects:
                </span>
                {mySubjects.map((s) => (
                  <span
                    key={s.id}
                    className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-medium text-white"
                  >
                    {s.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {perms.canCreateExam && (
              <Link
                href="/dashboard/exams/new"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#e2c25f] px-3.5 py-2 text-xs font-bold text-evergreen-950 shadow-sm transition hover:bg-[#ebd07c]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New exam
              </Link>
            )}
            {perms.canCreateQuiz && (
              <Link
                href="/dashboard/quizzes/new"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New quiz
              </Link>
            )}
            {perms.canCreateQuestion && (
              <Link
                href="/dashboard/questions/new"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                Add question
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Primary KPI Strip */}
      <DashboardMetricStrip
        items={[
          {
            label: usingAssignedScope ? "My classes" : "Classes",
            value: fmtNum(usingAssignedScope ? assignedClasses.length : orgClassesCount),
            hint: usingAssignedScope ? "Assigned to you" : "School active classes",
          },
          {
            label: usingAssignedScope ? "My students" : "Students",
            value: fmtNum(usingAssignedScope ? myStudentTotal : orgStudentsCount),
            hint: usingAssignedScope ? "Enrolled in your classes" : "Active learner roster",
          },
          {
            label: "Pending marking",
            value: fmtNum(pendingMarkingCount),
            hint: pendingMarkingCount > 0 ? "Needs manual scoring" : "All caught up",
            tone: pendingMarkingCount > 0 ? "gold" : "emerald",
          },
          {
            label: "Open exams",
            value: fmtNum(openExamsCount),
            hint:
              scheduledExamsCount > 0 ? `${fmtNum(scheduledExamsCount)} scheduled` : `${fmtNum(counts.exams)} total`,
            tone: openExamsCount > 0 ? "emerald" : "default",
          },
          {
            label: homeworkDueCount > 0 ? "Homework due" : "Graded mean",
            value:
              homeworkDueCount > 0
                ? fmtNum(homeworkDueCount)
                : gradedMeanPct === null
                  ? "—"
                  : `${gradedMeanPct.toFixed(1)}%`,
            hint:
              homeworkDueCount > 0
                ? "Active deadlines"
                : gradedCount > 0
                  ? `${fmtNum(gradedCount)} graded papers`
                  : "Awaiting graded scripts",
            tone: homeworkDueCount > 0 ? "gold" : "default",
          },
        ]}
      />

      {/* Action Queue + Live & Upcoming Sittings */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <WorkspaceQueue model={workspaceModel} />
        </div>
        <div className="space-y-4 lg:col-span-6">
          <WorkspaceLive model={workspaceModel} />
          <WorkspaceUpcoming model={workspaceModel} />
        </div>
      </div>

      {/* Assigned Classes Roster Cards (only when real teaching_assignments exist) */}
      {assignedClasses.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-evergreen-950">My assigned classes</h2>
              <p className="text-xs text-ink-soft">
                Direct shortcuts to attendance, gradebook, and homework per class.
              </p>
            </div>
            <Link
              href="/dashboard/academic"
              className="inline-flex items-center gap-1 text-xs font-semibold text-evergreen-800 hover:underline"
            >
              Open academic workspace <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {assignedClasses.slice(0, 6).map((cls) => (
              <Card key={cls.id} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="truncate font-semibold text-evergreen-950">{cls.name}</h3>
                    <Badge tone="green">{fmtNum(cls.studentCount)} students</Badge>
                  </div>
                  {cls.subjects.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {cls.subjects.map((sub) => (
                        <span
                          key={sub}
                          className="rounded-md bg-evergreen-50 px-2 py-0.5 text-[10.5px] font-medium text-evergreen-900"
                        >
                          {sub}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="mt-3.5 flex flex-wrap items-center gap-3 border-t border-evergreen-900/[0.06] pt-2.5 text-[11px] font-semibold text-evergreen-800">
                  <Link href={`/dashboard/gradebook?class=${cls.id}`} className="hover:underline">
                    Gradebook
                  </Link>
                  <Link href={`/dashboard/attendance?class=${cls.id}`} className="hover:underline">
                    Attendance
                  </Link>
                  <Link href="/dashboard/homework" className="hover:underline">
                    Homework
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Interactive Analytics (only real tenant-scoped data) */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <AreaTrendChart
            theme="org"
            title="Assessment activity (30 days)"
            subtitle="Daily examination attempts across your accessible exams."
            series={[{ id: "attempts", label: "Attempts", color: "#0a5c36", points: attemptTrend }]}
            height={176}
            emptyTitle="No attempts in the past 30 days"
            emptyHint="Activity appears here automatically as students open examinations."
            action={
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-semibold tabular-nums text-evergreen-950">
                  {fmtNum(totalAttempts)}
                </span>
                {attemptDeltaLabel && <Badge tone="green">{attemptDeltaLabel}</Badge>}
              </div>
            }
          />
        </div>

        <div className="lg:col-span-5">
          <DonutDistributionChart
            theme="org"
            title="Score distribution"
            subtitle="Graded attempt bands across accessible papers."
            slices={scoreSlices}
            centerLabel={gradedMeanPct === null ? "no scores" : `${gradedMeanPct.toFixed(0)}% avg`}
            emptyText="Score bands appear once scripts are graded."
            action={
              <Link href="/dashboard/results" className="text-xs font-semibold text-evergreen-800 hover:underline">
                Results →
              </Link>
            }
          />
        </div>
      </div>

      {/* Top Examinations + Teaching Toolkit */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {topExamBars.length > 0 ? (
            <HorizontalBarChart
              theme="org"
              title="Active & recent examinations"
              subtitle="Top papers by attempt count and average %."
              items={topExamBars}
              action={
                <Link href="/dashboard/exams" className="text-xs font-semibold text-evergreen-800 hover:underline">
                  All ({fmtNum(counts.exams)}) →
                </Link>
              }
            />
          ) : (
            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-semibold text-evergreen-950">Recent examinations</h2>
                  <p className="text-xs text-ink-soft">Latest authored examinations in this workspace.</p>
                </div>
                <Link href="/dashboard/exams" className="text-xs font-semibold text-evergreen-800 hover:underline">
                  All ({fmtNum(counts.exams)}) →
                </Link>
              </div>
              {recentExams.length > 0 ? (
                <div className="divide-y divide-evergreen-900/[0.06]">
                  {recentExams.slice(0, 5).map((e) => (
                    <Link
                      key={e.id}
                      href={`/dashboard/exams/${e.id}`}
                      className="flex items-center justify-between gap-3 py-2.5 text-xs transition hover:bg-evergreen-50/50"
                    >
                      <span className="truncate font-semibold text-evergreen-950">{e.title}</span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-ink-soft">{e.duration_minutes}m</span>
                        <Badge tone={e.status === "open" ? "green" : "gray"}>{e.status}</Badge>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-ink-soft">No examinations authored yet.</p>
              )}
            </Card>
          )}
        </div>

        <Card className="p-5 lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-evergreen-950">Teaching toolkit</h2>
          <p className="mt-0.5 text-xs text-ink-soft">Fast jump to your core authoring and classroom tools.</p>
          <div className="mt-3.5 grid grid-cols-2 gap-2">
            {[
              { href: "/dashboard/gradebook", label: "Gradebook", icon: Award },
              { href: "/dashboard/homework", label: "Homework", icon: BookOpen },
              { href: "/dashboard/attendance", label: "Attendance", icon: CheckCircle2 },
              { href: "/dashboard/questions", label: `Questions (${fmtNum(counts.questions)})`, icon: Layers },
              { href: "/dashboard/quizzes", label: `Quizzes (${fmtNum(counts.quizzes)})`, icon: Radio },
              { href: "/dashboard/paper-builder", label: "Paper Builder", icon: FileText },
              { href: "/dashboard/formulas", label: "Formulas", icon: FunctionSquare },
              { href: "/dashboard/reports", label: "Reports", icon: FileCheck2 },
            ].map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-2 rounded-xl border border-evergreen-900/10 bg-cream/40 px-3 py-2.5 text-xs font-semibold text-evergreen-950 transition hover:border-evergreen-700/30 hover:bg-evergreen-50"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-evergreen-700" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      {/* Compact Platform URL Bar */}
      {platformUrl && (
        <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Globe className="h-4 w-4 shrink-0 text-evergreen-700" aria-hidden="true" />
            <div className="min-w-0 text-xs">
              <span className="font-semibold text-evergreen-950">School portal:</span>{" "}
              <span className="truncate font-mono text-ink-soft">{platformUrl}</span>
            </div>
            <Badge tone={platformTone}>{platformLabel}</Badge>
          </div>
          <PlatformUrlActions url={platformUrl} size="sm" />
        </Card>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   2. SUPERVISOR / PROCTOR WORKSPACE OVERVIEW
   ═══════════════════════════════════════════════════════════════════════════ */
export interface SupervisorOverviewProps extends SharedRoleOverviewProps {
  openExamsCount: number;
  scheduledExamsCount: number;
  inProgressAttemptsCount: number;
  pendingRetakesCount: number;
  incidentsHigh: number;
  incidentsMedium: number;
  incidentsLow: number;
}

export function SupervisorDashboardOverview(props: SupervisorOverviewProps) {
  const {
    orgName,
    firstName,
    openExamsCount,
    scheduledExamsCount,
    inProgressAttemptsCount,
    pendingRetakesCount,
    incidentsHigh,
    incidentsMedium,
    incidentsLow,
    workspaceModel,
    recentExams,
    fmtNum,
  } = props;

  const totalOpenIncidents = incidentsHigh + incidentsMedium + incidentsLow;
  const incidentSegments: ColumnBarItem[] = [
    { id: "high", label: "High severity", shortLabel: "High", value: incidentsHigh, color: "#b91c1c", href: "/dashboard/proctoring?severity=high" },
    { id: "medium", label: "Medium severity", shortLabel: "Med", value: incidentsMedium, color: "#d97706", href: "/dashboard/proctoring?severity=medium" },
    { id: "low", label: "Low severity", shortLabel: "Low", value: incidentsLow, color: "#0f766e", href: "/dashboard/proctoring?severity=low" },
  ];

  return (
    <div className="space-y-6">
      <SharedBanners moduleBlocked={props.moduleBlocked} degradedMetrics={props.degradedMetrics} />

      <section className="relative overflow-hidden rounded-2xl border border-evergreen-900/12 bg-gradient-to-br from-[#0a1f1c] via-[#0d2f29] to-[#0f3f35] px-6 py-6 text-white shadow-lg sm:px-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-emerald-400/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-emerald-200">
                <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                Proctor &amp; Supervision Console
              </span>
              {inProgressAttemptsCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-200">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-300" />
                  {fmtNum(inProgressAttemptsCount)} active sitting{inProgressAttemptsCount === 1 ? "" : "s"}
                </span>
              )}
            </div>
            <h1 className="mt-2.5 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Live examination watch · {firstName}
            </h1>
            <p className="mt-1.5 max-w-xl text-xs text-emerald-100/85 sm:text-sm">
              Monitor live sittings in {orgName}, triage integrity observations, and process retake requests cleanly.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/dashboard/monitoring"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#e2c25f] px-3.5 py-2 text-xs font-bold text-evergreen-950 shadow-sm transition hover:bg-[#ebd07c]"
            >
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              Live monitoring
            </Link>
            <Link
              href="/dashboard/proctoring"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              Proctoring ledger
            </Link>
          </div>
        </div>
      </section>

      <DashboardMetricStrip
        items={[
          {
            label: "In progress now",
            value: fmtNum(inProgressAttemptsCount),
            hint: "Live candidate papers",
            tone: inProgressAttemptsCount > 0 ? "emerald" : "default",
          },
          {
            label: "Open exams",
            value: fmtNum(openExamsCount),
            hint: "Currently admitting or running",
          },
          {
            label: "Open incidents",
            value: fmtNum(totalOpenIncidents),
            hint: incidentsHigh > 0 ? `${fmtNum(incidentsHigh)} high severity` : "No high-severity alerts",
            tone: incidentsHigh > 0 ? "danger" : totalOpenIncidents > 0 ? "gold" : "emerald",
          },
          {
            label: "Pending retakes",
            value: fmtNum(pendingRetakesCount),
            hint: "Awaiting decision",
            tone: pendingRetakesCount > 0 ? "gold" : "default",
          },
          {
            label: "Scheduled exams",
            value: fmtNum(scheduledExamsCount),
            hint: "Upcoming sittings",
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <WorkspaceLive model={workspaceModel} />
        <WorkspaceUpcoming model={workspaceModel} />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <SegmentedBarChart
            theme="org"
            title="Open integrity alerts"
            subtitle="Open & investigating incidents by severity."
            items={incidentSegments}
            emptyText="No open proctoring incidents right now."
            action={
              <Link href="/dashboard/proctoring" className="text-xs font-semibold text-evergreen-800 hover:underline">
                Open ledger →
              </Link>
            }
          />
        </div>

        <Card className="p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-evergreen-950">Quick exam room watch</h2>
              <p className="text-xs text-ink-soft">Jump directly into an examination monitor room.</p>
            </div>
            <Link href="/dashboard/exams" className="text-xs font-semibold text-evergreen-800 hover:underline">
              All exams →
            </Link>
          </div>
          {recentExams.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-soft">No examinations available to supervise.</p>
          ) : (
            <div className="divide-y divide-evergreen-900/[0.06]">
              {recentExams.map((e) => (
                <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-evergreen-950">{e.title}</p>
                    <p className="text-[11px] text-ink-soft">{e.duration_minutes} min</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={e.status === "open" ? "green" : "gray"}>{e.status}</Badge>
                    <ButtonLink href={`/dashboard/exams/${e.id}/monitor`} variant="outline" className="px-2.5 py-1 text-xs">
                      Monitor →
                    </ButtonLink>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   3. CORRECTOR / MARKER WORKSPACE OVERVIEW
   ═══════════════════════════════════════════════════════════════════════════ */
export interface CorrectorOverviewProps extends SharedRoleOverviewProps {
  pendingMarkingCount: number;
  gradedCount: number;
  inProgressCount: number;
  assignedGradingCount: number;
  gradedMeanPct: number | null;
  scoreSlices: DistributionSlice[];
  pendingExamBars: RankedBarItem[];
}

export function CorrectorDashboardOverview(props: CorrectorOverviewProps) {
  const {
    orgName,
    firstName,
    pendingMarkingCount,
    gradedCount,
    inProgressCount,
    assignedGradingCount,
    gradedMeanPct,
    scoreSlices,
    pendingExamBars,
    workspaceModel,
    fmtNum,
  } = props;

  const submittedTotal = gradedCount + pendingMarkingCount;
  const completionPct = submittedTotal > 0 ? Math.round((gradedCount / submittedTotal) * 100) : null;

  const gradingStatusSlices: DistributionSlice[] = [
    { id: "graded", label: "Graded", value: gradedCount, color: "#0a5c36" },
    { id: "pending", label: "Awaiting manual", value: pendingMarkingCount, color: "#d97706" },
    { id: "in_progress", label: "In progress", value: inProgressCount, color: "#64748b" },
  ];

  return (
    <div className="space-y-6">
      <SharedBanners moduleBlocked={props.moduleBlocked} degradedMetrics={props.degradedMetrics} />

      <section className="relative overflow-hidden rounded-2xl border border-evergreen-900/12 bg-gradient-to-br from-[#0b261e] via-[#10382b] to-[#134636] px-6 py-6 text-white shadow-lg sm:px-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-300/30 bg-gold-400/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#f2d679]">
              <ClipboardCheck className="h-3 w-3" aria-hidden="true" />
              Examiner &amp; Marking Workbench
            </span>
            <h1 className="mt-2.5 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Marking queue · {firstName}
            </h1>
            <p className="mt-1.5 max-w-xl text-xs text-emerald-100/85 sm:text-sm">
              Focus on open manual scripts, criterion moderation, and consistent grading across {orgName}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/dashboard/results"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#e2c25f] px-3.5 py-2 text-xs font-bold text-evergreen-950 shadow-sm transition hover:bg-[#ebd07c]"
            >
              Open results &amp; grading
            </Link>
            <Link
              href="/dashboard/myp-results"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              MYP results
            </Link>
          </div>
        </div>
      </section>

      <DashboardMetricStrip
        items={[
          {
            label: "Awaiting marking",
            value: fmtNum(pendingMarkingCount),
            hint: "Scripts with pending items",
            tone: pendingMarkingCount > 0 ? "gold" : "emerald",
          },
          {
            label: "Assigned to me",
            value: fmtNum(assignedGradingCount),
            hint: "Direct grading assignments",
          },
          {
            label: "Graded scripts",
            value: fmtNum(gradedCount),
            hint: "Scored & saved",
            tone: "emerald",
          },
          {
            label: "Completion",
            value: completionPct === null ? "—" : `${completionPct}%`,
            hint: submittedTotal > 0 ? `${fmtNum(gradedCount)} of ${fmtNum(submittedTotal)}` : "No submitted scripts",
          },
          {
            label: "Graded mean",
            value: gradedMeanPct === null ? "—" : `${gradedMeanPct.toFixed(1)}%`,
            hint: "Across graded attempts",
          },
        ]}
      />

      <WorkspaceQueue model={workspaceModel} />

      <div className="grid gap-4 lg:grid-cols-2">
        <DonutDistributionChart
          theme="org"
          title="Marking status mix"
          subtitle="Graded scripts vs attempts waiting for manual marking."
          slices={gradingStatusSlices}
          centerLabel={completionPct === null ? "pending" : `${completionPct}% done`}
          emptyText="No attempts recorded yet."
        />
        <DonutDistributionChart
          theme="org"
          title="Score bands"
          subtitle="Distribution across already-graded attempts."
          slices={scoreSlices}
          centerLabel={gradedMeanPct === null ? "no scores" : `${gradedMeanPct.toFixed(0)}% avg`}
          emptyText="Score bands appear as scripts are graded."
        />
      </div>

      {pendingExamBars.length > 0 && (
        <HorizontalBarChart
          theme="org"
          title="Examinations with pending scripts"
          subtitle="Click an examination to open its marking list."
          items={pendingExamBars}
        />
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   4. ORGANIZER WORKSPACE OVERVIEW (Competitions & Live Events)
   ═══════════════════════════════════════════════════════════════════════════ */
export interface OrganizerOverviewProps extends SharedRoleOverviewProps {
  competitions: RoleCompetitionSummary[];
  qTypeBars: ColumnBarItem[];
}

export function OrganizerDashboardOverview(props: OrganizerOverviewProps) {
  const {
    orgName,
    firstName,
    competitions,
    counts,
    recentSessions,
    qTypeBars,
    perms,
    platformUrl,
    platformLabel,
    platformTone,
    fmtNum,
    fmtDateTime,
  } = props;

  const compStatusCounts = new Map<string, number>();
  for (const c of competitions) {
    const s = c.status || "draft";
    compStatusCounts.set(s, (compStatusCounts.get(s) ?? 0) + 1);
  }
  const compSlices: DistributionSlice[] = [
    { id: "live", label: "Live / Active", value: (compStatusCounts.get("live") ?? 0) + (compStatusCounts.get("active") ?? 0), color: "#0a5c36" },
    { id: "upcoming", label: "Scheduled / Open", value: (compStatusCounts.get("scheduled") ?? 0) + (compStatusCounts.get("open") ?? 0), color: "#c9a227" },
    { id: "completed", label: "Completed / Ended", value: (compStatusCounts.get("completed") ?? 0) + (compStatusCounts.get("ended") ?? 0) + (compStatusCounts.get("closed") ?? 0), color: "#2d6a4f" },
    { id: "draft", label: "Draft", value: compStatusCounts.get("draft") ?? 0, color: "#64748b" },
  ];

  return (
    <div className="space-y-6">
      <SharedBanners moduleBlocked={props.moduleBlocked} degradedMetrics={props.degradedMetrics} />

      <section className="relative overflow-hidden rounded-2xl border border-evergreen-900/12 bg-gradient-to-br from-[#082419] via-[#0d3927] to-[#124d34] px-6 py-6 text-white shadow-lg sm:px-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-300/30 bg-gold-400/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#f2d679]">
              <Trophy className="h-3 w-3" aria-hidden="true" />
              Events &amp; Competitions Hub
            </span>
            <h1 className="mt-2.5 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-1.5 max-w-xl text-xs text-emerald-100/85 sm:text-sm">
              Host live quiz rooms, manage academic competitions, and curate questions for {orgName}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/dashboard/competitions"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#e2c25f] px-3.5 py-2 text-xs font-bold text-evergreen-950 shadow-sm transition hover:bg-[#ebd07c]"
            >
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Competitions
            </Link>
            {perms.canCreateQuiz && (
              <Link
                href="/dashboard/quizzes/new"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New quiz
              </Link>
            )}
            {perms.canCreateQuestion && (
              <Link
                href="/dashboard/questions/new"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                Add question
              </Link>
            )}
          </div>
        </div>
      </section>

      <DashboardMetricStrip
        items={[
          { label: "Competitions", value: fmtNum(competitions.length), hint: "Total events" },
          {
            label: "Live / lobby rooms",
            value: fmtNum(counts.sessions),
            hint: "Active sessions",
            tone: counts.sessions > 0 ? "gold" : "default",
          },
          { label: "Quizzes", value: fmtNum(counts.quizzes), hint: "Ready decks" },
          { label: "Question bank", value: fmtNum(counts.questions), hint: "Reusable items" },
          { label: "Examinations", value: fmtNum(counts.exams), hint: "Timed assessments" },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <DonutDistributionChart
          theme="org"
          title="Competition status mix"
          subtitle="Lifecycle distribution across institution competitions."
          slices={compSlices}
          centerLabel="events"
          emptyText="No competitions created yet."
        />
        <SegmentedBarChart
          theme="org"
          title="Question bank composition"
          subtitle={`Item format diversity across ${fmtNum(counts.questions)} questions.`}
          items={qTypeBars}
          emptyText="Add questions to see bank composition."
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-evergreen-950">Recent live sessions</h2>
            <Link href="/dashboard/competitions" className="text-xs font-semibold text-evergreen-800 hover:underline">
              All →
            </Link>
          </div>
          {recentSessions.length === 0 ? (
            <p className="py-5 text-center text-xs text-ink-soft">No live quiz sessions hosted yet.</p>
          ) : (
            <div className="divide-y divide-evergreen-900/[0.06]">
              {recentSessions.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-evergreen-950">
                      {s.title || s.quizzes?.title || "Quiz session"}
                    </p>
                    <p className="text-[11px] text-ink-soft">{fmtDateTime(s.created_at)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {perms.canHostSession && s.join_code && (
                      <span className="rounded-md bg-evergreen-50 px-2 py-0.5 font-mono text-[11px] font-bold text-evergreen-900">
                        {s.join_code}
                      </span>
                    )}
                    <Badge tone={s.status === "live" ? "green" : s.status === "lobby" ? "gold" : "gray"}>
                      {s.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-evergreen-950">Recent competitions</h2>
            <Link href="/dashboard/competitions" className="text-xs font-semibold text-evergreen-800 hover:underline">
              Manage →
            </Link>
          </div>
          {competitions.length === 0 ? (
            <p className="py-5 text-center text-xs text-ink-soft">No competitions configured yet.</p>
          ) : (
            <div className="divide-y divide-evergreen-900/[0.06]">
              {competitions.slice(0, 6).map((c) => (
                <Link
                  key={c.id}
                  href={`/dashboard/competitions/${c.id}`}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs transition hover:bg-evergreen-50/50"
                >
                  <span className="truncate font-semibold text-evergreen-950">{c.title}</span>
                  <Badge tone={c.status === "live" || c.status === "active" ? "green" : "gray"}>{c.status}</Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>
      </div>

      {platformUrl && (
        <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Globe className="h-4 w-4 shrink-0 text-evergreen-700" aria-hidden="true" />
            <div className="min-w-0 text-xs">
              <span className="font-semibold text-evergreen-950">Participant portal:</span>{" "}
              <span className="truncate font-mono text-ink-soft">{platformUrl}</span>
            </div>
            <Badge tone={platformTone}>{platformLabel}</Badge>
          </div>
          <PlatformUrlActions url={platformUrl} size="sm" />
        </Card>
      )}
    </div>
  );
}
