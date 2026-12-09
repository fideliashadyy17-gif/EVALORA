"use server";

import { audit, fdate, fint, FLASH_COOKIE, fstr, requireSuperAdmin } from "@/lib/admin";
import { isEmail, parseCsv } from "@/lib/csv";
import { attemptDeadline, attemptRows, gradeAttemptDetailed } from "@/lib/exam";
import { isFeatureEnabledFor } from "@/lib/platform";
import { normalizeExamLanguage } from "@/lib/examLanguage";
import { scoreAnswerDetailed } from "@/lib/scoring";
import { computeAttemptScoreWithAdjustments } from "@/lib/scoreAdjustmentsServer";
import { createAdminClient } from "@/lib/supabase/server";
import { resolveAssessmentConfig, resolveExamDefaults } from "@/lib/assessmentConfig";
import { authorizeSecurityRecovery } from "@/lib/examSecurityServer";
import { genCode } from "@/lib/utils";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

type Admin = ReturnType<typeof createAdminClient>;
const EXAM_STATUSES = ["draft", "scheduled", "open", "paused", "closed"] as const;

function safeBack(formData: FormData, fallback = "/admin/examinations") {
  const value = String(formData.get("back") ?? fallback);
  return value.startsWith("/admin/examinations") ? value : fallback;
}

function go(back: string, suffix: string): never {
  redirect(`${back}${back.includes("?") ? "&" : "?"}${suffix}`);
}

async function uniqueExamCode(admin: Admin, exceptExamId?: string) {
  for (let i = 0; i < 16; i++) {
    const code = genCode(8);
    const { data } = await admin.from("exams").select("id").eq("access_code", code).maybeSingle();
    if (!data || data.id === exceptExamId) return code;
  }
  return genCode(10);
}

async function uniqueCandidateCode(
  admin: Admin,
  examId: string,
  reserved = new Set<string>(),
  exceptCandidateId?: string,
) {
  for (let i = 0; i < 20; i++) {
    const code = genCode(8);
    if (reserved.has(code)) continue;
    const { data } = await admin
      .from("exam_candidates")
      .select("id")
      .eq("exam_id", examId)
      .eq("access_code", code)
      .maybeSingle();
    if (!data || data.id === exceptCandidateId) {
      reserved.add(code);
      return code;
    }
  }
  const code = genCode(10);
  reserved.add(code);
  return code;
}

async function loadExam(admin: Admin, examId: string) {
  const { data } = await admin.from("exams").select("*").eq("id", examId).maybeSingle();
  return data;
}

/** Create a complete examination directly from the Owner Control Center. */
export async function createExamAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const back = "/admin/examinations/new";
  const organizationId = fstr(formData, "organization_id", 60);
  const quizId = fstr(formData, "quiz_id", 60);
  const title = fstr(formData, "title", 180);
  if (!organizationId || !quizId || !title) go(back, "e=fields");
  if (!(await isFeatureEnabledFor(ctx, "examinations"))) go(back, "e=module");

  const proctoring = formData.get("proctoring") === "on";
  if (proctoring && !(await isFeatureEnabledFor(ctx, "proctoring"))) go(back, "e=proctoring_module");

  const lockdownEnabled = formData.get("lockdown_enabled") === "on";

  const [{ data: org }, { data: quiz }, { count: questionCount }] = await Promise.all([
    admin.from("organizations").select("id").eq("id", organizationId!).maybeSingle(),
    admin.from("quizzes").select("id, organization_id, status").eq("id", quizId!).maybeSingle(),
    admin.from("quiz_questions").select("id", { count: "exact", head: true }).eq("quiz_id", quizId!),
  ]);
  if (!org) go(back, "e=org");
  if (!quiz || quiz.organization_id !== organizationId) go(back, "e=quiz_org");
  if (quiz!.status !== "published") go(back, "e=quiz_unpublished");
  if (!questionCount) go(back, "e=no_questions");

  const startsAt = fdate(formData, "starts_at");
  const endsAt = fdate(formData, "ends_at");
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) go(back, "e=window");

  const statusRaw = String(formData.get("status") ?? "draft");
  const status = (EXAM_STATUSES as readonly string[]).includes(statusRaw) ? statusRaw : "draft";
  // Configured defaults for the target organization fill in what the operator
  // left blank; an explicit form value always wins.
  const [examDefaults, assessmentCfg] = await Promise.all([
    resolveExamDefaults(organizationId),
    resolveAssessmentConfig(organizationId),
  ]);
  const duration = Math.max(1, Math.min(1440, fint(formData, "duration_minutes") ?? examDefaults.durationMinutes));
  const passMark = Math.max(0, Math.min(100, fint(formData, "pass_mark_percent") ?? assessmentCfg.defaultPassPercent));

  const { data: exam, error } = await admin
    .from("exams")
    .insert({
      organization_id: organizationId,
      quiz_id: quizId,
      title,
      description: fstr(formData, "description", 1500),
      instructions: fstr(formData, "instructions", 6000),
      duration_minutes: duration,
      starts_at: startsAt,
      ends_at: endsAt,
      status,
      settings: {
        proctoring,
        language: normalizeExamLanguage(formData.get("language")) ?? "auto",
        require_screen_share: proctoring && formData.get("require_screen_share") === "on",
        randomize_questions: formData.get("randomize_questions") === "on",
        randomize_options: formData.get("randomize_options") === "on",
        lockdown: {
          enabled: lockdownEnabled,
          require_app: true,
          strict_multi_display: formData.get("lockdown_strict_multi_display") !== "off",
          block_clipboard: formData.get("lockdown_block_clipboard") !== "off",
          min_app_version: "1.0.0",
        },
        pass_mark_percent: passMark,
        results_published: false,
        access_mode: "shared_link",
        identity_fields: [],
        eligible_class_ids: [],
        attempt_policy: "single_resume",
        attempt_mode: "limited",
        max_attempts: 1,
      },
      created_by: ctx.user.id,
    })
    .select("id, access_code, invite_token, access_link")
    .single();
  if (error || !exam) go(back, "e=failed");

  if (proctoring) {
    await admin.from("proctoring_rooms").insert({ exam_id: exam!.id, room_name: `exam-${exam!.id}` });
  }
  await audit(ctx, "exam.created_by_admin", "exams", exam!.id, organizationId, {
    title,
    access_code: exam!.access_code,
    access_link: exam!.access_link,
    status,
    duration_minutes: duration,
  });
  revalidatePath("/admin/examinations");
  revalidatePath("/admin/examinations/invitations");
  redirect(`/admin/examinations/invitations?exam=${exam!.id}&ok=created`);
}

