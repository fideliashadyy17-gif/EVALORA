import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { auditEvent } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";

const Body = z.object({ reason: z.string().trim().min(4).max(500) });

/** Revoke a certificate — it becomes invalid on the public portal immediately. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCertificateAccess("certificates.revoke");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const parsed = Body.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: "A reason of at least 4 characters is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data: cert } = await admin
    .from("certificates")
    .select("id, certificate_number, status")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!cert) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });
  if (cert.status === "revoked") return NextResponse.json({ error: "Already revoked." }, { status: 409 });

  const { error } = await admin
    .from("certificates")
    .update({ status: "revoked", revoked_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("organization_id", orgId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await auditEvent(admin, {
    organizationId: orgId,
    certificateId: id,
    action: "revoke",
    actorUserId: auth.value.ctx.profile.id,
    metadata: { number: cert.certificate_number, reason: parsed.data.reason },
  });

  return NextResponse.json({ ok: true });
}
