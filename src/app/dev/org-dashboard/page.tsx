import {
  DashboardMetricStrip,
  DashboardSectionHeading,
} from "@/components/dashboard/DashboardPage";
import {
  OrgDashboardHero,
  ORG_HERO_PRIMARY_CTA,
  ORG_HERO_SECONDARY_CTA,
} from "@/components/dashboard/OrgDashboardHero";
import { DashboardChrome } from "@/components/dashboard/DashboardChrome";
import { Badge, Card } from "@/components/ui";
import { ArrowRight, FileCheck2, Plus, Radio, Sparkles, Trophy } from "lucide-react";
import Link from "next/link";

export const dynamic = "force-dynamic";

/** Synthetic inline SVG logos so the harness needs no external assets. */
const LOGOS: Record<string, string> = {
  oak: `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#0b2b1e"/><path d="M32 10l16 12v20L32 54 16 42V22z" fill="#dfc46c"/><text x="32" y="39" text-anchor="middle" font-family="serif" font-size="22" font-weight="bold" fill="#0b2b1e">O</text></svg>`,
  )}`,
  demo: `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#123956"/><circle cx="32" cy="32" r="20" fill="#f0b429"/><path d="M22 32h20M32 22v20" stroke="#123956" stroke-width="5" stroke-linecap="round"/></svg>`,
  )}`,
};

const ORGS: Record<string, { name: string; slug: string; role: string; user: string; logo: string; stats: number[] }> = {
  oak: {
    name: "Oak International School",
    slug: "oak-international",
    role: "organizer",
    user: "Kamoru Elizabeth",
    logo: LOGOS.oak,
    stats: [42, 1284, 14, 520],
  },
  demo: {
    name: "EVALORA DEMO ACADEMY",
    slug: "evalora-demo",
    role: "teacher",
    user: "HOUNGBEDJI ROSALINE",
    logo: LOGOS.demo,
    stats: [9, 214, 3, 86],
  },
};

/**
 * Verification-only harness for the unified organization dashboard.
 * `?org=oak|demo&state=before|after` mounts the real shipping shell + hero
 * with two distinct tenant identities so desktop/mobile and tenant isolation
 * can be verified without live credentials.
 */
export default async function DevOrgDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ org?: string; state?: string }>;
}) {
  const sp = await searchParams;
  const org = ORGS[sp.org === "demo" ? "demo" : "oak"];
  const before = sp.state === "before";

  const stats = [
    { label: "Examinations", value: String(org.stats[0]), hint: "3 open now" },
    { label: "Exam Attempts", value: String(org.stats[1]), hint: "82.4% mean" },
    { label: "Pending Marking", value: String(org.stats[2]), hint: "All caught up" },
    { label: "Question Bank", value: String(org.stats[3]), hint: "28 quizzes" },
  ];

  return (
    <DashboardChrome
      orgName={org.name}
      orgSlug={org.slug}
      orgLogoUrl={org.logo}
      orgRole={org.role}
      userName={org.user}
      modules={undefined}
    >
      <div className="space-y-6" data-testid="org-dashboard-preview" data-state={before ? "before" : "after"}>
        {before ? (
          /* Faithful reconstruction of the pre-refonte fragmented hero */
          <section className="relative overflow-hidden rounded-2xl border border-evergreen-900/12 bg-gradient-to-br from-[#082419] via-[#0d3927] to-[#124d34] px-6 py-6 text-white shadow-lg sm:px-7">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-300/30 bg-gold-400/15 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#f2d679]">
                  <Trophy className="h-3 w-3" aria-hidden="true" />
                  Events &amp; Competitions Hub
                </span>
                <h1 className="mt-2.5 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
                  Welcome back, {org.user.split(" ")[0]}
                </h1>
                <p className="mt-1.5 max-w-xl text-xs text-emerald-100/85 sm:text-sm">
                  Host live quiz rooms, manage academic competitions, and curate questions for {org.name}.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href="/dashboard/competitions" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#e2c25f] px-3.5 py-2 text-xs font-bold text-evergreen-950">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> Competitions
                </Link>
              </div>
            </div>
          </section>
        ) : (
          <OrgDashboardHero
            orgName={org.name}
            orgSlug={org.slug}
            orgLogoUrl={org.logo}
            eyebrow={org.role === "teacher" ? "Teacher Workspace" : "Events & Competitions Hub"}
            planName="Institution plan"
            statusLabel="Active"
            title={`Welcome back, ${org.user.split(" ")[0]}`}
            description={`Host live quiz rooms, manage academic competitions, and curate questions for ${org.name}.`}
            actions={
              <>
                <Link href="/dashboard/competitions" className={ORG_HERO_PRIMARY_CTA}>
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> Competitions
                </Link>
                <Link href="/dashboard/quizzes/new" className={ORG_HERO_SECONDARY_CTA}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New quiz
                </Link>
              </>
            }
          />
        )}

        <div data-testid="org-dashboard-stats">
          <DashboardMetricStrip
            items={stats.map((s, idx) => ({
              label: s.label,
              value: s.value,
              hint: s.hint,
              tone: idx === 0 || idx === 3 ? "emerald" : "default",
            }))}
          />
        </div>

        <DashboardSectionHeading
          title="Workspace overview"
          description={`Live activity for ${org.name}.`}
          badge={<Badge tone="green">{before ? "Legacy surfaces" : "Unified surfaces"}</Badge>}
        />

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-evergreen-700" aria-hidden />
                <h2 className="font-display text-base font-semibold text-evergreen-950">Recent examinations</h2>
              </div>
              <Link href="/dashboard/exams" className="text-xs font-semibold text-evergreen-700 hover:underline">
                View all →
              </Link>
            </div>
            <ul className="divide-y divide-evergreen-900/10 text-xs">
              <li className="flex items-center justify-between py-2.5">
                <span className="font-semibold text-ink">Grade 10 — Term 2 Mathematics</span>
                <Badge tone="green">open</Badge>
              </li>
              <li className="flex items-center justify-between py-2.5">
                <span className="font-semibold text-ink">Mental Math Competition — KG</span>
                <Badge tone="amber">live</Badge>
              </li>
            </ul>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-evergreen-700" aria-hidden />
                <h2 className="font-display text-base font-semibold text-evergreen-950">Recent live sessions</h2>
              </div>
              <Link href="/dashboard/reports" className="text-xs font-semibold text-evergreen-700 hover:underline">
                All reports →
              </Link>
            </div>
            <ul className="divide-y divide-evergreen-900/10 text-xs">
              <li className="flex items-center justify-between py-2.5">
                <span className="font-semibold text-ink">KG Semi-Final · KG5F7A</span>
                <Badge tone="green">lobby</Badge>
              </li>
              <li className="flex items-center justify-between py-2.5">
                <span className="font-semibold text-ink">KG Final · KG9F3C</span>
                <Badge tone="green">lobby</Badge>
              </li>
            </ul>
          </Card>
        </div>

        {before ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-evergreen-900/10 bg-paper px-5 py-3.5 shadow-[var(--shadow-card)]">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-evergreen-700" aria-hidden />
              <span className="text-xs font-semibold text-evergreen-950">My subjects</span>
            </div>
            <Badge tone="green">Mathematics</Badge>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-evergreen-950/[0.09] bg-white px-5 py-3.5 shadow-[var(--org-shadow)]">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-evergreen-700" aria-hidden />
              <span className="text-xs font-semibold text-evergreen-950">My subjects</span>
            </div>
            <Badge tone="green">Mathematics</Badge>
            <ArrowRight className="h-3.5 w-3.5 text-evergreen-700" aria-hidden />
          </div>
        )}
      </div>
    </DashboardChrome>
  );
}
