import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { loadCertificateSettings } from "@/lib/certificates/settings";
import { normalizeTemplateRow } from "@/lib/certificates/store";
import { renderBatchPreprint } from "@/lib/certificates/issue";

export const dynamic = "force-dynamic";

/** The pre-print PDF: static design only — names, scores and photos stay blank. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCertificateAccess("certificates.issue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data: batch } = await admin
    .from("certificate_batches")
    .select("*")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!batch) return NextResponse.json({ error: "Batch not found." }, { status: 404 });

  const { data: templateRow } = await admin
    .from("certificate_templates")
    .select("*")
    .eq("id", String(batch.template_id))
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!templateRow) return NextResponse.json({ error: "Template not found." }, { status: 404 });

  const settings = await loadCertificateSettings(admin, orgId);
  const template = normalizeTemplateRow(templateRow as Record<string, unknown>);

  try {
    const pdf = await renderBatchPreprint(admin, batch as Record<string, unknown>, template, settings);
    return new NextResponse(pdf as unknown as BodyInit, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="preprint-${String(batch.id).slice(0, 8)}.pdf"`,
        "Cache-Control": "private, max-age=0, must-revalidate",
      },
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Render failed." }, { status: 500 });
  }
}
