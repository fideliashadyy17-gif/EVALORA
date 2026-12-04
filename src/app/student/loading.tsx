/** Student & Guardian portal route boundary skeleton. */
export default function StudentLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading student portal"
      className="student-hub min-h-screen px-4 py-6 sm:px-6 sm:py-8"
    >
      <div className="mx-auto max-w-5xl space-y-6 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-9 w-36 rounded-xl bg-evergreen-900/10" />
          <div className="flex gap-2">
            <div className="h-9 w-24 rounded-xl bg-evergreen-900/10" />
            <div className="h-9 w-28 rounded-xl bg-evergreen-900/10" />
          </div>
        </div>
        <div className="h-44 rounded-[1.5rem] bg-evergreen-900/15" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl border border-evergreen-900/[0.06] bg-white p-4" />
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-32 rounded-2xl border border-evergreen-900/[0.06] bg-white p-5" />
          ))}
        </div>
      </div>
    </div>
  );
}
