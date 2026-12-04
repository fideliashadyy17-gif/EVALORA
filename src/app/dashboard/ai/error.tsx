"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function ModuleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("AI Workspace route error:", error);
  }, [error]);

  return (
    <div
      role="alert"
      className="mx-auto mt-6 max-w-xl rounded-2xl border border-evergreen-950/12 bg-white p-7 shadow-sm"
    >
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-amber-800">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        AI Workspace · Temporary Error
      </div>
      <h1 className="mt-2 font-display text-xl font-semibold text-evergreen-950">
        The AI workspace hit a temporary snag
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        No saved data was lost. Try reloading this section or return to the parent workspace.
      </p>
      {error?.digest && (
        <p className="mt-3 inline-block rounded-lg border border-evergreen-900/10 bg-cream px-2.5 py-1 font-mono text-xs text-ink-soft">
          Reference: {error.digest}
        </p>
      )}
      <div className="mt-5 flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => reset()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-evergreen-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-evergreen-800"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </button>
        <Link
          href="/dashboard/ai"
          className="inline-flex items-center rounded-xl border border-evergreen-900/20 px-4 py-2 text-xs font-semibold text-evergreen-900 transition hover:bg-evergreen-50"
        >
          Back to AI Assistant
        </Link>
      </div>
    </div>
  );
}
