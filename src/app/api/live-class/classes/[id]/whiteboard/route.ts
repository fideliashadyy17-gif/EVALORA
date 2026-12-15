import { NextResponse } from "next/server";
import { WhiteboardSaveInput, saveWhiteboardPage } from "@/lib/liveClass";
import { jsonError, parseClassId, requireLiveClassParticipant } from "@/lib/liveClassRoutes";

export const dynamic = "force-dynamic";

/**
 * Whiteboard page load for classroom-credential holders (guests cannot read
 * the uid-gated table directly). Same RLS-equivalent class scoping.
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

  const pageRaw = new URL(request.url).searchParams.get("page") ?? "1";
  const page = Number(pageRaw);
  if (!Number.isInteger(page) || page < 1 || page > 20)
    return jsonError(400, "Invalid page.");

  const { data } = await guard.admin
    .from("live_class_whiteboard_documents")
    .select("document, version")
    .eq("class_id", classId)
    .eq("page", page)
    .maybeSingle();
  return NextResponse.json({
    ok: true,
    page,
    document: data ? (data as { document: unknown }).document : { objects: [], background: "grid" },
    version: data ? (data as { version: number }).version : 0,
  });
}

/**
 * Persist a whiteboard page (versioned). Server-side gate mirrors the DB
 * policy: admitted + class `live` + teacher-granted `can_whiteboard` for
 * students; teachers keep management until the class ends (history is
 * read-only for everyone afterwards). The document itself is re-validated
 * server-side — the client's rendering is never trusted.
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

  const parsed = WhiteboardSaveInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Invalid whiteboard payload.");

  const result = await saveWhiteboardPage(
    guard.admin,
    classId,
    guard.participant,
    parsed.data.page,
    parsed.data.document,
    parsed.data.expected_version,
  );
  if (!result.ok) return jsonError(result.status, result.error);
  return NextResponse.json(result);
}
