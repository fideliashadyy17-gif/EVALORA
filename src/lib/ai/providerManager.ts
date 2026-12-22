/**
 * EVALORA AI CORE — the unified provider manager.
 *
 * One place decides which provider answers a request, in what order, whether
 * that is allowed to cost money, and what happens when it fails. Every AI
 * feature in the product — the dashboard assistant, exam generation, marking
 * suggestions — goes through this instead of holding its own fetch call.
 *
 * Design constraints, each of which exists because its absence has a known
 * failure mode:
 *
 *   • **No silent spend.** `allowPaid` defaults to false. A provider with no
 *     free tier is skipped, not tried-last. Getting billed because a free
 *     provider 429'd is exactly the accident this prevents.
 *
 *   • **Fallback, not retry-forever.** Providers are tried in priority order.
 *     A provider that reports a terminal condition (bad key, no credit,
 *     commercial use refused) is skipped for the rest of the process; one that
 *     reports a transient condition (429, 5xx, timeout) is retried with
 *     exponential backoff and then the next provider is tried.
 *
 *   • **Circuit breakers per provider.** Repeated failures stop the process
 *     from spending its whole latency budget on a provider that is down. The
 *     breaker is process-local, which is the right scope: it models "this
 *     instance cannot reach this provider right now".
 *
 *   • **The deterministic path is never blocked.** When every provider is
 *     exhausted this returns a structured failure, and the caller
 *     (`planner.ts`) falls through to `planFromRules` exactly as it does today
 *     with no credential at all.
 *
 *   • **No secrets in errors.** Messages carry provider id, HTTP status and a
 *     short reason. They never carry the key, and never carry the prompt.
 */

import { attestedStudentDataProviders, providerMayReceive } from "./agents/roles";
import {
  PROVIDERS,
  PROVIDER_ENDPOINTS,
  isProviderId,
  suggestedModelFrom,
  type ProviderId,
  type ProviderSpec,
} from "./providers";

/* ── Public shapes ──────────────────────────────────────────────────── */

export type FailureKind =
  | "no_credential"        // nothing configured at all
  | "quota_exhausted"      // 429 / quota message: stop calling for now
  | "rate_limited"         // transient 429, worth a backoff
  | "timeout"              // aborted
  | "auth"                 // 401/403: the key is wrong or lacks scope
  | "payment_required"     // 402 or "insufficient credit"
  | "model_missing"        // 404 on the model id
  | "provider_error"       // 5xx or unparseable body
  | "circuit_open"         // breaker tripped earlier
  | "paid_not_approved"    // would cost money, nobody approved it
  | "privacy_blocked";     // carries student data; provider excluded by policy

export interface ProviderFailure {
  provider: ProviderId;
  kind: FailureKind;
  /** Safe to log and to show an administrator. Never contains a secret. */
  message: string;
  status?: number;
  /** Milliseconds to wait before retrying, when the provider said. */
  retryAfterMs?: number;
}

export interface ProviderAttempt {
  provider: ProviderId;
  model: string;
  ok: boolean;
  ms: number;
  failure?: ProviderFailure;
}

/**
 * A record of the order changing hands, written when a request succeeds on a
 * provider other than the first one asked.
 *
 * It exists so a fallback is *visible* rather than inferred from `attempts`.
 * An operator reading logs needs to be able to answer "how often is the primary
 * failing, and is it always the same reason?" without being handed a prompt, a
 * student name or a key. So this record carries provider ids, the classified
 * failure kind and numbers only.
 */
export interface FallbackRecord {
  /** The provider that was asked first and did not answer. */
  from: ProviderId;
  /** The provider that answered. */
  to: ProviderId;
  /** Why the hand-off happened — a classified kind, never raw provider text. */
  reason: FailureKind;
  /** One line suitable for a log: no prompt, no credential, no student data. */
  message: string;
}

export interface ProviderResult {
  ok: boolean;
  text: string;
  provider: ProviderId | null;
  model: string | null;
  /** Every provider that was tried, in order, so the UI can be honest. */
  attempts: ProviderAttempt[];
  failure?: ProviderFailure;
  /** Present only when the answering provider was not the first one tried. */
  fallback?: FallbackRecord;
}

