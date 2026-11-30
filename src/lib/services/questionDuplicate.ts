import "server-only";

/**
 * Question duplication for the Question Bank.
 *
 * Implemented on top of `saveQuestionForActor` so a duplicate is subject to
 * exactly the same rules as any authored question: questions.create
 * permission, the plan's question allowance, organization-scoped references
 * and option handling. A copy starts as a draft even when the source was
 * published — publishing is a deliberate act that re-runs the gate.
 *
 * The legacy `config.paper_section` hint is deliberately stripped: it pins a
 * question to a paper section globally, and a copy belongs to no paper until
 * a teacher places it.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { saveQuestionForActor, type QuestionPayload } from "./questionAuthoring";

export interface DuplicateActor {
  ctx: Parameters<typeof saveQuestionForActor>[1]["ctx"];
  organizationId: string;
  supabase: SupabaseClient;
}

export type DuplicateResult = { ok: true; id: string } | { error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function duplicateQuestionForActor(rawId: string, actor: DuplicateActor): Promise<DuplicateResult> {
  const { ctx, organizationId: orgId, supabase } = actor;
  if (!UUID.test(rawId)) return { error: "That question could not be loaded." };

  const { data: source, error } = await supabase
    .from("questions")
    .select("*, question_options(label, is_correct, position, content_doc)")
    .eq("id", rawId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (error || !source) return { error: "That question could not be loaded." };

  const row = source as Record<string, unknown>;
  const options = Array.isArray(row.question_options)
    ? [...(row.question_options as { label: string; is_correct: boolean; position: number | null; content_doc: unknown }[])]
        .sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0))
        .map((o) => ({ label: String(o.label ?? ""), is_correct: Boolean(o.is_correct), content_doc: o.content_doc ?? null }))
    : [];

  const config = { ...((row.config ?? {}) as Record<string, unknown>) };
  delete config.paper_section;

  const difficulty = typeof row.difficulty === "string" ? row.difficulty : "medium";

  const payload: QuestionPayload = {
    type: row.type as QuestionPayload["type"],
    prompt: String(row.prompt ?? ""),
    prompt_doc: row.prompt_doc ?? null,
    explanation: typeof row.explanation === "string" ? row.explanation : undefined,
    explanation_doc: row.explanation_doc ?? null,
    points: Number(row.points) || 0,
    difficulty: (["easy", "medium", "hard", "competition"].includes(difficulty) ? difficulty : "medium") as QuestionPayload["difficulty"],
    topic: typeof row.topic === "string" ? row.topic : undefined,
    status: "draft",
    category_id: (row.category_id as string | null) ?? null,
    class_id: (row.class_id as string | null) ?? null,
    subject_id: (row.subject_id as string | null) ?? null,
    curriculum: (row.curriculum as string | null) ?? null,
    curriculum_course: (row.curriculum_course as string | null) ?? null,
    subtopic: (row.subtopic as string | null) ?? null,
    source_reference: (row.source_reference as string | null) ?? null,
    source_url: (row.source_url as string | null) ?? null,
    config,
    options,
    creation_method: "manual",
  };

  const result = await saveQuestionForActor(payload, { ctx, organizationId: orgId, supabase });
  if ("error" in result) return { error: result.error };
  return { ok: true, id: result.id };
}
