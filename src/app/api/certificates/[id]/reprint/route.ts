import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { auditEvent } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";

/**
 * Admin reprint: always permitted, always logged, and it NEVER resets the
 * public one-time download counter.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCertificateAccess("certificates.issue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data: cert } = await admin
    .from("certificates")
    .select("id, certificate_number, public_download_used_at")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!cert) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });

  await auditEvent(admin, {
    organizationId: orgId,
    certificateId: id,
    action: "reprint",
    actorUserId: auth.value.ctx.profile.id,
    metadata: {
      number: cert.certificate_number,
      public_download_used_at: cert.public_download_used_at,
      note: "Admin reprint — public download counter untouched",
    },
  });

  return NextResponse.json({ ok: true, public_download_used_at: cert.public_download_used_at });
}
