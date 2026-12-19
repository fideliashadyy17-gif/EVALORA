import { DashboardPageHeader, DashboardMetricStrip } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink, Card } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createClient } from "@/lib/supabase/server";
import { Layers, Medal, Printer, Settings2, ShieldCheck, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Certificates" };
export const dynamic = "force-dynamic";

const CARDS = [
  {
    href: "/dashboard/certificates/designer",
    title: "Designer",
    body: "Premium A4 visual editor — fonts, colours, borders, wording, logos, signatures, photo area, distinctions and QR.",
    icon: Sparkles,
    permission: "edit" as const,
  },
  {
    href: "/dashboard/certificates/pre-print",
    title: "Option A · Pre-print & overlay",
    body: "Prepare numbered sheets, print the static layer before the event, then auto-fill from the finalized leaderboard and print the variable-data overlay.",
    icon: Printer,
    permission: "issue" as const,
  },
  {
    href: "/dashboard/certificates/live",
    title: "Option B · Live generation",
    body: "After finalization, pick a student, attach their photo and issue the complete branded certificate on the spot for the ceremony.",
    icon: Medal,
    permission: "issue" as const,
  },
  {
    href: "/dashboard/certificates/registry",
    title: "Registry & archive",
    body: "Search every certificate, track print and verification status, reprint, review audit history, revoke.",
    icon: ShieldCheck,
    permission: "view" as const,
  },
  {
    href: "/dashboard/certificates/settings",
    title: "Certificate settings",
    body: "Organization identity: official name, logo, Director and HOD, signatures, stamp, footer and numbering preferences.",
    icon: Settings2,
    permission: "edit" as const,
  },
];

/**
 * Certificates hub — the competitions-only certificate management entry
 * point. Every destination enforces certificates.* RBAC + competitions module
 * entitlement; this page just routes.
 */
export default async function CertificatesHubPage() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/onboarding/organization");

  // Certificates are a competitions surface: the module entitlement gates the
  // route server-side exactly like the competitions pages do.
  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "competitions", "/dashboard?e=module");

  const perms = await canOperateMany(ctx, org.id, {
    view: { permission: "certificates.view", module: "competitions" },
    edit: { permission: "certificates.edit", module: "competitions" },
    issue: { permission: "certificates.issue", module: "competitions" },
  });
  if (!perms.view) redirect("/dashboard?e=permission");

  const cards = CARDS.filter((card) => perms[card.permission]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Competitions · Awards"
        title="Certificate management"
        description={`Design, produce and verify competition certificates for ${org.name}. Certificates are generated only from finalized official leaderboards and every download is tracked.`}
        badge={<Badge tone="gold">Competition-only</Badge>}
        actions={
          <ButtonLink href="/dashboard/competitions" variant="outline" className="text-xs">
            Back to competitions
          </ButtonLink>
        }
      />

      <DashboardMetricStrip
        items={[
          { label: "Designer", value: "A4 live editor", tone: "emerald" as const },
          { label: "Pre-print flow", value: "2-layer PDF", tone: "gold" as const },
          { label: "Public downloads", value: "One per certificate", tone: "muted" as const },
        ]}
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <Link key={card.href} href={card.href} className="group block">
            <Card className="h-full p-5 transition group-hover:-translate-y-0.5 group-hover:shadow-lg">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                <card.icon className="h-5 w-5" aria-hidden />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">{card.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{card.body}</p>
              <span className="mt-3 inline-block text-xs font-semibold text-emerald-700 group-hover:underline">
                Open →
              </span>
            </Card>
          </Link>
        ))}

        <Card className="p-5 ring-1 ring-gold-300/40">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-700 ring-1 ring-amber-200">
            <Layers className="h-5 w-5" aria-hidden />
          </div>
          <h2 className="text-sm font-semibold text-slate-900">How the two-layer print works</h2>
          <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600">
            <li>1. Print the pre-print sheet (background, logo, context — name and score blank).</li>
            <li>2. Run the competition and reveal final results.</li>
            <li>3. Complete the batch — the official leaderboard fills every position.</li>
            <li>4. Print the overlay (name, score, photo, signatures only) on the same sheet — never the background again.</li>
          </ol>
        </Card>
      </div>

    </div>
  );
}
