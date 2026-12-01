/**
 * Server side of per-student hand-ins.
 *
 * This is a thin layer, on purpose. It reuses `authorizeAssessmentActor("edit")`
 * and `resolveTeacherScope` exactly as score entry does — no third permission
 * model — and it writes to `assessment_handins` and the existing audit trail.
 * It never touches `assessment_contribution_scores`, because a hand-in is not a
 * mark: recording that a child handed work in must not create a score, and
 * recording that they did not must not create a zero.
 */
import type { SessionContext } from "@/lib/auth";
import type { createAdminClient } from "@/lib/supabase/server";
import { authorizeAssessmentActor, resolveTeacherScope } from "@/lib/assessmentContributionsServer";
import { isUuid } from "@/lib/assessmentContributions";
import {
  buildHandins,
  HANDIN_STATES,
  type HandinRecord,
  type HandinState,
  type HandinSummary,
} from "@/lib/assessmentHandins";

type AdminClient = ReturnType<typeof createAdminClient>;

export type HandinMutationResult =
  | { ok: true; saved: number; skipped: { studentId: string; error: string }[] }
  | { ok: false; status: number; code: string; error: string };

export interface HandinEntry {
  studentId: string;
  state: HandinState;
  handedInAt?: string | null;
  returnedAt?: string | null;
  note?: string | null;
}

export interface AssessmentHandinsView {
  summary: HandinSummary;
  dueOn: string | null;
  /** Whether the assessment is published. Withdrawal of a hand-in is blocked then. */
  published: boolean;
  canEdit: boolean;
}

/**
 * Reads the hand-in state for one assessment.
 *
 * The roster is the class roster when the assessment has a class, and the
 * students who already have a hand-in row otherwise — so work already recorded
 * never disappears from the screen because an enrolment changed.
 */
