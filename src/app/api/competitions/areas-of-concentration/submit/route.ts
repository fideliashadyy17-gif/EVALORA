import {
  buildRevisionSnapshot,
  classForGrade,
  isUuid,
  listAocClasses,
  resolveInvite,
  touchInviteActivity,
} from "@/lib/competitions/areasOfConcentration";
import { isAocSubject } from "@/lib/competitions/aocCopy";
import { createAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Save or submit an Areas of Concentration contribution.
 *
 * The invitation token IS the credential. A mathematics teacher is handed one
 * link and must not have to create an EVALORA account to propose chapters, so
 * there is no session check here — the token is validated server-side on every
 * call, and everything else follows from it:
 *
 *   · the seat (round, class, subject) comes from the invitation, never from
 *     the payload, so an edited request cannot post into another class or the
 *     other mathematics subject;
 *   · the teacher's identity comes from the invitation, so it cannot be edited;
 *   · the token can be revoked or expired by the organizer, and both are
 *     enforced here rather than only in the page.
 *
 * A token grants access to exactly one seat and nothing else: there is no way
 * to enumerate, read or write another teacher's contribution through it.
 *
 * Idempotent by seat: one contribution per (round, grade, subject, teacher).
 * Saving again updates that row and appends a revision; it never inserts a
 * second one.
 */

interface TopicInput {
  title?: unknown;
  description?: unknown;
}

const MAX_TOPICS = 200;
const MAX_TITLE = 300;
const MAX_DESCRIPTION = 1000;
const MAX_COMMENT = 2000;

function cleanTopics(raw: unknown): { title: string; description: string | null }[] | string {
  if (!Array.isArray(raw)) return "topics";
  if (raw.length > MAX_TOPICS) return "topics";
  const out: { title: string; description: string | null }[] = [];
  for (const item of raw as TopicInput[]) {
    const title = typeof item?.title === "string" ? item.title.trim() : "";
    if (!title) continue; // an empty row is dropped, never stored, never an error
    if (title.length > MAX_TITLE) return "topic_too_long";
    const description = typeof item?.description === "string" ? item.description.trim() : "";
    if (description.length > MAX_DESCRIPTION) return "description_too_long";
    out.push({ title, description: description || null });
  }
  return out;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | {
        token?: string;
        mode?: "draft" | "submit";
        subject?: unknown;
        grade?: unknown;
        fullName?: unknown;
        generalComment?: unknown;
        topics?: unknown;
      }
    | null;

  if (!body || !isUuid(body.token)) {
    return Response.json({ ok: false, error: "invalid" }, { status: 400 });
  }
  const mode = body.mode === "submit" ? "submit" : "draft";

  const state = await resolveInvite(body.token);
  if (state.kind === "expired") return Response.json({ ok: false, error: "invite_expired" }, { status: 410 });
  if (state.kind === "revoked") return Response.json({ ok: false, error: "invite_revoked" }, { status: 410 });
  if (state.kind === "round_closed") return Response.json({ ok: false, error: "round_closed" }, { status: 409 });
  if (state.kind !== "valid") return Response.json({ ok: false, error: "invalid" }, { status: 404 });

  const { invite, round } = state;

  // The seat comes from the invitation, not from the payload: a bound link
  // cannot be redirected to another grade or subject by editing the request.
  const grade = invite.classGrade;
  const subject = invite.subject;
  if (!isAocSubject(subject) || !grade) {
    return Response.json({ ok: false, error: "invalid" }, { status: 400 });
  }
  if (typeof body.subject === "string" && isAocSubject(body.subject) && body.subject !== subject) {
    return Response.json({ ok: false, error: "subject_mismatch" }, { status: 400 });
  }
  if (typeof body.grade === "string" && body.grade && body.grade !== grade) {
    return Response.json({ ok: false, error: "grade_mismatch" }, { status: 400 });
  }

  // Identity: the name printed on the invitation wins. When the organizer has
  // not named the teacher yet, the teacher types it once and it is stored on
  // that seat — it is still never able to differ from the invitation on a later
  // save, because the invitation is authoritative as soon as it carries a name.
  const invitedName = (invite.teacherName ?? "").trim();
  const typedName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const fullName = invitedName || typedName;
  if (fullName.length < 2) return Response.json({ ok: false, error: "name_required" }, { status: 400 });

  const generalCommentRaw = typeof body.generalComment === "string" ? body.generalComment.trim() : "";
  if (generalCommentRaw.length > MAX_COMMENT) {
    return Response.json({ ok: false, error: "comment_too_long" }, { status: 400 });
  }
  const generalComment = generalCommentRaw || null;

  const topics = cleanTopics(body.topics);
  if (typeof topics === "string") return Response.json({ ok: false, error: topics }, { status: 400 });
  if (mode === "submit" && topics.length === 0) {
    return Response.json({ ok: false, error: "topics_required" }, { status: 400 });
  }

  const admin = createAdminClient();

  /* ── The teacher's own seat ───────────────────────────────────────────── */
  // One seat, one contribution. The lookup is on the invitation's seat; it does
  // not filter by user, because a token-bound seat has no user.
  const { data: existing } = await admin
    .from("competition_submissions")
    .select("id, status, revision")
    .eq("round_id", round.id)
    .eq("class_grade", grade)
    .eq("subject", subject)
    .order("revision", { ascending: false })
    .limit(1)
    .maybeSingle();

  const current = existing as { id: string; status: string; revision: number } | null;

  // An approved contribution is closed to further edits: the Committee's
  // approval refers to a specific text, and silently changing it afterwards
  // would make the approval meaningless.
  if (current?.status === "approved") {
    return Response.json({ ok: false, error: "read_only" }, { status: 409 });
  }

  // A teacher may not move an existing seat onto a different grade or subject
  // through this route: the invitation decides the seat.
  const classes = await listAocClasses(round.organizationId);
  const matched = classForGrade(grade, classes);

  const nextStatus =
    mode === "submit"
      ? "submitted"
      : current?.status && current.status !== "draft"
        ? // Editing a submission that is already with the Committee keeps its
          // status: a draft save must not silently withdraw it.
          current.status
        : "draft";

  const nowIso = new Date().toISOString();

  let submissionId = current?.id ?? null;
  let revision = current?.revision ?? 0;

  if (!submissionId) {
    const { data: inserted, error } = await admin
      .from("competition_submissions")
      .insert({
        round_id: round.id,
        organization_id: round.organizationId,
        class_id: matched?.id ?? null,
        class_grade: grade,
        class_label: matched?.name ?? grade,
        subject,
        teacher_user_id: null,
        teacher_name: fullName,
        teacher_email: invite.teacherEmail ?? null,
        status: nextStatus,
        general_comment: generalComment,
        submitted_at: mode === "submit" ? nowIso : null,
        revision: 1,
      })
      .select("id, revision")
      .single();
    if (error || !inserted) {
      // A concurrent save by the same teacher: reload their row and update it
      // rather than failing the request.
      const { data: raced } = await admin
        .from("competition_submissions")
        .select("id, revision")
        .eq("round_id", round.id)
        .eq("class_grade", grade)
        .eq("subject", subject)
        .order("revision", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!raced) {
        return Response.json({ ok: false, error: "save_failed" }, { status: 500 });
      }
      submissionId = (raced as { id: string }).id;
      revision = (raced as { revision: number }).revision;
    } else {
      submissionId = (inserted as { id: string }).id;
      revision = (inserted as { revision: number }).revision;
    }
  }

  revision += 1;
  const { error: updateError } = await admin
    .from("competition_submissions")
    .update({
      class_id: matched?.id ?? null,
      class_label: matched?.name ?? grade,
      teacher_name: fullName,
      status: nextStatus,
      general_comment: generalComment,
      submitted_at: mode === "submit" ? nowIso : undefined,
      // Resubmitting after a correction clears the organizer's request; the
      // note itself survives in the revision history.
      review_note: mode === "submit" ? null : undefined,
      revision,
    })
    .eq("id", submissionId!);
  if (updateError) {
    return Response.json({ ok: false, error: "save_failed" }, { status: 500 });
  }

  /* ── Topics: replaced wholesale, in the teacher's order ───────────────── */
  const { error: clearError } = await admin
    .from("competition_submission_topics")
    .delete()
    .eq("submission_id", submissionId!);
  if (clearError && topics.length > 0) {
    return Response.json({ ok: false, error: "save_failed" }, { status: 500 });
  }
  if (topics.length > 0) {
    const { error: insertError } = await admin.from("competition_submission_topics").insert(
      topics.map((topic, index) => ({
        submission_id: submissionId!,
        organization_id: round.organizationId,
        position: index,
        title: topic.title,
        description: topic.description,
      })),
    );
    if (insertError) {
      return Response.json({ ok: false, error: "save_failed" }, { status: 500 });
    }
  }

  /* ── Revision history (append-only) ───────────────────────────────────── */
  await admin.from("competition_submission_revisions").insert({
    submission_id: submissionId!,
    organization_id: round.organizationId,
    revision,
    status: nextStatus,
    snapshot: buildRevisionSnapshot(topics),
    change_kind: mode === "submit" ? "submitted" : "draft_saved",
    // No user behind a token-held seat: the invitation is the actor.
    changed_by: null,
  });

  // A saved contribution is activity the organizer can see on the link sheet.
  await touchInviteActivity(invite.id);

  return Response.json({
    ok: true,
    status: nextStatus,
    revision,
    submissionId,
    submittedAt: mode === "submit" ? nowIso : null,
    reviewNote: mode === "submit" ? null : undefined,
  });
}
