"use server";

import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { getCapabilities } from "@/lib/capabilities";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

async function guardBuilder(permission: string) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, permission, "paper_builder"))) redirect("/dashboard/paper-builder");
  const supabase = await createClient();
  const { capabilities } = await getCapabilities(supabase, ctx, org.id);
  if (!capabilities.question_paper_builder) redirect("/dashboard/paper-builder");
  return { ctx, org, supabase };
}

export async function duplicatePaper(formData: FormData) {
  const { ctx, org, supabase } = await guardBuilder("paper_builder.create");
  const id = String(formData.get("id") ?? "");
  const { data: src } = await supabase.from("quizzes").select("*").eq("id", id).eq("organization_id", org.id).single();
  if (!src) redirect("/dashboard/paper-builder");
  const { data: copy } = await supabase
    .from("quizzes")
    .insert({
      organization_id: org.id,
      title: `${src.title} (copy)`,
      description: src.description,
      status: "draft",
      settings: src.settings,
      created_by: ctx.user.id,
    })
    .select()
    .single();
  if (copy) {
    const { data: qq } = await supabase.from("quiz_questions").select("*").eq("quiz_id", id).order("position");
    if (qq?.length)
      await supabase.from("quiz_questions").insert(
        qq.map((r) => ({ quiz_id: copy.id, question_id: r.question_id, position: r.position, points: r.points, time_limit_seconds: r.time_limit_seconds })),
      );
  }
  revalidatePath("/dashboard/paper-builder");
  redirect(copy ? `/dashboard/paper-builder/${copy.id}` : "/dashboard/paper-builder");
}

export async function publishPaper(formData: FormData) {
  const { org, supabase } = await guardBuilder("paper_builder.publish");
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!["draft", "published", "archived"].includes(status)) redirect("/dashboard/paper-builder");
  await supabase.from("quizzes").update({ status, updated_at: new Date().toISOString() }).eq("id", id).eq("organization_id", org.id);
  revalidatePath("/dashboard/paper-builder");
  redirect("/dashboard/paper-builder");
}

export async function archivePaper(formData: FormData) {
  const { org, supabase } = await guardBuilder("paper_builder.delete");
  const id = String(formData.get("id") ?? "");
  await supabase.from("quizzes").update({ status: "archived", updated_at: new Date().toISOString() }).eq("id", id).eq("organization_id", org.id);
  revalidatePath("/dashboard/paper-builder");
  redirect("/dashboard/paper-builder");
}

/** Page through the complete published bank without exposing another tenant's records. */
export async function searchPaperBank(input: {
  mode: "create" | "edit"; page: number; search?: string; subject?: string;
  classId?: string; curriculum?: string; topic?: string; type?: string; difficulty?: string;
}) {
  const { org, supabase } = await guardBuilder(input.mode === "edit" ? "paper_builder.edit" : "paper_builder.create");
  const page = Number.isSafeInteger(input.page) && input.page >= 1 ? input.page : 1;
  const pageSize = 20;
  const term = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 120) : "";
  const uuid = (value: unknown) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(term(value));
  if ((input.subject && !uuid(input.subject)) || (input.classId && !uuid(input.classId))) return { error: "Invalid filter." };
  let query = supabase.from("questions")
    .select("id,type,prompt,prompt_doc,points,status,topic,subtopic,subject_id,class_id,curriculum,difficulty,config", { count: "exact" })
    .eq("organization_id", org.id).eq("status", "published");
  // Literal user text, not PostgREST filter syntax or a wildcard pattern.
  const literal = (value: string) => value.replace(/[\\%_]/g, "\\$&");
  if (term(input.search)) query = query.ilike("prompt", `%${literal(term(input.search))}%`);
  if (term(input.topic)) query = query.ilike("topic", `%${literal(term(input.topic))}%`);
  if (input.subject) query = query.eq("subject_id", input.subject);
  if (input.classId) query = query.eq("class_id", input.classId);
  if (term(input.curriculum)) query = query.eq("curriculum", term(input.curriculum));
  if (term(input.type)) query = query.eq("type", term(input.type));
  if (term(input.difficulty)) query = query.eq("difficulty", term(input.difficulty));
  const { data, error, count } = await query.order("created_at", { ascending: false }).order("id", { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);
  if (error || count === null) return { error: "Question bank search failed. Try again; your paper has not changed." };
  return {
    total: count, page, pageSize,
    rows: (data ?? []).map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, prompt_doc: q.prompt_doc,
      points: Number(q.points), status: q.status, topic: q.topic, subtopic: q.subtopic,
      subject_id: q.subject_id, class_id: q.class_id, curriculum: q.curriculum, difficulty: q.difficulty,
      paper_section: typeof q.config?.paper_section === "string" ? q.config.paper_section : null })),
  };
}
