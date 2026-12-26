import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { ButtonLink } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { getCapabilities } from "@/lib/capabilities";
import { parsePaperSections } from "@/lib/examPaper";
import { createClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaperBuilder } from "../PaperBuilder";
import { parseQuestionAssessment } from "@/lib/questionAssessment";
import { resolveExamCalculator } from "@/lib/calculatorPolicy";
import { loadPaperBuilderBank } from "@/lib/paperBuilderBank";

export const metadata: Metadata = { title: "Edit examination paper" };

export default async function EditPaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const perms = await canOperateMany(ctx, org.id, {
    edit: { permission: "paper_builder.edit", module: "paper_builder" },
    createQuestion: { permission: "questions.create", module: "question_bank" },
    publishQuestion: { permission: "questions.publish", module: "question_bank" },
  });
  if (!perms.edit) notFound();
  const supabase = await createClient();
  const { capabilities } = await getCapabilities(supabase, ctx, org.id);
  if (!capabilities.question_paper_builder) notFound();

  const { data: quiz } = await supabase
    .from("quizzes")
    .select("*, quiz_questions(question_id, position, assessment)")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!quiz) notFound();

  const settings = (quiz.settings as Record<string, unknown>) ?? {};
  const questionRows = (quiz.quiz_questions as { question_id: string; position: number; assessment: unknown }[]) ?? [];
  const ordered = [...questionRows]
    .sort((a, b) => a.position - b.position)
    .map((r) => r.question_id);
  const assessmentOf: Record<string, ReturnType<typeof parseQuestionAssessment>> = {};
  for (const row of questionRows) {
    assessmentOf[row.question_id] = parseQuestionAssessment(row.assessment);
  }

  const [{ data: gradingSystems }, { data: templates }, bankInfo] = await Promise.all([
    supabase
      .from("grading_systems")
      .select("id, name, curriculum, config")
      .eq("organization_id", org.id)
      .eq("status", "active")
      .order("name"),
    supabase
      .from("exam_paper_templates")
      .select("id, name, is_default")
      .eq("organization_id", org.id)
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false }),
    // Paged via .range() in browseQuestionBank, never capped at 300.
    loadPaperBuilderBank(
      supabase,
      org.id,
      ordered,
      typeof settings.subject === "string" ? settings.subject : undefined,
    ).catch((e: unknown) => ({ error: e instanceof Error ? e.message : "Unknown error" })),
  ]);
  if ("error" in bankInfo) {
    return (
      <>
        <DashboardPageHeader
          breadcrumbs={[
            { label: "Paper Builder", href: "/dashboard/paper-builder" },
            { label: quiz.title },
          ]}
          eyebrow="Question Paper Builder · Edit paper"
          title="Edit examination paper"
          description={quiz.title}
          actions={<ButtonLink href="/dashboard/paper-builder" variant="outline">All papers</ButtonLink>}
        />
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          The question bank could not be loaded: {bankInfo.error}. Your paper was not changed — go back and try again.
        </p>
      </>
    );
  }

  return (
    <>
      <DashboardPageHeader
        breadcrumbs={[
          { label: "Paper Builder", href: "/dashboard/paper-builder" },
          { label: quiz.title },
        ]}
        eyebrow="Question Paper Builder · Edit paper"
        title="Edit examination paper"
        description={quiz.title}
        actions={
          <>
            <ButtonLink href={`/dashboard/paper-builder/${id}/view`} variant="gold">View paper</ButtonLink>
            <ButtonLink href="/dashboard/paper-builder" variant="outline">All papers</ButtonLink>
          </>
        }
      />
      <PaperBuilder
        initialBank={bankInfo.initialBank}
        defaultSubjectId={bankInfo.defaultSubjectId}
        canCreateQuestion={perms.createQuestion}
        canPublishQuestion={perms.publishQuestion}
        templates={(templates ?? []).map((t) => ({ id: t.id, name: t.name, is_default: Boolean(t.is_default) }))}
        initial={{
          id: quiz.id,
          title: quiz.title,
          description: quiz.description ?? "",
          status: quiz.status,
          randomize_questions: Boolean(settings.randomize_questions),
          randomize_options: Boolean(settings.randomize_options),
          time_per_question_seconds: Number(settings.time_per_question_seconds ?? 30),
          question_ids: ordered,
          sections: parsePaperSections(settings.sections).map((s) => ({ id: s.id, title: s.title, instructions: s.instructions ?? "" })),
          calculator: settings.calculator !== false,
          calculator_kind: resolveExamCalculator(settings).kind,
          calculator_mode: settings.calculator_mode === "basic" ? "basic" : "scientific",
          calculator_angle_mode: settings.calculator_angle_mode === "rad" ? "rad" : "deg",
          exam_period: typeof settings.exam_period === "string" ? settings.exam_period : "",
          academic_year: typeof settings.academic_year === "string" ? settings.academic_year : "",
          grade_label: typeof settings.grade_label === "string" ? settings.grade_label : "",
          subject: typeof settings.subject === "string" ? settings.subject : "",
          instructions: typeof settings.instructions === "string" ? settings.instructions : "",
          template_id: typeof settings.exam_paper_template_id === "string" ? settings.exam_paper_template_id : "",
          assessment_of: assessmentOf,
        }}
        gradingSystems={(gradingSystems ?? []).map((gs) => ({
          id: gs.id,
          name: gs.name,
          curriculum: gs.curriculum,
          config: (gs.config ?? {}) as Record<string, unknown>,
        }))}
      />
    </>
  );
}
