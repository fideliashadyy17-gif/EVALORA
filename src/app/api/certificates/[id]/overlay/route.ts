import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { DOC_BUCKET } from "@/lib/certificates/store";
import { appendCalibrationPage } from "@/lib/certificates/render";

export const dynamic = "force-dynamic";

/**
 * The mandatory variable-data overlay PDF (name/score/photo/signatures only).
 * `?calibration=1` appends the printer alignment page for test prints.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCertificateAccess("certificates.issue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const url = new URL(request.url);
  const calibration = url.searchParams.get("calibration") === "1";

  const admin = createAdminClient();
  const orgId = auth.value.org.id;
  const { data: cert } = await admin
    .from("certificates")
    .select("id, certificate_number, overlay_path")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!cert) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });
  if (!cert.overlay_path) {
    return NextResponse.json({ error: "No overlay PDF exists for this certificate." }, { status: 404 });
  }

  const { data: blob, error } = await admin.storage.from(DOC_BUCKET).download(String(cert.overlay_path));
  if (error || !blob) return NextResponse.json({ error: "Overlay PDF could not be read." }, { status: 500 });

  let bytes: Uint8Array = new Uint8Array(await blob.arrayBuffer());
  if (calibration) {
    try {
      bytes = await appendCalibrationPage(bytes);
    } catch {
      /* fall back to the plain overlay */
    }
  }

  return new NextResponse(bytes as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${String(cert.certificate_number)}-overlay.pdf"`,
      "Cache-Control": "private, max-age=0, must-revalidate",
    },
  });
}
