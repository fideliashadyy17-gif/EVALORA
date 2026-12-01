import { AiPhrasingHarness } from "../harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "ai-phrasing — harness" };

/**
 * The AI phrasing control with a computed plan beside it.
 *
 * The guarantee a browser can check is a render-time one: opening the page must
 * not call a model, and no generated sentence may appear where a computed plan
 * belongs. Both are properties of the markup, so they are measurable here without
 * a provider.
 */
export default function Page() {
  return <AiPhrasingHarness />;
}
