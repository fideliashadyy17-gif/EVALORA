import "server-only";

/**
 * Question Paper Builder — "View paper" loader for both dashboards.
 *
 * The preview renders the exact candidate-safe paper that the site's own print
 * and candidate engines produce (`resolveExamPaperHeader`,
 * `parsePaperSections`, `preparePrintableQuestions`), plus staff-only answer
 * material that is gated by authorization. Opening this page NEVER creates an
 * attempt, a session or a result, and students can never reach it.
 */
import { activeOrg, requireSuperAdmin, requireUser, type SessionContext } from "./auth";
import { canOperate } from "./operationalAccess";
import { getCapabilities } from "./capabilities";
import { moduleEnabled } from "./modules";
import { createAdminClient, createClient } from "./supabase/server";
import { answerReveal, loadQuizQuestions, type SessionQuestionRow } from "./live";
import { preparePrintableQuestions, type PrintableQuestion } from "./printablePaper";
import {
  parseExamPaperTemplate, parsePaperSections, resolveExamPaperHeader,
  type ExamPaperHeader, type ExamPaperSection,
} from "./examPaper";
import { resolveOrganizationIdentity } from "./orgIdentity";
import type { RichDoc } from "./content";

export type PaperViewScope = "dashboard" | "admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PaperViewEditable {
  type: string;
  prompt: string;
  prompt_doc: RichDoc | null;
  explanation: string | null;
  explanation_doc: RichDoc | null;
  points: number;
  difficulty: string;
  topic: string | null;
  status: string;
  config: Record<string, unknown>;
  media_url: string | null;
  media_type: string | null;
  options: { id: string; label: string; is_correct: boolean; content_doc: RichDoc | null; position: number }[];
}

export interface PaperViewQuestion {
  quiz_question_id: string;
  question_id: string;
  position: number;
  section_id: string | null;
  points: number;
  /** Candidate-safe rendering payload (diagrams, formulas, images, options, answer space). */
  candidate: PrintableQuestion;
  /** Staff-only marking information. */
  reveal: {
    summary: string[];
    accepted_answers: string[];
    numeric_answer: number | null;
    tolerance: number | null;
    correct_order: string[];
    matching_pairs: { left: string; right: string }[];
    correct_option_ids: string[];
  };
  explanation: string | null;
  explanation_doc: RichDoc | null;
  editable: PaperViewEditable;
  usages: { other_papers: number; linked_exams: number; dedicated_clone: boolean };
}

export interface PaperViewBankQuestion {
  id: string;
  prompt: string;
  prompt_doc: RichDoc | null;
  type: string;
  points: number;
  status: string;
  topic: string | null;
  options: { id: string; label: string; is_correct: boolean; content_doc: RichDoc | null; position: number }[];
  config: Record<string, unknown>;
}

export interface PaperViewLinkedExam {
  id: string;
  title: string;
  status: string | null;
  has_attempts: boolean;
  in_progress: boolean;
  already_passed: boolean;
}

export interface PaperViewData {
  paper_id: string;
  title: string;
  description: string | null;
  status: string | null;
  organization_id: string;
  organization_name: string;
  scope: PaperViewScope;
  header: ExamPaperHeader;
  sections: ExamPaperSection[];
  questions: PaperViewQuestion[];
  bank: PaperViewBankQuestion[];
  linked_exams: PaperViewLinkedExam[];
  permissions: {
    canView: boolean;
    canEdit: boolean;
    canPrint: boolean;
    canDuplicate: boolean;
    canRevealAnswers: boolean;
  };
  export_base: string;
}

export interface PaperViewAuth {
  ctx: SessionContext;
  scope: PaperViewScope;
  organizationId: string;
  supabase: Awaited<ReturnType<typeof createClient>>;
  admin: ReturnType<typeof createAdminClient>;
  quiz: {
    id: string; title: string; description: string | null; status: string | null;
    organization_id: string; settings: Record<string, unknown> | null;
  };
  permissions: PaperViewData["permissions"];
}

