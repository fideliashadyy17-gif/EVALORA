import {
  listRevisions,
  loadAocRoundById,
  loadSubmissionById,
} from "@/lib/competitions/areasOfConcentration";
import { requestFormatter } from "@/lib/formattingRequest";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { AocAdminProvider } from "../../../console";
import * as aocActions from "../../../actions";
import { languageFromCookie } from "@/lib/competitions/aocLang";
import { requireAocOrganizer } from "../../../guard";
import { SubmissionReviewView } from "../../../views-review";
const consoleActions = {
  createRound: aocActions.createRound,
  generateLinks: aocActions.generateLinks,
  changeRoundStatus: aocActions.changeRoundStatus,
  updateScope: aocActions.updateScope,
  manageInvite: aocActions.manageInvite,
  reviewSubmission: aocActions.reviewSubmission,
};


export const metadata: Metadata = { title: "Review contribution" };
export const dynamic = "force-dynamic";

/**
 * One contribution, read in full, with its revision history.
 *
 * Both lookups are scoped: the round must belong to the caller's organization,
 * and the submission must belong to that round. A submission id alone therefore
 * cannot be used to read another school's teacher, even by an administrator of
 * their own school.
 */
export default async function AocSubmissionReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; submissionId: string }>;
  searchParams: Promise<{ ok?: string; e?: string }>;
}) {
  const { id, submissionId } = await params;
  const sp = await searchParams;

  const { org } = await requireAocOrganizer();

  const round = await loadAocRoundById(id, org.id);
  if (!round) notFound();

  const submission = await loadSubmissionById(submissionId);
  // Same 404 for "no such submission" and "another round's submission": the two
  // must be indistinguishable from outside.
  if (!submission || submission.roundId !== round.id || submission.organizationId !== org.id) notFound();

  const jar = await cookies();
  const lang = languageFromCookie(jar.get("evalora_aoc_lang")?.value);

  const [{ dateTime: fmtDateTime }, revisions] = await Promise.all([
    requestFormatter(org.id),
    listRevisions(submission.id),
  ]);

  return (
    <AocAdminProvider
      initialLang={lang}
      basePath="/dashboard/competitions/areas-of-concentration"
      exportBase="/dashboard/competitions/areas-of-concentration/export"
      homeHref="/dashboard/competitions"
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
          topics: submission.topics.map((t) => ({
            id: t.id,
            position: t.position,
            title: t.title,
            description: t.description,
          })),
        }}
        revisions={revisions.map((r) => ({
          id: r.id,
          revision: r.revision,
          status: r.status,
          changeKind: r.changeKind,
          note: r.note,
          changedByName: r.changedByName,
          createdAtLabel: fmtDateTime(r.createdAt),
          topics: r.topics,
        }))}
        ok={sp.ok ?? null}
        error={sp.e ?? null}
      />
    </AocAdminProvider>
  );
}
