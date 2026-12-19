import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/server";
import { requireCertificateAccess } from "@/lib/certificates/apiAuth";
import { listCertificateSources, loadFinalizedLeaderboard } from "@/lib/certificates/leaderboard";

export const dynamic = "force-dynamic";

const Body = z.object({ source_id: z.string().min(3).max(64) });

/**
 * The official finalized leaderboard for a competition source. Refuses
 * provisional (not-yet-ended) sessions — certificates never ship from
 * unfinished results.
 */
export async function POST(request: Request) {
  const auth = await requireCertificateAccess("certificates.view");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid source." }, { status: 400 });

  const admin = createAdminClient();
  const orgId = auth.value.org.id;
  const sources = await listCertificateSources(admin, orgId);
  const source = sources.find((s) => s.id === parsed.data.source_id);
  if (!source) return NextResponse.json({ error: "Competition source not found." }, { status: 404 });
  if (!source.session_id) return NextResponse.json({ error: "This source has no competition session yet." }, { status: 409 });

  const result = await loadFinalizedLeaderboard(admin, source.session_id, orgId);
  if (!result.ok) {
    const status = result.error === "not_finalized" ? 409 : result.error === "not_found" ? 404 : 500;
    const message =
      result.error === "not_finalized"
        ? "This competition has not finished yet. Certificates can only be generated from the finalized official leaderboard."
        : result.error === "no_participants"
          ? "The finalized leaderboard has no participants."
          : "The leaderboard could not be loaded.";
    return NextResponse.json({ error: message, code: result.error }, { status });
  }

  return NextResponse.json({ source, leaderboard: result.leaderboard });
}
