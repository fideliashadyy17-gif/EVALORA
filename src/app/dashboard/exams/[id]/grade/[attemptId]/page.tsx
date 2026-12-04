import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { canOperate } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { loadGradingContext } from "@/lib/markingQueueServer";
import { requestFormatter } from "@/lib/formattingRequest";
import { DashboardBreadcrumbs } from "@/components/dashboard/InternalNav";
import { GradingScriptView, type GradingAnswerDetail } from "@/components/grading/GradingScriptView";
import { markAnswer } from "../../../actions";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Grading" };
export const dynamic = "force-dynamic";

/**
 * The dedicated grading surface: one script, its responses, its mark fields and
 * a link straight on to the next unmarked script.
 *
 * The examination page keeps its own marking queue — nothing was removed from
 * it. This route exists because reaching the next unmarked script there means
 * scrolling a 1 300-line administrative page, and a marker working through 92
 * papers should not pay that cost 92 times.
 */
export default async function GradingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; attemptId: string }>;
  searchParams: Promise<{
    mark_error?: string;
    mark_ok?: string;
    moderation_error?: string;
    moderation_ok?: string;
  }>;
}) {
  const { id, attemptId } = await params;
  const sp = await searchParams;
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "exam_results", "/dashboard?e=module");
  const canMark = await canOperate(ctx, org.id, "grading.edit", "exam_results");
  // The organization's configured date profile, not one invented here.
  const { date: fmtDate } = await requestFormatter(org.id);

  const context = await loadGradingContext(supabase, org.id, id);
  if (!context) notFound();

  const index = context.queue.scripts.findIndex((s) => s.attemptId === attemptId);
  if (index === -1) {
    // The script holds nothing markable, or does not belong to this examination.
    // The examination page lists what does; a 404 would hide that.
    redirect(`/dashboard/exams/${id}#marking-queue`);
  }
  const script = context.queue.scripts[index];

  // The full response payload for just this script. The queue reads two
  // columns; the essay text is fetched once, only for the script being marked.
  const { data: answerRows } = await supabase
    .from("exam_answers")
    .select("id, answer, question_id, questions(prompt_doc, config)")
    .eq("attempt_id", attemptId)
    .eq("exam_id", id);
  const details = new Map<string, GradingAnswerDetail>(
    (answerRows ?? []).map((row) => {
      const question = row.questions as unknown as {
        prompt_doc: GradingAnswerDetail["promptDoc"];
        config: Record<string, unknown> | null;
      } | null;
      return [
        String(row.id),
        {
          answer: (row.answer ?? null) as Record<string, unknown> | null,
          promptDoc: question?.prompt_doc ?? null,
          config: question?.config ?? null,
        },
      ];
    }),
  );

  const later = context.queue.scripts.slice(index + 1);
  const nextOwed =
    later.find((s) => s.unmarkedCount > 0) ??
    later[0] ??
    null;

  return (
    <div className="space-y-4">
      <DashboardBreadcrumbs
        items={[
          { label: "Examinations", href: "/dashboard/exams" },
          { label: context.exam.title, href: `/dashboard/exams/${context.exam.id}` },
          { label: "Marking queue", href: `/dashboard/exams/${context.exam.id}/grade` },
          { label: script.candidateName },
        ]}
      />
      <GradingScriptView
      exam={context.exam}
      queue={context.queue}
      script={script}
      index={index}
      submittedLabel={script.submittedAt ? fmtDate(script.submittedAt) : null}
      details={details}
      canMark={canMark}
      truncated={context.truncated}
      previous={index > 0 ? context.queue.scripts[index - 1] : null}
      nextOwed={nextOwed}
      feedback={{
        markOk: sp.mark_ok,
        markError: sp.mark_error,
        moderationOk: sp.moderation_ok,
        moderationError: sp.moderation_error,
      }}
      markAction={markAnswer}
    />
    </div>
  );
}
