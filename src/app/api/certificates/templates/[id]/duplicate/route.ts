import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { auditEvent, normalizeTemplateRow } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";

/** Duplicate a template for reuse with another competition. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCertificateAccess("certificates.edit");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data: source } = await admin
    .from("certificate_templates")
    .select("*")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!source) return NextResponse.json({ error: "Template not found." }, { status: 404 });

  const row = source as Record<string, unknown>;
  const { data, error } = await admin
    .from("certificate_templates")
    .insert({
      organization_id: orgId,
      name: `${String(row.name ?? "Certificate")} (copy)`.slice(0, 120),
      orientation: row.orientation,
      photo_enabled: row.photo_enabled,
      elements: row.elements,
      distinctions: row.distinctions,
      is_default: false,
      created_by: auth.value.ctx.profile.id,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await auditEvent(admin, {
    organizationId: orgId,
    action: "template_saved",
    actorUserId: auth.value.ctx.profile.id,
    metadata: { template_id: data.id, duplicated_from: id },
  });

  return NextResponse.json({ template: normalizeTemplateRow(data as Record<string, unknown>) }, { status: 201 });
}