export async function updateExamScheduleAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const examId = String(formData.get("exam_id") ?? "");
  const back = safeBack(formData, `/admin/examinations/schedule?exam=${examId}`);
  const exam = await loadExam(admin, examId);
  if (!exam) go("/admin/examinations/schedule", "e=exam");

  const startsAt = fdate(formData, "starts_at");
  const endsAt = fdate(formData, "ends_at");
  if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) go(back, "e=window");
  const statusRaw = String(formData.get("status") ?? exam!.status);
  const status = (EXAM_STATUSES as readonly string[]).includes(statusRaw) ? statusRaw : exam!.status;

  const { error } = await admin
    .from("exams")
    .update({ starts_at: startsAt, ends_at: endsAt, status })
    .eq("id", examId);
  if (error) go(back, "e=failed");

  await audit(ctx, "exam.schedule_updated", "exams", examId, exam!.organization_id, {
    starts_at: startsAt,
    ends_at: endsAt,
    status,
  });
  revalidatePath("/admin/examinations");
  revalidatePath("/admin/examinations/schedule");
  go(back, "ok=schedule_saved");
}

export async function updateExamTimingAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const examId = String(formData.get("exam_id") ?? "");
  const back = safeBack(formData, `/admin/examinations/time-limits?exam=${examId}`);
  const exam = await loadExam(admin, examId);
  if (!exam) go("/admin/examinations/time-limits", "e=exam");

  const duration = Math.max(1, Math.min(1440, fint(formData, "duration_minutes") ?? exam!.duration_minutes));
  const timingAssessmentCfg = await resolveAssessmentConfig(exam!.organization_id ?? null);
  const storedPassMark = Number(((exam!.settings as Record<string, unknown>) ?? {}).pass_mark_percent);
  const passMark = Math.max(
    0,
    Math.min(
      100,
      fint(formData, "pass_mark_percent")
        ?? (Number.isFinite(storedPassMark) ? storedPassMark : timingAssessmentCfg.defaultPassPercent),
    ),
  );
  const settings = {
    ...((exam!.settings as Record<string, unknown>) ?? {}),
    pass_mark_percent: passMark,
  };

  const { error } = await admin
    .from("exams")
    .update({ duration_minutes: duration, settings })
    .eq("id", examId);
  if (error) go(back, "e=failed");

  await audit(ctx, "exam.timing_updated", "exams", examId, exam!.organization_id, {
    previous_duration_minutes: exam!.duration_minutes,
    duration_minutes: duration,
    pass_mark_percent: passMark,
  });
  revalidatePath("/admin/examinations/time-limits");
  go(back, "ok=timing_saved");
}

/** Grant, replace or remove an authorized per-candidate extension. */
export async function grantAttemptExtensionAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const attemptId = String(formData.get("attempt_id") ?? "");
  const back = safeBack(formData, "/admin/examinations/time-limits");

  const { data: attempt } = await admin
    .from("exam_attempts")
    .select("*, exams(organization_id, duration_minutes, ends_at, title)")
    .eq("id", attemptId)
    .maybeSingle();
  if (!attempt) go(back, "e=attempt");
  if (attempt!.status !== "in_progress") go(back, "e=not_in_progress");

  const requested = fint(formData, "minutes");
  if (requested === null || requested < 0 || requested > 1440) go(back, "e=minutes");
  const mode = String(formData.get("mode") ?? "add");
  const previous = Number(attempt!.extension_minutes ?? 0);
  const next = mode === "set" ? requested! : Math.min(1440, previous + requested!);
  const reason = fstr(formData, "reason", 500);

  const { error } = await admin
    .from("exam_attempts")
    .update({ extension_minutes: next })
    .eq("id", attemptId)
    .eq("status", "in_progress");
  if (error) go(back, "e=failed");

  const exam = attempt!.exams as unknown as { organization_id: string; duration_minutes: number; ends_at: string | null; title: string };
  const deadline = attemptDeadline(exam, attempt!.started_at, next);
  await audit(ctx, "exam.extension_granted", "exam_attempts", attemptId, exam.organization_id, {
    exam_id: attempt!.exam_id,
    candidate_id: attempt!.candidate_id,
    previous_extension_minutes: previous,
    extension_minutes: next,
    mode,
    reason,
    deadline: deadline.toISOString(),
  });
  revalidatePath("/admin/examinations/time-limits");
  revalidatePath("/admin/examinations/monitoring");
  go(back, "ok=extension_saved");
}

/**
 * Organizer/Super Admin pause controls (migration 0098). Both actions call the
 * SAME atomic RPCs the workspace monitor API uses, so a double-click or two
 * admins acting at once can never interleave into a lost reason or a double
 * credit. Every transition is audited through exam_pause_events (written by
 * the API route/RPC caller) and the platform audit log.
 */
export async function pauseExamAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const examId = String(formData.get("exam_id") ?? "");
  const action = String(formData.get("pause_action") ?? "") === "resume" ? "resume" : "pause";
  const back = safeBack(formData, "/admin/examinations/monitoring");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(examId)) go(back, "e=exam");

  const { data: exam } = await admin.from("exams").select("id, organization_id, status, title").eq("id", examId).maybeSingle();
  if (!exam) go(back, "e=exam");
  if (action === "pause" && exam!.status !== "open") go(back, "e=not_open");
  if (action === "resume" && exam!.status !== "paused") go(back, "e=not_paused");

  const { data: result, error } = await admin.rpc("exam_set_pause", { p_exam_id: examId, p_paused: action === "pause" });
  if (error || !result) go(back, "e=failed");
  const outcome = result as { attempts_updated?: number };
  await audit(ctx, action === "pause" ? "exam.paused" : "exam.resumed", "exams", examId, exam!.organization_id, {
    attempts_updated: Number(outcome.attempts_updated ?? 0),
  });
  revalidatePath("/admin/examinations/monitoring");
  revalidatePath("/admin/examinations/schedule");
  go(back, action === "pause" ? "ok=exam_paused" : "ok=exam_resumed");
}

