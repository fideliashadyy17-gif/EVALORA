import { QuestionEditorHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Question editor — authoring harness" };

export default function Page() {
  return (
    <main className="mx-auto max-w-4xl space-y-4 p-6">
      <h1 className="font-display text-xl font-semibold text-evergreen-950">Question editor</h1>
      <QuestionEditorHarness />
    </main>
  );
}
