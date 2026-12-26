"use server";

import { audit, requireSuperAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/server";
import { genCode } from "@/lib/utils";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const backOf = (formData: FormData, id: string) =>
  String(formData.get("back") ?? "") === `/admin/examinations/${id}/view`
    ? `/admin/examinations/${id}/view`
    : `/admin/examinations/${id}/view`;
const go = (back: string, suffix: string): never => redirect(`${back}${back.includes("?") ? "&" : "?"}${suffix}`);

async function guard() {
  const ctx = await requireSuperAdmin();
  return { ctx, admin: createAdminClient() };
}

export async function setAdminPreviewStatus(formData: FormData) {
  const { ctx, admin } = await guard();
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const back = backOf(formData, id);
  if (!UUID_RE.test(id) || !["draft", "scheduled", "open", "paused", "closed"].includes(status)) return go(back, "e=status");
  const { data: exam } = await admin.from("exams").select("id, organization_id, status").eq("id", id).maybeSingle();
  if (!exam) return go(back, "e=not_found");
  const { error } = await admin.from("exams").update({ status }).eq("id", id);
  if (error) return go(back, "e=failed");
  await audit(ctx, "exam.status_updated_by_admin", "exams", id, exam.organization_id, { from: exam.status, to: status });
  revalidatePath("/admin/examinations");
  revalidatePath(`/dashboard/exams/${id}`);
  go(back, "ok=status");
}

export async function setAdminPreviewLockdown(formData: FormData) {
  const { ctx, admin } = await guard();
  const id = String(formData.get("id") ?? "");
  const back = backOf(formData, id);
  if (!UUID_RE.test(id)) return go(back, "e=not_found");
  const { data: exam } = await admin.from("exams").select("id, organization_id, settings").eq("id", id).maybeSingle();
  if (!exam) return go(back, "e=not_found");
  const enabled = formData.get("lockdown_enabled") === "on";
  const settings = {
    ...((exam.settings as Record<string, unknown>) ?? {}),
    lockdown: {
      enabled,
      require_app: true,
      strict_multi_display: formData.get("lockdown_strict_multi_display") === "on",
      block_clipboard: formData.get("lockdown_block_clipboard") === "on",
      min_app_version: "1.0.0",
    },
  };
  const { error } = await admin.from("exams").update({ settings }).eq("id", id);
  if (error) return go(back, "e=failed");
  await audit(ctx, "exam.lockdown_updated_by_admin", "exams", id, exam.organization_id, { enabled });
  revalidatePath(`/dashboard/exams/${id}`);
  go(back, "ok=lockdown");
}

export async function setAdminPreviewProctoring(formData: FormData) {
  const { ctx, admin } = await guard();
  const id = String(formData.get("exam_id") ?? "");
  const back = backOf(formData, id);
  if (!UUID_RE.test(id)) return go(back, "e=not_found");
  const { data: exam } = await admin.from("exams").select("id, organization_id, settings").eq("id", id).maybeSingle();
  if (!exam) return go(back, "e=not_found");
  const enabled = formData.get("proctoring") === "on";
  const settings = {
    ...((exam.settings as Record<string, unknown>) ?? {}),
    proctoring: enabled,
    require_screen_share: enabled && formData.get("require_screen_share") === "on",
  };
  const { error } = await admin.from("exams").update({ settings }).eq("id", id);
  if (error) return go(back, "e=failed");
  if (enabled) {
    const now = new Date().toISOString();
    const roomName = `exam-${id}`;
    const { data: existing } = await admin.from("proctoring_rooms").select("id").eq("room_name", roomName).maybeSingle();
    if (existing) {
      await admin.from("proctoring_rooms").update({ organization_id: exam.organization_id, status: "active", ended_at: null, last_event_at: now, updated_at: now }).eq("id", existing.id);
    } else {
      await admin.from("proctoring_rooms").insert({
        exam_id: id, organization_id: exam.organization_id, room_name: roomName,
        created_by: ctx.user.id, status: "active", started_at: now, last_event_at: now, updated_at: now,
      });
    }
  }
  await audit(ctx, "exam.proctoring_updated_by_admin", "exams", id, exam.organization_id, { enabled });
  revalidatePath(`/dashboard/exams/${id}/proctor`);
  go(back, "ok=proctoring");
}

export async function setAdminPreviewTiming(formData: FormData) {
  const { ctx, admin } = await guard();
  const id = String(formData.get("exam_id") ?? "");
  const back = backOf(formData, id);
  if (!UUID_RE.test(id)) return go(back, "e=not_found");
  const { data: exam } = await admin.from("exams").select("id, organization_id, duration_minutes").eq("id", id).maybeSingle();
  if (!exam) return go(back, "e=not_found");
  const parsed = Number(formData.get("duration_minutes"));
  const duration = Number.isFinite(parsed) ? Math.max(1, Math.min(1440, Math.round(parsed))) : Number(exam.duration_minutes);
  const { error } = await admin.from("exams").update({ duration_minutes: duration }).eq("id", id);
  if (error) return go(back, "e=failed");
  await audit(ctx, "exam.timing_updated_by_admin", "exams", id, exam.organization_id, { duration_minutes: duration });
  go(back, "ok=timing");
}

export async function setAdminPreviewSchedule(formData: FormData) {
  const { ctx, admin } = await guard();
  const id = String(formData.get("exam_id") ?? "");
  const back = backOf(formData, id);
  if (!UUID_RE.test(id)) return go(back, "e=not_found");
  const rawStart = String(formData.get("starts_at") ?? "").trim();
  const rawEnd = String(formData.get("ends_at") ?? "").trim();
  const startsAt = rawStart ? new Date(rawStart).toISOString() : null;
  const endsAt = rawEnd ? new Date(rawEnd).toISOString() : null;
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) return go(back, "e=window");
  const { data: exam } = await admin.from("exams").select("id, organization_id").eq("id", id).maybeSingle();
  if (!exam) return go(back, "e=not_found");
  const { error } = await admin.from("exams").update({ starts_at: startsAt, ends_at: endsAt }).eq("id", id);
  if (error) return go(back, "e=failed");
  await audit(ctx, "exam.schedule_updated_by_admin", "exams", id, exam.organization_id, { starts_at: startsAt, ends_at: endsAt });
  go(back, "ok=schedule");
}

