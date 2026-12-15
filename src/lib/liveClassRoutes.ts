/**
 * Shared authorization guards for /api/live-class/* route handlers.
 *
 * Two identities exist in a classroom:
 *   1. TEACHER/MANAGER — an authenticated session whose verified org role
 *      (or class ownership) permits management operations.
 *   2. PARTICIPANT — the server-only credential issued at join
 *      (`x-live-class-token`). Guests have no account; this token IS their
 *      scoped classroom identity. It is validated against the credentials
 *      table on EVERY request and is class-scoped by construction.
 *
 * Neither guard ever trusts a client-provided role or class id.
 */
import "server-only";

import { NextResponse } from "next/server";
import { CREATOR_ROLES, activeOrg, can, getSessionContext } from "@/lib/auth";
import { uuidSchema } from "@/lib/ids";
import {
  loadClass,
  resolveLiveClassParticipant,
  type Admin,
} from "@/lib/liveClass";
import type { LiveClassParticipantRow, LiveClassRow } from "@/lib/liveClassShared";

export const LIVE_CLASS_TOKEN_HEADER = "x-live-class-token";

export function jsonError(status: number, error: string, extra?: Record<string, unknown>): NextResponse {
  return NextResponse.json({ error, ...(extra ?? {}) }, { status });
}

export function parseClassId(id: string): string | null {
  const parsed = uuidSchema.safeParse(id);
  return parsed.success ? parsed.data : null;
}

export type TeacherGuard =
  | { ok: true; admin: Admin; classRow: LiveClassRow; userId: string }
  | { ok: false; response: NextResponse };

/** Management operations: active session + creator role for the class org. */
export async function requireLiveClassTeacher(classId: string): Promise<TeacherGuard> {
  const session = await getSessionContext();
  if (!session) return { ok: false, response: jsonError(401, "Sign in required.") };
  if (session.profile.status !== "active")
    return { ok: false, response: jsonError(403, "This account is not active.") };

  const admin = createAdmin();
  const classRow = await loadClass(admin, classId);
  if (!classRow) return { ok: false, response: jsonError(404, "Class not found.") };

  const org = activeOrg(session);
  const sameOrg = org?.id === classRow.organization_id;
  const allowed =
    (sameOrg && can(session, classRow.organization_id, CREATOR_ROLES)) ||
    classRow.created_by === session.user.id ||
    session.profile.platform_role === "super_admin";
  if (!allowed)
    return { ok: false, response: jsonError(403, "You are not authorized to manage this class.") };
  return { ok: true, admin, classRow, userId: session.user.id };
}

function createAdmin(): Admin {
  // Imported lazily so this module stays stubbable in route tests.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createAdminClient } = require("@/lib/supabase/server") as typeof import("@/lib/supabase/server");
  return createAdminClient();
}

export type ParticipantGuard =
  | { ok: true; admin: Admin; classRow: LiveClassRow; participant: LiveClassParticipantRow }
  | { ok: false; response: NextResponse };

/**
 * Classroom operations (token/chat/whiteboard/self): the participant
 * credential header first, session-participant fallback second. The
 * resolved participant is ALWAYS bound to the requested class id.
 */
export async function requireLiveClassParticipant(
  request: Request,
  classId: string,
): Promise<ParticipantGuard> {
  const token = request.headers.get(LIVE_CLASS_TOKEN_HEADER)?.trim();
  const admin = createAdmin();
  if (token) {
    const resolved = await resolveLiveClassParticipant(admin, token, classId);
    if (resolved)
      return { ok: true, admin, classRow: resolved.class, participant: resolved.participant };
    return {
      ok: false,
      response: jsonError(403, "Your classroom credential is not valid for this class."),
    };
  }
  const session = await getSessionContext();
  if (!session || session.profile.status !== "active")
    return { ok: false, response: jsonError(401, "A classroom credential or sign-in is required.") };
  const classRow = await loadClass(admin, classId);
  if (!classRow) return { ok: false, response: jsonError(404, "Class not found.") };
  const { data } = await admin
    .from("live_class_participants")
    .select("*")
    .eq("class_id", classId)
    .eq("user_id", session.user.id)
    .maybeSingle();
  if (!data)
    return { ok: false, response: jsonError(403, "You are not a participant of this class.") };
  return { ok: true, admin, classRow, participant: data as LiveClassParticipantRow };
}