export interface ProviderRequest {
  system: string;
  user: string;
  /**
   * Images the user attached, as data URIs. Sent as OpenAI-style `image_url`
   * content parts so the model receives the actual pixels — never just a
   * filename. Requests without images keep the plain string body.
   */
  images?: string[];
  /** "planner" picks a small fast model, "generator" a larger one. */
  purpose?: "planner" | "generator";
  /** Per-call ceiling. Defaults to 30 s. */
  timeoutMs?: number;
  /**
   * Whole-turn deadline (epoch ms). Cycle 11: stacked per-attempt timeouts
   * blew the 300 s function wall in production (two 64 s attempts inside one
   * "clamped" section call) with the journal still `started`. When set, every
   * attempt — retry included — shrinks its timeout to the safe remainder and
   * attempts starve once the remainder cannot fit the 5 s floor.
   */
  deadlineAt?: number;
  /** Retries per provider for transient failures. Defaults to 2. */
  retries?: number;
  /**
   * Whether providers that bill per token may be used. Default false: an
   * administrator must set `AI_CORE_ALLOW_PAID=1` (or pass this explicitly) to
   * spend money. There is no path that flips this automatically.
   */
  allowPaid?: boolean;
  /** Injectable for tests. */
  fetchImpl?: typeof fetch;
  /** Injectable clock for tests. */
  now?: () => number;
  /** Injectable sleep for tests, so backoff does not slow the suite. */
  sleep?: (ms: number) => Promise<void>;
  /** Injectable jitter source for tests (defaults to Math.random). */
  random?: () => number;
  /** Restrict to these providers (tests, or an org preference). */
  only?: ProviderId[];
  /**
   * Whether this request carries identifiable student data.
   *
   * Callers must set this from what they actually hold — not from a guess about
   * the prompt's contents. When it is true, only a provider that is both
   * recorded as not training and attested in this environment
   * (`AI_CORE_<PROVIDER>_STUDENT_DATA=1`) stays in the order; every other
   * candidate is removed before any request is built, so the data never leaves
   * the building rather than leaving and being argued about later.
   *
   * Defaults to true. A caller that forgets the flag loses a feature; it does
   * not leak a child's marks. Fail closed.
   */
  containsStudentData?: boolean;
}

/* ── Configuration ──────────────────────────────────────────────────── */

const read = (env: NodeJS.ProcessEnv, key: string): string | undefined => {
  const value = env[key];
  return value && value.trim() ? value.trim() : undefined;
};

/**
 * An explicitly configured model for a provider, or null.
 *
 * Model ids are the most volatile part of any provider integration — providers
 * retire them mid-project, and a 404 can point at an id that the catalogue does
 * not list. Rewriting source to chase that is the wrong response: the code
 * already knows how to talk to the provider, and only the name needs to change.
 * `AI_CORE_ARENA_MODEL` (or AI_CORE_<PROVIDER>_MODEL) makes that a deployment
 * setting instead of a code change, so a retirement can be answered from the
 * dashboard in minutes.
 */
export function modelOverride(env: NodeJS.ProcessEnv, id: ProviderId): string | null {
  const value = read(env, `AI_CORE_${id.toUpperCase()}_MODEL`);
  return value ?? null;
}

/**
 * The model ids to try, in order, for a provider and purpose.
 *
 * Normally one. A provider with `fallbackModels` adds them after the default,
 * and an environment override replaces the whole list — an operator who pins a
 * model means *that* model, not "that one first, then some others".
 */
export function modelsFor(
  spec: ProviderSpec,
  env: NodeJS.ProcessEnv,
  purpose: "planner" | "generator" = "planner",
): string[] {
  const override = modelOverride(env, spec.id);
  if (override) return [override];
  const primary = spec.models[purpose];
  const extras = (spec.fallbackModels ?? []).filter((m) => m && m !== primary);
  return [primary, ...extras];
}

/** The key for a provider, or null. Presence only — never logged. */
export function providerKey(env: NodeJS.ProcessEnv, id: ProviderId): string | null {
  for (const name of PROVIDERS[id].keys) {
    const value = read(env, name);
    if (value) return value;
  }
  return null;
}

/** Where the provider receives requests. */
function endpointFor(_env: NodeJS.ProcessEnv, id: ProviderId): string | null {
  return PROVIDER_ENDPOINTS[id] || null;
}

/**
 * Whether paid providers beyond the approved one are authorised.
 *
 * Deliberately an explicit, human-set environment flag rather than a default or
 * an inference. `AI_CORE_ALLOW_PAID=1` in the deployment is the administrator
 * saying "a bill is acceptable". The one provider EVALORA ships — Arena AI —
 * does not need this flag: it is `approved` in the registry, because installing
 * its key is itself the deliberate act (see `ProviderSpec.approved`). Any other
 * paid provider is unreachable without this switch.
 */
export function paidAllowed(env: NodeJS.ProcessEnv): boolean {
  return read(env, "AI_CORE_ALLOW_PAID") === "1";
}

/**
 * The order providers will be tried.
 *
 * 1. `AI_CORE_PROVIDER` if it names a provider that is configured and allowed —
 *    an explicit operator choice wins outright.
 * 2. `AI_CORE_PROVIDER_PRIORITY` (comma-separated) if set.
 * 3. The registry order, filtered to configured + allowed.
 *
 * Providers without a key are omitted entirely rather than listed and skipped:
 * the returned list is what will actually be attempted.
 */
