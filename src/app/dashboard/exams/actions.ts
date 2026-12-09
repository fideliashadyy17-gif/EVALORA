"use server";

import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { normalizeExamLanguage } from "@/lib/examLanguage";
import { createExaminationFromForm } from "@/lib/services/examinationCreation";
import { validateSheetDraft } from "@/lib/formulaLibrary";
import { isPlanLimitError, withinLimit } from "@/lib/entitlements";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { moduleEnabled } from "@/lib/modules";
import { audit } from "@/lib/admin";
import { resolveAssessmentConfig, resolveExamDefaults } from "@/lib/assessmentConfig";
import { AiMarkingError, describeAiMarking, suggestCriterionMarks, type MarkingCriterion } from "@/lib/ai-marking";
import { computeAttemptScoreWithAdjustments } from "@/lib/scoreAdjustmentsServer";
import { canAuthorInClassSubject } from "@/lib/teachingAssignments";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { authorizeSecurityRecovery } from "@/lib/examSecurityServer";
import { genCode } from "@/lib/utils";
import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

/**
 * Workspace wizard: create a draft examination from a published paper.
 *
 * The body of this action moved into `lib/services/examinationCreation.ts` when
 * the AI core needed to create examinations as well. This action keeps its exact
 * behaviour — the same guards, in the same order, with the same redirect codes
 * — but no longer owns the logic, so the assistant and the agent cannot drift
 * away from what a teacher's browser does.
 */
export async function createExam(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const noOrg = `/dashboard/exams`;
  if (
    !org ||
    (org.status !== "active" && ctx.profile.platform_role !== "super_admin") ||
    // Authorization is checked HERE, before the shared service is called: the
    // service serves the AI and agent paths too, and an agent's rights are
    // resolved from its owner's permissions, not from this action's context.
    !(await canOperate(ctx, org.id, "exams.create", "examinations"))
  ) {
    redirect(noOrg);
  }
  const supabase = await createClient();
  const { entitlement: ent, capabilities } = await getCapabilities(supabase, ctx, org.id);

  const result = await createExaminationFromForm(formData, {
    supabase,
    ctx,
    organizationId: org.id,
    isSuperAdmin: ctx.profile.platform_role === "super_admin",
    entitlement: ent,
    capabilities: { examinations: capabilities.examinations, proctoring: capabilities.proctoring },
  });

  if (!result.ok) {
    const target: Record<string, string> = {
      module: "/dashboard/exams?e=module",
      availability: "/dashboard/exams/new?e=availability",
      limit: "/dashboard/exams?e=limit",
      proctoring: "/dashboard/exams?e=proctoring",
      fields: "/dashboard/exams/new?e=fields",
      paper: "/dashboard/exams/new?e=paper",
      window: "/dashboard/exams/new?e=window",
      create: "/dashboard/exams/new?e=create",
    };
    redirect(target[result.code] ?? noOrg);
  }

  revalidatePath("/dashboard/exams");
  redirect(`/dashboard/exams/${result.examId}?ok=created${result.roomError ? "&room_error=1" : ""}`);
}

export async function setExamStatus(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin") || !(await canOperate(ctx, org.id, "exams.edit", "examinations"))) redirect("/dashboard/exams");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !["open", "closed"].includes(status)) redirect("/dashboard/exams?e=status");
  const supabase = await createClient();
  // A paused examination can never be flipped to open through the plain
  // status control: resuming must run the pause RPC so every attempt's
  // 'assessment' pause reason is cleared and its frozen time is credited.
  // Closing a paused exam is allowed (emergency stop) — the pause-aware
  // deadline math treats a non-open exam's stored window as authoritative.
  let query = supabase.from("exams").update({ status }).eq("id", id)
    .eq("organization_id", org.id);
  if (status === "open") query = query.neq("status", "paused");
  const { data, error } = await query.select("id").maybeSingle();
  if (error || !data) redirect("/dashboard/exams?e=status");
  revalidatePath("/dashboard/exams");
  revalidatePath(`/dashboard/exams/${id}`);
  redirect("/dashboard/exams?ok=status");
}

/**
 * Organizer pause/resume of a WHOLE examination from the workspace
 * (Feature B). Runs the same atomic exam_set_pause RPC as the monitoring
 * surface: pausing freezes every in-progress attempt's countdown and blocks
 * composition; resuming clears ONLY the 'assessment' pause reason, so a
 * student who was also paused individually stays paused, and each attempt's
 * frozen time is folded into its stored extension. Never use setExamStatus
 * for this: flipping the status without the RPC would strand pause reasons.
 */
export async function pauseExam(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin") || !(await canOperate(ctx, org.id, "exams.edit", "examinations"))) redirect("/dashboard/exams");
  const id = String(formData.get("id") ?? "");
  const action = String(formData.get("pause_action") ?? "") === "resume" ? "resume" : "pause";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect("/dashboard/exams?e=pause");
  const back = `/dashboard/exams/${id}`;
  const admin = createAdminClient();
  const { data: exam } = await admin.from("exams").select("id, organization_id, status").eq("id", id).eq("organization_id", org.id).maybeSingle();
  if (!exam) redirect("/dashboard/exams?e=pause");
  if (action === "pause" && exam.status !== "open") redirect(`${back}?e=not_open`);
  if (action === "resume" && exam.status !== "paused") redirect(`${back}?e=not_paused`);

  const { data: result, error } = await admin.rpc("exam_set_pause", { p_exam_id: id, p_paused: action === "pause" });
  if (error || !result) redirect(`${back}?e=pause_failed`);
  const outcome = result as { attempts_updated?: number; error?: string };
  if (outcome.error === "not_open") redirect(`${back}?e=not_open`);

  // Audit every pause/resume transition (§10): actor, affected, states.
  await admin.from("audit_logs").insert({
    actor_id: ctx.user.id, organization_id: org.id,
    action: action === "pause" ? "exam.paused" : "exam.resumed",
    entity: "exams", entity_id: id,
    metadata: { attempts_updated: Number(outcome.attempts_updated ?? 0), source: "workspace" },
  });
  await admin.from("exam_pause_events").insert({
    organization_id: org.id, exam_id: id, attempt_id: null, actor_id: ctx.user.id,
    scope: "exam", action, reason: "assessment",
    pause_reasons_before: action === "pause" ? [] : ["assessment"],
    pause_reasons_after: action === "pause" ? ["assessment"] : [],
    credited_minutes: 0,
  });
  revalidatePath("/dashboard/exams");
  revalidatePath(back);
  revalidatePath(`${back}/monitor`);
  redirect(`${back}?ok=${action === "pause" ? "paused" : "resumed"}`);
}

export async function updateExamLockdown(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const id = String(formData.get("id") ?? "");
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin") || !(await canOperate(ctx, org.id, "exams.edit", "examinations"))) redirect("/dashboard/exams");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect("/dashboard/exams?e=lockdown");

  const enabled = formData.get("lockdown_enabled") === "on";
  const strictMultiDisplay = formData.get("lockdown_strict_multi_display") === "on";
  const blockClipboard = formData.get("lockdown_block_clipboard") === "on";

  const supabase = await createClient();
  const { data: exam, error: readError } = await supabase.from("exams").select("settings, status").eq("id", id).eq("organization_id", org.id).maybeSingle();
  if (readError || !exam) redirect(`/dashboard/exams/${id}?e=lockdown`);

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

  const { error: updateError } = await supabase.from("exams").update({ settings: updatedSettings }).eq("id", id).eq("organization_id", org.id);
  if (updateError) redirect(`/dashboard/exams/${id}?e=lockdown`);

  revalidatePath("/dashboard/exams");
  revalidatePath(`/dashboard/exams/${id}`);
  redirect(`/dashboard/exams/${id}?ok=lockdown`);
}

/**
 * Attach (or update / disable / clear) the formula sheet for ONE examination.
 * The sheet is a validated snapshot stored in settings.formula_sheet with
 * exam_id set to this examination — a sheet copied elsewhere is ignored by
 * the candidate API. Candidates receive it only while `enabled` is true
 * (parseFormulaSheet), and it opens in-page without leaving the paper.
 */
