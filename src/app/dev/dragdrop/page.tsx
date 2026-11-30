import { DragDropEditorHarness, DragDropHarness, DragDropOrderHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Drag and drop — verification harness" };

/**
 * Three surfaces in one page so a browser check can compare them at the same
 * viewport: the candidate's zones layout, the candidate's ordering layout, and
 * the teacher's authoring panel.
 */
export default function Page() {
  return (
    <div className="space-y-6 p-4">
      <section data-harness-section="candidate-zones">
        <h1 className="mb-2 text-lg font-semibold">Candidate — place items in zones</h1>
        <DragDropHarness />
      </section>
      <section data-harness-section="candidate-order">
        <h1 className="mb-2 text-lg font-semibold">Candidate — arrange in order</h1>
        <DragDropOrderHarness />
      </section>
      <section data-harness-section="authoring">
        <h1 className="mb-2 text-lg font-semibold">Teacher — authoring panel</h1>
        <DragDropEditorHarness />
      </section>
    </div>
  );
}
