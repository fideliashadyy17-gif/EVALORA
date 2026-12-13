/**
 * Single policy definition for mandatory TOTP MFA on privileged EVALORA
 * accounts (active `super_admin` profiles and active organization `owner`s).
 *
 * This pure function is the executable specification. The SQL source of truth
 * (`public.security_mfa_status` in migration
 * `20261213120000_security_privileged_mfa_totp.sql`) implements the SAME state
 * machine so that Next.js guards, PostgREST RLS, SECURITY DEFINER RPCs and the
 * browser acceptance suite can never disagree.
 *
 * Rules (deliberate, in priority order):
 *  0. Policy disabled in platform_settings → nobody is gated (break-glass
 *     switch, itself writable only by an AAL2 super admin).
 *  1. Ordinary users (teachers, supervisors, students, org admins, founders…)
 *     are NEVER gated: `mfaSatisfied` is always true for them.
 *  2. A privileged user WITH a verified TOTP factor must hold an `aal2`
 *     session — immediately, even during the grace window. A stolen password
 *     (aal1) never suffices once MFA exists.
 *  3. A privileged user WITHOUT verified TOTP must enrol (`action: "enroll"`),
 *     EXCEPT accounts that were already privileged when enforcement was
 *     activated: they get a 7-day grace window (`inGrace`) so no existing
 *     administrator is locked out. Users promoted AFTER activation receive no
 *     grace. During grace the UI shows a countdown banner; after it, every
 *     privileged page, server action, API and database write is refused until
 *     enrolment completes. Enrolment, challenge and recovery routes always
 *     stay reachable, so enforcement can never deadlock.
 *  4. Machine-agent delegation (`sessionContextForUser`) cannot perform an
 *     interactive AAL2 challenge: a privileged human may only be delegated to
 *     when they hold a verified TOTP factor (or are still inside their initial
 *     grace window). An unenrolled owner therefore cannot use the agent path
 *     to bypass mandatory enrolment.
 */

export type MfaAction = "none" | "enroll" | "challenge";

export interface PrivilegedMfaInput {
  enabled?: boolean;
  isPrivileged: boolean;
  /** When the account first held its current privileged status (ISO). */
  privilegedSince: string | null;
  hasVerifiedTotp: boolean;
  /** `aal` claim of the caller's JWT, or "delegated" for machine agents. */
  currentAal: string;
  /** When enforcement was activated (ISO). */
  enforcedAt: string;
  /** End of the initial grace window for pre-existing privileged users (ISO). */
  graceEndsAt: string;
  now: string;
}

export interface PrivilegedMfaStatus {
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
}

export function computePrivilegedMfaStatus(input: PrivilegedMfaInput): PrivilegedMfaStatus {
  const base = {
    enabled: input.enabled !== false,
    isPrivileged: input.isPrivileged,
    hasVerifiedTotp: input.hasVerifiedTotp,
    currentAal: input.currentAal,
    graceEndsAt: input.isPrivileged ? input.graceEndsAt : null,
  };
  const satisfied: PrivilegedMfaStatus = {
    ...base,
    inGrace: false,
    enrollmentRequired: false,
    aal2Required: false,
    mfaSatisfied: true,
    action: "none",
    secondsOfGraceRemaining: 0,
  };
  if (input.enabled === false || !input.isPrivileged) return satisfied;

  const nowMs = Date.parse(input.now);
  const enforcedMs = Date.parse(input.enforcedAt);
  const graceEndMs = Date.parse(input.graceEndsAt);
  const sinceMs = input.privilegedSince ? Date.parse(input.privilegedSince) : Number.NaN;
  // A privileged account with NO recorded grant date is treated as newly
  // promoted (fail-safe: no grace) rather than as grandfathered.
  const preExisting = Number.isFinite(sinceMs) && Number.isFinite(enforcedMs) && sinceMs <= enforcedMs;
  const inGrace = preExisting && Number.isFinite(graceEndMs) && nowMs < graceEndMs;

  if (input.hasVerifiedTotp) {
    const aal2Required = input.currentAal !== "aal2";
    return {
      ...base,
      inGrace,
      enrollmentRequired: false,
      aal2Required,
      mfaSatisfied: !aal2Required,
      action: aal2Required ? "challenge" : "none",
      secondsOfGraceRemaining: inGrace ? Math.max(0, Math.floor((graceEndMs - nowMs) / 1000)) : 0,
    };
  }

  return {
    ...base,
    inGrace,
    enrollmentRequired: !inGrace,
    aal2Required: false,
    mfaSatisfied: inGrace,
    action: "enroll",
    secondsOfGraceRemaining: inGrace ? Math.max(0, Math.floor((graceEndMs - nowMs) / 1000)) : 0,
  };
}

/** Rule 4 — external agent / machine delegation of a privileged human. */
export function privilegedDelegationAllowed(input: PrivilegedMfaInput): boolean {
  if (input.enabled === false || !input.isPrivileged) return true;
  const status = computePrivilegedMfaStatus({ ...input, currentAal: "delegated" });
  return status.hasVerifiedTotp || status.inGrace;
}

/** True when a profile + active memberships make the account privileged. */
export function isPrivilegedAccount(
  profile: { platform_role?: string | null; status?: string | null } | null,
  memberships: { role?: string | null }[],
): boolean {
  if (!profile || (profile.status != null && profile.status !== "active")) return false;
  if (profile.platform_role === "super_admin") return true;
  // `school_founder` is a deliberately READ-ONLY oversight role in EVALORA
  // (every write policy carries NOT access_is_founder()); it is not an owner.
  return memberships.some((m) => m.role === "owner");
}
