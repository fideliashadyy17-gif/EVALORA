import { LiveClassRecordings } from "@/components/live-class/LiveClassRecordings";
import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function LiveClassRecordingsPage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  // Same server-side entitlement as every other module surface: the sidebar
  // hides the link when live_class is off, and this direct URL must redirect
  // rather than render.
  if (org) {
    const supabase = await createClient();
    const { entitlement } = await getCapabilities(supabase, ctx, org.id);
    requireModule(entitlement, "live_class", "/dashboard?e=module");
  }
  return <LiveClassRecordings />;
}
