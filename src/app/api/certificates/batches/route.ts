import { NextResponse } from "next/server";
import { z } from "zod";
import { uuidSchema } from "@/lib/ids";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { listCertificateSources } from "@/lib/certificates/leaderboard";
import { loadCertificateSettings } from "@/lib/certificates/settings";
import { normalizeTemplateRow } from "@/lib/certificates/store";
import { prepareBatch } from "@/lib/certificates/issue";

export const dynamic = "force-dynamic";

const PrepareBody = z.object({
  template_id: uuidSchema,
  source_id: z.string().min(3).max(64),
  positions: z.number().int().min(1).max(100),
});

/** Option A — prepare a numbered production batch for a competition/phase/grade. */
export async function POST(request: Request) {
  const auth = await requireCertificateAccess("certificates.issue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = PrepareBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid batch." }, { status: 400 });
  }

  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const [sources, templateRes, settings] = await Promise.all([
    listCertificateSources(admin, orgId),
    admin.from("certificate_templates").select("*").eq("id", parsed.data.template_id).eq("organization_id", orgId).maybeSingle(),
    loadCertificateSettings(admin, orgId),
  ]);

  const source = sources.find((s) => s.id === parsed.data.source_id);
  if (!source) return NextResponse.json({ error: "Competition source not found." }, { status: 404 });
  if (!templateRes.data) return NextResponse.json({ error: "Template not found." }, { status: 404 });

  // Preparing a batch is allowed while the competition runs — results are
  // consumed only later, from the finalized leaderboard.
  const template = normalizeTemplateRow(templateRes.data as Record<string, unknown>);

  try {
    const prepared = await prepareBatch({
      admin,
      organizationId: orgId,
      actorUserId: auth.value.ctx.profile.id,
      template,
      settings,
      source: {
        competition_name: source.competition_name,
        phase_title: source.phase_title,
        season: source.season,
        class_name: source.class_name,
        competition_id: source.competition_id,
        event_id: source.event_id,
        phase_id: source.phase_id,
        class_id: source.class_id,
        session_id: source.session_id,
      },
      positions: parsed.data.positions,
    });
    return NextResponse.json(prepared, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Batch preparation failed." }, { status: 500 });
  }
}

export async function GET() {
  const auth = await requireCertificateAccess("certificates.view");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("certificate_batches")
    .select("*")
    .eq("organization_id", auth.value.org.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ batches: data ?? [] });
}
