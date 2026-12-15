import { NextResponse } from "next/server";
import { egressEnvStatus } from "@/lib/liveClass";
import type { LiveClassRecordingRow, LiveClassRecordingSafeRow } from "@/lib/liveClassShared";
import {
  LIVE_CLASS_TOKEN_HEADER,
  jsonError,
  parseClassId,
  requireLiveClassTeacher,
} from "@/lib/liveClassRoutes";

export const dynamic = "force-dynamic";

/**
 * Recording list for a class.
 *  • Teachers/admins: full rows (internal fields — management surface).
 *  • Classroom-credential holders (guests/students): only SAFE playback
 *    metadata, and only when attendance is verified — same surface as the
 *    `live_class_recordings_safe` view.
 */
export async function GET(
  request: Request,
  routeContext: { params: Promise<{ id: string }> },
) {
  const { id } = await routeContext.params;
  const classId = parseClassId(id);
  if (!classId) return jsonError(400, "Invalid class ID.");

  const token = request.headers.get(LIVE_CLASS_TOKEN_HEADER)?.trim();
  if (!token) {
    // Signed-in management surface.
    const guard = await requireLiveClassTeacher(classId).catch(() => null);
    if (guard && guard.ok) {
      const { data } = await guard.admin
        .from("live_class_recordings")
        .select("*")
        .eq("class_id", classId)
        .order("created_at", { ascending: false })
        .limit(50);
      return NextResponse.json({
        ok: true,
        scope: "teacher",
        egress: egressEnvStatus(),
        recordings: (data as LiveClassRecordingRow[] | null) ?? [],
      });
    }
    return jsonError(401, "Sign in with management rights, or provide your classroom credential.");
  }

  const { createAdminClient } = await import("@/lib/supabase/server");
  const { resolveLiveClassParticipant } = await import("@/lib/liveClass");
  const admin = createAdminClient();
  const resolved = await resolveLiveClassParticipant(admin, token, classId);
  if (!resolved) return jsonError(403, "Your classroom credential is not valid for this class.");
  const participant = resolved.participant;

  // Attendance gate for the participant credential path.
  const { data: att } = await admin
    .from("live_class_attendance")
    .select("joins, first_joined_at, last_left_at")
    .eq("participant_id", participant.id)
    .maybeSingle();
  const a = att as { joins: number; first_joined_at: string | null; last_left_at: string | null } | null;
  const attended =
    (participant.status === "admitted" || participant.status === "left") &&
    !!a &&
    a.joins > 0 &&
    !!(a.first_joined_at || a.last_left_at);
  if (!attended) return jsonError(403, "Playback requires verified attendance in this class.");

  const { data } = await admin
    .from("live_class_recordings")
    .select("id, class_id, status, duration_seconds, started_at, completed_at, created_at")
    .eq("class_id", classId)
    .order("created_at", { ascending: false })
    .limit(50);
  // Safe surface only — storage_path, egress_id and error never leave.
  return NextResponse.json({
    ok: true,
    scope: "participant",
    recordings: (data as LiveClassRecordingSafeRow[] | null) ?? [],
  });
}
