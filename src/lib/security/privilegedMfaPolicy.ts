/**
 * Single policy definition for privileged-account TOTP MFA on EVALORA.
 *
 * OBLIGATION REMOVED — operator decision of 2026-12-20: mandatory TOTP/AAL2
 * for privileged accounts (active `super_admin` profiles and active
 * organization `owner`s) is abolished. Every administrative account signs in
 * with the usual email + password; nothing may gate, redirect or refuse a
 * session because of MFA, and machine-agent delegation is always allowed.
 * Passwords, roles, permissions and session protection are untouched.
 *
 * The pure functions below are the executable specification of that terminal
 * state, so Next.js guards, the JSON API guard, the agent-delegation path and
 * the offline test suite can never disagree again:
 *  - `computePrivilegedMfaStatus` always reports `mfaSatisfied: true` and
 *    `action: "none"` for every input (grace windows, verified factors and
 *    AAL levels no longer impose anything);
 *  - `privilegedDelegationAllowed` is always `true`;
 *  - `isPrivilegedAccount` still reports WHO is privileged — informational
 *    only, it no longer implies any obligation.
 *
 * The database side mirrors this decision in migration
 * `20261221100000_security_privileged_mfa_disabled.sql`: platform_settings
 * `security_privileged_mfa.enabled = false` (the policy's own Rule-0
 * break-glass) and the RESTRICTIVE `mfa_privileged_*` write policies are
 * dropped, so `public.security_mfa_status` returns `mfa_satisfied = true`
 * for everybody and privileged SECURITY DEFINER RPCs pass their guard.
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
  // Obligation removed (2026-12-20): the state machine always terminates in
  // the satisfied state — no enrolment, no AAL2 challenge, no grace window.
  return {
    enabled: input.enabled !== false,
    isPrivileged: input.isPrivileged,
    hasVerifiedTotp: input.hasVerifiedTotp,
    currentAal: input.currentAal,
    inGrace: false,
    enrollmentRequired: false,
    aal2Required: false,
    mfaSatisfied: true,
    action: "none",
    graceEndsAt: input.isPrivileged ? input.graceEndsAt : null,
    secondsOfGraceRemaining: 0,
  };
}

/** Machine-agent delegation of a privileged human is always allowed. */
export function privilegedDelegationAllowed(): boolean {
  return true;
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
