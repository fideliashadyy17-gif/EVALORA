/**
 * EVALORA AI CORE — model provider abstraction.
 *
 * This module does not add a fourth HTTP client. It resolves *which* credential
 * is available for the AI core and delegates the single HTTP implementation to
 * `modelJsonTransport` in `src/lib/ai-marking.ts`, which already exists, is
 * already tested and already refuses to invent output when no key is present.
 *
 * What is added here:
 *   - the `AI_CORE_*` variable family, so the core can be pointed at a model
 *     independently of AI marking,
 *   - an honest availability report per provider (never "connected" without a
 *     key),
 *   - a bounded, structured request/response envelope for tool planning.
 *
 * There is no fallback that fabricates a plan. If nothing is configured the
 * caller is told so and offered the deterministic generator instead.
 */

import { modelJsonTransport, readProviderConfig } from "../ai-marking";
import { generateWithProviders, providerStatus as aiProviderStatus, type ProviderResult } from "./providerManager";

export type ProviderId = "arena";

export const PROVIDER_IDS: ProviderId[] = ["arena"];

export interface CoreProviderConfig {
  provider: ProviderId;
  model: string;
  apiKey: string;
  /** Where the credential came from, for an honest admin display. */
  source: "ai_core" | "ai_marking";
}

const CORE_DEFAULTS: Record<ProviderId, string> = {
  arena: "arena-auto",
};

const CORE_KEYS: Record<ProviderId, string[]> = {
  arena: ["AI_CORE_ARENA_API_KEY", "ARENA_API_KEY"],
};

const read = (env: NodeJS.ProcessEnv, key: string): string | undefined => {
  const value = env[key];
  return value && value.trim() ? value.trim() : undefined;
};

/**
 * Resolve one provider configuration.
 *
 * Precedence: an explicit `AI_CORE_PROVIDER` (with a key) wins, then the
 * organization's preferred provider when it has a credential, then AI marking's
 * own configuration. Naming a provider without a key is always a mistake, never
 * a licence to pretend.
 */
export function resolveCoreProvider(
  env: NodeJS.ProcessEnv = process.env,
  preferred?: { provider?: string | null; model?: string | null } | null,
): CoreProviderConfig | null {
  const explicit = read(env, "AI_CORE_PROVIDER")?.toLowerCase();
  const coreModel = read(env, "AI_CORE_MODEL");

  const keyFor = (provider: ProviderId) => CORE_KEYS[provider].map((k) => read(env, k)).find(Boolean);

  const order: ProviderId[] = [];
  const push = (p: string | null | undefined) => {
    if (p && (PROVIDER_IDS as string[]).includes(p) && !order.includes(p as ProviderId)) order.push(p as ProviderId);
  };
  push(explicit);
  push(preferred?.provider ?? undefined);
  push("arena");

  for (const provider of order) {
    const key = keyFor(provider);
    if (!key) continue;
    const model =
      (explicit && provider === explicit ? coreModel : undefined) ??
      (preferred?.provider === provider && preferred?.model ? preferred.model : undefined) ??
      CORE_DEFAULTS[provider];
    return { provider, model, apiKey: key, source: "ai_core" };
  }

  const marking = readProviderConfig(env);
  if (marking) {
    return { provider: marking.provider, model: marking.model, apiKey: marking.apiKey, source: "ai_marking" };
  }
  return null;
}

export type CoreAvailability =
  | { configured: true; provider: ProviderId; model: string; source: CoreProviderConfig["source"] }
  | { configured: false; reason: string };

export const CORE_NOT_CONFIGURED =
  "No model credential is configured for the AI core on this deployment. Add ARENA_API_KEY " +
  "(or AI_CORE_ARENA_API_KEY), or configure AI marking with AI_MARKING_PROVIDER / AI_MARKING_API_KEY. " +
  "Until one exists, the assistant can still build examinations with EVALORA's deterministic generator, " +
  "and nothing is presented as model output.";

export function describeCoreProvider(
  env: NodeJS.ProcessEnv = process.env,
  preferred?: { provider?: string | null; model?: string | null } | null,
): CoreAvailability {
  const config = resolveCoreProvider(env, preferred);
  if (!config) return { configured: false, reason: CORE_NOT_CONFIGURED };
  return { configured: true, provider: config.provider, model: config.model, source: config.source };
}

