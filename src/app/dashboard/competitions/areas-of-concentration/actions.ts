"use server";

import { audit, fstr } from "@/lib/admin";
import { isUuid, buildRevisionSnapshot, loadSubmissionById } from "@/lib/competitions/areasOfConcentration";
import {
  createAocRound,
  generateAocInvites,
  roundKeyFrom,
  setAocRoundStatus,
  updateAocRoundScope,
  type AocRoundDraft,
} from "@/lib/competitions/aocRounds";
import { isAocGrade, isAocSubject } from "@/lib/competitions/aocCopy";
import { createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAocOrganizer } from "./guard";

const BASE = "/dashboard/competitions/areas-of-concentration";

/**
 * Everything here re-checks the caller's own organization role on the server.
 *
 * The page also hides what a role may not do, but a hidden button is not a
 * boundary: a server action is reachable by anyone who can post the request.
 * So each entry point starts with the same two facts — the caller is signed in,
 * and the caller is an owner or administrator of the organization they are
 * acting in — and every write is additionally scoped to that organization in
 * the query, so a forged id cannot reach a second tenant.
 */
async function context() {
  // Refusals land on the competitions page; the action then re-validates what
  // came back through the form. A server action is a public endpoint, so the
  // gate cannot live only in the page that renders the button.
  return requireAocOrganizer();
}

function roundPath(roundId: string, query = ""): string {
  return `${BASE}/${roundId}${query ? `?${query}` : ""}`;
}

/** Read a checkbox group as a clean list of canonical values. */
function readList(formData: FormData, name: string): string[] {
  return formData
    .getAll(name)
    .map((v) => String(v))
    .filter(Boolean);
}

function asIso(value: string | null): string | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

/**
 * Create a collection and, in the same request, issue its invitation links.
 *
 * The links are generated here rather than on a second page load so an
 * administrator who submits the form once has a usable collection; the
 * generation is idempotent, so a retry is harmless.
 */
export async function createRound(formData: FormData) {
  const { ctx, org } = await context();

  const title = (fstr(formData, "title", 200) ?? "").trim();
  const academicYearLabel = (fstr(formData, "academic_year_label", 40) ?? "").trim();
  const explicitKey = (fstr(formData, "round_key", 100) ?? "").trim();
  const roundKey = explicitKey || roundKeyFrom(title, academicYearLabel);

  const grades = readList(formData, "grades").filter((g) => isAocGrade(g));
  const subjects = readList(formData, "subjects").filter((s) => isAocSubject(s));
  const lifetimeRaw = Number.parseInt(fstr(formData, "invite_lifetime_days", 5) ?? "", 10);
  const status = formData.get("status") === "open" ? "open" : "draft";

  const draft: AocRoundDraft = {
    organizationId: org.id,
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
  if (!result.ok) redirect(`${BASE}/new?e=${result.error}`);

  await audit(ctx, "competition.aoc.round_created", "competition_submission_rounds", result.round.id, org.id, {
    roundKey,
    academicYear: academicYearLabel,
    grades: grades.length,
    subjects: subjects.length,
    linksCreated: result.links?.created ?? 0,
  });

  revalidatePath(BASE);
  const created = result.links?.created ?? 0;
  redirect(roundPath(result.round.id, `ok=created&links=${created}`));
}

/** Issue any invitation link this round is missing. Never duplicates one. */
export async function generateLinks(formData: FormData) {
  const { ctx, org } = await context();
  const roundId = fstr(formData, "round_id", 60);
  if (!isUuid(roundId)) redirect(`${BASE}?e=missing`);

  const admin = createAdminClient();
  const { data: round } = await admin
    .from("competition_submission_rounds")
    .select("id, organization_id, settings")
    .eq("id", roundId!)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!round) redirect(`${BASE}?e=notFound`);

  const { loadAocRoundById } = await import("@/lib/competitions/areasOfConcentration");
  const full = await loadAocRoundById(roundId!, org.id);
  if (!full) redirect(`${BASE}?e=notFound`);

  const links = await generateAocInvites(full, ctx.user.id);
  await audit(ctx, "competition.aoc.links_generated", "competition_submission_rounds", roundId!, org.id, {
    created: links.created,
    total: links.total,
  });
  revalidatePath(roundPath(roundId!));
  redirect(roundPath(roundId!, `ok=generated&links=${links.created}`));
}

