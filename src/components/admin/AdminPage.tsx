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
