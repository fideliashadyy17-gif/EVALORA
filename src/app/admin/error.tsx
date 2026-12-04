"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Admin route error:", error);
  }, [error]);

  return (
    <div className="mx-auto mt-8 max-w-2xl overflow-hidden rounded-2xl border border-slate-900/10 bg-white shadow-[0_12px_36px_-20px_rgba(15,23,42,0.2)]">
      <div className="h-1 bg-gradient-to-r from-amber-500 via-[#c9a227] to-slate-900" />
      <div className="p-8">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-amber-800">
          <AlertTriangle className="h-4 w-4" aria-hidden />
          Temporary Backend Delay
        </div>
        <h1 className="mt-2.5 font-display text-2xl font-semibold tracking-tight text-slate-950">
          This admin view encountered a temporary delay
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Active student examinations, saved answers, and timers are unaffected. Retry this view or jump directly to live examination supervision.
        </p>
        {error?.digest && (
          <p className="mt-3 inline-block rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-600">
            Reference: {error.digest}
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" aria-hidden />
            Retry page
          </button>
          <Link
            href="/admin/examinations/monitoring"
            prefetch={false}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            Live exam monitoring
          </Link>
          <Link
            href="/admin/examinations"
            prefetch={false}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            Manage examinations
          </Link>
        </div>
      </div>
    </div>
  );
}
