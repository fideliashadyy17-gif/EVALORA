import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { DOC_BUCKET, auditEvent } from "@/lib/certificates/store";
import { hasSuperAdminDownloadAccess } from "@/lib/certificates/apiAuth";
import { getSessionContext } from "@/lib/auth";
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
 * Public one-time download.
 *
 * Order of operations is deliberate: validate (read-only) → retrieve the PDF
 * from storage → ONLY THEN consume the one-time allowance via the atomic
 * `consume_certificate_public_download` Postgres function (single row-locked
 * UPDATE). A storage failure therefore never burns the allowance, and a
 * certificate is never marked `publicly_downloaded` unless the server already
 * holds the bytes it is about to serve. The consume function re-checks state
 * under the row lock, so of two simultaneous requests exactly one can win;
 * the loser gets the existing already-used response. Failed attempts (bad
 * number, revoked, already used) never consume the allowance. The stored
 * counter only ever increments, so admin reprints cannot reset it.
 *
 * Super Admin exception (authenticated, org-matched): organization Super
 * Admins (owner/admin of the certificate's org) and the SaaS Super Admin may
 * download the same certificate repeatedly — the one-time allowance is never
 * consumed for them and the throttle is not applied. Revocation, the
 * org-level enable-gate, the not-ready check and tenant matching all still
 * apply; every successful super-admin download is audited as an admin action.
 */
const LIMITS = {
  scopeIp: 5,        // attempts per (certificate number + IP) per window
  scopeGlobal: 10,   // attempts per certificate number across all IPs
  ipGlobal: 8,       // attempts per IP for this route
  windowSeconds: 600,
};

/** Shared denial response: budget + audit + mapped status, never consumes. */
async function denyDownload(
  admin: ReturnType<typeof createAdminClient>,
  ctx: Parameters<typeof recordAuthFailure>[1],
  opts: {
    number: string;
    organizationId: string;
    certificateId: string | null;
    result: string;
    message: string;
    status: number;
  },
): Promise<Response> {
  await recordAuthFailure(admin, ctx, LIMITS);
  await auditEvent(admin, {
    organizationId: opts.organizationId,
    certificateId: opts.certificateId,
    action: "public_download_denied",
    actorKind: "public",
    metadata: { number: opts.number, reason: opts.result, ip: ctx.ip },
  }).catch(() => undefined);
  return NextResponse.json({ error: opts.message, reason: opts.result }, { status: opts.status });
}

const DENIAL_MESSAGES: Record<string, { message: string; status: number }> = {
  already_used: {
    message:
      "This certificate's single public download has already been used. You can still verify it above, or request another copy from the issuer.",
    status: 409,
  },
  revoked: { message: "This certificate has been revoked and is no longer valid.", status: 410 },
  not_ready: { message: "This certificate is not ready for download yet.", status: 409 },
};

/** Serve the PDF bytes as a download (no-store: certificates are tenant data). */
function servePdf(bytes: Uint8Array, filename: string): NextResponse {
  return new NextResponse(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Fetch the PDF from storage with an 8s ceiling. Either the bytes or a ready
 * error response comes back — a storage failure never reaches the consume
 * step, so the one-time allowance stays untouched.
 */
async function fetchPdfBytes(
  admin: ReturnType<typeof createAdminClient>,
  pdfPath: string,
): Promise<{ bytes: Uint8Array } | { response: NextResponse }> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const slow = new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error("Certificate file fetch timed out.")), 8000);
      if (typeof timeout === "object" && timeout && "unref" in timeout) timeout.unref();
    });
    const { data: blob, error } = await Promise.race([
      admin.storage.from(DOC_BUCKET).download(pdfPath),
      slow,
    ]);
    if (error || !blob) {
      return {
        response: NextResponse.json(
          { error: "The certificate file is temporarily unavailable." },
          { status: 500 },
        ),
      };
    }
    return { bytes: new Uint8Array(await blob.arrayBuffer()) };
  } catch (err) {
    return {
      response: NextResponse.json(
        { error: err instanceof Error ? err.message : "Certificate file unavailable." },
        { status: 500 },
      ),
    };
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const userAgent = getUserAgent(request);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    noteProtocolRejection("certificates.download", ip);
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const number = normalizeCertificateNumber((body as { number?: unknown })?.number);
  if (!number) {
    noteProtocolRejection("certificates.download", ip);
    return NextResponse.json({ error: "That does not look like a certificate number." }, { status: 400 });
  }

  const admin = createAdminClient();
  const ctx = {
    route: "certificates.download",
    ip,
    scope: number,
    userAgent,
  };

  // ── Super Admin resolution (authenticated callers only) ──
  // The session is only consulted when it could possibly be privileged; the
  // final org match happens once the certificate row is known. Everyone else
  // takes the exact public path below, throttle first.
  const session = await getSessionContext().catch(() => null);
  const maybePrivileged =
    !!session &&
    session.profile.status === "active" &&
    (session.profile.platform_role === "super_admin" ||
      session.memberships.some((m) => m.role === "owner" || m.role === "admin"));

  if (!maybePrivileged) {
    const pre = await isThrottled(admin, ctx, LIMITS);
    if (pre.throttled) return tooManyRequests(pre.retryAfter);
  }

  // ── Read-only validation (never consumes the allowance) ──
  const { data: certRow } = await admin
    .from("certificates")
    .select("id, organization_id, status, pdf_path, public_download_used_at, certificate_number")
    .eq("certificate_number", number)
    .maybeSingle();

  if (!certRow) {
    await recordAuthFailure(admin, ctx, LIMITS);
    return NextResponse.json({ error: "No certificate matches that number." }, { status: 404 });
  }

  // Org-matched Super Admin (owner/admin of this org, or platform super_admin)
  // → unlimited repeated downloads; everyone else keeps every public rule.
  const exempt = hasSuperAdminDownloadAccess(
    session,
    (certRow as { organization_id?: string | null }).organization_id,
  );
  if (!exempt && maybePrivileged) {
    const pre = await isThrottled(admin, ctx, LIMITS);
    if (pre.throttled) return tooManyRequests(pre.retryAfter);
  }

  const { data: settings } = await admin
    .from("certificate_settings")
    .select("public_download_enabled")
    .eq("organization_id", certRow.organization_id)
    .maybeSingle();

  if (!(settings as { public_download_enabled?: boolean } | null)?.public_download_enabled) {
    return NextResponse.json(
      { error: "This organization has public downloads disabled. Please contact the issuer for a copy." },
      { status: 403 },
    );
  }

  const row = certRow as {
    id: string;
    organization_id: string;
    status: string | null;
    pdf_path: string | null;
    public_download_used_at: string | null;
    certificate_number: string | null;
  };

  if (exempt && session) {
    // ── Super Admin path: repeated downloads allowed ──
    // Revocation, the org enable-gate (above) and readiness still apply;
    // the one-time allowance is never consumed and no throttle is charged.
    if (row.status === "revoked" || !row.pdf_path) {
      const reason = row.status === "revoked" ? "revoked" : "not_ready";
      const mapped = DENIAL_MESSAGES[reason];
      return denyDownload(admin, ctx, {
        number,
        organizationId: row.organization_id,
        certificateId: row.id,
        result: reason,
        message: mapped.message,
        status: mapped.status,
      });
    }
    const fetchedExempt = await fetchPdfBytes(admin, row.pdf_path);
    if ("response" in fetchedExempt) return fetchedExempt.response;
    await auditEvent(admin, {
      organizationId: row.organization_id,
      certificateId: row.id,
      action: "public_download",
      actorUserId: session.user.id,
      actorKind: "admin",
      metadata: { number, ip, super_admin: true, bypassed_one_time: true },
    }).catch(() => undefined);
    return servePdf(fetchedExempt.bytes, row.certificate_number ?? number);
  }

  if (row.status === "revoked" || row.public_download_used_at || !row.pdf_path) {
    const reason = row.status === "revoked" ? "revoked" : row.public_download_used_at ? "already_used" : "not_ready";
    const mapped = DENIAL_MESSAGES[reason];
    return denyDownload(admin, ctx, {
      number,
      organizationId: row.organization_id,
      certificateId: row.id,
      result: reason,
      message: mapped.message,
      status: mapped.status,
    });
  }

  // ── Retrieve the PDF from storage BEFORE consuming the allowance ──
  // Any failure here returns a JSON error with the allowance untouched, so a
  // parent who never received the file can simply try again.
  const fetched = await fetchPdfBytes(admin, row.pdf_path);
  if ("response" in fetched) return fetched.response;
  const bytes = fetched.bytes;

  // ── Atomic one-time allow (single row-locked UPDATE in Postgres) ──
  // Runs only with the PDF already in hand. The function re-validates state
  // under the row lock, flips used_at/count/status for exactly one winner,
  // and records the public_download success audit itself.
  const { data: consumed, error: consumeError } = await admin.rpc("consume_certificate_public_download", {
    p_number: number,
  });

  if (consumeError) {
    // Nothing was consumed — the client may retry safely.
    return NextResponse.json({ error: "Download service is temporarily unavailable." }, { status: 500 });
  }

  // consume_certificate_public_download RETURNS TABLE(...), so PostgREST
  // answers with a one-row ARRAY. Reading `.result` off the array made every
  // download fall into the default 404 branch — AFTER the RPC had already
  // burned the one-time allowance (user got 404, counter incremented).
  const raw = consumed ?? null;
  const result = (Array.isArray(raw) ? raw[0] : raw ?? {}) as {
    result?: string;
    certificate_id?: string;
    organization_id?: string;
    pdf_path?: string | null;
    number?: string;
  };

  if (result.result !== "ok" || !result.pdf_path) {
    // Lost the race to a concurrent request (or state changed since the
    // read-only check): the winner consumed the allowance; we serve nothing.
    const reason = result.result ?? "denied";
    const mapped = DENIAL_MESSAGES[reason];
    return denyDownload(admin, ctx, {
      number,
      organizationId: result.organization_id ?? row.organization_id,
      certificateId: result.certificate_id ?? row.id,
      result: reason,
      message: mapped?.message ?? "No certificate matches that number.",
      status: mapped?.status ?? 404,
    });
  }

  // ── Serve the PDF (the RPC already recorded the success audit) ──
  return servePdf(bytes, result.number ?? number);
}
