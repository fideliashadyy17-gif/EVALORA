/**
 * Examination security interruptions — shared, side-effect-free rules.
 *
 * Native Windows Lockdown Browser events are the only supported automatic
 * source. The native bridge reports the *resulting window state* (focus loss,
 * minimization, hidden window, full-screen exit); it does not claim to identify
 * the physical gesture that caused it. A network failure never appears here.
 */
import { attemptDeadline } from "@/lib/examDeadline";
import { manualPauseMs } from "@/lib/examPause";
import { LOCKDOWN_POLICY } from "@/lib/lockdownPolicy";

export const SECURITY_REASONS = LOCKDOWN_POLICY.interruption.all_reasons as [
  "WINDOW_FOCUS_LOST",
  "WINDOW_MINIMIZED",
  "WINDOW_HIDDEN",
  "FULLSCREEN_EXIT",
  "EXAM_WINDOW_INTERRUPTED",
];

export type SecurityReason = (typeof SECURITY_REASONS)[number];
export type SecuritySource = "lockdown_native" | "lockdown_renderer";
export type SecurityResolution = "continue" | "restart";

export interface SecurityAttemptClock {
  started_at?: string | null;
  extension_minutes?: number | string | null;
  pause_reasons?: string[] | null;
  paused_at?: string | null;
  security_deadline_at?: string | null;
}

/**
 * The deadline a candidate must actually be held to.
 *
 * After CONTINUE EXAM this is the security-resume instant; before that it is
 * the ordinary duration/window formula. Every candidate-facing route and the
 * expiry sweep reads this helper so refreshing cannot restore old time.
 */
export function authoritativeAttemptDeadline(
  exam: { duration_minutes?: number | string | null; ends_at?: string | null },
  attempt: SecurityAttemptClock,
  nowMs: number = Date.now(),
): Date {
  const override = typeof attempt.security_deadline_at === "string" ? Date.parse(attempt.security_deadline_at) : NaN;
  if (Number.isFinite(override)) return new Date(override);
  return attemptDeadline(
    exam,
    String(attempt.started_at ?? ""),
    Number(attempt.extension_minutes ?? 0),
    manualPauseMs(attempt, nowMs),
  );
}

/** Accepts only the documented reasons; unknown client strings are rejected. */
export function parseSecurityReason(value: unknown): SecurityReason | null {
  return typeof value === "string" && (SECURITY_REASONS as readonly string[]).includes(value)
    ? (value as SecurityReason)
    : null;
}

/**
 * Whole seconds remaining at the instant the server closes the attempt.
 *
 * Ceiling (never floor) is intentional: a candidate with 37:00.2 left keeps
 * 37:01 rather than losing a second to rounding. The value is capped at zero
 * and is only ever computed from the server clock.
 */
export function remainingSecondsAt(deadline: Date | number, nowMs: number): number {
  const deadlineMs = deadline instanceof Date ? deadline.getTime() : deadline;
  if (!Number.isFinite(deadlineMs) || !Number.isFinite(nowMs)) return 0;
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}

/** Human-readable label used by both administrative dashboards. */
export function securityReasonLabel(reason: string): string {
  switch (reason) {
    case "WINDOW_FOCUS_LOST":
      return "Examination window lost focus";
    case "WINDOW_MINIMIZED":
      return "Examination window was minimized";
    case "WINDOW_HIDDEN":
      return "Examination window was hidden";
    case "FULLSCREEN_EXIT":
      return "Full-screen examination mode was exited";
    case "EXAM_WINDOW_INTERRUPTED":
      return "Examination window was interrupted";
    default:
      return reason.replace(/_/g, " ").toLowerCase();
  }
}

export interface SecurityIncidentView {
  id: string;
  organization_id: string;
  exam_id: string;
  attempt_id: string;
  candidate_id: string;
  student_id: string | null;
  reason: string;
  status: string;
  detected_at: string;
  submitted_at: string;
  remaining_seconds: number;
  event_count: number;
  resolution_action: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  resolution_attempt_id: string | null;
  student_name?: string | null;
  candidate_ref?: string | null;
  exam_title?: string | null;
  organization_name?: string | null;
  attempt_status?: string | null;
  attempt_number?: number | null;
}

export interface SecurityInterruptionInput {
  attemptId: string;
  token: string;
  eventId: string;
  reason: SecurityReason;
  source: SecuritySource;
  occurredAt?: string | null;
  detail?: Record<string, unknown> | null;
}