"use client";

import Link from "next/link";
import { ArrowLeft, CheckCircle2, AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { LanguageSwitch, useAocAdmin } from "./console";

const BASE = "/dashboard/competitions/areas-of-concentration";

/**
 * Header shared by every organization console page.
 *
 * The back link and the language toggle are the only navigation here, and the
 * toggle does not navigate at all — see `console.tsx`.
 */
export function ConsoleFrame({
  active,
  children,
}: {
  active: "list" | "detail" | "new" | "review";
  children: ReactNode;
}) {
  const { t } = useAocAdmin();
  const backHref =
    active === "list" ? "/dashboard/competitions" : active === "new" || active === "review" ? BASE : BASE;
  const backLabel = active === "list" ? t.header.backToCompetitions : t.header.title;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-medium text-evergreen-800 hover:underline">
          <ArrowLeft size={15} />
          {backLabel}
        </Link>
        <LanguageSwitch />
      </div>
      {children}
    </div>
  );
}

export function ConsoleNotice({ tone, body }: { tone: "success" | "error"; body: string }) {
  const success = tone === "success";
  return (
    <div
      role={success ? "status" : "alert"}
      className={
        success
          ? "flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          : "flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
      }
    >
      {success ? (
        <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
      ) : (
        <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      )}
      <span>{body}</span>
    </div>
  );
}
