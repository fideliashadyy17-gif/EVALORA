import "server-only";

import { activeOrg, requireSuperAdmin, requireUser, type SessionContext } from "./auth";
import { canOperate } from "./operationalAccess";
import { getEntitlementFor } from "./entitlements";
import { isFeatureEnabledFor } from "./platform";
import { defaultLiveSessionSettings } from "./live";
import { createAdminClient, createClient } from "./supabase/server";
import { getCapabilities } from "./capabilities";
import { moduleEnabled } from "./modules";
import { savePaperForActor, QuizSchema, type QuizPayload } from "./services/paperAuthoring";
import { genCode } from "./utils";
import { audit } from "./admin";
import { revalidatePath } from "next/cache";

export type QuizManageScope = "dashboard" | "admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface QuizManageAuth {
  ctx: SessionContext;
  scope: QuizManageScope;
  organizationId: string;
  quiz: { id: string; title: string; status: string | null; organization_id: string; settings: Record<string, unknown> | null };
  permissions: {
    canEdit: boolean;
    canLaunch: boolean;
    canDuplicate: boolean;
    canPrint: boolean;
  };
  supabase: ReturnType<typeof createClient> extends Promise<infer S> ? S : never;
}

async function authorizeQuizManage(quizId: string, scope: QuizManageScope): Promise<QuizManageAuth | null> {
  if (!UUID_RE.test(quizId)) return null;
  const admin = createAdminClient();
  const { data: quiz } = await admin.from("quizzes")
    .select("id, title, status, organization_id, settings")
    .eq("id", quizId).is("deleted_at", null).maybeSingle();
  if (!quiz) return null;
  const orgId = String(quiz.organization_id);
  if (scope === "admin") {
    const ctx = await requireSuperAdmin();
    if (ctx.profile.status !== "active") return null;
    return {
      ctx, scope, organizationId: orgId, quiz: quiz as QuizManageAuth["quiz"],
      supabase: await createAdminClient(),
      permissions: { canEdit: true, canLaunch: true, canDuplicate: true, canPrint: true },
    };
  }
  const ctx = await requireUser();
  if (ctx.profile.platform_role === "student" || ctx.profile.status !== "active") return null;
  const org = activeOrg(ctx);
  if (!org || org.id !== orgId) return null;
  const [canEdit, canCreate, canLaunchPerm, liveFeature, caps] = await Promise.all([
    canOperate(ctx, orgId, "quizzes.edit", "quizzes"),
    canOperate(ctx, orgId, "quizzes.create", "quizzes"),
    canOperate(ctx, orgId, "competitions.create", "competitions"),
    isFeatureEnabledFor(ctx, "live_quizzes"),
    getCapabilities(await createClient(), ctx, orgId),
  ]);
  return {
    ctx, scope, organizationId: orgId, quiz: quiz as QuizManageAuth["quiz"],
    supabase: await createClient(),
    permissions: {
      canEdit,
      canDuplicate: canCreate,
      canLaunch: canLaunchPerm && liveFeature,
      canPrint: canEdit && moduleEnabled(caps.entitlement.modules, "exam_printable"),
    },
  };
}

export interface QuizPreviewManageData {
  quiz_id: string;
  title: string;
  status: string | null;
  time_per_question_seconds: number;
  randomize_questions: boolean;
  randomize_options: boolean;
  max_participants: number;
  points: Record<string, number>;
  question_ids: string[];
  bank: { id: string; prompt: string; type: string; status: string }[];
  active_sessions: { id: string; join_code: string; status: string }[];
  linked_exam_in_progress: boolean;
  organization_id: string;
  permissions: QuizManageAuth["permissions"];
}