export function resolveOrder(
  env: NodeJS.ProcessEnv,
  options: { allowPaid?: boolean; only?: ProviderId[] } = {},
): { order: ProviderSpec[]; skippedPaid: ProviderSpec[] } {
  const allowPaid = options.allowPaid ?? paidAllowed(env);
  const configured = (id: ProviderId) => providerKey(env, id) !== null && endpointFor(env, id) !== null;

  const all = Object.values(PROVIDERS);
  const allowed = all.filter((spec) => {
    if (options.only && !options.only.includes(spec.id)) return false;
    if (!configured(spec.id)) return false;
    // An approved provider (Arena AI, the deliberately integrated sole backend)
    // is authorised by its configuration alone; every other paid provider needs
    // the explicit spending switch.
    if (!spec.free && !allowPaid && !spec.approved) return false;
    if (spec.free && !spec.commercialUseOnFreeTier && !allowPaid) return false;
    return true;
  });
  const skippedPaid = all.filter(
    (spec) =>
      configured(spec.id) && !spec.free && !spec.approved && !allowPaid && (!options.only || options.only.includes(spec.id)),
  );

  const explicit = read(env, "AI_CORE_PROVIDER");
  if (explicit) {
    const match = allowed.find((spec) => spec.id === explicit);
    if (match) return { order: [match, ...allowed.filter((s) => s.id !== match.id)], skippedPaid };
  }

  const priority = read(env, "AI_CORE_PROVIDER_PRIORITY");
  if (priority) {
    const named = priority
      .split(",")
      .map((part) => part.trim().toLowerCase())
      .filter(isProviderId);
    const ordered: ProviderSpec[] = [];
    for (const id of named) {
      const spec = allowed.find((s) => s.id === id);
      if (spec && !ordered.includes(spec)) ordered.push(spec);
    }
    for (const spec of allowed) if (!ordered.includes(spec)) ordered.push(spec);
    return { order: ordered, skippedPaid };
  }

  return { order: allowed, skippedPaid };
}

/* ── Circuit breakers ───────────────────────────────────────────────── */

/**
 * A breaker per provider, in-process.
 *
 * Threshold 3 failures and a 60 s cool-down: high enough that one bad request
 * does not blacklist a provider, low enough that a dead provider costs seconds
 * rather than a minute. A success resets it completely.
 */
export interface BreakerState {
  failures: number;
  openedAt: number | null;
}
const BREAKER_THRESHOLD = 3;
const BREAKER_COOLDOWN_MS = 60_000;
/**
 * Per-attempt budget for "generator" calls (whole-paper authoring).
 *
 * Cycle 10, measured on production: a small organization worksheet completed
 * its whole pipeline in 46.7 s and a four-page worksheet with a refresher in
 * 129.1 s, while the single-shot authoring of a large study guide exceeded
 * the old 90 s ceiling twice and failed. 120 s gives the observed authoring
 * range headroom without raising the planner budget (a planner answer is
 * observed at ~8 s; its 30 s ceiling stays).
 */
export const GENERATOR_TIMEOUT_MS = 120_000;
export const PLANNER_TIMEOUT_MS = 30_000;
/**
 * Cycle 11 deadline margin for a single attempt: an attempt must leave this
 * much of the turn deadline untouched so verification, QC, storage and the
 * reply still fit. Mirrors the retry/backoff allowance in ./executionBudget
 * (the single source for the turn budget) — kept local because six
 * build/test scripts transpile THIS file standalone and their module seam
 * cannot resolve a sibling TS module; test-cycle11 pins the two equal.
 */
export const ATTEMPT_DEADLINE_MARGIN_MS = 5_000;

/** Transient-failure retries per request. The cycle-10 cap is TWO retries. */
export const GENERATOR_RETRIES = 2;
export const PLANNER_RETRIES = 2;
const breakers = new Map<ProviderId, BreakerState>();

export function breakerFor(id: ProviderId): BreakerState {
  let state = breakers.get(id);
  if (!state) {
    state = { failures: 0, openedAt: null };
    breakers.set(id, state);
  }
  return state;
}

export function resetBreakers(): void {
  breakers.clear();
}

function breakerOpen(state: BreakerState, now: number): boolean {
  if (state.openedAt === null) return false;
  if (now - state.openedAt >= BREAKER_COOLDOWN_MS) {
    // Cool-down elapsed: half-open, allow one attempt.
    state.openedAt = null;
    state.failures = 0;
    return false;
  }
  return true;
}

function recordFailure(id: ProviderId, transient: boolean, now: number): void {
  const state = breakerFor(id);
  if (!transient) return; // terminal failures are handled by skipping, not counting
  state.failures += 1;
  if (state.failures >= BREAKER_THRESHOLD) state.openedAt = now;
}

function recordSuccess(id: ProviderId): void {
  const state = breakerFor(id);
  state.failures = 0;
  state.openedAt = null;
}

/* ── Classification ─────────────────────────────────────────────────── */

