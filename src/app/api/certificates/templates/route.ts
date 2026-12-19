import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { auditEvent, normalizeTemplateRow } from "@/lib/certificates/store";
import { defaultTemplateElements, DEFAULT_DISTINCTIONS } from "@/lib/certificates/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireCertificateAccess("certificates.view");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("certificate_templates")
    .select("*")
    .eq("organization_id", auth.value.org.id)
    // The organization's default (approved) template always sorts first so
    // every picker (Designer, Option A pre-print, Option B live) preselects it
    // while still allowing manual selection of any other permitted template.
    .order("is_default", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const templates = ((data ?? []) as Record<string, unknown>[]).map(normalizeTemplateRow);
  return NextResponse.json({ templates });
}

export async function POST(request: Request) {
  const auth = await requireCertificateAccess("certificates.edit");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Creation accepts a light payload; the full schema applies on save.
  const light = (body ?? {}) as Record<string, unknown>;
  const name = typeof light.name === "string" && light.name.trim() ? light.name.trim().slice(0, 120) : "Certificate template";
  const orientation = light.orientation === "portrait" ? "portrait" : "landscape";

  const admin = createAdminClient();
  const orgId = auth.value.org.id;
  const { data, error } = await admin
    .from("certificate_templates")
    .insert({
      organization_id: orgId,
      name,
      orientation,
      photo_enabled: Boolean(light.photo_enabled),
      elements: Array.isArray(light.elements) && light.elements.length ? light.elements : defaultTemplateElements(orientation),
      distinctions: Array.isArray(light.distinctions) && light.distinctions.length ? light.distinctions : [...DEFAULT_DISTINCTIONS],
      is_default: Boolean(light.is_default),
      created_by: auth.value.ctx.profile.id,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await auditEvent(admin, {
    organizationId: orgId,
    action: "template_saved",
    actorUserId: auth.value.ctx.profile.id,
    metadata: { template_id: data.id, name },
  });

  return NextResponse.json({ template: normalizeTemplateRow(data as Record<string, unknown>) }, { status: 201 });
}
