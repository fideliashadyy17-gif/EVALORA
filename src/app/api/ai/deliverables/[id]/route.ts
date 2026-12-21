/**
 * Authenticated download/preview for AI-produced documents.
 *
 * The only public door to the private `ai-documents` bucket: session →
 * active organization → row tenant match (or platform super admin) — then the
 * bytes stream with the correct disposition. A mismatch is a 404 (the row's
 * existence is not disclosed across tenants). `?view=1` opens the PDF inline
 * for preview; without it the browser downloads the file.
 */

import { NextRequest, NextResponse } from "next/server";
import { getSessionContext, activeOrg } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { contentTypeFor, loadDeliverableForDownload, readDeliverableBytes } from "@/lib/ai/production/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const org = activeOrg(ctx);
  const { id } = await params;

  const admin = createAdminClient();
  const row = await loadDeliverableForDownload(admin, id, {
    userId: ctx.user.id,
    activeOrgId: org?.id ?? null,
    isSuperAdmin: ctx.profile.platform_role === "super_admin",
  });
  if (!row) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const bytes = await readDeliverableBytes(admin, row);
  if (!bytes) {
    return NextResponse.json({ error: "storage_unavailable" }, { status: 502 });
  }

  // Inline preview is meaningful for PDF (browsers render it); Word/Excel
  // have no browser viewer, so those always download — no fake preview.
  const inline = req.nextUrl.searchParams.get("view") === "1" && (row.format ?? "pdf") === "pdf";
  const disposition = inline ? "inline" : "attachment";
  const asciiName = row.filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      "Content-Type": contentTypeFor(row.format),
      "Content-Disposition": `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(row.filename)}`,
      "Content-Length": String(bytes.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
