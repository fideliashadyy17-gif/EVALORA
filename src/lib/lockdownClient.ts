import { LOCKDOWN_POLICY } from "./lockdownPolicy";

export interface NativeSecurityEvent {
  event_id: string;
  attempt_id?: string;
  reason: string;
  occurred_at: string;
}

interface SecureLockdownBridge {
  appVersion?: string;
  platform?: string;
  getAttestation?: (examCode: string, context: Record<string, unknown>, challenge?: Record<string, unknown>) => Promise<unknown>;
  getIdentity?: () => Promise<{ platform?: string; app_version?: string; public_key_pem?: string }>;
  armSecurity?: (attemptId: string, token: string) => Promise<{ armed: boolean }>;
  disarmSecurity?: () => Promise<{ armed: boolean }>;
  onSecurityEvent?: (callback: (event: NativeSecurityEvent) => void) => () => void;
}

function secureBridge(): SecureLockdownBridge | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { __EVALORA_SECURE_LOCKDOWN__?: SecureLockdownBridge }).__EVALORA_SECURE_LOCKDOWN__ ?? null;
}

/** Public, non-sensitive bridge metadata used for candid diagnostics. */
export function secureBrowserVersion(): string {
  return secureBridge()?.appVersion || "unknown";
}

/** Remove anything that could be a key, nonce, signature or bearer token. */
export function sanitizeAttestationDetail(detail: string): string {
  return detail
    .replace(/-----[A-Z ]+-----/g, "[redacted]")
    .replace(/[A-Za-z0-9_+/=-]{32,}/g, "[redacted]")
    .replace(/\s+/g, " ")
    .slice(0, 180);
}

export class AttestationStepError extends Error {
  readonly step: string;
  readonly appVersion: string;
  constructor(step: string, reason: string, appVersion: string) {
    super(`[${step}] ${sanitizeAttestationDetail(reason)} · app v${appVersion}`);
    this.name = "AttestationStepError";
    this.step = step;
    this.appVersion = appVersion;
  }
}

export interface CollectedLockdownAttestation {
  proof: Record<string, unknown>;
  appVersion: string;
  platform: string;
  step: string;
}

const PROOF_FIELDS = ["challenge_id", "nonce", "expires_at", "exam_code", "candidate_binding", "session_id", "platform", "app_version", "signature"];

function isProofShape(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value) &&
    PROOF_FIELDS.every((field) => typeof (value as Record<string, unknown>)[field] === "string" &&
      ((value as Record<string, unknown>)[field] as string).length > 0));
}

const BRIDGE_IDENTITY_TIMEOUT_MS = 15_000;
const BRIDGE_ATTESTATION_TIMEOUT_MS = 25_000;