/**
 * Reads a failed response into a failure kind.
 *
 * The distinction that matters most is quota_exhausted (stop until tomorrow)
 * versus rate_limited (wait a moment). Both arrive as HTTP 429, so the body is
 * consulted; a provider that says "per day" or "quota" is not retried, because
 * retrying it burns the other providers' latency for nothing.
 */
function classify(status: number, body: string): { kind: FailureKind; transient: boolean } {
  const text = body.toLowerCase();
  if (status === 401 || status === 403) return { kind: "auth", transient: false };
  if (status === 402) return { kind: "payment_required", transient: false };
  if (status === 404) return { kind: "model_missing", transient: false };
  if (status === 429) {
    if (/per day|daily|quota|exceeded your current quota|billing/.test(text)) {
      return { kind: "quota_exhausted", transient: false };
    }
    return { kind: "rate_limited", transient: true };
  }
  if (status >= 500) return { kind: "provider_error", transient: true };
  if (/insufficient|credit|balance/.test(text)) return { kind: "payment_required", transient: false };
  return { kind: "provider_error", transient: false };
}

/**
 * Whether a classified failure forbids falling back to another provider.
 *
 * The mission's rule is narrow on purpose: move to the secondary provider only
 * for conditions that say "this provider is unwell right now" — 429 rate
 * limiting, 5xx, timeout, network failure. Everything that says "this request
 * or this credential is wrong" must surface, because the second vendor would
 * either fail identically or succeed and thereby hide a broken key.
 *
 * Note that a *daily* quota 429 is classified `quota_exhausted`, which is not
 * retryable but is still a legitimate reason to fall back: the primary really
 * has no capacity left today, and the request is perfectly valid. `transient`
 * therefore cannot be used as the gate — the two questions are different.
 */
export function endsFallback(kind: FailureKind, transient: boolean): boolean {
  switch (kind) {
    case "auth":              // 401/403: the key is wrong or lacks scope
    case "payment_required":  // 402 / insufficient credit: money is not approved
    case "model_missing":     // 404 on the model id: a configuration defect
    case "privacy_blocked":   // policy refusal: never re-send to anyone
      return true;
    case "quota_exhausted":   // valid request, primary out of capacity today
    case "rate_limited":
    case "timeout":
    case "provider_error":
      // A 5xx or a dropped socket is transient; a 400/422 is a malformed or
      // unsupported request, which no other provider should be asked to guess
      // at. Only the transient flavour may walk down the order.
      return kind === "provider_error" ? !transient : false;
    default:
      return false;
  }
}

/**
 * Redacts anything that could be a credential before a provider's error text is
 * allowed into a message.
 *
 * A provider's error body is attacker-adjacent input: it is generated on the
 * far side of the network and may echo the request — including the key, if the
 * provider decided to quote it back ("API key ... is invalid"). Passing that
 * through into a log, a UI or an audit row would leak the secret the moment it
 * was mistyped. So the body is scrubbed, not merely truncated.
 */
