import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { CERTIFICATE_COLUMNS, type CertificateRecord } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";

/** Searchable, filterable certificate registry (all issued + prepared records). */
export async function GET(request: Request) {
  const auth = await requireCertificateAccess("certificates.view");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const status = (url.searchParams.get("status") ?? "").trim();
  const kind = (url.searchParams.get("kind") ?? "").trim();
  const competition = (url.searchParams.get("competition") ?? "").trim().slice(0, 120);

  const admin = createAdminClient();
  let query = admin
    .from("certificates")
    .select(CERTIFICATE_COLUMNS, { count: "exact" })
    .eq("organization_id", auth.value.org.id)
    .order("created_at", { ascending: false })
    .limit(300);

  if (q) {
    const like = q.replace(/[%_,()]/g, " ");
    query = query.or(`certificate_number.ilike.%${like}%,student_name.ilike.%${like}%,competition_name.ilike.%${like}%`);
  }
  if (status) query = query.eq("status", status);
  if (kind) query = query.eq("kind", kind);
  if (competition) query = query.eq("competition_name", competition);

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    certificates: (data ?? []) as CertificateRecord[],
    total: count ?? (data ?? []).length,
  });
}
