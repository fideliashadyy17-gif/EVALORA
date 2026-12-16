/**
 * EVALORA AI CORE — the AI provider registry.
 *
 * Arena AI (https://api.arena.ai) is the single AI provider EVALORA talks to.
 * The table describes what it actually costs and what it actually allows, so
 * the answer to "will this spend money?" is a value in code rather than a hope.
 *
 * History: this registry used to describe Gemini as the single supported
 * provider, with OpenAI / Anthropic / Arena listed only to be refused. Gemini
 * was removed on 2026-12-16 (see the arena/00791be5 migration): every model
 * request EVALORA makes — the dashboard
 * assistant, the AI agent, exam generation, marking suggestions, exam hints —
 * now goes to Arena AI and nowhere else. The paid-approval machinery stays
 * (see `approved`), because "one provider" must not mean "unbounded spend".
 *
 * Three rules govern this file:
 *
 *   1. `free: true` means a permanent, documented free tier — not a trial, not
 *      promotional credit, not an introductory allowance. Arena bills every
 *      request to the workspace balance, so it is `free: false`, honestly.
 *   2. Limits are recorded because they are operational, not decorative: the
 *      circuit breaker and the quota detector read these numbers to decide when
 *      to stop calling a provider rather than keep hammering a 429.
 *   3. Presence of a key is not by itself permission to use it — with exactly
 *      one deliberate exception: `approved`, below.
 *
 * Sources are recorded per provider so a future reader can re-verify rather
 * than trust this comment.
 */

export type ProviderId = "arena";

/** How a provider is spoken to. Determines which adapter handles it. */
export type WireFormat = "openai";

export interface ProviderLimits {
  /** Requests per minute, or null when the provider publishes none. */
  rpm: number | null;
  /** Tokens per minute, or null. */
  tpm: number | null;
  /** Requests per day, or null. */
  rpd: number | null;
  /** Context window in tokens, or null. */
  contextTokens: number | null;
}

export interface ProviderSpec {
  id: ProviderId;
  label: string;
  wire: WireFormat;
  /**
   * True only for a permanent documented free tier. A paid trial is false:
   * "free for 30 days" is a bill with a delay.
   */
  free: boolean;
  /** Free-tier limits, when the provider publishes them. */
  limits: ProviderLimits | null;
  /**
   * Whether the free tier permits commercial use. A provider that forbids it is
   * unusable by a school platform regardless of price.
   */
  commercialUseOnFreeTier: boolean;
  /**
   * Whether free-tier traffic may be used to improve the provider's models.
   * Recorded because it decides what data EVALORA may send: student work must
   * not go to a provider that reserves training rights without a legal basis.
   */
  trainsOnFreeTier: boolean;
  /**
   * Whether this provider has been *explicitly authorized* to receive
   * confidential student data.
   *
   * Deliberately separate from `trainsOnFreeTier`. Absence of a training
   * reservation is not the same thing as permission to process a child's
   * records: a data-processing agreement, a verified zero-retention setting and
   * the school's own requirements all have to hold. Only a provider whose
   * operator has confirmed those is true here, and the rest fail closed.
   *
   * This defaults to false everywhere for a reason. Before it was explicit, the
   * rule was "allowed unless the provider trains", which meant that the moment
   * a second provider was configured, every student-data request would have
   * been routed to it on the strength of a policy page nobody had read. A
   * default that grants access is the wrong shape for children's data.
   *
   * An operator may additionally attest per environment with
   * `AI_CORE_ARENA_STUDENT_DATA=1`; the manager requires BOTH this record and
   * that attestation before student data is sent anywhere.
   */
  studentDataAuthorized: boolean;
  /**
   * Whether this provider is EVALORA's deliberately integrated, approved AI
   * backend — the one whose presence in the environment is itself the
   * administrator's decision to use it.
   *
   * Every other paid provider still requires `AI_CORE_ALLOW_PAID=1`. The
   * difference is deliberate and narrow: Arena AI is the only AI backend this
   * product ships, it was integrated on purpose, and there is no free tier that
   * a misconfiguration could silently prefer or fall back from. Installing its
   * key IS the spending approval. `approved` exists so that rule is a value in
   * code that a test can hold to, not a sentence in a comment.
   */
  approved: boolean;
  /** Environment variables consulted, in order. First non-empty wins. */
  keys: string[];
  /** Default model per purpose. */
  models: { planner: string; generator: string };
  /**
   * Additional models to try when the provider says the *model* is busy.
   *
   * Some providers pool capacity per model rather than per account, and a busy
   * model's pool can be saturated while the credential itself is perfectly
   * healthy. That is not a reason to fail a request that a different model on
   * the same provider would answer, and it is certainly not a reason to hand
   * the request to a provider further down the chain that may be worse.
   *
   * Used only for capacity failures (`rate_limited`). A wrong model id, a bad
   * key or a malformed request is a fact about this call and moves on
   * immediately — trying other model ids would only disguise it.
   */
  fallbackModels?: string[];
  /** Where the claim can be re-checked. */
  source: string;
  /** Anything an operator must know before enabling it. */
  note?: string;
}

