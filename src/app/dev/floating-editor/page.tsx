import { FloatingEditorHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Floating editor — verification harness" };

export default function Page() {
  return <FloatingEditorHarness />;
}
