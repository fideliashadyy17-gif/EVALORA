import { NextResponse } from "next/server";
import {
  CreateInvitationInput,
  createInvitation,
  revokeInvitation,
} from "@/lib/liveClass";
import { jsonError, parseClassId, requireLiveClassTeacher } from "@/lib/liveClassRoutes";
import { uuidSchema } from "@/lib/ids";

export const dynamic = "force-dynamic";

/** Create a private, server-validated invitation link for a class. */
export async function POST(
  request: Request,
  routeContext: { params: Promise<{ id: string }> },
) {
  const { id } = await routeContext.params;
  const classId = parseClassId(id);
  if (!classId) return jsonError(400, "Invalid class ID.");
  const guard = await requireLiveClassTeacher(classId);
  if (!guard.ok) return guard.response;

  const parsed = CreateInvitationInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid invitation settings.");

  const result = await createInvitation(guard.admin, classId, guard.userId, parsed.data);
  if (!result.ok) return jsonError(result.status, result.error);
  return NextResponse.json(result, { status: 201 });
}

/** Revoke an invitation link (immediate, server-enforced on join). */
export async function DELETE(
  request: Request,
  routeContext: { params: Promise<{ id: string }> },
) {
  const { id } = await routeContext.params;
  const classId = parseClassId(id);
  if (!classId) return jsonError(400, "Invalid class ID.");
  const guard = await requireLiveClassTeacher(classId);
  if (!guard.ok) return guard.response;

  const body = (await request.json().catch(() => null)) as { invitation_id?: unknown } | null;
  const parsed = uuidSchema.safeParse(body?.invitation_id);
  if (!parsed.success) return jsonError(400, "Invalid invitation ID.");

  const result = await revokeInvitation(guard.admin, classId, parsed.data);
  if (!result.ok) return jsonError(result.status, result.error);
  return NextResponse.json({ ok: true });
}