/**
 * The registry.
 *
 * Arena AI is the single supported AI provider. Every other vendor has been
 * removed rather than merely disabled: a table that still routes to them is a
 * fallback waiting to happen, and the mission of this registry is that no
 * request leaves EVALORA for any model host but api.arena.ai.
 *
 * Arena speaks the OpenAI Chat Completions wire format
 * (https://platform.arena.ai/docs/api). Authentication is
 * `Authorization: Bearer <key>`; requests must bound their output tokens or the
 * gateway answers 422 `billing_unbounded_request`; a 429 carries `Retry-After`.
 * Errors arrive as `{ "error": { "code", "message", "type", "trace_id" } }`.
 */
export const PROVIDERS: Record<ProviderId, ProviderSpec> = {
  arena: {
    id: "arena",
    label: "Arena AI",
    wire: "openai",
    free: false,
    // Arena publishes per-workspace limits (request rate and input tokens per
    // minute) on the Usage page rather than as global constants, so there is
    // nothing honest to put here. The circuit breaker and the Retry-After
    // header are what actually stop a runaway loop.
    limits: { rpm: null, tpm: null, rpd: null, contextTokens: null },
    commercialUseOnFreeTier: true,
    trainsOnFreeTier: false,
    studentDataAuthorized: false,
    approved: true,
    keys: ["AI_CORE_ARENA_API_KEY", "ARENA_API_KEY"],
    // `arena-auto` is the model every key can call: it routes to a model chosen
    // for the task and answers `"model": "arena-router"`. A direct model id from
    // GET /v1/models can be pinned with `AI_CORE_ARENA_MODEL`, which replaces
    // this list outright — a model retirement or a routing preference is a
    // dashboard edit rather than a commit.
    models: { planner: "arena-auto", generator: "arena-auto" },
    source: "https://platform.arena.ai/docs/api",
    note:
      "The only AI provider EVALORA supports. Every request is charged to the workspace balance (https://platform.arena.ai/docs/api), and Arena does not fall back to another model when a request fails. " +
      "Identifiable student data is only sent when the operator attests zero-retention processing in this environment (AI_CORE_ARENA_STUDENT_DATA=1); without it those requests stay on EVALORA's deterministic engine.",
  },
};

export const PROVIDER_LIST: ProviderSpec[] = Object.values(PROVIDERS);

/** Where each wire format sends its requests. */
export const WIRE_ENDPOINTS: Record<WireFormat, string> = {
  openai: "https://api.arena.ai/v1/chat/completions",
};

/**
 * Endpoints per provider. Kept as a table rather than a constant so a
 * self-hosted or future entry can carry its own host without touching the wire
 * format.
 */
export const PROVIDER_ENDPOINTS: Record<ProviderId, string> = {
  arena: "https://api.arena.ai/v1/chat/completions",
};

/**
 * The model id a 404 body asked us to use instead, if it named one.
 *
 * Providers retire model ids and some answer 404 with a message that names the
 * replacement. That sentence is a free, exact instruction for repairing the
 * deployment — throwing it away and showing a bare 404 is what turns a
 * five-minute fix into a hunt. We read it at request time so a retirement that
 * happens after this commit still reports its own remedy in the error, rather
 * than silently looking like an outage.
 */
export function suggestedModelFrom(body: string): string | null {
  if (!body) return null;
  const match = /use\s+models\/([A-Za-z0-9._-]+)/i.exec(body);
  return match ? match[1] : null;
}

export const isProviderId = (value: string): value is ProviderId =>
  Object.prototype.hasOwnProperty.call(PROVIDERS, value);

/**
 * The providers that may be called with no money at risk: free tier, and
 * commercial use permitted on that tier.
 *
 * Arena is not among them — it bills per request — so this list is empty on
 * purpose. What lets EVALORA use Arena is `approved` on its spec, not a
 * pretense that the calls are free.
 */
export const FREE_PROVIDERS: ProviderId[] = PROVIDER_LIST
  .filter((p) => p.free && p.commercialUseOnFreeTier)
  .map((p) => p.id);
