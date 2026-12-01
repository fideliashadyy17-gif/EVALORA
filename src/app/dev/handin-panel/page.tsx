import { HandinPanelHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "handin-panel — harness" };

/** The shipping hand-in panel with synthetic props, so a browser suite can drive it. */
export default function Page() {
  return <HandinPanelHarness />;
}
