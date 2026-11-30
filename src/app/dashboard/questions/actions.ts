"use server";

import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { getEntitlementFor, isPlanLimitError, planLimitMessage, withinLimit } from "@/lib/entitlements";
import { questionPublishError } from "@/lib/questionValidation";
import { questionOptionsUnchanged } from "@/lib/questionOptions";
import { normalizePrompt } from "@/lib/questionGeneration";
import { getQuestionTemplate, recordTemplateUse } from "@/lib/questionTemplates";
import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { saveQuestionForActor } from "@/lib/services/questionAuthoring";
import { duplicateQuestionForActor } from "@/lib/services/questionDuplicate";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

const OptionSchema = z.object({
  id: z.string().optional(),
  label: z.string().min(1),
  is_correct: z.boolean(),
  content_doc: z.unknown().optional().nullable(),
});

const QuestionSchema = z.object({
  id: z.string().optional(),
  type: z.enum([
    "single_choice", "multiple_select", "true_false", "short_answer",
    "numeric", "ordering", "matching", "poll", "open_ended", "assess_parts", "slide",
    "drag_and_drop", "image_labeling", "hotspot", "table_completion",
    "graph_based", "document_based",
  ]),
  prompt: z.string().min(1),
  prompt_doc: z.unknown().optional().nullable(),
  explanation: z.string().optional(),
  explanation_doc: z.unknown().optional().nullable(),
  points: z.number().min(0),
  difficulty: z.enum(["easy", "medium", "hard", "competition"]),
  topic: z.string().optional(),
  status: z.enum(["draft", "pending_review", "published", "archived"]),
  category_id: z.string().nullable().optional(),
  class_id: z.string().nullable().optional(),
  subject_id: z.string().uuid().nullable().optional(),
  curriculum: z.string().nullable().optional(),
  curriculum_course: z.string().nullable().optional(),
  subtopic: z.string().nullable().optional(),
  source_reference: z.string().nullable().optional(),
  source_url: z.string().url().max(2000).refine((url) => /^https?:\/\//i.test(url)).nullable().optional(),
  // Matches `questions_creation_method_check`. Absent means the column default.
  creation_method: z.enum(["manual", "imported", "ai_generated"]).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  options: z.array(OptionSchema).default([]),
  // Question Studio template this NEW question was started from. Never stored on
  // the question: it only drives the template's usage counter.
  template_id: z.string().uuid().nullable().optional(),
});

export type QuestionInput = z.infer<typeof QuestionSchema>;

/**
 * Editor save. The implementation moved to `lib/services/questionAuthoring.ts`
 * so the AI core can create questions through exactly this code path; this
 * action keeps the browser contract (`{ ok, id }` / `{ error }`).
 */
export async function saveQuestion(raw: QuestionInput) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) return { error: "You don't have permission to edit questions." };

  const parsed = QuestionSchema.safeParse(raw);
  if (!parsed.success) return { error: "Please check the form — some fields are invalid." };

  const supabase = await createClient();
  const result = await saveQuestionForActor(parsed.data, { ctx, organizationId: org.id, supabase }, {
    revalidate: () => revalidatePath("/dashboard/questions"),
  });
  if ("error" in result) return { error: result.error };
  return { ok: true, id: result.id };
}

/**
 * Duplicate a bank question into a fresh draft owned by this workspace.
 * Copies content, options, configuration and classification; never copies
 * status (a duplicate starts as a draft) and never copies the legacy
 * paper-section hint (a copy belongs to no paper until placed).
 */
export async function duplicateQuestion(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "questions.create", "question_bank"))) redirect("/dashboard/questions");
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  const result = await duplicateQuestionForActor(id, { ctx, organizationId: org.id, supabase });
  revalidatePath("/dashboard/questions");
  if ("error" in result) redirect(`/dashboard/questions?e=duplicate`);
  redirect(`/dashboard/questions/${result.id}`);
}

export async function deleteQuestion(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "questions.delete", "question_bank"))) redirect("/dashboard/questions");
  const id = String(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("questions").delete().eq("id", id).eq("organization_id", org.id);
  revalidatePath("/dashboard/questions");
}

export async function setQuestionStatus(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const status = String(formData.get("status"));
  if (!org || !(await canOperate(ctx, org.id, status === "published" ? "questions.publish" : "questions.edit", "question_bank"))) redirect("/dashboard/questions");
  const id = String(formData.get("id"));
  const supabase = await createClient();
  if (status === "published") {
    const { data: question } = await supabase
      .from("questions")
      .select("*, question_options(label, is_correct)")
      .eq("id", id)
      .eq("organization_id", org.id)
      .maybeSingle();
    if (!question) redirect("/dashboard/questions?e=not_found");
    const publishError = questionPublishError({
      ...question!,
      options: (question!.question_options as { label: string; is_correct: boolean }[]) ?? [],
    });
    if (publishError) redirect("/dashboard/questions?e=not_ready");
  }
  await supabase.from("questions").update({ status }).eq("id", id).eq("organization_id", org.id);
  revalidatePath("/dashboard/questions");
}

export async function createCategory(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "questions.create", "question_bank"))) redirect("/dashboard/questions");
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  if (!name) redirect("/dashboard/questions");
  const supabase = await createClient();
  await supabase.from("question_categories").insert({ organization_id: org.id, name });
  revalidatePath("/dashboard/questions");
}

