import "server-only";

import { activeOrg, requireSuperAdmin, requireUser, type SessionContext } from "./auth";
import { canOperateMany } from "./operationalAccess";
import { getCapabilities } from "./capabilities";
import { answerReveal, loadQuizQuestions, publicQuestion, type SessionQuestionRow } from "./live";
import {
  formatDuration,
  parseExamPaperTemplate,
  parsePaperSections,
  resolveExamPaperHeader,
} from "./examPaper";
import { createAdminClient, createClient } from "./supabase/server";
import { moduleEnabled } from "./modules";
import { resolveExamCalculator } from "./calculatorPolicy";
import { resolveOrganizationIdentity } from "./orgIdentity";
import type { RichDoc } from "./content";
import type { PublicQuestion } from "@/components/QuestionRunner";

export type ExamPreviewScope = "dashboard" | "admin";

export interface ExamPreviewAnswer {
  reveal: ReturnType<typeof answerReveal>;
  explanation: string | null;
  explanation_doc: RichDoc | null;
  rubric: { title: string; criteria: { code: string | null; label: string; maxMarks: number }[] } | null;
}

export interface ExamPreviewQuestion {
  number: number;
  question_id: string;
  quiz_question_id: string;
  position: number;
  view: PublicQuestion;
  answer: ExamPreviewAnswer;
}

