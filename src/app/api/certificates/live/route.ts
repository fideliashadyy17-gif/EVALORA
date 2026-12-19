import { NextResponse } from "next/server";
import { z } from "zod";
import { uuidSchema } from "@/lib/ids";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { listCertificateSources, loadFinalizedLeaderboard } from "@/lib/certificates/leaderboard";
import { loadCertificateSettings } from "@/lib/certificates/settings";
import { normalizeTemplateRow } from "@/lib/certificates/store";
import { generateLiveCertificate } from "@/lib/certificates/issue";

export const dynamic = "force-dynamic";

const Body = z.object({
  source_id: z.string().min(3).max(64),
  template_id: uuidSchema,
  participant_id: z.string().min(3).max(64),
  photo_path: z.string().max(300).nullable().optional(),
  photo_transform: z.record(z.string(), z.unknown()).nullable().optional(),
});

/** Option B — generate a complete branded certificate for one student, instantly. */
export async function POST(request: Request) {
  const auth = await requireCertificateAccess("certificates.issue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }

  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const [sources, templateRes] = await Promise.all([
    listCertificateSources(admin, orgId),
    admin.from("certificate_templates").select("*").eq("id", parsed.data.template_id).eq("organization_id", orgId).maybeSingle(),
  ]);
  const source = sources.find((s) => s.id === parsed.data.source_id);
  if (!source) return NextResponse.json({ error: "Competition source not found." }, { status: 404 });
  if (!source.session_id) return NextResponse.json({ error: "This source has no competition session." }, { status: 409 });
  if (!templateRes.data) return NextResponse.json({ error: "Template not found." }, { status: 404 });

  // The official leaderboard must be final — live generation never invents ranks.
  const leaderboardResult = await loadFinalizedLeaderboard(admin, source.session_id, orgId);
  if (!leaderboardResult.ok) {
    const status = leaderboardResult.error === "not_finalized" ? 409 : 500;
    const message =
      leaderboardResult.error === "not_finalized"
        ? "The competition has not finished yet — live certificates are only available after finalization."
        : "The finalized leaderboard could not be loaded.";
    return NextResponse.json({ error: message, code: leaderboardResult.error }, { status });
  }

  const entry = leaderboardResult.leaderboard.entries.find(
    (e) => e.participant_id === parsed.data.participant_id,
  );
  if (!entry) return NextResponse.json({ error: "Student not found on the finalized leaderboard." }, { status: 404 });

  const settings = await loadCertificateSettings(admin, orgId);
  const template = normalizeTemplateRow(templateRes.data as Record<string, unknown>);

  try {
    const result = await generateLiveCertificate({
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
      entry,
      photoPath: parsed.data.photo_path ?? null,
      photoTransform: parsed.data.photo_transform ?? null,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Certificate generation failed.";
    const conflict = /already exists/i.test(message);
    return NextResponse.json({ error: message }, { status: conflict ? 409 : 500 });
  }
}
