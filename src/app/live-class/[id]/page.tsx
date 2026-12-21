import { LiveClassManage } from "@/components/live-class/LiveClassManage";
import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/ids";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function ManageLiveClassPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (org) {
    const supabase = await createClient();
    const { entitlement } = await getCapabilities(supabase, ctx, org.id);
    requireModule(entitlement, "live_class", "/dashboard?e=module");
  }
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  return <LiveClassManage classId={id} />;
}
