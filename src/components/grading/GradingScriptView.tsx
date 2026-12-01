import { AnswerResponseView } from "@/components/AnswerResponseView";
import { RichContent } from "@/components/RichContent";
import { assessPartsFromConfig, publicAssessParts } from "@/lib/assessParts";
import { Badge, Button, ButtonLink, Card, Field, Input, PageTitle, Textarea } from "@/components/ui";
import { FIRST_MARK_REQUIRED, queueSummary, type MarkableScript, type MarkingQueue } from "@/lib/markingQueue";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";

/**
 * One script, on its own page.
 *
 * Kept separate from the route so the browser suite can mount the *shipping*
 * component with synthetic props rather than a copy of it, and so the route
 * stays a loader. The form posts to the same `markAnswer` action the
 * examination page posts to — there is no second marking path.
 */

export const MARK_ERRORS: Record<string, string> = {
  invalid: "That answer is no longer mark-able: it may have been removed from the paper.",
  points: "The mark must be a number between 0 and the question's maximum.",
  in_progress: "That candidate is still sitting the paper — marking opens once it is submitted.",
  subject_scope: "You are not assigned to this subject in this class, so you cannot award this mark.",
  partial: "The mark was saved but the attempt total could not be recalculated. Reload before marking again.",
  failed: "The mark could not be saved.",
  criteria: "Every rubric criterion needs a mark.",
  rubric_total: "The criterion marks add up to more than the question is worth.",
};

export interface GradingAnswerDetail {
  /** Full saved response, rendered by the shared response viewer. */
  answer: Record<string, unknown> | null;
  promptDoc: Parameters<typeof RichContent>[0]["doc"];
  config: Record<string, unknown> | null;
}

export interface GradingScriptViewProps {
  exam: { id: string; title: string; subjectName: string | null; className: string | null };
  queue: MarkingQueue;
  script: MarkableScript;
  index: number;
  /**
   * The submission date, already formatted by `requestFormatter` for this
   * organization. Passed in rather than formatted here: this component must not
   * invent a date format the school did not configure.
   */
  submittedLabel: string | null;
  details: Map<string, GradingAnswerDetail>;
  canMark: boolean;
  truncated: boolean;
  previous: { attemptId: string; candidateName: string } | null;
  nextOwed: { attemptId: string; candidateName: string } | null;
  feedback: {
    markOk?: string;
    markError?: string;
    moderationOk?: string;
    moderationError?: string;
  };
  /** The action the mark form posts to. */
  markAction: (formData: FormData) => void | Promise<void>;
}

