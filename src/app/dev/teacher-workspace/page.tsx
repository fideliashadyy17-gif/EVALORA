import { TeacherWorkspaceEmptyHarness, TeacherWorkspaceHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Teacher workspace — harness" };

/**
 * Two states, switchable by query string so one route covers both:
 *   /dev/teacher-workspace           → a teacher with work waiting
 *   /dev/teacher-workspace?state=empty → a teacher with nothing waiting
 * The empty state is the one that used to say nothing at all, so it is worth
 * rendering rather than assuming.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const sp = await searchParams;
  return sp.state === "empty" ? <TeacherWorkspaceEmptyHarness /> : <TeacherWorkspaceHarness />;
}
