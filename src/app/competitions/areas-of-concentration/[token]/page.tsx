import { Logo } from "@/components/Logo";
import { BRAND } from "@/lib/brand";
import {
  AOC_COPY,
  AOC_GRADES,
  aocFormat,
  isAocLang,
  isAocSubject,
  type AocLang,
} from "@/lib/competitions/aocCopy";
import {
  aocBranding,
  loadSubmissionForInvite,
  markInviteOpened,
  resolveInvite,
} from "@/lib/competitions/areasOfConcentration";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { AreasOfConcentrationPortal } from "./AreasOfConcentrationPortal";

/**
 * The official Areas of Concentration submission portal.
 *
 * The link IS the credential. A mathematics teacher receives one secure,
 * expiring, revocable URL; it names their class and their mathematics subject,
 * and it carries their registered name. No EVALORA account, sign-in, username
 * or password is required at any point — which is the explicit access model the
 * Committee asked for.
 *
 * Nothing about the seat is editable: the class and the subject are read from
 * the invitation server-side and rendered locked, and the save route re-derives
 * them from the same token, so an edited payload cannot move a contribution to
 * another class or to the other mathematics subject.
 *
 * A session is still honoured if the visitor happens to be signed in as a
 * teacher of the school (their name and address are then shown as verified),
 * but it is never required and never changes what the link grants.
 */
export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Areas of Concentration — Abacus Mental Maths Competition 2026–2027",
  description:
    "Official submission portal of the Oak International School Abacus Mental Maths Competition 2026–2027: mathematics teachers propose the chapters and topics that will guide question preparation.",
  robots: { index: false, follow: false },
};

const LANG_COOKIE = "evalora_aoc_lang";

function resolveLang(value: unknown): AocLang {
  return isAocLang(value) ? value : "en";
}

export default async function AreasOfConcentrationPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const jar = await cookies();
  const lang = resolveLang(jar.get(LANG_COOKIE)?.value);

  const state = await resolveInvite(token);

  /* ── Not a usable link: say exactly what is wrong, in both languages ─── */
  if (state.kind !== "valid" && state.kind !== "round_closed") {
    return <InviteProblem kind={state.kind} lang={lang} />;
  }

  const round = state.round;
  const invite = state.invite;

  const branded = await aocBranding(round.organizationId);

  // The invitation, not a session, decides who this is and what they may write.
  const inviteeName = (invite.teacherName ?? "").trim();
  const inviteeEmail = (invite.teacherEmail ?? "").trim();

  // Best-effort audit stamp; never blocks the page.
  await markInviteOpened(invite.id).catch(() => undefined);

  const lockedSubject = isAocSubject(invite.subject) ? invite.subject : null;
  const lockedGrade = invite.classGrade || null;

  const own =
    lockedSubject && lockedGrade
      ? await loadSubmissionForInvite(round.id, {
          classGrade: lockedGrade,
          subject: lockedSubject,
          teacherName: inviteeName || null,
        })
      : null;

  const readOnlyReason: "approved" | "round_closed" | null =
    own?.status === "approved" ? "approved" : state.kind === "round_closed" ? "round_closed" : null;

  return (
    <AreasOfConcentrationPortal
      inviteToken={invite.token}
      initialLang={lang}
      identity={{
        fullName: inviteeName,
        email: inviteeEmail,
        // True when the invitation names the teacher: the portal then shows the
        // name as a locked value instead of asking for it.
        fromProfile: Boolean(inviteeName),
        // A teacher is never asked to sign in to use this portal.
        signedIn: true,
      }}
      grades={lockedGrade ? [lockedGrade] : AOC_GRADES}
      lockedGrade={lockedGrade}
      lockedSubject={lockedSubject}
      initialSubject={own?.subject ?? lockedSubject}
      initialGrade={own?.classGrade ?? lockedGrade}
      initialComment={own?.generalComment ?? ""}
      initialTopics={own?.topics.map((t) => ({ title: t.title, description: t.description })) ?? []}
      submission={
        own
          ? {
              id: own.id,
              status: own.status,
              revision: own.revision,
              generalComment: own.generalComment,
              reviewNote: own.reviewNote,
              submittedAt: own.submittedAt,
              reviewedAt: own.reviewedAt,
              approvedAt: own.approvedAt,
              topics: own.topics.map((t) => ({ title: t.title, description: t.description })),
            }
          : null
      }
      readOnly={readOnlyReason !== null}
      readOnlyReason={readOnlyReason}
      schoolName={branded.schoolName}
      schoolLogoUrl={branded.schoolLogoUrl}
      platformLogoUrl={BRAND.logo.icon}
      academicYear={round.academicYearLabel}
      competitionTitle={round.title}
    />
  );
}

/* ─── A link that cannot open a submission ───────────────────────────────── */

function InviteProblem({
  kind,
  lang,
  schoolName,
  logoUrl,
}: {
  kind: "invalid" | "expired" | "revoked" | "round_missing" | "wrong_school" | "bound_other";
  lang: AocLang;
  schoolName?: string;
  logoUrl?: string | null;
}) {
  const t = AOC_COPY[lang];
  const map = {
    invalid: { title: t.invite.invalidTitle, body: t.invite.invalidBody },
    round_missing: { title: t.invite.invalidTitle, body: t.invite.invalidBody },
    expired: { title: t.invite.expiredTitle, body: t.invite.expiredBody },
    revoked: { title: t.invite.revokedTitle, body: t.invite.revokedBody },
    wrong_school: { title: t.invite.wrongSchoolTitle, body: t.invite.wrongSchoolBody },
    bound_other: { title: t.invite.boundToOtherTitle, body: t.invite.boundToOtherBody },
  }[kind];

  return (
    <main className="aoc-shell flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl">
        <div className="mb-4 flex items-center justify-between gap-4">
          <Logo />
          <span className="aoc-platform-mark !text-evergreen-900/60">EVALORA</span>
        </div>
        <div className="aoc-sheet overflow-hidden">
          <div className="aoc-masthead px-6 py-7 sm:px-8">
            <div className="flex items-center gap-3">
              {logoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={logoUrl} alt={schoolName ?? "Oak International School"} className="aoc-org-logo" />
              ) : null}
              <div>
                <p className="aoc-kicker">{t.header.institution}</p>
                <p className="mt-1 font-display text-sm font-semibold text-white">
                  {schoolName ?? "Oak International School"}
                </p>
              </div>
            </div>
            <h1 className="mt-5 font-display text-xl font-semibold leading-snug text-white sm:text-2xl">
              {map.title}
            </h1>
          </div>
          <div className="px-6 py-7 sm:px-8">
            <p className="text-[0.9rem] leading-6 text-ink">{map.body}</p>
            <p className="mt-5 border-t border-evergreen-900/10 pt-4 text-[0.78rem] text-ink-soft">
              {t.invite.contact}
            </p>
            <p className="mt-1 text-[0.7rem] text-ink-soft">
              {aocFormat(t.header.academicYearLabel, {})} {t.header.academicYear}
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
