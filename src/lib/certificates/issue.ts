/**
 * Certificate issuance workflows — Option A (pre-print + automatic leaderboard
 * completion) and Option B (live generation during the ceremony).
 *
 * Results always come from the official finalized leaderboard; nothing here
 * accepts manually entered scores or ranks.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  distinctionForRank,
  type CertificateData,
} from "./types";
import type { ResolvedCertificateSettings } from "./settings";
import {
  editionYearFromAcademicYear,
  loadFinalizedLeaderboard,
  seasonToYear,
  type FinalizedLeaderboard,
  type ResolvedLeaderboardEntry,
} from "./leaderboard";
import {
  auditEvent,
  buildCertificateData,
  customUrlsFromElements,
  loadRenderAssets,
  publicVerifyUrl,
  renderModes,
  renderPdfFromPlans,
  templateNeedsLogo,
  uploadCertificatePdf,
  type SourceContext,
  type TemplateRow,
} from "./store";

/**
 * Allocate the next certificate number. `editionYear` is the competition's
 * official edition year stored in Evalora (never the server date) and is
 * embedded in the number; when no official edition exists the Postgres
 * function falls back to the current year exactly as before.
 */
async function nextNumber(
  admin: SupabaseClient,
  organizationId: string,
  editionYear: number | null = null,
): Promise<string> {
  const { data, error } = await admin.rpc("next_certificate_number", {
    p_org: organizationId,
    p_year: editionYear,
  });
  if (error || typeof data !== "string" || !data) {
    throw new Error(error?.message || "Certificate numbering failed.");
  }
  return data;
}

/**
 * The official edition for a stored batch, resolved only from Evalora data:
 * event settings.season → event academic year → class academic year.
 * Falls back to the snapshot on the batch (written at prepare time from the
 * same rules) when no linkage exists. Never reads the server clock.
 */
export async function officialBatchSeason(
  admin: SupabaseClient,
  batch: Record<string, unknown>,
): Promise<string | null> {
  const eventId = typeof batch.event_id === "string" ? batch.event_id : null;
  if (eventId) {
    const { data: ev } = await admin
      .from("competition_events")
      .select("settings, academic_year:academic_years(name)")
      .eq("id", eventId)
      .maybeSingle();
    if (ev) {
      const settings = (ev.settings ?? {}) as Record<string, unknown>;
      const explicit = typeof settings.season === "string" ? settings.season.trim() : "";
      if (explicit) return explicit;
      const fromYear = editionYearFromAcademicYear(
        (ev.academic_year as { name?: string | null } | null)?.name ?? null,
      );
      if (fromYear) return fromYear;
    }
  }
  const classId = typeof batch.class_id === "string" ? batch.class_id : null;
  if (classId) {
    const { data: cls } = await admin
      .from("classes")
      .select("academic_year:academic_years(name)")
      .eq("id", classId)
      .maybeSingle();
    const fromYear = editionYearFromAcademicYear(
      (cls?.academic_year as { name?: string | null } | null)?.name ?? null,
    );
    if (fromYear) return fromYear;
  }
  return typeof batch.season === "string" && batch.season ? batch.season : null;
}

export interface PrepareBatchInput {
  admin: SupabaseClient;
  organizationId: string;
  actorUserId: string;
  template: TemplateRow;
  settings: ResolvedCertificateSettings;
  source: SourceContext & {
    competition_id?: string | null;
    event_id?: string | null;
    phase_id?: string | null;
    class_id?: string | null;
    session_id?: string | null;
  };
  positions: number;
  /** Selected first position (leaderboard rank) the batch starts at — defaults to 1. */
  startRank?: number;
}

export interface PreparedBatch {
  batchId: string;
  positions: Array<{ rank: number; distinction: string; certificate_id: string; certificate_number: string }>;
}

