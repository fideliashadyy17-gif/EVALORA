import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { auditEvent, normalizeTemplateRow } from "@/lib/certificates/store";
import { certificateTemplateSchema } from "@/lib/certificates/types";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const auth = await requireCertificateAccess("certificates.view");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("certificate_templates")
    .select("*")
    .eq("id", id)
    .eq("organization_id", auth.value.org.id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Template not found." }, { status: 404 });
  return NextResponse.json({ template: normalizeTemplateRow(data as Record<string, unknown>) });
}

const SaveBody = certificateTemplateSchema.partial();

export async function PUT(request: Request, { params }: Params) {
  const auth = await requireCertificateAccess("certificates.edit");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = SaveBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid template." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data: existing } = await admin
    .from("certificate_templates")
    .select("id")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!existing) return NextResponse.json({ error: "Template not found." }, { status: 404 });

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (parsed.data.name !== undefined) update.name = parsed.data.name;
  if (parsed.data.orientation !== undefined) update.orientation = parsed.data.orientation;
  if (parsed.data.photo_enabled !== undefined) update.photo_enabled = parsed.data.photo_enabled;
  if (parsed.data.elements !== undefined) update.elements = parsed.data.elements;
  if (parsed.data.distinctions !== undefined) update.distinctions = parsed.data.distinctions;
  if (parsed.data.is_default !== undefined) update.is_default = parsed.data.is_default;

  const { data, error } = await admin
    .from("certificate_templates")
    .update(update)
    .eq("id", id)
    .eq("organization_id", orgId)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await auditEvent(admin, {
    organizationId: orgId,
    action: "template_saved",
    actorUserId: auth.value.ctx.profile.id,
    metadata: { template_id: id, name: parsed.data.name ?? null },
  });

  return NextResponse.json({ template: normalizeTemplateRow(data as Record<string, unknown>) });
}

export async function DELETE(_request: Request, { params }: Params) {
  const auth = await requireCertificateAccess("certificates.edit");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data: batches } = await admin
    .from("certificate_batches")
    .select("id")
    .eq("template_id", id)
    .eq("organization_id", orgId)
    .limit(1);
  if ((batches ?? []).length) {
    return NextResponse.json(
      { error: "This template is used by production batches. Keep it for reprint integrity." },
      { status: 409 },
    );
  }

  const { error } = await admin
    .from("certificate_templates")
    .delete()
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await auditEvent(admin, {
    organizationId: orgId,
    action: "template_deleted",
    actorUserId: auth.value.ctx.profile.id,
    metadata: { template_id: id },
  });

  return NextResponse.json({ ok: true });
}
