// Video supervision diagnosis.
//
// The candidate camera has several independent failure modes and they need
// different actions. Before this module they were collapsed into one string,
// which meant a transport failure and a camera refusal were reported
// identically — and the specification requires them to be reported
// separately. This module is deliberately pure: no React, no livekit-client
// runtime import, so `scripts/test-video-supervision-diagnosis.mjs` can assert
// every branch without a browser or a media server.

/**
 * Which part of video supervision went wrong — and therefore which action the
 * candidate has to take.
 *
 *   transport   the media server: an outage or a network problem; retrying is
 *               the only sensible action and device settings are irrelevant;
 *   permission  the browser refused the request: the candidate must change a
 *               site permission, whatever the device;
 *   camera      the camera itself: missing, or held open by another program;
 *   microphone  the microphone itself, for the same reasons.
 *
 * `permission` is a cause and `camera`/`microphone` are devices, so the four
 * are not a partition of one axis — they are four different remedies. Every
 * one is reachable, which `scripts/test-video-supervision-diagnosis.mjs`
 * checks rather than assumes.
 */
export type VideoIssueKind = "transport" | "camera" | "microphone" | "permission";

export interface VideoIssue {
  kind: VideoIssueKind;
  /** What the candidate reads. Names the failure and the action to take. */
  message: string;
}

/** The four classes LiveKit reports for a capture failure. */
export type MediaDeviceFailureName = "PermissionDenied" | "NotFound" | "DeviceInUse" | "Other" | undefined;

/**
 * Turn a capture failure into something the candidate can act on.
 *
 * `kind` is the device kind LiveKit was acquiring when it failed. When it is
 * absent the message names both devices rather than guessing one: telling a
 * candidate their camera is blocked when it was the microphone sends them to
 * the wrong settings panel.
 */
export function mediaDeviceIssue(failure: MediaDeviceFailureName, kind?: string): VideoIssue {
  const device = kind === "audioinput" ? "microphone" : kind === "videoinput" ? "camera" : null;
  const subject = device ?? "camera or microphone";
  switch (failure) {
    case "PermissionDenied":
      return {
        kind: "permission",
        message: `Your browser blocked access to the ${subject}. Allow it in the site permissions (the lock icon in the address bar), then choose Retry.`,
      };
    case "DeviceInUse":
      return {
        kind: device === "microphone" ? "microphone" : "camera",
        message: `The ${subject} is already in use by another application. Close the other program that is using it, then choose Retry.`,
      };
    case "NotFound":
      return {
        kind: device === "microphone" ? "microphone" : "camera",
        message: `No ${subject} was found on this device. Connect one, then choose Retry, and tell your invigilator.`,
      };
    default:
      return {
        kind: device === "microphone" ? "microphone" : "camera",
        message: `The ${subject} could not be started. Check that it is connected and not in use by another program, then choose Retry.`,
      };
  }
}

/**
 * The message for a media server that refused the connection. Kept separate
 * from `mediaDeviceIssue` so the two are never confused in the interface.
 */
export function transportIssue(detail?: string | null): VideoIssue {
  return {
    kind: "transport",
    message: `Video connection failed${detail ? ` (${detail})` : ""}. Retry or contact your invigilator.`,
  };
}

/**
 * Why capture cannot start at this origin, or `null` when it can.
 *
 * Browsers expose `navigator.mediaDevices` only in a secure context — HTTPS,
 * or `localhost` for a developer. On a plain-HTTP origin the property is
 * simply absent, so `getUserMedia` throws a TypeError rather than a permission
 * error, and the candidate is told their camera failed when the real fault is
 * the address bar.
 *
 * This is the single most likely reason a candidate sees no video in an
 * ordinary browser while EVALORA Locked Browser (which serves its own secure
 * context) works: the ordinary browser was pointed at an insecure origin.
 *
 * Kept as a function of its inputs so it is testable without a browser.
 */
export function captureUnavailableReason(env: {
  isSecureContext?: boolean;
  hasMediaDevices?: boolean;
  protocol?: string;
}): string | null {
  // A secure context is required by the specification; the media API is not
  // even defined without it. Report the address, because it is the one thing
  // the person can actually change.
  if (env.isSecureContext === false) {
    const shown = env.protocol && env.protocol !== "https:" ? env.protocol.replace(":", "") : "http";
    return `This page is open over an insecure ${shown} connection, so the browser will not allow camera access. Open the examination from an https:// address, or use EVALORA Locked Browser, then choose Retry.`;
  }
  if (env.hasMediaDevices === false) {
    return "This browser does not provide camera access (navigator.mediaDevices is unavailable). Use a current version of Chrome, Edge, Firefox or Safari, then choose Retry.";
  }
  return null;
}

/** Read the live browser environment for {@link captureUnavailableReason}. */
export function browserCaptureEnvironment(): { isSecureContext?: boolean; hasMediaDevices?: boolean; protocol?: string } {
  if (typeof window === "undefined" || typeof navigator === "undefined") return {};
  return {
    isSecureContext: window.isSecureContext,
    hasMediaDevices: typeof navigator.mediaDevices !== "undefined",
    protocol: window.location?.protocol,
  };
}
