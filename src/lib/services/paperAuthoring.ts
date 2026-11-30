import "server-only";

/**
 * Shared paper (quiz) authoring service.
 *
 * Extracted from `saveQuiz` unchanged, so the Paper Builder, the native AI
 * assistant and external agents all write papers through one implementation.
 * The subtle invariants are preserved deliberately:
 *
 *   - unrelated `settings` keys survive an edit (criterion totals, source…),
 *   - every write of one save (quiz row, membership, assessment mappings,
 *     section assignments) lands in ONE `save_paper_txn` transaction — the
 *     paper is fully saved or not at all,
 *   - unchanged membership/mapping is not rewritten, so saving settings on an
 *     attempt-locked paper still works,
 *   - changed assessment mappings are validated against the live reference,
 *   - a guard rejection is surfaced, never swallowed.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { canOperate } from "../operationalAccess";
import { getEntitlementFor, isPlanLimitError, planLimitMessage, withinLimit } from "../entitlements";
import {
  assessmentEquals,
  parseQuestionAssessment,
  validateQuestionAssessment,
} from "../questionAssessment";

export const QuizSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1).max(160),
  description: z.string().max(1000).optional(),
  status: z.enum(["draft", "published", "archived"]),
  randomize_questions: z.boolean(),
  randomize_options: z.boolean(),
  time_per_question_seconds: z.number().int().min(5).max(3600),
  question_ids: z.array(z.string()),
  sections: z
    .array(
      z.object({
        id: z.string().min(1).max(8),
        title: z.string().min(1).max(200),
        instructions: z.string().max(1000).optional(),
        questions: z.number().int().min(0).optional(),
        marks: z.number().min(0).optional(),
      }),
    )
    .max(12)
    .optional(),
  section_of: z.record(z.string(), z.string()).optional(),
  /** Per-question assessment mapping, keyed by question id. null clears it. */
  assessment_of: z.record(z.string(), z.unknown()).optional(),
  calculator: z.boolean().optional(),
  calculator_mode: z.enum(["scientific", "basic"]).optional(),
  calculator_angle_mode: z.enum(["deg", "rad"]).optional(),
  exam_period: z.string().max(120).optional(),
  academic_year: z.string().max(40).optional(),
  grade_label: z.string().max(80).optional(),
  subject: z.string().max(120).optional(),
  instructions: z.string().max(4000).optional(),
  exam_paper_template_id: z.string().nullable().optional(),
});

export type QuizPayload = z.infer<typeof QuizSchema>;

/** Turn database errors into something a teacher can act on. */
export function friendlySaveError(error: { message?: string; details?: string | null; code?: string | null } | null): string {
  const message = error?.message ?? "Unknown database error.";
  const details = error?.details ?? "";
  if (error?.code === "55000" || message.includes("ASSESSMENT_SOURCE_IMMUTABLE") || details.includes("ASSESSMENT_SOURCE_IMMUTABLE") || message.includes("assessment content is immutable")) {
    return "This paper's questions belong to an examination attempt that is already in progress, so its question content, structure, mappings and sections are locked. Nothing was changed; duplicate the paper to revise it.";
  }
  return message;
}

/** Map a failed save_paper_txn call to a message a teacher can act on. */
function mapTxnError(error: { message?: string; details?: string | null; code?: string | null } | null): string {
  const code = error?.code ?? "";
  const message = error?.message ?? "";
  if (isPlanLimitError(error)) return planLimitMessage(error);
  if (code === "42501") return "You don't have permission to edit quizzes.";
  if (message.includes("paper_not_found")) return "The paper could not be loaded. No changes were made.";
  if (message.includes("duplicate_question")) return "A question may only appear once in this paper.";
  if (message.includes("questions_unavailable")) return "A selected question is unavailable in this organization. Your paper was not changed.";
  if (message.includes("paper_row_missing")) return "The paper changed while you were editing. Reload before trying again.";
  return friendlySaveError(error);
}

export interface PaperActor {
  ctx: Parameters<typeof canOperate>[0];
  organizationId: string;
  supabase: SupabaseClient;
  /**
   * Optional permission check supplied by a caller that authenticated without
   * a browser cookie (the external-agent path, whose client is bound to the
   * owner). The default `canOperate` verifies the caller through
   * `client.auth.getUser()` on a cookie-bound client, which an agent request
   * does not have; the caller passes a resolver that asks the identical
   * `access_has_permission` question under the identity it already proved.
   */
  authorize?: (permission: string, module?: string) => Promise<boolean>;
}

