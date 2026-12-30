"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SECURITY_REASONS = void 0;
exports.authoritativeAttemptDeadline = authoritativeAttemptDeadline;
exports.parseSecurityReason = parseSecurityReason;
exports.remainingSecondsAt = remainingSecondsAt;
exports.securityReasonLabel = securityReasonLabel;
/**
 * Examination security interruptions — shared, side-effect-free rules.
 *
 * Native Windows Lockdown Browser events are the only supported automatic
 * source. The native bridge reports the *resulting window state* (focus loss,
 * minimization, hidden window, full-screen exit); it does not claim to identify
 * the physical gesture that caused it. A network failure never appears here.
 */
const examDeadline_1 = require("@/lib/examDeadline");
const examPause_1 = require("@/lib/examPause");
const lockdownPolicy_1 = require("@/lib/lockdownPolicy");
exports.SECURITY_REASONS = lockdownPolicy_1.LOCKDOWN_POLICY.interruption.all_reasons;
/**
 * The deadline a candidate must actually be held to.
 *
 * After CONTINUE EXAM this is the security-resume instant; before that it is
 * the ordinary duration/window formula. Every candidate-facing route and the
 * expiry sweep reads this helper so refreshing cannot restore old time.
 */
function authoritativeAttemptDeadline(exam, attempt, nowMs = Date.now()) {
    const override = typeof attempt.security_deadline_at === "string" ? Date.parse(attempt.security_deadline_at) : NaN;
    if (Number.isFinite(override))
        return new Date(override);
    return (0, examDeadline_1.attemptDeadline)(exam, String(attempt.started_at ?? ""), Number(attempt.extension_minutes ?? 0), (0, examPause_1.manualPauseMs)(attempt, nowMs));
}
/** Accepts only the documented reasons; unknown client strings are rejected. */
function parseSecurityReason(value) {
    return typeof value === "string" && exports.SECURITY_REASONS.includes(value)
        ? value
        : null;
}
/**
 * Whole seconds remaining at the instant the server closes the attempt.
 *
 * Ceiling (never floor) is intentional: a candidate with 37:00.2 left keeps
 * 37:01 rather than losing a second to rounding. The value is capped at zero
 * and is only ever computed from the server clock.
 */
function remainingSecondsAt(deadline, nowMs) {
    const deadlineMs = deadline instanceof Date ? deadline.getTime() : deadline;
    if (!Number.isFinite(deadlineMs) || !Number.isFinite(nowMs))
        return 0;
    return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}
/** Human-readable label used by both administrative dashboards. */
function securityReasonLabel(reason) {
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
