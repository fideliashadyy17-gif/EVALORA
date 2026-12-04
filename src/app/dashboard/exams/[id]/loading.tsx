/**
 * Immediate route-level loading shell for /dashboard/exams/[id].
 *
 * Keeps the persistent DashboardChrome interactive and lets Next.js prefetch
 * the segment boundary from /dashboard/exams so clicking "Manage" paints the
 * examination management structure right away without freezing on the listing.
 */
export default function ExamManagementLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading examination management workspace"
      className="animate-pulse space-y-6"
    >
      <span className="sr-only">Loading examination management workspace…</span>

      {/* PageTitle & action buttons skeleton */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-evergreen-900/10 pb-5">
        <div className="space-y-2.5">
          <div className="h-3.5 w-64 rounded bg-evergreen-900/10" />
          <div className="h-8 w-80 max-w-full rounded-lg bg-evergreen-900/15" />
          <div className="h-4 w-72 max-w-full rounded bg-evergreen-900/10" />
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="h-9 w-28 rounded-xl bg-evergreen-900/10" />
          <div className="h-9 w-28 rounded-xl bg-evergreen-900/10" />
          <div className="h-9 w-24 rounded-xl bg-evergreen-900/10" />
          <div className="h-9 w-24 rounded-xl bg-evergreen-900/10" />
        </div>
      </div>

      {/* 4 KPI StatCard skeletons */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border border-evergreen-900/10 bg-white p-5 shadow-xs">
            <div className="h-3.5 w-32 rounded bg-evergreen-900/10" />
            <div className="mt-3 h-7 w-16 rounded bg-evergreen-900/15" />
          </div>
        ))}
      </div>

      {/* Candidate access card skeleton */}
      <div className="rounded-2xl border border-evergreen-900/10 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-5 w-52 rounded bg-evergreen-900/15" />
            <div className="h-3.5 w-80 max-w-full rounded bg-evergreen-900/10" />
          </div>
          <div className="h-7 w-28 rounded-full bg-evergreen-900/10" />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="h-12 rounded-xl bg-cream" />
          <div className="h-12 rounded-xl bg-cream" />
        </div>
      </div>

      {/* Status & results controls skeletons */}
      <div className="rounded-2xl border border-evergreen-900/10 bg-white p-6 shadow-xs">
        <div className="h-5 w-64 rounded bg-evergreen-900/15" />
        <div className="mt-3 h-4 w-full max-w-2xl rounded bg-evergreen-900/10" />
        <div className="mt-4 flex flex-wrap gap-2">
          <div className="h-9 w-36 rounded-xl bg-evergreen-900/10" />
          <div className="h-9 w-32 rounded-xl bg-evergreen-900/10" />
          <div className="h-9 w-32 rounded-xl bg-evergreen-900/10" />
        </div>
      </div>

      {/* Candidates & attempts split grid skeleton */}
      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((col) => (
          <div key={col} className="rounded-2xl border border-evergreen-900/10 bg-white p-6 shadow-xs">
            <div className="h-5 w-40 rounded bg-evergreen-900/15" />
            <div className="mt-4 space-y-2.5">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="h-10 rounded-lg bg-cream/80" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