export async function pauseAttemptAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const attemptId = String(formData.get("attempt_id") ?? "");
  const action = String(formData.get("pause_action") ?? "") === "resume" ? "resume" : "pause";
  const back = safeBack(formData, "/admin/examinations/monitoring");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(attemptId)) go(back, "e=attempt");

  const { data: attempt } = await admin
    .from("exam_attempts")
    .select("id, exam_id, status, pause_reasons, exams(organization_id, title)")
    .eq("id", attemptId)
    .maybeSingle();
  if (!attempt) go(back, "e=attempt");
  if (attempt!.status !== "in_progress") go(back, "e=not_in_progress");

  const { data: result, error } = await admin.rpc("exam_attempt_set_pause", {
    p_attempt_id: attemptId,
    p_reason: "student",
    p_paused: action === "pause",
  });
  if (error) go(back, "e=failed");
  const outcome = (result ?? {}) as { credited_minutes?: number; paused?: boolean };
  const exam = attempt!.exams as unknown as { organization_id: string };
  await audit(ctx, action === "pause" ? "exam.attempt_paused" : "exam.attempt_resumed", "exam_attempts", attemptId, exam.organization_id, {
    exam_id: attempt!.exam_id,
    credited_minutes: Number(outcome.credited_minutes ?? 0),
    paused_after: Boolean(outcome.paused),
  });
  revalidatePath("/admin/examinations/monitoring");
  go(back, action === "pause" ? "ok=student_paused" : "ok=student_resumed");
}

export async function addExamCandidateAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const examId = String(formData.get("exam_id") ?? "");
  const back = safeBack(formData, `/admin/examinations/register?exam=${examId}`);
  const exam = await loadExam(admin, examId);
  if (!exam) go("/admin/examinations/register", "e=exam");

  const fullName = fstr(formData, "full_name", 160);
  const email = fstr(formData, "email", 180)?.toLowerCase() ?? null;
  const candidateRef = fstr(formData, "candidate_ref", 80);
  if (!fullName) go(back, "e=name");
  if (email && !isEmail(email)) go(back, "e=email");

  const { data, error } = await admin
    .from("exam_candidates")
    .insert({
      exam_id: examId,
      full_name: fullName,
      email,
      candidate_ref: candidateRef,
      access_code: await uniqueCandidateCode(admin, examId),
    })
    .select("id, access_code")
    .single();
  if (error || !data) go(back, "e=failed");

  await audit(ctx, "exam.candidate_registered", "exam_candidates", data!.id, exam!.organization_id, {
    exam_id: examId,
    full_name: fullName,
    access_code: data!.access_code,
  });
  revalidatePath("/admin/examinations/candidates");
  revalidatePath("/admin/examinations/register");
  go(back, "ok=candidate_added");
}

/**
 * Bulk candidate import. Accepts either a headed CSV
 * (full_name,email,candidate_ref) or simple lines in the same order.
 * Excel users can save/export their sheet as CSV and use the same file.
 */
export async function importExamCandidatesAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const examId = String(formData.get("exam_id") ?? "");
  const back = safeBack(formData, `/admin/examinations/register?exam=${examId}`);
  const exam = await loadExam(admin, examId);
  if (!exam) go("/admin/examinations/register", "e=exam");

  const text = String(formData.get("csv") ?? formData.get("bulk") ?? "");
  if (!text.trim()) go(back, "e=empty_csv");
  const parsed = parseCsv(text).filter((row) => row.some((cell) => cell.trim()));
  if (parsed.length === 0) go(back, "e=empty_csv");
  if (parsed.length > 1001) go(back, "e=too_many");

  const normalizedHeader = parsed[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  const hasHeader = normalizedHeader.includes("full_name") || normalizedHeader.includes("name");
  const sourceRows = hasHeader ? parsed.slice(1) : parsed;
  const col = (row: string[], names: string[], fallback: number) => {
    if (hasHeader) {
      for (const name of names) {
        const index = normalizedHeader.indexOf(name);
        if (index >= 0) return (row[index] ?? "").trim();
      }
    }
    return (row[fallback] ?? "").trim();
  };

  const { data: existing } = await admin
    .from("exam_candidates")
    .select("email, candidate_ref, access_code")
    .eq("exam_id", examId)
    .limit(10000);
  const existingEmails = new Set((existing ?? []).map((c) => c.email?.toLowerCase()).filter(Boolean));
  const existingRefs = new Set((existing ?? []).map((c) => c.candidate_ref).filter(Boolean));
  const reservedCodes = new Set((existing ?? []).map((c) => c.access_code));
  const seenEmails = new Set<string>();
  const seenRefs = new Set<string>();
  const errors: string[] = [];
  const rows: Record<string, unknown>[] = [];

  for (let i = 0; i < sourceRows.length; i++) {
    const line = i + (hasHeader ? 2 : 1);
    const row = sourceRows[i];
    const fullName = col(row, ["full_name", "name", "candidate"], 0).slice(0, 160);
    const email = col(row, ["email", "email_address"], 1).toLowerCase().slice(0, 180) || null;
    const ref = col(row, ["candidate_ref", "ref", "reference", "student_ref", "class"], 2).slice(0, 80) || null;
    if (!fullName) {
      errors.push(`Row ${line}: missing full name`);
      continue;
    }
    if (email && !isEmail(email)) {
      errors.push(`Row ${line}: invalid email`);
      continue;
    }
    if (email && (existingEmails.has(email) || seenEmails.has(email))) {
      errors.push(`Row ${line}: email already registered for this exam`);
      continue;
    }
    if (ref && (existingRefs.has(ref) || seenRefs.has(ref))) {
      errors.push(`Row ${line}: reference already registered for this exam`);
      continue;
    }
    if (email) seenEmails.add(email);
    if (ref) seenRefs.add(ref);
    rows.push({
      exam_id: examId,
      full_name: fullName,
      email,
      candidate_ref: ref,
      access_code: await uniqueCandidateCode(admin, examId, reservedCodes),
    });
  }

  let inserted = 0;
  if (rows.length) {
    const { data, error } = await admin.from("exam_candidates").insert(rows).select("id");
    if (error) errors.push(`Database error: ${error.message}`);
    else inserted = data?.length ?? 0;
  }

  await audit(ctx, "exam.candidates_imported", "exams", examId, exam!.organization_id, {
    inserted,
    skipped: errors.length,
  });
  const store = await cookies();
  store.set(
    FLASH_COOKIE,
    encodeURIComponent(
      `Candidate import: ${inserted} registered, ${errors.length} skipped.${errors.length ? ` ${errors.slice(0, 12).join(" · ")}` : ""}`,
    ),
    { httpOnly: true, sameSite: "lax", path: "/admin", maxAge: 180 },
  );
  revalidatePath("/admin/examinations/candidates");
  revalidatePath("/admin/examinations/register");
  go(back, "ok=import_done");
}

