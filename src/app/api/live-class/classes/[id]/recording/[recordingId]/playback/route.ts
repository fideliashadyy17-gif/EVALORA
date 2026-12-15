import { NextResponse } from "next/server";
import { getClassPlaybackUrl } from "@/lib/liveClass";
import { LIVE_CLASS_TOKEN_HEADER, jsonError, parseClassId, requireLiveClassTeacher } from "@/lib/liveClassRoutes";
import { getSessionContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Short-lived signed playback URL — SERVER-AUTHORIZED ONLY.
 *
 * Access requires verified attendance (participant with ≥1 real join, in
 * admitted/left standing) OR teacher/admin management rights for the class.
 * Guests present their participant credential. The response contains only
 * the URL, its TTL and the recording id/status: never storage_path,
 * egress_id, internal errors, bucket names or signing details.
 */
export async function GET(
  request: Request,
  routeContext: { params: Promise<{ id: string; recordingId: string }> },
) {
  const { id, recordingId } = await routeContext.params;
  const classId = parseClassId(id);
  if (!classId) return jsonError(400, "Invalid class ID.");

  const session = await getSessionContext().catch(() => null);
  const userId = session?.profile.status === "active" ? session.user.id : null;

  let canTeach = false;
  if (userId) {
    const guard = await requireLiveClassTeacher(classId).catch(() => null);
    // requireLiveClassTeacher returns a response on failure — a non-teacher
    // signed-in participant simply falls through to the attendance check.
    canTeach = !!guard && guard.ok;
  }

  // Participant credential (guests, and students preferring the classroom
  // identity) — resolves ONLY within this class.
  const token = request.headers.get(LIVE_CLASS_TOKEN_HEADER)?.trim();
  let participantId: string | null = null;
  if (token) {
    const { createAdminClient } = await import("@/lib/supabase/server");
    const { resolveLiveClassParticipant } = await import("@/lib/liveClass");
    const resolved = await resolveLiveClassParticipant(createAdminClient(), token, classId);
    participantId = resolved?.participant.id ?? null;
  }

  if (!canTeach && !userId && !participantId)
    return jsonError(401, "Sign in or provide your classroom credential.");

  const { createAdminClient } = await import("@/lib/supabase/server");
  const admin = createAdminClient();
  const result = await getClassPlaybackUrl(admin, classId, recordingId, {
    userId,
    canTeach,
    participantId,
  });
  if (!result.ok) return jsonError(result.status, result.error);
  return NextResponse.json(result);
}
