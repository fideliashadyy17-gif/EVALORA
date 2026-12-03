"use server";

import { audit, fstr, requireSuperAdmin } from "@/lib/admin";
import {
  buildRevisionSnapshot,
  isUuid,
  loadAocRound,
  loadAocRoundById,
  loadSubmissionById,
} from "@/lib/competitions/areasOfConcentration";
import { isAocGrade, isAocSubject } from "@/lib/competitions/aocCopy";
import {
  createAocRound,
  generateAocInvites,
  roundKeyFrom,
  setAocRoundStatus,
  updateAocRoundScope,
  type AocRoundDraft,
} from "@/lib/competitions/aocRounds";
import { createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const BASE = "/admin/competitions/areas-of-concentration";
const ROUNDS_BASE = `${BASE}/rounds`;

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

/* ═══════════════════════════════════════════════════════════════════════════
   Cross-organization management

   The actions above serve the original single-round Committee console. The
   actions below give the Super Admin the same management surface an
   organization administrator has, for every organization on the platform.

   They are separate functions rather than a mode flag on the old ones because
   the authorization story is different: there is no tenant in a Super Admin
   session, so every write derives its organization from the persisted round,
   invitation or submission being changed. Nothing except the create form — a
   Super Admin may legitimately choose any active organization — accepts an
   organization id from the browser. Every entry point still begins with
   `requireSuperAdmin()`.
   ═══════════════════════════════════════════════════════════════════════════ */

function readList(formData: FormData, name: string): string[] {
  return formData
    .getAll(name)
    .map((value) => String(value))
    .filter(Boolean);
}

function asIso(value: string | null): string | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

function roundManagePath(roundId: string, query = ""): string {
  return `${ROUNDS_BASE}/${roundId}${query ? `?${query}` : ""}`;
}

/** Create a collection for any active organization, and issue its links. */
export async function createRound(formData: FormData) {
  const ctx = await requireSuperAdmin();

  const organizationId = fstr(formData, "organization_id", 60);
  if (!isUuid(organizationId)) redirect(`${ROUNDS_BASE}/new?e=organization`);

  const admin = createAdminClient();
  const { data: organization } = await admin
    .from("organizations")
    .select("id, status")
    .eq("id", organizationId!)
    .maybeSingle();
  if (!organization || organization.status !== "active") {
    redirect(`${ROUNDS_BASE}/new?e=organization`);
  }

  const title = (fstr(formData, "title", 200) ?? "").trim();
  const academicYearLabel = (fstr(formData, "academic_year_label", 40) ?? "").trim();
  const explicitKey = (fstr(formData, "round_key", 100) ?? "").trim();
  const roundKey = explicitKey || roundKeyFrom(title, academicYearLabel);

  const grades = readList(formData, "grades").filter((grade) => isAocGrade(grade));
  const subjects = readList(formData, "subjects").filter((subject) => isAocSubject(subject));
  const lifetimeRaw = Number.parseInt(fstr(formData, "invite_lifetime_days", 5) ?? "", 10);
  const status = formData.get("status") === "open" ? "open" : "draft";

  const draft: AocRoundDraft = {
    organizationId: organizationId!,
    roundKey,
    title,
    academicYearLabel,
    academicYearId: null,
    description: (fstr(formData, "description", 8000) ?? "").trim() || null,
    instructions: (fstr(formData, "instructions", 8000) ?? "").trim() || null,
    opensAt: asIso(fstr(formData, "opens_at", 40)),
    closesAt: asIso(fstr(formData, "closes_at", 40)),
    status,
    settings: {
      grades,
      subjects,
      inviteLifetimeDays: Number.isFinite(lifetimeRaw) ? lifetimeRaw : 150,
      allowTeacherNameEntry: formData.get("allow_teacher_name_entry") !== "off",
    },
  };

  const result = await createAocRound(draft, { generateLinks: true, createdBy: ctx.user.id });
  if (!result.ok) redirect(`${ROUNDS_BASE}/new?e=${result.error}`);

  await audit(ctx, "competition.aoc.round_created", "competition_submission_rounds", result.round.id, organizationId!, {
    roundKey,
    academicYear: academicYearLabel,
    grades: grades.length,
    subjects: subjects.length,
    linksCreated: result.links?.created ?? 0,
    crossOrganization: true,
  });

  revalidatePath(ROUNDS_BASE);
  revalidatePath(roundManagePath(result.round.id));
  redirect(roundManagePath(result.round.id, `ok=created&links=${result.links?.created ?? 0}`));
}

/** Issue any missing invitation link for a round in any organization. */
export async function generateLinks(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const roundId = fstr(formData, "round_id", 60);
  if (!isUuid(roundId)) redirect(`${ROUNDS_BASE}?e=missing`);

  const round = await loadAocRoundById(roundId!);
  if (!round) redirect(`${ROUNDS_BASE}?e=notFound`);

  const links = await generateAocInvites(round, ctx.user.id);
  await audit(ctx, "competition.aoc.links_generated", "competition_submission_rounds", round.id, round.organizationId, {
    created: links.created,
    total: links.total,
    crossOrganization: true,
  });
  revalidatePath(roundManagePath(round.id));
  redirect(roundManagePath(round.id, `ok=generated&links=${links.created}`));
}

/** Open, close, archive or return any organization's round to draft. */
export async function changeRoundStatus(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const roundId = fstr(formData, "round_id", 60);
  const status = fstr(formData, "status", 20) ?? "";
  if (!isUuid(roundId)) redirect(`${ROUNDS_BASE}?e=missing`);
  if (!["draft", "open", "closed", "archived"].includes(status)) redirect(`${ROUNDS_BASE}?e=action`);

  const round = await loadAocRoundById(roundId!);
  if (!round) redirect(`${ROUNDS_BASE}?e=notFound`);

  const ok = await setAocRoundStatus(
    round.id,
    round.organizationId,
    status as "draft" | "open" | "closed" | "archived",
  );
  if (!ok) redirect(roundManagePath(round.id, "e=failed"));

  await audit(ctx, `competition.aoc.round_${status}`, "competition_submission_rounds", round.id, round.organizationId, {
    status,
    crossOrganization: true,
  });
  revalidatePath(ROUNDS_BASE);
  revalidatePath(roundManagePath(round.id));
  const code = status === "closed" ? "closed" : status === "open" ? "published" : status === "archived" ? "archived" : "reopened";
  redirect(roundManagePath(round.id, `ok=${code}`));
}

/** Change the classes and subjects a round covers, issuing new links. */
export async function updateScope(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const roundId = fstr(formData, "round_id", 60);
  if (!isUuid(roundId)) redirect(`${ROUNDS_BASE}?e=missing`);

  const round = await loadAocRoundById(roundId!);
  if (!round) redirect(`${ROUNDS_BASE}?e=notFound`);

  const grades = readList(formData, "grades").filter((grade) => isAocGrade(grade));
  const subjects = readList(formData, "subjects").filter((subject) => isAocSubject(subject));
  const lifetimeRaw = Number.parseInt(fstr(formData, "invite_lifetime_days", 5) ?? "", 10);

  const result = await updateAocRoundScope(
    round.id,
    round.organizationId,
    {
      grades,
      subjects,
      inviteLifetimeDays: Number.isFinite(lifetimeRaw) ? lifetimeRaw : 150,
      allowTeacherNameEntry: formData.get("allow_teacher_name_entry") !== "off",
    },
    ctx.user.id,
  );
  if (!result.ok) redirect(roundManagePath(round.id, "e=grade"));

  await audit(ctx, "competition.aoc.scope_updated", "competition_submission_rounds", round.id, round.organizationId, {
    grades: grades.length,
    subjects: subjects.length,
    linksCreated: result.links?.created ?? 0,
    crossOrganization: true,
  });
  revalidatePath(roundManagePath(round.id));
  redirect(roundManagePath(round.id, `ok=scope&links=${result.links?.created ?? 0}`));
}

/**
 * Review one contribution from the cross-organization console.
 *
 * The target organization is read from the submission row, never from the
 * form, so the same action is safe for every tenant.
 */
export async function reviewRoundSubmission(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const submissionId = fstr(formData, "submission_id", 60);
  const action = fstr(formData, "action", 40) ?? "";
  const note = (fstr(formData, "note", 2000) ?? "").trim();
  if (!isUuid(submissionId)) redirect(`${ROUNDS_BASE}?e=missing`);

  const submission = await loadSubmissionById(submissionId!);
  if (!submission) redirect(`${ROUNDS_BASE}?e=notFound`);
  const round = await loadAocRoundById(submission.roundId);
  if (!round) redirect(`${ROUNDS_BASE}?e=notFound`);

  const organizationId = submission.organizationId;
  const backToRound = (query: string) => roundManagePath(round.id, query);
  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const nextRevision = submission.revision + 1;

  if (action === "request_changes") {
    if (!note) redirect(backToRound("e=note"));
    const { error } = await admin
      .from("competition_submissions")
      .update({
        status: "changes_requested",
        review_note: note,
        reviewed_at: nowIso,
        reviewed_by: ctx.user.id,
        revision: nextRevision,
      })
      .eq("id", submissionId!)
      .eq("organization_id", organizationId);
    if (error) redirect(backToRound("e=failed"));
    await admin.from("competition_submission_revisions").insert({
      submission_id: submissionId!,
      organization_id: organizationId,
      revision: nextRevision,
      status: "changes_requested",
      snapshot: buildRevisionSnapshot(submission.topics),
      change_kind: "changes_requested",
      note,
      changed_by: ctx.user.id,
    });
    await audit(ctx, "competition.aoc.changes_requested", "competition_submissions", submissionId!, organizationId, {
      grade: submission.classGrade,
      subject: submission.subject,
      crossOrganization: true,
    });
  } else if (action === "under_review") {
    const { error } = await admin
      .from("competition_submissions")
      .update({ status: "under_review", reviewed_at: nowIso, reviewed_by: ctx.user.id, revision: nextRevision })
      .eq("id", submissionId!)
      .eq("organization_id", organizationId);
    if (error) redirect(backToRound("e=failed"));
    await admin.from("competition_submission_revisions").insert({
      submission_id: submissionId!,
      organization_id: organizationId,
      revision: nextRevision,
      status: "under_review",
      snapshot: buildRevisionSnapshot(submission.topics),
      change_kind: "clarification",
      note: note || null,
      changed_by: ctx.user.id,
    });
    await audit(ctx, "competition.aoc.under_review", "competition_submissions", submissionId!, organizationId, {
      grade: submission.classGrade,
      subject: submission.subject,
      crossOrganization: true,
    });
  } else if (action === "approve") {
    if (submission.topics.length === 0) redirect(backToRound("e=empty"));
    if (submission.status !== "approved") {
      const { error } = await admin
        .from("competition_submissions")
        .update({
          status: "approved",
          review_note: null,
          reviewed_at: nowIso,
          reviewed_by: ctx.user.id,
          approved_at: nowIso,
          approved_by: ctx.user.id,
          revision: nextRevision,
        })
        .eq("id", submissionId!)
        .eq("organization_id", organizationId);
      if (error) redirect(backToRound("e=failed"));
      await admin.from("competition_submission_revisions").insert({
        submission_id: submissionId!,
        organization_id: organizationId,
        revision: nextRevision,
        status: "approved",
        snapshot: buildRevisionSnapshot(submission.topics),
        change_kind: "approved",
        note: note || null,
        changed_by: ctx.user.id,
      });
      await audit(ctx, "competition.aoc.approved", "competition_submissions", submissionId!, organizationId, {
        grade: submission.classGrade,
        subject: submission.subject,
        topics: submission.topics.length,
        crossOrganization: true,
      });
    }
  } else if (action === "reopen") {
    const { error } = await admin
      .from("competition_submissions")
      .update({
        status: "changes_requested",
        review_note: note || "The Organizing Committee has reopened this contribution for correction.",
        reviewed_at: nowIso,
        reviewed_by: ctx.user.id,
        approved_at: null,
        approved_by: null,
        revision: nextRevision,
      })
      .eq("id", submissionId!)
      .eq("organization_id", organizationId);
    if (error) redirect(backToRound("e=failed"));
    await admin.from("competition_submission_revisions").insert({
      submission_id: submissionId!,
      organization_id: organizationId,
      revision: nextRevision,
      status: "changes_requested",
      snapshot: buildRevisionSnapshot(submission.topics),
      change_kind: "reopened",
      note: note || null,
      changed_by: ctx.user.id,
    });
    await audit(ctx, "competition.aoc.reopened", "competition_submissions", submissionId!, organizationId, {
      grade: submission.classGrade,
      subject: submission.subject,
      crossOrganization: true,
    });
  } else {
    redirect(backToRound("e=action"));
  }

  revalidatePath(ROUNDS_BASE);
  revalidatePath(roundManagePath(round.id));
  redirect(backToRound("ok=reviewed"));
}

/** Revoke, restore, rotate or address one invitation link in any organization. */
export async function manageInvite(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const inviteId = fstr(formData, "invite_id", 60);
  const action = fstr(formData, "action", 20) ?? "";
  const teacherName = (fstr(formData, "teacher_name", 200) ?? "").trim();
  if (!isUuid(inviteId)) redirect(`${ROUNDS_BASE}?e=missing`);

  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("competition_submission_invites")
    .select("id, round_id, organization_id, class_grade, subject")
    .eq("id", inviteId!)
    .maybeSingle();
  if (!invite) redirect(`${ROUNDS_BASE}?e=notFound`);

  const organizationId = String(invite.organization_id);
  const roundId = String(invite.round_id);
  const backToRound = (query: string) => roundManagePath(roundId, query);

  if (action === "revoke") {
    await admin
      .from("competition_submission_invites")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", inviteId!)
      .eq("organization_id", organizationId);
  } else if (action === "restore") {
    await admin
      .from("competition_submission_invites")
      .update({ revoked_at: null })
      .eq("id", inviteId!)
      .eq("organization_id", organizationId);
  } else if (action === "rotate") {
    await admin
      .from("competition_submission_invites")
      .update({
        token: crypto.randomUUID(),
        revoked_at: null,
        expires_at: new Date(Date.now() + 150 * 24 * 3600 * 1000).toISOString(),
      })
      .eq("id", inviteId!)
      .eq("organization_id", organizationId);
  } else if (action === "bind") {
    await admin
      .from("competition_submission_invites")
      .update({ teacher_name: teacherName || null })
      .eq("id", inviteId!)
      .eq("organization_id", organizationId);
  } else {
    redirect(backToRound("e=action"));
  }

  const code =
    action === "revoke"
      ? "inviteRevoked"
      : action === "restore"
        ? "inviteRestored"
        : action === "rotate"
          ? "inviteRotated"
          : "inviteBound";

  await audit(ctx, `competition.aoc.invite_${action}`, "competition_submission_invites", inviteId!, organizationId, {
    grade: invite.class_grade,
    subject: invite.subject,
    crossOrganization: true,
  });
  revalidatePath(roundManagePath(roundId));
  redirect(backToRound(`ok=${code}`));
}
