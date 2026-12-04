/**
 * Accessible lightweight skeleton used by route-level `loading.tsx` files so
 * App Router segment transitions paint immediately while server data streams.
 */
export function RouteLoadingShell({
  label = "Loading workspace",
  metrics = 4,
  rows = 6,
  standalone = false,
}: {
  label?: string;
  metrics?: number;
  rows?: number;
  standalone?: boolean;
}) {
  const inner = (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
      className="animate-pulse space-y-6"
    >
      <span className="sr-only">{label}…</span>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-evergreen-900/10 pb-5">
        <div className="space-y-2.5">
          <div className="h-3.5 w-48 rounded bg-evergreen-900/10" />
          <div className="h-8 w-72 max-w-full rounded-lg bg-evergreen-900/15" />
          <div className="h-4 w-96 max-w-full rounded bg-evergreen-900/10" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-lg bg-evergreen-900/10" />
          <div className="h-9 w-28 rounded-lg bg-evergreen-900/15" />
        </div>
      </div>

      {metrics > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: metrics }).map((_, idx) => (
            <div key={idx} className="rounded-xl border border-evergreen-900/10 bg-white p-4">
              <div className="h-3 w-24 rounded bg-evergreen-900/10" />
              <div className="mt-3 h-7 w-16 rounded bg-evergreen-900/15" />
            </div>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-evergreen-900/10 bg-white">
        <div className="h-11 border-b border-evergreen-900/10 bg-evergreen-900/[0.03]" />
        <div className="divide-y divide-evergreen-900/10">
          {Array.from({ length: rows }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="space-y-2">
                <div className="h-4 w-56 max-w-full rounded bg-evergreen-900/12" />
                <div className="h-3 w-36 rounded bg-evergreen-900/8" />
              </div>
              <div className="h-6 w-20 rounded-full bg-evergreen-900/10" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  if (standalone) {
    return (
      <main className="min-h-screen bg-cream px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-4xl">{inner}</div>
      </main>
    );
  }
  return inner;
}