export async function updateExamFormulaSheet(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin") || !(await canOperate(ctx, org.id, "exams.edit", "examinations"))) {
    redirect("/dashboard/exams?e=forbidden");
  }
  const id = String(formData.get("exam_id") ?? "");
  const mode = String(formData.get("mode") ?? "save");
  if (!id) redirect("/dashboard/exams?e=id");

  const supabase = await createClient();
  const { data: exam, error: readError } = await supabase
    .from("exams")
    .select("settings")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (readError || !exam) redirect(`/dashboard/exams/${id}?e=missing`);
  const currentSettings = (exam.settings ?? {}) as Record<string, unknown>;

  if (mode === "clear") {
    const { error } = await supabase
      .from("exams")
      .update({ settings: { ...currentSettings, formula_sheet: null } })
      .eq("id", id)
      .eq("organization_id", org.id);
    if (error) redirect(`/dashboard/exams/${id}?e=formula_save`);
    await audit(ctx, "exam.formula_sheet_cleared", "exams", id, org.id, {});
    revalidatePath(`/dashboard/exams/${id}`);
    redirect(`/dashboard/exams/${id}?ok=formula`);
  }

  const enabled = String(formData.get("enabled") ?? "0") === "1";
  const rawTitle = String(formData.get("title") ?? "").trim().slice(0, 80);
  const title = rawTitle || "Formulas for this paper";
  let parsedGroups: unknown;
  try {
    parsedGroups = JSON.parse(String(formData.get("groups_json") ?? "[]"));
  } catch {
    redirect(`/dashboard/exams/${id}?e=formula_groups`);
  }
  const groups = validateSheetDraft(parsedGroups);
  if (!groups.ok) redirect(`/dashboard/exams/${id}?e=formula_${groups.error}`);

  const sheet = {
    version: 1 as const,
    exam_id: id,
    title,
    groups: groups.groups,
    enabled,
  };
  const { error } = await supabase
    .from("exams")
    .update({ settings: { ...currentSettings, formula_sheet: sheet } })
    .eq("id", id)
    .eq("organization_id", org.id);
  if (error) redirect(`/dashboard/exams/${id}?e=formula_save`);
  await audit(ctx, enabled ? "exam.formula_sheet_enabled" : "exam.formula_sheet_disabled", "exams", id, org.id, {
    groups: groups.groups.length,
    title,
  });
  revalidatePath(`/dashboard/exams/${id}`);
  redirect(`/dashboard/exams/${id}?ok=formula`);
}

/** Per-examination scientific calculator + official paper header settings. */
export async function updateExamCalculator(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const id = String(formData.get("id") ?? "");
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin") || !(await canOperate(ctx, org.id, "exams.edit", "examinations"))) redirect("/dashboard/exams");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect(`/dashboard/exams/${id}?e=calculator`);

  const supabase = await createClient();
  const { data: exam, error: readError } = await supabase.from("exams").select("settings").eq("id", id).eq("organization_id", org.id).maybeSingle();
  if (readError || !exam) redirect(`/dashboard/exams/${id}?e=calculator`);

  const currentSettings = (exam.settings ?? {}) as Record<string, unknown>;
  const templateId = String(formData.get("exam_paper_template_id") ?? "").trim() || null;
  // A template id must belong to this organization.
  if (templateId) {
    const { data: tpl } = await supabase.from("exam_paper_templates").select("id").eq("id", templateId).eq("organization_id", org.id).maybeSingle();
    if (!tpl) redirect(`/dashboard/exams/${id}?e=calculator`);
  }

  const updatedSettings = {
    ...currentSettings,
    calculator: formData.get("calculator") === "on",
    calculator_mode: formData.get("calculator_mode") === "basic" ? "basic" : "scientific",
    calculator_angle_mode: formData.get("calculator_angle_mode") === "rad" ? "rad" : "deg",
    exam_period: String(formData.get("exam_period") ?? "").trim().slice(0, 120) || null,
    academic_year: String(formData.get("academic_year") ?? "").trim().slice(0, 40) || null,
    grade_label: String(formData.get("grade_label") ?? "").trim().slice(0, 80) || null,
    subject: String(formData.get("subject") ?? "").trim().slice(0, 120) || null,
    exam_paper_template_id: templateId,
  };

  const { error: updateError } = await supabase.from("exams").update({ settings: updatedSettings }).eq("id", id).eq("organization_id", org.id);
  if (updateError) redirect(`/dashboard/exams/${id}?e=calculator`);

  revalidatePath("/dashboard/exams");
  revalidatePath(`/dashboard/exams/${id}`);
  redirect(`/dashboard/exams/${id}?ok=calculator`);
}

export async function deleteExam(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const id = String(formData.get("id") ?? "");
  // Refusals stay on the list and say why. A bare redirect to /dashboard/exams
  // left the user looking at an unchanged page with no message at all.
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin")) redirect("/dashboard/exams?e=delete_forbidden");
  if (!(await canOperate(ctx, org.id, "exams.delete", "examinations"))) redirect("/dashboard/exams?e=delete_forbidden");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect("/dashboard/exams?e=delete");

  // Strictly protect official benchmark examinations
  if (id === "cd000000-0000-4000-8000-000000000002" || id === "ce000000-0000-4000-8000-000000000002") {
    redirect("/dashboard/exams?e=protected_benchmark");
  }

  const supabase = await createClient();
  const admin = createAdminClient();

  // Verify exam belongs to this organization (strict tenant isolation)
  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id, title, settings, organization_id")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();

  if (examError) {
    console.error(
      `[dashboard/exams] could not read examination ${id}: ${examError.code ?? "no-code"} ${examError.message ?? ""}`,
    );
    redirect("/dashboard/exams?e=delete");
  }
  if (!exam) redirect("/dashboard/exams?e=delete_notfound");

  // Check whether candidate attempts or submissions exist
  const { count: attemptCount } = await admin
    .from("exam_attempts")
    .select("id", { count: "exact", head: true })
    .eq("exam_id", id);

  const attempts = attemptCount ?? 0;

  if (attempts === 0) {
    // Empty exam without attempts: perform clean permanent deletion of empty
    // shell & links. These are best-effort: several are also removed by the
    // cascade when the examination row goes, so a failure here must not be
    // reported as a failed deletion — but it must not vanish silently either.
    for (const table of ["proctoring_rooms", "exam_rubric_links", "exam_candidates", "exam_messages", "exam_presence"]) {
      const { error } = await admin.from(table).delete().eq("exam_id", id);
      if (error) {
        console.warn(
          `[dashboard/exams] pre-delete cleanup of ${table} for ${id} failed: ${error.code ?? "no-code"} ${error.message ?? ""}`,
        );
      }
    }

    const { error: delError } = await admin.from("exams").delete().eq("id", id).eq("organization_id", org.id);
    // A refused delete must never read as a completed one: the row is still
    // present, so record why and tell the user, rather than redirecting quietly.
    if (delError) {
      console.error(
        `[dashboard/exams] permanent delete refused for ${id}: ${delError.code ?? "no-code"} ${delError.message ?? ""}`,
      );
      redirect("/dashboard/exams?e=delete");
    }

    revalidatePath("/dashboard/exams");
    redirect("/dashboard/exams?ok=deleted");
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
        deletion_reason: "Archived via workspace exam deletion",
        status: "closed",
        settings: {
          ...currentSettings,
          archived: true,
          deleted: true,
          deleted_at: now,
          deleted_by: ctx.user.id,
        },
      })
      .eq("id", id)
      .eq("organization_id", org.id);

    if (archiveError) redirect("/dashboard/exams?e=delete");

    revalidatePath("/dashboard/exams");
    redirect("/dashboard/exams?ok=archived");
  }
}