/** Option A step 1 — reserve numbered positions and render pre-print sheets. */
export async function prepareBatch(input: PrepareBatchInput): Promise<PreparedBatch> {
  const { admin, organizationId, template, source } = input;
  const positions = Math.min(100, Math.max(1, Math.trunc(input.positions)));
  // The selected position is carried through verbatim — never defaulted to
  // rank 1 — so a batch prepared "for position 2" reserves rank 2, not Champion.
  const startRank = Math.min(1000, Math.max(1, Math.trunc(input.startRank ?? 1)));

  const { data: batch, error: batchError } = await admin
    .from("certificate_batches")
    .insert({
      organization_id: organizationId,
      template_id: template.id,
      competition_id: source.competition_id ?? null,
      event_id: source.event_id ?? null,
      phase_id: source.phase_id ?? null,
      class_id: source.class_id ?? null,
      session_id: source.session_id ?? null,
      competition_name: source.competition_name,
      phase_title: source.phase_title ?? null,
      season: source.season ?? null,
      class_name: source.class_name ?? null,
      positions: [],
      photo_enabled: template.photo_enabled,
      status: "prepared",
      prepared_by: input.actorUserId,
    })
    .select()
    .single();

  if (batchError || !batch) throw new Error(batchError?.message || "Batch creation failed.");

  const prepared: PreparedBatch["positions"] = [];
  const editionYear = seasonToYear(source.season);
  for (let rank = startRank; rank < startRank + positions; rank += 1) {
    const number = await nextNumber(admin, organizationId, editionYear);
    const distinction = distinctionForRank(rank, template.distinctions);
    const { data: cert, error } = await admin
      .from("certificates")
      .insert({
        organization_id: organizationId,
        certificate_number: number,
        template_id: template.id,
        batch_id: batch.id,
        kind: "preprint",
        competition_id: source.competition_id ?? null,
        event_id: source.event_id ?? null,
        phase_id: source.phase_id ?? null,
        class_id: source.class_id ?? null,
        session_id: source.session_id ?? null,
        student_name: "",
        class_name: source.class_name ?? null,
        competition_name: source.competition_name,
        phase_title: source.phase_title ?? null,
        season: source.season ?? null,
        rank,
        distinction,
        status: "prepared",
        created_by: input.actorUserId,
      })
      .select("id, certificate_number")
      .single();
    if (error || !cert) throw new Error(error?.message || "Certificate position creation failed.");
    prepared.push({ rank, distinction, certificate_id: cert.id, certificate_number: number });
  }

  const { error: updateError } = await admin
    .from("certificate_batches")
    .update({ positions: prepared, updated_at: new Date().toISOString() })
    .eq("id", batch.id)
    .eq("organization_id", organizationId);
  if (updateError) throw new Error(updateError.message);

  await auditEvent(admin, {
    organizationId,
    batchId: batch.id,
    action: "batch_prepared",
    actorUserId: input.actorUserId,
    metadata: { positions, start_rank: startRank, competition: source.competition_name },
  });

  return { batchId: batch.id, positions: prepared };
}

/** Option A — the physical pre-print PDF (static layer only, one page per position). */
export async function renderBatchPreprint(
  admin: SupabaseClient,
  batch: Record<string, unknown>,
  template: TemplateRow,
  settings: ResolvedCertificateSettings,
): Promise<Uint8Array> {
  const source: SourceContext = {
    competition_name: String(batch.competition_name ?? "Competition"),
    phase_title: (batch.phase_title as string | null) ?? null,
    season: (await officialBatchSeason(admin, batch)) ?? (batch.season as string | null) ?? null,
    class_name: (batch.class_name as string | null) ?? null,
  };
  const assets = await loadRenderAssets(admin, settings, {
    customUrls: customUrlsFromElements(template.elements),
    requireLogo: templateNeedsLogo(template.elements),
  });

  const positions = (Array.isArray(batch.positions) ? batch.positions : []) as Array<{
    rank: number;
    distinction: string;
    certificate_number: string;
  }>;

  const pages = positions.map((position) => {
    const data = buildCertificateData(settings, source, {
      student_name: "",
      score: null,
      rank: position.rank,
      distinction: position.distinction,
      certificate_number: position.certificate_number,
    });
    return renderModes({ template, settings, source, assets }, data, "preprint", {
      qrPayload: publicVerifyUrl(position.certificate_number),
    });
  });

  if (!pages.length) throw new Error("This batch has no prepared positions.");
  return renderPdfFromPlans(template.orientation, pages, assets);
}

