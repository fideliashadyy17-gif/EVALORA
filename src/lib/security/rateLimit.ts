import { createHash } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side abuse & brute-force protection for credential endpoints.
 *
 * Design constraints specific to EVALORA:
 *  • A whole school sits behind ONE public NAT address when an exam starts.
 *    Successful admissions are therefore NEVER counted against a failure
 *    budget, and per-(scope + IP) budgets are sized for a full cohort making
 *    transcription mistakes — not for a single user.
 *  • Vercel runs many serverless instances. The authoritative counters live in
 *    Postgres (`public.security_rate_limit`, service-role only) so a
 *    distributed credential-stuffing / code-spraying run cannot multiply its
 *    budget by the instance count. A bounded in-memory limiter covers the
 *    burst path and degrades gracefully if the counter RPC is unreachable.
 *  • Keys are SHA-256 digests. Exam codes, candidate codes, join codes,
 *    passwords and tokens are NEVER written to the counter table or to logs.
 */

export interface AbuseLimits {
  /** Failures allowed per (scope + IP) inside the window. */
  scopeIp: number;
  /** Failures allowed per scope across ALL IPs (botnet spraying ceiling). */
  scopeGlobal: number;
  /** Failures allowed per IP for the route inside the window. */
  ipGlobal: number;
  /** Window length in seconds. */
  windowSeconds: number;
}

export interface AbuseContext {
  /** Stable route identifier, e.g. "exam.access". */
  route: string;
  /** Client IP as delivered by the platform proxy. */
  ip: string;
  /** Credential scope (exam code, join code, retake id). Hashed before use. */
  scope?: string;
  /** Tenant, when already known — used only to file the audit event. */
  organizationId?: string | null;
  userAgent?: string | null;
}

interface BucketSpec {
  kind: "scope_ip" | "scope_global" | "ip_global";
  key: string;
  limit: number;
  scopeHash: string | null;
}

interface CounterVerdict {
  allowed: boolean;
  retryAfter: number;
  count: number;
}

const WINDOW_TABLE = new Map<string, { count: number; resetAt: number }>();
const MAX_LOCAL_KEYS = 10_000;

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Ambiguity-free digest: length-prefix each part before hashing. */
export function digestParts(...parts: string[]): string {
  return sha256(parts.map((p) => `${p.length}:${p}`).join("|"));
}

/** Header read that also tolerates minimal test doubles without a Headers object. */
function headerOf(request: unknown, name: string): string {
  const headers = (request as { headers?: { get?: (key: string) => string | null } } | null | undefined)?.headers;
  if (!headers || typeof headers.get !== "function") return "";
  try {
    return headers.get(name) ?? "";
  } catch {
    return "";
  }
}

export function getUserAgent(request: Request): string | null {
  const value = headerOf(request, "user-agent").trim();
  return value ? value.slice(0, 200) : null;
}

/**
 * Resolves the client IP without trusting attacker-prefilled forwarding
 * headers. Vercel appends the observed peer address to `x-forwarded-for` and
 * sets `x-real-ip`; client-supplied entries can only appear on the LEFT of the
 * chain, so the right-most public address is the trustworthy one.
 */
export function getClientIp(request: Request): string {
  const realIp = headerOf(request, "x-real-ip").trim();
  const forwarded = headerOf(request, "x-forwarded-for")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const isPrivate = (ip: string) =>
    /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc00:|fd|fe80:)/i.test(ip);
  for (let i = forwarded.length - 1; i >= 0; i -= 1) {
    if (!isPrivate(forwarded[i])) return forwarded[i].slice(0, 64);
  }
  if (realIp) return realIp.slice(0, 64);
  if (forwarded.length) return forwarded[forwarded.length - 1].slice(0, 64);
  return "unknown";
}

function pruneLocal(now: number) {
  if (WINDOW_TABLE.size < MAX_LOCAL_KEYS) {
    for (const [key, entry] of WINDOW_TABLE) {
      if (entry.resetAt <= now) WINDOW_TABLE.delete(key);
    }
    if (WINDOW_TABLE.size < MAX_LOCAL_KEYS) return;
  }
  // Hard memory bound: drop the oldest-resetting entries first.
  const ordered = [...WINDOW_TABLE.entries()].sort((a, b) => a[1].resetAt - b[1].resetAt);
  const excess = WINDOW_TABLE.size - Math.floor(MAX_LOCAL_KEYS * 0.8);
  for (let i = 0; i < excess; i += 1) WINDOW_TABLE.delete(ordered[i][0]);
}