export async function addCandidate(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "candidate_links.create", "exam_candidates"))) redirect("/dashboard/exams");
  const examId = String(formData.get("exam_id"));
  const supabase = await createClient();
  // Verify exam belongs to org (RLS check via select)
  const { data: exam } = await supabase.from("exams").select("id").eq("id", examId).eq("organization_id", org.id).maybeSingle();
  if (!exam) redirect("/dashboard/exams");

  await supabase.from("exam_candidates").insert({
    exam_id: examId,
    full_name: String(formData.get("full_name") ?? "").trim().slice(0, 120),
    email: String(formData.get("email") ?? "").trim().slice(0, 160) || null,
    candidate_ref: String(formData.get("candidate_ref") ?? "").trim().slice(0, 60) || null,
    access_code: genCode(8),
  });
  revalidatePath(`/dashboard/exams/${examId}`);
}

/** Bulk candidates: one per line "Full Name, email, ref". Returns a report via redirect params. */
export async function addCandidatesBulk(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "candidate_links.create", "exam_candidates"))) redirect("/dashboard/exams");
  const examId = String(formData.get("exam_id"));
  const supabase = await createClient();
  const { data: exam } = await supabase.from("exams").select("id").eq("id", examId).eq("organization_id", org.id).maybeSingle();
  if (!exam) redirect("/dashboard/exams");

  const lines = String(formData.get("bulk") ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 500);
  const rows = lines.map((line) => {
    const [full_name, email, candidate_ref] = line.split(",").map((s) => (s ?? "").trim());
    return {
      exam_id: examId,
      full_name: (full_name || "Candidate").slice(0, 120),
      email: email?.includes("@") ? email.slice(0, 160) : null,
      candidate_ref: candidate_ref?.slice(0, 60) || null,
      access_code: genCode(10),
    };
  });
  if (rows.length) await supabase.from("exam_candidates").insert(rows);
  revalidatePath(`/dashboard/exams/${examId}`);
  redirect(`/dashboard/exams/${examId}?added=${rows.length}`);
}

export async function removeCandidate(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const id = String(formData.get("id") ?? "");
  const examId = String(formData.get("exam_id") ?? "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin") || !uuid.test(id) || !uuid.test(examId) || !(await canOperate(ctx, org.id, "candidate_links.revoke", "exam_candidates"))) redirect("/dashboard/exams");
  const back = `/dashboard/exams/${examId}`;
  const supabase = await createClient();
  const { data: exam, error: examError } = await supabase.from("exams").select("id").eq("id", examId).eq("organization_id", org.id).maybeSingle();
  if (examError || !exam) redirect("/dashboard/exams?e=candidate");
  const { data, error } = await supabase.from("exam_candidates").delete().eq("id", id).eq("exam_id", examId).eq("status", "registered").select("id").maybeSingle();
  // DB restricts deletion when any attempt exists, even if status is stale.
  if (error || !data) redirect(`${back}?candidate_error=remove`);
  revalidatePath(back);
  redirect(`${back}?candidate_ok=removed`);
}

/** Manual marking of a written answer; recomputes the attempt total. */
/**
 * Where a marking action returns to.
 *
 * The examination page and the dedicated grading surface both post these
 * actions, and a marker who saves a mark must land back where they were
 * working — not on the 1 300-line administrative page they came from. The
 * return path is accepted only when it is an internal `/dashboard/…` path with
 * no query, fragment or scheme, so a crafted field cannot turn the redirect
 * into an open redirect or inject a parameter the caller did not send.
 */
function markingBack(formData: FormData, examId: string, key: "mark_error" | "mark_ok" | "moderation_error" | "moderation_ok", value?: string): string {
  const raw = String(formData.get("back") ?? "");
  const safe =
    raw.startsWith("/dashboard/") && !raw.startsWith("//") && !raw.includes("?") && !raw.includes("#")
      ? raw
      : `/dashboard/exams/${encodeURIComponent(examId)}`;
  if (!value) return safe;
  return `${safe}?${key}=${encodeURIComponent(value)}`;
}

export async function markAnswer(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "grading.edit", "exam_results"))) redirect("/dashboard/exams");
  const answerId = String(formData.get("answer_id") ?? "");
  const attemptId = String(formData.get("attempt_id") ?? "");
  const examId = String(formData.get("exam_id") ?? "");
  const rawPoints = String(formData.get("points") ?? "").trim();
  const points = rawPoints ? Number(rawPoints) : NaN;
  const note = String(formData.get("note") ?? "").slice(0, 500) || null;
  const fail = (code: string): never => redirect(markingBack(formData, examId, "mark_error", code));
  if (!answerId || !attemptId || !examId) return fail("invalid");
  if (!Number.isFinite(points) || points < 0) return fail("points");

  const supabase = await createClient();
  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id, quiz_id, subject_id, settings")
    .eq("id", examId)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (examError || !exam?.quiz_id) return fail("invalid");

  // Subject and class scope, checked in the APPLICATION as well as the policy.
  //
  // The database policy now refuses an awarded mark on a subject this teacher is
  // not assigned to, but a policy cannot express "the teacher is assigned to
  // this subject IN THIS CLASS" without a join the policy engine cannot make
  // cheaply — and a marking screen that only fails at the UPDATE gives the
  // marker a form they can fill in and a silent no-op at the end. Asking here
  // produces the refusal the teacher can act on, with the reason.
  //
  // `canAuthorInClassSubject` returns true for a teacher with no assignments at
  // all and for content with no subject — the same grandfathering the policy
  // applies. Refusing there would lock out every existing school on deploy.
  const subjectId = (exam.subject_id as string | null) ?? null;
  if (subjectId) {
    const attemptClass = await supabase
      .from("exam_attempts")
      .select("class_id")
      .eq("id", attemptId)
      .eq("exam_id", exam.id)
      .maybeSingle();
    const classId = (attemptClass.data?.class_id as string | null) ?? null;
    if (!(await canAuthorInClassSubject(supabase, org.id, ctx.user.id, classId, subjectId))) {
      return fail("subject_scope");
    }
  }
  const { data: attempt, error: attemptError } = await supabase.from("exam_attempts").select("id, exam_id, status").eq("id", attemptId).eq("exam_id", exam.id).maybeSingle();
  if (attemptError || !attempt) return fail("invalid");
  if (!["submitted", "auto_submitted", "marked"].includes(attempt.status)) return fail("in_progress");
  const { data: answer, error: answerError } = await supabase.from("exam_answers").select("id, attempt_id, question_id, quiz_question_id, questions(organization_id, points, type)").eq("id", answerId).eq("attempt_id", attempt.id).maybeSingle();
  if (answerError || !answer) return fail("invalid");
  const question = answer.questions as unknown as { organization_id: string; points: number; type: string } | null;
  if (!question || question.organization_id !== org.id || question.type !== "open_ended") return fail("invalid");
  const { data: quizQuestion, error: quizError } = await supabase.from("quiz_questions").select("id, points").eq("quiz_id", exam.quiz_id).eq("question_id", answer.question_id).maybeSingle();
  if (quizError || !quizQuestion || (answer.quiz_question_id && answer.quiz_question_id !== quizQuestion.id)) return fail("invalid");
  const maxPoints = Number(quizQuestion.points ?? question.points);
  if (!Number.isFinite(maxPoints) || maxPoints < 0 || points > maxPoints) return fail("points");

  const { data: updated, error: updateError } = await supabase.from("exam_answers")
    .update({ points_awarded: points, is_correct: points > 0, marked_by: ctx.user.id, marker_note: note, updated_at: new Date().toISOString() })
    .eq("id", answerId).eq("attempt_id", attempt.id).select("id").maybeSingle();
  if (updateError || !updated) return fail("failed");

  // One recomputation path for every marking surface. The answer update above
  // fires `grade_change_recorder`, which appends the previous and new marks to
  // `grade_change_log`; this call only reconciles the attempt total.
  if ((await recomputeAttempt(supabase, attempt.id, exam.id)) === null) return fail("partial");
  revalidatePath(`/dashboard/exams/${exam.id}`);
  redirect(markingBack(formData, examId, "mark_ok", "1"));
}

