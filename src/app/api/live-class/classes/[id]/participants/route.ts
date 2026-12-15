import { NextResponse } from "next/server";
import { ModerationInput, moderateParticipant } from "@/lib/liveClass";
import { jsonError, parseClassId, requireLiveClassParticipant, requireLiveClassTeacher } from "@/lib/liveClassRoutes";

export const dynamic = "force-dynamic";

/**
 * Roster for classroom-credential holders (guests cannot read the uid-gated
 * safe view). Returns the SAME minimal surface as live_class_participants_safe
 * — no identity, user_id or guest_name of anyone.
 */
export async function GET(
  request: Request,
  routeContext: { params: Promise<{ id: string }> },
) {
  const { id } = await routeContext.params;
  const classId = parseClassId(id);
  if (!classId) return jsonError(400, "Invalid class ID.");
  const guard = await requireLiveClassParticipant(request, classId);
  if (!guard.ok) return guard.response;

  const { data } = await guard.admin
    .from("live_class_participants")
    .select(
      "id, class_id, display_name, role, status, hand_raised, can_speak, can_video, can_whiteboard, first_joined_at, last_left_at",
    )
    .eq("class_id", classId)
    .order("created_at");
  return NextResponse.json({ ok: true, participants: data ?? [] });
}

/** Teacher moderation: admit / deny / remove + mic, camera and whiteboard grants. */
export async function POST(
  request: Request,
  routeContext: { params: Promise<{ id: string }> },
) {
  const { id } = await routeContext.params;
  const classId = parseClassId(id);
  if (!classId) return jsonError(400, "Invalid class ID.");
  const guard = await requireLiveClassTeacher(classId);
  if (!guard.ok) return guard.response;

  const parsed = ModerationInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid moderation action.");

  const result = await moderateParticipant(guard.admin, classId, parsed.data);
  if (!result.ok) return jsonError(result.status, result.error);
  return NextResponse.json({ ok: true, participant: result.participant });
}
