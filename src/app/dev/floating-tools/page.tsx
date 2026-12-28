import { FloatingToolsHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Floating tools — verification harness" };

export default function Page() {
  return (
    <div className="p-4">
      <h1 className="mb-2 text-lg font-semibold">Movable exam tools</h1>
      <FloatingToolsHarness />
    </div>
  );
}