/** Recompute an attempt's score from its answers (preserving applied score adjustments); null means the write failed. */
async function recomputeAttempt(
  supabase: Awaited<ReturnType<typeof createClient>>,
  attemptId: string,
  examId: string,
): Promise<number | null> {
  const { data: answers, error } = await supabase
    .from("exam_answers")
    .select("points_awarded, is_correct")
    .eq("attempt_id", attemptId);
  if (error || !answers) return null;
  const { data: attMeta } = await supabase
    .from("exam_attempts")
    .select("max_score")
    .eq("id", attemptId)
    .eq("exam_id", examId)
    .maybeSingle();
  const rawTotal = Math.round(answers.reduce((sum, a) => sum + Number(a.points_awarded ?? 0), 0) * 100) / 100;
  const total = await computeAttemptScoreWithAdjustments(
    supabase,
    attemptId,
    rawTotal,
    attMeta?.max_score !== null && attMeta?.max_score !== undefined ? Number(attMeta.max_score) : null,
  );
  const allMarked = answers.length > 0 && answers.every((a) => a.is_correct !== null);
  const { data: updated, error: totalError } = await supabase
    .from("exam_attempts")
    .update({ score: total, ...(allMarked ? { status: "marked" } : {}) })
    .eq("id", attemptId)
    .eq("exam_id", examId)
    .in("status", ["submitted", "auto_submitted", "marked"])
    .select("id")
    .maybeSingle();
  if (totalError || !updated) return null;
  return total;
}

type RubricMarkingContext = {
  answerId: string;
  attemptId: string;
  questionId: string;
  examId: string;
  rubricId: string;
  questionPrompt: string;
  answerText: string;
  maxPoints: number;
  criteria: (MarkingCriterion & { position: number })[];
};

/**
 * Everything a rubric mark needs, verified in one place: the answer belongs to
 * this attempt, the attempt to this examination, the examination to this
 * workspace, and the rubric is attached to it. Shared by manual rubric marking
 * and by AI proposals so both are authorised identically.
 */
async function loadRubricMarkingContext(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string,
  ids: { answerId: string; attemptId: string; examId: string; rubricId: string },
): Promise<{ ok: true; ctx: RubricMarkingContext } | { ok: false; code: "invalid" | "in_progress" | "rubric" }> {
  const { data: exam, error: examError } = await supabase
    .from("exams").select("id, quiz_id").eq("id", ids.examId).eq("organization_id", orgId).maybeSingle();
  if (examError || !exam?.quiz_id) return { ok: false, code: "invalid" };
  const { data: attempt, error: attemptError } = await supabase
    .from("exam_attempts").select("id, exam_id, status").eq("id", ids.attemptId).eq("exam_id", exam.id).maybeSingle();
  if (attemptError || !attempt) return { ok: false, code: "invalid" };
  if (!["submitted", "auto_submitted", "marked"].includes(attempt.status)) return { ok: false, code: "in_progress" };
  const { data: answer, error: answerError } = await supabase
    .from("exam_answers")
    .select("id, attempt_id, question_id, answer, quiz_question_id, questions(organization_id, points, type, prompt)")
    .eq("id", ids.answerId).eq("attempt_id", attempt.id).maybeSingle();
  if (answerError || !answer) return { ok: false, code: "invalid" };
  const question = answer.questions as unknown as { organization_id: string; points: number; type: string; prompt: string } | null;
  if (!question || question.organization_id !== orgId || question.type !== "open_ended") return { ok: false, code: "invalid" };

  const { data: quizQuestion } = await supabase
    .from("quiz_questions").select("id, points")
    .eq("quiz_id", exam.quiz_id).eq("question_id", answer.question_id).maybeSingle();
  if (!quizQuestion) return { ok: false, code: "invalid" };
  const maxPoints = Number(quizQuestion.points ?? question.points);

  const { data: rubric } = await supabase
    .from("grading_rubrics").select("id").eq("id", ids.rubricId).eq("organization_id", orgId).maybeSingle();
  if (!rubric) return { ok: false, code: "rubric" };
  const { data: link } = await supabase
    .from("exam_rubric_links").select("id")
    .eq("exam_id", exam.id).eq("rubric_id", ids.rubricId)
    .or(`question_id.is.null,question_id.eq.${answer.question_id}`)
    .limit(1).maybeSingle();
  if (!link) return { ok: false, code: "rubric" };

  const { data: criteria, error: criteriaError } = await supabase
    .from("grading_rubric_criteria").select("id, code, label, description, max_marks, position")
    .eq("rubric_id", ids.rubricId).order("position");
  if (criteriaError || !criteria || criteria.length === 0) return { ok: false, code: "rubric" };

  return {
    ok: true,
    ctx: {
      answerId: answer.id,
      attemptId: attempt.id,
      questionId: answer.question_id,
      examId: exam.id,
      rubricId: ids.rubricId,
      questionPrompt: question.prompt ?? "",
      answerText: typeof (answer.answer as { text?: string } | null)?.text === "string" ? (answer.answer as { text: string }).text : "",
      maxPoints,
      criteria: criteria.map((c) => ({
        id: c.id as string,
        code: (c.code as string | null) ?? null,
        label: c.label as string,
        description: (c.description as string | null) ?? null,
        maxMarks: Number(c.max_marks),
        position: Number(c.position ?? 0),
      })),
    },
  };
}

/**
 * Criterion-by-criterion marking against an attached rubric. Each criterion
 * score is stored against the answer and the grader, so a second marker keeps an
 * independent judgement instead of overwriting the first.
 */
export async function markWithRubric(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "grading.edit", "exam_results"))) redirect("/dashboard/exams");
  const answerId = String(formData.get("answer_id") ?? "");
  const attemptId = String(formData.get("attempt_id") ?? "");
  const examId = String(formData.get("exam_id") ?? "");
  const rubricId = String(formData.get("rubric_id") ?? "");
  const note = String(formData.get("note") ?? "").slice(0, 500) || null;
  const fail = (code: string): never => redirect(markingBack(formData, examId, "mark_error", code));
  if (!answerId || !attemptId || !examId || !rubricId) return fail("invalid");

  const supabase = await createClient();
  const loaded = await loadRubricMarkingContext(supabase, org.id, { answerId, attemptId, examId, rubricId });
  if (!loaded.ok) return fail(loaded.code);
  const { answerId: answerRowId, attemptId: attemptRowId, examId: examRowId, questionId: answerQuestionId, criteria, maxPoints } = loaded.ctx;

  const scores: { criterion_id: string; marks: number }[] = [];
  for (const criterion of criteria) {
    const raw = String(formData.get(`criterion_${criterion.id}`) ?? "").trim();
    if (raw === "") return fail("criteria");
    const marks = Number(raw);
    if (!Number.isFinite(marks) || marks < 0) return fail("criteria");
    if (marks > criterion.maxMarks) return fail("criteria");
    scores.push({ criterion_id: criterion.id, marks: Math.round(marks * 100) / 100 });
  }
  const total = Math.round(scores.reduce((sum, s) => sum + s.marks, 0) * 100) / 100;
  if (!Number.isFinite(maxPoints) || total > maxPoints) return fail("rubric_total");

  // Replace only this grader's own criterion scores.
  const { error: clearError } = await supabase
    .from("answer_rubric_scores").delete()
    .eq("answer_id", answerRowId).eq("grader_id", ctx.user.id);
  if (clearError) return fail("failed");
  const { error: scoreError } = await supabase.from("answer_rubric_scores").insert(
    scores.map((s) => ({
      answer_id: answerRowId,
      attempt_id: attemptRowId,
      question_id: answerQuestionId,
      rubric_id: rubricId,
      criterion_id: s.criterion_id,
      organization_id: org.id,
      marks_awarded: s.marks,
      grader_id: ctx.user.id,
      note,
    })),
  );
  if (scoreError) return fail("failed");

  const { data: updated, error: updateError } = await supabase.from("exam_answers")
    .update({
      points_awarded: total,
      is_correct: total > 0,
      marked_by: ctx.user.id,
      marker_note: note,
      grading_method: "rubric",
      updated_at: new Date().toISOString(),
    })
    .eq("id", answerRowId).eq("attempt_id", attemptRowId).select("id").maybeSingle();
  if (updateError || !updated) return fail("failed");

  if ((await recomputeAttempt(supabase, attemptRowId, examRowId)) === null) return fail("partial");
  revalidatePath(`/dashboard/exams/${examRowId}`);
  revalidatePath(`/dashboard/exams/${examRowId}/grades`);
  redirect(markingBack(formData, examId, "mark_ok", "rubric"));
}

