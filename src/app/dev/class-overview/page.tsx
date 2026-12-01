import { ClassOverviewHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "class-overview — harness" };

/** The shipping component with synthetic props, so a browser suite can measure it. */
export default function Page() {
  return <ClassOverviewHarness />;
}
