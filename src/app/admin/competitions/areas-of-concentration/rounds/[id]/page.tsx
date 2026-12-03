import {
  AOC_DEFAULT_SETTINGS,
  buildAocMatrix,
  listInvites,
  listRoundSubmissions,
  loadAocRoundById,
} from "@/lib/competitions/areasOfConcentration";
import { languageFromCookie } from "@/lib/competitions/aocLang";
import { requestFormatter } from "@/lib/formattingRequest";
import { requireSuperAdmin } from "@/lib/auth";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import * as aocActions from "@/app/admin/competitions/areas-of-concentration/actions";
import { AocAdminProvider } from "@/app/dashboard/competitions/areas-of-concentration/console";
import {
  RoundDetailView,
  type SubmissionModel,
} from "@/app/dashboard/competitions/areas-of-concentration/views-detail";

const consoleActions = {
  createRound: aocActions.createRound,
  generateLinks: aocActions.generateLinks,
  changeRoundStatus: aocActions.changeRoundStatus,
  updateScope: aocActions.updateScope,
  manageInvite: aocActions.manageInvite,
  reviewSubmission: aocActions.reviewRoundSubmission,
};

export const metadata: Metadata = { title: "Manage Area of Concentration — Super Admin" };
export const dynamic = "force-dynamic";

const BASE = "/admin/competitions/areas-of-concentration/rounds";

/**
 * One collection, managed across organizations.
 *
 * The round is loaded by id after `requireSuperAdmin()`: unlike the
 * organization console, there is no active tenant to filter by. Its persisted
 * `organization_id` is then carried into every action, which re-reads the row
 * and scopes the write to that organization.
 */
export default async function SuperAdminAocRoundDetailPage({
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
  await requireSuperAdmin();
  const { id } = await params;
  const sp = await searchParams;

  const round = await loadAocRoundById(id);
  if (!round) notFound();

  const jar = await cookies();
  const lang = languageFromCookie(jar.get("evalora_aoc_lang")?.value);

  const [{ date: fmtDate, dateTime: fmtDateTime }, invites, submissions] = await Promise.all([
    requestFormatter(null),
    listInvites(round.id),
    listRoundSubmissions(round.id),
  ]);

  const matrix = buildAocMatrix(submissions);
  const now = Date.now();

  const seats = round.settings.grades.flatMap((grade) =>
    round.settings.subjects.map((subject) => {
      const invite = invites.find((i) => i.classGrade === grade && i.subject === subject) ?? null;
      const seatSubmissions = submissions.filter(
        (s) => s.classGrade === grade && s.subject === subject,
      );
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
      basePath={BASE}
      exportBase="/api/admin/competitions/areas-of-concentration/export"
      homeHref="/admin/competitions"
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
          inviteLifetimeDays:
            round.settings.inviteLifetimeDays || AOC_DEFAULT_SETTINGS.inviteLifetimeDays,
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
