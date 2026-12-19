import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { auditEvent, PHOTO_BUCKET } from "@/lib/certificates/store";
import { loadCertificateSettings } from "@/lib/certificates/settings";

export const dynamic = "force-dynamic";

const MAX_BYTES = 6 * 1024 * 1024;
const ALLOWED = new Map([
  ["image/png", ".png"],
  ["image/jpeg", ".jpg"],
  ["image/webp", ".webp"],
]);
const KINDS = new Set(["director_signature", "head_signature", "stamp", "custom"]);
// certificate_settings stores these under *_path columns (see migration
// 20261218220000) — the upload kind is NOT the column name.
const SETTINGS_COLUMN: Record<string, string> = {
  director_signature: "director_signature_path",
  head_signature: "head_signature_path",
  stamp: "stamp_path",
};

/**
 * Upload a signature or stamp image for the organization's certificate
 * identity. Stored privately in the certificate photos bucket — only reachable
 * server-side when rendering this organization's certificates.
 */
export async function POST(request: Request) {
  const auth = await requireCertificateAccess("certificates.edit");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const kind = String(form.get("kind") ?? "");
  if (!KINDS.has(kind)) return NextResponse.json({ error: "Unknown asset kind." }, { status: 400 });

  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Image file is required." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Image must be 6 MB or smaller." }, { status: 413 });
  const ext = ALLOWED.get(file.type);
  if (!ext) return NextResponse.json({ error: "Only PNG, JPEG or WebP images are supported." }, { status: 415 });

  const orgId = auth.value.org.id;
  // Custom artwork gets a unique name; identity assets keep stable names.
  const path =
    kind === "custom"
      ? `${orgId}/custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}${ext}`
      : `${orgId}/${kind}${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());

  const admin = createAdminClient();
  const { error } = await admin.storage
    .from(PHOTO_BUCKET)
    .upload(path, bytes as unknown as Blob, { upsert: true, contentType: file.type });
  if (error) return NextResponse.json({ error: `Upload failed: ${error.message}` }, { status: 500 });

  if (kind !== "custom") {
    const column = SETTINGS_COLUMN[kind];
    if (!column) return NextResponse.json({ error: "Unknown asset kind." }, { status: 400 });
    const { error: updateError } = await admin
      .from("certificate_settings")
      .upsert(
        {
          organization_id: orgId,
          [column]: path,
          updated_by: auth.value.ctx.profile.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "organization_id" },
      );
    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  await auditEvent(admin, {
    organizationId: orgId,
    action: "settings_updated",
    actorUserId: auth.value.ctx.profile.id,
    metadata: { uploaded: kind, path },
  });

  const settings = await loadCertificateSettings(admin, orgId);
  return NextResponse.json({ ok: true, path, settings });
}