export interface ExamPreviewData {
  scope: ExamPreviewScope;
  exam_id: string;
  quiz_id: string;
  organization_id: string;
  organization_name: string;
  title: string;
  status: string | null;
  duration_minutes: number;
  duration_label: string;
  starts_at: string | null;
  ends_at: string | null;
  access_code: string | null;
  instructions: string | null;
  header: ReturnType<typeof resolveExamPaperHeader>;
  sections: ReturnType<typeof parsePaperSections>;
  questions: ExamPreviewQuestion[];
  total_marks: number;
  attempt_count: number;
  in_progress_attempts: number;
  linked_exam_in_progress: boolean;
  linked_exam_past: boolean;
  calculator_kind: "none" | "basic" | "scientific" | "graphing";
  calculator_angle_mode: "deg" | "rad";
  lockdown_enabled: boolean;
  proctoring_enabled: boolean;
  require_screen_share: boolean;
  eligible_classes: { id: string; name: string }[];
  all_classes: { id: string; name: string }[];
  permissions: {
    canEdit: boolean;
    canManageProctoring: boolean;
    canDuplicate: boolean;
    canPublish: boolean;
    canSchedule: boolean;
    canPrint: boolean;
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Authorization {
  ctx: SessionContext;
  scope: ExamPreviewScope;
  organizationId: string;
  canEdit: boolean;
}

async function authorizeExamPreview(examId: string, scope: ExamPreviewScope): Promise<Authorization | null> {
  if (!UUID_RE.test(examId)) return null;
  const admin = createAdminClient();
  const { data: exam } = await admin
    .from("exams")
    .select("id, organization_id, deleted_at, settings")
    .eq("id", examId)
    .maybeSingle();
  if (!exam || exam.deleted_at || ((exam.settings as Record<string, unknown> | null) ?? {}).archived === true) return null;
  const organizationId = String(exam.organization_id);

  if (scope === "admin") {
    const ctx = await requireSuperAdmin();
    if (ctx.profile.status !== "active") return null;
    return { ctx, scope, organizationId, canEdit: true };
  }

  const ctx = await requireUser();
  // Learners can never reach any examination preview.
  if (ctx.profile.platform_role === "student" || ctx.profile.status !== "active") return null;
  const org = activeOrg(ctx);
  if (!org || org.id !== organizationId) return null;
  const perms = await canOperateMany(ctx, org.id, {
    canEdit: { permission: "exams.edit", module: "examinations" },
    canView: { permission: "exams.view", module: "examinations" },
  });
  if (!perms.canEdit && !perms.canView) return null;
  return { ctx, scope, organizationId, canEdit: perms.canEdit };
}

/**
 * Read-only candidate-exact examination preview shared by the organization
 * dashboard and the Super Admin console. Works for drafts, scheduled, open,
 * paused, closed and competition-linked examinations. Never creates an
 * attempt, a session or a result.
 */
export async function loadExamPreview(examId: string, scope: ExamPreviewScope): Promise<ExamPreviewData | null> {
  const auth = await authorizeExamPreview(examId, scope);
  if (!auth) return null;
  const admin = createAdminClient();

  const [{ data: exam }, { data: orgRow }, identity] = await Promise.all([
    admin
      .from("exams")
      .select(
        "id, organization_id, quiz_id, title, status, duration_minutes, access_code, starts_at, ends_at, instructions, settings",
      )
      .eq("id", examId)
      .maybeSingle(),
    admin.from("organizations").select("name, logo_url").eq("id", auth.organizationId).maybeSingle(),
    resolveOrganizationIdentity(auth.organizationId, undefined).catch(() => null),
  ]);
  if (!exam || !exam.quiz_id) return null;

  const examSettings = ((exam.settings as Record<string, unknown> | null) ?? {});
  const supabase = await createClient();
  const caps = await getCapabilities(supabase, auth.ctx, auth.organizationId);
  const perms = await canOperateMany(auth.ctx, auth.organizationId, {
    canEdit: { permission: "exams.edit", module: "examinations" },
    canManageProctoring: { permission: "proctoring.manage", module: "proctoring" },
    canDuplicate: { permission: "examinations.create", module: "examinations" },
  });

  const [
    { data: quiz },
    { data: tplRow },
    { data: classes },
    { data: linkRows },
    { count: attemptCount, data: sampleAttempts },
    rows,
  ] = await Promise.all([
    admin.from("quizzes").select("id, title, settings").eq("id", exam.quiz_id).maybeSingle(),
    typeof examSettings.exam_paper_template_id === "string" && examSettings.exam_paper_template_id
      ? admin.from("exam_paper_templates").select("*").eq("id", examSettings.exam_paper_template_id).maybeSingle()
      : Promise.resolve({ data: null }),
    admin.from("classes").select("id, name").eq("organization_id", auth.organizationId).order("name"),
    admin
      .from("exam_rubric_links")
      .select("id, rubric_id, question_id, grading_rubrics(title, total_marks)")
      .eq("exam_id", examId),
    admin
      .from("exam_attempts")
      .select("id, status", { count: "exact" })
      .eq("exam_id", examId)
      .limit(100),
    loadQuizQuestions(admin, String(exam.quiz_id), { failOnError: true }),
  ]);
  if (!quiz) return null;

  const quizSettings = ((quiz.settings as Record<string, unknown> | null) ?? {});
  const header = resolveExamPaperHeader({
    organizationName: (orgRow?.name as string | null) ?? auth.organizationId,
    organizationLogoUrl: (orgRow?.logo_url as string | null) ?? null,
    identity,
    examTitle: exam.title,
    examInstructions: exam.instructions ?? null,
    examDurationMinutes: exam.duration_minutes ?? null,
    examSettings,
    quizSettings,
    template: parseExamPaperTemplate(tplRow),
    totalMarks: rows.reduce((s, r) => s + Number(r.points ?? r.questions?.points ?? 0), 0),
  });
  const sections = parsePaperSections(examSettings.sections ?? quizSettings.sections);

  // Mark scheme: rubric criteria per question, when linked.
  const links = (linkRows ?? []) as unknown as {
    id: string;
    rubric_id: string;
    question_id: string;
    grading_rubrics: { title: string; total_marks: number } | { title: string; total_marks: number }[] | null;
  }[];
  const rubricIds = [...new Set(links.map((l) => l.rubric_id))];
  const { data: criteriaRows } = rubricIds.length
    ? await admin
        .from("grading_rubric_criteria")
        .select("id, rubric_id, code, label, max_marks")
        .in("rubric_id", rubricIds)
        .order("position")
    : { data: [] as { id: string; rubric_id: string; code: string | null; label: string; max_marks: number }[] };
  const byRubric = new Map<string, { code: string | null; label: string; maxMarks: number }[]>();
  for (const row of (criteriaRows ?? []) as { rubric_id: string; code: string | null; label: string; max_marks: number }[]) {
    byRubric.set(row.rubric_id, [
      ...(byRubric.get(row.rubric_id) ?? []),
      { code: row.code, label: row.label, maxMarks: Number(row.max_marks) },
    ]);
  }
  const rubricByQuestion = new Map<string, ExamPreviewAnswer["rubric"]>();
  for (const link of links) {
    const rel = Array.isArray(link.grading_rubrics) ? link.grading_rubrics[0] : link.grading_rubrics;
    rubricByQuestion.set(link.question_id, {
      title: rel?.title ?? "Marking rubric",
      criteria: byRubric.get(link.rubric_id) ?? [],
    });
  }

  const ordered = [...rows].sort((a, b) => a.position - b.position);
  const questions: ExamPreviewQuestion[] = ordered.map((row, index) => ({
    number: index + 1,
    question_id: row.question_id,
    quiz_question_id: row.id,
    position: row.position,
    view: publicQuestion(row as SessionQuestionRow) as unknown as PublicQuestion,
    answer: {
      reveal: answerReveal(row as SessionQuestionRow),
      explanation: row.questions?.explanation ?? null,
      explanation_doc: (row.questions?.explanation_doc as RichDoc | null) ?? null,
      rubric: rubricByQuestion.get(row.question_id) ?? null,
    },
  }));

  const sample = (sampleAttempts ?? []) as { status: string }[];
  const inProgressAttempts = sample.filter((a) => ["in_progress", "started", "autosaving"].includes(a.status)).length;
  const totalAttempts = attemptCount ?? sample.length;
  const enableProctoring = auth.scope === "admin" || (perms.canEdit && caps.capabilities.proctoring);
  const canPrint =
    auth.scope === "admin" ||
    (perms.canEdit && moduleEnabled(caps.entitlement.modules, "exam_printable"));

  const eligibleIds = new Set(
    (Array.isArray(examSettings.eligible_class_ids) ? examSettings.eligible_class_ids : []).map((c) => String(c)),
  );
  const allClasses = ((classes ?? []) as { id: string; name: string }[]).map((c) => ({ id: c.id, name: c.name }));
  const duration = Number(exam.duration_minutes ?? 0);

  return {
    scope: auth.scope,
    exam_id: exam.id,
    quiz_id: String(exam.quiz_id),
    organization_id: auth.organizationId,
    organization_name: header.organizationName,
    title: exam.title,
    status: exam.status ?? null,
    duration_minutes: duration,
    duration_label: formatDuration(duration),
    starts_at: exam.starts_at ?? null,
    ends_at: exam.ends_at ?? null,
    access_code: auth.scope === "admin" ? (exam.access_code ?? null) : null,
    instructions: header.instructions,
    header,
    sections,
    questions,
    total_marks: questions.reduce((s, q) => s + q.view.points, 0),
    attempt_count: totalAttempts,
    in_progress_attempts: inProgressAttempts,
    linked_exam_in_progress: exam.status === "open" || exam.status === "paused" || inProgressAttempts > 0,
    linked_exam_past: exam.status === "closed" || totalAttempts > 0,
    calculator_kind: resolveExamCalculator(examSettings).kind,
    calculator_angle_mode: resolveExamCalculator(examSettings).angleMode,
    lockdown_enabled: Boolean(examSettings.lockdown && (examSettings.lockdown as { enabled?: boolean }).enabled),
    proctoring_enabled: Boolean(examSettings.proctoring),
    require_screen_share: Boolean(examSettings.require_screen_share),
    eligible_classes: allClasses.filter((c) => eligibleIds.has(c.id)),
    all_classes: allClasses,
    permissions: {
      canEdit: auth.canEdit,
      canManageProctoring: enableProctoring,
      canDuplicate: auth.scope === "admin" || perms.canDuplicate,
      canPublish: auth.canEdit,
      canSchedule: auth.canEdit,
      canPrint,
    },
  };
}
