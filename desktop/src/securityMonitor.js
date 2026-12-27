"use strict";

/**
 * Pure native-window interruption classification for the Windows lockdown app.
 *
 * IMPORTANT PLATFORM LIMIT: Electron/Windows does not expose a supported API
 * that identifies a three-finger precision-touchpad gesture, nor does a plain
 * BrowserWindow event identify which application owns the foreground window.
 * A bare focus loss or full-screen change is therefore an AMBIGUOUS observation:
 * it can be a permission prompt, an operating-system surface, or another app.
 * It must not automatically sanction a candidate.
 *
 * Automatic security submission is reserved for states that prove the secure
 * window was minimized/hidden, or for an explicitly confirmed unauthorized
 * foreground application (see foregroundProbe.js). Ambiguous observations are
 * left to the existing integrity-review channel. This module has no network
 * input at all, so connectivity loss cannot become a cheating incident.
 *
 * CRITICAL WINDOWS-KEY POLICY (2026-12-03): Pressing the Windows key alone,
 * displaying the Start menu, or a transient Windows system interface appearing
 * over the examination is NEVER sufficient evidence of cheating. Only a
 * verified exit from the secure environment — the window is minimized/hidden
 * or a confirmed external unauthorized application owns the foreground — may
 * trigger automatic submission. A key press is not proof. A system interface
 * is not proof.
 *
 * CTRL+ALT+DELETE / SECURE ATTENTION SEQUENCE (2026-12-03): Ctrl+Alt+Delete
 * is a Windows Secure Attention Sequence (SAS) handled at the kernel/Winlogon
 * level. No ordinary Win32/Electron application — regardless of kiosk:true,
 * alwaysOnTop:true, frame:false, or globalShortcut registration — can
 * intercept, suppress, or cancel this sequence. Pressing Ctrl+Alt+Delete
 * itself produces only a temporary focus loss (WINDOW_FOCUS_LOST), which is
 * REVIEW-only and never auto-submits. If Winlogon shows its secure desktop
 * (Lock / Switch user / Sign out / Task Manager), the examination window
 * remains intact with answers preserved; the candidate can dismiss the overlay
 * (Esc) and continue. Selecting Task Manager or another external app via that
 * menu is a genuine unauthorized-application access and remains subject to
 * existing security controls when foreground probing is available. Stronger
 * prevention of the SAS screen requires OS-level Assigned Access / Kiosk
 * single-app configuration, not an application workaround.
 */

const REASONS = Object.freeze({
  FOCUS_LOST: "WINDOW_FOCUS_LOST",
  MINIMIZED: "WINDOW_MINIMIZED",
  HIDDEN: "WINDOW_HIDDEN",
  FULLSCREEN_EXIT: "FULLSCREEN_EXIT",
  INTERRUPTED: "EXAM_WINDOW_INTERRUPTED",
});

// Shared policy values (single source: lockdown/policy.json).
const { POLICY } = require("./policy");
const AUTO_SUBMIT_REASONS = new Set(POLICY.interruption.auto_submit_reasons);
const HARMLESS_REASONS = new Set(POLICY.interruption.harmless_reasons);

const OBSERVATION = Object.freeze({
  SECURITY: "security",
  REVIEW: "review",
  IGNORE: "ignore",
});

// Interactive Windows programs that live under C:\Windows but are still
// applications a candidate could use to leave the examination. Unknown
// Windows-owned surfaces are deliberately review-only, not automatic
// violations: legitimate permission, authorization and shell dialogs must
// never destroy an examination.
const INTERACTIVE_WINDOWS_APPS = new Set([
  "cmd.exe",
  "powershell.exe",
  "pwsh.exe",
  "taskmgr.exe",
  "notepad.exe",
  "mspaint.exe",
  "write.exe",
  "regedit.exe",
  "mmc.exe",
  "control.exe",
  "iexplore.exe",
  "wscript.exe",
  "cscript.exe",
  "mshta.exe",
  "rundll32.exe",
  "regsvr32.exe",
  "msiexec.exe",
  "windowsterminal.exe",
  "wt.exe",
  "calc.exe",
]);

// Windows shell transient overlays that appear when the Windows key alone is
// pressed (Start menu) or a temporary system UI is shown. These are explicitly
// NOT evidence of cheating and must never cause automatic submission. Includes
// the Windows 11 Start host, Search host, Shell Experience host, and the
// Explorer taskbar/Start surface on Windows 10. A temporary overlay must be
// distinguishable from a candidate actively opening File Explorer to browse;
// without additional evidence of external resource access, explorer/start
// surfaces are review-only. Only a confirmed non-Windows application or an
// explicitly interactive tool (Task Manager, cmd, etc.) proves a bypass.
const WINDOWS_TRANSIENT_SHELL_APPS = new Set([
  "startmenuexperiencehost.exe",
  "shellexperiencehost.exe",
  "searchhost.exe",
  "searchui.exe",
  "searchindexer.exe",
  "applicationframehost.exe",
  "systemsettings.exe",
  "sihost.exe",
  "lockapp.exe",
  "textinputhost.exe",
  "shellexperiencehost.exe",
  "taskbar.exe",
  "explorer.exe",
  "startmenu.exe",
  "shellhost.exe",
]);

function normalizeProcessName(value) {
  const raw = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!raw) return "";
  return raw.endsWith(".exe") ? raw : `${raw}.exe`;
}

function isWindowsSystemPath(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  const v = value.trim().toLowerCase();
  // Case-insensitive C:\Windows prefix. A plain C:\Windows occurrence is not
  // enough — we require a word boundary or a path separator so C:\WindowsApps
  // is not treated as system. Both \ and / separators are accepted.
  return /^[a-z]:\\windows(\b|[\\/])/i.test(value.trim());
}

