import { DashboardSkeleton } from "@/components/dashboard/InternalNav";

export default function Loading() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <DashboardSkeleton variant="detail" label="Loading student result" />
    </main>
  );
}