function localHit(key: string, limit: number, windowMs: number, increment: boolean): CounterVerdict {
  const now = Date.now();
  pruneLocal(now);
  const existing = WINDOW_TABLE.get(key);
  const fresh = !existing || existing.resetAt <= now;
  const entry = fresh ? { count: 0, resetAt: now + windowMs } : existing!;
  if (increment) entry.count += 1;
  WINDOW_TABLE.set(key, entry);
  const over = entry.count > limit;
  return {
    allowed: !over,
    count: entry.count,
    retryAfter: over ? Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) : 0,
  };
}

const PROTOCOL_FLOOD_LIMIT_PER_MINUTE = 120;

function protocolFloodKey(route: string, ip: string): string {
  return `proto:${route}:${digestParts(ip || "unknown")}`;
}

/**
 * Why there is NO fixed per-IP cap on legitimate requests:
 * an entire school (1,000+ candidates) sits behind ONE public NAT address and
 * clicks "Start exam" in the same minute. Any unconditional per-IP request cap
 * is therefore a self-inflicted denial of service on exam morning, while a real
 * botnet simply distributes across IPs and never feels it. The controls are
 * split by threat instead:
 *   • valid admissions (HTTP 200) are NEVER counted as abuse;
 *   • credential failures are bounded by the distributed Postgres budgets
 *     below (per scope+IP, per scope globally = anti-botnet, per IP);
 *   • malformed / pre-authentication rejected requests feed this local flood
 *     valve, so garbage-request floods are stopped before any database work
 *     without ever penalising a candidate who mistyped a code.
 */

/**
 * Read-only per-instance check applied BEFORE body parsing or database work.
 * Only an address already flooding rejected protocol requests is refused.
 */
export function protocolFloodCheck(
  route: string,
  ip: string,
  limitPerMinute = PROTOCOL_FLOOD_LIMIT_PER_MINUTE,
): { exceeded: boolean; retryAfter: number } {
  const verdict = localHit(protocolFloodKey(route, ip), limitPerMinute, 60_000, false);
  return { exceeded: !verdict.allowed, retryAfter: verdict.retryAfter };
}

/**
 * Counts ONE early protocol rejection (invalid JSON/schema, missing session).
 * EVALORA's own frontend never emits schema-invalid bodies, so a legitimate
 * candidate never approaches this ceiling; an automated malformed-request
 * flood trips it immediately. Never call this on a successful admission or on
 * an ordinary wrong-code attempt (those use recordAuthFailure).
 */
export function noteProtocolRejection(
  route: string,
  ip: string,
  limitPerMinute = PROTOCOL_FLOOD_LIMIT_PER_MINUTE,
): void {
  localHit(protocolFloodKey(route, ip), limitPerMinute, 60_000, true);
}

function bucketsFor(ctx: AbuseContext, limits: AbuseLimits): BucketSpec[] {
  const ipHash = digestParts(ctx.ip || "unknown");
  const scopeHash = ctx.scope ? digestParts(ctx.scope) : null;
  const buckets: BucketSpec[] = [];
  if (scopeHash) {
    buckets.push({
      kind: "scope_ip",
      key: `rl:v1:${ctx.route}:si:${digestParts(scopeHash, ipHash)}`,
      limit: limits.scopeIp,
      scopeHash,
    });
    buckets.push({
      kind: "scope_global",
      key: `rl:v1:${ctx.route}:sg:${scopeHash}`,
      limit: limits.scopeGlobal,
      scopeHash,
    });
  }
  buckets.push({
    kind: "ip_global",
    key: `rl:v1:${ctx.route}:ip:${ipHash}`,
    limit: limits.ipGlobal,
    scopeHash,
  });
  return buckets;
}

async function remoteCounter(
  admin: SupabaseClient,
  key: string,
  limit: number,
  windowSeconds: number,
  increment: boolean,
): Promise<CounterVerdict | null> {
  try {
    const { data, error } = await admin.rpc("security_rate_limit", {
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
      p_increment: increment,
    });
    if (error || !data) return null;
    const row = (Array.isArray(data) ? data[0] : data) as
      | { allowed?: boolean; retry_after_seconds?: number; current_count?: number }
      | undefined;
    if (!row || typeof row.allowed !== "boolean") return null;
    return {
      allowed: row.allowed,
      retryAfter: Number(row.retry_after_seconds ?? 0) || 0,
      count: Number(row.current_count ?? 0) || 0,
    };
  } catch {
    return null;
  }
}

