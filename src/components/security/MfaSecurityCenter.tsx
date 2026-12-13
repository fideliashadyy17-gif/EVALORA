"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { AuthError, AuthNotice } from "@/components/AuthShell";
import { Button, Field, Input } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import type { SessionMfaStatus } from "@/lib/security/privilegedMfaServer";

type View = "overview" | "enroll" | "challenge" | "recovery" | "codes";

interface EnrolledFactor {
  id: string;
  secret: string;
  uri: string;
}

// Formatting allowlist reason: this account-security interstitial is mounted
// OUTSIDE any tenant FormattingProvider on purpose (it must stay reachable
// while a privileged account is gated). Only the absolute grace deadline uses
// the device locale; the countdown itself is computed from the SQL clock.
function formatGrace(seconds: number, endsAt: string | null): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const when = endsAt ? new Date(endsAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : null;
  return `${days} day${days === 1 ? "" : "s"} ${hours} h remaining${when ? ` (until ${when})` : ""}`;
}

/**
 * Single self-service surface for privileged MFA:
 *   enrol   — scan QR / copy secret, verify a 6-digit TOTP (upgrades to AAL2),
 *             then receive 10 single-use recovery codes shown exactly once;
 *   challenge — an account that already owns a verified factor must reach AAL2
 *             before any privileged page, action, API or DB write;
 *   recovery  — one single-use code removes a lost device (5 tries / 15 min,
 *             persisted and audited) and drops the user straight into enrol.
 *
 * This page is intentionally reachable while the account is gated: it uses
 * `requireUserForSecuritySettings`, so enforcement can never deadlock.
 */
