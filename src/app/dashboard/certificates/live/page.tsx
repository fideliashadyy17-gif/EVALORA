import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink } from "@/components/ui";
import { LiveGeneration } from "@/components/certificates/LiveGeneration";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Certificates · Live generation" };
export const dynamic = "force-dynamic";

export default async function LiveCertificatePage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/onboarding/organization");

  const allowed = await canOperate(ctx, org.id, "certificates.issue", "competitions").catch(() => false);
  if (!allowed) redirect("/dashboard/certificates?e=permission");

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Certificates · Option B"
        title="Live certificate generation"
        description="Ceremony mode: the finalized official leaderboard, one click per student, photo attach from computer or phone camera, instant complete PDF with branding, signatures, unique number and QR — ready to print on the spot."
        badge={<Badge tone="green">Generate & print</Badge>}
        actions={
          <>
            <Link href="/dashboard/certificates" className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50">
              ← All certificates
            </Link>
            <ButtonLink href="/dashboard/certificates/registry" variant="outline" className="text-xs">
              Registry
            </ButtonLink>
          </>
        }
      />
      <LiveGeneration />
    </div>
  );
}
