import { Card, DataTable } from "@/components/ui";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import type { ReactNode } from "react";

export function Flash({ ok, err }: { ok?: string; err?: string }) {
  return (
    <>
      {ok && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2.5 rounded-xl border border-emerald-700/20 bg-emerald-50/90 px-4 py-3 text-sm font-medium text-emerald-950 shadow-xs"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden />
          <span>{ok}</span>
        </div>
      )}
      {err && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2.5 rounded-xl border border-rose-700/20 bg-rose-50/90 px-4 py-3 text-sm font-medium text-rose-950 shadow-xs"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" aria-hidden />
          <span>{err}</span>
        </div>
      )}
    </>
  );
}

export function Notice({
  ok,
  e,
  messages,
}: {
  ok?: string;
  e?: string;
  messages: Record<string, string>;
}) {
  if (!ok && !e) return null;
  const text = (ok && messages[ok]) || (e && messages[e]) || (ok ? `Done (${ok}).` : `Action failed (${e}).`);
  const isInfo = ok && !messages[ok];
  return (
    <div
      role={e ? "alert" : "status"}
      className={`mb-4 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-xs ${
        e
          ? "border-rose-700/20 bg-rose-50/90 text-rose-950"
          : isInfo
            ? "border-slate-300 bg-slate-50 text-slate-900"
            : "border-emerald-700/20 bg-emerald-50/90 text-emerald-950"
      }`}
    >
      {e ? (
        <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" aria-hidden />
      ) : isInfo ? (
        <Info className="h-4 w-4 shrink-0 text-slate-600" aria-hidden />
      ) : (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden />
      )}
      <span>{text}</span>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const variant =
    ["active", "approved", "published", "live", "open", "submitted", "graded", "checked_in", "completed", "resolved", "ok"].includes(s)
      ? "emerald"
      : ["pending", "trialing", "paused", "scheduled", "waiting", "draft", "registration_open", "registered", "in_progress", "investigating", "pending_review", "warning"].includes(s)
        ? "amber"
        : ["suspended", "rejected", "cancelled", "expired", "refunded", "blocked", "removed", "archived", "disqualified", "failed", "high"].includes(s)
          ? "rose"
          : "slate";

  const styles = {
    emerald: "bg-emerald-50 text-emerald-800 ring-emerald-700/18",
    amber: "bg-amber-50 text-amber-900 ring-amber-700/22",
    rose: "bg-rose-50 text-rose-800 ring-rose-700/18",
    slate: "bg-slate-100 text-slate-700 ring-slate-600/15",
  }[variant];

  const dot = {
    emerald: "bg-emerald-600",
    amber: "bg-amber-500",
    rose: "bg-rose-600",
    slate: "bg-slate-400",
  }[variant];

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ring-1 ring-inset ${styles}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
      {status.replace(/_/g, " ")}
    </span>
  );
}

/** Confirmation checkbox for destructive or high-impact admin actions. */
export function ConfirmField({ label = "Confirm", name = "confirm" }: { label?: string; name?: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-100">
      <input type="checkbox" name={name} value="yes" required className="h-3.5 w-3.5 rounded accent-slate-900" />
      <span>{label}</span>
    </label>
  );
}

export function Section({
  title,
  subtitle,
  hint,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const description = subtitle ?? hint;
  return (
    <section className={`mt-7 ${className}`}>
      <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-[1.08rem] font-semibold tracking-tight text-slate-900">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export { DataTable as Table, Card };
