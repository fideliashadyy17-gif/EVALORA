import { LOCKDOWN_POLICY } from "./lockdownPolicy";

export interface NativeSecurityEvent {
  event_id: string;
  attempt_id?: string;
  reason: string;
  occurred_at: string;
}

interface SecureLockdownBridge {
  getAttestation?: unknown;
  armSecurity?: (attemptId: string, token: string) => Promise<{ armed: boolean }>;
  disarmSecurity?: () => Promise<{ armed: boolean }>;
  onSecurityEvent?: (callback: (event: NativeSecurityEvent) => void) => () => void;
}

function secureBridge(): SecureLockdownBridge | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { __EVALORA_SECURE_LOCKDOWN__?: SecureLockdownBridge }).__EVALORA_SECURE_LOCKDOWN__ ?? null;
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