export async function setAdminPreviewClasses(formData: FormData) {
  const { ctx, admin } = await guard();
  const id = String(formData.get("exam_id") ?? "");
  const back = backOf(formData, id);
  if (!UUID_RE.test(id)) return go(back, "e=not_found");
  const { data: exam } = await admin.from("exams").select("id, organization_id, settings").eq("id", id).maybeSingle();
  if (!exam) return go(back, "e=not_found");
  const requested = [...new Set(formData.getAll("eligible_class_ids").map((v) => String(v).trim()).filter((v) => UUID_RE.test(v)))];
  const { data: owned } = requested.length
    ? await admin.from("classes").select("id").eq("organization_id", exam.organization_id).in("id", requested)
    : { data: [] };
  const allowed = new Set(((owned ?? []) as { id: string }[]).map((c) => c.id));
  const eligible = requested.filter((c) => allowed.has(c));
  const settings = { ...((exam.settings as Record<string, unknown>) ?? {}), eligible_class_ids: eligible };
  const { error } = await admin.from("exams").update({ settings, class_id: eligible[0] ?? null }).eq("id", id);
  if (error) return go(back, "e=failed");
  await audit(ctx, "exam.eligible_classes_updated_by_admin", "exams", id, exam.organization_id, { eligible_class_ids: eligible });
  go(back, "ok=classes");
}

export async function duplicateExamFromAdminPreview(formData: FormData) {
  const { ctx, admin } = await guard();
  const id = String(formData.get("id") ?? "");
  const back = backOf(formData, id);
  if (!UUID_RE.test(id)) return go(back, "e=not_found");
  const { data: src } = await admin.from("exams").select("*").eq("id", id).maybeSingle();
  if (!src) return go(back, "e=not_found");
  const { data: copy } = await admin.from("exams").insert({
    organization_id: src.organization_id,
    quiz_id: src.quiz_id,
    title: `${src.title} (copy)`,
    status: "draft",
    duration_minutes: src.duration_minutes,
    instructions: src.instructions,
    settings: { ...((src.settings as Record<string, unknown>) ?? {}), archived: false },
    access_code: genCode(8),
    created_by: ctx.user.id,
  }).select("id, organization_id").maybeSingle();
  if (!copy) return go(back, "e=failed");
  await audit(ctx, "exam.duplicated_by_admin", "exams", copy.id, src.organization_id, { source_exam_id: id });
  redirect(`/admin/examinations/${copy.id}/view`);
}