function withBridgeTimeout<T>(promise: Promise<T>, ms: number, label: string, appVersion: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms (app v${appVersion})`));
    }, ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

/**
 * Full client-side attestation trace with exact step diagnostics (no secrets):
 *  1/4 bridge presence, 2/4 native identity, 3/4 server challenge (native
 *  HTTP first, WebView fetch fallback when the native transport is blocked),
 *  4/4 native Ed25519 signature. The server still verifies and consumes the
 *  one-time challenge; no client assertion is ever minted.
 */
export async function collectLockdownAttestation(
  examCode: string,
  candidateContext: LockdownCandidateContext,
  candidateBinding?: string,
): Promise<CollectedLockdownAttestation> {
  const api = secureBridge();
  const appVersion = api?.appVersion || "unknown";
  if (!api || typeof api.getAttestation !== "function") {
    throw new AttestationStepError("step 1/4 native bridge", "native application bridge is not available", appVersion);
  }
  const platform = api.platform || "unknown";
  const normalizedExam = examCode.trim().toUpperCase();
  const binding = candidateBinding || await createLockdownCandidateBinding(candidateContext);

  let identity: { platform?: string; app_version?: string; public_key_pem?: string } | null = null;
  if (typeof api.getIdentity === "function") {
    try {
      identity = await withBridgeTimeout(api.getIdentity(), BRIDGE_IDENTITY_TIMEOUT_MS, "getIdentity", appVersion);
    } catch (error) {
      throw new AttestationStepError("step 2/4 native identity",
        error instanceof Error ? error.message : "device identity unavailable", appVersion);
    }
    if (!identity?.public_key_pem || !identity.public_key_pem.startsWith("-----BEGIN PUBLIC KEY-----") ||
        (identity.app_version && identity.app_version !== appVersion)) {
      throw new AttestationStepError("step 2/4 native identity", "device identity is incomplete", appVersion);
    }
  }

  const nativeContext = { ...candidateContext, candidate_binding: binding };
  let proof: unknown;
  try {
    proof = await withBridgeTimeout(api.getAttestation(normalizedExam, nativeContext), BRIDGE_ATTESTATION_TIMEOUT_MS, "getAttestation", appVersion);
  } catch (error) {
    const nativeReason = error instanceof Error ? error.message : "native challenge request failed";
    if (/\[step 3\/3 native signature\]/.test(nativeReason)) {
      throw new AttestationStepError("step 4/4 native signature", nativeReason, appVersion);
    }
    // Only a challenge-transport failure may be retried via the WebView's own
    // HTTPS fetch (same TLS/network path that loaded this page). Identity and
    // signature errors are never retried or bypassed.
    const transportFailure = /step 2\/3 challenge|challenge request|network request failed|HttpURLConnection|SSL|Socket|timeout|status\)/i.test(nativeReason);
    if (!transportFailure || !identity?.public_key_pem || typeof fetch !== "function") {
      throw new AttestationStepError("step 3/4 native challenge", nativeReason, appVersion);
    }
    let challenge: Record<string, unknown>;
    try {
      const response = await fetch("/api/exam/lockdown/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exam_code: normalizedExam,
          candidate_binding: binding,
          session_id: candidateContext.guest_key || candidateContext.candidate_code || "",
          public_key_pem: identity.public_key_pem,
          platform: identity.platform || platform,
          app_version: identity.app_version || appVersion,
        }),
        cache: "no-store",
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.challenge_id) {
        throw new Error(body?.error || `challenge request returned HTTP ${response.status}`);
      }
      challenge = body as Record<string, unknown>;
    } catch (error) {
      throw new AttestationStepError("step 3/4 WebView challenge",
        `${error instanceof Error ? error.message : "challenge request failed"} (native transport: ${nativeReason})`, appVersion);
    }
    if (challenge.exam_code !== normalizedExam || challenge.candidate_binding !== binding ||
        challenge.platform !== (identity.platform || platform) ||
        challenge.app_version !== (identity.app_version || appVersion)) {
      throw new AttestationStepError("step 3/4 WebView challenge", "challenge does not match this candidate, exam or app version", appVersion);
    }
    try {
      proof = await withBridgeTimeout(api.getAttestation(normalizedExam, nativeContext, challenge), BRIDGE_ATTESTATION_TIMEOUT_MS, "getAttestation(challenge)", appVersion);
    } catch (error) {
      throw new AttestationStepError("step 4/4 native signature",
        error instanceof Error ? error.message : "native signature failed", appVersion);
    }
  }

  if (!isProofShape(proof)) {
    throw new AttestationStepError("step 4/4 native signature", "native bridge did not return a signed challenge proof", appVersion);
  }
  return { proof, appVersion, platform, step: identity ? "step 4/4 native signature (WebView challenge)" : "step 4/4 native signature" };
}

/** Arm native interruption reporting for the current in-progress attempt. */
export async function armNativeSecurity(attemptId: string, token: string): Promise<boolean> {
  try {
    const result = await secureBridge()?.armSecurity?.(attemptId, token);
    return Boolean(result?.armed);
  } catch {
    return false;
  }
}

export async function disarmNativeSecurity(): Promise<void> {
  try {
    await secureBridge()?.disarmSecurity?.();
  } catch {
    // The window may already be closing.
  }
}

/**
 * Renderer fallback delivery. The main process owns the durable outbox, but the
 * page may still hold the attempt token when a native event arrives. Sending
 * the same event id is safe: the server deduplicates it to one incident.
 */
export async function reportSecurityInterruption(input: NativeSecurityEvent & { attempt_id: string; token: string }): Promise<boolean> {
  try {
    const response = await fetch("/api/exam/security/interruption", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${input.token}` },
      body: JSON.stringify({
        attempt_id: input.attempt_id,
        token: input.token,
        event_id: input.event_id,
        reason: input.reason,
        occurred_at: input.occurred_at,
      }),
      keepalive: true,
    });
    return response.ok;
  } catch {
    // The native outbox remains the durable delivery path.
    return false;
  }
}

/** Subscribe to native window-interruption notifications. Returns unsubscribe. */
export function onNativeSecurityEvent(callback: (event: NativeSecurityEvent) => void): () => void {
  try {
    return secureBridge()?.onSecurityEvent?.(callback) ?? (() => {});
  } catch {
    return () => {};
  }
}

/** Client-side hints for the Secure Browser UI. Admission never trusts these hints. */
export function isSecureBrowserEnvironment(): boolean {
  if (typeof window === "undefined") return false;
  const api = (window as unknown as { __EVALORA_SECURE_LOCKDOWN__?: { getAttestation?: unknown } }).__EVALORA_SECURE_LOCKDOWN__;
  return Boolean(api && typeof api.getAttestation === "function");
}

export type LockdownCandidateContext = {
  first_name?: string;
  last_name?: string;
  class_id?: string;
  class_name?: string;
  guest_key?: string;
  candidate_code?: string;
  identity?: Record<string, unknown>;
};

function normalized(value: unknown): string {
  return typeof value === "string" ? value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase() : "";
}

function canonicalCandidateContext(context: LockdownCandidateContext): string {
  const identity = Object.fromEntries(
    Object.entries(context.identity ?? {})
      .filter(([key]) => key !== "lockdown_attestation")
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => [key, normalized(value)]),
  );
  return JSON.stringify([
    LOCKDOWN_POLICY.attestation.candidate_tag,
    normalized(context.first_name), normalized(context.last_name), normalized(context.class_id),
    normalized(context.class_name), normalized(context.guest_key), normalized(context.candidate_code), identity,
  ]);
}

export async function createLockdownCandidateBinding(context: LockdownCandidateContext): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalCandidateContext(context)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function persistSecureBrowserState(): void {
  // UI-only compatibility shim. No storage/cookie marker is written or treated as proof.
}

export function extractCleanExamCode(searchParams?: URLSearchParams | null): string {
  const sp = searchParams || (typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null);
  if (!sp) return "";
  return (sp.get("code") || sp.get("^code") || sp.get("exam") || sp.get("^exam") || "")
    .replace(/\^+$/, "").trim().toUpperCase();
}
