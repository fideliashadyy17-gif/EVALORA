import { AdminBreadcrumbs } from "@/components/admin/AdminPage";
import { Badge, PageTitle } from "@/components/ui";
import { requestFormatter } from "@/lib/formattingRequest";
import { requireSuperAdmin } from "@/lib/auth";
import { AOC_COPY } from "@/lib/competitions/aocCopy";
import { listRevisions, loadSubmissionById } from "@/lib/competitions/areasOfConcentration";
import { ArrowLeft, CheckCircle2, Clock3, FileText, MessageSquare, RotateCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Notice, Section } from "../../../ui";
import { reopenSubmission, reviewSubmission } from "../actions";

export const metadata: Metadata = { title: "Submission review" };
export const dynamic = "force-dynamic";
export const revalidate = 0;

const COPY = AOC_COPY.en;

const MESSAGES: Record<string, string> = {
  changes_requested: "A change has been requested. The teacher will see your note on their portal.",
  under_review: "This contribution is now marked as under review.",
  approved: "This contribution is approved.",
  already_approved: "This contribution was already approved.",
  reopened: "The contribution has been reopened for correction. The teacher can edit and resubmit it.",
};

const ERRORS: Record<string, string> = {
  note: "A clarification request needs a note explaining what must change.",
  empty: "A contribution with no topics cannot be approved.",
  failed: "The change could not be saved.",
  action: "Unknown action.",
  missing: "The submission could not be found.",
};

