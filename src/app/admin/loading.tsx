/** Platform console route boundary — crisp obsidian/slate skeleton matching the SaaS shell. */
export default function AdminLoading() {
  return (
    <div role="status" aria-live="polite" aria-label="Loading administration console" className="space-y-6 animate-pulse">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-5">
        <div className="space-y-2">
          <div className="h-3 w-36 rounded-full bg-slate-200/90" />
          <div className="h-8 w-64 rounded-xl bg-slate-200/90" />
          <div className="h-3.5 w-80 max-w-full rounded-full bg-slate-200/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-28 rounded-xl bg-slate-200/80" />
          <div className="h-9 w-36 rounded-xl bg-slate-300/70" />
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-slate-900/[0.06] bg-white p-5">
            <div className="flex items-center justify-between">
              <div className="h-3 w-24 rounded-full bg-slate-200/80" />
              <div className="h-8 w-8 rounded-xl bg-slate-100" />
            </div>
            <div className="mt-4 h-7 w-20 rounded-lg bg-slate-200/90" />
            <div className="mt-2 h-2.5 w-32 rounded-full bg-slate-100" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-900/[0.06] bg-white p-5">
        <div className="h-4 w-48 rounded-full bg-slate-200/80" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-10 w-full rounded-xl bg-slate-100/90" />
          ))}
        </div>
      </div>
    </div>
  );
}