export function MfaSecurityCenter({
  email,
  initialStatus,
  initialError,
  requestedMode,
  nextPath,
}: {
  email: string;
  initialStatus: SessionMfaStatus | null;
  initialError: string | null;
  requestedMode: "enroll" | "challenge" | null;
  nextPath: string | null;
}) {
  const [view, setView] = useState<View>("overview");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    initialError === "mfa_unavailable"
      ? "Your multi-factor security status could not be verified. For your protection, administrative actions stay disabled until this check succeeds. Retry, or sign out and try again."
      : initialError,
  );
  const [status, setStatus] = useState<SessionMfaStatus | null>(initialStatus);
  const [aal, setAal] = useState<string>("aal1");
  const [hasFactor, setHasFactor] = useState<boolean>(Boolean(initialStatus?.hasVerifiedTotp));
  const [factorId, setFactorId] = useState<string | null>(null);
  const [enrolled, setEnrolled] = useState<EnrolledFactor | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [codesSaved, setCodesSaved] = useState(false);
  const [codesAreRotation, setCodesAreRotation] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const startingRef = useRef(false);

  const destination = nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/auth/resolve";
  const gated = Boolean(status?.enabled && status.isPrivileged && !status.mfaSatisfied);

  const continueToWorkspace = useCallback(() => {
    window.location.assign(destination);
  }, [destination]);

  const generateRecoveryCodes = useCallback(async (rotation: boolean) => {
    const supabase = createClient();
    const { data, error: rpcError } = await supabase.rpc("security_generate_mfa_recovery_codes");
    if (rpcError || !data || !Array.isArray((data as { codes?: unknown }).codes)) {
      // Enrolment itself already succeeded and AAL2 is active: never undo or
      // block it because the optional recovery-code print-out failed.
      setMessage(
        "Your authenticator is active and this session is now AAL2. Open this page again to download your single-use recovery codes.",
      );
      if (!rotation) continueToWorkspace();
      return;
    }
    setCodes((data as { codes: string[] }).codes);
    setCodesAreRotation(rotation);
    setCodesSaved(false);
    setView("codes");
  }, [continueToWorkspace]);

  const startEnroll = useCallback(async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const supabase = createClient();
      // Remove abandoned/unverified factors first: GoTrue caps factor count,
      // and an unverified enrolment left behind would block a future retry.
      const { data: factors } = await supabase.auth.mfa.listFactors();
      for (const factor of factors?.all ?? []) {
        if (factor.factor_type === "totp" && factor.status !== "verified") {
          await supabase.auth.mfa.unenroll({ factorId: factor.id });
        }
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "EVALORA authenticator",
      });
      if (enrollError || !data?.totp?.secret) {
        setError(enrollError?.message?.includes("not enabled")
          ? "TOTP enrolment is not enabled on this deployment. Contact your platform administrator."
          : "Could not start authenticator enrolment. Please try again.");
        return;
      }
      const uri = data.totp.uri ?? `otpauth://totp/EVALORA:${encodeURIComponent(email)}?secret=${data.totp.secret}&issuer=EVALORA`;
      setEnrolled({ id: data.id, secret: data.totp.secret, uri });
      setCode("");
      try {
        setQrDataUrl(await QRCode.toDataURL(uri, { width: 216, margin: 1, errorCorrectionLevel: "M" }));
      } catch {
        setQrDataUrl(null); // manual secret entry remains fully functional
      }
      setView("enroll");
    } catch {
      setError("The authentication client is unavailable. Check your connection and try again.");
    } finally {
      setBusy(false);
      startingRef.current = false;
    }
  }, [email]);

  const startChallenge = useCallback(async () => {
    setError(null);
    setMessage(null);
    setCode("");
    const supabase = createClient();
    const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
    const verified = (factors?.all ?? []).find((f) => f.factor_type === "totp" && f.status === "verified");
    if (factorsError || !verified) {
      // Server and GoTrue disagree (e.g. factor just reset by an admin):
      // trust GoTrue and fall through to a fresh enrolment.
      await startEnroll();
      return;
    }
    setFactorId(verified.id);
    setHasFactor(true);
    setView("challenge");
  }, [startEnroll]);

  // Initial routing: explicit ?mode= wins; otherwise derive from live factors.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = createClient();
        const [{ data: assurance }, { data: factors }] = await Promise.all([
          supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
          supabase.auth.mfa.listFactors(),
        ]);
        if (cancelled) return;
        if (assurance?.currentLevel) setAal(assurance.currentLevel);
        const verified = (factors?.all ?? []).find((f) => f.factor_type === "totp" && f.status === "verified");
        const ownsFactor = Boolean(verified) || Boolean(initialStatus?.hasVerifiedTotp);
        setHasFactor(ownsFactor);
        if (verified) setFactorId(verified.id);
        if (requestedMode === "enroll") {
          if (ownsFactor) {
            setMessage("An authenticator is already active on this account. Verify it below, or use a recovery code if you lost the device.");
            setView("challenge");
          } else {
            void startEnroll();
          }
        } else if (requestedMode === "challenge" || (ownsFactor && assurance?.currentLevel !== "aal2" && assurance?.nextLevel === "aal2")) {
          if (verified) setView("challenge");
          else if (requestedMode === "challenge") void startChallenge();
        }
      } catch {
        if (!cancelled && !initialError) setError("Could not load your authenticator state. Refresh the page to try again.");
      }
    })();
    return () => {
      cancelled = true;
    };
    // Run once on mount: the server-provided status is the initial snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      if (view === "enroll") {
        if (!enrolled) return;
        const { data: challenge, error: chError } = await supabase.auth.mfa.challenge({ factorId: enrolled.id });
        if (chError || !challenge) {
          setError("Could not create a verification challenge. Try again.");
          return;
        }
        const { error: verifyError } = await supabase.auth.mfa.verify({
          factorId: enrolled.id,
          challengeId: challenge.id,
          code,
        });
        if (verifyError) {
          setError("That code was not accepted. Check your device clock, wait for the next code and try again.");
          return;
        }
        setHasFactor(true);
        setAal("aal2");
        setStatus((s) => (s ? { ...s, hasVerifiedTotp: true, mfaSatisfied: true, enrollmentRequired: false, aal2Required: false, action: "none" } : s));
        setMessage("Authenticator verified. Save these single-use recovery codes before continuing.");
        await generateRecoveryCodes(false);
      } else {
        const id = factorId;
        if (!id) {
          await startChallenge();
          return;
        }
        const { data: challenge, error: chError } = await supabase.auth.mfa.challenge({ factorId: id });
        if (chError || !challenge) {
          setError("Could not create a verification challenge. Try again.");
          return;
        }
        const { error: verifyError } = await supabase.auth.mfa.verify({ factorId: id, challengeId: challenge.id, code });
        if (verifyError) {
          setError("Incorrect or expired code. Wait for a new code on your device and try again.");
          return;
        }
        setAal("aal2");
        setStatus((s) => (s ? { ...s, mfaSatisfied: true, aal2Required: false, action: "none", currentAal: "aal2" } : s));
        continueToWorkspace();
      }
    } catch {
      setError("Verification is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitRecovery(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/security/mfa/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: recoveryCode }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        reset?: boolean;
        message?: string;
        attemptsRemaining?: number;
        error?: string;
      };
      if (res.ok && body.reset) {
        setHasFactor(false);
        setFactorId(null);
        setAttemptsRemaining(null);
        setRecoveryCode("");
        setMessage("Recovery code accepted — it cannot be used again. Your previous authenticator was removed. Set up a new authenticator now to unlock your account.");
        await startEnroll();
        return;
      }
      if (typeof body.attemptsRemaining === "number") setAttemptsRemaining(body.attemptsRemaining);
      if (body.error === "no_factor") {
        await startEnroll();
        return;
      }
      setError(body.message ?? "Recovery could not be completed.");
    } catch {
      setError("Recovery is temporarily unavailable. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setError("Copy was blocked by the browser — select the text manually.");
    }
  }

  function downloadCodes() {
    const text = [
      "EVALORA — single-use recovery codes",
      `Account: ${email}`,
      `Generated: ${new Date().toISOString()}`,
      "",
      "Each code works ONCE to remove a lost authenticator. Store this file offline.",
      "",
      ...codes.map((c, i) => `${String(i + 1).padStart(2, "0")}. ${c}`),
      "",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "evalora-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function signOut() {
    setBusy(true);
    try {
      await createClient().auth.signOut();
    } finally {
      window.location.assign("/login");
    }
  }

  const graceText = useMemo(
    () => (status?.inGrace ? formatGrace(status.secondsOfGraceRemaining, status.graceEndsAt) : null),
    [status],
  );

  return (
    <div className="space-y-5">
      <AuthNotice message={message} />
      <AuthError message={error} />

      {status?.isPrivileged && status.enabled && (
        <div className={`rounded-lg px-4 py-3 text-sm ${gated ? "bg-red-50 text-red-900" : "bg-amber-50 text-amber-950"}`}>
          {gated ? (
            <p>
              <strong>Action required for your {status.isPrivileged ? "privileged" : ""} account.</strong>{" "}
              {hasFactor
                ? "Confirm your authenticator code to reach the AAL2 assurance level required for administrative access."
                : "Platform Super Admins and organization owners must protect their account with an authenticator app. Privileged pages, actions and database writes stay locked until enrolment is complete."}
            </p>
          ) : graceText && !hasFactor ? (
            <p>
              <strong>One-time enrolment grace: {graceText}.</strong> Activate your authenticator now — after this
              window, administrative access requires it. Accounts promoted later receive no grace period.
            </p>
          ) : null}
        </div>
      )}

      {view === "overview" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-evergreen-900/10 bg-white p-4 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Signed in as</p>
            <p className="mt-1 break-all font-medium text-evergreen-950">{email}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className={`rounded-full px-2.5 py-1 font-semibold ${hasFactor ? "bg-evergreen-100 text-evergreen-900" : "bg-slate-100 text-slate-700"}`}>
                {hasFactor ? "Authenticator enrolled" : "No authenticator"}
              </span>
              <span className={`rounded-full px-2.5 py-1 font-semibold ${aal === "aal2" ? "bg-evergreen-100 text-evergreen-900" : "bg-amber-100 text-amber-900"}`}>
                Session {aal.toUpperCase()}
              </span>
            </div>
          </div>

          {hasFactor ? (
            <>
              {aal !== "aal2" && (
                <Button className="w-full py-3" onClick={() => void startChallenge()} disabled={busy}>
                  Verify authenticator code
                </Button>
              )}
              <Button
                variant="outline"
                className="w-full py-3"
                disabled={busy}
                onClick={async () => {
                  if (aal !== "aal2") {
                    setMessage("Verify your authenticator first — rotating recovery codes requires an AAL2 session.");
                    await startChallenge();
                  } else {
                    setBusy(true);
                    await generateRecoveryCodes(true);
                    setBusy(false);
                  }
                }}
              >
                Generate new recovery codes (invalidates old ones)
              </Button>
              <button type="button" onClick={() => { setError(null); setView("recovery"); }} className="w-full text-center text-sm font-medium text-evergreen-700 underline underline-offset-2">
                Lost your device? Use a recovery code
              </button>
            </>
          ) : (
            <Button className="w-full py-3" onClick={() => void startEnroll()} disabled={busy}>
              {busy ? "Preparing…" : "Set up authenticator app"}
            </Button>
          )}

          {!gated && (
            <Button variant="ghost" className="w-full" onClick={continueToWorkspace}>
              Back to my workspace
            </Button>
          )}
        </div>
      )}

      {view === "enroll" && enrolled && (
        <form onSubmit={verifyCode} className="space-y-4">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-soft">
            <li>Open your authenticator app (1Password, Bitwarden, Aegis, Google/Microsoft Authenticator…).</li>
            <li>Scan the QR code, or enter the setup key manually.</li>
            <li>Enter the 6-digit code to activate protection.</li>
          </ol>
          {qrDataUrl && (
            <div className="flex justify-center rounded-xl border border-evergreen-900/10 bg-white p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrDataUrl} width={216} height={216} alt="Authenticator QR code" data-testid="mfa-qr" />
            </div>
          )}
          <div className="rounded-lg bg-evergreen-950/[0.04] p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Manual setup key</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <code className="break-all font-mono text-sm text-evergreen-950" data-testid="mfa-secret">{enrolled.secret}</code>
              <button type="button" onClick={() => void copyText(enrolled.secret, "secret")} className="shrink-0 text-xs font-semibold text-evergreen-700 underline">
                {copied === "secret" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
          <Field label="6-digit code">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              required
              autoFocus
              data-testid="mfa-enroll-code"
              className="text-center font-mono text-xl tracking-[0.4em]"
            />
          </Field>
          <Button type="submit" className="w-full py-3" disabled={busy || code.length !== 6} data-testid="mfa-enroll-verify">
            {busy ? "Verifying…" : "Activate authenticator"}
          </Button>
          {!gated && (
            <button type="button" onClick={() => setView("overview")} className="w-full text-center text-sm text-ink-soft underline">
              Cancel
            </button>
          )}
        </form>
      )}

      {view === "challenge" && (
        <form onSubmit={verifyCode} className="space-y-4">
          <p className="text-sm text-ink-soft">
            Enter the current 6-digit code from your authenticator app. This upgrades your session to{" "}
            <strong>AAL2</strong>, required for administrative actions.
          </p>
          <Field label="Authenticator code">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123456"
              required
              autoFocus
              data-testid="mfa-challenge-code"
              className="text-center font-mono text-xl tracking-[0.4em]"
            />
          </Field>
          <Button type="submit" className="w-full py-3" disabled={busy || code.length !== 6} data-testid="mfa-challenge-verify">
            {busy ? "Verifying…" : "Verify and continue"}
          </Button>
          <div className="flex items-center justify-between text-sm">
            <button type="button" onClick={() => { setError(null); setView("recovery"); }} className="font-medium text-evergreen-700 underline underline-offset-2">
              Use a recovery code
            </button>
            {!gated && (
              <button type="button" onClick={() => setView("overview")} className="text-ink-soft underline">
                Back
              </button>
            )}
          </div>
        </form>
      )}

      {view === "recovery" && (
        <form onSubmit={submitRecovery} className="space-y-4">
          <p className="text-sm text-ink-soft">
            Enter one of the single-use recovery codes you saved at enrolment. It removes the lost authenticator and
            immediately asks you to enrol a new one. Each code works <strong>once</strong>.
          </p>
          <Field label="Recovery code" hint="5 failed attempts lock recovery for 15 minutes.">
            <Input
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value.toUpperCase().slice(0, 30))}
              placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
              autoComplete="off"
              required
              data-testid="mfa-recovery-code"
              className="font-mono"
            />
          </Field>
          {attemptsRemaining !== null && attemptsRemaining > 0 && (
            <p className="text-xs text-amber-800">{attemptsRemaining} attempt{attemptsRemaining === 1 ? "" : "s"} remaining before a 15-minute lock.</p>
          )}
          <Button type="submit" className="w-full py-3" disabled={busy} data-testid="mfa-recovery-submit">
            {busy ? "Checking…" : "Use recovery code"}
          </Button>
          <p className="text-xs text-ink-soft">
            No codes left? A Platform Super Admin can reset your authenticator with a documented reason; the reset is
            audit-logged and revokes your existing sessions.
          </p>
          <button type="button" onClick={() => { setError(null); setView(hasFactor ? "challenge" : "overview"); }} className="w-full text-center text-sm text-ink-soft underline">
            Back
          </button>
        </form>
      )}

      {view === "codes" && (
        <div className="space-y-4">
          <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <strong>Shown once.</strong> Store these 10 codes somewhere safe and offline.
            {codesAreRotation && " Your previous codes no longer work."}
          </div>
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-evergreen-900/10 bg-evergreen-950/[0.03] p-4 font-mono text-sm sm:grid-cols-2" data-testid="mfa-recovery-codes">
            {codes.map((c) => (
              <code key={c} className="rounded bg-white px-2 py-1 text-center text-evergreen-950">{c}</code>
            ))}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={downloadCodes}>Download .txt</Button>
            <Button type="button" variant="outline" className="flex-1" onClick={() => void copyText(codes.join("\n"), "codes")}>
              {copied === "codes" ? "Copied" : "Copy all"}
            </Button>
          </div>
          <label className="flex items-start gap-2 text-sm text-ink-soft">
            <input type="checkbox" className="mt-1" checked={codesSaved} onChange={(e) => setCodesSaved(e.target.checked)} data-testid="mfa-codes-saved" />
            <span>I have saved these recovery codes in a safe place and understand each one can be used only once.</span>
          </label>
          <Button className="w-full py-3" disabled={!codesSaved} onClick={continueToWorkspace} data-testid="mfa-finish">
            Finish and continue
          </Button>
        </div>
      )}

      <div className="border-t border-evergreen-900/10 pt-4 text-center">
        <button type="button" onClick={() => void signOut()} disabled={busy} className="text-sm font-medium text-ink-soft underline underline-offset-2 hover:text-evergreen-800">
          Sign out of this account
        </button>
      </div>
    </div>
  );
}
