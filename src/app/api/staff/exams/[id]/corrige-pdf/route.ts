import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { createAdminClient } from "@/lib/supabase/server";
import { answerReveal, loadQuizQuestions, type SessionQuestionRow } from "@/lib/live";
import { richNodeToText } from "@/lib/candidatePaper";
import { parseExamPaperTemplate, parsePaperSections, resolveExamPaperHeader } from "@/lib/examPaper";
import { resolveOrganizationIdentity } from "@/lib/orgIdentity";
import { renderCorrigePdf, type CorrigeQuestion } from "@/lib/corrigePdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Staff-only mark scheme PDF (sujet + corrigé). Never reachable by students. */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Examination not found." }, { status: 404 });
  const ctx = await getSessionContext();
  if (!ctx || ctx.profile.status !== "active") {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  const admin = createAdminClient();
  const { data: exam } = await admin.from("exams").select("*").eq("id", id).maybeSingle();
  if (!exam || exam.deleted_at || !exam.quiz_id) {
    return NextResponse.json({ error: "Examination not found." }, { status: 404 });
  }
  const isSuperAdmin = ctx.profile.platform_role === "super_admin";
  if (!isSuperAdmin) {
    if (ctx.profile.platform_role === "student") {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }
    const allowed = await canOperate(ctx, exam.organization_id, "exams.edit", "examinations");
    if (!allowed) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const [{ data: orgRow }, { data: quiz }, { data: tplRow }, identity, rows] = await Promise.all([
    admin.from("organizations").select("name, logo_url").eq("id", exam.organization_id).maybeSingle(),
    admin.from("quizzes").select("id, settings").eq("id", exam.quiz_id).maybeSingle(),
    typeof ((exam.settings as Record<string, unknown> | null) ?? {}).exam_paper_template_id === "string"
      ? admin.from("exam_paper_templates").select("*").eq("id", ((exam.settings as Record<string, unknown>).exam_paper_template_id as string)).maybeSingle()
      : Promise.resolve({ data: null }),
    resolveOrganizationIdentity(exam.organization_id, undefined).catch(() => null),
    loadQuizQuestions(admin, String(exam.quiz_id), { failOnError: true }),
  ]);
  if (!quiz) return NextResponse.json({ error: "Examination paper not found." }, { status: 404 });

  const examSettings = ((exam.settings as Record<string, unknown> | null) ?? {});
  const quizSettings = ((quiz.settings as Record<string, unknown> | null) ?? {});
  const sections = parsePaperSections(examSettings.sections ?? quizSettings.sections);
  const sectionTitle = (sid: string | null) => sections.find((s) => s.id === sid)?.title ?? null;
  const ordered = [...rows].sort((a, b) => a.position - b.position);
  const header = resolveExamPaperHeader({
    organizationName: orgRow?.name ?? exam.organization_id,
    organizationLogoUrl: orgRow?.logo_url ?? null,
    identity,
    examTitle: exam.title,
    examInstructions: exam.instructions ?? null,
    examDurationMinutes: exam.duration_minutes ?? null,
    examSettings,
    quizSettings,
    template: parseExamPaperTemplate(tplRow),
    totalMarks: ordered.reduce((s, r) => s + Number(r.points ?? r.questions?.points ?? 0), 0),
  });
  const questions: CorrigeQuestion[] = ordered.map((row, i) => {
    const reveal = answerReveal(row as SessionQuestionRow);
    const prompt = richNodeToText(row.questions?.prompt_doc ?? null) || row.questions?.prompt || "";
    const explanation = richNodeToText(row.questions?.explanation_doc ?? null) || row.questions?.explanation || null;
    const meta = (row.questions?.config as Record<string, unknown> | null) ?? {};
    return {
      number: i + 1,
      points: Number(row.points ?? row.questions?.points ?? 0),
      prompt: prompt.slice(0, 1200),
      sectionTitle: sectionTitle(typeof meta.paper_section === "string" ? meta.paper_section : null),
      summary: (reveal.summary ?? []).slice(0, 20),
      explanation: explanation ? explanation.slice(0, 2000) : null,
      rubric: null,
    };
  });

  const pdf = await renderCorrigePdf({ header, sections, questions, instructions: header.instructions, organizationFooter: header.footer });
  const filename = `${exam.title.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 60)}_Mark_Scheme.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
