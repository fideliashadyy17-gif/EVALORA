import { NextResponse } from "next/server";
import { SelfInput, selfParticipantAction } from "@/lib/liveClass";
import { jsonError, parseClassId, requireLiveClassParticipant } from "@/lib/liveClassRoutes";

export const dynamic = "force-dynamic";

/**
 * Self-scoped participant actions (hand raise, explicit leave). The
 * participant row comes from the server-only credential — the request can
 * only ever act on ITSELF.
 */
/**
 * Own participant row (safe fields). Guests have no Supabase session, so
 * uid-based RLS views cannot resolve THEIR row — this endpoint does, using
 * the class-scoped participant credential (or the session participant).
 */
export async function GET(
  _request: Request,
  routeContext: { params: Promise<{ id: string }> },
) {
  const { id } = await routeContext.params;
  const classId = parseClassId(id);
  if (!classId) return jsonError(400, "Invalid class ID.");
  const guard = await requireLiveClassParticipant(_request, classId);
  if (!guard.ok) return guard.response;
  const p = guard.participant;
  return NextResponse.json({
    ok: true,
    // Guests resolve through the participant credential; uid-gated RLS on
    // live_classes can never return their class row, so the room reads the
    // class from here when the direct query comes back empty.
    class: guard.classRow,
    participant: {
      id: p.id,
      class_id: p.class_id,
      display_name: p.display_name,
      role: p.role,
      status: p.status,
      hand_raised: p.hand_raised,
      can_speak: p.can_speak,
      can_video: p.can_video,
      can_whiteboard: p.can_whiteboard,
      first_joined_at: p.first_joined_at,
      last_left_at: p.last_left_at,
    },
  });
}

export async function POST(
  request: Request,
  routeContext: { params: Promise<{ id: string }> },
) {
  const { id } = await routeContext.params;
  const classId = parseClassId(id);
  if (!classId) return jsonError(400, "Invalid class ID.");

  const guard = await requireLiveClassParticipant(request, classId);
  if (!guard.ok) return guard.response;

  const parsed = SelfInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid action.");

  const result = await selfParticipantAction(guard.admin, classId, guard.participant, parsed.data);
  if (!result.ok) return jsonError(result.status, result.error);
  return NextResponse.json({ ok: true, participant: result.participant });
}
