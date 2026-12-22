/**
 * EVALORA AI CORE — server execution budget (cycle 11).
 *
 * The production postmortem of 2026-12-22 (evidence/cycle10-postmortem):
 * both assistant server actions run inside a Vercel function capped at
 * 300 s (`export const maxDuration` on BOTH AI routes). A document turn
 * that spent the whole window on authoring was killed before verification,
 * rendering, visual QC and storage — journal stuck at `started`, and the
 * composers showed a generic "could not reach the assistant" error.
 *
 * Cycle 12: the project plan was verified in the Vercel dashboard (Pro,
 * function ceiling 800 s), so the window is extended to 600 s — a measured
 * middle ground: 6 sections at Arena's observed 40–100 s/section fit inside
 * the 510 s authoring slice with the full QC reserve intact.
 *
 * This module is the single source of truth for that window:
 * - `deadlineFrom(turnStartedAt)` — one absolute deadline for the WHOLE
 *   turn (set at server-action entry, BEFORE planning, so pre-tool time
 *   counts against it too);
 * - a reserve for everything that must run AFTER authoring (content
 *   review, render, structural + visual QC, storage, final response);
 * - per-request clamps: every model call's timeout is
 *   `min(configured limit, safe remaining time including retry/backoff)`,
 *   and no new phase starts once insufficient safe time remains.
 *
 * Measured numbers (production runs 2026-12-21/22): post-authoring phases
 * (verify → render → validate → visual QC → store) took ≈ 15–30 s; a
 * section call ≈ 15–40 s; Arena planning ≈ 8 s typical, up to ~77 s of
 * pre-tool overhead observed once, and 40–100 s/section in the slow
 * window of 2026-12-22 evening (why600 s, not 300: at 100 s/section a
 * 6-section document cannot finish a 205 s authoring slice honestly).
 * Platform ceiling verified on the Vercel dashboard (cycle 12): Pro plan,
 * maxDuration allowed up to 800 s — 600 s is configured, never more.
 */

/**
 * Matches `maxDuration` on /admin/ai and /dashboard/ai — configure together
 * (all three are pinned to the same value by test-cycle11). Pro plan,
 * verified: the platform accepts up to 800 s; 600 s is the Cycle-12 window.
 */
export const FUNCTION_MAX_DURATION_MS = 600_000;

/** Serialise the final response + last journal/progress writes after storage. */
export const RESPONSE_MARGIN_MS = 15_000;

/**
 * Reserved for everything after authoring: content review (≤ 30 s clamp),
 * render + structural + visual QC (≈ 30 s measured), storage (≈ 5 s) with
 * slack. Authoring may never eat into this.
 */
export const POST_AUTHORING_RESERVE_MS = 75_000;

/** Smallest slice worth starting a new phase or model call in. */
export const MIN_OPERATION_SLICE_MS = 15_000;

/** Worst single backoff between two attempts of one call (base 500→1000 + jitter + retry-after headroom). */
export const RETRY_BACKOFF_ALLOWANCE_MS = 5_000;

/** Phase gates against the deadline (measured worst with per-call clamps). */
export const VERIFY_GATE_MS = 40_000;
export const RENDER_GATE_MS = 45_000;
export const STORE_GATE_MS = 20_000;

/** The one deadline for a whole assistant turn, from its first server line. */
export function deadlineFrom(turnStartedAt: number): number {
  return turnStartedAt + FUNCTION_MAX_DURATION_MS - RESPONSE_MARGIN_MS;
}

export function remainingMs(deadlineAt: number, now: number = Date.now()): number {
  return deadlineAt - now;
}

/** What authoring may spend: everything left except the post-authoring reserve. */
export function authoringBudgetMs(deadlineAt: number, now: number = Date.now()): number {
  return remainingMs(deadlineAt, now) - POST_AUTHORING_RESERVE_MS;
}

/**
 * Per-request timeout: the configured limit, never more than the safe
 * remaining time (retry + backoff included), never absurdly small.
 */
export function callTimeoutMs(
  configuredMs: number,
  deadlineAt: number,
  now: number = Date.now(),
): number {
  const safe = remainingMs(deadlineAt, now) - RETRY_BACKOFF_ALLOWANCE_MS;
  return Math.max(5_000, Math.min(configuredMs, safe));
}

/** Milliseconds until a row written at `updatedAt` is considered stale-killed. */
export function staleAfterMs(): number {
  return FUNCTION_MAX_DURATION_MS + 30_000;
}
