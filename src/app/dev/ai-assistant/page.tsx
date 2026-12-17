import { AssistantHarness } from "./harness-client";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Assistant workspace — harness" };

/**
 * Assistant UI verification surface — mounts the REAL assistant components
 * with representative props so a headless browser can screenshot the welcome
 * screen, quick-action cards, conversation view, composer and states (see
 * `scripts/screenshot-assistant-ui-v2.mjs`). Unreachable unless the deployment
 * opts in with `EVALORA_DEV_HARNESS=1` (see ../layout.tsx).
 *
 *   /dev/ai-assistant                → organization workspace, full permissions
 *   /dev/ai-assistant?state=limited   → restricted permissions (role-adapted cards)
 *   /dev/ai-assistant?surface=saas    → SaaS Super Admin console assistant
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; surface?: string }>;
}) {
  const sp = await searchParams;
  return (
    <AssistantHarness limited={sp.state === "limited"} surface={sp.surface === "saas" ? "saas" : "org"} />
  );
}
