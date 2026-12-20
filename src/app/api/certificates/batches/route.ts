import { NextResponse } from "next/server";
import { z } from "zod";
import { uuidSchema } from "@/lib/ids";
import { createAdminClient } from "@/lib/supabase/server";
import { can, MANAGER_ROLES } from "@/lib/auth";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { listCertificateSources } from "@/lib/certificates/leaderboard";
import { loadCertificateSettings } from "@/lib/certificates/settings";
import { DOC_BUCKET, PHOTO_BUCKET, auditEvent, normalizeTemplateRow } from "@/lib/certificates/store";
import { prepareBatch } from "@/lib/certificates/issue";

export const dynamic = "force-dynamic";

const PrepareBody = z.object({
  template_id: uuidSchema,
  source_id: z.string().min(3).max(64),
  positions: z.number().int().min(1).max(100),
  /** Selected first position (leaderboard rank) — defaults to 1. */
  start_rank: z.number().int().min(1).max(1000).optional().default(1),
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
      startRank: parsed.data.start_rank,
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
  // One round trip: batch rows + academic year (via class) + per-batch
  // generated-file counts. The heavy `positions` array is summarised into
  // counts/rank range instead of shipping every row to the list view.
  const { data, error } = await admin
    .from("certificate_batches")
    .select(
      "*, class:classes(id, academic_year:academic_years(name)), certs:certificates(id, pdf_path, overlay_path, photo_path)",
    )
    .eq("organization_id", auth.value.org.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  type BatchRow = {
    class: { academic_year?: { name?: string | null } | null } | null;
    certs: { pdf_path: string | null; overlay_path: string | null; photo_path: string | null }[];
    positions: unknown;
    [key: string]: unknown;
  };

  const batches = ((data ?? []) as unknown as BatchRow[]).map((row) => {
    const { class: klass, certs: certRows, positions: positionList, ...rest } = row;
    const positions = Array.isArray(positionList) ? positionList : [];
    const ranks = positions
      .map((p) => Number((p as { rank?: unknown } | null)?.rank))
      .filter((n) => Number.isFinite(n));
    const certs = certRows ?? [];
    return {
      ...rest,
      academic_year: klass?.academic_year?.name ?? null,
      positions_count: positions.length,
      rank_min: ranks.length ? Math.min(...ranks) : null,
      rank_max: ranks.length ? Math.max(...ranks) : null,
      certificates_total: certs.length,
      files_generated: certs.filter((c) => c.pdf_path).length,
      overlays_generated: certs.filter((c) => c.overlay_path).length,
      photos_attached: certs.filter((c) => c.photo_path).length,
    };
  });

  return NextResponse.json({ batches });
}

/**
 * Controlled batch deletion — organization managers (and Super Admins) only.
 *
 * Deletes exactly one batch: its not-yet-issued certificate rows and every
 * storage file those rows own (preprint overlay, PDF, photo). Issued or
 * printed certificates block the deletion (409). Storage is cleaned FIRST —
 * if any file cannot be removed, no record is touched and the exact failure
 * is returned instead of a false success. The template, signatory settings,
 * competition records, official results and other batches are never touched.
 * The deletion is recorded in the audit log as `batch_deleted`.
 */
export async function DELETE(request: Request) {
  const auth = await requireCertificateAccess("certificates.issue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { ctx, org } = auth.value;
  if (!can(ctx, org.id, MANAGER_ROLES)) {
    return NextResponse.json(
      { error: "Only organization administrators can delete production batches." },
      { status: 403 },
    );
  }

  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Batch id is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: batch, error: batchErr } = await admin
    .from("certificate_batches")
    .select("*")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (batchErr) return NextResponse.json({ error: batchErr.message }, { status: 500 });
  if (!batch) return NextResponse.json({ error: "Batch not found." }, { status: 404 });

  const { data: certs, error: certsErr } = await admin
    .from("certificates")
    .select("id, status, pdf_path, overlay_path, photo_path")
    .eq("batch_id", id)
    .eq("organization_id", org.id);
  if (certsErr) return NextResponse.json({ error: certsErr.message }, { status: 500 });
  const rows = certs ?? [];

  const blocking = rows.filter((c) => c.status !== "prepared" && c.status !== "awaiting_results");
  if (blocking.length > 0) {
    return NextResponse.json(
      {
        error: `This batch has ${blocking.length} issued or printed certificate(s) and cannot be deleted. Issued certificates are permanent.`,
      },
      { status: 409 },
    );
  }

  // ── Storage first: never delete a record whose file removal failed ──
  const docPaths = rows.flatMap((c) => [c.pdf_path, c.overlay_path]).filter((p): p is string => !!p);
  const photoPaths = rows.map((c) => c.photo_path).filter((p): p is string => !!p);
  const failures: string[] = [];
  const cleaned: string[] = [];
  if (docPaths.length > 0) {
    const { error } = await admin.storage.from(DOC_BUCKET).remove(docPaths);
    if (error) failures.push(`certificate-docs: ${error.message}`);
    else cleaned.push(`${docPaths.length} document file(s)`);
  }
  if (photoPaths.length > 0) {
    const { error } = await admin.storage.from(PHOTO_BUCKET).remove(photoPaths);
    if (error) failures.push(`certificate-photos: ${error.message}`);
    else cleaned.push(`${photoPaths.length} photo file(s)`);
  }
  if (failures.length > 0) {
    const partial = cleaned.length > 0 ? `${cleaned.join(" and ")} were already removed; ` : "";
    return NextResponse.json(
      {
        error: `Batch deletion aborted before any record was deleted. ${partial}${failures.join("; ")}. Re-run the deletion to finish.`,
        failures,
      },
      { status: 500 },
    );
  }

  // ── Records: certificate rows first (FK would otherwise null them out),
  //    then the batch row itself. ──
  const { error: delCerts } = await admin
    .from("certificates")
    .delete()
    .eq("batch_id", id)
    .eq("organization_id", org.id);
  if (delCerts) {
    return NextResponse.json(
      { error: `Storage files were removed but certificate records could not be deleted: ${delCerts.message}` },
      { status: 500 },
    );
  }

  const { error: delBatch } = await admin
    .from("certificate_batches")
    .delete()
    .eq("id", id)
    .eq("organization_id", org.id);
  if (delBatch) {
    return NextResponse.json(
      { error: `Files and certificate records were removed but the batch row could not be deleted: ${delBatch.message}` },
      { status: 500 },
    );
  }

  await auditEvent(admin, {
    organizationId: org.id,
    actorUserId: ctx.profile.id,
    action: "batch_deleted",
    metadata: {
      batch_id: id,
      competition_name: batch.competition_name,
      phase_title: batch.phase_title,
      certificates_deleted: rows.length,
      files_deleted: docPaths.length + photoPaths.length,
    },
  }).catch(() => undefined);

  return NextResponse.json({
    ok: true,
    certificates_deleted: rows.length,
    files_deleted: docPaths.length + photoPaths.length,
  });
}
