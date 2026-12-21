import { LiveClassHub } from "@/components/live-class/LiveClassHub";
import { activeOrg, can, CREATOR_ROLES, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function LiveClassHomePage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  // The catalog says which plans carry this module; the sidebar only offers
  // the link when it is on, and the direct URL must be blocked the same way
  // every other organization surface is. Guests never reach this page — the
  // invitation landing (/live-class/join/[token]) stays open by design.
  if (org) {
    const supabase = await createClient();
    const { entitlement } = await getCapabilities(supabase, ctx, org.id);
    requireModule(entitlement, "live_class", "/dashboard?e=module");
  }
  const canCreate = !!org && can(ctx, org.id, CREATOR_ROLES);
  return (
    <LiveClassHub
      userId={ctx.user.id}
      organizationId={org?.id ?? null}
      canCreate={canCreate}
      orgRole={org?.role ?? null}
    />
  );
}
