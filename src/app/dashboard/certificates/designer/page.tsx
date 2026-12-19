import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink } from "@/components/ui";
import { CertificateDesigner } from "@/components/certificates/CertificateDesigner";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Certificate designer" };
export const dynamic = "force-dynamic";

export default async function CertificateDesignerPage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/onboarding/organization");

  const allowed = await canOperate(ctx, org.id, "certificates.edit", "competitions").catch(() => false);
  if (!allowed) redirect("/dashboard/certificates?e=permission");

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Certificates · Designer"
        title="Premium certificate designer"
        description="A true-A4 visual editor. Every control edits the template that the PDF renderer consumes — drag, resize, restyle, preview the pre-print and overlay layers, then save for reuse across competitions."
        badge={<Badge tone="green">Live editing</Badge>}
        actions={
          <>
            <Link href="/dashboard/certificates" className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50">
              ← All certificates
            </Link>
            <ButtonLink href="/dashboard/certificates/pre-print" variant="outline" className="text-xs">
              Use in Option A →
            </ButtonLink>
          </>
        }
      />
      <CertificateDesigner />
    </div>
  );
}