export async function loadAssessmentHandins(
  admin: AdminClient,
  ctx: SessionContext,
  organizationId: string,
  contributionId: string,
  today: Date = new Date(),
): Promise<AssessmentHandinsView | null> {
  if (!isUuid(contributionId)) return null;
  const auth = await authorizeAssessmentActor(ctx, organizationId, "view");
  if (!auth.allowed) return null;

  const { data: assessment } = await admin
    .from("assessment_contributions")
    .select("id, organization_id, class_id, due_on, status")
    .eq("id", contributionId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (!assessment) return null;

  const { data: handinRows } = await admin
    .from("assessment_handins")
    .select("student_id, state, handed_in_at, returned_at, note, updated_at, student:students(full_name)")
    .eq("contribution_id", contributionId)
    .limit(2000);

  const records: HandinRecord[] = (handinRows ?? []).map((row) => {
    const student = row.student as unknown as { full_name: string | null } | null;
    return {
      studentId: String(row.student_id),
      studentName: student?.full_name ? String(student.full_name) : "Unnamed student",
      state: String(row.state) as HandinState,
      handedInAt: row.handed_in_at ? String(row.handed_in_at) : null,
      returnedAt: row.returned_at ? String(row.returned_at) : null,
      note: row.note ? String(row.note) : null,
      updatedAt: row.updated_at ? String(row.updated_at) : null,
    };
  });

  const students: { id: string; name: string }[] = [];
  if (assessment.class_id) {
    const { data: enrolments } = await admin
      .from("student_enrollments")
      .select("student_id, student:students(id, full_name)")
      .eq("class_id", String(assessment.class_id))
      .eq("status", "active")
      .limit(2000);
    for (const row of enrolments ?? []) {
      const student = row.student as unknown as { id: string; full_name: string } | null;
      if (!student) continue;
      students.push({ id: String(student.id), name: String(student.full_name) });
    }
  }

  const editAuth = await authorizeAssessmentActor(ctx, organizationId, "edit");

  return {
    summary: buildHandins({
      students,
      records,
      dueOn: assessment.due_on ? String(assessment.due_on) : null,
      today,
    }),
    dueOn: assessment.due_on ? String(assessment.due_on) : null,
    published: String(assessment.status) === "published",
    canEdit: editAuth.allowed,
  };
}

/**
 * Records hand-in states for a set of students.
 *
 * Three rules are enforced here, not in the UI:
 *
 *   1. the caller must be authorized to edit THIS assessment, including class
 *      and subject scope for a restricted teacher;
 *   2. every student must belong to the caller's organization — a guessed id
 *      from another tenant is skipped, never written;
 *   3. once an assessment is published, a hand-in may be corrected but not
 *      withdrawn. Published marks are immutable elsewhere in the platform, and
 *      the hand-in state beneath them must not quietly disagree.
 */
export async function saveAssessmentHandins(
  admin: AdminClient,
  ctx: SessionContext,
  organizationId: string,
  contributionId: string,
  entries: HandinEntry[],
): Promise<HandinMutationResult> {
  if (!isUuid(contributionId)) return { ok: false, status: 400, code: "invalid_id", error: "Invalid assessment ID." };
  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: false, status: 400, code: "no_entries", error: "Provide at least one hand-in." };
  }
  if (entries.length > 2000) {
    return { ok: false, status: 400, code: "too_many_entries", error: "Save at most 2000 hand-ins at a time." };
  }

  const auth = await authorizeAssessmentActor(ctx, organizationId, "edit");
  if (!auth.allowed) {
    return { ok: false, status: auth.status, code: "unauthorized", error: auth.error ?? "Not authorized." };
  }

  const { data: assessment } = await admin
    .from("assessment_contributions")
    .select("id, organization_id, class_id, subject_id, status")
    .eq("id", contributionId)
    .maybeSingle();
  if (!assessment || String(assessment.organization_id) !== organizationId) {
    return { ok: false, status: 404, code: "not_found", error: "Assessment not found in your organization." };
  }

  const scope = await resolveTeacherScope(admin, organizationId, ctx);
  if (scope.restricted) {
    if (assessment.class_id && !scope.classIds.includes(String(assessment.class_id))) {
      return { ok: false, status: 403, code: "class_not_assigned", error: "You are not assigned to this assessment's class." };
    }
    if (assessment.subject_id && scope.subjectIds.length > 0 && !scope.subjectIds.includes(String(assessment.subject_id))) {
      return { ok: false, status: 403, code: "subject_not_assigned", error: "You are not assigned to this assessment's subject." };
    }
  }

  const published = String(assessment.status) === "published";

  const { data: studentRows } = await admin
    .from("students")
    .select("id, full_name")
    .eq("organization_id", organizationId)
    .in("id", entries.map((entry) => entry.studentId).filter(isUuid))
    .limit(2000);
  const students = new Map((studentRows ?? []).map((row) => [String(row.id), String(row.full_name)]));

  let saved = 0;
  const skipped: { studentId: string; error: string }[] = [];

  for (const entry of entries) {
    const studentId = String(entry.studentId ?? "").trim();
    const studentName = students.get(studentId);
    if (!isUuid(studentId) || !studentName) {
      skipped.push({ studentId, error: "Student not found in your organization." });
      continue;
    }
    if (!HANDIN_STATES.includes(entry.state)) {
      skipped.push({ studentId, error: `Unknown hand-in state "${String(entry.state)}".` });
      continue;
    }

    const handedInAt = entry.handedInAt ? String(entry.handedInAt) : null;
    const returnedAt = entry.returnedAt ? String(entry.returnedAt) : null;

    // The database enforces these too; checking here turns a constraint
    // violation into a per-student message instead of failing the whole save.
    if (["submitted", "late", "returned"].includes(entry.state) && !handedInAt) {
      skipped.push({ studentId, error: `A ${entry.state} hand-in needs the time it arrived.` });
      continue;
    }
    if (entry.state === "returned" && !returnedAt) {
      skipped.push({ studentId, error: "A returned hand-in needs the time it went back." });
      continue;
    }
    if (["expected", "missed"].includes(entry.state) && handedInAt) {
      skipped.push({ studentId, error: `A ${entry.state} hand-in cannot carry a hand-in time.` });
      continue;
    }

    const { data: prior } = await admin
      .from("assessment_handins")
      .select("id, state, handed_in_at, returned_at, note")
      .eq("contribution_id", contributionId)
      .eq("student_id", studentId)
      .maybeSingle();

    // Withdrawing a hand-in after publication would silently contradict a
    // published result. Correcting it (late → submitted, missed → late) is fine.
    if (published && prior && ["expected", "missed"].includes(entry.state)) {
      skipped.push({ studentId, error: "This assessment is published; a recorded hand-in cannot be withdrawn." });
      continue;
    }

    const row = {
      organization_id: organizationId,
      contribution_id: contributionId,
      student_id: studentId,
      state: entry.state,
      handed_in_at: handedInAt,
      returned_at: entry.state === "returned" ? returnedAt : null,
      note: typeof entry.note === "string" ? entry.note.trim().slice(0, 500) || null : null,
      recorded_by: ctx.user.id,
    };

    if (prior) {
      const { error } = await admin
        .from("assessment_handins")
        .update({ state: row.state, handed_in_at: row.handed_in_at, returned_at: row.returned_at, note: row.note, recorded_by: row.recorded_by })
        .eq("id", String(prior.id));
      if (error) {
        skipped.push({ studentId, error: error.message });
        continue;
      }
      await recordHandinEvent(admin, ctx, {
        organizationId,
        contributionId,
        studentId,
        eventType: "handin_corrected",
        previous: { state: String(prior.state), handedInAt: prior.handed_in_at, returnedAt: prior.returned_at, note: prior.note },
        next: { state: row.state, handedInAt: row.handed_in_at, returnedAt: row.returned_at, note: row.note },
        role: auth.role,
      });
    } else {
      const { error } = await admin.from("assessment_handins").insert(row);
      if (error) {
        skipped.push({ studentId, error: error.message });
        continue;
      }
      await recordHandinEvent(admin, ctx, {
        organizationId,
        contributionId,
        studentId,
        eventType: "handin_recorded",
        previous: null,
        next: { state: row.state, handedInAt: row.handed_in_at, returnedAt: row.returned_at, note: row.note },
        role: auth.role,
      });
    }
    saved += 1;
  }

  if (saved > 0) {
    // The assessment-level column is derived, never typed: a class that has all
    // handed in should not still read "expected" on the gradebook.
    const refreshed = await loadAssessmentHandins(admin, ctx, organizationId, contributionId);
    if (refreshed) {
      const { aggregateHandinState } = await import("@/lib/assessmentHandins");
      const aggregate = aggregateHandinState(refreshed.summary);
      if (aggregate !== "expected") {
        await admin
          .from("assessment_contributions")
          .update({ submission_state: aggregate })
          .eq("id", contributionId)
          .eq("organization_id", organizationId);
      }
    }
  }

  return { ok: true, saved, skipped };
}

async function recordHandinEvent(
  admin: AdminClient,
  ctx: SessionContext,
  input: {
    organizationId: string;
    contributionId: string;
    studentId: string;
    eventType: "handin_recorded" | "handin_corrected";
    previous: Record<string, unknown> | null;
    next: Record<string, unknown>;
    role: string | null;
  },
): Promise<void> {
  await admin.from("assessment_contribution_events").insert({
    organization_id: input.organizationId,
    contribution_id: input.contributionId,
    student_id: input.studentId,
    event_type: input.eventType,
    actor_id: ctx.user.id,
    actor_email: ctx.profile.email ?? ctx.user.email ?? null,
    actor_role: input.role,
    previous_state: input.previous,
    new_state: input.next,
  });
}