/**
 * Record a moderator decision. The database projects an adjustment onto the
 * answer, stamps the previous mark and appends both a moderation row and a
 * grade-change row; nothing here may bypass that.
 */
export async function moderateAnswer(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "grading.edit", "exam_results"))) redirect("/dashboard/exams");
  const answerId = String(formData.get("answer_id") ?? "");
  const examId = String(formData.get("exam_id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("note") ?? "").slice(0, 2000) || null;
  const fail = (code: string): never => redirect(markingBack(formData, examId, "moderation_error", code));
  if (!answerId || !examId) return fail("invalid");
  if (!["approved", "adjusted", "returned"].includes(decision)) return fail("decision");

  const supabase = await createClient();
  const { data: exam } = await supabase
    .from("exams").select("id, quiz_id").eq("id", examId).eq("organization_id", org.id).maybeSingle();
  if (!exam?.quiz_id) return fail("invalid");
  const { data: answer } = await supabase
    .from("exam_answers")
    .select("id, attempt_id, question_id, points_awarded, questions(organization_id, points, type), exam_attempts!inner(exam_id, status)")
    .eq("id", answerId).maybeSingle();
  if (!answer) return fail("invalid");
  const attemptRel = answer.exam_attempts as unknown as { exam_id: string; status: string } | null;
  const question = answer.questions as unknown as { organization_id: string; points: number; type: string } | null;
  if (!attemptRel || attemptRel.exam_id !== exam.id) return fail("invalid");
  // Typed assess-parts questions are automatically partially scored, but an
  // authorised moderator may still correct that score after reviewing the
  // candidate's persisted per-part working. Objective responses remain
  // immutable here: their scoring keys are the authoritative record.
  if (!question || question.organization_id !== org.id || !["open_ended", "assess_parts"].includes(question.type)) return fail("invalid");

  let proposed: number | null = null;
  if (decision === "adjusted") {
    const raw = String(formData.get("proposed_marks") ?? "").trim();
    proposed = raw ? Number(raw) : NaN;
    if (!Number.isFinite(proposed) || proposed < 0) return fail("marks");
    const { data: quizQuestion } = await supabase
      .from("quiz_questions").select("points")
      .eq("quiz_id", exam.quiz_id).eq("question_id", answer.question_id).maybeSingle();
    const maxPoints = Number(quizQuestion?.points ?? question.points);
    if (!Number.isFinite(maxPoints) || proposed > maxPoints) return fail("marks");
    proposed = Math.round(proposed * 100) / 100;
  }

  const { error: insertError } = await supabase.from("grading_moderation").insert({
    answer_id: answer.id,
    decision,
    proposed_marks: proposed,
    note,
    moderator_id: ctx.user.id,
    moderator_email: ctx.user.email ?? null,
  });
  if (insertError) return fail("failed");

  if ((await recomputeAttempt(supabase, answer.attempt_id, exam.id)) === null) return fail("partial");
  revalidatePath(`/dashboard/exams/${exam.id}`);
  revalidatePath(`/dashboard/exams/${exam.id}/grades`);
  redirect(markingBack(formData, examId, "moderation_ok", decision));
}


/** Safe in-app return path for results actions (validates caller-supplied back). */
function resultsBack(formData: FormData, fallback: string): string {
  const raw = String(formData.get("back") ?? "");
  if (raw.startsWith("/dashboard/") && !raw.startsWith("//") && !raw.includes("?") && !raw.includes("#")) return raw;
  return fallback;
}
export async function publishResults(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  // Publication is an explicit, audited action governed by centralized RBAC.
  if (!org) redirect("/dashboard/exams");
  const examId = String(formData.get("exam_id") ?? "");
  // Avoid using an untrusted path segment in redirects or database queries.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(examId)) redirect("/dashboard/exams");
  const back = resultsBack(formData, `/dashboard/exams/${examId}`);
  const value = String(formData.get("publish") ?? "");
  if (value !== "0" && value !== "1") redirect(`${back}?publish_error=1`);
  // Resolve effective RBAC permission for each request; publish and unpublish are distinct grants.
  if (!(await canOperate(ctx, org.id, value === "1" ? "results.publish" : "results.unpublish", "exam_publication"))) {
    redirect("/dashboard/results?e=forbidden");
  }

  const supabase = await createClient();
  // Plan & Module Management: publication is an entitlement, enforced here
  // server-side (menus are cosmetic). Roles already applied above.
  const { entitlement: pubEnt } = await getCapabilities(supabase, ctx, org.id);
  requireModule(pubEnt, "exam_publication", `${back}?e=module`);
  const { data: exam, error: readError } = await supabase.from("exams").select("settings")
    .eq("id", examId).eq("organization_id", org.id).maybeSingle();
  if (readError || !exam) redirect(`${back}?publish_error=1`);
  const currentSettings = ((exam.settings as Record<string, unknown> | null) ?? {});
  // Mandatory publication workflow: results MUST be validated before they can
  // be published. Unpublishing stays free so corrections can be reviewed and
  // re-validated (history lives in audit_logs + grade history).
  if (value === "1" && currentSettings.results_validated !== true) {
    redirect(`${back}?publish_error=validation`);
  }
  const settings = { ...currentSettings, results_published: value === "1" };
  // Publishing stamps who released the marks; the audit log keeps every change
  // that led to them.
  const published = value === "1";
  const { data: updated, error: updateError } = await supabase.from("exams")
    .update({
      settings,
      grades_published_at: published ? new Date().toISOString() : null,
      grades_published_by: published ? ctx.user.id : null,
    })
    .eq("id", examId).eq("organization_id", org.id).select("id").maybeSingle();
  if (updateError || !updated) redirect(`${back}?publish_error=1`);
  // Who published/unpublished, when — appended to the platform audit log.
  await audit(
    ctx,
    published ? "exam.results_published" : "exam.results_unpublished",
    "exams",
    examId,
    org.id,
    { source: "workspace", validated: currentSettings.results_validated === true },
  );
  revalidatePath(back);
  redirect(`${back}?publish_ok=1`);
}

/**
 * Mandatory stage 6 of the publication workflow — validate provisional
 * results so publication becomes possible. Writes settings.results_validated
 * plus who/when stamps; audited. Requires at least one attempt (nothing to
 * validate otherwise) and cannot run once published (unpublish first).
 */
export async function validateResults(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  // Validation is an explicit sign-off governed by centralized RBAC.
  if (!org) redirect("/dashboard/exams");
  if (!(await canOperate(ctx, org.id, "results.validate", "exam_validation"))) redirect("/dashboard/results?e=forbidden");
  const examId = String(formData.get("exam_id") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(examId)) redirect("/dashboard/exams");
  const back = resultsBack(formData, `/dashboard/exams/${examId}`);
  const supabase = await createClient();
  const { entitlement: valEnt } = await getCapabilities(supabase, ctx, org.id);
  requireModule(valEnt, "exam_validation", `${back}?e=module`);
  const { data: exam, error: readError } = await supabase.from("exams")
    .select("settings").eq("id", examId).eq("organization_id", org.id).maybeSingle();
  if (readError || !exam) redirect(`${back}?validation_error=1`);
  const settings = ((exam.settings as Record<string, unknown> | null) ?? {});
  if (settings.results_published === true) redirect(`${back}?validation_error=published`);
  const { count, error: countError } = await supabase.from("exam_attempts")
    .select("id", { count: "exact", head: true }).eq("exam_id", examId);
  if (countError || !count) redirect(`${back}?validation_error=empty`);
  const now = new Date().toISOString();
  const next = {
    ...settings,
    results_validated: true,
    results_validated_by: ctx.user.id,
    results_validated_at: now,
  };
  const { data: updated, error: updateError } = await supabase.from("exams")
    .update({ settings: next }).eq("id", examId).eq("organization_id", org.id)
    .select("id").maybeSingle();
  if (updateError || !updated) redirect(`${back}?validation_error=1`);
  await audit(ctx, "exam.results_validated", "exams", examId, org.id, { source: "workspace", attempts: count });
  revalidatePath(back);
  redirect(`${back}?ok=validated`);
}

/** Reopen validation (only while unpublished) — audited, e.g. before a correction pass. */
export async function unvalidateResults(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard/exams");
  if (!(await canOperate(ctx, org.id, "results.validate", "exam_validation"))) redirect("/dashboard/results?e=forbidden");
  const examId = String(formData.get("exam_id") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(examId)) redirect("/dashboard/exams");
  const back = resultsBack(formData, `/dashboard/exams/${examId}`);
  const supabase = await createClient();
  const { entitlement: valEnt } = await getCapabilities(supabase, ctx, org.id);
  requireModule(valEnt, "exam_validation", `${back}?e=module`);
  const { data: exam, error: readError } = await supabase.from("exams")
    .select("settings").eq("id", examId).eq("organization_id", org.id).maybeSingle();
  if (readError || !exam) redirect(`${back}?validation_error=1`);
  const settings = ((exam.settings as Record<string, unknown> | null) ?? {});
  if (settings.results_published === true) redirect(`${back}?validation_error=published`);
  const next = {
    ...settings,
    results_validated: false,
    results_validated_by: null,
    results_validated_at: null,
  };
  const { data: updated, error: updateError } = await supabase.from("exams")
    .update({ settings: next }).eq("id", examId).eq("organization_id", org.id)
    .select("id").maybeSingle();
  if (updateError || !updated) redirect(`${back}?validation_error=1`);
  await audit(ctx, "exam.results_validation_reopened", "exams", examId, org.id, { source: "workspace" });
  revalidatePath(back);
  redirect(`${back}?ok=unvalidated`);
}

/** Record an observation without allowing a workspace to target another exam. */
export async function logIncident(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const fail = (message: string) => ({ ok: false, message });
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin") || !(await canOperate(ctx, org.id, "proctoring.manage", "proctoring"))) return fail("Your workspace cannot record this observation.");
  const examId = String(formData.get("exam_id") ?? "");
  const candidateId = String(formData.get("candidate_id") ?? "") || null;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const type = String(formData.get("type") ?? "observation");
  const severity = String(formData.get("severity") ?? "medium");
  if (!uuid.test(examId) || (candidateId && !uuid.test(candidateId)) ||
      !["observation", "second_person", "left_seat", "phone_detected", "talking", "connection", "other"].includes(type) ||
      !["low", "medium", "high"].includes(severity)) return fail("Check the candidate, type and severity before submitting.");

  const supabase = await createClient();
  const { data: exam, error: examError } = await supabase.from("exams").select("id").eq("id", examId).eq("organization_id", org.id).maybeSingle();
  if (examError || !exam) return fail("The examination could not be verified in this workspace.");
  if (candidateId) {
    const { data: candidate, error } = await supabase.from("exam_candidates").select("id").eq("id", candidateId).eq("exam_id", examId).maybeSingle();
    if (error || !candidate) return fail("The selected candidate could not be verified for this examination.");
  }
  const { data: incident, error } = await supabase.from("proctoring_incidents").insert({
    exam_id: examId, candidate_id: candidateId, type, severity,
    note: String(formData.get("note") ?? "").trim().slice(0, 1000) || null,
    reported_by: ctx.user.id,
  }).select("id").maybeSingle();
  if (error || !incident) return fail("The observation could not be confirmed. Check the incident list before retrying; your draft is preserved.");
  revalidatePath(`/dashboard/exams/${examId}/proctor`);
  revalidatePath(`/dashboard/exams/${examId}`);
  return { ok: true, message: "Observation recorded for human review." };
}

/** Review only an incident belonging to the verified workspace examination. */
export async function reviewIncident(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const examId = String(formData.get("exam_id") ?? "");
  const incidentId = String(formData.get("id") ?? "");
  const expected = String(formData.get("expected_status") ?? "");
  const status = String(formData.get("status") ?? "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin") || !uuid.test(examId) || !uuid.test(incidentId) || !(await canOperate(ctx, org.id, "proctoring.manage", "proctoring"))) redirect("/dashboard/exams");
  // The review console and the exam page share this action; only a known,
  // same-application destination is honoured.
  const back = String(formData.get("return_to") ?? "") === "/dashboard/proctoring"
    ? "/dashboard/proctoring"
    : `/dashboard/exams/${examId}`;
  if (!["open", "investigating"].includes(expected) || !["valid", "invalid", "investigating"].includes(status) || status === expected) redirect(`${back}?incident_error=invalid`);
  const supabase = await createClient();
  const { data: exam, error: examError } = await supabase.from("exams").select("id").eq("id", examId).eq("organization_id", org.id).maybeSingle();
  if (examError || !exam) redirect("/dashboard/exams?e=incident");
  // The reviewer narrative is stored with the decision; the database trigger
  // (migration 0035) copies it into the append-only review history so the
  // reasoning survives even if the observation is later redacted by retention.
  const reviewNote = String(formData.get("review_note") ?? "").trim().slice(0, 2000) || null;
  const { data: incident, error } = await supabase.from("proctoring_incidents")
    .update({ status, reviewed_by: ctx.user.id, review_note: reviewNote }).eq("id", incidentId).eq("exam_id", examId).eq("status", expected).select("id").maybeSingle();
  if (error || !incident) redirect(`${back}?incident_error=review`);
  revalidatePath(back);
  revalidatePath(`/dashboard/exams/${examId}`);
  revalidatePath(`/dashboard/exams/${examId}/proctor`);
  redirect(back === "/dashboard/proctoring" ? `${back}?ok=reviewed` : `${back}?incident_ok=reviewed`);
}

