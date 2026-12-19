import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { listCertificateSources } from "@/lib/certificates/leaderboard";

export const dynamic = "force-dynamic";

/** Competition sources (event/phase/grade + standalone competitions) for the pickers. */
export async function GET() {
  const auth = await requireCertificateAccess("certificates.view");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const admin = createAdminClient();
  const sources = await listCertificateSources(admin, auth.value.org.id);
  return NextResponse.json({ sources });
}