export async function regenerateCandidateCodeAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const candidateId = String(formData.get("candidate_id") ?? "");
  const back = safeBack(formData, "/admin/examinations/codes");
  const { data: candidate } = await admin
    .from("exam_candidates")
    .select("*, exams(organization_id)")
    .eq("id", candidateId)
    .maybeSingle();
  if (!candidate) go(back, "e=candidate");
  if (candidate!.status === "submitted") go(back, "e=submitted");

  const code = await uniqueCandidateCode(admin, candidate!.exam_id, new Set(), candidateId);
  const { error } = await admin.from("exam_candidates").update({ access_code: code }).eq("id", candidateId);
  if (error) go(back, "e=failed");

  await audit(ctx, "exam.candidate_code_regenerated", "exam_candidates", candidateId,
    (candidate!.exams as unknown as { organization_id: string } | null)?.organization_id, {
      exam_id: candidate!.exam_id,
      previous_code: candidate!.access_code,
      access_code: code,
    });
  revalidatePath("/admin/examinations/codes");
  go(back, "ok=candidate_code_regenerated");
}

export async function regenerateExamCodeAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const examId = String(formData.get("exam_id") ?? "");
  const back = safeBack(formData, "/admin/examinations/codes");
  if (formData.get("confirm") !== "on") go(back, "e=confirm");
  const exam = await loadExam(admin, examId);
  if (!exam) go(back, "e=exam");

  const code = await uniqueExamCode(admin, examId);
  const { error } = await admin.from("exams").update({ access_code: code }).eq("id", examId);
  if (error) go(back, "e=failed");
  await audit(ctx, "exam.access_code_regenerated", "exams", examId, exam!.organization_id, {
    previous_code: exam!.access_code,
    access_code: code,
  });
  revalidatePath("/admin/examinations/codes");
  go(back, "ok=exam_code_regenerated");
}

export async function removeExamCandidateAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const candidateId = String(formData.get("candidate_id") ?? "");
  const back = safeBack(formData, "/admin/examinations/candidates");
  if (formData.get("confirm") !== "on") go(back, "e=confirm");

  const { data: candidate } = await admin
    .from("exam_candidates")
    .select("*, exams(organization_id)")
    .eq("id", candidateId)
    .maybeSingle();
  if (!candidate) go(back, "e=candidate");
  const { count: attemptCount } = await admin
    .from("exam_attempts")
    .select("id", { count: "exact", head: true })
    .eq("candidate_id", candidateId);
  if (attemptCount) go(back, "e=attempt_exists");

  await admin.from("exam_candidates").delete().eq("id", candidateId);
  await audit(ctx, "exam.candidate_removed", "exam_candidates", candidateId,
    (candidate!.exams as unknown as { organization_id: string } | null)?.organization_id, {
      exam_id: candidate!.exam_id,
      full_name: candidate!.full_name,
    });
  revalidatePath("/admin/examinations/candidates");
  go(back, "ok=candidate_removed");
}

export async function markExamAnswerAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const answerId = String(formData.get("answer_id") ?? "");
  const back = safeBack(formData, "/admin/examinations/marking");

  const { data: answer, error: answerError } = await admin
    .from("exam_answers")
    .select("*, questions(organization_id, points, type), exam_attempts!inner(id, exam_id, status, max_score, exams(organization_id, quiz_id))")
    .eq("id", answerId)
    .maybeSingle();
  if (answerError || !answer) go(back, "e=answer");

  const attempt = answer!.exam_attempts as unknown as {
    id: string;
    exam_id: string;
    status: string;
    max_score: number | null;
    exams: { organization_id: string; quiz_id: string | null } | null;
  };
  const question = answer!.questions as unknown as { organization_id: string; points: number; type: string } | null;
  const gradingStatus = String((answer as Record<string, unknown>).grading_status ?? "");
  // This first-mark path is deliberately reserved for genuinely manual
  // constructed responses. Typed assess-parts answers are auto-scored (with
  // partial credit) and can only be changed through the audited moderation
  // workflow, preserving the server-scored result as the starting evidence.
  const manualEligible = question?.type === "open_ended" ||
    gradingStatus === "not_graded" || gradingStatus === "grading_failed";
  if (!attempt || !attempt.exams?.quiz_id || !question || question.organization_id !== attempt.exams.organization_id || !manualEligible) go(back, "e=answer");
  if (!["submitted", "auto_submitted", "marked"].includes(attempt.status)) go(back, "e=in_progress");
  const { data: paperQuestion, error: paperError } = await admin.from("quiz_questions").select("id, points")
    .eq("quiz_id", attempt.exams!.quiz_id!).eq("question_id", answer!.question_id).maybeSingle();
  if (paperError || !paperQuestion || (answer!.quiz_question_id && answer!.quiz_question_id !== paperQuestion.id)) go(back, "e=answer");
  const maxPoints = Number(paperQuestion!.points ?? question!.points);
  const rawPoints = String(formData.get("points") ?? "").trim();
  const points = rawPoints ? Number(rawPoints) : NaN;
  if (!Number.isFinite(maxPoints) || maxPoints < 0 || !Number.isFinite(points) || points < 0 || points > maxPoints) go(back, "e=points");
  const note = fstr(formData, "note", 1000);

  const { data: updated, error } = await admin
    .from("exam_answers")
    .update({
      points_awarded: points,
      is_correct: points > 0,
      marked_by: ctx.user.id,
      marker_note: note,
      grading_status: "human_graded",
      grading_note: note || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", answerId).eq("attempt_id", attempt.id).select("id").maybeSingle();
  if (error || !updated) go(back, "e=failed");

  const metadata = { exam_id: attempt.exam_id, attempt_id: attempt.id, points_awarded: points, max_points: maxPoints };
  const reportPartial = async (): Promise<never> => {
    await audit(ctx, "exam.answer_marked_by_admin_total_unconfirmed", "exam_answers", answerId, attempt.exams!.organization_id, metadata);
    revalidatePath("/admin/examinations/marking");
    revalidatePath("/admin/examinations/results");
    return go(back, "e=partial");
  };
  const { data: allAnswers, error: answersError } = await admin
    .from("exam_answers")
    .select("points_awarded, is_correct, grading_status")
    .eq("attempt_id", attempt.id);
  if (answersError || !allAnswers) return reportPartial();
  const rawTotal = Math.round(allAnswers.reduce((sum, a) => sum + Number(a.points_awarded ?? 0), 0) * 100) / 100;
  const total = await computeAttemptScoreWithAdjustments(admin, attempt.id, rawTotal, attempt.max_score);
  // An unanswered question is resolved evidence (a confirmed zero), not work
  // waiting for a marker. It must not keep the attempt unmarked forever.
  const unresolved = allAnswers.filter((a) => a.is_correct === null && a.grading_status !== "unanswered").length;
  const allMarked = allAnswers.length > 0 && unresolved === 0;
  const { data: updatedAttempt, error: totalError } = await admin
    .from("exam_attempts")
    .update({
      score: total,
      ...(allMarked ? { status: "marked", grading_status: "graded", pending_manual_count: 0 } : { pending_manual_count: unresolved }),
    })
    .eq("id", attempt.id).eq("exam_id", attempt.exam_id).in("status", ["submitted", "auto_submitted", "marked"])
    .select("id").maybeSingle();
  if (totalError || !updatedAttempt) return reportPartial();

  await audit(ctx, "exam.answer_marked_by_admin", "exam_answers", answerId, attempt.exams!.organization_id, {
    ...metadata,
    attempt_marked: allMarked,
  });
  revalidatePath("/admin/examinations/marking");
  revalidatePath("/admin/examinations/results");
  go(back, "ok=marked");
}

export async function setExamResultsPublishedAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const examId = String(formData.get("exam_id") ?? "");
  const back = safeBack(formData, `/admin/examinations/results?exam=${examId}`);
  const exam = await loadExam(admin, examId);
  if (!exam) go("/admin/examinations/results", "e=exam");

  const published = String(formData.get("published") ?? "") === "1";
  const currentSettings = ((exam!.settings as Record<string, unknown> | null) ?? {});
  // Mandatory workflow: publication requires prior validation (stage 6 → 7).
  if (published && currentSettings.results_validated !== true) {
    go(back, "e=validation_required");
  }
  const settings = {
    ...currentSettings,
    results_published: published,
  };
  const { error } = await admin.from("exams").update({ settings }).eq("id", examId);
  if (error) go(back, "e=failed");

  await audit(ctx, published ? "exam.results_published" : "exam.results_unpublished", "exams", examId, exam!.organization_id, {
    source: "admin",
    validated: currentSettings.results_validated === true,
  });
  revalidatePath("/admin/examinations/results");
  go(back, published ? "ok=results_published" : "ok=results_unpublished");
}

