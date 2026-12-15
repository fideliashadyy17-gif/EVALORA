import { NextResponse } from "next/server";
import { CreateClassInput, createLiveClass } from "@/lib/liveClass";
import { jsonError } from "@/lib/liveClassRoutes";
import { CREATOR_ROLES, activeOrg, can, getSessionContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Create a Live Class (1:1 tutoring or group). Teacher/creator session
 * required; organization membership verified against the caller's session,
 * never against the request body alone.
 */
export async function POST(request: Request) {
  const session = await getSessionContext();
  if (!session) return jsonError(401, "Sign in required.");
  if (session.profile.status !== "active") return jsonError(403, "This account is not active.");

  const parsed = CreateClassInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid class details.");

  const org = activeOrg(session);
  if (!org || org.id !== parsed.data.organization_id)
    return jsonError(403, "You can only create classes in your own organization.");
  if (!can(session, org.id, CREATOR_ROLES))
    return jsonError(403, "Your role cannot create Live Classes.");

  const admin = createAdminClient();
  const result = await createLiveClass(admin, parsed.data, session.user.id);
  if (!result.ok) return jsonError(result.status, result.error);
  return NextResponse.json({ ok: true, class: result.class }, { status: 201 });
}

