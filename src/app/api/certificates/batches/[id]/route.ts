import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const auth = await requireCertificateAccess("certificates.view");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("certificate_batches")
    .select("*")
    .eq("id", id)
    .eq("organization_id", auth.value.org.id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Batch not found." }, { status: 404 });

  const { data: certificates } = await admin
    .from("certificates")
    .select(
      "id, certificate_number, rank, distinction, student_name, score, status, pdf_path, overlay_path, photo_path, public_download_used_at",
    )
    .eq("batch_id", id)
    .eq("organization_id", auth.value.org.id)
    .order("rank", { ascending: true });

  return NextResponse.json({ batch: data, certificates: certificates ?? [] });
}

export async function DELETE(_request: Request, { params }: Params) {
  const auth = await requireCertificateAccess("certificates.issue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data: batch } = await admin
    .from("certificate_batches")
    .select("id, status")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!batch) return NextResponse.json({ error: "Batch not found." }, { status: 404 });

  // Never delete a batch that already produced issued certificates.
  const { data: issued } = await admin
    .from("certificates")
    .select("id")
    .eq("batch_id", id)
    .eq("organization_id", orgId)
    .neq("status", "prepared")
    .neq("status", "awaiting_results")
    .limit(1);
  if ((issued ?? []).length) {
    return NextResponse.json(
      { error: "This batch has issued certificates and cannot be deleted. Revoke certificates individually instead." },
      { status: 409 },
    );
  }

  const { error } = await admin
    .from("certificate_batches")
    .delete()
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
