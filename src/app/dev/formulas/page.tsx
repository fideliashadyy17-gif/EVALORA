import { FormulaLibraryHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Formula library — authoring harness" };

export default function Page() {
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-6">
      <h1 className="font-display text-xl font-semibold text-evergreen-950">Formula Library</h1>
      <FormulaLibraryHarness />
    </main>
  );
}
