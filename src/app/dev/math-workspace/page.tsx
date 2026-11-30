import { MathWorkspaceEditorHarness, MathWorkspacePrimaryHarness, MathWorkspaceSecondaryHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Mathematical composition sheet — verification harness" };

/**
 * The three surfaces a browser check needs, on one page: the Primary sheet,
 * the Secondary sheet, and the teacher's authoring panel. Each is the shipping
 * component — only the persistence boundary is replaced by a JSON attribute.
 */
export default function Page() {
  return (
    <div className="space-y-6 p-4">
      <section data-harness-section="primary">
        <h1 className="mb-2 text-lg font-semibold">Candidate — Primary (Solution / Operation)</h1>
        <MathWorkspacePrimaryHarness />
      </section>
      <section data-harness-section="secondary">
        <h1 className="mb-2 text-lg font-semibold">Candidate — Secondary (Solution rédigée)</h1>
        <MathWorkspaceSecondaryHarness />
      </section>
      <section data-harness-section="authoring">
        <h1 className="mb-2 text-lg font-semibold">Teacher — authoring panel</h1>
        <MathWorkspaceEditorHarness />
      </section>
    </div>
  );
}
