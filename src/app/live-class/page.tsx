import { LiveClassHub } from "@/components/live-class/LiveClassHub";
import { activeOrg, can, CREATOR_ROLES, requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LiveClassHomePage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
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