/** Stage 6 — Super Admin validation before publication (audited, stamped). */
export async function validateExamResultsAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const examId = String(formData.get("exam_id") ?? "");
  const back = safeBack(formData, `/admin/examinations/results?exam=${examId}`);
  const exam = await loadExam(admin, examId);
  if (!exam) go("/admin/examinations/results", "e=exam");
  const currentSettings = ((exam!.settings as Record<string, unknown> | null) ?? {});
  if (currentSettings.results_published === true) go(back, "e=validation_published");
  const settings = {
    ...currentSettings,
    results_validated: true,
    results_validated_by: ctx.user.id,
    results_validated_at: new Date().toISOString(),
  };
  const { error } = await admin.from("exams").update({ settings }).eq("id", examId);
  if (error) go(back, "e=failed");
  await audit(ctx, "exam.results_validated", "exams", examId, exam!.organization_id, { source: "admin" });
  revalidatePath("/admin/examinations/results");
  go(back, "ok=results_validated");
}

export async function reviewProctoringIncidentAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const incidentId = String(formData.get("incident_id") ?? "");
  const status = String(formData.get("status") ?? "");
  const back = safeBack(formData, "/admin/examinations/monitoring");
  if (!["open", "valid", "invalid", "investigating"].includes(status)) go(back, "e=status");

  const { data: incident } = await admin
    .from("proctoring_incidents")
    .select("*, exams(organization_id)")
    .eq("id", incidentId)
    .maybeSingle();
  if (!incident) go(back, "e=incident");

  const { error } = await admin
    .from("proctoring_incidents")
    .update({ status, reviewed_by: ctx.user.id })
    .eq("id", incidentId);
  if (error) go(back, "e=failed");

  await audit(ctx, "exam.proctoring_incident_reviewed", "proctoring_incidents", incidentId,
    (incident!.exams as unknown as { organization_id: string } | null)?.organization_id, {
      exam_id: incident!.exam_id,
      status,
    });
  revalidatePath("/admin/examinations/monitoring");
  revalidatePath("/admin/proctoring");
  go(back, "ok=incident_reviewed");
}

export async function updateExamLockdownAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const examId = fstr(formData, "id", 60) ?? fstr(formData, "exam_id", 60);
  const back = safeBack(formData);
  if (!examId) go(back, "e=not_found");

  const enabled = formData.get("lockdown_enabled") === "on";
  const strictMultiDisplay = formData.get("lockdown_strict_multi_display") === "on";
  const blockClipboard = formData.get("lockdown_block_clipboard") === "on";

  const { data: exam, error: readError } = await admin
    .from("exams")
    .select("id, organization_id, title, settings")
    .eq("id", examId)
    .maybeSingle();

  if (readError || !exam) go(back, "e=not_found");

  const currentSettings = (exam.settings ?? {}) as Record<string, unknown>;
  const updatedSettings = {
    ...currentSettings,
    lockdown: {
      enabled,
      require_app: true,
      strict_multi_display: strictMultiDisplay,
      block_clipboard: blockClipboard,
      min_app_version: "1.0.0",
    },
  };

  const { error: updateError } = await admin.from("exams").update({ settings: updatedSettings }).eq("id", examId);
  if (updateError) go(back, "e=failed");

  await audit(ctx, "exam.lockdown_updated_by_admin", "exams", examId, exam.organization_id, {
    title: exam.title,
    lockdown_enabled: enabled,
  });

  revalidatePath("/admin/examinations");
  revalidatePath(`/dashboard/exams/${examId}`);
  redirect(`${back}${back.includes("?") ? "&" : "?"}ok=lockdown`);
}

