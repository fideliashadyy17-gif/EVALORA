/**
 * EVALORA AI CORE — free-tier provider registry.
 *
 * Every provider EVALORA can talk to, described by what it actually costs and
 * what it actually allows. The point of the table is to make the answer to
 * "will this spend money?" a value in code rather than a hope.
 *
 * Three rules govern this file:
 *
 *   1. `free: true` means a permanent, documented free tier — not a trial, not
 *      promotional credit, not an introductory allowance. Anything that expires
 *      or bills after a threshold is `free: false` and is refused by the router
 *      unless an administrator has explicitly approved paid spending.
 *   2. Limits are recorded because they are operational, not decorative: the
 *      circuit breaker and the quota detector read these numbers to decide when
 *      to stop calling a provider rather than keep hammering a 429.
 *   3. Presence of a key is not permission to use it. `paid` and `free` are
 *      separate facts, and the manager checks both.
 *
 * Sources are recorded per provider so a future reader can re-verify rather
 * than trust this comment.
 */

export type ProviderId =
  | "gemini"
  | "groq"
  | "openrouter"
  | "openai"
  | "anthropic"
  | "arena"
  | "ollama";

/** How a provider is spoken to. Determines which adapter handles it. */
export type WireFormat = "gemini" | "openai" | "anthropic";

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
   */
  studentDataAuthorized: boolean;
  /** Environment variables consulted, in order. First non-empty wins. */
  keys: string[];
  /** Default model per purpose. */
  models: { planner: string; generator: string };
  /**
   * Additional models to try when the provider says the *model* is busy.
   *
   * Some providers pool capacity per model rather than per account, and a free
   * model's pool can be saturated while the credential itself is perfectly
   * healthy. That is not a reason to fail a request that a different model on
   * the same provider would answer, and it is certainly not a reason to hand
   * the request to a provider further down the chain that may be worse.
   *
   * Used only for capacity failures (`rate_limited`). A wrong model id, a bad
   * key or a malformed request is a fact about this call and moves on
   * immediately — trying other model ids would only disguise it.
   *
   * Only meaningful together with `freeModelsOnly` here, where every listed
   * model has to be `:free` as well.
   */
  fallbackModels?: string[];
  /**
   * True when the provider is only ever usable through a zero-cost model.
   *
   * OpenRouter is the reason this exists. Its catalogue mixes free
   * (`:free`-suffixed, $0/M in and out) with paid models on the same key, so
   * "use OpenRouter" is ambiguous in a way "use Groq" is not: the same
   * credential can quietly start a bill. Rather than trust whoever edits the
   * model id to pick a cheap one, a provider marked here is *unusable* unless
   * every configured model id is a `:free` one, and the manager refuses the
   * whole provider otherwise — see `freeOnlyModelsSatisfied`.
   */
  freeModelsOnly?: boolean;
  /** Where the claim can be re-checked. */
  source: string;
  /** Anything an operator must know before enabling it. */
  note?: string;
}

/**
 * The registry.
 *
 * Ordered by preference for EVALORA's workload: structured JSON planning and
 * curriculum-aware generation, low volume, high value per call. Gemini and Groq
 * lead because both have permanent free tiers that permit commercial use.
 */
