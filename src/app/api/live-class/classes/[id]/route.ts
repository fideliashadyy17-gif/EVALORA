import { NextResponse } from "next/server";
import { jsonError, requireLiveClassTeacher } from "@/lib/liveClassRoutes";
import { uuidSchema } from "@/lib/ids";

export const dynamic = "force-dynamic";

/**
 * Lifecycle + settings updates for a class the caller manages.
 *
 * Lives on the ITEM path (`/classes/[id]`) — the collection route only
 * creates. Every action passes the teacher guard (session + org role or
 * ownership) before the state machine in `setClassStatus` decides whether
 * the transition is legal for the class's current status.
 */
export async function PATCH(
  request: Request,
  routeContext: { params: Promise<{ id: string }> },
) {
  const { id } = await routeContext.params;
  if (!uuidSchema.safeParse(id).success) return jsonError(400, "Invalid class ID.");
  const guard = await requireLiveClassTeacher(id);
  if (!guard.ok) return guard.response;

  const body = (await request.json().catch(() => null)) as {
    action?: unknown;
    chat_disabled?: unknown;
  } | null;
  if (!body || typeof body !== "object") return jsonError(400, "Invalid request.");

  if (body.action !== undefined) {
    if (!["open", "start", "end", "cancel"].includes(String(body.action)))
      return jsonError(400, "Invalid class action.");
    const { setClassStatus } = await import("@/lib/liveClass");
    const result = await setClassStatus(guard.admin, id, body.action as "open" | "start" | "end" | "cancel");
    if (!result.ok) return jsonError(result.status, result.error);
    return NextResponse.json({ ok: true, class: result.class });
  }
  if (typeof body.chat_disabled === "boolean") {
    const { updateClassSettings } = await import("@/lib/liveClass");
    const result = await updateClassSettings(guard.admin, id, { chat_disabled: body.chat_disabled });
    if (!result.ok) return jsonError(result.status, result.error);
    return NextResponse.json({ ok: true, class: result.class });
  }
  return jsonError(400, "Nothing to update.");
}
