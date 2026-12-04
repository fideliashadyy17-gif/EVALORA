import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { loadExamPedagogy } from "@/lib/pedagogyServer";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { ExamDetailSubNav } from "@/components/dashboard/InternalNav";
import { Badge, ButtonLink, Card, DataTable, EmptyState } from "@/components/ui";
import { notFound, redirect } from "next/navigation";
import { AiPhrasing } from "./AiPhrasing";
import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Brain, CheckCircle2, Info, Sparkles, Target } from "lucide-react";

export const metadata: Metadata = { title: "Pedagogical insights" };
export const dynamic = "force-dynamic";

const SEVERITY_TONE = { high: "red", medium: "amber", low: "gray" } as const;
const KIND_LABEL = {
  marking_gap: "Marking incomplete",
  topic_gap: "Topic gap",
  question_gap: "Weak question",
  unanswered: "Left blank",
} as const;
const AI_PHRASING_BADGE = "AI phrasing";

/**
 * What this class missed, and what to teach next.
 *
 * The page separates three things that are easy to blur: what the marks prove
 * (computed here), what a teacher should do about it (proposed from the
 * findings), and what a model wrote (never shown as fact). Every finding carries
 * the figure and the questions behind it, so a teacher can disagree with it.
 */
export default async function ExamInsightsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "org_reports", "/dashboard?e=module");

  const view = await loadExamPedagogy(createAdminClient(), ctx, org.id, id);
  if (!view) notFound();

  const judgedAnswers = view.tallies.reduce((sum, t) => sum + t.correct + t.incorrect, 0);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        breadcrumbs={[
          { label: "Examinations", href: "/dashboard/exams" },
          { label: view.title, href: `/dashboard/exams/${view.examId}` },
          { label: "Insights" },
        ]}
        eyebrow="Results Management · Pedagogical insights"
        title={view.title}
        description="Findings computed from the marked answers of this examination, each citing its exact figure, denominator, and source questions."
        actions={
          <span className="flex flex-wrap gap-2">
            <ButtonLink href={`/dashboard/exams/${view.examId}/grade`} variant="outline">
              Marking queue
            </ButtonLink>
            <ButtonLink href="/dashboard/reports" variant="outline">
              Reports
            </ButtonLink>
            <ButtonLink href={`/dashboard/leadership`} variant="gold">
              Leadership
            </ButtonLink>
          </span>
        }
      />
      <ExamDetailSubNav examId={view.examId} active="insights" />

      {view.truncated && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Showing {view.attemptsConsidered} of {view.attemptsInScope} submitted scripts. The findings below describe this
          sample, not the whole cohort.
        </p>
      )}

      <Card className="flex flex-wrap items-start gap-3 p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-evergreen-700" aria-hidden />
        <div className="min-w-0 text-sm text-ink-soft">
          <p>
            <strong className="text-evergreen-950">{judgedAnswers}</strong> judged answers across{" "}
            <strong className="text-evergreen-950">{view.attemptsConsidered}</strong> script(s) and{" "}
            <strong className="text-evergreen-950">{view.tallies.length}</strong> question(s).{" "}
            <strong className="text-evergreen-950">{view.studentsWithJudgedAnswers}</strong> student(s) have enough
            judged answers to describe a pattern.
          </p>
          <p className="mt-1 text-xs">
            A blank answer is counted as blank and as unjudged — never as wrong. Unjudged answers are excluded from every
            rate, and a finding needs at least 5 judged answers before it is reported at all.
          </p>
        </div>
      </Card>

      <Card className="p-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
          <Target className="h-4 w-4 text-red-700" aria-hidden /> What the marks show
        </h2>
        {view.weaknesses.length === 0 ? (
          <EmptyState
            title={judgedAnswers === 0 ? "Nothing has been marked yet" : "No systematic weakness in these marks"}
            body={
              judgedAnswers === 0
                ? "Findings are computed from judged answers. Open the marking queue and this page fills itself in."
                : "Every question with enough judged answers met the 60% threshold, and no topic fell below it. A good result is reported as one."
            }
          />
        ) : (
          <ul className="mt-3 space-y-3">
            {view.weaknesses.map((weakness) => (
              <li key={weakness.key} className="rounded-lg border border-evergreen-900/10 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={SEVERITY_TONE[weakness.severity]}>{weakness.severity}</Badge>
                  <Badge tone="gray">{KIND_LABEL[weakness.kind]}</Badge>
                  <span className="text-xs text-ink-soft">
                    {weakness.questions} question{weakness.questions === 1 ? "" : "s"}
                    {weakness.rate ? ` · based on ${weakness.rate.of} answers` : ""}
                  </span>
                </div>
                <p className="mt-2 text-sm font-medium text-evergreen-950">{weakness.statement}</p>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-medium text-evergreen-800">
                    The evidence ({weakness.evidence.length})
                  </summary>
                  <ul className="mt-2 space-y-1">
                    {weakness.evidence.map((item) => (
                      <li key={item.questionId} className="text-xs text-ink-soft">
                        <span className="tabular-nums text-evergreen-950">
                          {item.correct}/{item.of}
                        </span>{" "}
                        — {item.prompt}
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
          <Brain className="h-4 w-4 text-evergreen-700" aria-hidden /> What to do about it
        </h2>
        <p className="mt-1 text-xs text-ink-soft">
          Proposed from the findings above — an activity and a measurable check, using the questions that exposed the
          gap. These are proposals for a teacher to accept or replace, not instructions.
        </p>
        {view.remediations.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">No remediation is proposed: there is no finding to act on.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {view.remediations.map((plan) => (
              <li key={plan.key} className="rounded-lg bg-cream p-3">
                <p className="flex items-center gap-2 text-sm font-medium text-evergreen-950">
                  <CheckCircle2 className="h-4 w-4 text-evergreen-700" aria-hidden />
                  {plan.topic ? `Topic: ${plan.topic}` : "Before acting"}
                </p>
                <p className="mt-1 text-sm text-ink-soft">{plan.activity}</p>
                <p className="mt-1 text-xs text-evergreen-800">
                  <strong>Check:</strong> {plan.check}
                </p>
                {plan.questionIds.length > 0 && (
                  <p className="mt-1 text-xs text-ink-soft">
                    Questions: {plan.questionIds.length} from this paper — see the evidence above for each one.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
          <Sparkles className="h-4 w-4 text-evergreen-700" aria-hidden /> AI assistance
        </h2>
        {view.ai.available ? (
          <>
            <p className="mt-1 text-sm text-ink-soft">
              A model is configured for this deployment. Where it is used, its wording is labelled{" "}
              <Badge tone="amber">{AI_PHRASING_BADGE}</Badge> and kept apart from the verified findings above, which are
              computed from the marks and never generated.
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              Only question text and aggregate figures are sent — never candidate names, never a student&apos;s identity.
              Nothing is generated until you ask: the page reads instantly, and a provider outage cannot empty it.
            </p>
            <AiPhrasing examId={view.examId} planKeys={view.remediations.map((rep) => rep.key)} />
          </>
        ) : (
          <div className="mt-1 flex items-start gap-2 rounded-lg bg-cream px-3 py-2 text-sm text-ink-soft">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden />
            <span>
              No model credential is configured for this deployment, so no AI wording is generated. Everything on this
              page is computed from the marks: nothing is missing that you would otherwise see.
            </span>
          </div>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">Student patterns</h2>
        <p className="mt-1 text-xs text-ink-soft">
          A student appears with their own pattern only when at least 4 of their answers were judged. Questions the
          whole class failed are a class problem and are reported above, not here — this table is for support that is
          genuinely individual.
        </p>
        {view.studentPatterns.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">
            No student has judged answers yet, or no attempt is linked to a student record.
          </p>
        ) : (
          <div className="mt-3">
            <DataTable head={["Student", "Judged answers", "Weak topics", "Individual gaps", "Evidence"]}>
              {view.studentPatterns.map((pattern) => (
                <tr key={pattern.studentId}>
                  <td>
                    <Link
                      href={`/dashboard/students/${pattern.studentId}`}
                      className="font-medium text-evergreen-800 underline-offset-2 hover:underline"
                    >
                      Open record
                    </Link>
                  </td>
                  <td className="tabular-nums">{pattern.judgedAnswers}</td>
                  <td>
                    {pattern.insufficientEvidence ? (
                      <span className="text-xs text-ink-soft">Too little evidence</span>
                    ) : pattern.weakTopics.length === 0 ? (
                      <span className="text-xs text-ink-soft">None below 60%</span>
                    ) : (
                      <span className="text-xs">
                        {pattern.weakTopics.map((t) => `${t.topic} ${t.percent}% (${t.correct}/${t.of})`).join(" · ")}
                      </span>
                    )}
                  </td>
                  <td className="tabular-nums">{pattern.insufficientEvidence ? "—" : pattern.individualGaps.length}</td>
                  <td className="max-w-80">
                    {pattern.insufficientEvidence ? (
                      <span className="text-xs text-ink-soft">Not claimed</span>
                    ) : pattern.individualGaps.length === 0 ? (
                      <span className="text-xs text-ink-soft">—</span>
                    ) : (
                      <span className="text-xs text-ink-soft">
                        {pattern.individualGaps
                          .slice(0, 2)
                          .map((gap) => `${gap.prompt.slice(0, 45)}… (class ${gap.classCorrect}/${gap.classOf})`)
                          .join(" · ")}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>
    </div>
  );
}