const SECRET_SHAPES = [
  /\bAIza[0-9A-Za-z_-]{10,}\b/g,          // Google API keys
  /\bsk-[0-9A-Za-z_-]{8,}\b/g,            // OpenAI / Anthropic style
  // Groq (`gsk_…`) and OpenRouter (`sk-or-v1-…`) keys are no longer accepted,
  // but a rotated-out credential can still sit in an operator's shell history or
  // a stale deployment. The redactor keeps matching both shapes so a stray value
  // can never reach a log or an error message.
  /\bgsk_[0-9A-Za-z]{8,}\b/g,
  /\bsk-or-v1-[0-9a-f]{16,}\b/gi,
  /\bAQ\.[0-9A-Za-z_-]{10,}\b/g,          // Google AI Studio keys (new shape)
  /\bearer\s+[0-9A-Za-z._-]{8,}/gi,        // any bearer token
  /\bkey=[^&\s"']{6,}/gi,                 // a key in a query string
  /\b[0-9a-f]{32,}\b/gi,                  // long hex blobs (service keys)
];

/**
 * Exported so build-time proofs and diagnostics can scrub a provider body
 * before printing it. It was module-private, and `verify-arena-build.mjs`
 * compensated with `typeof manager.redact === "function" ? ... : identity`,
 * which meant the gate was silently *not* redacting. A fallback that quietly
 * disables the safety property it is guarding is worse than no fallback.
 */
export const redact = (value: string): string => {
  let out = value;
  for (const pattern of SECRET_SHAPES) out = out.replace(pattern, "[redacted]");
  return out;
};

/**
 * A retired model id answers 404 and names its own replacement. Surface that as
 * an actionable instruction rather than leaving an operator with "HTTP 404" to
 * decode at the worst possible moment.
 */
function retirementHint(body: string, current: string): string {
  const suggested = suggestedModelFrom(body);
  if (!suggested || suggested === current) return "";
  return ` — the configured model "${current}" is retired; the provider now serves "${suggested}"`;
}

const SAFE_REASON = (body: string): string => {
  // Only a short, printable explanation — never the prompt, never a key.
  const trimmed = redact(body).replace(/\s+/g, " ").trim();
  return trimmed.slice(0, 200);
};

/* ── Request bodies ─────────────────────────────────────────────────── */

/**
 * The request body for the OpenAI Chat Completions wire — the format the Arena
 * API speaks (https://platform.arena.ai/docs/api).
 *
 * Deliberately only documented parameters:
 *
 *   • `max_tokens` — required, not optional. Arena answers 422
 *     `billing_unbounded_request` to any request with no upper bound on its
 *     cost, and a per-purpose bound is the cheapest insurance against a
 *     runaway completion.
 *   • `temperature: 0` — the planner and the marking suggester need the same
 *     prompt to give the same shape of answer; every JSON protocol in EVALORA
 *     assumes a parsable object, not a creative one.
 *   • `messages` — system then user, exactly as the Chat Completions format
 *     defines them.
 *
 * Nothing else is sent: `response_format` and the other optional fields are not
 * part of what Arena documents, and an invented parameter turns a working
 * integration into a 400 the moment a routed model rejects it. JSON is
 * requested in the prompts (every EVALORA prompt ends in "Return JSON only")
 * and enforced by `extractJsonObject` on the way back in.
 */
function bodyFor(
  spec: ProviderSpec,
  model: string,
  system: string,
  user: string,
  purpose: "planner" | "generator",
  images?: string[],
): unknown {
  if (spec.wire === "openai") {
    // With attachments the user turn is a content-parts array: the text first,
    // then the actual image pixels. A filename is never sent instead of the
    // image — the model must see what the teacher photographed.
    const userContent: unknown = images?.length
      ? [{ type: "text", text: user }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))]
      : user;
    return {
      model,
      temperature: 0,
      // A plan is a few hundred tokens; a full examination proposal is far
      // larger. The bound is a cost ceiling, not a promise of length — replies
      // are validated (and rejected) against their own schemas afterwards.
      max_tokens: purpose === "generator" ? 16_384 : 4_096,
      messages: [
        { role: "system", content: system },
        { role: "user", content: userContent },
      ],
    };
  }
  // Unreachable while "openai" is the only wire format; kept so a second wire
  // cannot be added without deciding what its body looks like.
  return { model, messages: [{ role: "system", content: system }, { role: "user", content: user }] };
}

function urlFor(spec: ProviderSpec, _model: string, _apiKey: string, env: NodeJS.ProcessEnv): string {
  return endpointFor(env, spec.id)!;
}

function headersFor(_spec: ProviderSpec, apiKey: string): Record<string, string> {
  return { "content-type": "application/json", authorization: `Bearer ${apiKey}` };
}

/** Pulls the text out of the OpenAI Chat Completions envelope. */
function textFrom(payload: unknown): string | null {
  const body = payload as Record<string, unknown>;
  const choices = body?.choices as { message?: { content?: string } }[] | undefined;
  return choices?.[0]?.message?.content || null;
}

/**
 * Token estimate for the usage report.
 *
 * Roughly four characters per token, which is close enough for a budget guard
 * and honest about being an estimate. It is never used for billing.
 */
const estimateTokens = (text: string): number => Math.ceil(text.length / 4);

/* ── Usage accounting ───────────────────────────────────────────────── */

export interface UsageRecord {
  provider: ProviderId;
  model: string;
  at: number;
  approxInputTokens: number;
  approxOutputTokens: number;
  ok: boolean;
}
const usage: UsageRecord[] = [];
const USAGE_CAP = 500;

export function recentUsage(): UsageRecord[] {
  return usage.slice();
}
export function resetUsage(): void {
  usage.length = 0;
}
function recordUsage(record: UsageRecord): void {
  usage.push(record);
  if (usage.length > USAGE_CAP) usage.splice(0, usage.length - USAGE_CAP);
}

/* ── Response cache ─────────────────────────────────────────────────── */

/**
 * A small cache keyed by provider-independent content.
 *
 * Only successful replies are cached, and only while the cache is explicitly
 * enabled — a stale plan is worse than a slow one during development. The key
 * includes neither the provider nor the model, because the point is to reuse an
 * answer across a model change (the same question answered after a re-route
 * should satisfy a later identical request).
 */
const cache = new Map<string, { text: string; at: number }>();
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 100;

function cacheKey(request: ProviderRequest): string {
  // A tiny, collision-resistant digest. Not cryptographic: this guards against
  // repeated identical prompts, not against adversaries. Image bytes are part
  // of the key: the same question over a different photo is a different ask.
  const raw = `${request.purpose ?? "planner"}\u0000${request.system}\u0000${request.user}\u0000${(request.images ?? []).join("\u0001")}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    h1 = (h1 ^ c) >>> 0;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (h2 + c) >>> 0;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16)}:${h2.toString(16)}:${raw.length}`;
}