/**
 * Enable or configure LiveKit video proctoring and screen-sharing policy on an
 * existing organization examination. Enforces org scope, RBAC, and commercial
 * proctoring capability server-side; registers the persisted supervision room
 * when enabled. Supabase incident logging remains active regardless of toggle.
 */
export async function updateExamProctoring(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const examId = String(formData.get("exam_id") ?? "");
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(examId)) redirect("/dashboard/exams");
  const rawReturn = String(formData.get("return_to") ?? "");
  const back =
    rawReturn === `/dashboard/exams/${examId}/proctor`
      ? `/dashboard/exams/${examId}/proctor`
      : `/dashboard/exams/${examId}`;
  if (
    !org ||
    (org.status !== "active" && ctx.profile.platform_role !== "super_admin") ||
    !(await canOperate(ctx, org.id, "exams.edit", "examinations")) ||
    !(await canOperate(ctx, org.id, "proctoring.manage", "proctoring"))
  ) {
    redirect(back);
  }

  const supabase = await createClient();
  const { capabilities } = await getCapabilities(supabase, ctx, org.id);
  const proctoringEnabled = formData.get("proctoring") === "on";
  const requireScreenShare = proctoringEnabled && formData.get("require_screen_share") === "on";
  if (proctoringEnabled && !capabilities.proctoring) {
    redirect(`${back}?e=proctoring`);
  }

  const { data: exam, error: fetchError } = await supabase
    .from("exams")
    .select("id, organization_id, settings")
    .eq("id", examId)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (fetchError || !exam) redirect("/dashboard/exams");

  const nextSettings = {
    ...((exam.settings as Record<string, unknown> | null) ?? {}),
    proctoring: proctoringEnabled,
    require_screen_share: requireScreenShare,
  };
  const { error: updateError } = await supabase
    .from("exams")
    .update({ settings: nextSettings })
    .eq("id", examId)
    .eq("organization_id", org.id);
  if (updateError) redirect(`${back}?e=proctoring_save`);

  if (proctoringEnabled) {
    try {
      const admin = createAdminClient();
      const now = new Date().toISOString();
      const roomName = `exam-${examId}`;
      const { data: existing } = await admin
        .from("proctoring_rooms")
        .select("id")
        .eq("room_name", roomName)
        .maybeSingle();
      if (existing) {
        await admin
          .from("proctoring_rooms")
          .update({
            organization_id: org.id,
            status: "active",
            ended_at: null,
            last_event_at: now,
            updated_at: now,
          })
          .eq("id", existing.id);
      } else {
        await admin.from("proctoring_rooms").insert({
          exam_id: examId,
          organization_id: org.id,
          room_name: roomName,
          created_by: ctx.user.id,
          status: "active",
          started_at: now,
          last_event_at: now,
          updated_at: now,
        });
      }
    } catch {
      // Room creation is also retried idempotently when the first token is minted.
    }
  }

  revalidatePath(`/dashboard/exams/${examId}`);
  revalidatePath(`/dashboard/exams/${examId}/proctor`);
  revalidatePath(`/dashboard/exams/${examId}/monitor`);
  revalidatePath("/dashboard/proctoring");
  revalidatePath("/dashboard/monitoring");
  redirect(`${back}?ok=proctoring`);
}

