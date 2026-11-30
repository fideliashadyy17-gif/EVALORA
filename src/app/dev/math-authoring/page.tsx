import { MathEditorHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Mathematical editor — authoring harness" };

export default function Page() {
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-6">
      <h1 className="font-display text-xl font-semibold text-evergreen-950">Mathematical editor</h1>
      <p className="text-sm text-ink-soft">
        The shared visual editor used by the question editor, the Formula Library and the examination
        formula sheet.
      </p>
      <MathEditorHarness />
    </main>
  );
}
