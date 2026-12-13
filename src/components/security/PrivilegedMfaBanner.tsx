import Link from "next/link";
import type { SessionContext } from "@/lib/auth";
import { readSessionMfaStatus, sessionIsPrivileged } from "@/lib/security/privilegedMfaServer";

/**
 * One-time 7-day grace countdown for pre-existing privileged accounts, plus a
 * gentle reminder once TOTP is active. Rendered only for privileged users
 * (3 accounts at activation) — ordinary members cost zero extra queries.
 */
export async function PrivilegedMfaBanner({ ctx }: { ctx: SessionContext }) {
  if (!sessionIsPrivileged(ctx)) return null;
  const read = await readSessionMfaStatus();
  if (read.kind !== "ok" || !read.status.enabled || !read.status.isPrivileged) return null;
  const { status } = read;
  if (status.hasVerifiedTotp) return null;

  if (status.inGrace) {
    const days = Math.floor(status.secondsOfGraceRemaining / 86400);
    const hours = Math.floor((status.secondsOfGraceRemaining % 86400) / 3600);
    return (
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-100 px-4 py-2 text-center text-sm text-amber-950" data-testid="mfa-grace-banner">
        <span>
          <strong>Secure your privileged account:</strong> authenticator enrolment becomes mandatory in{" "}
          <strong>
            {days}d {hours}h
          </strong>{" "}
          (one-time grace for existing administrators).
        </span>
        <Link href="/settings/security?mode=enroll" className="font-semibold underline underline-offset-2">
          Set up authenticator →
        </Link>
      </div>
    );
  }
  return null;
}