const UUID_ONLY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Choose which of the organization's classes may sit this examination.
 *
 * This is the authoring surface the product was missing: creation wrote no class
 * link at all, and the only other class control (the Super Admin console's
 * "Eligible classes") can merely *narrow* an existing link, so a paper created
 * here had no admissible class and told every candidate "No eligible class is
 * configured".
 *
 * The selection is validated server-side against the caller's own organization:
 * ids that do not belong to `org.id` are dropped rather than stored, so this can
 * never widen an examination to another tenant's class.
 */
export async function updateExamEligibleClasses(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const id = String(formData.get("exam_id") ?? "");
  if (!UUID_ONLY.test(id)) redirect("/dashboard/exams");
  const back = `/dashboard/exams/${id}`;
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin") || !(await canOperate(ctx, org.id, "exams.edit", "examinations"))) redirect("/dashboard/exams");

  const requested = [...new Set(
    formData.getAll("eligible_class_ids").map((value) => String(value).trim()).filter((value) => UUID_ONLY.test(value)),
  )];
  const supabase = await createClient();
  const { data: owned } = requested.length
    ? await supabase.from("classes").select("id").eq("organization_id", org.id).in("id", requested)
    : { data: [] };
  const allowed = new Set(((owned ?? []) as { id: string }[]).map((row) => row.id));
  const eligibleClassIds = requested.filter((value) => allowed.has(value));

  // Read-modify-write on settings only: every other key the organizer stored
  // (language, calculator, lockdown, identity fields…) is preserved verbatim.
  const { data: exam } = await supabase
    .from("exams")
    .select("id, settings")
    .eq("id", id)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!exam) redirect(`${back}?access_error=failed`);
  const settings = { ...((exam!.settings ?? {}) as Record<string, unknown>) };
  settings.eligible_class_ids = eligibleClassIds;
  // The legacy `class_id` column holds at most one class; keep it pointing at a
  // class that is still selected so both readers agree. It is never used to
  // widen access — admission always intersects with the allowlist.
  const patch: Record<string, unknown> = { settings };
  const { data: current } = await supabase.from("exams").select("class_id").eq("id", id).maybeSingle();
  const currentClassId = (current?.class_id as string | null) ?? null;
  if (eligibleClassIds.length === 1) patch.class_id = eligibleClassIds[0];
  else if (currentClassId && !eligibleClassIds.includes(currentClassId)) patch.class_id = eligibleClassIds[0] ?? null;

  const { data: updated, error } = await supabase
    .from("exams")
    .update(patch)
    .eq("id", id)
    .eq("organization_id", org.id)
    .select("id")
    .maybeSingle();
  if (error || !updated) redirect(`${back}?access_error=failed`);

  // `audit` records its own failure and never throws, so the saved selection is
  // reported as saved -- the audit row is not a precondition of the edit.
  await audit(ctx, "exam.eligible_classes_updated", "exams", id, org.id, { eligible_class_ids: eligibleClassIds });
  revalidatePath(back);
  redirect(`${back}?access_ok=classes`);
}

/** Limited organizer invitation controls. Other advanced settings remain in the global console. */
export async function updateWorkspaceExamAccess(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const id = String(formData.get("exam_id") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) redirect("/dashboard/exams");
  const back = `/dashboard/exams/${id}`;
  if (!org || (org.status !== "active" && ctx.profile.platform_role !== "super_admin") || !(await canOperate(ctx, org.id, "candidate_links.edit", "exam_share_codes"))) redirect("/dashboard/exams");
  const action = String(formData.get("access_action") ?? "");
  const patch: Record<string, unknown> = {};
  if (action === "enable") patch.shared_link_enabled = true;
  else if (action === "disable") patch.shared_link_enabled = false;
  else if (action === "new_code") patch.access_code = genCode(8);
  else if (action === "new_link") patch.invite_token = crypto.randomUUID();
  else redirect(`${back}?access_error=invalid`);

  const supabase = await createClient();
  // Share links, access codes and personal-link rotation are a distinct
  // entitlement (Plan & Module Management), enforced server-side.
  const { entitlement: accessEnt } = await getCapabilities(supabase, ctx, org.id);
  requireModule(accessEnt, "exam_share_codes", `${back}?e=module`);
  const { data: updated, error } = await supabase.from("exams").update(patch)
    .eq("id", id).eq("organization_id", org.id).select("id").maybeSingle();
  if (error || !updated) redirect(`${back}?access_error=failed`);
  // Separate write: never claim the audit succeeded if its insert fails. Do not
  // log the new link or access code. Existing links/codes may already have rotated.
  let auditFailed = false;
  try {
    const admin = createAdminClient();
    const result = await admin.from("audit_logs").insert({ actor_id: ctx.user.id, organization_id: org.id, action: `exam.invitation.${action}`, entity: "exams", entity_id: id, metadata: { action, source: "workspace" } });
    auditFailed = Boolean(result.error);
  } catch { auditFailed = true; }
  revalidatePath(back);
  if (auditFailed) redirect(`${back}?access_error=audit`);
  redirect(`${back}?access_ok=1`);
}

/**
 * Ask the configured model for criterion suggestions for one written answer.
 *
 * This action never writes a mark. It stores proposals, attributed to the
 * provider and model that produced them, for a human to accept or reject. When
 * no credential is configured it refuses — there is no code path that produces
 * marks without a model and pretends otherwise.
 */
export async function proposeAiMarks(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "grading.edit", "exam_results"))) redirect("/dashboard/exams");
  const answerId = String(formData.get("answer_id") ?? "");
  const attemptId = String(formData.get("attempt_id") ?? "");
  const examId = String(formData.get("exam_id") ?? "");
  const rubricId = String(formData.get("rubric_id") ?? "");
  const back = `/dashboard/exams/${encodeURIComponent(examId)}`;
  const fail = (code: string): never => redirect(`${back}?ai_error=${code}`);
  if (!answerId || !attemptId || !examId || !rubricId) return fail("invalid");

  // Checked before any work, so an unconfigured deployment costs nothing and
  // says why rather than appearing to succeed.
  const availability = describeAiMarking();
  if (!availability.configured) return fail("unconfigured");

  const supabase = await createClient();
  const loaded = await loadRubricMarkingContext(supabase, org.id, { answerId, attemptId, examId, rubricId });
  if (!loaded.ok) return fail(loaded.code);
  const { answerText, questionPrompt, maxPoints, criteria } = loaded.ctx;

  let outcome;
  try {
    outcome = await suggestCriterionMarks({ question: questionPrompt, answer: answerText, criteria, maxPoints });
  } catch (error) {
    if (error instanceof AiMarkingError) {
      if (error.code === "unconfigured") return fail("unconfigured");
      if (error.code === "invalid_response") return fail("invalid_response");
      return fail("provider");
    }
    return fail("provider");
  }

  const admin = createAdminClient();
  // A newer suggestion replaces the old live ones; decided history is untouched.
  const { error: supersedeError } = await admin
    .from("ai_marking_proposals")
    .update({ status: "superseded" })
    .eq("answer_id", answerId)
    .eq("status", "proposed");
  if (supersedeError) return fail("failed");

  const answerDigest = createHash("sha256").update(answerText).digest("hex");
  const { error: insertError } = await admin.from("ai_marking_proposals").insert(
    outcome.suggestions.map((suggestion) => ({
      answer_id: answerId,
      attempt_id: attemptId,
      exam_id: examId,
      organization_id: org.id,
      rubric_id: rubricId,
      criterion_id: suggestion.criterionId,
      proposed_marks: suggestion.marks,
      rationale: suggestion.rationale,
      provider: outcome.provider,
      model: outcome.model,
      prompt_digest: outcome.promptDigest,
      answer_digest: answerDigest,
      status: "proposed",
      requested_by: ctx.user.id,
    })),
  );
  if (insertError) return fail("failed");

  revalidatePath(back);
  revalidatePath(`/dashboard/exams/${examId}/grades`);
  redirect(`${back}?ai_ok=proposed#ai-${answerId}`);
}