/** Open, close, archive or return a collection to draft. */
export async function changeRoundStatus(formData: FormData) {
  const { ctx, org } = await context();
  const roundId = fstr(formData, "round_id", 60);
  const status = fstr(formData, "status", 20) ?? "";
  if (!isUuid(roundId)) redirect(`${BASE}?e=missing`);
  if (!["draft", "open", "closed", "archived"].includes(status)) redirect(`${BASE}?e=action`);

  const ok = await setAocRoundStatus(roundId!, org.id, status as "draft" | "open" | "closed" | "archived");
  if (!ok) redirect(roundPath(roundId!, "e=failed"));

  await audit(ctx, `competition.aoc.round_${status}`, "competition_submission_rounds", roundId!, org.id, { status });
  revalidatePath(BASE);
  revalidatePath(roundPath(roundId!));
  const code = status === "closed" ? "closed" : status === "open" ? "published" : status === "archived" ? "archived" : "reopened";
  redirect(roundPath(roundId!, `ok=${code}`));
}

/** Change which classes and subjects a collection covers, issuing new links. */
export async function updateScope(formData: FormData) {
  const { ctx, org } = await context();
  const roundId = fstr(formData, "round_id", 60);
  if (!isUuid(roundId)) redirect(`${BASE}?e=missing`);

  const grades = readList(formData, "grades").filter((g) => isAocGrade(g));
  const subjects = readList(formData, "subjects").filter((s) => isAocSubject(s));
  const lifetimeRaw = Number.parseInt(fstr(formData, "invite_lifetime_days", 5) ?? "", 10);

  const result = await updateAocRoundScope(
    roundId!,
    org.id,
    {
      grades,
      subjects,
      inviteLifetimeDays: Number.isFinite(lifetimeRaw) ? lifetimeRaw : 150,
      allowTeacherNameEntry: formData.get("allow_teacher_name_entry") !== "off",
    },
    ctx.user.id,
  );
  if (!result.ok) redirect(roundPath(roundId!, "e=grade"));

  await audit(ctx, "competition.aoc.scope_updated", "competition_submission_rounds", roundId!, org.id, {
    grades: grades.length,
    subjects: subjects.length,
    linksCreated: result.links?.created ?? 0,
  });
  revalidatePath(roundPath(roundId!));
  redirect(roundPath(roundId!, `ok=scope&links=${result.links?.created ?? 0}`));
}

/**
 * Review one contribution: under review, corrections requested, or approved.
 *
 * Identical transitions to the global console, because it is the same table and
 * the same history. The difference is the tenancy check: the submission must
 * belong to the caller's organization, verified against the round rather than
 * taken from the submitted form.
 */
