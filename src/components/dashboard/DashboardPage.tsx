import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function DashboardPageHeader({
  eyebrow,
  title,
  description,
  actions,
  badge,
  meta,
  breadcrumbs,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  badge?: ReactNode;
  meta?: ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-6 flex flex-col gap-4 border-b border-evergreen-950/[0.08] pb-5 lg:flex-row lg:items-start lg:justify-between lg:gap-6",
        className,
      )}
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Page breadcrumb" className="mb-1.5 flex flex-wrap items-center gap-1 text-xs text-ink-soft">
            {breadcrumbs.map((crumb, idx) => {
              const last = idx === breadcrumbs.length - 1;
              return (
                <span key={`${crumb.label}-${idx}`} className="inline-flex min-w-0 items-center gap-1">
                  {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden="true" />}
                  {crumb.href && !last ? (
                    <Link
                      href={crumb.href}
                      prefetch={false}
                      className="truncate font-medium text-evergreen-800/85 transition hover:text-evergreen-950 hover:underline underline-offset-2"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className={cn("truncate max-w-[36ch]", last ? "font-semibold text-evergreen-950" : "")}>
                      {crumb.label}
                    </span>
                  )}
                </span>
              );
            })}
          </nav>
        )}
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-evergreen-700/90">
            {eyebrow}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-[1.5rem] font-semibold leading-tight tracking-[-0.025em] text-[#062518] sm:text-[1.75rem]">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="max-w-3xl text-[13.5px] leading-relaxed text-ink-soft">{description}</p>
        )}
        {meta && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-ink-soft">
            {meta}
          </div>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 lg:max-w-[44%] lg:justify-end lg:pt-1">{actions}</div>
      )}
    </div>
  );
}

export interface MetricStripItem {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "default" | "emerald" | "gold" | "muted" | "danger";
}

export function DashboardMetricStrip({
  items,
  className,
}: {
  items: MetricStripItem[];
  className?: string;
}) {
  const cols =
    items.length <= 2
      ? "sm:grid-cols-2"
      : items.length === 3
        ? "sm:grid-cols-3"
        : items.length === 5
          ? "sm:grid-cols-2 lg:grid-cols-5"
          : "sm:grid-cols-2 lg:grid-cols-4";

  return (
    <dl
      className={cn(
        "grid divide-y divide-evergreen-950/[0.07] overflow-hidden rounded-xl border border-evergreen-950/[0.09] bg-white shadow-[0_1px_2px_rgba(6,37,24,0.03)] sm:divide-x sm:divide-y-0",
        cols,
        className,
      )}
    >
      {items.map((item) => {
        const valueTone =
          item.tone === "emerald"
            ? "text-evergreen-800"
            : item.tone === "gold"
              ? "text-amber-800"
              : item.tone === "danger"
                ? "text-red-700"
                : item.tone === "muted"
                  ? "text-ink-soft"
                  : "text-[#062518]";
        return (
          <div key={item.label} className="flex flex-col justify-between px-4 py-3.5 sm:px-5 sm:py-4">
            <dt className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-soft">
              {item.label}
            </dt>
            <dd className="mt-1.5 flex items-baseline gap-2">
              <span className={cn("shrink-0 whitespace-nowrap font-display text-2xl font-semibold tabular-nums tracking-tight", valueTone)}>
                {item.value}
              </span>
              {item.hint && <span className="min-w-0 truncate text-xs text-ink-soft">{item.hint}</span>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function DashboardSectionHeading({
  title,
  description,
  badge,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#062518]">
            {title}
          </h2>
          {badge}
        </div>
        {description && <p className="mt-0.5 text-[13px] text-ink-soft">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export function DashboardFilterBar({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-evergreen-950/[0.08] bg-[#f8f9f6] p-3.5 sm:p-4",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function DashboardDisclosure({
  id,
  title,
  description,
  icon,
  badge,
  defaultOpen = false,
  children,
  className,
}: {
  id?: string;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details
      id={id}
      open={defaultOpen}
      className={cn(
        "dashboard-disclosure group overflow-hidden rounded-xl border border-evergreen-950/[0.09] bg-white shadow-[0_1px_2px_rgba(6,37,24,0.03)]",
        className,
      )}
    >
      <summary className="flex cursor-pointer select-none items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#f7f9f6] sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          {icon && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-evergreen-50 text-evergreen-800">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13.5px] font-semibold text-[#062518]">{title}</span>
              {badge}
            </div>
            {description && (
              <p className="mt-0.5 truncate text-xs text-ink-soft">{description}</p>
            )}
          </div>
        </div>
        <ChevronDown className="dashboard-disclosure-chevron h-4 w-4 shrink-0 text-ink-soft transition-transform duration-200" />
      </summary>
      <div className="border-t border-evergreen-950/[0.07] px-4 py-4 sm:px-5 sm:py-5">
        {children}
      </div>
    </details>
  );
}

export function DashboardTableContainer({
  children,
  title,
  subtitle,
  action,
  toolbar,
  className,
}: {
  children: ReactNode;
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  toolbar?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-evergreen-950/[0.09] bg-white shadow-[0_1px_2px_rgba(6,37,24,0.03)]",
        className,
      )}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-evergreen-950/[0.07] px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            {title && (
              <h2 className="font-display text-[15px] font-semibold text-[#062518]">{title}</h2>
            )}
            {subtitle && <p className="mt-0.5 text-xs text-ink-soft">{subtitle}</p>}
          </div>
          {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
        </div>
      )}
      {toolbar && (
        <div className="border-b border-evergreen-950/[0.07] bg-[#f8f9f6]/80 px-4 py-3 sm:px-5">
          {toolbar}
        </div>
      )}
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

export function DashboardEmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-evergreen-950/15 bg-[#f9faf8] px-6 py-11 text-center",
        className,
      )}
    >
      {icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-white text-evergreen-800 shadow-sm ring-1 ring-evergreen-950/[0.08]">
          {icon}
        </div>
      )}
      <h3 className="font-display text-[15px] font-semibold text-[#062518]">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-[13px] leading-relaxed text-ink-soft">{description}</p>
      )}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
