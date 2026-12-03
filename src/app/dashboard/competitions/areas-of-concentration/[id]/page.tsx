import {
  AOC_DEFAULT_SETTINGS,
  buildAocMatrix,
  listInvites,
  listRoundSubmissions,
  loadAocRoundById,
} from "@/lib/competitions/areasOfConcentration";
import { requestFormatter } from "@/lib/formattingRequest";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { AocAdminProvider } from "../console";
import * as aocActions from "../actions";
import { languageFromCookie } from "@/lib/competitions/aocLang";
import { requireAocOrganizer } from "../guard";
import { RoundDetailView, type SubmissionModel } from "../views-detail";
const consoleActions = {
  createRound: aocActions.createRound,
  generateLinks: aocActions.generateLinks,
  changeRoundStatus: aocActions.changeRoundStatus,
  updateScope: aocActions.updateScope,
  manageInvite: aocActions.manageInvite,
  reviewSubmission: aocActions.reviewSubmission,
};


export const metadata: Metadata = { title: "Manage Area of Concentration" };
export const dynamic = "force-dynamic";

/**
 * One collection: its window, its scope, its links, its contributions.
 *
 * Tenancy is enforced by the loader, not by this page: `loadAocRoundById(id,
 * orgId)` returns null for a round that belongs to another school, and a null
 * round becomes a 404 — the same answer as a round that does not exist, so a
 * probe cannot tell the two apart.
 *
 * Everything rendered here is data; the strings come from the client dictionary
 * so EN ⇄ FR does not re-run this component and cannot disturb a form.
 */
export default async function AocRoundDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    ok?: string;
    e?: string;
    links?: string;
    grade?: string;
    subject?: string;
    status?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;

  const { org } = await requireAocOrganizer();

  const round = await loadAocRoundById(id, org.id);
  if (!round) notFound();

  const jar = await cookies();
  const lang = languageFromCookie(jar.get("evalora_aoc_lang")?.value);

  const [{ date: fmtDate, dateTime: fmtDateTime }, invites, submissions] = await Promise.all([
    requestFormatter(org.id),
    listInvites(round.id),
    listRoundSubmissions(round.id),
  ]);

  const matrix = buildAocMatrix(submissions);
  const now = Date.now();

  const seats = round.settings.grades.flatMap((grade) =>
    round.settings.subjects.map((subject) => {
      const invite = invites.find((i) => i.classGrade === grade && i.subject === subject) ?? null;
      const seatSubmissions = submissions.filter((s) => s.classGrade === grade && s.subject === subject);
      return {
        grade,
        subject,
        invite: invite
          ? {
              id: invite.id,
              token: invite.token,
              teacherName: invite.teacherName,
              teacherEmail: invite.teacherEmail,
              revoked: Boolean(invite.revokedAt),
              expired: Date.parse(invite.expiresAt) < now,
              opened: Boolean(invite.openedAt),
              expiresLabel: fmtDate(invite.expiresAt),
            }
          : null,
        submissions: seatSubmissions.map((s) => ({
          id: s.id,
          teacherName: s.teacherName,
          status: s.status,
          revision: s.revision,
          topics: s.topics.length,
          submittedLabel: s.submittedAt ? fmtDate(s.submittedAt) : null,
          updatedLabel: fmtDate(s.updatedAt),
        })),
      };
    }),
  );

  const submissionModels: SubmissionModel[] = submissions.map((s) => ({
    id: s.id,
    grade: s.classGrade,
    classLabel: s.classLabel,
    subject: s.subject,
    teacherName: s.teacherName,
    teacherEmail: s.teacherEmail,
    status: s.status,
    revision: s.revision,
    topics: s.topics.length,
    updatedLabel: fmtDate(s.updatedAt),
    submittedLabel: s.submittedAt ? fmtDate(s.submittedAt) : null,
    reviewNote: s.reviewNote,
  }));

  return (
    <AocAdminProvider
      initialLang={lang}
      basePath="/dashboard/competitions/areas-of-concentration"
      exportBase="/dashboard/competitions/areas-of-concentration/export"
      homeHref="/dashboard/competitions"
      actions={consoleActions}
    >
      <RoundDetailView
        round={{
          id: round.id,
          title: round.title,
          slug: round.slug,
          organizationName: round.organizationName,
          academicYearLabel: round.academicYearLabel,
          description: round.description,
          instructions: round.instructions,
          status: round.status,
          opensLabel: round.opensAt ? fmtDateTime(round.opensAt) : null,
          closesLabel: round.closesAt ? fmtDateTime(round.closesAt) : null,
          grades: round.settings.grades,
          subjects: round.settings.subjects,
          inviteLifetimeDays: round.settings.inviteLifetimeDays || AOC_DEFAULT_SETTINGS.inviteLifetimeDays,
        }}
        seats={seats}
        submissions={submissionModels}
        totals={{
          seats: matrix.totals.expected,
          issued: invites.filter((i) => !i.revokedAt).length,
          revoked: invites.filter((i) => i.revokedAt).length,
          opened: invites.filter((i) => i.openedAt && !i.revokedAt).length,
          submitted: submissions.filter((s) => s.status !== "draft").length,
          approved: matrix.totals.seatsApproved,
          missing: matrix.totals.expected - matrix.totals.seatsStarted,
        }}
        filters={{ grade: sp.grade ?? "", subject: sp.subject ?? "", status: sp.status ?? "" }}
        ok={sp.ok ?? null}
        error={sp.e ?? null}
        linksGenerated={sp.links ? Number.parseInt(sp.links, 10) || 0 : null}
      />
    </AocAdminProvider>
  );
}
