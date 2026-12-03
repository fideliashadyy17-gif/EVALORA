import { requireSuperAdmin } from "@/lib/auth";
import { listAocRoundsForSuperAdmin } from "@/lib/competitions/areasOfConcentration";
import { summarizeAocRounds } from "@/lib/competitions/aocRounds";
import { languageFromCookie } from "@/lib/competitions/aocLang";
import { requestFormatter } from "@/lib/formattingRequest";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import * as aocActions from "@/app/admin/competitions/areas-of-concentration/actions";
import { AocAdminProvider } from "@/app/dashboard/competitions/areas-of-concentration/console";
import { RoundListView, type RoundCardModel } from "@/app/dashboard/competitions/areas-of-concentration/views";
const consoleActions = {
  createRound: aocActions.createRound,
  generateLinks: aocActions.generateLinks,
  changeRoundStatus: aocActions.changeRoundStatus,
  updateScope: aocActions.updateScope,
  manageInvite: aocActions.manageInvite,
  reviewSubmission: aocActions.reviewRoundSubmission,
};


export const metadata: Metadata = { title: "Areas of Concentration — All organizations" };
export const dynamic = "force-dynamic";

const BASE = "/admin/competitions/areas-of-concentration/rounds";

/**
 * Cross-organization Areas of Concentration register.
 *
 * The organization console lists one school's collections; this page is the
 * same register for the Super Admin, with the organization named on every row.
 * Reads and writes are global only because the caller has already passed
 * `requireSuperAdmin()`. The shared domain layer and views keep the two
 * consoles on the same rows and the same lifecycle.
 */
export default async function SuperAdminAocRoundsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; e?: string; links?: string }>;
}) {
  await requireSuperAdmin();
  const sp = await searchParams;

  const jar = await cookies();
  const lang = languageFromCookie(jar.get("evalora_aoc_lang")?.value);

  const rounds = await listAocRoundsForSuperAdmin();
  const counts = await summarizeAocRounds(rounds.map((round) => round.id));

  // A Super Admin page mixes tenants: use the neutral platform format rather
  // than formatting one school's dates with another school's convention.
  const { date: fmtDate, dateTime: fmtDateTime } = await requestFormatter(null);

  const models: RoundCardModel[] = rounds
    .map((round) => {
      const c = counts.get(round.id) ?? { invites: 0, submissions: 0, approved: 0, opened: 0 };
      const seats = round.settings.grades.length * round.settings.subjects.length;
      return {
        id: round.id,
        title: round.title,
        organizationName: round.organizationName,
        slug: round.slug,
        academicYearLabel: round.academicYearLabel,
        status: round.status,
        enrolledGrades: round.settings.grades.length,
        seats,
        invites: c.invites,
        submissions: c.submissions,
        approved: c.approved,
        missing: Math.max(0, seats - c.submissions),
        opensLabel: round.opensAt ? fmtDate(round.opensAt) : null,
        closesLabel: round.closesAt ? fmtDateTime(round.closesAt) : null,
      };
    })
    .sort(
      (a, b) =>
        (a.organizationName ?? "").localeCompare(b.organizationName ?? "") ||
        a.title.localeCompare(b.title),
    );

  return (
    <AocAdminProvider
      initialLang={lang}
      basePath={BASE}
      exportBase="/api/admin/competitions/areas-of-concentration/export"
      homeHref="/admin/competitions"
      actions={consoleActions}
    >
      <RoundListView
        rounds={models}
        ok={sp.ok ?? null}
        error={sp.e ?? null}
        linksGenerated={sp.links ? Number.parseInt(sp.links, 10) || 0 : null}
        scope="global"
      />
    </AocAdminProvider>
  );
}