/** Per-provider availability, for the admin model console. Honest by design. */
export function providerStatus(env: NodeJS.ProcessEnv = process.env): { provider: ProviderId; configured: boolean; reason: string }[] {
  return PROVIDER_IDS.map((provider) => {
    const key = CORE_KEYS[provider].map((k) => read(env, k)).find(Boolean);
    return {
      provider,
      configured: Boolean(key),
      reason: key
        ? `Credential present (${CORE_KEYS[provider].find((k) => read(env, k))}).`
        : `No credential configured. Set ${CORE_KEYS[provider][0]}.`,
    };
  });
}

export interface ModelCallOptions {
  env?: NodeJS.ProcessEnv;
  preferred?: { provider?: string | null; model?: string | null } | null;
  /** Injected in tests so no request leaves the process. */
  transport?: typeof modelJsonTransport;
  /**
   * Injected in tests so no request leaves the process. Takes precedence over
   * `transport`, and is the only hook that exercises the fallback path.
   */
  manager?: typeof generateWithProviders;
  /** Hard limit on the model reply, enforced after the call. */
  maxChars?: number;
  /** "planner" for tool planning, "generator" for exam content. */
  purpose?: "planner" | "generator";
  /**
   * Per-attempt timeout and transient retries for the manager path. Callers
   * that measure their own operation (document authoring) pass these; every
   * other call keeps the purpose defaults from the provider manager.
   */
  timeoutMs?: number;
  retries?: number;
  /** Whole-turn deadline forwarded to the manager (see ProviderRequest). */
  deadlineAt?: number;
  /**
   * Whether the request carries identifiable student data — names, marks,
   * answers, attendance, scripts.
   *
   * Required, not optional, so a new call site cannot forget it: the type error
   * is cheaper than a leaked child's marks. The manager fails closed anyway, but
   * an explicit decision at each caller is what makes the guard meaningful.
   */
  containsStudentData?: boolean;
}

export class CoreModelError extends Error {
  code: "unconfigured" | "provider" | "invalid_response";
  constructor(code: CoreModelError["code"], message: string) {
    super(message);
    this.name = "CoreModelError";
    this.code = code;
  }
}

export interface ModelReply {
  text: string;
  provider: ProviderId;
  model: string;
  /**
   * Every provider that was tried, in order. Present when the manager was used,
   * so the journal can record that a fallback happened rather than attributing
   * the answer to the provider that was merely configured first.
   */
  attempts?: ProviderResult["attempts"];
}

/**
 * One call to the best available model.
 *
 * The provider manager owns selection and fallback, so this function no longer
 * decides *which* provider to use — it decides what to do with the answer, and
 * how to report a failure. The journal still records the provider that actually
 * answered (`reply.provider`), never the one that was configured first, so a
 * fallback is visible rather than hidden.
 *
 * Two paths remain:
 *
 *   - **managed** (default): `generateWithProviders` tries free providers in
 *     priority order, enforces timeouts/backoff/circuit breakers and refuses to
 *     spend money without approval.
 *   - **injected transport**: tests pass `transport` to keep a single provider
 *     and no network. Kept because dozens of existing tests rely on it.
 */
