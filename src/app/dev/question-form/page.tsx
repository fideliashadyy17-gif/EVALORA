import { QuestionFormHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Question form — authoring harness" };

export default function Page() {
  return <QuestionFormHarness />;
}
