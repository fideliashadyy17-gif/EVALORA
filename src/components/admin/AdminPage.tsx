import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export interface AdminMetricItem {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  href?: string;
  tone?: "default" | "teal" | "brass" | "amber" | "danger" | "emerald";
  badge?: string;
}

const TONE_ICON: Record<NonNullable<AdminMetricItem["tone"]>, string> = {
  default: "bg-slate-100 text-slate-700 ring-slate-900/5",
  teal: "bg-teal-50 text-teal-800 ring-teal-700/15",
  brass: "bg-amber-50 text-amber-800 ring-amber-700/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-700/20",
  danger: "bg-rose-50 text-rose-700 ring-rose-700/15",
  emerald: "bg-emerald-50 text-emerald-800 ring-emerald-700/15",
};

const TONE_ACCENT: Record<NonNullable<AdminMetricItem["tone"]>, string> = {
  default: "from-slate-300/60 to-transparent",
  teal: "from-teal-600 to-teal-400/30",
  brass: "from-[#c9a227] to-[#e8cb6b]/30",
  amber: "from-amber-500 to-amber-300/30",
  danger: "from-rose-600 to-rose-300/30",
  emerald: "from-emerald-600 to-emerald-400/30",
};

const TONE_BADGE: Record<NonNullable<AdminMetricItem["tone"]>, string> = {
  default: "bg-slate-100 text-slate-700",
  teal: "bg-teal-50 text-teal-800",
  brass: "bg-amber-50 text-amber-900",
  amber: "bg-amber-50 text-amber-800",
  danger: "bg-rose-50 text-rose-700",
  emerald: "bg-emerald-50 text-emerald-800",
};

const COLS: Record<2 | 3 | 4 | 5 | 6, string> = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 xl:grid-cols-4",
  5: "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5",
  6: "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6",
};

/**
 * Architectural SaaS KPI tile strip designed exclusively for the EVALORA
 * Super Admin console (.admin-console). Clean hairline borders, subtle top
 * accent bar, tabular numerals, optional direct navigation link.
 */