export type PaperSaveResult = { ok: true; id: string } | { error: string };

export async function savePaperForActor(
  raw: QuizPayload,
  actor: PaperActor,
  hooks: { revalidate?: () => void } = {},
): Promise<PaperSaveResult> {
  const { ctx, organizationId: orgId, supabase } = actor;
  const permission = raw?.id ? "quizzes.edit" : "quizzes.create";
  const allowed = actor.authorize
    ? await actor.authorize(permission, "quizzes")
    : await canOperate(ctx, orgId, permission, "quizzes");
  if (!allowed) {
    return { error: "You don't have permission to edit quizzes." };
  }
  const parsed = QuizSchema.safeParse(raw);
  if (!parsed.success) return { error: "Please check the form." };
  const q = parsed.data;

  if (!q.id) {
    const ent = await getEntitlementFor(supabase, ctx, orgId);
    const { count } = await supabase.from("quizzes").select("id", { count: "exact", head: true }).eq("organization_id", orgId);
    if (!withinLimit(ent.limits.max_quizzes, count ?? 0)) {
      return { error: `Your ${ent.planName} plan allows ${ent.limits.max_quizzes} quizzes. Upgrade in Billing.` };
    }
  }

  // Fail closed before ANY paper writes. A failed or incomplete ownership
  // read must never turn an existing paper into a shorter one.
  if (new Set(q.question_ids).size !== q.question_ids.length) return { error: "A question may only appear once in this paper." };
  // Question ownership, identity and permission are re-checked authoritatively
  // inside save_paper_txn (one transaction); ownership is not read here, so a
  // failed read can never turn an existing paper into a shorter one.
  const desired = q.question_ids;

  let preservedSettings: Record<string, unknown> = {};
  if (q.id) {
    const { data: existing, error: existingError } = await supabase
      .from("quizzes")
      .select("settings")
      .eq("id", q.id)
      .eq("organization_id", orgId)
      .maybeSingle();
    if (existingError || !existing) return { error: "The paper could not be loaded. No changes were made." };
    preservedSettings = ((existing?.settings as Record<string, unknown>) ?? {}) as Record<string, unknown>;
  }

  // The quiz row itself is written inside save_paper_txn; only the values the
  // function needs travel in the payload.
  const pQuizPayload = {
    title: q.title,
    description: q.description || null,
    status: q.status,
    settings: {
      ...preservedSettings,
      randomize_questions: q.randomize_questions,
      randomize_options: q.randomize_options,
      time_per_question_seconds: q.time_per_question_seconds,
      ...(q.sections ? { sections: q.sections } : {}),
      ...(q.calculator !== undefined ? { calculator: q.calculator } : {}),
      ...(q.calculator_mode ? { calculator_mode: q.calculator_mode } : {}),
      ...(q.calculator_angle_mode ? { calculator_angle_mode: q.calculator_angle_mode } : {}),
      ...(q.exam_period !== undefined ? { exam_period: q.exam_period } : {}),
      ...(q.academic_year !== undefined ? { academic_year: q.academic_year } : {}),
      ...(q.grade_label !== undefined ? { grade_label: q.grade_label } : {}),
      ...(q.subject !== undefined ? { subject: q.subject } : {}),
      ...(q.instructions !== undefined ? { instructions: q.instructions } : {}),
      ...(q.exam_paper_template_id !== undefined ? { exam_paper_template_id: q.exam_paper_template_id } : {}),
    },
  };

  // Membership is verified and applied inside save_paper_txn (single
  // transaction). The pre-read here only decides whether membership needs
  // rewriting, so an unchanged paper can skip those writes entirely (the
  // attempt-locked rows must not be touched).
  const quizId = q.id;
  let membershipUnchanged = false;
  if (quizId) {
    const { data: currentRows, error: currentError } = await supabase
      .from("quiz_questions")
      .select("question_id")
      .eq("quiz_id", quizId)
      .order("position", { ascending: true });
    if (currentError || !currentRows) return { error: "The paper could not be loaded. No changes were made." };
    const current = (currentRows ?? []).map((r: { question_id: string }) => r.question_id);
    membershipUnchanged = current.length === desired.length && current.every((id, index) => id === desired[index]);
  }

  const assessmentUpdates: { question_id: string; assessment: unknown }[] = [];
  if (q.assessment_of) {
    const assessRows: { question_id: string; assessment: unknown }[] = [];
    if (quizId) {
      const { data: rows, error: assessReadError } = await supabase
        .from("quiz_questions")
        .select("question_id, assessment")
        .eq("quiz_id", quizId);
      if (assessReadError) return { error: "The paper could not be loaded. No changes were made." };
      assessRows.push(...((rows ?? []) as { question_id: string; assessment: unknown }[]));
    }
    const storedByQuestion = new Map<string, unknown>(
      assessRows.map((row) => [row.question_id, row.assessment ?? null]),
    );
    for (const questionId of desired) {
      if (!(questionId in q.assessment_of)) continue;
      const value = q.assessment_of[questionId];
      if (value === null || value === undefined) {
        const stored = storedByQuestion.get(questionId) ?? null;
        if (stored === null) continue;
        assessmentUpdates.push({ question_id: questionId, assessment: null });
        continue;
      }
      const validation = validateQuestionAssessment(value);
      if (!validation.ok) {
        return {
          error: `Assessment mapping on one question is not valid (${validation.error}). Re-open the question's Assessment mapping panel, re-select the framework criteria and strands from the current reference, and save again.`,
        };
      }
      const parsedMapping = parseQuestionAssessment(value);
      if (!parsedMapping) {
        return { error: "Assessment mapping on one question could not be read. Re-select it in the Assessment mapping panel and save again." };
      }
      const stored = storedByQuestion.get(questionId) ?? null;
      if (assessmentEquals(stored, parsedMapping)) continue;
      assessmentUpdates.push({ question_id: questionId, assessment: parsedMapping });
    }
  }

  // Per-paper section assignment lives on the paper↔question row
  // (quiz_questions.section), never on the shared bank question. Unchanged
  // assignments are not rewritten: on an attempt-locked paper the row is
  // frozen, and a settings-only save must not fail because of an
  // already-correct section.
  const sectionUpdates: { question_id: string; section: string | null }[] = [];
  if (q.section_of) {
    const sectionRows: { question_id: string; section: string | null }[] = [];
    if (quizId) {
      const { data: rows, error: sectionReadError } = await supabase
        .from("quiz_questions")
        .select("question_id, section")
        .eq("quiz_id", quizId);
      if (sectionReadError) return { error: "The paper could not be loaded. No changes were made." };
      sectionRows.push(...((rows ?? []) as { question_id: string; section: string | null }[]));
    }
    const storedSection = new Map<string, string | null>(
      sectionRows.map((row) => [row.question_id, row.section ?? null]),
    );
    const entries = Object.entries(q.section_of).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].trim().length > 0,
    );
    for (const [questionId, section] of entries) {
      const trimmed = section.trim().slice(0, 32);
      if (!desired.includes(questionId)) continue; // stale client state; membership owns existence
      if ((storedSection.get(questionId) ?? null) === trimmed) continue;
      sectionUpdates.push({ question_id: questionId, section: trimmed });
    }
  }

  // One transaction: quiz row, membership, assessments and sections land
  // together or not at all.
  const { data: savedQuizId, error: txnError } = await supabase.rpc("save_paper_txn", {
    p_organization_id: orgId,
    p_actor_id: ctx.user.id,
    p_quiz_id: quizId ?? null,
    p_quiz: pQuizPayload,
    p_membership_unchanged: membershipUnchanged,
    p_desired_question_ids: desired,
    p_assessment_updates: assessmentUpdates.filter((u) => desired.includes(u.question_id)),
    p_section_updates: sectionUpdates,
  });
  if (txnError) return { error: mapTxnError(txnError) };
  const savedId = (typeof savedQuizId === "string" ? savedQuizId : (savedQuizId as { id?: string } | null)?.id ?? null) ?? null;
  if (!savedId) return { error: "The paper could not be saved. No changes were made." };

  hooks.revalidate?.();
  return { ok: true, id: savedId };
}
