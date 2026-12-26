import { NextResponse } from "next/server";
import { buildPaperDocx, buildPaperPdf } from "@/lib/paperViewActions";
import type { PaperViewScope } from "@/lib/paperView";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Staff-only export of a Question Paper Builder subject (subject or mark scheme, PDF or Word). */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const url = new URL(request.url);
  const scope: PaperViewScope = url.searchParams.get("scope") === "admin" ? "admin" : "dashboard";
  const mode = url.searchParams.get("mode") === "corrige" ? "corrige" : "paper";
  const format = url.searchParams.get("format") === "docx" ? "docx" : "pdf";
  try {
    const result = format === "docx"
      ? await buildPaperDocx({ paper_id: id, scope, mode })
      : await buildPaperPdf({ paper_id: id, scope, mode });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: 403 });
    return new NextResponse(Buffer.from(result.bytes), {
      status: 200,
      headers: {
        "Content-Type": format === "docx"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "application/pdf",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Export failed." }, { status: 500 });
  }
}