/**
 * Classify what the native window state can actually prove.
 *
 * - minimized/hidden: the secure window is no longer available to the
 *   candidate, so the security procedure may run.
 * - focus loss/full-screen exit: ambiguous; record for review, do not sanction.
 * - anything else: no observation.
 *
 * Windows key alone → blur → WINDOW_FOCUS_LOST is explicitly REVIEW, never
 * SECURITY. This is the critical false-positive correction: the Start menu
 * appearing over the examination is not proof of bypass.
 */
function classifyWindowObservation(state) {
  if (!state || state.armed !== true || state.exiting === true) {
    return { action: OBSERVATION.IGNORE, reason: null };
  }
  if (state.minimized === true && AUTO_SUBMIT_REASONS.has(REASONS.MINIMIZED)) {
    return { action: OBSERVATION.SECURITY, reason: REASONS.MINIMIZED };
  }
  if (state.visible === false && AUTO_SUBMIT_REASONS.has(REASONS.HIDDEN)) {
    return { action: OBSERVATION.SECURITY, reason: REASONS.HIDDEN };
  }
  if (state.fullscreenExit === true && HARMLESS_REASONS.has(REASONS.FULLSCREEN_EXIT)) {
    return { action: OBSERVATION.REVIEW, reason: REASONS.FULLSCREEN_EXIT };
  }
  if (state.focused === false && HARMLESS_REASONS.has(REASONS.FOCUS_LOST)) {
    return { action: OBSERVATION.REVIEW, reason: REASONS.FOCUS_LOST };
  }
  return { action: OBSERVATION.IGNORE, reason: null };
}

/**
 * Backward-compatible security-only view: ambiguous focus/full-screen events
 * deliberately return null. Only a confirmed window exit is a security reason.
 */
function classifyWindowInterruption(state) {
  const observation = classifyWindowObservation(state);
  return observation.action === OBSERVATION.SECURITY ? observation.reason : null;
}

/**
 * Decide whether the Windows foreground owner is an unauthorized application.
 *
 * The probe is evidence, not an accusation by itself:
 * - our own process (permission bubbles/dialogs) is ignored;
 * - a transient Windows shell overlay (Start menu from Windows key) is review-only;
 * - an external non-Windows application, or a known interactive Windows app
 *   such as Task Manager, Command Prompt, PowerShell, or a browser, confirms
 *   that the candidate left the secure window;
 * - Windows system surfaces and unknown/unreadable owners are review-only.
 */
function classifyForegroundWindow(info, ownPid) {
  if (!info || info.available !== true) {
    return { action: OBSERVATION.REVIEW, reason: "FOREGROUND_UNVERIFIED", classification: "ambiguous" };
  }
  const pid = Number(info.pid);
  const self = Number(ownPid);
  if (Number.isInteger(pid) && Number.isInteger(self) && pid === self) {
    return { action: OBSERVATION.IGNORE, reason: "OWN_WINDOW", classification: "legitimate" };
  }

  const name = normalizeProcessName(info.process);
  const processPath = typeof info.path === "string" ? info.path.trim() : "";

  // CRITICAL: Windows key → Start menu transient overlay is NEVER security.
  // This must be checked BEFORE the interactive set so explorer/start hosts
  // are not misclassified as unauthorized. A key press is not proof.
  if (name && WINDOWS_TRANSIENT_SHELL_APPS.has(name)) {
    return {
      action: OBSERVATION.REVIEW,
      reason: "WINDOWS_SHELL_OVERLAY",
      classification: "transient_system_ui",
    };
  }

  if (name && INTERACTIVE_WINDOWS_APPS.has(name) && AUTO_SUBMIT_REASONS.has(REASONS.INTERRUPTED)) {
    return {
      action: OBSERVATION.SECURITY,
      reason: REASONS.INTERRUPTED,
      classification: "unauthorized_application",
    };
  }
  if (processPath && !isWindowsSystemPath(processPath) && AUTO_SUBMIT_REASONS.has(REASONS.INTERRUPTED)) {
    return {
      action: OBSERVATION.SECURITY,
      reason: REASONS.INTERRUPTED,
      classification: "unauthorized_application",
    };
  }
  return {
    action: OBSERVATION.REVIEW,
    reason: processPath ? "WINDOWS_SYSTEM_WINDOW" : "FOREGROUND_UNVERIFIED",
    classification: "ambiguous",
  };
}

/** A short debounce only coalesces duplicate signals; it never cancels one. */
function shouldCoalesce(previous, next, windowMs = POLICY.interruption.coalesce_ms) {
  if (!previous || !next) return false;
  return previous.reason === next.reason && next.at - previous.at >= 0 && next.at - previous.at < windowMs;
}

/**
 * In-memory delivery queue. The main process persists the encrypted form; this
 * object only guarantees event-id idempotency and bounded retries.
 */
function createSecurityOutbox(options = {}) {
  const maxItems = Number.isInteger(options.maxItems) ? options.maxItems : POLICY.interruption.outbox_max_items;
  const maxAttempts = Number.isInteger(options.maxAttempts) ? options.maxAttempts : POLICY.interruption.outbox_max_attempts;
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
  OBSERVATION,
  classifyWindowObservation,
  classifyWindowInterruption,
  classifyForegroundWindow,
  shouldCoalesce,
  createSecurityOutbox,
  WINDOWS_TRANSIENT_SHELL_APPS,
  INTERACTIVE_WINDOWS_APPS,
};
