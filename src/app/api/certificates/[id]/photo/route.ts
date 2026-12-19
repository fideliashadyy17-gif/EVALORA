import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { auditEvent, PHOTO_BUCKET } from "@/lib/certificates/store";
import { normalizeTemplateRow } from "@/lib/certificates/store";
import { loadCertificateSettings } from "@/lib/certificates/settings";
import { regenerateCertificatePdfs } from "@/lib/certificates/issue";
import type { SourceContext } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Map([
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
  ["image/webp", ".webp"],
]);

/**
 * Attach a student photo (upload from computer/mobile/camera, pre-cropped by
 * the client) to a certificate and regenerate its PDFs.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCertificateAccess("certificates.issue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data: cert } = await admin
    .from("certificates")
    .select("*")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!cert) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const file = form.get("photo");
  if (!(file instanceof File)) return NextResponse.json({ error: "Photo file is required." }, { status: 400 });
  if (file.size > MAX_PHOTO_BYTES) return NextResponse.json({ error: "Photo must be 8 MB or smaller." }, { status: 413 });
  const ext = ALLOWED.get(file.type);
  if (!ext) return NextResponse.json({ error: "Only PNG, JPEG or WebP images are supported." }, { status: 415 });

  let transform: Record<string, unknown> | null = null;
  const transformRaw = form.get("transform");
  if (typeof transformRaw === "string" && transformRaw) {
    try {
      transform = JSON.parse(transformRaw) as Record<string, unknown>;
    } catch {
      transform = null;
    }
  }

  const photoPath = `${orgId}/${id}${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { error: uploadError } = await admin.storage
    .from(PHOTO_BUCKET)
    .upload(photoPath, bytes as unknown as Blob, { upsert: true, contentType: file.type });
  if (uploadError) return NextResponse.json({ error: `Upload failed: ${uploadError.message}` }, { status: 500 });

  const { error: updateError } = await admin
    .from("certificates")
    .update({ photo_path: photoPath, photo_transform: transform, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", orgId);
  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });

  // Regenerate the PDFs so the photo appears in complete + overlay output.
  const { data: templateRow } = await admin
    .from("certificate_templates")
    .select("*")
    .eq("id", String(cert.template_id))
    .eq("organization_id", orgId)
    .maybeSingle();

  let regenerated = false;
  if (templateRow && cert.status !== "prepared" && cert.student_name) {
    const settings = await loadCertificateSettings(admin, orgId);
    const source: SourceContext = {
      competition_name: String(cert.competition_name ?? "Competition"),
      phase_title: (cert.phase_title as string | null) ?? null,
      season: (cert.season as string | null) ?? null,
      class_name: (cert.class_name as string | null) ?? null,
    };
    try {
      const paths = await regenerateCertificatePdfs({
        admin,
        organizationId: orgId,
        cert: cert as Record<string, unknown>,
        template: normalizeTemplateRow(templateRow as Record<string, unknown>),
        settings,
        source,
        photoPath,
      });
      await admin
        .from("certificates")
        .update({ pdf_path: paths.pdf_path, overlay_path: paths.overlay_path, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("organization_id", orgId);
      regenerated = true;
    } catch {
      /* photo stored; PDF regeneration can be retried by re-sending */
    }
  }

  await auditEvent(admin, {
    organizationId: orgId,
    certificateId: id,
    action: "photo_attached",
    actorUserId: auth.value.ctx.profile.id,
    metadata: { path: photoPath, regenerated },
  });

  return NextResponse.json({ ok: true, photo_path: photoPath, regenerated });
}
