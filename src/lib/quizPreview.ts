import "server-only";

import { activeOrg, requireSuperAdmin, requireUser, type SessionContext } from "./auth";
import type { RichDoc } from "./content";
import { answerReveal, publicQuestion, type PublicQuestionView, type SessionQuestionRow } from "./live";
import { canOperate } from "./operationalAccess";
import { createAdminClient } from "./supabase/server";

/**
 * Read-only, session-free quiz preview used by "View quiz" before going live.
 *
 * Security contract:
 * - Only authenticated staff with `quizzes.view` in the quiz's own organization
 *   may preview a tenant quiz (Super Admin may preview any quiz via `admin` scope).
 * - Students never have `quizzes.view` and can never reach these routes.
 * - Nothing here writes to quiz_sessions, participants, answers or results.
 * - The initial payload is built with `publicQuestion()` (candidate-safe); the
 *   answer is only resolved by `revealQuizPreviewAnswer()`, on explicit request.
 */

export type PreviewScope = "dashboard" | "admin";

export interface QuizPreviewQuestion {
  number: number;
  question_id: string;
  quiz_question_id: string;
  position: number;
  points: number;
  view: PublicQuestionView;
}

export interface QuizPreviewData {
  quiz_id: string;
  title: string;
  description: string | null;
  status: string | null;
  organization_id: string | null;
  organization_name: string | null;
  scope: PreviewScope;
  canEdit: boolean;
  phase_label: string | null;
  questions: QuizPreviewQuestion[];
}

type QuizRow = {
  id: string;
  title: string;
  description: string | null;
  status: string | null;
  organization_id: string | null;
};

type PreviewQuestionRow = {
  id: string;
  question_id: string;
  position: number;
  points: number | null;
  time_limit_seconds: number | null;
  questions: {
    id: string;
    type: string;
    prompt: string;
    prompt_doc: RichDoc | null;
    explanation: string | null;
    explanation_doc: RichDoc | null;
    points: number;
    topic?: string | null;
    difficulty?: string | null;
    config: Record<string, unknown> | null;
    question_options: {
      id: string;
      label: string;
      content_doc: RichDoc | null;
      is_correct: boolean;
      position: number;
    }[];
  } | null;
};

async function authorizePreview(
  quizId: string,
  scope: PreviewScope,
): Promise<{ ctx: SessionContext; quiz: QuizRow; canEdit: boolean } | null> {
  const ctx = scope === "admin" ? await requireSuperAdmin() : await requireUser();
  // Defense in depth: learner accounts must never see an answer key or preview.
  if (ctx.profile.platform_role === "student" || ctx.profile.status !== "active") return null;

  const admin = createAdminClient();
  const { data: quiz } = await admin
    .from("quizzes")
    .select("id, title, description, status, organization_id")
    .eq("id", quizId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!quiz) return null;

  if (scope === "admin") {
    if (ctx.profile.platform_role !== "super_admin") return null;
    return { ctx, quiz: quiz as QuizRow, canEdit: true };
  }

  const org = activeOrg(ctx);
  if (!org || org.id !== quiz.organization_id) return null;
  const [viewAllowed, editAllowed] = await Promise.all([
    canOperate(ctx, quiz.organization_id, "quizzes.view", "quizzes"),
    canOperate(ctx, quiz.organization_id, "quizzes.edit", "quizzes"),
  ]);
  if (!viewAllowed) return null;
  return { ctx, quiz: quiz as QuizRow, canEdit: editAllowed };
}

export async function loadQuizPreview(
  quizId: string,
  scope: PreviewScope,
  options: { phaseLabel?: string | null } = {},
): Promise<QuizPreviewData | null> {
  const auth = await authorizePreview(quizId, scope);
  if (!auth) return null;
  const admin = createAdminClient();

  const [{ data: qqRows }, { data: orgRow }] = await Promise.all([
    admin
      .from("quiz_questions")
      .select(
        "id, question_id, position, points, time_limit_seconds, questions(id, type, prompt, prompt_doc, explanation, explanation_doc, points, topic, difficulty, config, question_options(id, label, content_doc, is_correct, position))",
      )
      .eq("quiz_id", quizId)
      .order("position", { ascending: true }),
    auth.quiz.organization_id
      ? admin.from("organizations").select("name").eq("id", auth.quiz.organization_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const ordered = ((qqRows ?? []) as unknown as PreviewQuestionRow[])
    .filter((r) => r.questions)
    .sort((a, b) => a.position - b.position);

  const questions: QuizPreviewQuestion[] = ordered.map((row, index) => {
    const sessionRow: SessionQuestionRow = {
      id: row.id,
      question_id: row.question_id,
      position: row.position,
      points: row.points,
      time_limit_seconds: row.time_limit_seconds,
      questions: row.questions!,
    };
    return {
      number: index + 1,
      question_id: row.question_id,
      quiz_question_id: row.id,
      position: row.position,
      points: Number(row.points ?? row.questions!.points ?? 1),
      view: publicQuestion(sessionRow),
    };
  });

  return {
    quiz_id: quizId,
    title: auth.quiz.title,
    description: auth.quiz.description,
    status: auth.quiz.status,
    organization_id: auth.quiz.organization_id,
    organization_name: (orgRow as { name?: string } | null)?.name ?? null,
    scope,
    canEdit: auth.canEdit,
    phase_label: options.phaseLabel ?? null,
    questions,
  };
}

export type QuizPreviewAnswer = {
  reveal: ReturnType<typeof answerReveal>;
  explanation: string | null;
  explanation_doc: RichDoc | null;
};

/** Server action payload: resolves the answer key ONLY after re-authorization. */
export async function loadQuizPreviewAnswer(
  quizId: string,
  questionId: string,
  scope: PreviewScope,
): Promise<QuizPreviewAnswer | null> {
  const auth = await authorizePreview(quizId, scope);
  if (!auth) return null;
  const admin = createAdminClient();
  const { data: row } = await admin
    .from("quiz_questions")
    .select(
      "id, question_id, position, points, time_limit_seconds, questions(id, type, prompt, prompt_doc, explanation, explanation_doc, points, config, question_options(id, label, content_doc, is_correct, position))",
    )
    .eq("quiz_id", quizId)
    .eq("question_id", questionId)
    .maybeSingle();
  if (!row?.questions) return null;
  const sessionRow = row as unknown as SessionQuestionRow;
  return {
    reveal: answerReveal(sessionRow),
    explanation: sessionRow.questions.explanation ?? null,
    explanation_doc: sessionRow.questions.explanation_doc ?? null,
  };
}
