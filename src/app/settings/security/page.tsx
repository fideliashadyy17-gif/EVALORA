import type { Metadata } from "next";
import { AuthShell } from "@/components/AuthShell";
import { MfaSecurityCenter } from "@/components/security/MfaSecurityCenter";
import { requireUserForSecuritySettings } from "@/lib/auth";
import { safeLocalPath } from "@/lib/roleRouting";
import { MFA_SETTINGS_PATH, readSessionMfaStatus } from "@/lib/security/privilegedMfaServer";

export const metadata: Metadata = { title: "Account security — Authenticator" };
export const dynamic = "force-dynamic";

/**
 * Reachable while a privileged account is MFA-gated (by design, via
 * `requireUserForSecuritySettings`): enrolment, AAL2 challenge and recovery
 * are the very operations that lift the gate, so they must never sit behind
 * `requireUser()` or behind the /dashboard or /admin layouts.
 */
export default async function SecuritySettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; next?: string; e?: string }>;
}) {
  const ctx = await requireUserForSecuritySettings();
  const sp = await searchParams;
  const read = await readSessionMfaStatus();
  const rawNext = sp.next ? safeLocalPath(sp.next) : null;
  const nextPath = rawNext && !rawNext.startsWith(MFA_SETTINGS_PATH) ? rawNext : null;
  const requestedMode = sp.mode === "enroll" || sp.mode === "challenge" ? sp.mode : null;
  const initialError =
    read.kind === "error" || sp.e === "mfa_unavailable"
      ? read.kind === "error"
        ? "mfa_unavailable"
        : (sp.e ?? null)
      : (sp.e ?? null);

  return (
    <AuthShell
      title="Authenticator & account security"
      subtitle="Two-factor authentication for privileged EVALORA accounts: authenticator app (TOTP), AAL2 verification and single-use recovery codes."
    >
      <MfaSecurityCenter
        email={ctx.profile.email}
        initialStatus={read.kind === "ok" ? read.status : null}
        initialError={initialError}
        requestedMode={requestedMode}
        nextPath={nextPath}
      />
    </AuthShell>
  );
}
