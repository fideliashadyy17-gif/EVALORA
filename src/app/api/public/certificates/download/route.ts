import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { DOC_BUCKET, auditEvent } from "@/lib/certificates/store";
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
 * The allow decision is made by the `consume_certificate_public_download`
 * Postgres function in a single row-locked UPDATE — atomic across concurrent
 * requests, and only flips when a valid, issued, not-yet-used certificate
 * exists. Failed attempts (bad number, revoked, already used) never consume
 * the allowance. The stored counter only ever increments, so admin reprints
 * cannot reset it. A successful download is never counted as abuse.
 */
const LIMITS = {
  scopeIp: 5,        // attempts per (certificate number + IP) per window
  scopeGlobal: 10,   // attempts per certificate number across all IPs
  ipGlobal: 8,       // attempts per IP for this route
  windowSeconds: 600,
};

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

  const pre = await isThrottled(admin, ctx, LIMITS);
  if (pre.throttled) return tooManyRequests(pre.retryAfter);

  // Organization policy switch — checked before the atomic consume so a
  // disabled portal never burns the allowance.
  const { data: certRow } = await admin
    .from("certificates")
    .select("organization_id, status")
    .eq("certificate_number", number)
    .maybeSingle();

  if (!certRow) {
    await recordAuthFailure(admin, ctx, LIMITS);
    return NextResponse.json({ error: "No certificate matches that number." }, { status: 404 });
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

  // ── Atomic one-time allow (single row-locked UPDATE in Postgres) ──
  const { data: consumed, error: consumeError } = await admin.rpc("consume_certificate_public_download", {
    p_number: number,
  });

  if (consumeError) {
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
    // Denied attempts never consume the allowance; they do feed the budgets.
    await recordAuthFailure(admin, ctx, LIMITS);
    const message =
      result.result === "already_used"
        ? "This certificate's single public download has already been used. You can still verify it above, or request another copy from the issuer."
        : result.result === "revoked"
          ? "This certificate has been revoked and is no longer valid."
          : result.result === "not_ready"
            ? "This certificate is not ready for download yet."
            : "No certificate matches that number.";
    const status =
      result.result === "already_used"
        ? 409
        : result.result === "revoked"
          ? 410
          : result.result === "not_ready"
            ? 409
            : 404;

    await auditEvent(admin, {
      organizationId: certRow.organization_id,
      certificateId: result.certificate_id ?? null,
      action: "public_download_denied",
      actorKind: "public",
      metadata: { number, reason: result.result ?? "unknown", ip },
    }).catch(() => undefined);

    return NextResponse.json({ error: message, reason: result.result ?? "denied" }, { status });
  }

  try {
    const { data: blob, error } = await admin.storage.from(DOC_BUCKET).download(result.pdf_path);
    if (error || !blob) {
      return NextResponse.json({ error: "The certificate file is temporarily unavailable." }, { status: 500 });
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    return new NextResponse(bytes as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${result.number ?? number}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    // Surface the real failure as JSON instead of an empty opaque 500 — the
    // allowance has already been consumed at this point, so the client (and
    // the acceptance harness) must be able to see why the file never arrived.
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Certificate file unavailable." },
      { status: 500 },
    );
  }
}