export const PROVIDERS: Record<ProviderId, ProviderSpec> = {
  gemini: {
    id: "gemini",
    label: "Google Gemini",
    wire: "gemini",
    free: true,
    limits: { rpm: 10, tpm: 250_000, rpd: 250, contextTokens: 1_000_000 },
    commercialUseOnFreeTier: true,
    trainsOnFreeTier: true,
    studentDataAuthorized: false,
    keys: ["AI_CORE_GEMINI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"],
    models: { planner: "gemini-3.8-flash", generator: "gemini-3.8-flash" },
    source: "https://ai.google.dev/gemini-api/docs/rate-limits",
    note:
      "Free tier is rate-limited and Google states free-tier prompts may be used to improve their products. Send demo or synthetic data; do not send identifiable student work on the free tier.",
  },
  groq: {
    id: "groq",
    label: "Groq",
    wire: "openai",
    free: true,
    // Groq publishes per-model sample limits; the console is authoritative.
    limits: { rpm: 30, tpm: 8_000, rpd: 1_000, contextTokens: 131_072 },
    commercialUseOnFreeTier: true,
    trainsOnFreeTier: false,
    // Blocked until an operator confirms zero-data-retention in Groq's Data
    // Controls. Groq's Services Agreement (§4.2) does forbid training on
    // inputs and outputs, and nothing is retained by default, but ZDR is a
    // console setting this code cannot read, and a data-processing agreement
    // is not something a repository can assert on a school's behalf.
    // Set AI_CORE_GROQ_STUDENT_DATA=1 once that has actually been done.
    studentDataAuthorized: false,
    keys: ["AI_CORE_GROQ_API_KEY", "GROQ_API_KEY"],
    // llama-3.3-70b-versatile was shut down for free and developer tiers on
    // 2026-08-16; naming it would have failed on the first request, exactly as
    // Gemini's retired model did. gpt-oss-120b is Groq's documented successor.
    models: { planner: "openai/gpt-oss-120b", generator: "openai/gpt-oss-120b" },
    source: "https://console.groq.com/docs/your-data",
    note:
      "No credit card, permanent free plan (~30 rpm, 1,000 rpd, 8,000 tpm per model). Groq's Services Agreement bars training on inputs and outputs on every tier, and inference data is not retained by default (up to 30-day troubleshooting logs), with self-serve zero data retention in Data Controls. Data is processed in the US under a DPA. Trainable data: no. Student data: still blocked pending verified ZDR — see studentDataAuthorized.",
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    wire: "openai",
    // The free tier is real but rationed: 20 requests/minute and 50/day
    // without purchased credits, 1,000/day once $10 has been bought at any
    // point. It is a genuine last resort, not a substitute for Gemini.
    free: true,
    limits: { rpm: 20, tpm: null, rpd: 50, contextTokens: 131_072 },
    commercialUseOnFreeTier: true,
    // OpenRouter routes to upstream providers whose free endpoints may train on
    // traffic, and the routing target varies between requests. There is no
    // single contractual answer to "does this train on our data?", so the
    // conservative answer is recorded and the registry never claims otherwise.
    trainsOnFreeTier: true,
    // Blocked outright. OpenRouter fans a request out to whichever upstream
    // provider it selects, which means the recipient of a student's marks can
    // vary between two identical calls. That is incompatible with naming a
    // processor in a data-processing agreement, so it is not a matter of
    // verifying a setting — there is no stable counterparty to verify.
    studentDataAuthorized: false,
    keys: ["AI_CORE_OPENROUTER_API_KEY", "OPENROUTER_API_KEY"],
    // Chosen from the catalogue the build itself printed, not from a blog post.
    // The first pin, `openai/gpt-oss-20b:free`, was rejected by OpenRouter with
    // "This model is unavailable for free. The paid version is available now" —
    // which is precisely the case the price check exists for: the id looked
    // right, ended in `:free`, and would have billed. Gemma 4 31B is a listed
    // text model with $0 in and $0 out at the time of writing, and the gate
    // re-checks that price on every build rather than trusting this comment.
    models: { planner: "google/gemma-4-31b-it:free", generator: "google/gemma-4-31b-it:free" },
    // The single-model pin was a single point of failure. Two production builds
    // in a row got the same answer from the same free pool:
    //
    //   google/gemma-4-31b-it:free is temporarily rate-limited upstream.
    //   Please retry shortly.
    //
    // Capacity here is pooled per model, not per key, so a busy Gemma says
    // nothing about whether this key works — and the third provider in the
    // chain should not be reported broken because one free pool is full. These
    // are the other listed text models from the catalogue the gate printed,
    // all `:free`, all checked against the published price before use.
    fallbackModels: ["nvidia/nemotron-3.5-lightning:free", "nvidia/nemotron-3-ultra-550b-a55b:free"],
    // The `:free` suffix is a promise about price, and this flag makes it a
    // precondition rather than a convention: if the pinned id ever loses its
    // `:free` tag, the provider stops being reachable instead of silently
    // spending credits.
    freeModelsOnly: true,
    source: "https://openrouter.ai/docs/api-reference/overview",
    note:
      "One OpenAI-compatible endpoint, many upstream providers, catalog changing weekly. Free models are the ':free' ones at $0/M; everything else on the same key bills per token. Free tier is 20 rpm and 50 requests/day without purchased credits. Data handling follows whichever upstream provider serves the request, so student data is never routed here.",
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    wire: "openai",
    free: false,
    limits: null,
    commercialUseOnFreeTier: true,
    trainsOnFreeTier: false,
    studentDataAuthorized: false,
    keys: ["AI_CORE_OPENAI_API_KEY", "OPENAI_API_KEY"],
    models: { planner: "gpt-4o-mini", generator: "gpt-4o-mini" },
    source: "https://openai.com/api/pricing/",
    note: "Billed per token. No permanent free tier. Requires explicit paid approval.",
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic",
    wire: "anthropic",
    free: false,
    limits: null,
    commercialUseOnFreeTier: true,
    trainsOnFreeTier: false,
    studentDataAuthorized: false,
    keys: ["AI_CORE_ANTHROPIC_API_KEY", "ANTHROPIC_API_KEY"],
    models: { planner: "claude-sonnet-4-5", generator: "claude-sonnet-4-5" },
    source: "https://www.anthropic.com/pricing",
    note: "Billed per token. No permanent free tier. Requires explicit paid approval.",
  },
  arena: {
    id: "arena",
    label: "Arena API",
    wire: "openai",
    free: false,
    limits: null,
    commercialUseOnFreeTier: false,
    trainsOnFreeTier: false,
    studentDataAuthorized: false,
    keys: ["AI_CORE_ARENA_API_KEY", "ARENA_API_KEY"],
    models: { planner: "coding-router-preview", generator: "coding-router-preview" },
    source: "https://platform.arena.ai/docs/api",
    note:
      "OpenAI/Anthropic-compatible gateway. Every request is charged to the workspace balance; no free tier is documented, and the router model is tuned for coding tools rather than school workloads. Left disabled: enabling it requires explicit paid approval.",
  },
  ollama: {
    id: "ollama",
    label: "Self-hosted (Ollama / OpenAI-compatible)",
    wire: "openai",
    free: true,
    limits: null,
    commercialUseOnFreeTier: true,
    trainsOnFreeTier: false,
    // The only provider that may hold student data without an external legal
    // question: it runs on infrastructure the school controls, so no third
    // party receives anything at all.
    studentDataAuthorized: true,
    keys: ["AI_CORE_LOCAL_API_KEY"],
    models: { planner: "llama3.1", generator: "llama3.1" },
    source: "https://github.com/ollama/ollama/blob/main/docs/openai.md",
    note:
      "Runs on infrastructure the school controls, so there is no per-token cost and no third party sees the data. Base URL comes from AI_CORE_LOCAL_BASE_URL.",
  },
};

