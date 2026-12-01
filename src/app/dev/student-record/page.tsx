import { StudentRecordHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "student-record — harness" };

/** The shipping component with synthetic props, so a browser suite can measure it. */
export default function Page() {
  return <StudentRecordHarness />;
}
