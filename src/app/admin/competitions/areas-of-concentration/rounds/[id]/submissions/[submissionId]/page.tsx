import {
  listRevisions,
  loadAocRoundById,
  loadSubmissionById,
} from "@/lib/competitions/areasOfConcentration";
import { languageFromCookie } from "@/lib/competitions/aocLang";
import { requestFormatter } from "@/lib/formattingRequest";
import { requireSuperAdmin } from "@/lib/auth";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import * as aocActions from "@/app/admin/competitions/areas-of-concentration/actions";
import { AocAdminProvider } from "@/app/dashboard/competitions/areas-of-concentration/console";
import { SubmissionReviewView } from "@/app/dashboard/competitions/areas-of-concentration/views-review";
const consoleActions = {
  createRound: aocActions.createRound,
  generateLinks: aocActions.generateLinks,
  changeRoundStatus: aocActions.changeRoundStatus,
  updateScope: aocActions.updateScope,
  manageInvite: aocActions.manageInvite,
  reviewSubmission: aocActions.reviewRoundSubmission,
};


export const metadata: Metadata = { title: "Review contribution — Super Admin" };
export const dynamic = "force-dynamic";

const BASE = "/admin/competitions/areas-of-concentration/rounds";

/**
 * One contribution, read in full, from the cross-organization console.
 *
 * The submission must belong to the round named in the URL; the round itself
 * is already global because the caller is a Super Admin. A mismatched id is a
 * 404, exactly as it is inside one organization.
 */
export default async function SuperAdminAocSubmissionReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; submissionId: string }>;
  searchParams: Promise<{ ok?: string; e?: string }>;
}) {
  await requireSuperAdmin();
  const { id, submissionId } = await params;
  const sp = await searchParams;

  const round = await loadAocRoundById(id);
  if (!round) notFound();

  const submission = await loadSubmissionById(submissionId);
  if (!submission || submission.roundId !== round.id) notFound();

  const jar = await cookies();
  const lang = languageFromCookie(jar.get("evalora_aoc_lang")?.value);

  const [{ dateTime: fmtDateTime }, revisions] = await Promise.all([
    requestFormatter(null),
    listRevisions(submission.id),
  ]);

  return (
    <AocAdminProvider
      initialLang={lang}
      basePath={BASE}
      exportBase="/api/admin/competitions/areas-of-concentration/export"
      homeHref="/admin/competitions"
      actions={consoleActions}
    >
      <SubmissionReviewView
        round={{
          id: round.id,
          title: round.title,
          academicYearLabel: round.academicYearLabel,
          organizationName: round.organizationName,
        }}
        submission={{
          id: submission.id,
          grade: submission.classGrade,
          classLabel: submission.classLabel,
          subject: submission.subject,
          teacherName: submission.teacherName,
          teacherEmail: submission.teacherEmail,
          status: submission.status,
          revision: submission.revision,
          generalComment: submission.generalComment,
          reviewNote: submission.reviewNote,
          submittedLabel: submission.submittedAt ? fmtDateTime(submission.submittedAt) : null,
          updatedLabel: fmtDateTime(submission.updatedAt),
          topics: submission.topics.map((topic) => ({
            id: topic.id,
            position: topic.position,
            title: topic.title,
            description: topic.description,
          })),
        }}
        revisions={revisions.map((revision) => ({
          id: revision.id,
          revision: revision.revision,
          status: revision.status,
          changeKind: revision.changeKind,
          note: revision.note,
          changedByName: revision.changedByName,
          createdAtLabel: fmtDateTime(revision.createdAt),
          topics: revision.topics,
        }))}
        ok={sp.ok ?? null}
        error={sp.e ?? null}
      />
    </AocAdminProvider>
  );
}
