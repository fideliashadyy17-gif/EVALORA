import { ExamBrowserEmptyHarness, ExamBrowserHarness } from "./harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Examination browser — harness" };

/**
 * Two states, switchable by query string so one route covers both:
 *   /dev/exam-browser            → the browser with realistic data
 *   /dev/exam-browser?state=empty → the empty state
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const sp = await searchParams;
  return sp.state === "empty" ? <ExamBrowserEmptyHarness /> : <ExamBrowserHarness />;
}
