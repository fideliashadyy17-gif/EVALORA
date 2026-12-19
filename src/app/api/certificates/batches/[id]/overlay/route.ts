import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { DOC_BUCKET } from "@/lib/certificates/store";
import { appendCalibrationPage } from "@/lib/certificates/render";

export const dynamic = "force-dynamic";

/**
 * Combined variable-data overlay for an entire batch — one print run covers
 * every prepared position, aligned to the pre-printed sheets. `?calibration=1`
 * appends the alignment test page first.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCertificateAccess("certificates.issue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const url = new URL(request.url);
  const calibration = url.searchParams.get("calibration") === "1";

  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data: certs } = await admin
    .from("certificates")
    .select("id, certificate_number, rank, overlay_path")
    .eq("batch_id", id)
    .eq("organization_id", orgId)
    .not("overlay_path", "is", null)
    .order("rank", { ascending: true });

  const rows = (certs ?? []) as Array<{ id: string; certificate_number: string; overlay_path: string | null }>;
  if (!rows.length) {
    return NextResponse.json(
      { error: "No overlay pages exist yet — complete the batch after the competition finishes." },
      { status: 404 },
    );
  }

  const merged = await PDFDocument.create();
  for (const row of rows) {
    if (!row.overlay_path) continue;
    const { data: blob } = await admin.storage.from(DOC_BUCKET).download(row.overlay_path);
    if (!blob) continue;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    try {
      const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const pages = await merged.copyPages(source, source.getPageIndices());
      for (const page of pages) merged.addPage(page);
    } catch {
      /* skip unreadable page */
    }
  }

  if (!merged.getPageCount()) {
    return NextResponse.json({ error: "Overlay pages could not be combined." }, { status: 500 });
  }

  let out: Uint8Array;
  if (calibration) {
    out = await appendCalibrationPage(await merged.save());
  } else {
    out = await merged.save();
  }

  const { data: batch } = await admin
    .from("certificate_batches")
    .select("competition_name")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  const slug = String(batch?.competition_name ?? "certificates")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

  return new NextResponse(out as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="overlay-${slug || "batch"}.pdf"`,
      "Cache-Control": "private, max-age=0, must-revalidate",
    },
  });
}
