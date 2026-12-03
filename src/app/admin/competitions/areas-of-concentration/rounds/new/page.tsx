import { requireSuperAdmin } from "@/lib/auth";
import {
  AOC_DEFAULT_SETTINGS,
  listAocOrganizationOptions,
  normalizeAocSettings,
} from "@/lib/competitions/areasOfConcentration";
import { languageFromCookie } from "@/lib/competitions/aocLang";
import { requestFormatter } from "@/lib/formattingRequest";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import * as aocActions from "@/app/admin/competitions/areas-of-concentration/actions";
import { AocAdminProvider } from "@/app/dashboard/competitions/areas-of-concentration/console";
import { CreateRoundView } from "@/app/dashboard/competitions/areas-of-concentration/views-create";
const consoleActions = {
  createRound: aocActions.createRound,
  generateLinks: aocActions.generateLinks,
  changeRoundStatus: aocActions.changeRoundStatus,
  updateScope: aocActions.updateScope,
  manageInvite: aocActions.manageInvite,
  reviewSubmission: aocActions.reviewRoundSubmission,
};


export const metadata: Metadata = { title: "New Area of Concentration — Super Admin" };
export const dynamic = "force-dynamic";

const BASE = "/admin/competitions/areas-of-concentration/rounds";

/**
 * Create a collection on behalf of any active organization.
 *
 * Only the Super Admin console offers the organization selector; the server
 * action verifies the organization again before writing. The form itself is
 * the same component the organization console uses.
 */
export default async function SuperAdminNewAocRoundPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string }>;
}) {
  await requireSuperAdmin();
  const sp = await searchParams;

  const jar = await cookies();
  const lang = languageFromCookie(jar.get("evalora_aoc_lang")?.value);

  const organizations = (await listAocOrganizationOptions())
    .filter((org) => org.status === "active")
    .map((org) => ({ id: org.id, name: org.name, slug: org.slug }));

  const defaults = normalizeAocSettings({
    grades: AOC_DEFAULT_SETTINGS.grades,
    subjects: AOC_DEFAULT_SETTINGS.subjects,
    invite_lifetime_days: AOC_DEFAULT_SETTINGS.inviteLifetimeDays,
    allow_teacher_name_entry: AOC_DEFAULT_SETTINGS.allowTeacherNameEntry,
  });

  const { dateTime: fmtDateTime, date: fmtDate } = await requestFormatter(null);
  const yearLabel = `${new Date().getUTCFullYear()}–${new Date().getUTCFullYear() + 1}`;

  return (
    <AocAdminProvider
      initialLang={lang}
      basePath={BASE}
      exportBase="/api/admin/competitions/areas-of-concentration/export"
      homeHref="/admin/competitions"
      actions={consoleActions}
    >
      <CreateRoundView
        error={sp.e ?? null}
        defaults={defaults}
        defaultYearLabel={yearLabel}
        sampleDate={fmtDate(new Date().toISOString())}
        sampleDateTime={fmtDateTime(new Date().toISOString())}
        organizations={organizations}
      />
    </AocAdminProvider>
  );
}
