"use server";

import { audit, fstr, requireSuperAdmin } from "@/lib/admin";
import { isUuid, loadAocRound, loadSubmissionById, buildRevisionSnapshot } from "@/lib/competitions/areasOfConcentration";
import { createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const BASE = "/admin/competitions/areas-of-concentration";

function back(submissionId: string, query: string): string {
  return `${BASE}/${submissionId}?${query}`;
}

/**
 * Move one contribution through the Committee's workflow.
 *
 * The transitions are enumerated rather than free-form: an organizer reviewing
 * a school's academic proposal can put it under review, ask the teacher for a
 * change, or approve it — and each of those writes an append-only revision, so
 * the history reads as a record rather than as a log of clicks.
 *
 * Approval is refused while the contribution has no topics: approving an empty
 * proposal would tell the competition that a class has nothing to be examined
 * on, which is never true and is usually a mistake.
 */
export async function reviewSubmission(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const submissionId = fstr(formData, "submission_id", 60);
  const action = fstr(formData, "action", 40) ?? "";
  const note = (fstr(formData, "note", 2000) ?? "").trim();
  if (!isUuid(submissionId)) redirect(`${BASE}?e=missing`);

  const submission = await loadSubmissionById(submissionId!);
  if (!submission) redirect(`${BASE}?e=missing`);

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();

  if (action === "request_changes") {
    if (!note) redirect(back(submissionId!, "e=note"));
    const { error } = await admin
      .from("competition_submissions")
      .update({
        status: "changes_requested",
        review_note: note,
        reviewed_at: nowIso,
        reviewed_by: ctx.user.id,
        revision: submission!.revision + 1,
      })
      .eq("id", submissionId!);
    if (error) redirect(back(submissionId!, "e=failed"));
    await admin.from("competition_submission_revisions").insert({
      submission_id: submissionId!,
      organization_id: submission!.organizationId,
      revision: submission!.revision + 1,
      status: "changes_requested",
      snapshot: buildRevisionSnapshot(submission!.topics),
      change_kind: "changes_requested",
      note,
      changed_by: ctx.user.id,
    });
    await audit(ctx, "competition.aoc.changes_requested", "competition_submissions", submissionId!, submission!.organizationId, {
      grade: submission!.classGrade,
      subject: submission!.subject,
    });
    revalidatePath(BASE);
    revalidatePath(`${BASE}/${submissionId}`);
    redirect(back(submissionId!, "ok=changes_requested"));
  }

  if (action === "under_review") {
    const { error } = await admin
      .from("competition_submissions")
      .update({
        status: "under_review",
        reviewed_at: nowIso,
        reviewed_by: ctx.user.id,
        revision: submission!.revision + 1,
      })
      .eq("id", submissionId!);
    if (error) redirect(back(submissionId!, "e=failed"));
    await admin.from("competition_submission_revisions").insert({
      submission_id: submissionId!,
      organization_id: submission!.organizationId,
      revision: submission!.revision + 1,
      status: "under_review",
      snapshot: buildRevisionSnapshot(submission!.topics),
      change_kind: "clarification",
      note: note || null,
      changed_by: ctx.user.id,
    });
    await audit(ctx, "competition.aoc.under_review", "competition_submissions", submissionId!, submission!.organizationId, {
      grade: submission!.classGrade,
      subject: submission!.subject,
    });
    revalidatePath(BASE);
    revalidatePath(`${BASE}/${submissionId}`);
    redirect(back(submissionId!, "ok=under_review"));
  }

  if (action === "approve") {
    if (submission!.topics.length === 0) {
      redirect(back(submissionId!, "e=empty"));
    }
    if (submission!.status === "approved") {
      redirect(back(submissionId!, "ok=already_approved"));
    }
    const { error } = await admin
      .from("competition_submissions")
      .update({
        status: "approved",
        review_note: null,
        reviewed_at: nowIso,
        reviewed_by: ctx.user.id,
        approved_at: nowIso,
        approved_by: ctx.user.id,
        revision: submission!.revision + 1,
      })
      .eq("id", submissionId!);
    if (error) redirect(back(submissionId!, "e=failed"));
    await admin.from("competition_submission_revisions").insert({
      submission_id: submissionId!,
      organization_id: submission!.organizationId,
      revision: submission!.revision + 1,
      status: "approved",
      snapshot: buildRevisionSnapshot(submission!.topics),
      change_kind: "approved",
      note: note || null,
      changed_by: ctx.user.id,
    });
    await audit(ctx, "competition.aoc.approved", "competition_submissions", submissionId!, submission!.organizationId, {
      grade: submission!.classGrade,
      subject: submission!.subject,
      topics: submission!.topics.length,
    });
    revalidatePath(BASE);
    revalidatePath(`${BASE}/${submissionId}`);
    redirect(back(submissionId!, "ok=approved"));
  }

  redirect(back(submissionId!, "e=action"));
}

/**
 * Reopen an approved contribution so the teacher can correct it.
 *
 * Approval is not a vault: a school may realise a chapter was mistyped. The
 * approval stays in the history; the submission returns to the teacher's hands.
 */
export async function reopenSubmission(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const submissionId = fstr(formData, "submission_id", 60);
  if (!isUuid(submissionId)) redirect(`${BASE}?e=missing`);
  const submission = await loadSubmissionById(submissionId!);
  if (!submission) redirect(`${BASE}?e=missing`);

  const admin = createAdminClient();
  const note = (fstr(formData, "note", 2000) ?? "").trim();
  const { error } = await admin
    .from("competition_submissions")
    .update({
      status: "changes_requested",
      review_note: note || "The Organizing Committee has reopened this contribution for correction.",
      reviewed_at: new Date().toISOString(),
      reviewed_by: ctx.user.id,
      approved_at: null,
      approved_by: null,
      revision: submission.revision + 1,
    })
    .eq("id", submissionId!);
  if (error) redirect(back(submissionId!, "e=failed"));
  await admin.from("competition_submission_revisions").insert({
    submission_id: submissionId!,
    organization_id: submission.organizationId,
    revision: submission.revision + 1,
    status: "changes_requested",
    snapshot: buildRevisionSnapshot(submission.topics),
    change_kind: "reopened",
    note: note || null,
    changed_by: ctx.user.id,
  });
  await audit(ctx, "competition.aoc.reopened", "competition_submissions", submissionId!, submission.organizationId, {
    grade: submission.classGrade,
    subject: submission.subject,
  });
  revalidatePath(BASE);
  revalidatePath(`${BASE}/${submissionId}`);
  redirect(back(submissionId!, "ok=reopened"));
}

/** Revoke or restore one submission link. */
export async function setInviteState(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const inviteId = fstr(formData, "invite_id", 60);
  const action = fstr(formData, "action", 20) ?? "";
  if (!isUuid(inviteId)) redirect(`${BASE}/links?e=missing`);

  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("competition_submission_invites")
    .select("id, round_id, class_grade, subject, organization_id, teacher_email")
    .eq("id", inviteId!)
    .maybeSingle();
  if (!invite) redirect(`${BASE}/links?e=missing`);

  if (action === "revoke") {
    await admin
      .from("competition_submission_invites")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", inviteId!);
  } else if (action === "restore") {
    await admin.from("competition_submission_invites").update({ revoked_at: null }).eq("id", inviteId!);
  } else if (action === "rotate") {
    // A new token invalidates the old URL immediately: every copy of the old
    // link stops resolving, which is the point of rotating it.
    await admin
      .from("competition_submission_invites")
      .update({
        token: crypto.randomUUID(),
        revoked_at: null,
        expires_at: new Date(Date.now() + 150 * 24 * 3600 * 1000).toISOString(),
      })
      .eq("id", inviteId!);
  } else {
    redirect(`${BASE}/links?e=action`);
  }

  await audit(ctx, `competition.aoc.invite_${action}`, "competition_submission_invites", inviteId!, invite.organization_id as string, {
    grade: invite.class_grade,
    subject: invite.subject,
  });
  revalidatePath(`${BASE}/links`);
  redirect(`${BASE}/links?ok=${action}`);
}

/** Bind one link to a named colleague, so a forwarded copy cannot be used. */
export async function bindInvite(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const inviteId = fstr(formData, "invite_id", 60);
  const email = (fstr(formData, "teacher_email", 200) ?? "").trim().toLowerCase();
  if (!isUuid(inviteId)) redirect(`${BASE}/links?e=missing`);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect(`${BASE}/links?e=email`);

  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("competition_submission_invites")
    .select("organization_id, class_grade, subject")
    .eq("id", inviteId!)
    .maybeSingle();
  await admin
    .from("competition_submission_invites")
    .update({ teacher_email: email || null })
    .eq("id", inviteId!);
  await audit(ctx, "competition.aoc.invite_bound", "competition_submission_invites", inviteId!, (invite?.organization_id as string) ?? null, {
    grade: invite?.class_grade,
    subject: invite?.subject,
    bound: Boolean(email),
  });
  revalidatePath(`${BASE}/links`);
  redirect(`${BASE}/links?ok=bound`);
}

/** Open or close the submission window. */
export async function setRoundStatus(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const status = fstr(formData, "status", 20) ?? "";
  if (!["open", "closed", "archived"].includes(status)) redirect(`${BASE}?e=status`);
  const round = await loadAocRound();
  if (!round) redirect(`${BASE}?e=missing`);

  const admin = createAdminClient();
  await admin.from("competition_submission_rounds").update({ status }).eq("id", round.id);
  await audit(ctx, `competition.aoc.round_${status}`, "competition_submission_rounds", round.id, round.organizationId, {
    academicYear: round.academicYearLabel,
  });
  revalidatePath(BASE);
  redirect(`${BASE}?ok=round_${status}`);
}
