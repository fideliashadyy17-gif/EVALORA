import { RouteLoadingShell } from "@/components/RouteLoadingShell";

export default function Loading() {
  return <RouteLoadingShell label="Loading candidate examination result" metrics={3} rows={5} standalone />;
}
