"use strict";

/**
 * Pure native-window interruption classification for the Windows lockdown app.
 *
 * IMPORTANT PLATFORM LIMIT: Electron/Windows does not expose a supported API
 * that identifies a three-finger precision-touchpad gesture. What IS observable
 * is the resulting top-level window state: focus loss, minimization, hiding, or
 * leaving full-screen. This module maps only those native states to an incident
 * reason. It has no network-state input at all, so connectivity loss cannot
 * become a cheating incident by construction.
 */

const REASONS = Object.freeze({
  FOCUS_LOST: "WINDOW_FOCUS_LOST",
  MINIMIZED: "WINDOW_MINIMIZED",
  HIDDEN: "WINDOW_HIDDEN",
  FULLSCREEN_EXIT: "FULLSCREEN_EXIT",
  INTERRUPTED: "EXAM_WINDOW_INTERRUPTED",
});

/**
 * Decide whether a native window signal is a reportable interruption.
 *
 * `armed` is set only after the candidate's in-progress attempt is on screen.
 * `exiting` covers intentional application shutdown/update flows. The main
 * process suppresses intentional native dialogs before calling the classifier.
 */
function classifyWindowInterruption(state) {
  if (!state || state.armed !== true || state.exiting === true) return null;
  if (state.minimized === true) return REASONS.MINIMIZED;
  if (state.visible === false) return REASONS.HIDDEN;
  if (state.fullscreenExit === true) return REASONS.FULLSCREEN_EXIT;
  if (state.focused === false) return REASONS.FOCUS_LOST;
  return null;
}

/** A short debounce only coalesces duplicate signals; it never cancels one. */
function shouldCoalesce(previous, next, windowMs = 1500) {
  if (!previous || !next) return false;
  return previous.reason === next.reason && next.at - previous.at >= 0 && next.at - previous.at < windowMs;
}

/**
 * In-memory delivery queue. The main process persists the encrypted form; this
 * object only guarantees event-id idempotency and bounded retries.
 */
function createSecurityOutbox(options = {}) {
  const maxItems = Number.isInteger(options.maxItems) ? options.maxItems : 20;
  const maxAttempts = Number.isInteger(options.maxAttempts) ? options.maxAttempts : 2000;
  const items = new Map();

  return {
    add(event) {
      if (!event || typeof event.id !== "string" || !event.id) return false;
      if (items.has(event.id)) return false;
      if (items.size >= maxItems) {
        const oldest = items.keys().next().value;
        if (oldest !== undefined) items.delete(oldest);
      }
      items.set(event.id, { ...event, attempts: 0 });
      return true;
    },
    ack(id) {
      return items.delete(id);
    },
    markAttempt(id) {
      const item = items.get(id);
      if (!item) return null;
      item.attempts += 1;
      if (item.attempts >= maxAttempts) {
        items.delete(id);
        return null;
      }
      return { ...item };
    },
    pending() {
      return [...items.values()].map((item) => ({ ...item }));
    },
    has(id) {
      return items.has(id);
    },
    size() {
      return items.size;
    },
    toJSON() {
      return this.pending();
    },
    restore(list) {
      if (!Array.isArray(list)) return;
      for (const item of list) {
        if (item && typeof item.id === "string" && typeof item.attemptId === "string" && typeof item.token === "string") {
          items.set(item.id, { ...item, attempts: Number(item.attempts) || 0 });
        }
      }
    },
  };
}

module.exports = {
  REASONS,
  classifyWindowInterruption,
  shouldCoalesce,
  createSecurityOutbox,
};