export function GradingScriptView({
  exam,
  queue,
  script,
  index,
  submittedLabel,
  details,
  canMark,
  truncated,
  previous,
  nextOwed,
  feedback,
  markAction,
}: GradingScriptViewProps) {
  const back = `/dashboard/exams/${exam.id}/grade/${script.attemptId}`;
  const continueHref = nextOwed ? `/dashboard/exams/${exam.id}/grade/${nextOwed.attemptId}` : null;
  const progress = queue.scripts.length === 0 ? 100 : Math.round(((index + 1) / queue.scripts.length) * 100);

  return (
    <div className="mx-auto max-w-4xl pb-24">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ButtonLink
          href={`/dashboard/exams/${exam.id}#marking-queue`}
          variant="outline"
          className="min-h-11 text-xs"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to the examination
        </ButtonLink>
        <ButtonLink href={`/dashboard/exams/${exam.id}/grades`} variant="outline" className="min-h-11 text-xs">
          Grade history
        </ButtonLink>
      </div>

      <PageTitle
        eyebrow={[exam.subjectName, exam.className].filter(Boolean).join(" · ") || "Grading"}
        title={script.candidateName}
        subtitle={`${exam.title} · script ${script.position} of ${queue.totalScripts}${
          submittedLabel ? ` · submitted ${submittedLabel}` : ""
        }`}
      />

      <Card className="mb-5 p-4">
        <p className="text-sm font-medium text-evergreen-950">{queueSummary(queue)}</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-cream ring-1 ring-evergreen-900/10">
          <div className="h-full rounded-full bg-evergreen-700" style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-2 text-xs text-ink-soft">
          {script.unmarkedCount === 0
            ? "Nothing on this script still needs a first mark."
            : `${script.unmarkedCount} ${script.unmarkedCount === 1 ? "answer on this script needs" : "answers on this script need"} a first mark.`}
        </p>
        {truncated && (
          <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            This examination holds more than 400 scripts. Grade from the examination page for the remainder — the
            queue here stops at the cap rather than loading the whole paper.
          </p>
        )}
      </Card>

      {feedback.markOk && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          Mark saved.
        </p>
      )}
      {feedback.moderationOk && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          Moderation decision recorded as <strong>{feedback.moderationOk}</strong>.
        </p>
      )}
      {feedback.markError && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
          {MARK_ERRORS[feedback.markError] ?? "That mark could not be saved."}
        </p>
      )}
      {feedback.moderationError && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
          The moderation decision could not be recorded ({feedback.moderationError}).
        </p>
      )}

      <div className="space-y-4">
        {script.answers.map((answer, answerIndex) => {
          const detail = details.get(answer.answerId);
          const parts =
            answer.questionType === "assess_parts"
              ? publicAssessParts(assessPartsFromConfig(detail?.config ?? null))
              : null;
          const needsFirstMark = !answer.marked && FIRST_MARK_REQUIRED.includes(answer.questionType);
          return (
            <Card key={answer.answerId} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  Answer {answerIndex + 1} of {script.answers.length}
                </p>
                <Badge tone={answer.marked ? "green" : needsFirstMark ? "gold" : "gray"}>
                  {answer.marked
                    ? `${answer.autoScored ? "Auto-scored" : "Marked"} ${answer.pointsAwarded ?? 0} / ${answer.maxPoints}`
                    : needsFirstMark
                      ? "Needs a first mark"
                      : "Awaiting review"}
                </Badge>
              </div>

              <div className="mt-2 text-sm text-evergreen-950">
                <RichContent doc={detail?.promptDoc ?? null} text={answer.prompt} />
              </div>

              <div className="mt-3 rounded-xl border border-evergreen-900/10 bg-cream p-3">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-soft">Response</p>
                <AnswerResponseView answer={detail?.answer ?? null} assessParts={parts} />
              </div>

              {answer.markerNote && (
                <p className="mt-2 text-xs text-ink-soft">
                  Previous marker note: <span className="text-evergreen-900">{answer.markerNote}</span>
                </p>
              )}

              {canMark ? (
                <form action={markAction} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="answer_id" value={answer.answerId} />
                  <input type="hidden" name="attempt_id" value={script.attemptId} />
                  <input type="hidden" name="exam_id" value={exam.id} />
                  <input type="hidden" name="back" value={back} />
                  <Field label={`Points (out of ${answer.maxPoints})`}>
                    <Input
                      name="points"
                      type="number"
                      step="0.5"
                      min={0}
                      max={answer.maxPoints}
                      defaultValue={answer.pointsAwarded ?? ""}
                      required
                      className="w-28"
                    />
                  </Field>
                  <Field label="Feedback to the candidate">
                    <Textarea
                      name="note"
                      rows={2}
                      defaultValue={answer.markerNote ?? ""}
                      placeholder="What was good, what to improve…"
                      className="w-64"
                    />
                  </Field>
                  <Button type="submit" className="min-h-11">
                    Save mark
                  </Button>
                </form>
              ) : (
                <p className="mt-3 text-xs text-ink-soft">Read-only — your role cannot award marks.</p>
              )}
            </Card>
          );
        })}
      </div>

      <Card className="mt-6 p-4">
        <p className="text-sm font-medium text-evergreen-950">Just scored these? Move on.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {previous && (
            <ButtonLink
              href={`/dashboard/exams/${exam.id}/grade/${previous.attemptId}`}
              variant="outline"
              className="min-h-11 text-xs"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden /> {previous.candidateName}
            </ButtonLink>
          )}
          {continueHref && nextOwed && (
            <ButtonLink href={continueHref} variant="gold" className="min-h-11 text-xs">
              Next script: {nextOwed.candidateName} <ChevronRight className="h-4 w-4" aria-hidden />
            </ButtonLink>
          )}
          {!continueHref && (
            <p className="inline-flex items-center gap-2 text-sm text-evergreen-900">
              <CheckCircle2 className="h-4 w-4" aria-hidden /> Every script in this queue has been marked.
            </p>
          )}
          <Link
            href={`/dashboard/exams/${exam.id}`}
            className="inline-flex min-h-11 items-center text-sm font-medium text-evergreen-800 underline underline-offset-2"
          >
            Back to the full examination page
          </Link>
        </div>
      </Card>
    </div>
  );
}
