import { NextResponse } from "next/server";
import { JoinClassInput, joinLiveClass } from "@/lib/liveClass";
import { jsonError } from "@/lib/liveClassRoutes";
import { getSessionContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Join a class with an invitation token.
 *
 * Server-side validation: the token must exist, be unrevoked, unexpired and
 * within its use budget, and the class must not have ended. Room-URL
 * possession alone grants nothing — this endpoint is the only door, and it
 * demands the unguessable invitation token. Signed-in users bind their
 * account (identity `class-user-<uid>`); guests provide a captured display
 * name and receive a server-only participant credential.
 */
export async function POST(request: Request) {
  const parsed = JoinClassInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid invitation.");

  // Optional session: guests simply have none.
  const session = await getSessionContext().catch(() => null);
  const userId = session?.profile.status === "active" ? session.user.id : null;
  const profileName = userId ? session?.profile.full_name ?? null : null;

  const { createAdminClient } = await import("@/lib/supabase/server");
  const admin = createAdminClient();
  const result = await joinLiveClass(admin, parsed.data, userId, profileName);
  if (!result.ok) return jsonError(result.status, result.error);
  return NextResponse.json({
    ok: true,
    class: {
      id: result.class.id,
      title: result.class.title,
      format: result.class.format,
      status: result.class.status,
      room_name: result.class.room_name,
      subject: result.class.subject,
      scheduled_at: result.class.scheduled_at,
    },
    participant: {
      id: result.participant.id,
      display_name: result.participant.display_name,
      role: result.participant.role,
      status: result.participant.status,
    },
    access_token: result.access_token,
  });
}
