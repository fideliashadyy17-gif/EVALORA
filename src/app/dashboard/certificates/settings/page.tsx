import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge } from "@/components/ui";
import { SettingsForm } from "@/components/certificates/SettingsForm";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Certificate settings" };
export const dynamic = "force-dynamic";

export default async function CertificateSettingsPage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/onboarding/organization");

  const allowed = await canOperate(ctx, org.id, "certificates.edit", "competitions").catch(() => false);
  if (!allowed) redirect("/dashboard/certificates?e=permission");

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Certificates · Settings"
        title="Organization certificate identity"
        description={`Official name, logo, Director and Head of Department, signature images, optional stamp, footer wording and numbering preferences for ${org.name}. Everything here is tenant-isolated.`}
        badge={<Badge tone="green">Auto-loaded identity</Badge>}
        actions={
          <Link href="/dashboard/certificates" className="rounded-md border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50">
            ← All certificates
          </Link>
        }
      />
      <SettingsForm />
    </div>
  );
}
