import { requireSuperAdmin } from "@/lib/auth";
import { loadAocRound, loadAocRoundById } from "@/lib/competitions/areasOfConcentration";
import { buildAocExport, exportResponse } from "@/lib/competitions/aocExport";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Excel / CSV export of every Areas of Concentration contribution.
 *
 * Two sheets, because the two questions the Committee asks are different:
 *   · Matrix   — which class+subject seats are covered, and by whom;
 *   · Topics   — one row per topic, in the teacher's own order and wording, so
 *                the next stage can work from a flat, sortable list.
 *
 * Authorization is re-established here even though the console page already
 * checked it: an export URL must not be a way around the console's scope.
 *
 * `?round=<id>` selects a collection once a school runs more than one. Without
 * it the console's long-standing behaviour is kept — the reference round — so an
 * existing bookmark or a saved link still downloads the file it always did.
 *
 * The workbook is built by `buildAocExport`, shared with the organization
 * console: an Oak administrator and the Committee must be able to reconcile the
 * same competition, which two independent builders would eventually prevent.
 */
export async function GET(request: Request) {
  // An export is an API endpoint: an anonymous caller gets a plain 401 rather
  // than an HTML login redirect (which would be saved as a broken download).
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response("Sign in is required to export Areas of Concentration.", {
      status: 401,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  try {
    await requireSuperAdmin();
  } catch {
    return new Response("Only the Competition Organizing Committee may export this data.", {
      status: 403,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";

  const requestedRound = url.searchParams.get("round");
  const round = requestedRound ? await loadAocRoundById(requestedRound) : await loadAocRound();
  if (!round) return new Response("No Areas of Concentration round exists for this year.", { status: 404 });

  return exportResponse(await buildAocExport(round, format));
}