/** Extra editor data for the View quiz toolbar (never creates a session). */
export async function loadQuizPreviewManage(quizId: string, scope: QuizManageScope): Promise<QuizPreviewManageData | null> {
  const auth = await authorizeQuizManage(quizId, scope);
  if (!auth) return null;
  const supabase = auth.supabase;
  const admin = createAdminClient();
  const [{ data: qq }, { data: bank }, { data: sessions }, { data: linkedExams }] = await Promise.all([
    supabase.from("quiz_questions").select("question_id, points, time_limit_seconds").eq("quiz_id", quizId).order("position"),
    supabase.from("questions").select("id, prompt, type, status").eq("organization_id", auth.organizationId).eq("status", "published").order("created_at", { ascending: false }).limit(200),
    supabase.from("quiz_sessions").select("id, join_code, status").eq("quiz_id", quizId).in("status", ["lobby", "live", "paused"]).limit(5),
    admin.from("exams").select("id").eq("quiz_id", quizId),
  ]);
  const examIds = ((linkedExams ?? []) as { id: string }[]).map((e) => e.id);
  const { count: attemptCount } = examIds.length
    ? await admin.from("exam_attempts").select("id", { count: "exact", head: true }).in("exam_id", examIds)
    : { count: 0 };
  const settings = auth.quiz.settings ?? {};
  const ent = await getEntitlementFor(supabase, auth.ctx, auth.organizationId);
  const points: Record<string, number> = {};
  for (const row of qq ?? []) points[row.question_id] = Number(row.points ?? 1);
  return {
    quiz_id: quizId,
    title: auth.quiz.title,
    status: auth.quiz.status,
    time_per_question_seconds: Number(settings.time_per_question_seconds ?? 30),
    randomize_questions: settings.randomize_questions === true,
    randomize_options: settings.randomize_options === true,
    max_participants: ent.limits.max_participants_per_session === -1 ? 1000 : Number(ent.limits.max_participants_per_session ?? 200),
    points,
    question_ids: (qq ?? []).map((r) => r.question_id),
    bank: (bank ?? []).map((b) => ({ id: b.id, prompt: b.prompt.slice(0, 180), type: b.type, status: b.status })),
    active_sessions: (sessions ?? []).map((s) => ({ id: s.id, join_code: s.join_code, status: s.status })),
    linked_exam_in_progress: (attemptCount ?? 0) > 0 || (sessions ?? []).some((s) => s.status === "live" || s.status === "paused") || auth.quiz.status === "published",
    organization_id: auth.organizationId,
    permissions: auth.permissions,
  };
}

export async function saveQuizPreviewSettings(
  raw: {
    quiz_id: string;
    scope: QuizManageScope;
    title: string;
    status: "draft" | "published" | "archived";
    time_per_question_seconds: number;
    randomize_questions: boolean;
    randomize_options: boolean;
    question_ids: string[];
    points?: Record<string, number>;
  },
): Promise<{ ok: true } | { error: string }> {
  const auth = await authorizeQuizManage(raw.quiz_id, raw.scope);
  if (!auth || !auth.permissions.canEdit) return { error: "You do not have permission to edit this quiz." };
  const parsed = QuizSchema.safeParse({
    id: raw.quiz_id,
    title: raw.title,
    status: raw.status,
    time_per_question_seconds: raw.time_per_question_seconds,
    randomize_questions: raw.randomize_questions,
    randomize_options: raw.randomize_options,
    question_ids: raw.question_ids,
  });
  if (!parsed.success) return { error: "Invalid quiz settings." };
  const result = await savePaperForActor(
    parsed.data as QuizPayload,
    {
      ctx: auth.ctx,
      organizationId: auth.organizationId,
      supabase: auth.supabase,
      authorize: auth.scope === "admin" ? async () => true : undefined,
    },
    {
      revalidate: () => {
        revalidatePath("/dashboard/quizzes");
        revalidatePath(`/dashboard/quizzes/${raw.quiz_id}`);
        revalidatePath(`/dashboard/quizzes/${raw.quiz_id}/preview`);
        revalidatePath(`/admin/quizzes/${raw.quiz_id}/preview`);
        revalidatePath("/admin/quizzes");
      },
    },
  );
  if ("error" in result) return { error: result.error };
  // Apply per-question marks when provided (savePaperForActor keeps existing
  // quiz_questions.points untouched, so update them explicitly here).
  if (raw.points && Object.keys(raw.points).length) {
    for (const [qid, pts] of Object.entries(raw.points)) {
      if (!Number.isFinite(pts) || pts < 0 || pts > 1000) continue;
      await auth.supabase.from("quiz_questions")
        .update({ points: Math.round(pts * 10) / 10 })
        .eq("quiz_id", raw.quiz_id).eq("question_id", qid);
    }
    revalidatePath(`/dashboard/quizzes/${raw.quiz_id}/preview`);
    revalidatePath(`/admin/quizzes/${raw.quiz_id}/preview`);
  }
  await audit(auth.ctx, "quiz.preview_settings_saved", "quizzes", raw.quiz_id, auth.organizationId, {
    scope: raw.scope,
    question_count: raw.question_ids.length,
  });
  return { ok: true };
}

