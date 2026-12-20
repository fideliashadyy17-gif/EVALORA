import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink } from "@/components/ui";
import { PrePrintFlow } from "@/components/certificates/PrePrintFlow";
import { activeOrg, can, MANAGER_ROLES, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Certificates · Pre-print & overlay" };
export const dynamic = "force-dynamic";

export default async function PrePrintPage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/onboarding/organization");

  const allowed = await canOperate(ctx, org.id, "certificates.issue", "competitions").catch(() => false);
  if (!allowed) redirect("/dashboard/certificates?e=permission");

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Certificates · Option A"
        title="Pre-print & variable-data overlay"
        description="Print static sheets before the competition, then let the finalized official leaderboard fill names, scores and photos. The overlay carries only the variable data — backgrounds are never reprinted."
        badge={<Badge tone="gold">Two-layer printing</Badge>}
        actions={
          <>
            <Link href="/dashboard/certificates" className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50">
              ← All certificates
            </Link>
            <ButtonLink href="/dashboard/certificates/designer" variant="outline" className="text-xs">
              Designer
            </ButtonLink>
          </>
        }
      />
      <PrePrintFlow canDelete={can(ctx, org.id, MANAGER_ROLES)} />
    </div>
  );
}
