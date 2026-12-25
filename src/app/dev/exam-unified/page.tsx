import { UnifiedHarnessClient } from "./unified-client";

export const metadata = { title: "Unified Examination & Admin Paper Harness" };
export const dynamic = "force-dynamic";

export default function DevExamUnified() {
  return <UnifiedHarnessClient />;
}
