import { LiveClassCreateForm } from "@/components/live-class/LiveClassCreateForm";
import { activeOrg, can, CREATOR_ROLES, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/ui";
import Link from "next/link";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function NewLiveClassPage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (org) {
    const supabase = await createClient();
    const { entitlement } = await getCapabilities(supabase, ctx, org.id);
    requireModule(entitlement, "live_class", "/dashboard?e=module");
  }
  if (!org || !can(ctx, org.id, CREATOR_ROLES)) redirect("/live-class");
  return (
    <div className="mx-auto max-w-2xl">
      <LiveClassCreateForm organizationId={org.id} />
      <p className="mt-4 text-center text-xs text-ink-soft">
        Need a class you can teach right away? Create it, open the waiting room and share the
        private invitation link — students never browse or discover classes.
      </p>
      <div className="mt-6">
        <EmptyState
          title="Private by design"
          body="Every join requires a valid invitation token. Knowing a room address grants nothing."
          action={
            <Link href="/live-class" className="text-sm font-medium text-evergreen-700 underline-offset-2 hover:underline">
              Back to my classes
            </Link>
          }
        />
      </div>
    </div>
  );
}
