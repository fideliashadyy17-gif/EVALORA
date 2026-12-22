/**
 * Live execution progress for one assistant submission.
 *
 * The composer polls this while its server action is running: the row is
 * written only by real execution points (see lib/ai/progress.ts), so the
 * stage shown to the teacher is what the engine is actually doing — never a
 * simulated percentage. Readable only by the user who submitted the request.
 */

import { NextRequest, NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { reconcileStaleExecutions } from "@/lib/ai/progress";
import { staleAfterMs } from "@/lib/ai/executionBudget";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const { id } = await params;
  if (!UUID.test(id)) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const admin = createAdminClient();
  const fetchRow = () =>
    admin
      .from("ai_execution_progress")
      .select("id, user_id, status, stage, detail, steps_total, steps_done, updated_at, execution_id")
      .eq("id", id)
      .maybeSingle();
  let { data } = await fetchRow();

  // Cycle 11: a function killed at the platform cap cannot write its own
  // terminal state. The composer polls this route — when the served row is
  // still `running` from BEFORE the safe window, repair it truthfully first,
  // then serve the terminal row. Idempotent; never throws.
  if (data && data.status === "running" && Date.now() - Date.parse(data.updated_at ?? 0) > staleAfterMs()) {
    await reconcileStaleExecutions(admin);
    const again = await fetchRow();
    data = again.data ?? data;
  }

  // Own runs only: progress is per-submission observability, not tenant data.
  if (!data || data.user_id !== ctx.user.id) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  return NextResponse.json(
    {
      status: data.status,
      stage: data.stage,
      detail: data.detail ?? null,
      stepsDone: data.steps_done ?? null,
      stepsTotal: data.steps_total ?? null,
      updatedAt: data.updated_at,
      // The real journal id, published the moment it was created (cycle 11).
      executionId: data.execution_id ?? null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
