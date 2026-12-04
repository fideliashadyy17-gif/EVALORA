"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function AdminModuleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Admin Organizations error:", error);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto mt-6 max-w-xl overflow-hidden rounded-2xl border border-slate-900/12 bg-white shadow-sm"
    >
      <div className="h-1 bg-gradient-to-r from-[#0c121a] via-[#0f766e] to-[#c9a227]" />
      <div className="p-7">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-amber-800">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          Organizations · Temporary Delay
        </div>
        <h1 className="mt-2 font-display text-xl font-semibold text-slate-950">
          Organizations view encountered a delay
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          Active student sittings, timers, and saved records remain unaffected. Retry or return to the parent console.
        </p>
        {error?.digest && (
          <p className="mt-3 inline-block rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-600">
            Reference: {error.digest}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
          <Link
            href="/admin/organizations"
            className="inline-flex items-center rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            All organizations
          </Link>
        </div>
      </div>
    </div>
  );
}