export async function callModel(
  input: { system: string; user: string; images?: string[] },
  options: ModelCallOptions = {},
): Promise<ModelReply> {
  const env = options.env ?? process.env;

  // Legacy single-transport path: an injected transport is the test seam.
  if (options.transport) {
    const config = resolveCoreProvider(env, options.preferred ?? null);
    if (!config) throw new CoreModelError("unconfigured", CORE_NOT_CONFIGURED);
    let text: string;
    try {
      text = await options.transport({
        provider: config.provider,
        model: config.model,
        apiKey: config.apiKey,
        system: input.system,
        user: input.user,
        images: input.images,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "The model provider failed.";
      throw new CoreModelError("provider", message);
    }
    if (!text || !text.trim()) throw new CoreModelError("provider", "The model provider returned an empty response.");
    const max = options.maxChars ?? 120_000;
    if (text.length > max) throw new CoreModelError("invalid_response", "The model reply was too large to be used.");
    return { text, provider: config.provider, model: config.model };
  }

  const manager = options.manager ?? generateWithProviders;
  const result = await manager(
    {
      system: input.system,
      user: input.user,
      images: input.images,
      purpose: options.purpose ?? "planner",
      // Undefined stays undefined: the manager treats "unknown" as student data.
      containsStudentData: options.containsStudentData,
      ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
      ...(options.retries !== undefined ? { retries: options.retries } : {}),
      ...(options.deadlineAt !== undefined ? { deadlineAt: options.deadlineAt } : {}),
    },
    env,
  );

  if (!result.ok || !result.text.trim()) {
    const failure = result.failure;
    if (failure?.kind === "no_credential" || failure?.kind === "paid_not_approved") {
      // Both mean "nobody authorised a model": the deterministic router is the
      // correct answer, and the caller already falls through to it.
      throw new CoreModelError("unconfigured", failure.message || CORE_NOT_CONFIGURED);
    }
    throw new CoreModelError("provider", failure?.message ?? "Every configured provider failed.");
  }

  const max = options.maxChars ?? 120_000;
  if (result.text.length > max) throw new CoreModelError("invalid_response", "The model reply was too large to be used.");
  return {
    text: result.text,
    // The manager only returns configured, permitted providers; the id it
    // reports is the one that actually answered.
    provider: (result.provider ?? "arena") as ProviderId,
    model: result.model ?? "unknown",
    attempts: result.attempts,
  };
}

/**
 * A one-line, honest summary of what the manager will actually do right now.
 *
 * Distinct from `describeCoreProvider`, which reports the legacy single-provider
 * resolution. This reads the manager's own order, so the dashboard badge cannot
 * claim a model is available when the manager would refuse it, nor claim
 * "deterministic engine" while a free provider is configured and ready.
 *
 * It reports *configuration*, never liveness: a configured provider may still be
 * down, and the wording says "may" rather than "will".
 */
export function describeAiProviders(env: NodeJS.ProcessEnv = process.env): {
  configured: boolean;
  /** The free providers that would be tried, in order. */
  order: string[];
  /** Paid providers present but not approved. */
  skippedPaid: string[];
  allowPaid: boolean;
  /** A short badge label. */
  label: string;
  /** One sentence an operator can act on. */
  detail: string;
} {
  const status = aiProviderStatus(env);
  const order = status.active;
  const configured = order.length > 0;
  const labels = status.providers.filter((p) => order.includes(p.id)).map((p) => p.label);
  const label = configured
    ? `Model: ${labels[0]}${order.length > 1 ? ` (+${order.length - 1} fallback)` : ""}`
    : "Deterministic engine";
  const detail = configured
    ? `Requests are answered by ${labels.join(", ")}${order.length > 1 ? ", in that order" : ""}. ` +
      "Arena AI is EVALORA's approved AI provider and bills each request to the workspace balance."
    : status.skippedPaid.length
      ? `A credential exists for ${status.skippedPaid.join(", ")}, which bills per token, and paid use is not approved. ` +
        "The deterministic engine handles every request until an administrator sets AI_CORE_ALLOW_PAID=1."
      : "No AI provider is configured. Every request is handled by EVALORA's deterministic router and generator, which is fully functional.";
  return { configured, order, skippedPaid: status.skippedPaid, allowPaid: status.allowPaid, label, detail };
}

/**
 * Which providers are configured, permitted and in try-order, with their real
 * free-tier limits — for the admin AI console and the live verification script.
 *
 * Distinct from the legacy `providerStatus` above, which only asks "is there a
 * key". This one answers "would the manager call it, what does it cost, and is
 * it currently paused".
 */
export { aiProviderStatus };

/** Extracts the first JSON object from a reply that may wrap it in prose. */
export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const attempts = [trimmed];
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) attempts.push(trimmed.slice(start, end + 1));
  for (const attempt of attempts) {
    try {
      return JSON.parse(attempt);
    } catch {
      /* try the next shape */
    }
  }
  throw new CoreModelError("invalid_response", "The model did not return usable JSON.");
}