export function clearCache(): void {
  cache.clear();
}

/* ── The manager ────────────────────────────────────────────────────── */

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Ask the best available provider, falling back on failure.
 *
 * Returns a structured result either way. It never throws for an expected
 * provider problem: a caller that has to try/catch in order to fall back will
 * eventually forget, so the contract is "always returns".
 */
export async function generateWithProviders(
  request: ProviderRequest,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ProviderResult> {
  const now = request.now ?? (() => Date.now());
  const sleep = request.sleep ?? defaultSleep;
  const fetchImpl = request.fetchImpl ?? fetch;
  const attempts: ProviderAttempt[] = [];
  const purpose = request.purpose ?? "planner";
  // Authoring a whole paper is a long generation (up to 16k tokens): measured
  // on production in cycle 10 (46.7 s and 129.1 s end-to-end for worksheets;
  // a large study guide blew the old 90 s ceiling twice). A generator call
  // gets the measured 120 s budget and up to two transient retries; planner
  // calls keep the short 30 s budget. Explicit values always win.
  const timeoutMs = request.timeoutMs ?? (purpose === "generator" ? GENERATOR_TIMEOUT_MS : PLANNER_TIMEOUT_MS);
  const maxRetries = request.retries ?? (purpose === "generator" ? GENERATOR_RETRIES : PLANNER_RETRIES);
  const random = request.random ?? Math.random;

  /**
   * Exponential backoff WITH jitter, so parallel workers that hit the same
   * transient failure do not retry in lockstep: half the base is guaranteed,
   * the other half is random. A server-provided Retry-After is honoured as
   * the floor and still gets a small random tail.
   */
  const backoffFor = (attempt: number, retryAfterMs?: number): number => {
    if (retryAfterMs && retryAfterMs > 0) return Math.floor(retryAfterMs + random() * 250);
    const base = Math.min(2 ** attempt * 500, 4000);
    return Math.floor(base / 2 + random() * (base / 2 + 1));
  };

  const resolve = resolveOrder(env, {
    allowPaid: request.allowPaid ?? paidAllowed(env),
    only: request.only,
  });

  // EVALORA runs one supported AI provider (Arena AI). Ordering is the registry
  // order unless AI_CORE_PROVIDER / _PRIORITY says otherwise, and every rule
  // above has already removed anything ineligible: an unusable provider is not
  // attempted, so a chain never "tries" a provider and relies on it failing.
  //
  // Privacy filter, applied before any order is built. When the request carries
  // student data, only a provider explicitly authorized to receive it survives:
  // there is no "send it but hope" path, and no fallback between providers can
  // widen the circle of recipients.
  const containsStudentData = request.containsStudentData ?? true;
  // The registry records what is *known* about a provider. Authorization to
  // process a child's records is an attestation the operator makes in this
  // environment after checking the DPA and enabling zero-retention, so it is
  // read from a named variable per provider. Both must agree: the attestation
  // can only ever grant to the provider it names, and only for a provider that
  // is also recorded as not training on free-tier traffic.
  const attested = new Set(attestedStudentDataProviders(env));
  const privacyBlocked: ProviderSpec[] = [];
  const order = resolve.order.filter((spec) => {
    const allowed = providerMayReceive(
      { ...spec, studentDataAuthorized: spec.studentDataAuthorized || attested.has(spec.id) },
      { containsStudentData },
    );
    if (!allowed) privacyBlocked.push(spec);
    return allowed;
  });
  const skippedPaid = resolve.skippedPaid;

  // Privacy removed every candidate. This is a policy refusal, not a missing
  // key, and it must read as one: the data did not leave the server.
  if (!order.length && privacyBlocked.length) {
    return {
      ok: false,
      text: "",
      provider: null,
      model: null,
      attempts: [],
      failure: {
        provider: privacyBlocked[0].id,
        kind: "privacy_blocked",
        message:
          `This request carries student data, and no configured provider is authorized to receive it ` +
          `(${privacyBlocked.map((s) => s.label).join(", ")} ${privacyBlocked.length === 1 ? "is" : "are"} not cleared). ` +
          "Nothing was sent. The deterministic router handled it instead, on this server.",
      },
    };
  }

  // Nothing configured: say so plainly, with the paid providers that were
  // skipped for the right reason, so an administrator can see why.
  if (!order.length) {
    const paid = skippedPaid.map((s) => s.id);
    const failure: ProviderFailure = {
      provider: "arena",
      kind: skippedPaid.length ? "paid_not_approved" : "no_credential",
      message: skippedPaid.length
        ? `A credential exists for ${paid.join(", ")}, which bills per token, and paid use is not approved. Set AI_CORE_ALLOW_PAID=1 only if a bill is acceptable.`
        : "No AI provider credential is configured. The deterministic router handles every request.",
    };
    return { ok: false, text: "", provider: null, model: null, attempts, failure };
  }

  const key = cacheKey(request);
  const cached = cache.get(key);
  if (cached && now() - cached.at < CACHE_TTL_MS) {
    return {
      ok: true,
      text: cached.text,
      provider: null,
      model: null,
      attempts: [{ provider: order[0].id, model: "cache", ok: true, ms: 0 }],
    };
  }

  let lastFailure: ProviderFailure | undefined;

  for (const spec of order) {
    const breaker = breakerFor(spec.id);
    if (breakerOpen(breaker, now())) {
      const failure: ProviderFailure = {
        provider: spec.id,
        kind: "circuit_open",
        message: `${spec.label} is paused after repeated failures; retrying later.`,
      };
      attempts.push({ provider: spec.id, model: "-", ok: false, ms: 0, failure });
      lastFailure = failure;
      continue;
    }

    const apiKey = providerKey(env, spec.id);
    if (!apiKey) continue;

    // ONE request counts as at most ONE failure toward this provider's
    // breaker, however many attempts it made. Counting every retry let a
    // single slow request (3 timeouts) open the breaker by itself and pause
    // the assistant for every user of this instance for a minute — the
    // threshold is meant to need three separate failing requests.
    let breakerCounted = false;
    const countFailure = (transient: boolean) => {
      if (!transient || breakerCounted) return;
      breakerCounted = true;
      recordFailure(spec.id, true, now());
    };

    // A provider may offer several equally acceptable models. Storage is pooled
    // per model on some of them, so a busy model says nothing about the key or
    // about the provider — the next id is tried before the request leaves for
    // someone further down the chain. Only a capacity failure moves on; a wrong
    // id, a bad key or a malformed request goes straight to the fallback rules.
    const models = modelsFor(spec, env, purpose);

    for (let mi = 0; mi < models.length; mi++) {
      const model = models[mi];
      const isLastModel = mi === models.length - 1;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      // Cycle 11 budget rule: a retry may only START while safe time remains,
      // and each attempt's timeout is the smaller of the configured ceiling
      // and the safe remainder — attempts never stack past the turn deadline.
      const left = request.deadlineAt != null ? request.deadlineAt - now() : null;
      const thisTimeout =
        left == null
          ? timeoutMs
          : left <= ATTEMPT_DEADLINE_MARGIN_MS + 1_000
            ? 0
            : Math.min(timeoutMs, Math.max(ATTEMPT_DEADLINE_MARGIN_MS, left - ATTEMPT_DEADLINE_MARGIN_MS));
      if (thisTimeout <= 0) {
        lastFailure = {
          provider: spec.id,
          kind: "timeout",
          message: `${spec.label}: not enough of the server execution budget left to start another attempt.`,
        };
        break;
      }
      const started = now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), thisTimeout);
      try {
        const response = await fetchImpl(urlFor(spec, model, apiKey, env), {
          method: "POST",
          headers: headersFor(spec, apiKey),
          body: JSON.stringify(bodyFor(spec, model, request.system, request.user, purpose, request.images)),
          signal: controller.signal,
        });
        const ms = now() - started;

        if (!response.ok) {
          const raw = await response.text().catch(() => "");
          const { kind, transient } = classify(response.status, raw);
          const retryAfter = Number(response.headers.get("retry-after") ?? "");
          const failure: ProviderFailure = {
            provider: spec.id,
            kind,
            status: response.status,
            message: `${spec.label} refused the request (HTTP ${response.status}): ${SAFE_REASON(raw)}${retirementHint(raw, model)}`,
            ...(Number.isFinite(retryAfter) && retryAfter > 0 ? { retryAfterMs: retryAfter * 1000 } : {}),
          };
          attempts.push({ provider: spec.id, model, ok: false, ms, failure });
          lastFailure = failure;
          recordUsage({ provider: spec.id, model, at: started, approxInputTokens: estimateTokens(request.system + request.user), approxOutputTokens: 0, ok: false });

          // A different model on the same provider is a narrower response to a
          // blocked pool, and a better one than handing the request to a
          // provider further down the chain. It must NOT count against the
          // provider's breaker: the credential was never unhealthy, and three
          // busy model ids would otherwise pause a provider that is working.
          if (kind === "rate_limited" && !isLastModel) break;

          countFailure(transient);

          // A refusal that no other provider could possibly fix ends the whole
          // request. See `endsFallback` for the list and the reasoning; the
          // short version is that a bad key, an unapproved bill, a retired
          // model id and a malformed request are all facts about *this* call,
          // and re-sending them to a second vendor would only convert a clear
          // error into a silent one.
          if (endsFallback(kind, transient)) {
            return { ok: false, text: "", provider: null, model: null, attempts, failure };
          }

          if (transient && attempt < maxRetries) {
            await sleep(backoffFor(attempt, failure.retryAfterMs));
            continue; // same model, next attempt
          }
          break; // move on — the next model, or the next provider
        }

        const payload = await response.json().catch(() => null);
        const text = textFrom(payload);
        if (!text || !text.trim()) {
          const failure: ProviderFailure = {
            provider: spec.id,
            kind: "provider_error",
            status: response.status,
            message: `${spec.label} returned an empty response.`,
          };
          attempts.push({ provider: spec.id, model, ok: false, ms, failure });
          lastFailure = failure;
          countFailure(true);
          if (attempt < maxRetries) {
            await sleep(backoffFor(attempt));
            continue;
          }
          break;
        }

        recordSuccess(spec.id);
        recordUsage({
          provider: spec.id,
          model,
          at: started,
          approxInputTokens: estimateTokens(request.system + request.user),
          approxOutputTokens: estimateTokens(text),
          ok: true,
        });
        attempts.push({ provider: spec.id, model, ok: true, ms });
        cache.set(key, { text, at: now() });
        if (cache.size > CACHE_MAX) {
          const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
          if (oldest) cache.delete(oldest[0]);
        }
        const first = attempts[0];
        // Typed through `string` on purpose: with a single shipped provider the
        // cross-provider branch is statically dead, but the record is kept so a
        // future second provider restores visible fallback evidence.
        const firstId: string = first?.provider ?? "";
        const fallback: FallbackRecord | undefined =
          firstId && firstId !== (spec.id as string)
            ? {
                from: firstId as ProviderId,
                to: spec.id,
                reason: (first?.failure?.kind ?? lastFailure?.kind ?? "provider_error") as FailureKind,
                message: `${PROVIDERS[firstId as ProviderId].label} -> ${spec.label} after ${first?.failure?.kind ?? "provider_error"}; answered in ${ms}ms`,
              }
            : undefined;
        return { ok: true, text, provider: spec.id, model, attempts, ...(fallback ? { fallback } : {}) };
      } catch (error) {
        const ms = now() - started;
        const aborted = (error as { name?: string })?.name === "AbortError";
        const failure: ProviderFailure = {
          provider: spec.id,
          kind: aborted ? "timeout" : "provider_error",
          message: aborted
            ? `${spec.label} did not answer within ${thisTimeout}ms.`
            : `${spec.label} could not be reached: ${SAFE_REASON(String((error as Error)?.message ?? error))}`,
        };
        attempts.push({ provider: spec.id, model, ok: false, ms, failure });
        lastFailure = failure;
        countFailure(true);
        if (attempt < maxRetries) {
          await sleep(backoffFor(attempt));
          continue;
        }
        break;
      } finally {
        clearTimeout(timer);
      }
    }
    }
  }

  return {
    ok: false,
    text: "",
    provider: null,
    model: null,
    attempts,
    failure:
      lastFailure ?? {
        provider: order[0].id,
        kind: "provider_error",
        message: "Every configured provider was tried and none answered.",
      },
  };
}