export function AdminMetricStrip({
  items,
  columns = 4,
  className = "",
}: {
  items: AdminMetricItem[];
  columns?: 2 | 3 | 4 | 5 | 6;
  className?: string;
}) {
  return (
    <div className={`grid gap-3.5 ${COLS[columns]} ${className}`}>
      {items.map((item) => {
        const tone = item.tone ?? "default";
        const body = (
          <div
            className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-slate-900/[0.08] bg-white p-4.5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.12)] transition duration-150 ${
              item.href ? "hover:-translate-y-0.5 hover:border-slate-900/18 hover:shadow-[0_12px_28px_-16px_rgba(15,23,42,0.2)]" : ""
            }`}
          >
            <div className={`pointer-events-none absolute inset-x-0 top-0 h-[2.5px] bg-gradient-to-r ${TONE_ACCENT[tone]}`} />
            <div className="flex items-start justify-between gap-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-500">
                {item.label}
              </p>
              {item.icon && (
                <span className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${TONE_ICON[tone]}`}>
                  {item.icon}
                </span>
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-display text-[1.75rem] font-semibold leading-none tracking-tight text-slate-950 tabular-nums">
                {item.value}
              </p>
              {item.badge && (
                <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums ${TONE_BADGE[tone]}`}>
                  {item.badge}
                </span>
              )}
            </div>
            {item.hint && (
              <p className="mt-2 truncate text-xs text-slate-500">{item.hint}</p>
            )}
          </div>
        );

        return item.href ? (
          <Link key={item.label} href={item.href} prefetch={false} className="block h-full">
            {body}
          </Link>
        ) : (
          <div key={item.label} className="h-full">
            {body}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Refined elevated filter toolbar for Super Admin listing modules.
 */
export function AdminFilterBar({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`mb-5 rounded-2xl border border-slate-900/[0.08] bg-white px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Segmented filter pill bar with live counts.
 */
export function AdminFilterPills({
  items,
  className = "",
}: {
  items: { key: string; label: string; href: string; active: boolean; count?: number; tone?: "default" | "amber" | "danger" | "emerald" }[];
  className?: string;
}) {
  return (
    <div className={`mb-4 flex flex-wrap items-center gap-1.5 ${className}`}>
      {items.map((item) => (
        <Link
          key={item.key || item.label}
          href={item.href}
          prefetch={false}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
            item.active
              ? "border-slate-900 bg-slate-900 text-white shadow-xs"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-950"
          }`}
        >
          <span>{item.label}</span>
          {item.count != null && (
            <span
              className={`rounded-full px-1.5 py-0.25 text-[10.5px] tabular-nums ${
                item.active
                  ? "bg-white/15 text-white"
                  : item.tone === "amber"
                    ? "bg-amber-100 text-amber-900"
                    : item.tone === "danger"
                      ? "bg-rose-100 text-rose-800"
                      : item.tone === "emerald"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-100 text-slate-700"
              }`}
            >
              {item.count}
            </span>
          )}
        </Link>
      ))}
    </div>
  );
}

/**
 * Clean executive section header inside Super Admin modules.
 */
export function AdminSectionHeading({
  title,
  subtitle,
  action,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mb-3.5 flex flex-wrap items-end justify-between gap-2 ${className}`}>
      <div>
        <h2 className="font-display text-base font-semibold tracking-tight text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/**
 * Compact obsidian/teal breadcrumb trail for deep Super Admin submodule & detail pages.
 */
export function AdminBreadcrumbs({
  items,
  action,
  className = "",
}: {
  items: { label: string; href?: string }[];
  action?: ReactNode;
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <div className={`mb-3.5 flex flex-wrap items-center justify-between gap-2 ${className}`}>
      <nav aria-label="Admin breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-slate-500">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <span key={`${item.label}-${idx}`} className="inline-flex min-w-0 items-center gap-1">
              {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  prefetch={false}
                  className="truncate font-medium text-teal-800 transition hover:text-slate-950 hover:underline underline-offset-2"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={`truncate ${isLast ? "font-semibold text-slate-900" : ""}`}
                >
                  {item.label}
                </span>
              )}
            </span>
          );
        })}
      </nav>
      {action && <div className="flex flex-wrap items-center gap-2 text-xs">{action}</div>}
    </div>
  );
}

/**
 * Horizontal submodule navigation rail for deep Super Admin sections.
 */
export function AdminSubNav({
  tabs,
  active,
  label = "Submodule navigation",
  className = "",
}: {
  tabs: { key: string; label: string; href: string; badge?: string | number }[];
  active: string;
  label?: string;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={`nav-scroll-x -mt-1 mb-5 flex w-full max-w-full min-w-0 items-center gap-1 overflow-x-auto border-b border-slate-900/[0.08] pb-2 ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            prefetch={false}
            aria-current={isActive ? "page" : undefined}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
              isActive
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
            }`}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && tab.badge !== null && (
              <span
                className={`rounded-full px-1.5 py-0.25 text-[10px] font-bold tabular-nums ${
                  isActive ? "bg-white/20 text-white" : "bg-slate-200/80 text-slate-700"
                }`}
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

/**
 * Executive obsidian-slate detail header card for Super Admin record pages
 * (organization, user, payment, competition, attempt script).
 */
export function AdminDetailHero({
  eyebrow,
  title,
  subtitle,
  badges,
  meta,
  actions,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  subtitle?: ReactNode;
  badges?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative mb-6 overflow-hidden rounded-2xl border border-slate-900/[0.1] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-20px_rgba(15,23,42,0.16)] sm:p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#0c121a] via-[#0f766e] to-[#c9a227]"
      />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-teal-800">{eyebrow}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-950 sm:text-[1.85rem]">
              {title}
            </h1>
            {badges}
          </div>
          {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
          {meta && <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">{meta}</div>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-4 border-t border-slate-900/[0.07] pt-4">{children}</div>}
    </section>
  );
}

/**
 * Reusable preset horizontal sub-navigation bars for key Super Admin submodules.
 */
export function AdminRbacSubNav({ active }: { active: string }) {
  return (
    <AdminSubNav
      label="RBAC navigation"
      active={active}
      tabs={[
        { key: "overview", label: "Overview", href: "/admin/rbac" },
        { key: "roles", label: "Roles", href: "/admin/rbac/roles" },
        { key: "permissions", label: "Permissions", href: "/admin/rbac/permissions" },
        { key: "assignments", label: "Assignments", href: "/admin/rbac/assignments" },
        { key: "effective", label: "Effective access", href: "/admin/rbac/effective" },
      ]}
    />
  );
}

export function AdminControlCenterSubNav({ active }: { active: string }) {
  return (
    <AdminSubNav
      label="Control center navigation"
      active={active}
      tabs={[
        { key: "overview", label: "Control center", href: "/admin/control-center" },
        { key: "organizations", label: "Organizations", href: "/admin/control-center/organizations" },
        { key: "presets", label: "Presets", href: "/admin/control-center/presets" },
        { key: "notifications", label: "Notifications", href: "/admin/control-center/notifications" },
        { key: "reports", label: "Reports", href: "/admin/control-center/reports" },
        { key: "history", label: "History", href: "/admin/control-center/history" },
      ]}
    />
  );
}

export function AdminExamsSubNav({ active }: { active: string }) {
  return (
    <AdminSubNav
      label="Examinations console navigation"
      active={active}
      tabs={[
        { key: "all", label: "All exams", href: "/admin/examinations" },
        { key: "monitoring", label: "Monitoring", href: "/admin/examinations/monitoring" },
        { key: "marking", label: "Marking", href: "/admin/examinations/marking" },
        { key: "results", label: "Results", href: "/admin/examinations/results" },
        { key: "retakes", label: "Retakes", href: "/admin/examinations/retakes" },
        { key: "candidates", label: "Candidates", href: "/admin/examinations/candidates" },
        { key: "links", label: "Links", href: "/admin/examinations/links" },
        { key: "codes", label: "Codes", href: "/admin/examinations/codes" },
        { key: "schedule", label: "Schedule", href: "/admin/examinations/schedule" },
        { key: "reports", label: "Reports", href: "/admin/examinations/reports" },
      ]}
    />
  );
}

export function AdminQuizzesSubNav({ active }: { active: string }) {
  return (
    <AdminSubNav
      label="Quizzes console navigation"
      active={active}
      tabs={[
        { key: "all", label: "All quizzes", href: "/admin/quizzes" },
        { key: "new", label: "New quiz", href: "/admin/quizzes/new" },
        { key: "assignments", label: "Assignments", href: "/admin/quizzes/assignments" },
        { key: "results", label: "Results", href: "/admin/quizzes/results" },
      ]}
    />
  );
}

export function AdminQuestionsSubNav({ active }: { active: string }) {
  return (
    <AdminSubNav
      label="Question bank navigation"
      active={active}
      tabs={[
        { key: "all", label: "Question bank", href: "/admin/questions" },
        { key: "new", label: "New question", href: "/admin/questions/new" },
        { key: "categories", label: "Categories", href: "/admin/questions/categories" },
        { key: "types", label: "Types", href: "/admin/questions/types" },
        { key: "templates", label: "Templates", href: "/admin/questions/templates" },
        { key: "solutions", label: "Solutions", href: "/admin/questions/solutions" },
      ]}
    />
  );
}

export function AdminStudentsSubNav({ active }: { active: string }) {
  return (
    <AdminSubNav
      label="Students console navigation"
      active={active}
      tabs={[
        { key: "all", label: "Directory", href: "/admin/students" },
        { key: "new", label: "Add student", href: "/admin/students/new" },
        { key: "bulk", label: "Bulk import / export", href: "/admin/students/bulk" },
        { key: "access", label: "Access & credentials", href: "/admin/students/access" },
      ]}
    />
  );
}

export function AdminSkeleton({
  variant = "list",
  label = "Loading Super Admin view",
}: {
  variant?: "list" | "detail" | "form";
  label?: string;
}) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className="space-y-5 animate-pulse">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-900/[0.08] pb-5">
        <div className="space-y-2">
          <div className="h-3 w-36 rounded bg-slate-200" />
          <div className="h-7 w-64 rounded-lg bg-slate-200" />
          <div className="h-3.5 w-88 max-w-full rounded bg-slate-100" />
        </div>
        <div className="h-9 w-28 rounded-lg bg-slate-200" />
      </div>
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 rounded-2xl border border-slate-900/[0.07] bg-white p-4">
            <div className="h-2.5 w-20 rounded bg-slate-200" />
            <div className="mt-3 h-7 w-16 rounded bg-slate-200" />
          </div>
        ))}
      </div>
      {variant === "list" && (
        <div className="overflow-hidden rounded-2xl border border-slate-900/[0.07] bg-white">
          <div className="h-10 border-b border-slate-100 bg-slate-50" />
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 border-b border-slate-100 px-4 py-3.5 last:border-0">
              <div className="h-3.5 w-1/3 rounded bg-slate-200/80" />
              <div className="h-3.5 w-1/5 rounded bg-slate-100" />
              <div className="ml-auto h-5 w-16 rounded-full bg-slate-100" />
            </div>
          ))}
        </div>
      )}
      {variant === "detail" && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="h-72 rounded-2xl border border-slate-900/[0.07] bg-white lg:col-span-8" />
          <div className="h-72 rounded-2xl border border-slate-900/[0.07] bg-white lg:col-span-4" />
        </div>
      )}
      {variant === "form" && (
        <div className="h-80 rounded-2xl border border-slate-900/[0.07] bg-white p-6" />
      )}
    </div>
  );
}
