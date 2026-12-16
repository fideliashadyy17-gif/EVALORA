import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  getTeacherParticipant,
  mintLiveClassRoomToken,
} from "@/lib/liveClass";
import {
  jsonError,
  parseClassId,
  requireLiveClassParticipant,
  requireLiveClassTeacher,
} from "@/lib/liveClassRoutes";

export const dynamic = "force-dynamic";

/**
 * Mint a LiveKit access token for a class room (`class-*`).
 *
 * Students/guests: require the participant credential AND admitted status
 * (mintLiveClassRoomToken re-checks both plus the class lifecycle). Grants
 * follow the teacher's moderation flags — no mic/camera without permission.
 * Teachers: verified management session + their teacher participant row.
 * The API secret never leaves the server.
 */
export async function POST(
  request: Request,
  routeContext: { params: Promise<{ id: string }> },
) {
  const { id } = await routeContext.params;
  const classId = parseClassId(id);
  if (!classId) return jsonError(400, "Invalid class ID.");

  const tokenHeader = request.headers.get("x-live-class-token")?.trim();
  let classRow;
  let participant;

  if (tokenHeader) {
    const guard = await requireLiveClassParticipant(request, classId);
    if (!guard.ok) return guard.response;
    classRow = guard.classRow;
    participant = guard.participant;
  } else {
    const guard = await requireLiveClassTeacher(classId);
    if (!guard.ok) return guard.response;
    const teacherParticipant = await getTeacherParticipant(guard.admin, classId, guard.userId);
    if (!teacherParticipant)
      return jsonError(403, "Your teacher participant record was not found for this class.");
    classRow = guard.classRow;
    participant = teacherParticipant;
  }

  const result = await mintLiveClassRoomToken({ classRow, participant });
  if (!result.ok) return jsonError(result.status, result.error);

  // Attendance starts the moment the server issues an entry token: an
  // admitted participant who receives one is present for the class.
  // Insert-if-missing keeps this idempotent across remints; when the LiveKit
  // project webhook is configured, its participant_joined handler keeps
  // owning reconnect counts exactly as before.
  try {
    const admin = createAdminClient();
    const now = new Date().toISOString();
    const { data: att } = await admin
      .from("live_class_attendance")
      .select("id")
      .eq("participant_id", participant.id)
      .maybeSingle();
    if (!att) {
      await admin.from("live_class_attendance").insert({
        class_id: classId,
        participant_id: participant.id,
        joins: 1,
        first_joined_at: now,
      });
    }
    if (!participant.first_joined_at) {
      await admin
        .from("live_class_participants")
        .update({ first_joined_at: now, updated_at: now })
        .eq("id", participant.id);
    }
  } catch {
    /* attendance bookkeeping never blocks room entry */
  }
  return NextResponse.json(result);
}