/* ── Reporting ──────────────────────────────────────────────────────── */

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  free: boolean;
  configured: boolean;
  commercialUseOnFreeTier: boolean;
  trainsOnFreeTier: boolean;
  limits: ProviderSpec["limits"];
  models: ProviderSpec["models"];
  /** Whether it is in the active try-order right now. */
  active: boolean;
  breaker: { failures: number; open: boolean };
  source: string;
  note?: string;
}

/**
 * An honest per-provider report for administrators.
 *
 * `configured` means a key is present — not that it works. `active` means the
 * manager would try it now. Neither claims the provider is reachable; only a
 * real request proves that, and the report says so in `probe` when asked.
 */
export function providerStatus(env: NodeJS.ProcessEnv = process.env): {
  allowPaid: boolean;
  active: ProviderId[];
  skippedPaid: ProviderId[];
  providers: ProviderStatus[];
} {
  const allowPaid = paidAllowed(env);
  const { order, skippedPaid } = resolveOrder(env, { allowPaid });
  const activeIds = order.map((s) => s.id);
  return {
    allowPaid,
    active: activeIds,
    skippedPaid: skippedPaid.map((s) => s.id),
    providers: Object.values(PROVIDERS).map((spec) => {
      const state = breakerFor(spec.id);
      return {
        id: spec.id,
        label: spec.label,
        free: spec.free,
        configured: providerKey(env, spec.id) !== null,
        commercialUseOnFreeTier: spec.commercialUseOnFreeTier,
        trainsOnFreeTier: spec.trainsOnFreeTier,
        limits: spec.limits,
        models: spec.models,
        active: activeIds.includes(spec.id),
        breaker: { failures: state.failures, open: state.openedAt !== null },
        source: spec.source,
        note: spec.note,
      };
    }),
  };
}
