import { NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import {
  isMfaSchemaMissing,
  normalizeRecoveryCodeInput,
  translateRecoveryResult,
} from "@/lib/security/privilegedMfaServer";
import {
  getClientIp,
  getUserAgent,
  isThrottled,
  recordAuthFailure,
  tooManyRequests,
  type AbuseContext,
  type AbuseLimits,
} from "@/lib/security/rateLimit";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * Distributed abuse ceiling on top of the SQL per-account lockout
 * (5 failures / 15 min, persisted by the RPC itself).
 */
const RECOVERY_LIMITS: AbuseLimits = { scopeIp: 12, scopeGlobal: 12, ipGlobal: 40, windowSeconds: 900 };

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-browser/server clients; auth cookie still required
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * POST /api/security/mfa/recover
 * Body: { code: "XXXXX-XXXXX-XXXXX-XXXXX" }
 *
 * Consumes ONE single-use recovery code at AAL1, removes the lost TOTP factor,
 * forfeits any remaining grace window and requires immediate re-enrolment.
 * The SQL RPC returns structured refusals (never raises on a bad code) so the
 * failed counter, the 15-minute lockout and the audit trail actually COMMIT.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "invalid_origin" }, { status: 403, headers: NO_STORE });
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "authentication_required" }, { status: 401, headers: NO_STORE });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, headers: NO_STORE });
  }
  const rawCode = payload && typeof payload === "object" ? (payload as Record<string, unknown>).code : null;
  const code = normalizeRecoveryCodeInput(rawCode);
  // Malformed input is rejected BEFORE touching the attempt counter, so an
  // empty/broken form submission can never lock the legitimate owner out.
  if (!code) {
    return NextResponse.json(
      { error: "invalid_code_format", message: "Enter the 20-character recovery code (4 groups of 5)." },
      { status: 400, headers: NO_STORE },
    );
  }

  const abuseCtx: AbuseContext = {
    route: "security.mfa_recover",
    ip: getClientIp(request),
    scope: user.id,
    userAgent: getUserAgent(request),
  };
  let admin: ReturnType<typeof createAdminClient> | null = null;
  try {
    admin = createAdminClient();
    const { throttled, retryAfter } = await isThrottled(admin, abuseCtx, RECOVERY_LIMITS);
    if (throttled) return tooManyRequests(retryAfter);
  } catch {
    // IP telemetry is defence-in-depth: the durable SQL lockout still applies.
    admin = null;
  }

  const { data, error } = await supabase.rpc("security_recover_mfa_with_code", { p_code: code });
  if (error) {
    if (isMfaSchemaMissing(error)) {
      return NextResponse.json({ error: "mfa_not_installed" }, { status: 503, headers: NO_STORE });
    }
    if (/No verified authenticator/i.test(error.message ?? "")) {
      return NextResponse.json(
        { error: "no_factor", message: "This account has no authenticator to recover. Enrol an authenticator instead." },
        { status: 409, headers: NO_STORE },
      );
    }
    return NextResponse.json({ error: "recovery_failed", message: "Recovery could not be completed." }, { status: 400, headers: NO_STORE });
  }

  const result = translateRecoveryResult(data);
  if (!result.ok) {
    if (result.httpStatus === 401 && admin) {
      await recordAuthFailure(admin, abuseCtx, RECOVERY_LIMITS).catch(() => undefined);
    }
    return NextResponse.json(
      {
        error: result.code,
        message: result.message,
        attemptsRemaining: result.attemptsRemaining,
        lockedUntil: result.lockedUntil ?? null,
      },
      {
        status: result.httpStatus,
        headers: result.httpStatus === 429 ? { ...NO_STORE, "Retry-After": "900" } : NO_STORE,
      },
    );
  }

  // Force GoTrue to re-evaluate the session locally: the factor is gone, so
  // the client must now run enrolment (which upgrades the session to AAL2).
  return NextResponse.json(
    { reset: true, action: "enroll", codesRemaining: result.codesRemaining },
    { status: 200, headers: NO_STORE },
  );
}
