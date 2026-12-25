"use server";

import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function adminDuplicatePaper(formData: FormData) {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const id = String(formData.get("id") ?? "");
  const { data: src } = await admin.from("quizzes").select("*").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!src) redirect("/admin/paper-builder?e=not_found");
  const { data: copy } = await admin
    .from("quizzes")
    .insert({
      organization_id: src.organization_id,
      title: `${src.title} (copy)`,
      description: src.description,
      status: "draft",
      settings: src.settings,
      created_by: null,
    })
    .select()
    .single();
  if (copy) {
    const { data: qq } = await admin.from("quiz_questions").select("*").eq("quiz_id", id).order("position");
    if (qq?.length) {
      await admin.from("quiz_questions").insert(
        qq.map((r) => ({ quiz_id: copy.id, question_id: r.question_id, position: r.position, points: r.points, time_limit_seconds: r.time_limit_seconds })),
      );
    }
  }
  revalidatePath("/admin/paper-builder");
  redirect(copy ? "/admin/paper-builder?ok=duplicated" : "/admin/paper-builder?e=duplicate_failed");
}

export async function adminPublishPaper(formData: FormData) {
  await requireSuperAdmin();
  const admin = createAdminClient();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!["draft", "published"].includes(status)) redirect("/admin/paper-builder");
  const { error } = await admin.from("quizzes").update({ status, updated_at: new Date().toISOString() }).eq("id", id).is("deleted_at", null);
  revalidatePath("/admin/paper-builder");
  redirect(error ? "/admin/paper-builder?e=publish_failed" : "/admin/paper-builder?ok=status");
}
