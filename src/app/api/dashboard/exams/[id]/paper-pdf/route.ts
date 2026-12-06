import { NextRequest, NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth";
import { extractExamVersion } from "@/lib/candidatePaper";
import { getCapabilities } from "@/lib/capabilities";
import { decideExamPaperAccess } from "@/lib/examPaperAccess";
import { buildExamPaperFilename, renderExamPaperPdf } from "@/lib/examPaperPdf";
import { parseExamPaperTemplate, parsePaperSections, resolveExamPaperHeader } from "@/lib/examPaper";
import { loadQuizQuestions } from "@/lib/live";
import { moduleEnabled } from "@/lib/modules";
import { isMypLearner } from "@/lib/mypAccess";
import { canOperate } from "@/lib/operationalAccess";
import { resolveOrganizationIdentity } from "@/lib/orgIdentity";
import { PrintablePaperError, preparePrintableQuestions } from "@/lib/printablePaper";
import { createAdminClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function errorResponse(status: number, message: string): NextResponse {
  return NextResponse.json(
    { error: message },
    {
      status,
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}

/**
 * Download the examination paper as a PDF — the same paper the printable page
 * shows, saved straight to the device with no print dialog.
 *
 * Strictly read-only, and scoped exactly like the printable page:
 *  - an active session is required (401/403, never an HTML redirect);
 *  - the Super Admin may download any organization's paper;
 *  - organization staff need a membership in the examination's own
 *    organization, `exams.edit` there, and the `exam_printable` module;
 *  - cross-tenant requests answer 404, so IDs cannot be enumerated;
 *  - the question set comes from `preparePrintableQuestions`, the candidate-safe
 *    builder the printable page uses, so no answer key can reach the file.
 * The decision itself lives in `@/lib/examPaperAccess`, so the two dashboards
 * share one rule instead of two copies of it.
 */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id: examId } = await context.params;
    if (!UUID_RE.test(examId)) {
      return errorResponse(404, "Examination not found.");
    }

    const ctx = await getSessionContext();
    if (!ctx) {
      return errorResponse(401, "Authentication required.");
    }
    if (ctx.profile.status !== "active") {
      return errorResponse(403, "Account is not active.");
    }

    const admin = createAdminClient();
    const { data: exam, error: examError } = await admin
      .from("exams")
      .select("id, organization_id, quiz_id, title, instructions, duration_minutes, settings, deleted_at")
      .eq("id", examId)
      .maybeSingle();
    if (examError || !exam) {
      return errorResponse(404, "Examination not found.");
    }

    const orgId = String(exam.organization_id);
    const isSuperAdmin = ctx.profile.platform_role === "super_admin";
    const hasMembership = ctx.memberships.some(
      (m) => m.organization_id === orgId && !isMypLearner(m.role),
    );
    const [canEditPapers, capabilities] = await Promise.all([
      isSuperAdmin || !hasMembership ? Promise.resolve(false) : canOperate(ctx, orgId, "exams.edit"),
      isSuperAdmin ? Promise.resolve(null) : getCapabilities(admin, ctx, orgId).catch(() => null),
    ]);
    const examSettings = (exam.settings ?? {}) as Record<string, unknown>;
    const access = decideExamPaperAccess({
      examOrganizationId: orgId,
      platformRole: ctx.profile.platform_role,
      profileStatus: ctx.profile.status,
      memberships: ctx.memberships.map((m) => ({ organization_id: m.organization_id, role: m.role })),
      canEditPapers,
      printableEnabled: moduleEnabled(capabilities?.entitlement.modules, "exam_printable"),
      archived: Boolean(exam.deleted_at || examSettings.archived === true),
    });
    if (!access.ok) {
      return errorResponse(access.status, access.message);
    }

    if (!exam.quiz_id) {
      return errorResponse(409, "This examination has no paper attached yet.");
    }

    const [{ data: quiz, error: quizError }, { data: orgRow }, identity] = await Promise.all([
      admin.from("quizzes").select("id, settings").eq("id", exam.quiz_id).eq("organization_id", orgId).maybeSingle(),
      admin.from("organizations").select("name, logo_url").eq("id", orgId).maybeSingle(),
      resolveOrganizationIdentity(orgId, String(orgId)).catch(() => null),
    ]);
    if (quizError || !quiz) {
      return errorResponse(409, "This examination has no paper attached yet.");
    }
    const quizSettings = ((quiz.settings as Record<string, unknown> | null) ?? {});

    const { data: tplRow } = typeof examSettings.exam_paper_template_id === "string" && examSettings.exam_paper_template_id
      ? await admin
          .from("exam_paper_templates")
          .select("*")
          .eq("id", examSettings.exam_paper_template_id)
          .eq("organization_id", orgId)
          .maybeSingle()
      : { data: null };

    // The complete paper or nothing: the count is verified before rendering, so
    // a partial download can never be mistaken for the examination.
    const [{ count, error: countError }, rows] = await Promise.all([
      admin.from("quiz_questions").select("id", { count: "exact", head: true }).eq("quiz_id", exam.quiz_id),
      loadQuizQuestions(admin, exam.quiz_id, { failOnError: true }),
    ]);
    if (countError || count === null) {
      return errorResponse(500, "The paper could not be verified. Please try again.");
    }
    if (rows.length !== count) {
      return errorResponse(409, "The complete paper could not be loaded. Open the printable page and try again.");
    }

    let questions: ReturnType<typeof preparePrintableQuestions>;
    try {
      questions = preparePrintableQuestions(rows, orgId);
    } catch (err) {
      if (err instanceof PrintablePaperError) return errorResponse(409, err.message);
      throw err;
    }

    const header = resolveExamPaperHeader({
      organizationName: (orgRow?.name as string | null) ?? String(orgId),
      organizationLogoUrl: (orgRow?.logo_url as string | null) ?? null,
      identity,
      examTitle: exam.title,
      examInstructions: exam.instructions ?? null,
      examDurationMinutes: exam.duration_minutes ?? null,
      examSettings,
      quizSettings,
      template: parseExamPaperTemplate(tplRow),
      totalMarks: null,
    });
    const version = extractExamVersion(exam.title, examSettings, quizSettings);

    const pdfBytes = await renderExamPaperPdf({
      header,
      sections: parsePaperSections(examSettings.sections ?? quizSettings.sections),
      questions,
      version,
      organizationFooter: header.footer ?? null,
    });

    const filename = buildExamPaperFilename({
      examTitle: exam.title,
      subject: header.subject,
      gradeLabel: header.gradeLabel,
      version,
    });
    const safeAscii = filename.replace(/["\\\r\n]/g, "_");
    const encoded = encodeURIComponent(safeAscii);

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeAscii}"; filename*=UTF-8''${encoded}`,
        "Content-Length": String(pdfBytes.byteLength),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (err) {
    console.error(
      "[api/dashboard/exams/paper-pdf] generation error",
      err instanceof Error ? err.message : "unknown",
    );
    return errorResponse(500, "Could not generate the examination paper PDF right now. Please try again.");
  }
}
