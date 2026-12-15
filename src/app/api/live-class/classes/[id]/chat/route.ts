import { NextResponse } from "next/server";
import { ChatInput, sendClassMessage } from "@/lib/liveClass";
import { jsonError, parseClassId, requireLiveClassParticipant } from "@/lib/liveClassRoutes";

export const dynamic = "force-dynamic";

/**
 * Chat history for classroom-credential holders (guests have no uid-gated
 * realtime read). Roster names come from the same minimal surface as the
 * safe view — nothing else is exposed.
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

  const [msgs, roster] = await Promise.all([
    guard.admin
      .from("live_class_messages")
      .select("id, participant_id, body, created_at")
      .eq("class_id", classId)
      .order("created_at", { ascending: true })
      .limit(500),
    guard.admin
      .from("live_class_participants")
      .select("id, display_name")
      .eq("class_id", classId),
  ]);
  const names: Record<string, string> = {};
  for (const row of (roster.data as { id: string; display_name: string }[] | null) ?? []) {
    names[row.id] = row.display_name;
  }
  return NextResponse.json({ ok: true, messages: msgs.data ?? [], names });
}

/**
 * Send a chat message. Server-side gate mirrors the DB policy exactly:
 * admitted participant + class status `live` (teacher: class open), and the
 * teacher's chat-disable setting is honored before any write happens.
 */
export async function POST(
  request: Request,
  routeContext: { params: Promise<{ id: string }> },
) {
  const { id } = await routeContext.params;
  const classId = parseClassId(id);
  if (!classId) return jsonError(400, "Invalid class ID.");

  const guard = await requireLiveClassParticipant(request, classId);
  if (!guard.ok) return guard.response;

  const parsed = ChatInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid message.");

  const result = await sendClassMessage(guard.admin, classId, guard.participant, parsed.data.body);
  if (!result.ok) return jsonError(result.status, result.error);
  return NextResponse.json(result, { status: 201 });
}