export async function deleteExamAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const examId = fstr(formData, "id", 60) ?? fstr(formData, "exam_id", 60);
  const back = safeBack(formData);
  if (!examId) go(back, "e=not_found");

  // Strictly protect official platform benchmark examinations
  if (examId === "cd000000-0000-4000-8000-000000000002" || examId === "ce000000-0000-4000-8000-000000000002") {
    go(back, "e=protected_benchmark");
  }

  const { data: exam, error: examError } = await admin
    .from("exams")
    .select("id, title, organization_id, settings")
    .eq("id", examId)
    .maybeSingle();

  if (examError || !exam) go(back, "e=not_found");

  // Check whether candidate attempts or submissions exist
  const { count: attemptCount } = await admin
    .from("exam_attempts")
    .select("id", { count: "exact", head: true })
    .eq("exam_id", examId);

  const attempts = attemptCount ?? 0;

  if (attempts === 0) {
    // Empty exam without attempts: perform clean permanent deletion of empty
    // shell & links. Best-effort, and never silent: the migration cascade would
    // remove most of these anyway, so a failure is logged, not fatal.
    for (const table of ["proctoring_rooms", "exam_rubric_links", "exam_candidates", "exam_messages", "exam_presence"]) {
      const { error } = await admin.from(table).delete().eq("exam_id", examId);
      if (error) {
        console.warn(
          `[admin/examinations] pre-delete cleanup of ${table} for ${examId} failed: ${error.code ?? "no-code"} ${error.message ?? ""}`,
        );
      }
    }

    const { error: delError } = await admin.from("exams").delete().eq("id", examId);
    // Never let a refused delete look like a completed one: the row is still
    // there, so say which failure it was instead of redirecting silently.
    if (delError) {
      console.error(
        `[admin/examinations] permanent delete refused for ${examId}: ${delError.code ?? "no-code"} ${delError.message ?? ""}`,
      );
      go(back, "e=delete_failed");
    }

    await audit(ctx, "exam.deleted_permanent_by_admin", "exams", examId, exam.organization_id, {
      title: exam.title,
      attempts: 0,
    });

    revalidatePath("/admin/examinations");
    revalidatePath("/dashboard/exams");
    redirect(`${back}${back.includes("?") ? "&" : "?"}ok=deleted`);
  } else {
    // Exam contains historical student submissions/grades:
    // Safe soft-delete / archival to protect academic records from cascading deletion!
    const currentSettings = (exam.settings ?? {}) as Record<string, unknown>;
    const now = new Date().toISOString();

    const { error: archiveError } = await admin
      .from("exams")
      .update({
        deleted_at: now,
        deleted_by: ctx.user.id,
        deletion_reason: "Archived via Owner Control Center exam deletion",
        status: "closed",
        settings: {
          ...currentSettings,
          archived: true,
          deleted: true,
          deleted_at: now,
          deleted_by: ctx.user.id,
        },
      })
      .eq("id", examId);

    if (archiveError) {
      console.error(
        `[admin/examinations] archive refused for ${examId}: ${archiveError.code ?? "no-code"} ${archiveError.message ?? ""}`,
      );
      go(back, "e=archive_failed");
    }

    await audit(ctx, "exam.archived_by_admin", "exams", examId, exam.organization_id, {
      title: exam.title,
      attempts,
    });

    revalidatePath("/admin/examinations");
    revalidatePath("/dashboard/exams");
    redirect(`${back}${back.includes("?") ? "&" : "?"}ok=archived`);
  }
}

/**
 * Super Admin auditable regrading of a single candidate attempt.
 * Evaluates all objective and mathematical equivalence answers using the latest engine,
 * preserves human marker overrides, and records history in grade_change_log and audit_logs.
 */
export async function regradeAttemptAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const attemptId = String(formData.get("attempt_id") ?? "");
  const back = safeBack(formData, "/admin/examinations/results");
  const note = fstr(formData, "note", 500);

  if (!attemptId) go(back, "e=attempt");

  const { data: attempt, error: attemptError } = await admin
    .from("exam_attempts")
    .select("id, exam_id, status, score, max_score, question_order, exams!inner(id, organization_id, quiz_id, settings)")
    .eq("id", attemptId)
    .maybeSingle();

  if (attemptError || !attempt) go(back, "e=attempt");
  if (attempt.status === "in_progress") go(back, "e=in_progress");

  const exam = attempt.exams as unknown as {
    id: string;
    organization_id: string;
    quiz_id: string | null;
    settings: Record<string, unknown> | null;
  };

  if (!exam.quiz_id) go(back, "e=exam");

  const rows = await attemptRows(admin, {
    quiz_id: exam.quiz_id,
    settings: (exam.settings ?? {}) as Record<string, unknown>,
  }, {
    id: attempt.id,
    question_order: attempt.question_order,
  });

  const previousScore = attempt.score !== null ? Number(attempt.score) : null;
  const summary = await gradeAttemptDetailed(admin, attempt.id, rows);
  const adjustedScore = await computeAttemptScoreWithAdjustments(admin, attempt.id, summary.score, summary.max);

  const allMarked = summary.ungradedCount === 0 && summary.failedCount === 0;
  const { data: updatedAttempt, error: updateError } = await admin
    .from("exam_attempts")
    .update({
      score: adjustedScore,
      max_score: summary.max,
      status: "marked",
      grading_status: allMarked ? "graded" : "pending_manual",
      pending_manual_count: summary.ungradedCount + summary.failedCount,
    })
    .eq("id", attempt.id)
    .select("id, score")
    .maybeSingle();

  if (updateError || !updatedAttempt) go(back, "e=failed");

  await audit(ctx, "exam.attempt_regraded_by_admin", "exam_attempts", attempt.id, exam.organization_id, {
    exam_id: exam.id,
    attempt_id: attempt.id,
    previous_score: previousScore,
    new_score: adjustedScore,
    max_score: summary.max,
    auto_score: summary.autoScore,
    score_changed: previousScore !== adjustedScore,
    note: note || "Super Admin regrade with latest mathematical equivalence rules",
  });

  revalidatePath("/admin/examinations/results");
  revalidatePath("/admin/examinations/marking");
  revalidatePath("/admin/myp-results");
  revalidatePath(`/admin/myp-results/${attempt.id}`);
  revalidatePath(`/admin/examinations/attempts/${attempt.id}/script`);

  go(back, "ok=regraded");
}