export const PROVIDER_LIST: ProviderSpec[] = Object.values(PROVIDERS);

/** Where each wire format sends its requests. */
export const WIRE_ENDPOINTS: Record<WireFormat, string> = {
  gemini: "https://generativelanguage.googleapis.com/v1beta/models",
  openai: "https://api.groq.com/openai/v1/chat/completions",
  anthropic: "https://api.anthropic.com/v1/messages",
};

/**
 * Endpoints per provider. `openai`-wire providers share a shape but not a host,
 * so the host lives here rather than in the wire-format table.
 */
export const PROVIDER_ENDPOINTS: Record<ProviderId, string> = {
  gemini: "https://generativelanguage.googleapis.com/v1beta/models",
  groq: "https://api.groq.com/openai/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  openai: "https://api.openai.com/v1/chat/completions",
  anthropic: "https://api.anthropic.com/v1/messages",
  arena: "https://api.arena.ai/v1/chat/completions",
  ollama: "", // resolved from AI_CORE_LOCAL_BASE_URL at call time
};

/**
 * The model id a 404 body asked us to use instead, if it named one.
 *
 * Google retires model ids and answers 404 with a message like "This model
 * models/gemini-2.5-flash is no longer available to new users. Please update
 * your code to use models/gemini-3.8-flash". That sentence is a free, exact
 * instruction for repairing the deployment — throwing it away and showing a
 * bare 404 is what turns a five-minute fix into a hunt. We read it at request
 * time so a retirement that happens after this commit still reports its own
 * remedy in the error, rather than silently looking like an outage.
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
 * This is the filter the manager applies before anything else. A provider that
 * fails it is not merely lower priority — it is unreachable without explicit
 * administrator approval, so a misconfiguration cannot quietly spend money.
 */
export const FREE_PROVIDERS: ProviderId[] = PROVIDER_LIST
  .filter((p) => p.free && p.commercialUseOnFreeTier)
  .map((p) => p.id);
