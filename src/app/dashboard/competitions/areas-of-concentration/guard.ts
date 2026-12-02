import "server-only";

import { activeOrg, can, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

/**
 * The one gate every Areas of Concentration page passes through.
 *
 * Three conditions, in the order that produces the most useful redirect:
 *
 *   1. a session — an anonymous visitor goes to /dashboard, not to a page that
 *      would then fail on a null organization;
 *   2. an active organization — a user with no membership has nowhere to work;
 *   3. the `competitions` entitlement — checked on the SERVER so that turning
 *      the module off actually blocks a direct URL, not just the sidebar entry.
 *      The dedicated `competition_areas_of_concentration` module is then
 *      re-checked by `requireModule` in the page, so an organization that has the
 *      parent but not this surface is also turned away;
 *   4. an owner or administrator role — a teacher may submit through a link, and
 *      must not reach the organizer register. A refusal goes to the competitions
 *      page, never back to itself: redirecting a refused caller to the page that
 *      just refused them is an infinite loop, and the browser reports it as a
 *      broken page rather than as a missing permission.
 *
 * It returns them so a page does not repeat the work, and it is the only place
 * that decides these four things: four copies of this logic would drift, and the
 * first one to drift would be the one that forgot the role check.
 */
export async function requireAocOrganizer(redirectBase = "/dashboard/competitions") {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard?e=org");

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "competitions", "/dashboard?e=module");
  requireModule(entitlement, "competition_areas_of_concentration", "/dashboard?e=module");

  if (!can(ctx, org.id, ["owner", "admin"])) {
    redirect(`${redirectBase}?e=forbidden`);
  }

  return { ctx, org };
}
