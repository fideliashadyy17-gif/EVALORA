"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

export default function StudentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Student portal error:", error);
  }, [error]);

  return (
    <main className="student-hub flex min-h-screen items-center justify-center px-4 py-16">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-evergreen-900/12 bg-white shadow-lg">
        <div className="h-1 bg-gradient-to-r from-evergreen-700 via-gold-500 to-evergreen-900" />
        <div className="p-7">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Temporary delay
          </div>
          <h1 className="mt-2 font-display text-2xl font-semibold text-evergreen-950">
            We couldn&apos;t load your portal right now
          </h1>
          <p className="mt-2 text-sm text-ink-soft">
            Any saved examination answers and timers are safe. Retry this page or enter an examination code directly.
          </p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex items-center gap-2 rounded-xl bg-evergreen-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-evergreen-900"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Try again
            </button>
            <Link
              href="/exam-access"
              className="rounded-xl border border-evergreen-900/20 px-4 py-2.5 text-xs font-semibold text-evergreen-900 hover:bg-evergreen-50"
            >
              Enter exam code
            </Link>
            <Link
              href="/join"
              className="rounded-xl border border-evergreen-900/20 px-4 py-2.5 text-xs font-semibold text-evergreen-900 hover:bg-evergreen-50"
            >
              Join live activity
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
