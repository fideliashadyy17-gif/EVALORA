"use strict";
/**
 * Manual pause state for examinations — the shared rules every surface reads.
 *
 * Three pause reasons exist on the platform and they are tracked separately:
 *
 *   CONNECTION_PAUSE — automatic, from a confirmed internet outage
 *     (migration 0099, src/lib/connectionLost.ts): attempt reason
 *     'connection', anchored at the last server-confirmed heartbeat. While it
 *     is open the countdown is frozen and NO timeout handler may submit the
 *     attempt; the candidate's own return clears it and the paused duration
 *     joins `extension_minutes`, so remaining time continues from the moment
 *     of disconnection. Short outages additionally ride the 0097 presence
 *     credit rail (exam_connection_events), which the ledger deduplicates.
 *   ASSESSMENT_PAUSE — the organizer paused the whole examination
 *     (`exams.status = 'paused'`, attempt reason 'assessment').
 *   STUDENT_PAUSE — the organizer paused one student (attempt reason
 *     'student').
 *
 * The two MANUAL reasons live in `exam_attempts.pause_reasons` (migration
 * 0098) and share ONE window: `paused_at` is set when the first reason opens
 * and credit is computed when the LAST reason clears, so overlapping pauses
 * (a student paused individually during an assessment-wide pause) are credited
 * exactly once. An attempt is paused when its reasons array is non-empty —
 * its `status` stays `in_progress` so every existing submitted-check keeps
 * working untouched.
 *
 * Time preservation rides the existing extension rail:
 *   • while a manual pause is OPEN, deadline consumers add the live elapsed
 *     pause via `manualPauseMs` (the countdown freezes);
 *   • when the last reason clears, the database RPC folds the paused duration
 *     into `extension_minutes` (rounded up to whole minutes, student-favour),
 *     after which `manualPauseMs` is 0 and the extension carries the time.
 *
 * Pure functions only: no DOM, no database, no clock of their own.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAUSE_REASONS = exports.CONNECTION_PAUSE_REASON = exports.MANUAL_PAUSE_REASONS = void 0;
exports.parsePauseReasons = parsePauseReasons;
exports.parseAllPauseReasons = parseAllPauseReasons;
exports.hasConnectionPause = hasConnectionPause;
exports.hasOrganizerPause = hasOrganizerPause;
exports.isManuallyPaused = isManuallyPaused;
exports.manualPauseMs = manualPauseMs;
exports.effectiveExtensionMs = effectiveExtensionMs;
exports.pauseNoticeKind = pauseNoticeKind;
/** The manual (organizer-owned) pause reasons stored in `exam_attempts.pause_reasons`. */
exports.MANUAL_PAUSE_REASONS = ["assessment", "student"];
/**
 * The AUTOMATIC pause reason (migration 0099): the server confirmed the
 * candidate's device went silent. A connection pause freezes the deadline
 * exactly like a manual one and is cleared only by the candidate's own
 * authenticated return — never by an organizer action, and it can never
 * cancel an organizer pause either. Disconnection is an interrupted attempt,
 * not a completed one: no timeout handler may submit a paused attempt.
 */
exports.CONNECTION_PAUSE_REASON = "connection";
/** Every pause reason that can appear in `exam_attempts.pause_reasons`. */
exports.PAUSE_REASONS = ["assessment", "student", exports.CONNECTION_PAUSE_REASON];
/** Normalizes the stored reasons array: only known reasons, deduplicated, in a stable order. */
function parsePauseReasons(value) {
    if (!Array.isArray(value))
        return [];
    const set = new Set();
    for (const entry of value) {
        if (entry === "assessment" || entry === "student")
            set.add(entry);
    }
    return exports.MANUAL_PAUSE_REASONS.filter((reason) => set.has(reason));
}
/** Every open pause reason, manual or automatic, normalized and deduplicated. */
function parseAllPauseReasons(value) {
    if (!Array.isArray(value))
        return [];
    const set = new Set();
    for (const entry of value) {
        if (entry === "assessment" || entry === "student" || entry === exports.CONNECTION_PAUSE_REASON)
            set.add(entry);
    }
    return exports.PAUSE_REASONS.filter((reason) => set.has(reason));
}
/** True while the automatic CONNECTION_LOST pause is open on this attempt. */
function hasConnectionPause(attempt) {
    return parseAllPauseReasons(attempt?.pause_reasons).includes(exports.CONNECTION_PAUSE_REASON);
}
/** True while at least one ORGANIZER-owned reason is open (notice/409 semantics). */
function hasOrganizerPause(attempt) {
    return parsePauseReasons(attempt?.pause_reasons).length > 0;
}
/**
 * True when ANY pause reason — organizer or connection — is open. Every
 * freeze gate (deadline math, sweep exclusion, composition block) keys off
 * this, so a disconnected candidate's attempt is structurally excluded from
 * every timeout handler while its pause is open. The name is historical: the
 * organizer reasons arrived first (0098), the automatic one in 0099.
 */
function isManuallyPaused(attempt) {
    return parseAllPauseReasons(attempt?.pause_reasons).length > 0;
}
/**
 * Milliseconds this attempt has been manually paused and not yet credited.
 *
 * Zero unless a pause is open with a readable `paused_at`. Negative clocks
 * collapse to zero; an open pause with an unreadable instant also yields zero
 * (the attempt is still paused — composition stays blocked — but no time is
 * invented for the deadline).
 */
function manualPauseMs(attempt, nowMs) {
    if (!isManuallyPaused(attempt))
        return 0;
    const raw = attempt?.paused_at;
    if (typeof raw !== "string" || raw.trim() === "")
        return 0;
    const pausedAt = Date.parse(raw);
    if (!Number.isFinite(pausedAt) || !Number.isFinite(nowMs))
        return 0;
    return Math.max(0, nowMs - pausedAt);
}
/**
 * The extension to use for deadline math, in minutes-equivalent milliseconds:
 * the stored extension plus the live (uncredited) manual pause. Every deadline
 * consumer — save, submit, state, sweep, monitoring — adds this, so a paused
 * attempt's countdown freezes WITHOUT touching the official deadline rule and
 * without a parallel timer: when the pause resumes, the RPC moves the paused
 * duration into `extension_minutes` and this helper returns to the stored
 * value with no discontinuity.
 */
function effectiveExtensionMs(attempt, nowMs) {
    const stored = Number(attempt?.extension_minutes ?? 0);
    const storedMs = Number.isFinite(stored) && stored > 0 ? Math.floor(stored) * 60_000 : 0;
    return storedMs + manualPauseMs(attempt, nowMs);
}
/**
 * Which pause a student-facing notice should name. Assessment-wide first (it
 * is the more informative message), then individual. Connection pauses are
 * NOT here — the presence UI owns that banner.
 */
function pauseNoticeKind(attempt) {
    const reasons = parsePauseReasons(attempt?.pause_reasons);
    if (reasons.includes("assessment"))
        return "assessment";
    if (reasons.includes("student"))
        return "student";
    return null;
}
