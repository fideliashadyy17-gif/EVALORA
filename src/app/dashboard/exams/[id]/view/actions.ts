"use server";

import { audit } from "@/lib/admin";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { genCode } from "@/lib/utils";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  setExamStatus,
  updateExamEligibleClasses,
  updateExamLockdown,
  updateExamProctoring,
} from "../../actions";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const backOf = (formData: FormData, id: string) =>
  String(formData.get("back") ?? "") === `/dashboard/exams/${id}/view`
    ? `/dashboard/exams/${id}/view`
    : `/dashboard/exams/${id}`;

async function guard(id: string) {
  if (!UUID_RE.test(id)) redirect("/dashboard/exams");
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin")
    || !(await canOperate(ctx, org.id, "exams.edit", "examinations"))) redirect("/dashboard/exams");
  return { ctx, org, supabase: await createClient() };
}

/** Change duration from View exam, preserving every other examination setting. */
export async function setPreviewTiming(formData: FormData) {
  const id = String(formData.get("exam_id") ?? "");
  const { ctx, org, supabase } = await guard(id);
  const back = backOf(formData, id);
  const { data: exam } = await supabase.from("exams").select("duration_minutes, settings, title").eq("id", id).eq("organization_id", org.id).maybeSingle();
  if (!exam) redirect(`${back}?e=timing`);
  const parsed = Number(formData.get("duration_minutes"));
  const duration = Number.isFinite(parsed) ? Math.max(1, Math.min(1440, Math.round(parsed))) : Number(exam.duration_minutes);
  const { error } = await supabase.from("exams").update({ duration_minutes: duration }).eq("id", id).eq("organization_id", org.id);
  if (error) redirect(`${back}?e=timing`);
  await audit(ctx, "exam.duration_updated", "exams", id, org.id, { duration_minutes: duration, title: exam.title });
  revalidatePath("/dashboard/exams");
  revalidatePath(`/dashboard/exams/${id}`);
  redirect(`${back}?ok=timing`);
}

/** Change opening/closing dates from View exam. */
export async function setPreviewSchedule(formData: FormData) {
  const id = String(formData.get("exam_id") ?? "");
  const { ctx, org, supabase } = await guard(id);
  const back = backOf(formData, id);
  const rawStart = String(formData.get("starts_at") ?? "").trim();
  const rawEnd = String(formData.get("ends_at") ?? "").trim();
  const startsAt = rawStart ? new Date(rawStart).toISOString() : null;
  const endsAt = rawEnd ? new Date(rawEnd).toISOString() : null;
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) redirect(`${back}?e=window`);
  const { error } = await supabase.from("exams").update({ starts_at: startsAt, ends_at: endsAt }).eq("id", id).eq("organization_id", org.id);
  if (error) redirect(`${back}?e=schedule`);
  await audit(ctx, "exam.schedule_updated", "exams", id, org.id, { starts_at: startsAt, ends_at: endsAt });
  revalidatePath("/dashboard/exams");
  revalidatePath(`/dashboard/exams/${id}`);
  redirect(`${back}?ok=schedule`);
}

/** Duplicate an examination (and its paper + question links) from View exam. */
export async function duplicateExamFromPreview(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const back = backOf(formData, id);
  const { ctx, org, supabase } = await guard(id);
  const { data: src } = await supabase.from("exams").select("*").eq("id", id).eq("organization_id", org.id).maybeSingle();
  if (!src) redirect(`${back}?e=duplicate`);
  const settings = { ...((src.settings as Record<string, unknown>) ?? {}), archived: false };
  let copy: { id: string } | null = null;
  for (let i = 0; i < 5 && !copy; i += 1) {
    const { data, error } = await supabase.from("exams").insert({
      organization_id: org.id,
      quiz_id: src.quiz_id,
      title: `${src.title} (copy)`,
      status: "draft",
      duration_minutes: src.duration_minutes,
      instructions: src.instructions,
      settings,
      access_code: genCode(8),
      created_by: ctx.user.id,
    }).select("id").maybeSingle();
    if (!error && data) copy = data as { id: string };
  }
  if (!copy) redirect(`${back}?e=duplicate`);
  await audit(ctx, "exam.duplicated", "exams", copy.id, org.id, { source_exam_id: id });
  revalidatePath("/dashboard/exams");
  redirect(`/dashboard/exams/${copy.id}`);
}

export const setExamStatusAction = setExamStatus;
export const setExamLockdownAction = updateExamLockdown;
export const setExamProctoringAction = updateExamProctoring;
export const setExamClassesAction = updateExamEligibleClasses;
