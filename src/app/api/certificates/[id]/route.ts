import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { CERTIFICATE_COLUMNS } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";

/** Certificate detail + full authenticity audit trail. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireCertificateAccess("certificates.view");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  const admin = createAdminClient();
  const orgId = auth.value.org.id;

  const { data, error } = await admin
    .from("certificates")
    .select(CERTIFICATE_COLUMNS)
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Certificate not found." }, { status: 404 });

  const { data: audit } = await admin
    .from("certificate_audit_events")
    .select("id, action, actor_user_id, actor_kind, metadata, created_at")
    .eq("organization_id", orgId)
    .eq("certificate_id", id)
    .order("created_at", { ascending: false })
    .limit(100);

  const { data: actorIds } = await admin
    .from("profiles")
    .select("id, full_name, email")
    .in("id", [...new Set((audit ?? []).map((a) => a.actor_user_id).filter(Boolean))] as string[]);

  const actorById = new Map((actorIds ?? []).map((p) => [p.id, p]));

  return NextResponse.json({
    certificate: data,
    audit: (audit ?? []).map((event) => ({
      ...event,
      actor:
        event.actor_kind === "public"
          ? "Public portal"
          : event.actor_kind === "system"
            ? "System"
            : actorById.get(event.actor_user_id ?? "")
              ? `${actorById.get(event.actor_user_id ?? "")?.full_name ?? actorById.get(event.actor_user_id ?? "")?.email}`
              : "Team member",
    })),
  });
}