/**
 * Super Admin auditable regrading of all submitted attempts on an examination.
 * Idempotently evaluates objective answers, synchronizes scores, and logs audit events.
 */
export async function regradeExamAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const examId = String(formData.get("exam_id") ?? "");
  const back = safeBack(formData, "/admin/examinations/results");
  const note = fstr(formData, "note", 500);

  if (!examId) go(back, "e=exam");

  const { data: exam, error: examError } = await admin
    .from("exams")
    .select("id, organization_id, quiz_id, settings, title")
    .eq("id", examId)
    .maybeSingle();

  if (examError || !exam || !exam.quiz_id) go(back, "e=exam");

  const { data: attempts, error: attemptsError } = await admin
    .from("exam_attempts")
    .select("id, status, score, question_order")
    .eq("exam_id", examId)
    .in("status", ["submitted", "auto_submitted", "marked"]);

  if (attemptsError || !attempts) go(back, "e=failed");

  let regradedCount = 0;
  let changedScoreCount = 0;

  for (const att of attempts) {
    try {
      const rows = await attemptRows(admin, {
        quiz_id: exam.quiz_id,
        settings: (exam.settings ?? {}) as Record<string, unknown>,
      }, {
        id: att.id,
        question_order: att.question_order,
      });

      const prevScore = att.score !== null ? Number(att.score) : null;
      const summary = await gradeAttemptDetailed(admin, att.id, rows);
      const adjustedScore = await computeAttemptScoreWithAdjustments(admin, att.id, summary.score, summary.max);
      const allMarked = summary.ungradedCount === 0 && summary.failedCount === 0;

      await admin
        .from("exam_attempts")
        .update({
          score: adjustedScore,
          max_score: summary.max,
          status: "marked",
          grading_status: allMarked ? "graded" : "pending_manual",
          pending_manual_count: summary.ungradedCount + summary.failedCount,
        })
        .eq("id", att.id);

      regradedCount++;
      if (prevScore !== adjustedScore) {
        changedScoreCount++;
      }
    } catch {
      // Continue regrading other attempts if one encounters an issue
    }
  }

  await audit(ctx, "exam.exam_regraded_by_admin", "exams", exam.id, exam.organization_id, {
    exam_id: exam.id,
    title: exam.title,
    attempts_regraded: regradedCount,
    scores_changed: changedScoreCount,
    note: note || "Super Admin bulk regrade with latest mathematical equivalence rules",
  });

  revalidatePath("/admin/examinations/results");
  revalidatePath("/admin/examinations/marking");
  revalidatePath("/admin/myp-results");

  go(back, "ok=exam_regraded");
}

/**
 * Super Admin manual mark adjustment & override on any individual question in an answer sheet.
 * Awards full or partial marks, overrides auto-grading decisions, records the reason in
 * grade_change_log and audit_logs, and automatically recalculates the final exam score.
 */
export async function overrideAnswerMarkAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const attemptId = String(formData.get("attempt_id") ?? "");
  const questionId = String(formData.get("question_id") ?? "");
  const answerId = String(formData.get("answer_id") ?? "");
  const back = safeBack(formData, `/admin/examinations/attempts/${attemptId}/script`);

  if (!attemptId || !questionId) go(back, "e=missing_params");

  const { data: attempt, error: attemptError } = await admin
    .from("exam_attempts")
    .select("id, exam_id, status, score, max_score, exams!inner(id, organization_id, quiz_id, settings)")
    .eq("id", attemptId)
    .maybeSingle();

  if (attemptError || !attempt) go(back, "e=attempt");

  const exam = attempt.exams as unknown as {
    id: string;
    organization_id: string;
    quiz_id: string | null;
  };

  let maxPoints = 0;
  if (exam.quiz_id) {
    const { data: qq } = await admin
      .from("quiz_questions")
      .select("points")
      .eq("quiz_id", exam.quiz_id)
      .eq("question_id", questionId)
      .maybeSingle();
    if (qq && qq.points !== null) maxPoints = Number(qq.points);
  }
  if (!maxPoints) {
    const { data: q } = await admin.from("questions").select("points").eq("id", questionId).maybeSingle();
    maxPoints = Number(q?.points ?? 1);
  }

  const rawPoints = String(formData.get("points") ?? "").trim();
  const points = Number(rawPoints);
  if (!Number.isFinite(points) || points < 0 || points > maxPoints) {
    go(back, "e=invalid_points");
  }

  const reason = fstr(formData, "reason", 1000) || fstr(formData, "note", 1000) || "Super Admin manual mark override";

  let targetAnswerId = answerId;
  let previousPoints: number | null = null;
  if (targetAnswerId) {
    const { data: existing } = await admin.from("exam_answers").select("id, points_awarded").eq("id", targetAnswerId).maybeSingle();
    if (existing) {
      previousPoints = existing.points_awarded !== null ? Number(existing.points_awarded) : null;
    }
  } else {
    const { data: existing } = await admin
      .from("exam_answers")
      .select("id, points_awarded")
      .eq("attempt_id", attemptId)
      .eq("question_id", questionId)
      .maybeSingle();
    if (existing) {
      targetAnswerId = existing.id;
      previousPoints = existing.points_awarded !== null ? Number(existing.points_awarded) : null;
    }
  }

  const now = new Date().toISOString();
  if (targetAnswerId) {
    const { error: updateErr } = await admin
      .from("exam_answers")
      .update({
        points_awarded: points,
        is_correct: points > 0,
        grading_status: "human_graded",
        marked_by: ctx.user.id,
        marker_note: reason,
        grading_note: reason,
        updated_at: now,
      })
      .eq("id", targetAnswerId);
    if (updateErr) go(back, "e=save_failed");
  } else {
    const { data: inserted, error: insertErr } = await admin
      .from("exam_answers")
      .insert({
        attempt_id: attemptId,
        question_id: questionId,
        answer: {},
        points_awarded: points,
        is_correct: points > 0,
        grading_status: "human_graded",
        marked_by: ctx.user.id,
        marker_note: reason,
        grading_note: reason,
        created_at: now,
        updated_at: now,
      })
      .select("id")
      .single();
    if (insertErr || !inserted) go(back, "e=save_failed");
    targetAnswerId = inserted.id;
  }

  const { data: allAnswers } = await admin
    .from("exam_answers")
    .select("points_awarded, is_correct, grading_status")
    .eq("attempt_id", attemptId);

  const rawTotalScore = Math.round(((allAnswers ?? []).reduce((sum, a) => sum + Number(a.points_awarded ?? 0), 0)) * 100) / 100;
  const totalScore = await computeAttemptScoreWithAdjustments(admin, attemptId, rawTotalScore, attempt.max_score);
  const unresolved = (allAnswers ?? []).filter((a) => a.is_correct === null && a.grading_status !== "unanswered").length;

  await admin
    .from("exam_attempts")
    .update({
      score: totalScore,
      status: "marked",
      grading_status: unresolved === 0 ? "graded" : "pending_manual",
      pending_manual_count: unresolved,
    })
    .eq("id", attemptId);

  await audit(ctx, "exam.answer_overridden_by_super_admin", "exam_answers", targetAnswerId, exam.organization_id, {
    attempt_id: attemptId,
    exam_id: exam.id,
    question_id: questionId,
    previous_points: previousPoints,
    new_points: points,
    max_points: maxPoints,
    new_total_score: totalScore,
    reason,
  });

  revalidatePath("/admin/examinations/results");
  revalidatePath("/admin/examinations/marking");
  revalidatePath(`/admin/myp-results/${attemptId}`);
  revalidatePath(`/admin/examinations/attempts/${attemptId}/script`);

  go(back, "ok=mark_overridden");
}

