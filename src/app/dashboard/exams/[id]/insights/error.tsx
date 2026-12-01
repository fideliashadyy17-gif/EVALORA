"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * A failure on the insights page must not look like "your class did fine".
 *
 * The generic dashboard error is written for an examination session, so this
 * route says what is true here: the findings could not be computed, nothing was
 * written, no mark was touched, and the marking queue is still there.
 */
export default function InsightsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Pedagogical insights error:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-amber-500/40 bg-paper p-8 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-wider text-amber-800">Analysis unavailable</p>
      <h1 className="mt-2 font-display text-2xl font-bold text-evergreen-950">
        The findings could not be computed for this examination
      </h1>
      <p className="mt-2 text-sm text-ink-soft">
        No mark, answer or student record was changed — this page only reads them. Your marks and scripts are intact.
      </p>
      {error?.digest && <p className="mt-2 font-mono text-xs text-ink-soft">Reference: {error.digest}</p>}
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-xl bg-evergreen-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-evergreen-800"
        >
          Retry
        </button>
        <Link href="/dashboard/exams" prefetch={false} className="rounded-xl border border-evergreen-900/20 px-4 py-2.5 text-sm font-semibold text-evergreen-900 hover:bg-evergreen-50">
          Back to examinations
        </Link>
        <Link href="/dashboard/leadership" prefetch={false} className="rounded-xl border border-evergreen-900/20 px-4 py-2.5 text-sm font-semibold text-evergreen-900 hover:bg-evergreen-50">
          Leadership overview
        </Link>
      </div>
    </div>
  );
}
