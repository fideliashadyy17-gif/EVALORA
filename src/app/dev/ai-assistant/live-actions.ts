"use server";

import type { AssistantTurn, approveAssistantAction, runAssistant } from "@/app/dashboard/ai/actions";

/**
 * Live mode of the assistant harness (/dev/ai-assistant?live=1). The shipping
 * AssistantClient calls these instead of runAssistant/approveAssistantAction,
 * and they forward to the demo turn server
 * (`node scripts/e2e-assistant-documents.mjs --serve`): the real decoder,
 * planner, engine and provider manager (the genuine Arena model) over PGlite.
 *
 * Two independent gates, both required: EVALORA_DEV_HARNESS=1 (the /dev gate)
 * and EVALORA_DEV_HARNESS_LIVE_URL pointing at a loopback port. Production
 * sets neither, so there these actions refuse before any network call.
 */
function liveUrl(): string {
  const url = process.env.EVALORA_DEV_HARNESS_LIVE_URL ?? "";
  if (process.env.EVALORA_DEV_HARNESS !== "1" || !/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(url)) {
    throw new Error("The live assistant harness is not enabled on this deployment.");
  }
  return url;
}

async function post<T>(route: string, body: unknown): Promise<T> {
  const response = await fetch(`${liveUrl()}${route}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`The demo turn server answered HTTP ${response.status}.`);
  return (await response.json()) as T;
}

export async function runLiveHarnessTurn(input: Parameters<typeof runAssistant>[0]): Promise<AssistantTurn> {
  return post<AssistantTurn>("/run", input);
}

export async function approveLiveHarnessAction(
  approvalId: Parameters<typeof approveAssistantAction>[0],
): Promise<{ ok: boolean; message?: string }> {
  return post<{ ok: boolean; message?: string }>("/approve", { approvalId });
}
