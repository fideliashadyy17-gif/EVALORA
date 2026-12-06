import { isHarmlessSecurityReason, isSupportedSecurityReason, recordSecurityInterruption } from "@/lib/examSecurityServer";
import { parseSecurityReason, type SecuritySource } from "@/lib/examSecurity";
import { createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { uuidSchema } from "@/lib/ids";

const NO_STORE = { "Cache-Control": "private, no-store" };

const Body = z.object({
  attempt_id: uuidSchema,
  token: uuidSchema,
  event_id: uuidSchema,
  reason: z.string().min(1).max(64),
  source: z.enum(["lockdown_native", "lockdown_renderer"]).default("lockdown_native"),
  occurred_at: z.string().max(64).optional(),
  detail: z.record(z.string(), z.unknown()).optional(),
});

/**
 * Native lockdown-window interruption endpoint.
 *
 * The attempt token is the same credential used by save/state/submit. It is
 * accepted only for the attempt it belongs to, and the server computes all
 * submission and timing facts. There is no endpoint that turns a network
 * failure into a security incident.
 */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid security event." }, { status: 400, headers: NO_STORE });
  }
  const reason = parseSecurityReason(parsed.data.reason);
  if (!reason) {
    return NextResponse.json({ error: "Unsupported security event." }, { status: 400, headers: NO_STORE });
  }
  // Harmless focus changes (Windows key / Start menu / transient UI) are not
  // rejected as 400 — they are passed to the server which returns 200 ignored
  // so the client can ack without creating an incident. Only truly unsupported
  // reasons are 400.
  if (!isHarmlessSecurityReason(parsed.data.reason) && !isSupportedSecurityReason(parsed.data.reason)) {
    return NextResponse.json({ error: "Unsupported security event." }, { status: 400, headers: NO_STORE });
  }

  const result = await recordSecurityInterruption(createAdminClient(), {
    attemptId: parsed.data.attempt_id,
    token: parsed.data.token,
    eventId: parsed.data.event_id,
    reason,
    source: parsed.data.source as SecuritySource,
    occurredAt: parsed.data.occurred_at ?? null,
    detail: parsed.data.detail ?? null,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error ?? "The security event could not be recorded." }, {
      status: result.status,
      headers: NO_STORE,
    });
  }
  return NextResponse.json(
    {
      ok: true,
      incident_id: result.incidentId ?? null,
      already_recorded: Boolean(result.alreadyRecorded),
      ignored: Boolean(result.ignored),
      reason: result.reason ?? null,
      status: result.attemptStatus ?? null,
      submitted_at: result.submittedAt ?? null,
      remaining_seconds: result.remainingSeconds ?? null,
    },
    { status: 200, headers: NO_STORE },
  );
}