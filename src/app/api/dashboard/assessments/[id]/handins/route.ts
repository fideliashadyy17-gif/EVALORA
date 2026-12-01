import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { activeOrg, getSessionContext } from "@/lib/auth";
import { authorizeAssessmentActor } from "@/lib/assessmentContributionsServer";
import { saveAssessmentHandins, type HandinEntry } from "@/lib/assessmentHandinsServer";
import { HANDIN_STATES } from "@/lib/assessmentHandins";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(status: number, error: string, code = "error") {
  return NextResponse.json({ code, error }, { status, headers: NO_STORE });
}

/**
 * POST /api/dashboard/assessments/[id]/handins
 *
 * Records who handed work in, when, and who has had it back.
 *
 *   { "handins": [ { "studentId": "...", "state": "late",
 *                    "handedInAt": "2026-11-27T09:12:00Z", "note": "ill" } ] }
 *
 * Deliberately NOT part of the scores route: a hand-in is not a mark. Writing it
 * here means recording "handed in, not yet marked" never requires inventing a
 * score, and recording "not handed in" never writes a zero.
 */
export async function POST(request: Request, routeContext: { params: Promise<{ id: string }> }) {
  const { id } = await routeContext.params;
  if (!UUID_RE.test(id)) return fail(400, "Invalid assessment ID.", "invalid_id");

  const ctx = await getSessionContext();
  if (!ctx) return fail(401, "Authentication required.");
  const org = activeOrg(ctx);
  if (!org || (ctx.profile.platform_role !== "super_admin" && org.status !== "active")) {
    return fail(403, "No active organization workspace.");
  }

  const auth = await authorizeAssessmentActor(ctx, org.id, "edit");
  if (!auth.allowed) return fail(auth.status, auth.error ?? "Not authorized.", "unauthorized");

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail(400, "Invalid JSON payload.", "invalid_payload");
  }

  const raw = Array.isArray(body.handins) ? body.handins : [];
  const entries: HandinEntry[] = raw.map((entry) => {
    const record = (entry ?? {}) as Record<string, unknown>;
    const state = String(record.state ?? "");
    return {
      studentId: String(record.studentId ?? ""),
      state: (HANDIN_STATES as readonly string[]).includes(state) ? (state as HandinEntry["state"]) : "expected",
      handedInAt: typeof record.handedInAt === "string" ? record.handedInAt : null,
      returnedAt: typeof record.returnedAt === "string" ? record.returnedAt : null,
      note: typeof record.note === "string" ? record.note : null,
    };
  });

  // Student ids are never trusted from the body: each one is re-checked against
  // the caller's organization inside the server function before anything is
  // written, and an unknown id is skipped rather than created.
  const admin = createAdminClient();
  const result = await saveAssessmentHandins(admin, ctx, org.id, id, entries);
  if (!result.ok) return fail(result.status, result.error, result.code);

  revalidatePath(`/dashboard/assessments/${id}`);
  revalidatePath("/dashboard/homework");
  revalidatePath("/dashboard/gradebook");
  return NextResponse.json(
    { saved: result.saved, skipped: result.skipped },
    { headers: NO_STORE },
  );
}
