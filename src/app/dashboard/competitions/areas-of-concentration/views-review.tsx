"use client";

import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, Textarea } from "@/components/ui";
import Link from "next/link";
import { useAocAdmin } from "./console";
import { ConsoleFrame, ConsoleNotice } from "./frames";

const SUBJECT_LABEL: Record<string, string> = {
  english_maths: "English Mathematics",
  french_maths: "Mathématiques françaises",
};

export interface ReviewSubmissionModel {
  id: string;
  grade: string;
  classLabel: string;
  subject: string;
  teacherName: string;
  teacherEmail: string | null;
  status: string;
  revision: number;
  generalComment: string | null;
  reviewNote: string | null;
  submittedLabel: string | null;
  updatedLabel: string;
  topics: { id: string; position: number; title: string; description: string | null }[];
}

export interface ReviewRevisionModel {
  id: string;
  revision: number;
  status: string;
  changeKind: string;
  note: string | null;
  changedByName: string | null;
  createdAtLabel: string;
  topics: { title: string; description: string | null }[];
}

/**
 * The reviewer's whole view of one contribution: what the teacher wrote, in the
 * teacher's own words and order, then every revision of it.
 *
 * The topics are read-only here on purpose. An organizer does not edit a
 * teacher's proposal — that would make the record ambiguous about who chose the
 * content. They ask for a correction instead, and the teacher's next save
 * becomes the next revision, so the history keeps showing who wrote what.
 */
export function SubmissionReviewView({
  round,
  submission,
  revisions,
  ok,
  error,
}: {
  round: { id: string; title: string; academicYearLabel: string; organizationName: string };
  submission: ReviewSubmissionModel;
  revisions: ReviewRevisionModel[];
  ok: string | null;
  error: string | null;
}) {
  const { t, basePath, actions } = useAocAdmin();
  const okText = ok ? (t.result as Record<string, string>)[ok] : undefined;
  const errorText = error ? (t.errors as Record<string, string>)[error] : undefined;
  const backHref = `${basePath}/${round.id}`;

  return (
    <ConsoleFrame active="review">
      <DashboardPageHeader
        eyebrow={`${round.organizationName} · ${round.academicYearLabel}`}
        title={t.review.title}
        description={`${submission.grade} · ${SUBJECT_LABEL[submission.subject] ?? submission.subject} · ${submission.teacherName}`}
        actions={
          <ButtonLink href={backHref} variant="outline">
            {t.review.back}
          </ButtonLink>
        }
      />

      {okText && <ConsoleNotice tone="success" body={okText} />}
      {errorText && <ConsoleNotice tone="error" body={errorText} />}

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-5">
          <Card className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.review.topics}</h2>
              <div className="flex items-center gap-2">
                <Badge tone={submission.status === "approved" ? "green" : submission.status === "changes_requested" ? "red" : "amber"}>
                  {submission.status.replace("_", " ")}
                </Badge>
                <span className="text-xs text-ink-soft">r{submission.revision}</span>
              </div>
            </div>

            {submission.topics.length === 0 ? (
              <p className="text-sm text-ink-soft">{t.review.noTopics}</p>
            ) : (
              <ol className="space-y-3">
                {submission.topics.map((topic, index) => (
                  <li key={topic.id} className="rounded-xl border border-evergreen-900/15 bg-cream/40 px-4 py-3">
                    <p className="text-sm font-medium text-evergreen-900">
                      {index + 1}. {topic.title}
                    </p>
                    {topic.description && <p className="mt-1 whitespace-pre-wrap text-sm text-ink-soft">{topic.description}</p>}
                  </li>
                ))}
              </ol>
            )}

            {submission.generalComment && (
              <div className="rounded-xl bg-cream px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">General comment</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-evergreen-900">{submission.generalComment}</p>
              </div>
            )}

            {submission.reviewNote && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
                {submission.reviewNote}
              </p>
            )}

            <p className="text-xs text-ink-soft">
              {submission.submittedLabel ? `${t.review.author} · ${submission.submittedLabel}` : submission.updatedLabel}
            </p>
          </Card>

          <Card className="space-y-3 p-5">
            <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.review.history}</h2>
            {revisions.length === 0 ? (
              <p className="text-sm text-ink-soft">{t.review.noTopics}</p>
            ) : (
              <ol className="space-y-2">
                {revisions.map((rev) => (
                  <li key={rev.id} className="rounded-lg border border-evergreen-900/10 px-3 py-2 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-evergreen-900">
                        r{rev.revision} · {rev.status.replace("_", " ")}
                      </span>
                      <span className="text-xs text-ink-soft">{rev.createdAtLabel}</span>
                    </div>
                    <p className="text-xs text-ink-soft">
                      {rev.changeKind} · {rev.topics.length} topics
                      {rev.changedByName ? ` · ${rev.changedByName}` : ""}
                    </p>
                    {rev.note && <p className="mt-1 whitespace-pre-wrap text-xs text-ink-soft">{rev.note}</p>}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <Card className="h-fit space-y-3 p-5">
          <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.review.status}</h2>
          <p className="text-sm text-ink-soft">{submission.teacherEmail ?? t.review.author}</p>

          <form action={actions.reviewSubmission} className="space-y-2">
            <input type="hidden" name="submission_id" value={submission.id} />
            <label className="block text-sm font-medium text-evergreen-900">
              {t.review.note}
              <Textarea name="note" rows={4} placeholder={t.review.noteHint} className="mt-1" />
            </label>
            <p className="text-xs text-ink-soft">{t.review.noteHint}</p>
            <div className="flex flex-col gap-2">
              <Button type="submit" name="action" value="approve" variant="primary">
                {t.review.approve}
              </Button>
              <Button type="submit" name="action" value="request_changes" variant="outline">
                {t.review.requestChanges}
              </Button>
              <Button type="submit" name="action" value="under_review" variant="ghost">
                {t.review.underReview}
              </Button>
              {submission.status === "approved" && (
                <Button type="submit" name="action" value="reopen" variant="danger">
                  {t.review.reopen}
                </Button>
              )}
            </div>
          </form>
        </Card>
      </div>

      <p className="text-xs text-ink-soft">
        <Link href={backHref} className="underline">
          {t.review.back}
        </Link>
      </p>
    </ConsoleFrame>
  );
}