/**
 * Record a human decision on one suggestion. Acceptance is the only path from a
 * suggestion to a mark: it writes the criterion score, marks the answer as
 * `ai_assisted` (which the database logs as its own change type), and stamps who
 * decided. Rejection writes no marks at all.
 */
export async function decideAiProposal(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "grading.edit", "exam_results"))) redirect("/dashboard/exams");
  const proposalId = String(formData.get("proposal_id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const rawMarks = String(formData.get("marks") ?? "").trim();
  const note = String(formData.get("note") ?? "").slice(0, 500) || null;
  const examId = String(formData.get("exam_id") ?? "");
  const back = `/dashboard/exams/${encodeURIComponent(examId)}`;
  const fail = (code: string): never => redirect(`${back}?ai_error=${code}`);
  const done = (code: string): never => redirect(`${back}?ai_ok=${code}#ai-${String(formData.get("answer_id") ?? "")}`);
  if (!proposalId || !examId || !["accept", "reject"].includes(decision)) return fail("invalid");

  const supabase = await createClient();
  const { data: proposal } = await supabase
    .from("ai_marking_proposals")
    .select("id, answer_id, attempt_id, exam_id, rubric_id, criterion_id, proposed_marks, status")
    .eq("id", proposalId).eq("organization_id", org.id).maybeSingle();
  if (!proposal || proposal.exam_id !== examId) return fail("invalid");
  if (proposal.status !== "proposed") return fail("decided");

  const loaded = await loadRubricMarkingContext(supabase, org.id, {
    answerId: proposal.answer_id,
    attemptId: proposal.attempt_id,
    examId: proposal.exam_id,
    rubricId: proposal.rubric_id,
  });
  if (!loaded.ok) return fail(loaded.code);
  const { criteria, maxPoints, attemptId: attemptRowId } = loaded.ctx;

  const admin = createAdminClient();
  const decidedAt = new Date().toISOString();

  if (decision === "reject") {
    const { error } = await admin
      .from("ai_marking_proposals")
      .update({ status: "rejected", decided_by: ctx.user.id, decided_at: decidedAt, decision_note: note })
      .eq("id", proposalId).eq("status", "proposed");
    if (error) return fail("failed");
    revalidatePath(back);
    done("rejected");
  }

  const criterion = criteria.find((c) => c.id === proposal.criterion_id);
  if (!criterion) return fail("invalid");
  const marks = rawMarks === "" ? Number(proposal.proposed_marks) : Number(rawMarks);
  if (!Number.isFinite(marks) || marks < 0) return fail("marks");
  if (marks > criterion.maxMarks) return fail("marks");

  // Replace this marker's score for the criterion with the accepted value.
  const { error: scoreError } = await supabase.from("answer_rubric_scores").upsert(
    {
      answer_id: proposal.answer_id,
      attempt_id: proposal.attempt_id,
      question_id: loaded.ctx.questionId,
      rubric_id: proposal.rubric_id,
      criterion_id: proposal.criterion_id,
      organization_id: org.id,
      marks_awarded: marks,
      grader_id: ctx.user.id,
      note: note ?? `Accepted AI suggestion (${proposal.id.slice(0, 8)})`,
    },
    { onConflict: "answer_id,criterion_id,grader_id" },
  );
  if (scoreError) return fail("failed");

  const { error: acceptError } = await admin
    .from("ai_marking_proposals")
    .update({ status: "accepted", decided_by: ctx.user.id, decided_at: decidedAt, decided_marks: marks, decision_note: note })
    .eq("id", proposalId).eq("status", "proposed");
  if (acceptError) return fail("partial");

  // The answer total is only meaningful once every criterion has a score from
  // this marker; deciding one criterion must not silently produce a low total.
  const { data: allScores } = await supabase
    .from("answer_rubric_scores")
    .select("criterion_id, marks_awarded")
    .eq("answer_id", proposal.answer_id)
    .eq("grader_id", ctx.user.id);
  const scored = new Set((allScores ?? []).map((row) => row.criterion_id as string));
  const remaining = criteria.filter((c) => !scored.has(c.id)).length;

  if (remaining > 0) {
    revalidatePath(back);
    done(`remaining-${remaining}`);
  }

  const total = Math.round(
    (allScores ?? [])
      .filter((row) => criteria.some((c) => c.id === row.criterion_id))
      .reduce((sum, row) => sum + Number(row.marks_awarded ?? 0), 0) * 100,
  ) / 100;
  if (!Number.isFinite(maxPoints) || total > maxPoints) return fail("rubric_total");

  const { data: updated, error: updateError } = await supabase
    .from("exam_answers")
    .update({
      points_awarded: total,
      is_correct: total > 0,
      marked_by: ctx.user.id,
      ...(note ? { marker_note: note } : {}),
      grading_method: "ai_assisted",
      updated_at: decidedAt,
    })
    .eq("id", proposal.answer_id).eq("attempt_id", attemptRowId).select("id").maybeSingle();
  if (updateError || !updated) return fail("partial");

  if ((await recomputeAttempt(supabase, attemptRowId, proposal.exam_id)) === null) return fail("partial");
  revalidatePath(back);
  revalidatePath(`/dashboard/exams/${proposal.exam_id}/grades`);
  done("accepted");
}

/**
 * CONTINUE EXAM / RESTART EXAM for a native security interruption.
 *
 * Organization Admin scope: the incident's organization must equal the active
 * workspace, and the actor needs the same proctoring-management permission as
 * the existing incident review action. Students have no route to this action.
 */
export async function authorizeSecurityRecoveryAction(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  const examId = String(formData.get("exam_id") ?? "");
  const incidentId = String(formData.get("incident_id") ?? "");
  const operation = String(formData.get("operation") ?? "");
  const back = /^[0-9a-f-]{36}$/i.test(examId) ? `/dashboard/exams/${examId}` : "/dashboard/exams";
  if (
    !org ||
    (org.status !== "active" && ctx.profile.platform_role !== "super_admin") ||
    !(await canOperate(ctx, org.id, "proctoring.manage", "proctoring"))
  ) {
    redirect("/dashboard/exams");
  }
  if (!/^[0-9a-f-]{36}$/i.test(incidentId) || !["continue", "restart"].includes(operation)) {
    redirect(`${back}?security_error=invalid`);
  }

  const result = await authorizeSecurityRecovery(createAdminClient(), {
    incidentId,
    operation: operation as "continue" | "restart",
    actorId: ctx.user.id,
    organizationId: org.id,
    isSuperAdmin: false,
  });
  if (!result.ok) {
    redirect(`${back}?security_error=${encodeURIComponent(result.error ?? "failed")}`);
  }
  revalidatePath("/dashboard/exams");
  revalidatePath(back);
  revalidatePath(`/dashboard/exams/${result.examId}`);
  redirect(`${back}?security_ok=${result.operation}`);
}
