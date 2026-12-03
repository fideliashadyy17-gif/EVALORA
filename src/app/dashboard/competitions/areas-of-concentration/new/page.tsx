import { normalizeAocSettings, AOC_DEFAULT_SETTINGS } from "@/lib/competitions/areasOfConcentration";
import { requestFormatter } from "@/lib/formattingRequest";
import { createAdminClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AocAdminProvider } from "../console";
import * as aocActions from "../actions";
import { languageFromCookie } from "@/lib/competitions/aocLang";
import { requireAocOrganizer } from "../guard";
import { CreateRoundView } from "../views";
const consoleActions = {
  createRound: aocActions.createRound,
  generateLinks: aocActions.generateLinks,
  changeRoundStatus: aocActions.changeRoundStatus,
  updateScope: aocActions.updateScope,
  manageInvite: aocActions.manageInvite,
  reviewSubmission: aocActions.reviewSubmission,
};


export const metadata: Metadata = { title: "New Area of Concentration" };
export const dynamic = "force-dynamic";

/**
 * The create form.
 *
 * Everything the form needs to offer is resolved here — the school's own active
 * classes (so the grade list reflects reality rather than a hard-coded roster),
 * the two curricula, and the organization's date profile — and then handed to a
 * client view that owns the form state.
 *
 * The form is a plain `<form action={serverAction}>`. No client-side submit
 * handler intercepts it, so it works with JavaScript disabled and a browser
 * refresh never re-posts.
 */
export default async function NewAocRoundPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string }>;
}) {
  const sp = await searchParams;
  const { org } = await requireAocOrganizer();

  const jar = await cookies();
  const lang = languageFromCookie(jar.get("evalora_aoc_lang")?.value);

  const admin = createAdminClient();
  const { data: classes } = await admin
    .from("classes")
    .select("id, name, grade_order, status")
    .eq("organization_id", org.id)
    .eq("status", "active")
    .order("grade_order", { ascending: true, nullsFirst: false });

  const classCount = (classes ?? []).length;

  // The form starts from the platform default scope. It is what a school with
  // the full primary range expects, and it is what the existing 2026–2027 round
  // covers, so a second collection created here is immediately comparable.
  const defaults = normalizeAocSettings({
    grades: AOC_DEFAULT_SETTINGS.grades,
    subjects: AOC_DEFAULT_SETTINGS.subjects,
    invite_lifetime_days: AOC_DEFAULT_SETTINGS.inviteLifetimeDays,
    allow_teacher_name_entry: AOC_DEFAULT_SETTINGS.allowTeacherNameEntry,
  });

  const { dateTime: fmtDateTime, date: fmtDate } = await requestFormatter(org.id);
  const yearLabel = `${new Date().getUTCFullYear()}–${new Date().getUTCFullYear() + 1}`;

  return (
    <AocAdminProvider
      initialLang={lang}
      basePath="/dashboard/competitions/areas-of-concentration"
      exportBase="/dashboard/competitions/areas-of-concentration/export"
      homeHref="/dashboard/competitions"
      actions={consoleActions}
    >
      <CreateRoundView
        error={sp.e ?? null}
        defaults={defaults}
        defaultYearLabel={yearLabel}
        sampleDate={fmtDate(new Date().toISOString())}
        sampleDateTime={fmtDateTime(new Date().toISOString())}
        activeClassCount={classCount}
      />
    </AocAdminProvider>
  );
}