export async function authorizePaperView(paperId: string, scope: PaperViewScope): Promise<PaperViewAuth | null> {
  if (!UUID_RE.test(paperId)) return null;
  const admin = createAdminClient();
  const { data: quiz } = await admin.from("quizzes")
    .select("id, title, description, status, organization_id, settings")
    .eq("id", paperId).is("deleted_at", null).maybeSingle();
  if (!quiz) return null;
  const orgId = String(quiz.organization_id);

  if (scope === "admin") {
    const ctx = await requireSuperAdmin();
    if (ctx.profile.status !== "active") return null;
    return {
      ctx, scope, organizationId: orgId, quiz: quiz as PaperViewAuth["quiz"],
      supabase: admin, admin,
      permissions: { canView: true, canEdit: true, canPrint: true, canDuplicate: true, canRevealAnswers: true },
    };
  }

  const ctx = await requireUser();
  if (ctx.profile.platform_role === "student" || ctx.profile.status !== "active") return null;
  const org = activeOrg(ctx);
  if (!org || org.id !== orgId) return null;
  const supabase = await createClient();
  const [canView, canEdit, canCreate, caps] = await Promise.all([
    canOperate(ctx, orgId, "quizzes.view", "quizzes"),
    canOperate(ctx, orgId, "quizzes.edit", "quizzes"),
    canOperate(ctx, orgId, "quizzes.create", "quizzes"),
    getCapabilities(supabase, ctx, orgId),
  ]);
  if (!canView && !canEdit) return null;
  return {
    ctx, scope, organizationId: orgId, quiz: quiz as PaperViewAuth["quiz"],
    supabase, admin,
    permissions: {
      canView: true,
      canEdit,
      canPrint: canEdit && moduleEnabled(caps.entitlement.modules, "exam_printable"),
      canDuplicate: canCreate,
      canRevealAnswers: canEdit,
    },
  };
}

function editableFromRow(row: SessionQuestionRow): PaperViewEditable {
  const q = row.questions;
  const cfg = (q.config ?? {}) as Record<string, unknown>;
  return {
    type: q.type,
    prompt: q.prompt ?? "",
    prompt_doc: (q.prompt_doc ?? null) as RichDoc | null,
    explanation: q.explanation ?? null,
    explanation_doc: (q.explanation_doc ?? null) as RichDoc | null,
    points: Number(row.points ?? q.points ?? 0),
    difficulty: q.difficulty ?? "medium",
    topic: q.topic ?? null,
    status: (q as { status?: string }).status ?? "published",
    config: cfg,
    media_url: typeof cfg.media_url === "string" ? cfg.media_url : null,
    media_type: typeof cfg.media_type === "string" ? cfg.media_type : null,
    options: (q.question_options ?? []).map((o) => ({
      id: o.id,
      label: o.label,
      is_correct: Boolean(o.is_correct),
      content_doc: (o.content_doc ?? null) as RichDoc | null,
      position: Number(o.position ?? 0),
    })).sort((a, b) => a.position - b.position),
  };
}

const MCQ_TYPES = new Set(["single_choice", "multiple_select", "true_false"]);

/** Fallback section for questions whose bank config has no paper_section. */
function resolveSectionId(cfgSection: string | null, type: string, sections: ExamPaperSection[]): string | null {
  if (cfgSection && sections.some((s) => s.id === cfgSection)) return cfgSection;
  if (!sections.length) return null;
  return MCQ_TYPES.has(type) ? sections[0].id : (sections[1]?.id ?? sections[0].id);
}

