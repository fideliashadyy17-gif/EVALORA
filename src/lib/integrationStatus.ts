import { describeAiMarking } from "@/lib/ai-marking";
import { enabledSsoProviders } from "@/lib/sso";
import { runtimeEnv } from "@/lib/runtimeEnv";

/**
 * What this deployment has, stated once, in one place.
 *
 * The failure this prevents is a page that implies a capability it does not
 * have: a "notifications sent" tile when no provider exists, an SSO button for a
 * provider with no credentials. Every entry says either what is configured, or
 * what is missing and what that means — and nothing here asks anyone to buy
 * anything, because the point is to describe the deployment, not to sell one.
 */

export type IntegrationState = "configured" | "absent" | "built_in";

export interface Integration {
  key: string;
  label: string;
  state: IntegrationState;
  /** What works today, in concrete terms. */
  detail: string;
}

export function integrationStatus(env: NodeJS.ProcessEnv = runtimeEnv()): Integration[] {
  const ai = describeAiMarking(env);
  const sso = enabledSsoProviders(env);
  const livekit =
    Boolean(env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET && env.NEXT_PUBLIC_LIVEKIT_URL);

  return [
    {
      key: "in_app_notifications",
      label: "In-app notifications",
      state: "built_in",
      detail: "Delivered inside the platform with no external provider and no paid key.",
    },
    {
      key: "email_delivery",
      label: "Email delivery",
      state: "absent",
      detail:
        "No email provider is wired in. A template marked email-only delivers nothing, and the platform reports that instead of pretending it sent.",
    },
    {
      key: "ai_phrasing",
      label: "AI-assisted phrasing",
      state: ai.configured ? "configured" : "absent",
      detail: ai.configured
        ? `${ai.provider} (${ai.model}) is configured; it is used only to re-word computed findings, always labelled in the interface.`
        : "No model credential is configured. Every figure and plan still works; only the optional wording is missing.",
    },
    {
      key: "ai_marking",
      label: "AI-assisted marking suggestions",
      state: ai.configured ? "configured" : "absent",
      detail: ai.configured
        ? "Suggestions are proposals only; a human accepts or rejects each one and acceptance is audited."
        : "Unavailable without a model credential. Marking itself is unchanged.",
    },
    {
      key: "live_proctoring",
      label: "Live video proctoring",
      state: livekit ? "configured" : "absent",
      detail: livekit
        ? "LiveKit is configured. Core incident logging and review work whether or not a room is open."
        : "No LiveKit credentials. Incident logging, review and retention policies still work; only live rooms are unavailable.",
    },
    {
      key: "sso",
      label: "Single sign-on",
      state: sso.length > 0 ? "configured" : "absent",
      detail:
        sso.length > 0
          ? `Configured for: ${sso.map((provider) => provider.label).join(", ")}. Providers without credentials are not offered.`
          : "No SSO provider is configured, and no provider is advertised. Password sign-in is unaffected.",
    },
  ];
}
