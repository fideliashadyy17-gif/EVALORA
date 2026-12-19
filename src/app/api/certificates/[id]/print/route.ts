import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { auditEvent } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";

/** Record that a certificate was printed (archive/print status tracking). */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCertificateAccess("certificates.issue");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data: cert } = await admin
    .from("certificates")
    .select("id, status")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!cert) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });

  // Keep the strongest lifecycle state once the public portal has seen it.
  const nextStatus = cert.status === "publicly_downloaded" || cert.status === "revoked"
    ? cert.status
    : "printed";

  const { error } = await admin
    .from("certificates")
    .update({ status: nextStatus, printed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await auditEvent(admin, {
    organizationId: orgId,
    certificateId: id,
    action: "printed",
    actorUserId: auth.value.ctx.profile.id,
  });

  return NextResponse.json({ ok: true });
}
