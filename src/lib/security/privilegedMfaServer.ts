import type { SessionContext } from "../auth";
import type { SupabaseClient } from "@supabase/supabase-js";
import { safeLocalPath } from "../roleRouting";
import { isPrivilegedAccount, type MfaAction } from "./privilegedMfaPolicy";

/**
 * Server-side enforcement of mandatory TOTP/AAL2 for privileged accounts.
 *
 * Why this exists in addition to the 306 restrictive RLS policies:
 * EVALORA's Super Admin server actions authenticate with `requireSuperAdmin()`
 * and then mutate through the **service-role** client (`createAdminClient()`),
 * which legitimately bypasses RLS. Database policies alone therefore cannot
 * gate those mutations — the authorization primitive itself must refuse a
 * privileged session that has not enrolled TOTP / reached AAL2.
 *
 * Trust model:
 *  - `supabase.auth.getUser()` (already called by `getSessionContext`) proves
 *    the session with GoTrue;
 *  - `security_my_mfa_status()` executes under that same signed user JWT in
 *    PostgREST, so `auth.uid()` and `auth.jwt()->>'aal'` cannot be forged by
 *    the caller, and the database is the single source of truth for grace
 *    windows, grant timestamps and verified factors.
 *  - Ordinary users short-circuit locally: zero extra round-trip for them.
 *
 * Failure policy:
 *  - RPC missing (migration not applied yet)  -> allow, because no privileged
 *    MFA policy exists in the database either (coordinated rollout).
 *  - RPC present but failing / malformed      -> FAIL CLOSED for privileged
 *    accounts. A broken policy read must never silently grant admin writes.
 */

export const MFA_SETTINGS_PATH = "/settings/security";

export interface SessionMfaStatus {
  authenticated: boolean;
  enabled: boolean;
  isPrivileged: boolean;
  hasVerifiedTotp: boolean;
  currentAal: string;
  inGrace: boolean;
  enrollmentRequired: boolean;
  aal2Required: boolean;
  mfaSatisfied: boolean;
  action: MfaAction;
  graceEndsAt: string | null;
  secondsOfGraceRemaining: number;
  delegationAllowed: boolean;
}

export type MfaReadResult =
  | { kind: "uninstalled" }
  | { kind: "error"; message: string }
  | { kind: "ok"; status: SessionMfaStatus };

const ACTIONS: ReadonlySet<string> = new Set(["none", "enroll", "challenge"]);

const bool = (v: unknown): v is boolean => typeof v === "boolean";

/** Strict parser: any drift in the SQL contract fails closed (returns null). */
export function parseSessionMfaStatus(raw: unknown): SessionMfaStatus | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (
    !bool(r.enabled) ||
    !bool(r.is_privileged) ||
    !bool(r.has_verified_totp) ||
    !bool(r.in_grace) ||
    !bool(r.enrollment_required) ||
    !bool(r.aal2_required) ||
    !bool(r.mfa_satisfied) ||
    !bool(r.delegation_allowed) ||
    typeof r.action !== "string" ||
    !ACTIONS.has(r.action)
  ) {
    return null;
  }
  if (r.authenticated === false) return null;
  return {
    authenticated: true,
    enabled: r.enabled,
    isPrivileged: r.is_privileged,
    hasVerifiedTotp: r.has_verified_totp,
    currentAal: typeof r.current_aal === "string" ? r.current_aal : "aal1",
    inGrace: r.in_grace,
    enrollmentRequired: r.enrollment_required,
    aal2Required: r.aal2_required,
    mfaSatisfied: r.mfa_satisfied,
    action: r.action as MfaAction,
    graceEndsAt: typeof r.grace_ends_at === "string" ? r.grace_ends_at : null,
    secondsOfGraceRemaining:
      typeof r.seconds_of_grace_remaining === "number" && Number.isFinite(r.seconds_of_grace_remaining)
        ? Math.max(0, Math.floor(r.seconds_of_grace_remaining))
        : 0,
    delegationAllowed: r.delegation_allowed,
  };
}

