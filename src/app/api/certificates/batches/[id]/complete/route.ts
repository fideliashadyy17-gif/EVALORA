import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { loadCertificateSettings } from "@/lib/certificates/settings";
import { normalizeTemplateRow } from "@/lib/certificates/store";
import { loadFinalizedLeaderboard } from "@/lib/certificates/leaderboard";
import { completeBatch } from "@/lib/certificates/issue";

export const dynamic = "force-dynamic";

/**
 * Option A step 2 — consume the official finalized leaderboard, match it onto
 * the prepared positions and issue the completed certificates + overlays.
 * Refuses while the competition session is still running.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCertificateAccess("certificates.issue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data: batch } = await admin
    .from("certificate_batches")
    .select("*")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!batch) return NextResponse.json({ error: "Batch not found." }, { status: 404 });
  if (!batch.session_id) {
    return NextResponse.json({ error: "This batch has no competition session attached." }, { status: 409 });
  }
  if (batch.status === "completed") {
    return NextResponse.json({ error: "This batch was already completed." }, { status: 409 });
  }

  const { data: templateRow } = await admin
    .from("certificate_templates")
    .select("*")
    .eq("id", String(batch.template_id))
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!templateRow) return NextResponse.json({ error: "Template not found." }, { status: 404 });

  const leaderboardResult = await loadFinalizedLeaderboard(
    admin,
    String(batch.session_id),
    orgId,
  );
  if (!leaderboardResult.ok) {
    const status = leaderboardResult.error === "not_finalized" ? 409 : 500;
    const message =
      leaderboardResult.error === "not_finalized"
        ? "The competition has not finished yet. Certificates can only be completed from the finalized official leaderboard."
        : "The finalized leaderboard could not be loaded.";
    return NextResponse.json({ error: message, code: leaderboardResult.error }, { status });
  }

  const settings = await loadCertificateSettings(admin, orgId);
  const template = normalizeTemplateRow(templateRow as Record<string, unknown>);

  try {
    const result = await completeBatch({
      admin,
      organizationId: orgId,
      actorUserId: auth.value.ctx.profile.id,
      batch: batch as Record<string, unknown>,
      template,
      settings,
      leaderboard: leaderboardResult.leaderboard,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Completion failed." }, { status: 500 });
  }
}