export async function loadPaperView(paperId: string, scope: PaperViewScope): Promise<PaperViewData | null> {
  const auth = await authorizePaperView(paperId, scope);
  if (!auth) return null;
  const { supabase, admin, quiz } = auth;
  const settings = quiz.settings ?? {};
  const questionIds: string[] = [];

  const [{ data: orgRow }, identity, rows, { data: tplRow }, { data: linkedExamRows }] = await Promise.all([
    admin.from("organizations").select("name, logo_url").eq("id", auth.organizationId).maybeSingle(),
    resolveOrganizationIdentity(auth.organizationId, undefined).catch(() => null),
    loadQuizQuestions(supabase, paperId, { failOnError: true }).catch(() => [] as SessionQuestionRow[]),
    typeof settings.exam_paper_template_id === "string"
      ? supabase.from("exam_paper_templates").select("*").eq("id", settings.exam_paper_template_id).maybeSingle()
      : Promise.resolve({ data: null }),
    admin.from("exams").select("id, title, status, start_at, end_at").eq("quiz_id", paperId),
  ]);

  const sorted = [...rows].sort((a, b) => Number(a.position) - Number(b.position));
  for (const r of sorted) questionIds.push(String(r.question_id));

  let candidates: PrintableQuestion[] = [];
  try {
    candidates = preparePrintableQuestions(sorted, auth.organizationId);
  } catch {
    // A paper with unsupported question media is still viewable for editing:
    // fall back to a candidate-safe prompt-only projection rather than 404.
    candidates = sorted.map((row) => ({
      quiz_question_id: row.id,
      question_id: row.question_id,
      type: row.questions.type,
      prompt: row.questions.prompt,
      prompt_doc: row.questions.prompt_doc ?? null,
      points: Number(row.points ?? row.questions.points ?? 0),
      media_url: null,
      media_type: null,
      options: [],
    })) as unknown as PrintableQuestion[];
  }

  // Usage map: how many OTHER papers use this exact bank question, and how many
  // linked examinations reference those other papers. Drives the "only this
  // paper by default / update everywhere" confirmation.
  const [{ data: usageRows }, { data: bankRows }] = await Promise.all([
    questionIds.length
      ? admin.from("quiz_questions").select("question_id, quiz_id").in("question_id", questionIds)
      : Promise.resolve({ data: [] as { question_id: string; quiz_id: string }[] }),
    auth.permissions.canEdit
      ? supabase.from("questions").select("id, prompt, prompt_doc, type, points, status, topic, config, question_options(id, label, is_correct, content_doc, position)")
          .eq("organization_id", auth.organizationId)
          .eq("status", "published")
          .order("created_at", { ascending: false }).limit(300)
      : Promise.resolve({ data: [] as { id: string; prompt: string; prompt_doc: RichDoc | null; type: string; points: number; status: string; topic: string | null; config: Record<string, unknown> | null; question_options: { id: string; label: string; is_correct: boolean; content_doc: RichDoc | null; position: number }[] }[] }),
  ]);

  const usages = new Map<string, Set<string>>();
  for (const u of (usageRows ?? []) as { question_id: string; quiz_id: string }[]) {
    if (u.quiz_id === paperId) continue;
    const set = usages.get(u.question_id) ?? new Set<string>();
    set.add(u.quiz_id);
    usages.set(u.question_id, set);
  }
  const otherPaperIds = [...new Set([...(usages.values())].flatMap((s) => [...s]))];
  const { data: otherExamRows } = otherPaperIds.length
    ? await admin.from("exams").select("quiz_id").in("quiz_id", otherPaperIds)
    : { data: [] as { quiz_id: string }[] };
  const examPapers = new Set((otherExamRows ?? []).map((e) => e.quiz_id));
  const examPaperCountByQuestion = new Map<string, number>();
  for (const [qid, quizIds] of usages) {
    let n = 0;
    for (const pid of quizIds) if (examPapers.has(pid)) n += 1;
    examPaperCountByQuestion.set(qid, n);
  }

  const linkedExams: PaperViewLinkedExam[] = [];
  for (const ex of (linkedExamRows ?? []) as { id: string; title: string; status: string | null; start_at: string | null; end_at: string | null }[]) {
    const { count } = await admin.from("exam_attempts").select("id", { count: "exact", head: true }).eq("exam_id", ex.id);
    const attempts = Number(count ?? 0);
    const end = ex.end_at ? new Date(ex.end_at).getTime() : null;
    linkedExams.push({
      id: ex.id,
      title: ex.title,
      status: ex.status,
      has_attempts: attempts > 0,
      in_progress: ex.status === "published" || (ex.status !== "archived" && (end === null || end > Date.now())),
      already_passed: attempts > 0 || (end !== null && end <= Date.now()),
    });
  }

  const totalMarks = candidates.reduce((s, q) => s + Number(q.points ?? 0), 0);
  const header = resolveExamPaperHeader({
    organizationName: (orgRow?.name as string | null) ?? auth.organizationId,
    organizationLogoUrl: (orgRow?.logo_url as string | null) ?? null,
    identity,
    examTitle: quiz.title,
    examInstructions: typeof settings.instructions === "string" ? settings.instructions : null,
    examDurationMinutes: null,
    examSettings: null,
    quizSettings: settings,
    template: parseExamPaperTemplate(tplRow),
    totalMarks,
  });
  const sections = parsePaperSections(settings.sections);
  const questions: PaperViewQuestion[] = sorted.map((row, i) => {
    const reveal = answerReveal(row);
    const cfg = ((row.questions.config ?? {}) as Record<string, unknown>);
    return {
      quiz_question_id: String(row.id),
      question_id: String(row.question_id),
      position: Number(row.position ?? i),
      section_id: resolveSectionId(typeof cfg.paper_section === "string" ? cfg.paper_section : null, sorted[i].questions.type, sections),
      points: Number(row.points ?? row.questions.points ?? 0),
      candidate: candidates[i],
      reveal: {
        summary: reveal.summary ?? [],
        accepted_answers: reveal.accepted_answers ?? [],
        numeric_answer: reveal.numeric_answer ?? null,
        tolerance: reveal.tolerance ?? null,
        correct_order: reveal.correct_order ?? [],
        matching_pairs: reveal.matching_pairs ?? [],
        correct_option_ids: reveal.correct_option_ids ?? [],
      },
      explanation: row.questions.explanation ?? null,
      explanation_doc: (row.questions.explanation_doc ?? null) as RichDoc | null,
      editable: editableFromRow(row),
      usages: {
        other_papers: usages.get(String(row.question_id))?.size ?? 0,
        linked_exams: examPaperCountByQuestion.get(String(row.question_id)) ?? 0,
        dedicated_clone: cfg.paper_clone_of !== undefined && (usages.get(String(row.question_id))?.size ?? 0) === 0,
      },
    };
  });

  const bank: PaperViewBankQuestion[] = ((bankRows ?? []) as unknown as {
    id: string; prompt: string; prompt_doc: RichDoc | null; type: string; points: number | string;
    status: string; topic: string | null; config: Record<string, unknown> | null;
    question_options: { id: string; label: string; is_correct: boolean; content_doc: RichDoc | null; position: number }[] | null;
  }[]).map((b) => ({
    id: b.id,
    prompt: b.prompt,
    prompt_doc: b.prompt_doc ?? null,
    type: b.type,
    points: Number(b.points ?? 0),
    status: b.status,
    topic: b.topic ?? null,
    config: (b.config ?? {}) as Record<string, unknown>,
    options: (b.question_options ?? []).sort((x, y) => x.position - y.position),
  }));

  return {
    paper_id: paperId,
    title: quiz.title,
    description: quiz.description ?? null,
    status: quiz.status ?? null,
    organization_id: auth.organizationId,
    organization_name: header.organizationName,
    scope,
    header,
    sections,
    questions,
    bank,
    linked_exams: linkedExams,
    permissions: auth.permissions,
    export_base: `/api/staff/papers/${paperId}/export`,
  };
}
