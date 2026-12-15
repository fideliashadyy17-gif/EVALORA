import { NextResponse } from "next/server";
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
  return NextResponse.json(result);
}
