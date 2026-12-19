import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { verifyCertificatePublic } from "@/lib/certificates/store";
import { normalizeCertificateNumber } from "@/lib/certificates/numbering";
import {
  getClientIp,
  getUserAgent,
  isThrottled,
  noteProtocolRejection,
  recordAuthFailure,
  tooManyRequests,
} from "@/lib/security/rateLimit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Public verification — answers "is this certificate authentic and what may I
 * see about it", without allowing enumeration and without granting a download.
 * Successes are never counted (a parent checking their child's certificate is
 * legitimate); malformed and not-found probes feed the distributed budgets.
 */
const LIMITS = {
  scopeIp: 20,        // attempts per (certificate number + IP) per window
  scopeGlobal: 300,   // attempts per certificate number across all IPs
  ipGlobal: 120,      // attempts per IP for this route
  windowSeconds: 300,
};

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const userAgent = getUserAgent(request);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    noteProtocolRejection("certificates.verify", ip);
    return NextResponse.json({ error: "Enter a certificate number to verify." }, { status: 400 });
  }

  const number = normalizeCertificateNumber((body as { number?: unknown })?.number);
  if (!number) {
    // Malformed numbers never touch the database (anti-enumeration).
    noteProtocolRejection("certificates.verify", ip);
    return NextResponse.json(
      { ok: false, found: false, error: "That does not look like a certificate number." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const ctx = {
    route: "certificates.verify",
    ip,
    scope: number,
    userAgent,
  };

  const pre = await isThrottled(admin, ctx, LIMITS);
  if (pre.throttled) return tooManyRequests(pre.retryAfter);

  try {
    const result = await verifyCertificatePublic(admin, number);
    if (!result.found) {
      await recordAuthFailure(admin, ctx, LIMITS);
      return NextResponse.json({
        ok: true,
        found: false,
        error: "No certificate matches that number. Check every character — numbers look like EVAL-OAK-2027-COMP-000001.",
      });
    }
    return NextResponse.json({ ok: true, found: true, certificate: result });
  } catch {
    return NextResponse.json({ error: "Verification is temporarily unavailable." }, { status: 500 });
  }
}
