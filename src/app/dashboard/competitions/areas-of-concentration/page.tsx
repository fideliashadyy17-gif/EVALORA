import { listAocRoundsForOrganization } from "@/lib/competitions/areasOfConcentration";
import { summarizeAocRounds, type AocRoundCounts } from "@/lib/competitions/aocRounds";
import { requestFormatter } from "@/lib/formattingRequest";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AocAdminProvider } from "./console";
import * as aocActions from "./actions";
import { languageFromCookie } from "@/lib/competitions/aocLang";
import { requireAocOrganizer } from "./guard";
import { RoundListView, type RoundCardModel } from "./views";
const consoleActions = {
  createRound: aocActions.createRound,
  generateLinks: aocActions.generateLinks,
  changeRoundStatus: aocActions.changeRoundStatus,
  updateScope: aocActions.updateScope,
  manageInvite: aocActions.manageInvite,
  reviewSubmission: aocActions.reviewSubmission,
};


export const metadata: Metadata = { title: "Areas of Concentration" };
export const dynamic = "force-dynamic";

export type RoundCounts = AocRoundCounts;

/**
 * Organization-level home of Areas of Concentration.
 *
 * This is the organizer's own surface: it lists the collections THIS school
 * runs and opens each one. The same rows appear in the global Super Admin
 * console — there is no second table, no copy and no synchronisation, only a
 * different audience.
 *
 * Reads go through the service role only after the caller is confirmed to be an
 * owner or administrator of the active organization, because the counts span
 * three tables and the read must not depend on whether RLS happens to expose a
 * joined row. Writes are in `actions.ts`, each re-checking the role.
 *
 * Language: only the data is built here; every visible string is chosen by the
 * client dictionary, so switching EN ⇄ FR never re-runs this component.
 */
export default async function OrganizationAreasOfConcentrationPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; e?: string; links?: string }>;
}) {
  const sp = await searchParams;
  const { org } = await requireAocOrganizer();

  const jar = await cookies();
  const lang = languageFromCookie(jar.get("evalora_aoc_lang")?.value);

  // The configured date/time profile of the organization, so a Nigerian, Beninese
  // or French school each read the window in its own convention.
  const { date: fmtDate, dateTime: fmtDateTime } = await requestFormatter(org.id);

  const rounds = await listAocRoundsForOrganization(org.id);

  const counts = await summarizeAocRounds(rounds.map((r) => r.id));

  // Pre-formatted on the server: a client component cannot receive a function,
  // and formatting is where the organization's own date profile applies.
  const models: RoundCardModel[] = rounds.map((round) => {
    const c = counts.get(round.id) ?? { invites: 0, submissions: 0, approved: 0, opened: 0 };
    const seats = round.settings.grades.length * round.settings.subjects.length;
    return {
      id: round.id,
      title: round.title,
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
  });

  return (
    <AocAdminProvider
      initialLang={lang}
      basePath="/dashboard/competitions/areas-of-concentration"
      exportBase="/dashboard/competitions/areas-of-concentration/export"
      homeHref="/dashboard/competitions"
      actions={consoleActions}
    >
      <RoundListView
        rounds={models}
        ok={sp.ok ?? null}
        error={sp.e ?? null}
        linksGenerated={sp.links ? Number.parseInt(sp.links, 10) || 0 : null}
      />
    </AocAdminProvider>
  );
}
