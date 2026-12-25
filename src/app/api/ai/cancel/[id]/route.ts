/**
 * `POST /api/ai/cancel/<requestId>` — cooperative stop for one in-flight
 * assistant submission.
 *
 * Only the user who submitted the request can stop it (progress rows are
 * user-scoped; no cross-tenant or cross-user cancellation). The route marks
 * the progress row `cancelled`; the engine checks that signal at its real
 * execution boundaries and stops before starting the next operation. It never
 * rolls back work that already completed, and the honest error turn tells the
 * user what happened.
 */

import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getSessionContext();
  if (!ctx) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("ai_execution_progress")
    .update({
      status: "cancelled",
      stage: "failed",
      detail: "Stopped by the user before further operations ran.",
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", ctx.user.id)
    .eq("status", "running")
    .select("id")
    .maybeSingle();

  if (error) return NextResponse.json({ error: "update_failed" }, { status: 500 });
  return NextResponse.json({ ok: Boolean(data), cancelled: Boolean(data) }, {
    headers: { "Cache-Control": "no-store" },
  });
}
