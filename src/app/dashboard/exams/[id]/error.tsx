"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button, Card } from "@/components/ui";

export default function ExamManagementError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Exam management page error:", error);
  }, [error]);

  return (
    <Card className="mx-auto my-8 max-w-xl p-6">
      <p className="text-xs font-semibold uppercase tracking-wide text-red-700">
        Examination management
      </p>
      <h1 className="mt-1 font-display text-xl font-semibold text-evergreen-950">
        We couldn&apos;t load this examination
      </h1>
      <p className="mt-2 text-sm text-ink-soft">
        A temporary server or database error interrupted loading this examination&apos;s data. No
        examination records were changed.
      </p>
      {error?.digest && (
        <p className="mt-2 font-mono text-xs text-ink-soft">
          Reference: {error.digest}
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button type="button" onClick={() => reset()}>
          Try again
        </Button>
        <Link
          href="/dashboard/exams"
          className="text-sm font-semibold text-evergreen-800 underline-offset-2 hover:underline"
        >
          ← Back to examinations
        </Link>
      </div>
    </Card>
  );
}
