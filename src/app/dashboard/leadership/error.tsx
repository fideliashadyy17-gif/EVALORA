"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * The leadership page aggregates a lot of rows. When one of those reads fails,
 * the honest message is that the figures are unavailable — not an empty
 * dashboard with a zero average, which a head teacher would read as fact.
 */
export default function LeadershipError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Leadership overview error:", error);
  }, [error]);

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-amber-500/40 bg-paper p-8 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-wider text-amber-800">Figures unavailable</p>
      <h1 className="mt-2 font-display text-2xl font-bold text-evergreen-950">
        The leadership overview could not be computed
      </h1>
      <p className="mt-2 text-sm text-ink-soft">
        This page only reads existing records; no assessment, mark or register was altered. Rather than show an
        incomplete figure, it shows none.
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
        <Link href="/dashboard/reports" prefetch={false} className="rounded-xl border border-evergreen-900/20 px-4 py-2.5 text-sm font-semibold text-evergreen-900 hover:bg-evergreen-50">
          Results &amp; reports
        </Link>
        <Link href="/dashboard" prefetch={false} className="rounded-xl border border-evergreen-900/20 px-4 py-2.5 text-sm font-semibold text-evergreen-900 hover:bg-evergreen-50">
          Workspace overview
        </Link>
      </div>
    </div>
  );
}
