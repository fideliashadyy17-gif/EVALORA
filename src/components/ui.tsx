import { cn } from "@/lib/utils";
import Link from "next/link";
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

/* ─── Buttons ─────────────────────────────────────────────────────── */
type BtnVariant = "primary" | "gold" | "outline" | "ghost" | "danger" | "dark";
const btnStyles: Record<BtnVariant, string> = {
  primary: "bg-evergreen-700 text-white hover:bg-evergreen-800 shadow-sm",
  gold: "bg-gold-500 text-evergreen-950 hover:bg-gold-400 shadow-sm font-semibold",
  outline: "border border-evergreen-700/50 text-evergreen-800 hover:bg-evergreen-50 bg-white",
  ghost: "text-evergreen-800 hover:bg-evergreen-50",
  danger: "bg-red-700 text-white hover:bg-red-800",
  dark: "bg-evergreen-950 text-white hover:bg-evergreen-900",
};
const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-evergreen-600 whitespace-nowrap";

/**
 * Shared button styling, for the few places that must render an anchor (a
 * link that opens in a new tab, a mailto, a platform URL) instead of a
 * button element. Keeps those links visually identical to Button/ButtonLink.
 */
export function buttonClass(variant: BtnVariant = "primary", className?: string) {
  return cn(btnBase, btnStyles[variant], className);
}

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  return <button className={buttonClass(variant, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  href,
  children,
}: {
  variant?: BtnVariant;
  className?: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buttonClass(variant, className)}>
      {children}
    </Link>
  );
}

/* ─── Form controls ───────────────────────────────────────────────── */
export function Input(props: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return (
    <input
      {...props}
      className={cn(
        "w-full rounded-lg border border-evergreen-900/55 bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft shadow-sm focus:border-evergreen-700 focus:outline-none focus:ring-2 focus:ring-evergreen-600/25 disabled:bg-cream",
        props.className,
      )}
    />
  );
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "w-full rounded-lg border border-evergreen-900/55 bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft shadow-sm focus:border-evergreen-700 focus:outline-none focus:ring-2 focus:ring-evergreen-600/25",
        props.className,
      )}
    />
  );
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "w-full rounded-lg border border-evergreen-900/55 bg-white px-3.5 py-2.5 text-sm text-ink shadow-sm focus:border-evergreen-700 focus:outline-none focus:ring-2 focus:ring-evergreen-600/25",
        props.className,
      )}
    />
  );
}

export function Field({
  label,
  hint,
  children,
  className,
  as = "label",
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
  as?: "label" | "div";
}) {
  const Component = as;
  return (
    <Component className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-medium text-evergreen-900">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-soft">{hint}</span>}
    </Component>
  );
}

/* ─── Surfaces ────────────────────────────────────────────────────── */
export function Card({ children, className, ...props }: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div {...props} className={cn("evalora-card rounded-2xl border border-evergreen-900/20 bg-paper shadow-[var(--shadow-card)]", className)}>
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "green",
  className,
}: {
  children: ReactNode;
  tone?: "green" | "gold" | "gray" | "red" | "amber";
  className?: string;
}) {
  const tones = {
    green: "bg-evergreen-100 text-evergreen-800",
    gold: "bg-gold-100 text-gold-800",
    gray: "bg-stone-200/70 text-stone-700",
    red: "bg-red-100 text-red-800",
    amber: "bg-amber-100 text-amber-800",
  };
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}

export function PageTitle({
  title,
  subtitle,
  eyebrow,
  meta,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  eyebrow?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="evalora-page-title mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        {eyebrow && (
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-evergreen-700">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-2xl font-semibold text-evergreen-950 sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm leading-relaxed text-ink-soft">{subtitle}</p>}
        {meta && <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-ink-soft">{meta}</div>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

/** Accessible scrollable data-table shell usable across organization and platform consoles. */
export function DataTable({
  head,
  label,
  children,
}: {
  head: string[];
  label?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label ?? `Scrollable table: ${head.join(", ")}`}
      tabIndex={0}
      className="w-full max-w-full min-w-0 overflow-x-auto rounded-2xl border border-evergreen-900/20 bg-paper shadow-[var(--shadow-card)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-evergreen-700"
    >
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-evergreen-900/15 bg-cream">
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-ink-soft">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_td]:px-4 [&_td]:py-3 [&_tr]:border-b [&_tr]:border-evergreen-900/10 [&_tr:last-child]:border-0">
          {children}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-evergreen-900/22 bg-paper/95 px-6 py-12 text-center shadow-[0_1px_2px_rgba(6,37,24,0.02)]">
      {icon && (
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-evergreen-900/10 bg-cream text-evergreen-800 shadow-xs">
          {icon}
        </div>
      )}
      <h3 className="font-display text-lg font-semibold tracking-tight text-evergreen-950">{title}</h3>
      {body && <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-soft">{body}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <Card className="evalora-stat-card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-ink-soft">{label}</p>
          <p className="mt-1 font-display text-3xl font-semibold text-evergreen-950">{value}</p>
          {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
        </div>
        {icon && <div className="rounded-xl bg-evergreen-50 p-2.5 text-evergreen-700">{icon}</div>}
      </div>
    </Card>
  );
}