/**
 * Read-only distributed check, run BEFORE credential verification so a client
 * that already exhausted its budget is rejected without touching exam data.
 */
export async function isThrottled(
  admin: SupabaseClient,
  ctx: AbuseContext,
  limits: AbuseLimits,
): Promise<{ throttled: boolean; retryAfter: number }> {
  const buckets = bucketsFor(ctx, limits);
  const verdicts = await Promise.all(
    buckets.map(async (bucket) => {
      const remote = await remoteCounter(admin, bucket.key, bucket.limit, limits.windowSeconds, false);
      return remote ?? localHit(bucket.key, bucket.limit, limits.windowSeconds * 1000, false);
    }),
  );
  let retryAfter = 0;
  for (const verdict of verdicts) {
    if (!verdict.allowed) retryAfter = Math.max(retryAfter, verdict.retryAfter || 60);
  }
  return { throttled: retryAfter > 0, retryAfter };
}

/**
 * Records ONE credential failure across the distributed buckets. When a bucket
 * transitions into the blocked state, a single redacted event is written to
 * the platform audit log (visible in Super Admin → Audit) so repeated attacks
 * are observable. Never throws and never records secrets.
 */
export async function recordAuthFailure(
  admin: SupabaseClient,
  ctx: AbuseContext,
  limits: AbuseLimits,
): Promise<void> {
  const buckets = bucketsFor(ctx, limits);
  const verdicts = await Promise.all(
    buckets.map(async (bucket) => {
      const remote = await remoteCounter(admin, bucket.key, bucket.limit, limits.windowSeconds, true);
      const verdict = remote ?? localHit(bucket.key, bucket.limit, limits.windowSeconds * 1000, true);
      return { bucket, verdict };
    }),
  );

  for (const { bucket, verdict } of verdicts) {
    // Audit only the exact crossing, not every subsequent blocked request —
    // an attacker must not be able to amplify log volume.
    if (verdict.count !== bucket.limit + 1) continue;
    try {
      await admin.from("audit_logs").insert({
        actor_id: null,
        organization_id: ctx.organizationId ?? null,
        action: "security.auth_throttled",
        entity: ctx.route,
        entity_id: bucket.kind,
        metadata: {
          ip: (ctx.ip || "unknown").slice(0, 64),
          // Only a truncated digest of the scope: never the code itself.
          scope_fingerprint: bucket.scopeHash ? bucket.scopeHash.slice(0, 16) : null,
          limit: bucket.limit,
          window_seconds: limits.windowSeconds,
          retry_after_seconds: verdict.retryAfter,
          user_agent: (ctx.userAgent ?? "").slice(0, 200) || null,
        },
      });
    } catch {
      // Telemetry must never break the authentication response path.
    }
  }
}

/** Uniform, non-enumerating 429 response (Web Response, valid in any route handler). */
export function tooManyRequests(retryAfterSeconds: number): Response {
  const retry = Math.max(1, Math.min(3600, Math.ceil(retryAfterSeconds || 60)));
  return new Response(
    JSON.stringify({ error: "Too many attempts. Please wait a few minutes and try again, or contact your institution." }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(retry),
        "Cache-Control": "private, no-store",
      },
    },
  );
}

/** Default budgets per route family (failures per 15 minutes). */
export const ABUSE_LIMITS = {
  /** exam_code + candidate_code admission. */
  examAccess: { scopeIp: 60, scopeGlobal: 400, ipGlobal: 400, windowSeconds: 900 },
  /** invite_token / access_code + identity link admission. */
  examLinkAccess: { scopeIp: 60, scopeGlobal: 400, ipGlobal: 300, windowSeconds: 900 },
  /** Live session / competition join code. */
  liveJoin: { scopeIp: 40, scopeGlobal: 300, ipGlobal: 200, windowSeconds: 900 },
  /** Authenticated retake redemption (per request + per account/IP). */
  retakeAccess: { scopeIp: 20, scopeGlobal: 60, ipGlobal: 120, windowSeconds: 900 },
} as const satisfies Record<string, AbuseLimits>;
