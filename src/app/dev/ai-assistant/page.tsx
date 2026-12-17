import { AssistantHarness } from "./harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Assistant workspace — harness" };

/**
 * Assistant UI verification surface — mounts the REAL AssistantClient with
 * representative props so a headless browser can screenshot the welcome screen,
 * quick-action cards, conversation view, composer and states (see
 * `scripts/screenshot-assistant-ui.mjs`). Unreachable unless the deployment
 * opts in with `EVALORA_DEV_HARNESS=1` (see ../layout.tsx).
 *
 *   /dev/ai-assistant              → full permissions, seeded conversations
 *   /dev/ai-assistant?state=limited → restricted permissions (role-adapted cards)
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const sp = await searchParams;
  return <AssistantHarness limited={sp.state === "limited"} />;
}