export async function reviewSubmission(formData: FormData) {
  const { ctx, org } = await context();
  const submissionId = fstr(formData, "submission_id", 60);
  const action = fstr(formData, "action", 40) ?? "";
  const note = (fstr(formData, "note", 2000) ?? "").trim();
  if (!isUuid(submissionId)) redirect(`${BASE}?e=missing`);

  const submission = await loadSubmissionById(submissionId!);
  if (!submission || submission.organizationId !== org.id) redirect(`${BASE}?e=notFound`);

  const admin = createAdminClient();
  const nowIso = new Date().toISOString();
  const nextRevision = submission.revision + 1;

  if (action === "request_changes") {
    if (!note) redirect(roundPath(submission.roundId, "e=note"));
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
      .eq("organization_id", org.id);
    if (error) redirect(roundPath(submission.roundId, "e=failed"));
    await admin.from("competition_submission_revisions").insert({
      submission_id: submissionId!,
      organization_id: org.id,
      revision: nextRevision,
      status: "changes_requested",
      snapshot: buildRevisionSnapshot(submission.topics),
      change_kind: "changes_requested",
      note,
      changed_by: ctx.user.id,
    });
    await audit(ctx, "competition.aoc.changes_requested", "competition_submissions", submissionId!, org.id, {
      grade: submission.classGrade,
      subject: submission.subject,
    });
  } else if (action === "under_review") {
    const { error } = await admin
      .from("competition_submissions")
      .update({ status: "under_review", reviewed_at: nowIso, reviewed_by: ctx.user.id, revision: nextRevision })
      .eq("id", submissionId!)
      .eq("organization_id", org.id);
    if (error) redirect(roundPath(submission.roundId, "e=failed"));
    await admin.from("competition_submission_revisions").insert({
      submission_id: submissionId!,
      organization_id: org.id,
      revision: nextRevision,
      status: "under_review",
      snapshot: buildRevisionSnapshot(submission.topics),
      change_kind: "clarification",
      note: note || null,
      changed_by: ctx.user.id,
    });
    await audit(ctx, "competition.aoc.under_review", "competition_submissions", submissionId!, org.id, {
      grade: submission.classGrade,
      subject: submission.subject,
    });
  } else if (action === "approve") {
    if (submission.topics.length === 0) redirect(roundPath(submission.roundId, "e=empty"));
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
        .eq("organization_id", org.id);
      if (error) redirect(roundPath(submission.roundId, "e=failed"));
      await admin.from("competition_submission_revisions").insert({
        submission_id: submissionId!,
        organization_id: org.id,
        revision: nextRevision,
        status: "approved",
        snapshot: buildRevisionSnapshot(submission.topics),
        change_kind: "approved",
        note: note || null,
        changed_by: ctx.user.id,
      });
      await audit(ctx, "competition.aoc.approved", "competition_submissions", submissionId!, org.id, {
        grade: submission.classGrade,
        subject: submission.subject,
        topics: submission.topics.length,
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
      .eq("organization_id", org.id);
    if (error) redirect(roundPath(submission.roundId, "e=failed"));
    await admin.from("competition_submission_revisions").insert({
      submission_id: submissionId!,
      organization_id: org.id,
      revision: nextRevision,
      status: "changes_requested",
      snapshot: buildRevisionSnapshot(submission.topics),
      change_kind: "reopened",
      note: note || null,
      changed_by: ctx.user.id,
    });
    await audit(ctx, "competition.aoc.reopened", "competition_submissions", submissionId!, org.id, {
      grade: submission.classGrade,
      subject: submission.subject,
    });
  } else {
    redirect(roundPath(submission.roundId, "e=action"));
  }

  revalidatePath(BASE);
  revalidatePath(roundPath(submission.roundId));
  redirect(roundPath(submission.roundId, "ok=reviewed"));
}

/**
 * Revoke, restore, rotate or address one invitation link.
 *
 * The link must belong to the caller's organization, re-read from the row: the
 * form supplies only an id, and an id from another school must not be able to
 * take a link down.
 */
export async function manageInvite(formData: FormData) {
  const { ctx, org } = await context();
  const inviteId = fstr(formData, "invite_id", 60);
  const action = fstr(formData, "action", 20) ?? "";
  const teacherName = (fstr(formData, "teacher_name", 200) ?? "").trim();
  if (!isUuid(inviteId)) redirect(`${BASE}?e=missing`);

  const admin = createAdminClient();
  const { data: invite } = await admin
    .from("competition_submission_invites")
    .select("id, round_id, organization_id, class_grade, subject")
    .eq("id", inviteId!)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!invite) redirect(`${BASE}?e=notFound`);
  const back = roundPath(String(invite.round_id));

  if (action === "revoke") {
    await admin
      .from("competition_submission_invites")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", inviteId!)
      .eq("organization_id", org.id);
  } else if (action === "restore") {
    await admin
      .from("competition_submission_invites")
      .update({ revoked_at: null })
      .eq("id", inviteId!)
      .eq("organization_id", org.id);
  } else if (action === "rotate") {
    // A new token invalidates every copy of the old URL at once, which is the
    // point: a link that leaked is retired by rotation, not by hoping.
    await admin
      .from("competition_submission_invites")
      .update({
        token: crypto.randomUUID(),
        revoked_at: null,
        expires_at: new Date(Date.now() + 150 * 24 * 3600 * 1000).toISOString(),
      })
      .eq("id", inviteId!)
      .eq("organization_id", org.id);
  } else if (action === "bind") {
    await admin
      .from("competition_submission_invites")
      .update({ teacher_name: teacherName || null })
      .eq("id", inviteId!)
      .eq("organization_id", org.id);
  } else {
    redirect(`${back}?e=action`);
  }

  const code =
    action === "revoke" ? "inviteRevoked"
    : action === "restore" ? "inviteRestored"
    : action === "rotate" ? "inviteRotated"
    : "inviteBound";

  await audit(ctx, `competition.aoc.invite_${action}`, "competition_submission_invites", inviteId!, org.id, {
    grade: invite.class_grade,
    subject: invite.subject,
  });
  revalidatePath(back);
  redirect(`${back}?ok=${code}`);
}
