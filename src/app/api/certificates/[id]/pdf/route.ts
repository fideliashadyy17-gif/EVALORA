import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { DOC_BUCKET } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";

/**
 * Stream the completed certificate PDF from private storage. Admin downloads
 * are allowed unlimited times and logged — the public counter is never reset.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCertificateAccess("certificates.view");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") === "overlay" ? "overlay" : "complete";

  const admin = createAdminClient();
  const orgId = auth.value.org.id;
  const { data: cert } = await admin
    .from("certificates")
    .select("id, certificate_number, student_name, pdf_path, overlay_path, organization_id")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!cert) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });

  const path = kind === "overlay" ? (cert.overlay_path as string | null) : (cert.pdf_path as string | null);
  if (!path) {
    return NextResponse.json(
      { error: kind === "overlay" ? "No overlay PDF exists for this certificate." : "No certificate PDF exists yet." },
      { status: 404 },
    );
  }

  const { data: blob, error } = await admin.storage.from(DOC_BUCKET).download(path);
  if (error || !blob) return NextResponse.json({ error: "PDF could not be read." }, { status: 500 });

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const suffix = kind === "overlay" ? "-overlay" : "";
  return new NextResponse(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${String(cert.certificate_number)}${suffix}.pdf"`,
      "Cache-Control": "private, max-age=0, must-revalidate",
    },
  });
}
