import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { loadCertificateSettings } from "@/lib/certificates/settings";
import { auditEvent } from "@/lib/certificates/store";
import { orgCodeFromSlug } from "@/lib/certificates/numbering";

export const dynamic = "force-dynamic";

const Patch = z.object({
  director_name: z.string().trim().max(120).nullable().optional(),
  director_title: z.string().trim().max(120).nullable().optional(),
  head_name: z.string().trim().max(120).nullable().optional(),
  head_title: z.string().trim().max(120).nullable().optional(),
  footer_text: z.string().trim().max(300).nullable().optional(),
  org_code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/, "Use 2–10 letters or digits.")
    .nullable()
    .optional(),
  number_prefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/)
    .optional(),
  signatures_enabled: z.boolean().optional(),
  default_photo_enabled: z.boolean().optional(),
  qr_enabled: z.boolean().optional(),
  public_download_enabled: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireCertificateAccess("certificates.view");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const settings = await loadCertificateSettings(admin, auth.value.org.id);
  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  const auth = await requireCertificateAccess("certificates.edit");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = Patch.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid settings." }, { status: 400 });
  }

  const orgId = auth.value.org.id;
  const admin = createAdminClient();
  const current = await loadCertificateSettings(admin, orgId);
  const patch = parsed.data;

  const update: Record<string, unknown> = { updated_at: new Date().toISOString(), updated_by: auth.value.ctx.profile.id };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) update[key] = value;
  }
  if (patch.org_code === null) update.org_code = orgCodeFromSlug(current.slug);
  if (patch.number_prefix !== undefined) update.number_prefix = patch.number_prefix;

  const { error } = await admin
    .from("certificate_settings")
    .upsert({ organization_id: orgId, ...update }, { onConflict: "organization_id" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await auditEvent(admin, {
    organizationId: orgId,
    action: "settings_updated",
    actorUserId: auth.value.ctx.profile.id,
    metadata: { fields: Object.keys(patch) },
  });

  const settings = await loadCertificateSettings(admin, orgId);
  return NextResponse.json({ settings });
}