export default async function SubmissionReview({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; e?: string }>;
}) {
  await requireSuperAdmin();
  const { id } = await params;
  const sp = await searchParams;
  const { date: fmtDate, dateTime: fmtDateTime } = await requestFormatter(null);
  const submission = await loadSubmissionById(id);
  if (!submission) notFound();
  const revisions = await listRevisions(submission.id);

  const canRequest = submission.status !== "approved";

  return (
    <>
      <Link
        href="/admin/competitions/areas-of-concentration"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-evergreen-800 hover:underline"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" /> Areas of Concentration
      </Link>

      <AdminBreadcrumbs items={[{ label: "Super Admin", href: "/admin" }, { label: "Competitions", href: "/admin/competitions" }, { label: "Areas of concentration", href: "/admin/competitions/areas-of-concentration" }, { label: "Submission" }]} />
      <PageTitle
        eyebrow={`${submission.classGrade} · ${COPY.subject.options[submission.subject].short}`}
        title={submission.teacherName}
        subtitle={`${submission.teacherEmail ?? "no institutional address recorded"} · submission ${submission.id}`}
        action={
          <span className="aoc-status" data-status={submission.status}>
            {COPY.status[submission.status]}
          </span>
        }
      />

      <Notice ok={sp.ok} e={sp.e} messages={{ ...MESSAGES, ...ERRORS }} />

      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        {[
          ["Status", COPY.status[submission.status]],
          ["Topics", String(submission.topics.length)],
          ["Revision", String(submission.revision)],
          ["Submitted", submission.submittedAt ? fmtDate(submission.submittedAt) : "not submitted"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-evergreen-900/10 bg-white px-3.5 py-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">{label}</p>
            <p className="mt-0.5 font-display text-base font-semibold text-evergreen-950">{value}</p>
          </div>
        ))}
      </div>

      {submission.status === "changes_requested" && submission.reviewNote && (
        <div className="aoc-banner mt-4" data-tone="warning" role="status">
          <MessageSquare aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="aoc-banner-title">{COPY.review.note}</p>
            <p className="mt-1 whitespace-pre-line">{submission.reviewNote}</p>
          </div>
        </div>
      )}

      {/* ── The teacher's topics, exactly as written ────────────────────── */}
      <Section title="Areas of concentration" hint="The teacher's own wording and order. Nothing here is generated or normalised.">
        {submission.topics.length === 0 ? (
          <p className="rounded-lg border border-dashed border-evergreen-900/20 bg-white px-4 py-6 text-center text-sm text-ink-soft">
            No topics have been entered yet.
          </p>
        ) : (
          <ol className="grid gap-2.5">
            {submission.topics.map((topic, index) => (
              <li key={topic.id} className="rounded-lg border border-evergreen-900/10 bg-white p-4">
                <div className="flex gap-3">
                  <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-evergreen-50 font-display text-xs font-bold text-evergreen-800 tabular-nums">
                    {index + 1}
                  </span>
                  <div>
                    <p className="font-medium text-evergreen-950">{topic.title}</p>
                    {topic.description && (
                      <p className="mt-1 text-sm leading-6 text-ink-soft">{topic.description}</p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Section>

      {submission.generalComment && (
        <Section title="General comment">
          <div className="rounded-lg border border-evergreen-900/10 bg-white p-4 text-sm leading-6 text-ink whitespace-pre-line">
            {submission.generalComment}
          </div>
        </Section>
      )}

      {/* ── Committee actions ───────────────────────────────────────────── */}
      <Section title="Committee decision" hint="Every decision is written to the revision history and to the audit log.">
        <div className="grid gap-3 lg:grid-cols-2">
          <form action={reviewSubmission} className="rounded-lg border border-evergreen-900/10 bg-white p-4">
            <input type="hidden" name="submission_id" value={submission.id} />
            <input type="hidden" name="action" value="request_changes" />
            <label className="block text-xs font-semibold uppercase tracking-wider text-ink-soft" htmlFor="note">
              Request a change
            </label>
            <textarea
              id="note"
              name="note"
              rows={4}
              defaultValue={submission.reviewNote ?? ""}
              placeholder="Explain exactly what the Committee needs the teacher to clarify or correct."
              className="mt-1.5 w-full rounded-lg border border-evergreen-900/15 bg-white px-3 py-2 text-sm text-ink"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={!canRequest}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-evergreen-900/15 bg-white px-3.5 text-sm font-semibold text-evergreen-950 hover:bg-evergreen-50 disabled:opacity-50"
              >
                <MessageSquare aria-hidden className="h-4 w-4" /> Request changes
              </button>
              <button
                type="submit"
                name="action"
                value="under_review"
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-evergreen-900/15 bg-white px-3.5 text-sm font-semibold text-evergreen-950 hover:bg-evergreen-50"
              >
                <Clock3 aria-hidden className="h-4 w-4" /> Mark under review
              </button>
            </div>
          </form>

          <div className="rounded-lg border border-evergreen-900/10 bg-white p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Approve</p>
            <p className="mt-1.5 text-sm leading-6 text-ink-soft">
              Approval closes the contribution to further edits by the teacher and records the exact
              topics the Committee accepted. You can reopen it afterwards if a correction is needed.
            </p>
            <form action={reviewSubmission} className="mt-3">
              <input type="hidden" name="submission_id" value={submission.id} />
              <input type="hidden" name="action" value="approve" />
              <button
                type="submit"
                disabled={submission.status === "approved" || submission.topics.length === 0}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-evergreen-700 px-3.5 text-sm font-semibold text-white hover:bg-evergreen-800 disabled:opacity-50"
              >
                <CheckCircle2 aria-hidden className="h-4 w-4" /> Approve this contribution
              </button>
            </form>
            {submission.status === "approved" && (
              <form action={reopenSubmission} className="mt-3 border-t border-evergreen-900/10 pt-3">
                <input type="hidden" name="submission_id" value={submission.id} />
                <label className="block text-xs font-semibold uppercase tracking-wider text-ink-soft" htmlFor="reopen-note">
                  Reopen for correction
                </label>
                <input
                  id="reopen-note"
                  name="note"
                  placeholder="Why is this being reopened?"
                  className="mt-1.5 w-full rounded-lg border border-evergreen-900/15 bg-white px-3 py-2 text-sm text-ink"
                />
                <button
                  type="submit"
                  className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg border border-evergreen-900/15 bg-white px-3.5 text-sm font-semibold text-evergreen-950 hover:bg-evergreen-50"
                >
                  <RotateCcw aria-hidden className="h-4 w-4" /> Reopen for editing
                </button>
              </form>
            )}
          </div>
        </div>
      </Section>

      {/* ── Revision history ────────────────────────────────────────────── */}
      <Section title="Revision history" hint="Append-only. Each entry holds the full topic list as it stood at that moment.">
        {revisions.length === 0 ? (
          <p className="rounded-lg border border-dashed border-evergreen-900/20 bg-white px-4 py-6 text-center text-sm text-ink-soft">
            No revisions recorded yet.
          </p>
        ) : (
          <ol className="grid gap-2">
            {revisions.map((rev) => (
              <li key={rev.id} className="rounded-lg border border-evergreen-900/10 bg-white p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={rev.status === "approved" ? "green" : rev.status === "changes_requested" ? "red" : "gray"}>
                    {COPY.history.revision.replace("{n}", String(rev.revision))}
                  </Badge>
                  <span className="text-sm font-medium text-evergreen-950">
                    {COPY.history.kinds[rev.changeKind as keyof typeof COPY.history.kinds] ?? rev.changeKind}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-ink-soft">
                    <FileText aria-hidden className="h-3 w-3" />
                    {rev.topicCount} topic(s)
                  </span>
                  <span className="ml-auto text-xs text-ink-soft">
                    {rev.changedByName ?? "system"} ·{" "}
                    {fmtDateTime(rev.createdAt)}
                  </span>
                </div>
                {rev.note && <p className="mt-1.5 rounded bg-[#fdf6e6] px-2.5 py-1.5 text-xs text-[#6b5310]">{rev.note}</p>}
                {rev.topics.length > 0 && (
                  <p className="mt-1.5 text-xs leading-5 text-ink-soft">
                    {rev.topics.map((t) => t.title).join(" · ")}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </Section>
    </>
  );
}
