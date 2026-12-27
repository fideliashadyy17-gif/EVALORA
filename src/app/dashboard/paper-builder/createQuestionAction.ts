"use server";

import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { saveQuestionForActor } from "@/lib/services/questionAuthoring";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { uuidSchema } from "@/lib/ids";

const InPaperOption = z.object({
  label: z.string().min(1),
  is_correct: z.boolean(),
  content_doc: z.unknown().optional().nullable(),
});

const InPaperQuestion = z.object({
  requestId: uuidSchema,
  status: z.enum(["draft", "published"]),
  type: z.enum([
    "single_choice", "multiple_select", "true_false", "short_answer",
    "numeric", "ordering", "matching", "dragdrop", "math_workspace", "poll", "open_ended", "assess_parts", "slide",
  ]),
  subjectId: uuidSchema.nullable().optional(),
  classId: uuidSchema.nullable().optional(),
  chapter: z.string().max(160).optional(),
  difficulty: z.enum(["easy", "medium", "hard", "competition"]).default("medium"),
  language: z.enum(["en", "fr", "es", "pt"]).nullable().optional(),
  prompt: z.string().min(1).max(20000),
  prompt_doc: z.unknown().optional().nullable(),
  explanation: z.string().max(20000).optional(),
  explanation_doc: z.unknown().optional().nullable(),
  points: z.number().min(0).max(1000).default(1),
  options: z.array(InPaperOption).max(12).default([]),
  numericAnswer: z.number().optional(),
  tolerance: z.number().optional(),
  acceptedAnswers: z.array(z.string().max(400)).max(20).optional(),
});

export type CreateQuestionInPaperInput = z.infer<typeof InPaperQuestion>;
export type CreateQuestionInPaperResult =
  | { ok: true; id: string; status: "draft" | "published"; alreadyExists?: boolean }
  | { error: string };

/**
 * Create a question from the Question Paper Builder page without leaving it.
 * Uses the exact same authoring service as the Question Bank (same permissions,
 * plan limit, publish validation, org-scoped references and option insertion).
 * `requestId` makes a double click idempotent — no duplicate question is created.
 */
export async function createQuestionForPaper(raw: CreateQuestionInPaperInput): Promise<CreateQuestionInPaperResult> {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) return { error: "You don't have permission to create questions." };

  const parsed = InPaperQuestion.safeParse(raw);
  if (!parsed.success) return { error: "Please check the form — some fields are invalid." };
  const q = parsed.data;

  if (!(await canOperate(ctx, org.id, "questions.create", "question_bank"))) {
    return { error: "You don't have permission to create questions." };
  }
  if (q.status === "published" && !(await canOperate(ctx, org.id, "questions.publish", "question_bank"))) {
    return { error: "You don't have permission to publish questions. Save it as a draft instead." };
  }

  const supabase = await createClient();
  // Idempotency: a repeated request with the same id returns the original
  // question instead of inserting a duplicate.
  const { data: existing } = await supabase
    .from("questions")
    .select("id, status")
    .eq("organization_id", org.id)
    .eq("created_by", ctx.user.id)
    .eq("config->>in_paper_request_id", q.requestId)
    .maybeSingle();
  if (existing) return { ok: true, id: existing.id, status: q.status, alreadyExists: true };

  const config: Record<string, unknown> = { in_paper_request_id: q.requestId };
  if (q.numericAnswer !== undefined) config.numeric_answer = q.numericAnswer;
  if (q.tolerance !== undefined) config.tolerance = q.tolerance;
  if (q.acceptedAnswers?.length) config.accepted_answers = q.acceptedAnswers;

  const result = await saveQuestionForActor(
    {
      type: q.type,
      status: q.status,
      subject_id: q.subjectId ?? null,
      class_id: q.classId ?? null,
      topic: q.chapter?.trim() || null,
      difficulty: q.difficulty,
      language: q.language ?? null,
      prompt: q.prompt.trim(),
      prompt_doc: q.prompt_doc ?? null,
      explanation: q.explanation || undefined,
      explanation_doc: q.explanation_doc ?? null,
      points: q.points,
      config,
      options: q.options.map((o) => ({ label: o.label.trim(), is_correct: o.is_correct, content_doc: o.content_doc ?? null })),
    },
    { ctx, organizationId: org.id, supabase },
  );
  if ("error" in result) return { error: result.error };

  revalidatePath("/dashboard/questions");
  revalidatePath("/admin/questions");
  revalidatePath("/dashboard/paper-builder");
  return { ok: true, id: result.id, status: q.status };
}
