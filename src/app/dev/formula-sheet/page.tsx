import { FormulaSheetHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Formula sheet — authoring harness" };

export default function Page() {
  return (
    <main className="mx-auto max-w-4xl space-y-4 p-6">
      <h1 className="font-display text-xl font-semibold text-evergreen-950">Examination formula sheet</h1>
      <FormulaSheetHarness />
    </main>
  );
}
