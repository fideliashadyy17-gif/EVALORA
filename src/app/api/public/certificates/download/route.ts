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
 * Order of operations is deliberate: validate (read-only) → retrieve the PDF
 * from storage → ONLY THEN consume the one-time allowance via the atomic
 * `consume_certificate_public_download` Postgres function (single row-locked
 * UPDATE). A storage failure therefore never burns the allowance, and a
 * certificate is never marked `publicly_downloaded` unless the server already
 * holds the bytes it is about to serve. The consume function re-checks state
 * under the row lock, so of two simultaneous requests exactly one can win;
 * the loser gets the existing already-used response.
 *
 * TEMPORARY DIAGNOSTICS: every stage emits one structured console line
 * (Vercel runtime logs) and the last completed stage is echoed in the
 * `x-dl-stage` response header / JSON `stage` field. Stages only — no PDF
 * bytes, no PII, no storage paths; error details are URL-redacted. Remove
 * once the production failure point is identified.
 */
const LIMITS = {
  scopeIp: 5,        // attempts per (certificate number + IP) per window
  scopeGlobal: 10,   // attempts per certificate number across all IPs
  ipGlobal: 8,       // attempts per IP for this route
  windowSeconds: 600,
};

/** Strip URLs and cap length so diagnostics can never leak storage endpoints. */
function sanitizeDetail(value: unknown): string {
  return String(value instanceof Error ? `${value.name}: ${value.message}` : value)
    .replace(/https?:\/\/\S+/g, "[url]")
    .replace(/\s+/g, " ")
    .slice(0, 300);
}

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

export async function POST(request: Request) {
  const t0 = Date.now();
  let stage = "request";
  const diag = (next: string, extra?: Record<string, unknown>) => {
    stage = next;
    console.log(
      JSON.stringify({ evt: "cert_download_diag", stage: next, ms: Date.now() - t0, ...extra }),
    );
  };
  const stageHeaders = (): Record<string, string> => ({
    "x-dl-stage": stage,
    "x-dl-ms": String(Date.now() - t0),
  });
  diag("request");

  try {
    const ip = getClientIp(request);
    const userAgent = getUserAgent(request);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      noteProtocolRejection("certificates.download", ip);
      return NextResponse.json({ error: "Invalid request.", stage }, { status: 400, headers: stageHeaders() });
    }

    const number = normalizeCertificateNumber((body as { number?: unknown })?.number);
    if (!number) {
      noteProtocolRejection("certificates.download", ip);
      return NextResponse.json(
        { error: "That does not look like a certificate number.", stage },
        { status: 400, headers: stageHeaders() },
      );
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

    // ── Read-only validation (never consumes the allowance) ──
    const { data: certRow } = await admin
      .from("certificates")
      .select("id, organization_id, status, pdf_path, public_download_used_at")
      .eq("certificate_number", number)
      .maybeSingle();

    if (!certRow) {
      await recordAuthFailure(admin, ctx, LIMITS);
      return NextResponse.json(
        { error: "No certificate matches that number.", stage },
        { status: 404, headers: stageHeaders() },
      );
    }

    const { data: settings } = await admin
      .from("certificate_settings")
      .select("public_download_enabled")
      .eq("organization_id", certRow.organization_id)
      .maybeSingle();

    if (!(settings as { public_download_enabled?: boolean } | null)?.public_download_enabled) {
      return NextResponse.json(
        { error: "This organization has public downloads disabled. Please contact the issuer for a copy.", stage },
        { status: 403, headers: stageHeaders() },
      );
    }

    const row = certRow as {
      id: string;
      organization_id: string;
      status: string | null;
      pdf_path: string | null;
      public_download_used_at: string | null;
    };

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
    diag("validated");

    // ── Retrieve the PDF from storage BEFORE consuming the allowance ──
    // Any failure here returns a JSON error with the allowance untouched, so a
    // parent who never received the file can simply try again.
    let bytes: Uint8Array;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const slow = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Certificate file fetch timed out.")), 8000);
        if (typeof timeout === "object" && timeout && "unref" in timeout) timeout.unref();
      });
      const { data: blob, error } = await Promise.race([
        admin.storage.from(DOC_BUCKET).download(row.pdf_path),
        slow,
      ]);
      if (error || !blob) {
        diag("storage_error", { detail: sanitizeDetail((error as { message?: string } | null)?.message ?? "no blob") });
        return NextResponse.json(
          { error: "The certificate file is temporarily unavailable.", stage },
          { status: 500, headers: stageHeaders() },
        );
      }
      diag("storage");
      bytes = new Uint8Array(await blob.arrayBuffer());
    } catch (err) {
      diag("storage_exception", { detail: sanitizeDetail(err) });
      return NextResponse.json(
        { error: sanitizeDetail(err), stage },
        { status: 500, headers: stageHeaders() },
      );
    } finally {
      if (timeout) clearTimeout(timeout);
    }
    diag("buffer", { bytes: bytes.length });

    // ── Atomic one-time allow (single row-locked UPDATE in Postgres) ──
    // Runs only with the PDF already in hand. The function re-validates state
    // under the row lock, flips used_at/count/status for exactly one winner,
    // and records the public_download success audit itself.
    const { data: consumed, error: consumeError } = await admin.rpc("consume_certificate_public_download", {
      p_number: number,
    });

    if (consumeError) {
      // Nothing was consumed — the client may retry safely.
      diag("consume_error", { detail: sanitizeDetail(consumeError.message ?? consumeError) });
      return NextResponse.json(
        { error: "Download service is temporarily unavailable.", stage, detail: sanitizeDetail(consumeError.message ?? consumeError) },
        { status: 500, headers: stageHeaders() },
      );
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
      diag("consume_denied", { reason });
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
    diag("consumed");

    // ── Serve the PDF (the RPC already recorded the success audit) ──
    const res = new NextResponse(bytes as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${result.number ?? number}.pdf"`,
        "Cache-Control": "no-store",
        ...stageHeaders(),
      },
    });
    diag("response");
    diag("completed");
    return res;
  } catch (err) {
    const detail = sanitizeDetail(err);
    console.log(
      JSON.stringify({
        evt: "cert_download_diag",
        stage: "exception",
        at_stage: stage,
        ms: Date.now() - t0,
        detail,
      }),
    );
    return NextResponse.json(
      { error: "Certificate download failed before completion.", stage, detail },
      { status: 500, headers: { "x-dl-stage": `exception@${stage}`, "x-dl-ms": String(Date.now() - t0) } },
    );
  }
}
