import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink } from "@/components/ui";
import { RegistryTable } from "@/components/certificates/RegistryTable";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Certificates · Registry & archive" };
export const dynamic = "force-dynamic";

export default async function CertificateRegistryPage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/onboarding/organization");

  const allowed = await canOperate(ctx, org.id, "certificates.view", "competitions").catch(() => false);
  if (!allowed) redirect("/dashboard/certificates?e=permission");

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Certificates · Registry"
        title="Registry & archive"
        description={`Every certificate issued by ${org.name}: search by number, student or competition; filter by lifecycle status; open, overlay-print, reprint (always logged), attach photos, review the audit trail or revoke.`}
        badge={<Badge tone="gold">Full audit trail</Badge>}
        actions={
          <>
            <Link href="/dashboard/certificates" className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50">
              ← All certificates
            </Link>
            <ButtonLink href="/dashboard/certificates/settings" variant="outline" className="text-xs">
              Settings
            </ButtonLink>
          </>
        }
      />
      <RegistryTable />
    </div>
  );
}