/** Explicit live launch from View quiz: creates ONE lobby session and returns its code. */
export async function launchQuizLiveFromPreview(
  quizId: string,
  scope: QuizManageScope,
): Promise<{ ok: true; session_id: string; join_code: string; host_href: string } | { error: string }> {
  const auth = await authorizeQuizManage(quizId, scope);
  if (!auth || !auth.permissions.canLaunch) return { error: "You do not have permission to launch a live session." };
  if (auth.quiz.status !== "published") return { error: "Publish this quiz before launching it live." };
  const supabase = auth.supabase;
  const { count } = await supabase.from("quiz_questions").select("id", { count: "exact", head: true }).eq("quiz_id", quizId);
  if (!count) return { error: "This quiz has no questions." };
  const data = await loadQuizPreviewManage(quizId, scope);
  const maxP = data?.max_participants ?? 200;
  let session: { id: string; join_code: string } | null = null;
  for (let i = 0; i < 5 && !session; i += 1) {
    const { data: created, error } = await supabase.from("quiz_sessions").insert({
      quiz_id: quizId,
      organization_id: auth.organizationId,
      host_id: auth.ctx.user.id,
      join_code: genCode(6),
      title: auth.quiz.title,
      mode: "synchronized",
      status: "lobby",
      phase: "waiting",
      admission_open: true,
      require_approval: false,
      settings: defaultLiveSessionSettings(maxP),
    }).select("id, join_code").maybeSingle();
    if (!error && created) session = created as { id: string; join_code: string };
  }
  if (!session) return { error: "The live session could not be created." };
  await audit(auth.ctx, "quiz.live_launched_from_preview", "quiz_sessions", session.id, auth.organizationId, { quiz_id: quizId });
  revalidatePath("/dashboard/sessions");
  return { ok: true, session_id: session.id, join_code: session.join_code, host_href: `/dashboard/sessions/${session.id}/host` };
}

export async function duplicateQuizFromPreview(
  quizId: string,
  scope: QuizManageScope,
): Promise<{ ok: true; href: string } | { error: string }> {
  const auth = await authorizeQuizManage(quizId, scope);
  if (!auth || !auth.permissions.canDuplicate) return { error: "You do not have permission to duplicate this quiz." };
  const supabase = auth.supabase;
  const { data: src } = await supabase.from("quizzes").select("*").eq("id", quizId).eq("organization_id", auth.organizationId).maybeSingle();
  if (!src) return { error: "Quiz not found." };
  const { data: copy } = await supabase.from("quizzes").insert({
    organization_id: auth.organizationId,
    title: `${src.title} (copy)`,
    description: src.description,
    status: "draft",
    settings: src.settings,
    created_by: auth.ctx.user.id,
  }).select("id").maybeSingle();
  if (!copy) return { error: "Could not duplicate this quiz." };
  const { data: qq } = await supabase.from("quiz_questions").select("*").eq("quiz_id", quizId).order("position");
  if (qq?.length) {
    await supabase.from("quiz_questions").insert(
      qq.map((r) => ({ quiz_id: copy.id, question_id: r.question_id, position: r.position, points: r.points, time_limit_seconds: r.time_limit_seconds })),
    );
  }
  await audit(auth.ctx, "quiz.duplicated_from_preview", "quizzes", copy.id, auth.organizationId, { source_quiz_id: quizId });
  revalidatePath("/dashboard/quizzes");
  revalidatePath("/admin/quizzes");
  return { ok: true, href: scope === "admin" ? `/admin/quizzes/${copy.id}/preview` : `/dashboard/quizzes/${copy.id}` };
}