/** True only when the SQL policy objects themselves are absent (pre-migration). */
export function isMfaSchemaMissing(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; message?: string; details?: string; hint?: string };
  const text = [e.message, e.details, e.hint].filter(Boolean).join(" ");
  if (!/security_(my_)?mfa_status/i.test(text)) return false;
  if (e.code === "PGRST202" || e.code === "42883") return true;
  return /could not find|does not exist|schema cache/i.test(text);
}

export async function readSessionMfaStatus(
  supabase?: SupabaseClient,
): Promise<MfaReadResult> {
  try {
    // Dynamic import: keeps the pure parsers/decisions importable without
    // pulling next/headers into the module graph (offline harness, RSC safety).
    const client = supabase ?? (await (await import("../supabase/server")).createClient());
    const { data, error } = await client.rpc("security_my_mfa_status");
    if (error) {
      if (isMfaSchemaMissing(error)) return { kind: "uninstalled" };
      return { kind: "error", message: error.message ?? "mfa status query failed" };
    }
    const status = parseSessionMfaStatus(data);
    if (!status) return { kind: "error", message: "malformed security_my_mfa_status payload" };
    return { kind: "ok", status };
  } catch (err) {
    return { kind: "error", message: err instanceof Error ? err.message : "mfa status unavailable" };
  }
}

/** Local, open-redirect-proof destination for the MFA interstitial. */
export function buildMfaUrl(action: MfaAction, next?: string | null): string {
  const safe = next ? safeLocalPath(next) : null;
  const params = new URLSearchParams();
  if (action !== "none") params.set("mode", action);
  // Never bounce straight back to the security page itself.
  if (safe && !safe.startsWith(MFA_SETTINGS_PATH)) params.set("next", safe);
  const qs = params.toString();
  return qs ? `${MFA_SETTINGS_PATH}?${qs}` : MFA_SETTINGS_PATH;
}

export type MfaGate =
  | { allow: true; status: SessionMfaStatus | null }
  | { allow: false; reason: "mfa_required" | "mfa_unavailable"; redirectTo: string; status: SessionMfaStatus | null };

/** Pure decision used by both the page/action guard and the JSON API guard. */
/** Blocked variant of the gate, narrowed via isMfaBlocked below. */
export type MfaBlockedGate = Extract<MfaGate, { allow: false }>;

/**
 * Type predicate for the blocked branch. Unlike `if (!gate.allow)`, a type
 * predicate narrows the union BOTH under the project tsconfig (strict) and
 * under bare `tsc src/lib/...` consumer harnesses that run without
 * --strictNullChecks, where boolean-literal discriminants do not narrow.
 */
export function isMfaBlocked(gate: MfaGate): gate is MfaBlockedGate {
  return !gate.allow;
}

export function decidePrivilegedMfaGate(privileged: boolean, read: MfaReadResult): MfaGate {
  if (!privileged) return { allow: true, status: null };
  if (read.kind === "uninstalled") return { allow: true, status: null };
  if (read.kind !== "ok") {
    return {
      allow: false,
      reason: "mfa_unavailable",
      redirectTo: `${MFA_SETTINGS_PATH}?e=mfa_unavailable`,
      status: null,
    };
  }
  const { status } = read;
  if (!status.enabled || !status.isPrivileged || status.mfaSatisfied) return { allow: true, status };
  return {
    allow: false,
    reason: "mfa_required",
    redirectTo: buildMfaUrl(status.action === "challenge" ? "challenge" : "enroll"),
    status,
  };
}

export function sessionIsPrivileged(ctx: SessionContext): boolean {
  return isPrivilegedAccount(ctx.profile, ctx.memberships);
}

/**
 * Decision for pages and Server Actions. Deliberately free of `next/navigation`:
 * `requireUser()` owns `redirect()` (already imported and mockable there), so
 * this module stays a pure policy + data-access boundary. Never consulted on
 * the MFA settings page itself (`requireUserForSecuritySettings`).
 */
export async function checkPrivilegedMfa(
  ctx: SessionContext,
  readStatus: () => Promise<MfaReadResult> = readSessionMfaStatus,
): Promise<MfaGate> {
  if (!sessionIsPrivileged(ctx)) return { allow: true, status: null };
  return decidePrivilegedMfaGate(true, await readStatus());
}