/**
 * Super Admin single question regrade on one candidate attempt.
 * Evaluates just this question using the latest scoring engine, updates exam_answers,
 * recalculates total attempt score, and records audit trail.
 */
export async function regradeSingleQuestionAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const attemptId = String(formData.get("attempt_id") ?? "");
  const questionId = String(formData.get("question_id") ?? "");
  const back = safeBack(formData, `/admin/examinations/attempts/${attemptId}/script`);

  if (!attemptId || !questionId) go(back, "e=missing_params");

  const { data: attempt, error: attemptError } = await admin
    .from("exam_attempts")
    .select("id, exam_id, status, score, max_score, question_order, exams!inner(id, organization_id, quiz_id, settings)")
    .eq("id", attemptId)
    .maybeSingle();

  if (attemptError || !attempt || !attempt.exams) go(back, "e=attempt");

  const exam = attempt.exams as unknown as {
    id: string;
    organization_id: string;
    quiz_id: string | null;
    settings: Record<string, unknown> | null;
  };

  if (!exam.quiz_id) go(back, "e=exam");

  const rows = await attemptRows(admin, {
    quiz_id: exam.quiz_id,
    settings: (exam.settings ?? {}) as Record<string, unknown>,
  }, {
    id: attempt.id,
    question_order: attempt.question_order,
  });

  const targetRow = rows.find((r) => r.questions.id === questionId);
  if (!targetRow) go(back, "e=question_not_in_exam");

  const { data: answerRow } = await admin
    .from("exam_answers")
    .select("*")
    .eq("attempt_id", attemptId)
    .eq("question_id", questionId)
    .maybeSingle();

  if (answerRow && answerRow.answer) {
    const detail = scoreAnswerDetailed(
      { type: targetRow.questions.type, points: targetRow.questions.points, config: targetRow.questions.config },
      targetRow.questions.question_options,
      answerRow.answer as Record<string, unknown>,
      targetRow.points,
    );

    await admin
      .from("exam_answers")
      .update({
        points_awarded: detail.points,
        is_correct: detail.isCorrect,
        grading_status: "auto_graded",
        grading_note: detail.points === targetRow.points ? "Full marks awarded by auto-grader" : detail.points > 0 ? "Partial marks awarded by auto-grader" : "0 marks awarded by auto-grader",
        part_scores: { parts: detail.perPart, structured: detail.structured },
        updated_at: new Date().toISOString(),
      })
      .eq("id", answerRow.id);
  }

  const { data: allAnswers } = await admin
    .from("exam_answers")
    .select("points_awarded, is_correct, grading_status")
    .eq("attempt_id", attemptId);

  const rawTotalScore = Math.round(((allAnswers ?? []).reduce((sum, a) => sum + Number(a.points_awarded ?? 0), 0)) * 100) / 100;
  const totalScore = await computeAttemptScoreWithAdjustments(admin, attemptId, rawTotalScore, attempt.max_score);
  const unresolved = (allAnswers ?? []).filter((a) => a.is_correct === null && a.grading_status !== "unanswered").length;

  await admin
    .from("exam_attempts")
    .update({
      score: totalScore,
      status: "marked",
      grading_status: unresolved === 0 ? "graded" : "pending_manual",
      pending_manual_count: unresolved,
    })
    .eq("id", attemptId);

  await audit(ctx, "exam.question_regraded_by_admin", "exam_answers", answerRow?.id ?? questionId, exam.organization_id, {
    attempt_id: attemptId,
    exam_id: exam.id,
    question_id: questionId,
    new_total_score: totalScore,
  });

  revalidatePath(`/admin/examinations/attempts/${attemptId}/script`);
  revalidatePath("/admin/examinations/results");

  go(back, "ok=question_regraded");
}


/**
 * Super Admin cross-organization CONTINUE EXAM / RESTART EXAM.
 *
 * The incident's own organization is passed into the recovery helper and every
 * audit row. No organization filter is applied to the lookup: this is the one
 * explicitly cross-tenant surface, and it remains requireSuperAdmin()-gated.
 */
export async function authorizeSecurityRecoveryAsAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const incidentId = String(formData.get("incident_id") ?? "");
  const operation = String(formData.get("operation") ?? "");
  const back = safeBack(formData, "/admin/examinations/monitoring");
  if (!/^[0-9a-f-]{36}$/i.test(incidentId) || !["continue", "restart"].includes(operation)) {
    go(back, "security_error=invalid");
  }
  const result = await authorizeSecurityRecovery(admin, {
    incidentId,
    operation: operation as "continue" | "restart",
    actorId: ctx.user.id,
    organizationId: null,
    isSuperAdmin: true,
  });
  if (!result.ok) go(back, `security_error=${encodeURIComponent(result.error ?? "failed")}`);
  revalidatePath("/admin/examinations/monitoring");
  revalidatePath("/admin/proctoring");
  go(back, `security_ok=${result.operation}`);
}