/** CSV import → always lands in pending_review with a per-row error report. */
export async function importQuestionsCsv(csv: string) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "questions.create", "question_bank")))
    return { error: "You don't have permission to import questions." };

  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { error: "The file needs a header row and at least one question row." };

  const parseRow = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQ) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') inQ = false;
        else cur += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === ",") { out.push(cur); cur = ""; }
      else cur += ch;
    }
    out.push(cur);
    return out.map((c) => c.trim());
  };

  const header = parseRow(lines[0]).map((h) => h.toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const TYPE_I = col("type"), PROMPT_I = col("prompt"), OPT_I = col("options"),
    COR_I = col("correct"), PTS_I = col("points"), EXP_I = col("explanation"), TOPIC_I = col("topic");
  if (TYPE_I < 0 || PROMPT_I < 0)
    return { error: "Missing required columns: type, prompt (plus options, correct, points, explanation, topic)." };

  const validTypes = ["single_choice", "multiple_select", "true_false", "short_answer", "numeric", "ordering", "poll", "open_ended"];
  const supabase = await createClient();

  const ent = await getEntitlementFor(supabase, ctx, org.id);
  const { count: existing } = await supabase
    .from("questions").select("id", { count: "exact", head: true }).eq("organization_id", org.id);
  let budget = ent.limits.max_questions === -1 ? Infinity : ent.limits.max_questions - (existing ?? 0);

  const report: { row: number; ok: boolean; message: string }[] = [];
  let imported = 0;

  for (let i = 1; i < lines.length; i++) {
    const rowNo = i + 1;
    const cells = parseRow(lines[i]);
    const type = (cells[TYPE_I] ?? "").toLowerCase().replace(/\s+/g, "_");
    const prompt = cells[PROMPT_I] ?? "";
    if (!validTypes.includes(type)) { report.push({ row: rowNo, ok: false, message: `Unknown type "${type}".` }); continue; }
    if (!prompt) { report.push({ row: rowNo, ok: false, message: "Empty prompt." }); continue; }
    if (budget <= 0) { report.push({ row: rowNo, ok: false, message: "Plan question limit reached." }); continue; }

    const optLabels = OPT_I >= 0 && cells[OPT_I] ? cells[OPT_I].split("|").map((s) => s.trim()).filter(Boolean) : [];
    const correctIdx = COR_I >= 0 && cells[COR_I]
      ? cells[COR_I].split("|").map((s) => parseInt(s.trim(), 10) - 1).filter((n) => !Number.isNaN(n))
      : [];
    const needsOptions = ["single_choice", "multiple_select", "true_false", "poll", "ordering"].includes(type);
    if (needsOptions && optLabels.length < 2) { report.push({ row: rowNo, ok: false, message: "Needs at least 2 options separated by |." }); continue; }
    if (["single_choice", "multiple_select", "true_false"].includes(type) && correctIdx.length === 0) {
      report.push({ row: rowNo, ok: false, message: "Mark the correct option(s) by 1-based position, e.g. 2 or 1|3." }); continue;
    }

    const config: Record<string, unknown> = {};
    if (type === "numeric") {
      const v = parseFloat(cells[COR_I] ?? "");
      if (Number.isNaN(v)) { report.push({ row: rowNo, ok: false, message: "Numeric questions need the numeric answer in the correct column." }); continue; }
      config.numeric_answer = v;
      config.tolerance = 0;
    }

    const { data: created, error } = await supabase.from("questions").insert({
      organization_id: org.id,
      type,
      prompt,
      explanation: EXP_I >= 0 ? cells[EXP_I] || null : null,
      topic: TOPIC_I >= 0 ? cells[TOPIC_I] || null : null,
      points: PTS_I >= 0 && cells[PTS_I] ? Math.max(0, parseFloat(cells[PTS_I]) || 1) : 1,
      status: "pending_review",
      config,
      created_by: ctx.user.id,
    }).select().single();

    if (error || !created) {
      const message = error && isPlanLimitError(error) ? planLimitMessage(error) : error?.message ?? "Insert failed.";
      report.push({ row: rowNo, ok: false, message });
      // A quota rejection applies to the rest of the file too; stop rather than
      // emitting one identical failure per remaining row.
      if (error && isPlanLimitError(error)) break;
      continue;
    }

    if (optLabels.length > 0) {
      await supabase.from("question_options").insert(
        optLabels.map((label, idx) => ({
          question_id: created.id,
          label,
          is_correct: type === "short_answer" ? true : correctIdx.includes(idx),
          position: idx,
        })),
      );
    }
    imported++;
    budget--;
    report.push({ row: rowNo, ok: true, message: "Imported (pending review)." });
  }

  revalidatePath("/dashboard/questions");
  return { ok: true, imported, report };
}

/** Upload a question image/diagram to the org-scoped question-media bucket. */
export async function uploadQuestionImage(formData: FormData): Promise<{ url?: string; error?: string }> {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "questions.edit", "question_bank"))) return { error: "You don't have permission to upload media." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image file first." };
  const okTypes: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
  };
  const ext = okTypes[file.type];
  if (!ext) return { error: "Use a PNG, JPEG, WebP or GIF image." };
  if (file.size > 5 * 1024 * 1024) return { error: "Images must be 5 MB or smaller." };

  const supabase = await createClient();
  const path = `${org.id}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from("question-media")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { error: error.message };
  const { data } = supabase.storage.from("question-media").getPublicUrl(path);
  return { url: data.publicUrl };
}
