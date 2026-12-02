import { activeOrg, can, requireUser } from "@/lib/auth";
import { loadAocRoundById } from "@/lib/competitions/areasOfConcentration";
import { buildAocExport, exportResponse } from "@/lib/competitions/aocExport";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Excel / CSV export of one collection, for the organization that owns it.
 *
 * An export is an API endpoint, so it authorizes on its own terms rather than
 * trusting the page that linked here: it answers 401 for an anonymous caller and
 * 403 for a member who is not an owner or administrator, and it resolves the
 * round through `organizationId` so an id belonging to another school simply
 * does not match.
 *
 * The file itself is produced by `buildAocExport`, the same builder the Super
 * Admin console uses. An Oak administrator and the Competition Committee export
 * the same bytes for the same collection.
 */
export async function GET(request: Request) {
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

  let orgId: string | null = null;
  try {
    const ctx = await requireUser();
    const org = activeOrg(ctx);
    orgId = org?.id ?? null;
    if (!org || !can(ctx, org.id, ["owner", "admin"])) {
      return new Response("Only an organization administrator may export this collection.", {
        status: 403,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
  } catch {
    return new Response("Only an organization administrator may export this collection.", {
      status: 403,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const roundId = url.searchParams.get("round") ?? "";
  const round = orgId ? await loadAocRoundById(roundId, orgId) : null;
  if (!round) return new Response("That collection could not be found.", { status: 404 });

  return exportResponse(await buildAocExport(round, format));
}
