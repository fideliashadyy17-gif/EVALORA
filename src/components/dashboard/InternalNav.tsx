import { cn } from "@/lib/utils";
import { ChevronRight } from "lucide-react";
import Link from "next/link";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

/**
 * Compact chevron breadcrumb trail for internal /dashboard/** submodule,
 * creation, configuration, and record-detail pages.
 */
export function DashboardBreadcrumbs({
  items,
  className,
}: {
  items: BreadcrumbItem[];
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <nav
      aria-label="Page breadcrumb"
      className={cn("mb-2 flex flex-wrap items-center gap-1 text-xs text-ink-soft", className)}
    >
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={`${item.label}-${idx}`} className="inline-flex min-w-0 items-center gap-1">
            {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />}
            {item.href && !isLast ? (
              <Link
                href={item.href}
                prefetch={false}
                className="truncate font-medium text-evergreen-800/85 transition hover:text-evergreen-950 hover:underline underline-offset-2"
              >
                {item.label}
              </Link>
            ) : (
              <span
                aria-current={isLast ? "page" : undefined}
                className={cn("truncate", isLast ? "font-semibold text-evergreen-950" : "text-ink-soft")}
              >
                {item.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export interface SubNavTab {
  key: string;
  label: string;
  href: string;
  badge?: string | number;
}

/**
 * Clean horizontal scrollable sub-navigation bar for multi-page /dashboard/** submodules.
 */
export function DashboardSubNav({
  tabs,
  active,
  label = "Section navigation",
  className,
}: {
  tabs: SubNavTab[];
  active: string;
  label?: string;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "nav-scroll-x -mt-2 mb-6 flex w-full max-w-full min-w-0 items-center gap-1 overflow-x-auto border-b border-evergreen-950/[0.08] pb-2.5",
        className,
      )}
    >
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            prefetch={false}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap",
              isActive
                ? "bg-evergreen-900 text-white shadow-xs"
                : "text-evergreen-900/75 hover:bg-evergreen-50 hover:text-evergreen-950",
            )}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && tab.badge !== null && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.25 text-[10px] font-bold tabular-nums",
                  isActive ? "bg-white/20 text-white" : "bg-evergreen-100 text-evergreen-800",
                )}
              >
                {tab.badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

/** Settings section horizontal navigation strip. */
export function SettingsSubNav({ active }: { active: string }) {
  return (
    <DashboardSubNav
      label="Organization settings navigation"
      active={active}
      tabs={[
        { key: "general", label: "General", href: "/dashboard/settings" },
        { key: "campuses", label: "Campuses", href: "/dashboard/settings/campuses" },
        { key: "configuration", label: "Configuration", href: "/dashboard/settings/configuration" },
        { key: "notifications", label: "Notifications", href: "/dashboard/settings/notifications" },
        { key: "proctoring", label: "Proctoring", href: "/dashboard/settings/proctoring" },
        { key: "reports", label: "Reports", href: "/dashboard/settings/reports" },
        { key: "templates", label: "Templates", href: "/dashboard/settings/templates" },
      ]}
    />
  );
}

/** AI Workspace horizontal navigation strip. */
export function AiWorkspaceSubNav({ active }: { active: string }) {
  return (
    <DashboardSubNav
      label="AI workspace navigation"
      active={active}
      tabs={[
        { key: "assistant", label: "AI Assistant", href: "/dashboard/ai" },
        { key: "agents", label: "Agents", href: "/dashboard/ai/agents" },
        { key: "approvals", label: "Approvals", href: "/dashboard/ai/approvals" },
        { key: "activity", label: "Activity log", href: "/dashboard/ai/activity" },
      ]}
    />
  );
}

/** Examination detail horizontal navigation strip for deep /dashboard/exams/[id]/* views. */
export function ExamDetailSubNav({
  examId,
  active,
}: {
  examId: string;
  active: string;
}) {
  return (
    <DashboardSubNav
      label="Examination workspace navigation"
      active={active}
      tabs={[
        { key: "overview", label: "Overview", href: `/dashboard/exams/${examId}` },
        { key: "monitor", label: "Live monitor", href: `/dashboard/exams/${examId}/monitor` },
        { key: "proctor", label: "Proctoring", href: `/dashboard/exams/${examId}/proctor` },
        { key: "grades", label: "Grades", href: `/dashboard/exams/${examId}/grades` },
        { key: "insights", label: "Insights", href: `/dashboard/exams/${examId}/insights` },
        { key: "hints", label: "Hints", href: `/dashboard/exams/${examId}/hints` },
        { key: "consolidation", label: "Consolidation", href: `/dashboard/exams/${examId}/consolidation` },
        { key: "adjustments", label: "Grade adjustments", href: `/dashboard/exams/${examId}/grade-adjustments` },
        { key: "report", label: "Report", href: `/dashboard/reports/exam/${examId}` },
      ]}
    />
  );
}

/** MYP Results submodule navigation strip. */
export function MypResultsSubNav({ active }: { active: string }) {
  return (
    <DashboardSubNav
      label="MYP results navigation"
      active={active}
      tabs={[
        { key: "results", label: "Results ledger", href: "/dashboard/myp-results" },
        { key: "settings", label: "Criteria & boundaries", href: "/dashboard/myp-results/settings" },
      ]}
    />
  );
}

/** Academic submodule navigation strip. */
export function AcademicSubNav({ active }: { active: string }) {
  return (
    <DashboardSubNav
      label="Academic workspace navigation"
      active={active}
      tabs={[
        { key: "classes", label: "My classes", href: "/dashboard/academic" },
        { key: "gradebook", label: "Gradebook", href: "/dashboard/gradebook" },
        { key: "homework", label: "Homework", href: "/dashboard/homework" },
        { key: "attendance", label: "Attendance", href: "/dashboard/attendance" },
        { key: "assessments", label: "Assessments", href: "/dashboard/assessments" },
        { key: "grading", label: "Grading scales", href: "/dashboard/grading" },
      ]}
    />
  );
}

/** Reusable calm shimmer skeleton for /dashboard/** loading.tsx boundaries. */
export function DashboardSkeleton({
  variant = "list",
  label = "Loading workspace page",
}: {
  variant?: "list" | "detail" | "form" | "grid";
  label?: string;
}) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className="space-y-6 animate-pulse">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-evergreen-950/[0.07] pb-5">
        <div className="space-y-2">
          <div className="h-3 w-36 rounded bg-evergreen-900/10" />
          <div className="h-7 w-64 rounded-lg bg-evergreen-900/12" />
          <div className="h-3.5 w-96 max-w-full rounded bg-evergreen-900/[0.07]" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-24 rounded-lg bg-evergreen-900/10" />
          <div className="h-9 w-28 rounded-lg bg-evergreen-900/12" />
        </div>
      </div>

      {(variant === "list" || variant === "detail") && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-22 rounded-xl border border-evergreen-950/[0.07] bg-white p-4">
              <div className="h-2.5 w-20 rounded bg-evergreen-900/10" />
              <div className="mt-3 h-6 w-16 rounded bg-evergreen-900/14" />
            </div>
          ))}
        </div>
      )}

      {variant === "list" && (
        <div className="space-y-3">
          <div className="h-14 rounded-xl border border-evergreen-950/[0.07] bg-[#f8f9f6]" />
          <div className="overflow-hidden rounded-xl border border-evergreen-950/[0.08] bg-white">
            <div className="h-10 border-b border-evergreen-950/[0.06] bg-cream/70" />
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 border-b border-evergreen-950/[0.05] px-5 py-3.5 last:border-0">
                <div className="h-3.5 w-1/3 rounded bg-evergreen-900/10" />
                <div className="h-3.5 w-1/5 rounded bg-evergreen-900/[0.07]" />
                <div className="ml-auto h-5 w-16 rounded-full bg-evergreen-900/[0.08]" />
              </div>
            ))}
          </div>
        </div>
      )}

      {variant === "detail" && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="h-72 rounded-xl border border-evergreen-950/[0.08] bg-white lg:col-span-8" />
          <div className="h-72 rounded-xl border border-evergreen-950/[0.08] bg-white lg:col-span-4" />
        </div>
      )}

      {variant === "form" && (
        <div className="space-y-4 rounded-2xl border border-evergreen-950/[0.08] bg-white p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="h-3 w-24 rounded bg-evergreen-900/10" />
                <div className="h-10 w-full rounded-lg bg-evergreen-900/[0.06]" />
              </div>
            ))}
          </div>
          <div className="h-24 w-full rounded-lg bg-evergreen-900/[0.06]" />
        </div>
      )}

      {variant === "grid" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-36 rounded-2xl border border-evergreen-950/[0.08] bg-white p-5">
              <div className="h-4 w-1/2 rounded bg-evergreen-900/12" />
              <div className="mt-2 h-3 w-4/5 rounded bg-evergreen-900/[0.07]" />
              <div className="mt-6 h-3 w-1/3 rounded bg-evergreen-900/[0.08]" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