export interface CompleteBatchResult {
  generated: number;
  skipped: number;
  entries: number;
  /** Per-position skip reasons (render/upload/update failures) so a silent
   *  generated=0 run is diagnosable from the API response alone. */
  reasons: string[];
}

/**
 * Option A step 2 — match the official finalized leaderboard onto the
 * prepared positions in official order and produce the completed certificates
 * plus their variable-data overlays.
 */
export async function completeBatch(input: {
  admin: SupabaseClient;
  organizationId: string;
  actorUserId: string;
  batch: Record<string, unknown>;
  template: TemplateRow;
  settings: ResolvedCertificateSettings;
  leaderboard: FinalizedLeaderboard;
}): Promise<CompleteBatchResult> {
  const { admin, organizationId, batch, template, settings, leaderboard } = input;

  const source: SourceContext = {
    competition_name: String(batch.competition_name ?? "Competition"),
    phase_title: (batch.phase_title as string | null) ?? null,
    season: (await officialBatchSeason(admin, batch)) ?? (batch.season as string | null) ?? null,
    class_name: (batch.class_name as string | null) ?? null,
  };

  const { data: certRows, error: certError } = await admin
    .from("certificates")
    .select("*")
    .eq("batch_id", String(batch.id))
    .eq("organization_id", organizationId)
    .order("rank", { ascending: true });
  if (certError) throw new Error(certError.message);
  const certs = (certRows ?? []) as Array<Record<string, unknown>>;

  const assets = await loadRenderAssets(admin, settings, {
    customUrls: customUrlsFromElements(template.elements),
    requireLogo: templateNeedsLogo(template.elements),
  });

  let generated = 0;
  let skipped = 0;
  const reasons: string[] = [];
  const ordered = [...leaderboard.entries];

  for (let i = 0; i < ordered.length; i += 1) {
    const entry = ordered[i];
    const positionRank = i + 1;
    let cert = certs.find((c) => Number(c.rank) === positionRank) ?? null;

    if (cert && cert.participant_id && cert.status !== "prepared" && cert.status !== "awaiting_results") {
      // Already issued for someone — never silently overwrite an issued record.
      if (cert.participant_id !== entry.participant_id) {
        reasons.push(`occupied rank ${positionRank} by another participant`);
        skipped += 1;
        continue;
      }
    }

    const distinction = cert
      ? String(cert.distinction)
      : distinctionForRank(positionRank, template.distinctions);

    if (!cert) {
      const number = await nextNumber(admin, organizationId, seasonToYear(source.season));
      const { data: created, error } = await admin
        .from("certificates")
        .insert({
          organization_id: organizationId,
          certificate_number: number,
          template_id: template.id,
          batch_id: String(batch.id),
          kind: "preprint",
          competition_id: (batch.competition_id as string | null) ?? null,
          event_id: (batch.event_id as string | null) ?? null,
          phase_id: (batch.phase_id as string | null) ?? null,
          class_id: (batch.class_id as string | null) ?? null,
          session_id: (batch.session_id as string | null) ?? null,
          student_name: "",
          class_name: source.class_name,
          competition_name: source.competition_name,
          phase_title: source.phase_title,
          season: source.season,
          rank: positionRank,
          distinction,
          status: "prepared",
          created_by: input.actorUserId,
        })
        .select("*")
        .single();
      if (error || !created) {
        reasons.push(`insert rank ${positionRank}: ${error?.message ?? "no row"}`);
        skipped += 1;
        continue;
      }
      cert = created as Record<string, unknown>;
    }

    const data = buildCertificateData(settings, source, {
      student_name: entry.student_name,
      score: entry.score,
      rank: entry.rank,
      distinction,
      certificate_number: String(cert.certificate_number),
    });

    const completePlan = renderModes({ template, settings, source, assets }, data, "complete", {
      qrPayload: publicVerifyUrl(String(cert.certificate_number)),
    });
    const overlayPlan = renderModes({ template, settings, source, assets }, data, "overlay");

    let pdfPath = cert.pdf_path as string | null;
    let overlayPath = cert.overlay_path as string | null;
    try {
      const completePdf = await renderPdfFromPlans(template.orientation, [completePlan], assets);
      pdfPath = await uploadCertificatePdf(
        admin,
        organizationId,
        `${String(cert.certificate_number)}.pdf`,
        completePdf,
      );
      if (overlayPlan.length) {
        const overlayPdf = await renderPdfFromPlans(template.orientation, [overlayPlan], assets);
        overlayPath = await uploadCertificatePdf(
          admin,
          organizationId,
          `${String(cert.certificate_number)}-overlay.pdf`,
          overlayPdf,
        );
      }
    } catch (err) {
      reasons.push(`render/upload rank ${positionRank}: ${err instanceof Error ? err.message : String(err)}`);
      skipped += 1;
      continue;
    }

    const { error: updateError } = await admin
      .from("certificates")
      .update({
        student_name: entry.student_name,
        student_id: entry.student_id,
        participant_id: entry.participant_id,
        score: entry.score,
        rank: entry.rank,
        distinction,
        pdf_path: pdfPath,
        overlay_path: overlayPath,
        status: "issued",
        issued_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", String(cert.id))
      .eq("organization_id", organizationId);
    if (updateError) {
      reasons.push(`update rank ${positionRank}: ${updateError.message}`);
      skipped += 1;
      continue;
    }
    generated += 1;
  }

  await admin
    .from("certificate_batches")
    .update({ status: "completed", completed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", String(batch.id))
    .eq("organization_id", organizationId);

  await auditEvent(admin, {
    organizationId,
    batchId: String(batch.id),
    action: "batch_completed",
    actorUserId: input.actorUserId,
    metadata: { generated, skipped, entries: ordered.length, leaderboard_source: leaderboard.source },
  });
  await auditEvent(admin, {
    organizationId,
    batchId: String(batch.id),
    action: "certificates_generated",
    actorUserId: input.actorUserId,
    metadata: { generated },
  });

  return { generated, skipped, entries: ordered.length, reasons };
}

/** Option B — live certificate for one student, straight to print. */
export async function generateLiveCertificate(input: {
  admin: SupabaseClient;
  organizationId: string;
  actorUserId: string;
  template: TemplateRow;
  settings: ResolvedCertificateSettings;
  source: SourceContext & {
    competition_id?: string | null;
    event_id?: string | null;
    phase_id?: string | null;
    class_id?: string | null;
    session_id?: string | null;
  };
  entry: ResolvedLeaderboardEntry;
  photoPath?: string | null;
  photoTransform?: Record<string, unknown> | null;
}): Promise<{ id: string; certificate_number: string }> {
  const { admin, organizationId, template, settings, source, entry } = input;

  const distinction = distinctionForRank(entry.rank, template.distinctions);
  const number = await nextNumber(admin, organizationId, seasonToYear(source.season));

  const { data: cert, error } = await admin
    .from("certificates")
    .insert({
      organization_id: organizationId,
      certificate_number: number,
      template_id: template.id,
      kind: "live",
      competition_id: source.competition_id ?? null,
      event_id: source.event_id ?? null,
      phase_id: source.phase_id ?? null,
      class_id: source.class_id ?? null,
      session_id: source.session_id ?? null,
      participant_id: entry.participant_id,
      student_id: entry.student_id,
      student_name: entry.student_name,
      class_name: source.class_name ?? null,
      competition_name: source.competition_name,
      phase_title: source.phase_title ?? null,
      season: source.season ?? null,
      score: entry.score,
      rank: entry.rank,
      distinction,
      photo_path: input.photoPath ?? null,
      photo_transform: input.photoTransform ?? null,
      status: "issued",
      issued_at: new Date().toISOString(),
      created_by: input.actorUserId,
    })
    .select("*")
    .single();

  if (error || !cert) {
    if (error && /uq_certificates_active_distinction|unique/i.test(error.message)) {
      throw new Error("A certificate for this student, session and distinction already exists.");
    }
    throw new Error(error?.message || "Certificate creation failed.");
  }

  const data = buildCertificateData(settings, source, {
    student_name: entry.student_name,
    score: entry.score,
    rank: entry.rank,
    distinction,
    certificate_number: number,
  });

  const assets = await loadRenderAssets(admin, settings, {
    photoPath: input.photoPath ?? null,
    customUrls: customUrlsFromElements(template.elements),
    requireLogo: templateNeedsLogo(template.elements),
  });
  const completePlan = renderModes({ template, settings, source, assets }, data, "complete", {
    qrPayload: publicVerifyUrl(number),
  });
  const completePdf = await renderPdfFromPlans(template.orientation, [completePlan], assets);
  const pdfPath = await uploadCertificatePdf(admin, organizationId, `${number}.pdf`, completePdf);

  await admin
    .from("certificates")
    .update({ pdf_path: pdfPath, updated_at: new Date().toISOString() })
    .eq("id", cert.id)
    .eq("organization_id", organizationId);

  await auditEvent(admin, {
    organizationId,
    certificateId: cert.id,
    action: "issued",
    actorUserId: input.actorUserId,
    metadata: { number, student: entry.student_name, rank: entry.rank },
  });

  return { id: cert.id, certificate_number: number };
}

/** Regenerate complete + overlay PDFs for a certificate (photo attach, reissue). */
export async function regenerateCertificatePdfs(input: {
  admin: SupabaseClient;
  organizationId: string;
  cert: Record<string, unknown>;
  template: TemplateRow;
  settings: ResolvedCertificateSettings;
  source: SourceContext;
  photoPath?: string | null;
}): Promise<{ pdf_path: string; overlay_path: string | null }> {
  const { admin, organizationId, cert, template, settings, source } = input;
  const data = buildCertificateData(settings, source, {
    student_name: String(cert.student_name ?? ""),
    score: (cert.score as number | null) ?? null,
    rank: (cert.rank as number | null) ?? null,
    distinction: String(cert.distinction ?? ""),
    certificate_number: String(cert.certificate_number ?? ""),
    date: cert.issued_at ? new Date(String(cert.issued_at)) : undefined,
  });
  const assets = await loadRenderAssets(admin, settings, {
    photoPath: input.photoPath ?? (cert.photo_path as string | null),
    customUrls: customUrlsFromElements(template.elements),
    requireLogo: templateNeedsLogo(template.elements),
  });
  const number = String(cert.certificate_number);
  const completePlan = renderModes({ template, settings, source, assets }, data, "complete", {
    qrPayload: publicVerifyUrl(number),
  });
  const overlayPlan = renderModes({ template, settings, source, assets }, data, "overlay");
  const completePdf = await renderPdfFromPlans(template.orientation, [completePlan], assets);
  const pdfPath = await uploadCertificatePdf(admin, organizationId, `${number}.pdf`, completePdf);
  let overlayPath = cert.overlay_path as string | null;
  if (overlayPlan.length) {
    const overlayPdf = await renderPdfFromPlans(template.orientation, [overlayPlan], assets);
    overlayPath = await uploadCertificatePdf(admin, organizationId, `${number}-overlay.pdf`, overlayPdf);
  }
  return { pdf_path: pdfPath, overlay_path: overlayPath };
}

export { loadFinalizedLeaderboard };
export type { FinalizedLeaderboard, ResolvedLeaderboardEntry };
export type { CertificateData };
