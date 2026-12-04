import { RouteLoadingShell } from "@/components/RouteLoadingShell";

export default function Loading() {
  return <RouteLoadingShell label="Loading marking queue" metrics={3} rows={4} />;
}
