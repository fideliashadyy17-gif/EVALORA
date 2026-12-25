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
 *   /dev/ai-assistant?live=1          → empty conversation wired to the demo turn
 *                                       server (EVALORA_DEV_HARNESS_LIVE_URL): the
 *                                       real pipeline and the genuine model
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; surface?: string; live?: string; scope?: string }>;
}) {
  const sp = await searchParams;
  const live = sp.live === "1" && Boolean(process.env.EVALORA_DEV_HARNESS_LIVE_URL);
  const scope = typeof sp.scope === "string" && /^[a-zA-Z0-9._:-]{1,80}$/.test(sp.scope) ? sp.scope : undefined;
  return (
    <AssistantHarness
      limited={sp.state === "limited"}
      surface={sp.surface === "saas" ? "saas" : "org"}
      live={live}
      scopeKey={scope}
    />
  );
}
