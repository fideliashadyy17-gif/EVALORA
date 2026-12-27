import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { createAdminClient } from "@/lib/supabase/server";
import { answerReveal, loadQuizQuestions, type SessionQuestionRow } from "@/lib/live";
import { preparePrintableQuestions } from "@/lib/printablePaper";
import { parseExamPaperTemplate, parsePaperSections, resolveExamPaperHeader } from "@/lib/examPaper";
import { renderExamPaperPdf, buildExamPaperFilename } from "@/lib/examPaperPdf";
import { renderCorrigePdf, type CorrigeQuestion } from "@/lib/corrigePdf";
import { richNodeToText } from "@/lib/candidatePaper";
import { resolveOrganizationIdentity } from "@/lib/orgIdentity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Staff-only PDF export of a quiz / question paper: subject or mark scheme. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
  const mode = new URL(request.url).searchParams.get("mode") === "corrige" ? "corrige" : "paper";
  const ctx = await getSessionContext();
  if (!ctx || ctx.profile.status !== "active") return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const admin = createAdminClient();
  const { data: quiz } = await admin.from("quizzes").select("*").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!quiz) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
  if (ctx.profile.platform_role !== "super_admin") {
    if (ctx.profile.platform_role === "student") return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    const allowed = await canOperate(ctx, quiz.organization_id, "quizzes.view", "quizzes");
    if (!allowed) return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const settings = ((quiz.settings as Record<string, unknown> | null) ?? {});
  const [{ data: orgRow }, { data: tplRow }, identity, rows] = await Promise.all([
    admin.from("organizations").select("name, logo_url").eq("id", quiz.organization_id).maybeSingle(),
    typeof settings.exam_paper_template_id === "string"
      ? admin.from("exam_paper_templates").select("*").eq("id", settings.exam_paper_template_id).maybeSingle()
      : Promise.resolve({ data: null }),
    resolveOrganizationIdentity(quiz.organization_id, undefined).catch(() => null),
    loadQuizQuestions(admin, id, { failOnError: true }),
  ]);
  if (!rows.length) return NextResponse.json({ error: "This quiz has no questions to print." }, { status: 400 });
  const sections = parsePaperSections(settings.sections);
  const header = resolveExamPaperHeader({
    organizationName: orgRow?.name ?? quiz.organization_id,
    organizationLogoUrl: orgRow?.logo_url ?? null,
    identity,
    examTitle: quiz.title,
    examInstructions: typeof settings.instructions === "string" ? settings.instructions : null,
    examDurationMinutes: null,
    examSettings: null,
    quizSettings: settings,
    template: parseExamPaperTemplate(tplRow),
    totalMarks: rows.reduce((s, r) => s + Number(r.points ?? r.questions?.points ?? 0), 0),
  });

  let pdf: Uint8Array;
  let filename: string;
  if (mode === "corrige") {
    const sectionTitle = (sid: string | null) => sections.find((s) => s.id === sid)?.title ?? null;
    const questions: CorrigeQuestion[] = [...rows].sort((a, b) => a.position - b.position).map((row, i) => {
      const reveal = answerReveal(row as SessionQuestionRow);
      const cfg = ((row.questions?.config ?? {}) as Record<string, unknown>);
      return {
        number: i + 1,
        points: Number(row.points ?? row.questions?.points ?? 0),
        prompt: (richNodeToText(row.questions?.prompt_doc ?? null) || row.questions?.prompt || "").slice(0, 1200),
        sectionTitle: sectionTitle(typeof cfg.paper_section === "string" ? cfg.paper_section : null),
        summary: (reveal.summary ?? []).slice(0, 20),
        explanation: (richNodeToText(row.questions?.explanation_doc ?? null) || row.questions?.explanation || null)?.slice(0, 2000) ?? null,
        rubric: null,
      };
    });
    pdf = await renderCorrigePdf({ header, sections, questions, instructions: header.instructions, organizationFooter: header.footer });
    filename = `${quiz.title.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 60)}_Mark_Scheme.pdf`;
  } else {
    const questions = preparePrintableQuestions(rows, quiz.organization_id);
    pdf = await renderExamPaperPdf({ header, sections, questions, organizationFooter: header.footer });
    filename = buildExamPaperFilename({ examTitle: quiz.title, subject: header.subject, gradeLabel: header.gradeLabel });
  }
  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
