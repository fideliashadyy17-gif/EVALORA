import { ButtonLink, PageTitle } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { getCapabilities } from "@/lib/capabilities";
import { parsePaperSections } from "@/lib/examPaper";
import type { RichDoc } from "@/lib/content";
import { createClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PaperBuilder } from "../PaperBuilder";
import { parseQuestionAssessment } from "@/lib/questionAssessment";

export const metadata: Metadata = { title: "Edit examination paper" };

export default async function EditPaperPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ authored?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  if (!(await canOperate(ctx, org.id, "paper_builder.edit"))) notFound();
  const supabase = await createClient();
  const { capabilities } = await getCapabilities(supabase, ctx, org.id);
  if (!capabilities.question_paper_builder) notFound();

  const { data: quiz } = await supabase
    .from("quizzes")
    .select("*, quiz_questions(question_id, position, assessment, points, section)")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!quiz) notFound();

  // "Author in context": permission-gated, and the banner only reflects a
  // question that actually exists in this workspace.
  const canAuthor = await canOperate(ctx, org.id, "questions.create", "question_bank");
  const authoredId = typeof sp.authored === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sp.authored) ? sp.authored : null;
  const { data: authoredRow } = authoredId
    ? await supabase.from("questions").select("id, status, prompt").eq("id", authoredId).eq("organization_id", org.id).maybeSingle()
    : { data: null };
  const authoredQuestion = authoredRow ? { id: authoredRow.id as string, status: authoredRow.status as string, prompt: String(authoredRow.prompt ?? "") } : null;

  const settings = (quiz.settings as Record<string, unknown>) ?? {};
  const questionRows = (quiz.quiz_questions as { question_id: string; position: number; assessment: unknown; points: number | null; section: string | null }[]) ?? [];
  const ordered = [...questionRows]
    .sort((a, b) => a.position - b.position)
    .map((r) => r.question_id);
  // Reopen → every saved mapping reappears on its question (null = unmapped).
  const assessmentOf: Record<string, ReturnType<typeof parseQuestionAssessment>> = {};
  const pointsOf: Record<string, number> = {};
  const sectionOf: Record<string, string> = {};
  for (const row of questionRows) {
    assessmentOf[row.question_id] = parseQuestionAssessment(row.assessment);
    if (row.points !== null && row.points !== undefined) pointsOf[row.question_id] = Number(row.points);
    if (typeof row.section === "string" && row.section.trim()) sectionOf[row.question_id] = row.section.trim();
  }

  const { data: gradingSystems } = await supabase
    .from("grading_systems")
    .select("id, name, curriculum, config")
    .eq("organization_id", org.id)
    .eq("status", "active")
    .order("name");

  const { data: templates } = await supabase
    .from("exam_paper_templates")
    .select("id, name, is_default")
    .eq("organization_id", org.id)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });

  // Only fetch questions already on the paper; published bank pages are
  // fetched on demand. A failed read must not turn a paper into an empty one.
  type BankRow = { id: string; type: string; prompt: string; prompt_doc: RichDoc | null; points: number | string; status: string; topic: string | null; config: Record<string, unknown> | null };
  const bankRows: BankRow[] = [];
  let bankError: string | null = null;
  for (let offset = 0; offset < ordered.length; offset += 200) {
    const { data, error } = await supabase.from("questions").select("id,type,prompt,prompt_doc,points,status,topic,config")
      .eq("organization_id", org.id).in("id", ordered.slice(offset, offset + 200));
    if (error) { bankError = error.message; break; }
    bankRows.push(...((data ?? []) as BankRow[]));
  }
  if (bankError) return <p role="alert">The paper questions could not be loaded. Your paper was not changed — go back and try again.</p>;
  const bank = bankRows;
  const [{ data: subjects }, { data: classes }, { data: programmes }] = await Promise.all([
    supabase.from("subjects").select("id,name").eq("organization_id", org.id).order("name"),
    supabase.from("classes").select("id,name").eq("organization_id", org.id).order("name"),
    supabase.from("curriculum_programmes").select("key,name").eq("organization_id", org.id).order("name"),
  ]);

  return (
    <>
      <PageTitle
        eyebrow="Question Paper Builder · Edit paper"
        title="Edit examination paper"
        subtitle={quiz.title}
        action={<ButtonLink href="/dashboard/paper-builder" variant="outline">All papers</ButtonLink>}
      />
      <PaperBuilder
        draftPath={`/dashboard/paper-builder/${id}`}
        authorHref={canAuthor ? `/dashboard/questions/new?returnTo=${encodeURIComponent(`/dashboard/paper-builder/${id}`)}` : null}
        authoredQuestion={authoredQuestion}
        bank={(bank ?? []).map((q) => ({
          id: q.id,
          type: q.type,
          prompt: q.prompt,
          prompt_doc: q.prompt_doc,
          points: Number(q.points),
          status: q.status,
          topic: q.topic,
        }))}
        subjects={subjects ?? []}
        classes={classes ?? []}
        programmes={programmes ?? []}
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
          calculator_mode: settings.calculator_mode === "basic" ? "basic" : "scientific",
          calculator_angle_mode: settings.calculator_angle_mode === "rad" ? "rad" : "deg",
          exam_period: typeof settings.exam_period === "string" ? settings.exam_period : "",
          academic_year: typeof settings.academic_year === "string" ? settings.academic_year : "",
          grade_label: typeof settings.grade_label === "string" ? settings.grade_label : "",
          subject: typeof settings.subject === "string" ? settings.subject : "",
          instructions: typeof settings.instructions === "string" ? settings.instructions : "",
          template_id: typeof settings.exam_paper_template_id === "string" ? settings.exam_paper_template_id : "",
          assessment_of: assessmentOf,
          points_of: pointsOf,
          section_of: sectionOf,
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