/** JSON equivalent for Route Handlers (no NEXT_REDIRECT inside an API). */
export async function privilegedMfaApiRefusal(
  ctx: SessionContext,
): Promise<{ status: number; body: Record<string, unknown> } | null> {
  if (!sessionIsPrivileged(ctx)) return null;
  const gate = decidePrivilegedMfaGate(true, await readSessionMfaStatus());
  if (!isMfaBlocked(gate)) return null;
  if (gate.reason === "mfa_unavailable") {
    return {
      status: 503,
      body: { error: "mfa_status_unavailable", message: "Privileged MFA policy could not be verified; refusing the operation fail-closed." },
    };
  }
  return {
    status: 423,
    body: {
      error: "mfa_required",
      action: gate.status?.action ?? "enroll",
      enrollment_url: gate.redirectTo,
      message: "Complete your authenticator enrolment or AAL2 challenge before performing this operation.",
    },
  };
}

/**
 * Rule 4 — external AI/MCP agents act through the service role with a delegated
 * user id and can never complete an interactive AAL2 challenge. Delegation to
 * a privileged human is allowed only while that human holds a verified TOTP
 * factor or is still inside the one-time initial grace window.
 */
export async function privilegedDelegationAllowedForUser(
  admin: SupabaseClient,
  userId: string,
): Promise<boolean> {
  try {
    const { data, error } = await admin.rpc("security_mfa_status", { p_user: userId, p_aal: "delegated" });
    if (error) {
      if (isMfaSchemaMissing(error)) return true;
      return false;
    }
    const status = parseSessionMfaStatus(data);
    if (!status) return false;
    return status.delegationAllowed;
  } catch {
    return false;
  }
}

// ── Single-use recovery code endpoint contract ─────────────────────────────

export const RECOVERY_CODE_ALPHABET = /^[A-Z0-9]{20}$/;

/** Accepts "xxxxx-xxxxx-xxxxx-xxxxx", spaces and lowercase; returns 20-char key. */
export function normalizeRecoveryCodeInput(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 80) return null;
  const normalized = raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return RECOVERY_CODE_ALPHABET.test(normalized) ? normalized : null;
}

export type RecoveryTranslation =
  | { ok: true; codesRemaining: number }
  | { ok: false; httpStatus: number; code: string; message: string; attemptsRemaining?: number; lockedUntil?: string | null };

/**
 * The SQL recovery RPC deliberately RETURNS refusals instead of raising, so
 * the failed-attempt counter, the 15-minute lockout and the audit row COMMIT.
 * This translates that contract into HTTP semantics without ever revealing
 * whether a submitted code once existed.
 */
export function translateRecoveryResult(raw: unknown): RecoveryTranslation {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, httpStatus: 502, code: "recovery_unavailable", message: "Recovery could not be completed. Try again shortly." };
  }
  const r = raw as Record<string, unknown>;
  if (r.reset === true && r.action === "enroll") {
    return { ok: true, codesRemaining: typeof r.codes_remaining === "number" ? r.codes_remaining : 0 };
  }
  const lockedUntil = typeof r.locked_until === "string" ? r.locked_until : null;
  if (r.error === "recovery_locked") {
    return {
      ok: false,
      httpStatus: 429,
      code: "recovery_locked",
      message: "Too many failed attempts. Recovery is temporarily locked for this account.",
      attemptsRemaining: 0,
      lockedUntil,
    };
  }
  if (r.error === "invalid_or_used_recovery_code") {
    const remaining = typeof r.attempts_remaining === "number" ? Math.max(0, r.attempts_remaining) : undefined;
    return {
      ok: false,
      httpStatus: 401,
      code: "invalid_or_used_recovery_code",
      message: "Invalid or already-used recovery code.",
      attemptsRemaining: remaining,
      lockedUntil,
    };
  }
  return { ok: false, httpStatus: 400, code: "recovery_failed", message: "Recovery could not be completed." };
}
