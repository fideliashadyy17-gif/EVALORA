import { GradingScriptCompleteHarness, GradingScriptHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Grading script — harness" };

/**
 * Two states of the shipping grading component:
 *   /dev/grading-script           → a script mid-queue, with the next link
 *   /dev/grading-script?state=done → the last script, nothing left owed
 * The second is the one a careless build renders as an empty page, so it is
 * rendered rather than assumed.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const sp = await searchParams;
  return sp.state === "done" ? <GradingScriptCompleteHarness /> : <GradingScriptHarness />;
}
