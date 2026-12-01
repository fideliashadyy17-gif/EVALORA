import { GradebookHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "gradebook — harness" };

/** The shipping component with synthetic props, so a browser suite can measure it. */
export default function Page() {
  return <GradebookHarness />;
}
