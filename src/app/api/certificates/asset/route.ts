import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { PHOTO_BUCKET } from "@/lib/certificates/store";

export const dynamic = "force-dynamic";

/**
 * Short-lived signed URL for a private certificate asset owned by the caller's
 * organization (signature, stamp, custom artwork). Never exposes storage URLs
 * permanently and never crosses tenants.
 */
export async function GET(request: Request) {
  const auth = await requireCertificateAccess("certificates.view");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const url = new URL(request.url);
  const path = (url.searchParams.get("path") ?? "").trim();
  if (!path || !path.startsWith(`${auth.value.org.id}/`)) {
    return NextResponse.json({ error: "Asset not found." }, { status: 404 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(PHOTO_BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "Asset could not be read." }, { status: 500 });
  }
  return NextResponse.json({ url: data.signedUrl });
}
