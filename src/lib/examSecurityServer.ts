/**
 * Server-only implementation of the examination security lifecycle.
 *
 * Detection is a fact about the native lockdown window; the server remains the
 * only authority for answers, status and time. All writes are conditional and
 * idempotent so a native event plus its renderer fallback, a retry after a
 * network failure, or a double-click by an administrator cannot duplicate an
 * incident or create two live attempts.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { LOCKDOWN_POLICY } from "./lockdownPolicy";
import { attemptRows, gradeAttemptDetailed, loadAttemptContext } from "./exam";
import { isManuallyPaused } from "./examPause";
import {
  authoritativeAttemptDeadline,
  remainingSecondsAt,
  type SecurityIncidentView,
  type SecurityInterruptionInput,
  type SecurityResolution,
} from "./examSecurity";

// CRITICAL: Only verified exits may auto-submit. WINDOW_FOCUS_LOST (blur from
// Windows key / Start menu / permission dialogs) and FULLSCREEN_EXIT are
// explicitly NOT security violations. They are logged for integrity review
// and must never trigger automatic submission. Only minimized, hidden, and a
// confirmed external application (EXAM_WINDOW_INTERRUPTED) may auto-submit.
const INCIDENT_REASONS = new Set(LOCKDOWN_POLICY.interruption.auto_submit_reasons);

// Harmless focus/interface events that must never auto-submit — explicit
// allow-list for the 400-rejection message so the client knows not to retry
// them as security events (they remain integrity-review only).
const HARMLESS_REASONS = new Set(LOCKDOWN_POLICY.interruption.harmless_reasons);

export interface SecurityInterruptionResult {
  ok: boolean;
  status: number;
  error?: string;
  incidentId?: string | null;
  alreadyRecorded?: boolean;
  ignored?: boolean;
  reason?: string;
  remainingSeconds?: number;
  submittedAt?: string | null;
  attemptStatus?: string;
}

async function loadIncidentForAttempt(admin: SupabaseClient, attemptId: string) {
  const { data } = await admin
    .from("exam_security_incidents")
    .select("*")
    .eq("attempt_id", attemptId)
    .maybeSingle();
  return data as Record<string, unknown> | null;
}

/**
 * Insert the single incident for an attempt, or return/update the existing one.
 * The unique (attempt_id) index is the final arbiter when native and renderer
 * delivery race each other.
 */
async function ensureSecurityIncident(
  admin: SupabaseClient,
  facts: {
    organizationId: string;
    examId: string;
    attemptId: string;
    candidateId: string;
    studentId: string | null;
    reason: string;
    source: string;
    eventId: string;
    detectedAt: string;
    submittedAt: string;
    remainingSeconds: number;
    metadata: Record<string, unknown>;
  },
): Promise<Record<string, unknown> | null> {
  const existing = await loadIncidentForAttempt(admin, facts.attemptId);
  if (existing) {
    if (existing.last_event_id !== facts.eventId) {
      const { data: updated } = await admin
        .from("exam_security_incidents")
        .update({
          event_count: Number(existing.event_count ?? 1) + 1,
          last_event_id: facts.eventId,
          last_detected_at: facts.detectedAt,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .select("*")
        .maybeSingle();
      return (updated as Record<string, unknown> | null) ?? existing;
    }
    return existing;
  }

  const inserted = await admin
    .from("exam_security_incidents")
    .insert({
      organization_id: facts.organizationId,
      exam_id: facts.examId,
      attempt_id: facts.attemptId,
      candidate_id: facts.candidateId,
      student_id: facts.studentId,
      reason: facts.reason,
      source: facts.source,
      status: "open",
      detected_at: facts.detectedAt,
      submitted_at: facts.submittedAt,
      remaining_seconds: facts.remainingSeconds,
      event_count: 1,
      last_event_id: facts.eventId,
      last_detected_at: facts.detectedAt,
      metadata: facts.metadata,
    })
    .select("*")
    .maybeSingle();
  if (inserted.data) return inserted.data as Record<string, unknown>;

  // A concurrent delivery won the unique index. Return its row.
  return loadIncidentForAttempt(admin, facts.attemptId);
}

async function recordResultEvent(
  admin: SupabaseClient,
  facts: {
    organizationId: string;
    examId: string;
    attemptId: string;
    reason: string;
    submittedAt: string;
    remainingSeconds: number;
    score: number | null;
    max: number | null;
  },
) {
  try {
    await admin.from("exam_result_events").insert({
      organization_id: facts.organizationId,
      exam_id: facts.examId,
      attempt_id: facts.attemptId,
      actor_id: null,
      event_type: "auto_submitted",
      metadata: {
        reason: "security_interruption",
        security_reason: facts.reason,
        submitted_at: facts.submittedAt,
        remaining_seconds: facts.remainingSeconds,
        auto_score: facts.score,
        auto_max_score: facts.max,
      },
    });
  } catch {
    // The attempt is already closed and the incident row is authoritative.
  }
}

/**
 * Apply the configured security procedure to one native interruption.
 *
 * Idempotent: repeated calls with the same attempt/event return the existing
 * incident. A call after ordinary deadline closure is ignored rather than
 * turned into an accusation; a network-only outage never reaches this path.
 */
export async function recordSecurityInterruption(
  admin: SupabaseClient,
  input: SecurityInterruptionInput,
): Promise<SecurityInterruptionResult> {
  const ctx = await loadAttemptContext(admin, input.attemptId, input.token);
  if (!ctx?.attempt || !ctx.exam || !ctx.candidate) {
    return { ok: false, status: 404, error: "Attempt not found." };
  }
  // Defense in depth: harmless focus/system UI must never auto-submit even if
  // a stale or tampered client bypasses the route guard and older native build
  // still sends WINDOW_FOCUS_LOST. These are integrity-review only.
  if (HARMLESS_REASONS.has(input.reason)) {
    return { ok: true, status: 200, ignored: true, reason: "harmless_focus_change", attemptStatus: String((ctx.attempt as Record<string, unknown>).status) };
  }
  const { attempt, exam, candidate } = ctx;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const detectedAt = input.occurredAt && Number.isFinite(Date.parse(input.occurredAt))
    ? new Date(input.occurredAt).toISOString()
    : nowIso;
  const metadata = {
    event_id: input.eventId,
    source: input.source,
    detected_at: detectedAt,
    ...(input.detail && typeof input.detail === "object" ? { detail: input.detail } : {}),
  };

  // An already-closed attempt is an acknowledgement, not a new incident.
  if (attempt.status !== "in_progress") {
    if (attempt.status === "auto_submitted" && attempt.security_reason) {
      const incident = await ensureSecurityIncident(admin, {
        organizationId: String(exam.organization_id),
        examId: String(exam.id),
        attemptId: String(attempt.id),
        candidateId: String(candidate.id),
        studentId: (candidate.student_id as string | null) ?? null,
        reason: String(attempt.security_reason),
        source: input.source,
        eventId: input.eventId,
        detectedAt,
        submittedAt: String(attempt.security_submitted_at ?? attempt.submitted_at ?? nowIso),
        remainingSeconds: Math.max(0, Number(attempt.security_remaining_seconds ?? 0)),
        metadata,
      });
      return {
        ok: true,
        status: 200,
        incidentId: (incident?.id as string | undefined) ?? null,
        alreadyRecorded: true,
        remainingSeconds: Math.max(0, Number(attempt.security_remaining_seconds ?? 0)),
        submittedAt: (attempt.security_submitted_at as string | null) ?? null,
        attemptStatus: String(attempt.status),
      };
    }
    return {
      ok: true,
      status: 200,
      ignored: true,
      reason: "already_closed",
      attemptStatus: String(attempt.status),
    };
  }

  // An organizer pause freezes the paper; a window event during that pause is
  // not treated as misconduct. Connectivity-only pauses do not suppress a
  // genuine native window event.
  if (isManuallyPaused(attempt)) {
    return { ok: true, status: 200, ignored: true, reason: "paused", attemptStatus: String(attempt.status) };
  }

  const deadline = authoritativeAttemptDeadline(exam, attempt, nowMs);
  if (Number.isFinite(deadline.getTime()) && nowMs >= deadline.getTime()) {
    // The clock, not a gesture, ended this paper. The normal deadline path
    // remains authoritative and no cheating incident is manufactured.
    return { ok: true, status: 200, ignored: true, reason: "deadline_reached", attemptStatus: String(attempt.status) };
  }

  const remainingSeconds = remainingSecondsAt(deadline, nowMs);
  const resumeQuestion = await (async () => {
    try {
      const { data } = await admin
        .from("exam_presence")
        .select("current_question")
        .eq("attempt_id", attempt.id)
        .maybeSingle();
      const value = Number((data as { current_question?: unknown } | null)?.current_question);
      return Number.isInteger(value) && value >= 1 && value <= 1000 ? value : null;
    } catch {
      return null;
    }
  })();

  // Grade only what is already safely persisted. A grading problem must never
  // prevent the security closure or lose an answer.
  let score: number | null = null;
  let max: number | null = null;
  let grading: Record<string, unknown> = {
    grading_status: "grading_failed",
    grading_error: "Automatic grading could not run during security submission. Answers are preserved for review.",
  };
  try {
    const rows = await attemptRows(
      admin,
      { quiz_id: exam.quiz_id, settings: (exam.settings ?? {}) as Record<string, unknown> },
      { id: attempt.id, question_order: attempt.question_order },
    );
    const summary = await gradeAttemptDetailed(admin, attempt.id, rows);
    score = summary.score;
    max = summary.max;
    grading = {
      grading_status: summary.failedCount > 0 ? "grading_failed" : summary.ungradedCount > 0 ? "awaiting_manual_grading" : "graded",
      grading_error: summary.failedCount > 0 ? `${summary.failedCount} question(s) could not be graded automatically.` : null,
      auto_score: summary.autoScore,
      auto_max_score: summary.autoMax,
      pending_manual_count: summary.ungradedCount + summary.failedCount,
    };
  } catch {
    // Leave the explicit grading_failed marker above.
  }

  const { data: closed, error: closeError } = await admin
    .from("exam_attempts")
    .update({
      status: "auto_submitted",
      submitted_at: nowIso,
      score,
      max_score: max,
      ...grading,
      security_reason: input.reason,
      security_submitted_at: nowIso,
      security_remaining_seconds: remainingSeconds,
      security_resume_question: resumeQuestion,
    })
    .eq("id", attempt.id)
    .eq("status", "in_progress")
    .select("*")
    .maybeSingle();

  if (closeError) return { ok: false, status: 500, error: "The security submission could not be confirmed." };

  if (!closed) {
    // A concurrent delivery closed it first. Re-read and acknowledge.
    const { data: stored } = await admin.from("exam_attempts").select("*").eq("id", attempt.id).maybeSingle();
    if (stored?.status === "auto_submitted" && stored.security_reason) {
      const incident = await ensureSecurityIncident(admin, {
        organizationId: String(exam.organization_id),
        examId: String(exam.id),
        attemptId: String(attempt.id),
        candidateId: String(candidate.id),
        studentId: (candidate.student_id as string | null) ?? null,
        reason: String(stored.security_reason),
        source: input.source,
        eventId: input.eventId,
        detectedAt,
        submittedAt: String(stored.security_submitted_at ?? stored.submitted_at ?? nowIso),
        remainingSeconds: Math.max(0, Number(stored.security_remaining_seconds ?? 0)),
        metadata,
      });
      return {
        ok: true,
        status: 200,
        incidentId: (incident?.id as string | undefined) ?? null,
        alreadyRecorded: true,
        remainingSeconds: Math.max(0, Number(stored.security_remaining_seconds ?? 0)),
        submittedAt: (stored.security_submitted_at as string | null) ?? null,
        attemptStatus: String(stored.status),
      };
    }
    return { ok: false, status: 409, error: "The attempt changed while the security event was being recorded." };
  }

  const incident = await ensureSecurityIncident(admin, {
    organizationId: String(exam.organization_id),
    examId: String(exam.id),
    attemptId: String(attempt.id),
    candidateId: String(candidate.id),
    studentId: (candidate.student_id as string | null) ?? null,
    reason: input.reason,
    source: input.source,
    eventId: input.eventId,
    detectedAt,
    submittedAt: nowIso,
    remainingSeconds,
    metadata,
  });

  // A security-forced closure must also cut the candidate's camera / mic /
  // screen immediately and invalidate any already-issued LiveKit grant, so a
  // candidate sanctioned for an integrity violation cannot keep streaming.
  if (Boolean((exam.settings as Record<string, unknown> | null)?.proctoring)) {
    const { revokeCandidateProctoringAccess } = await import("./security/livekitRevocation");
    await revokeCandidateProctoringAccess(admin, {
      examId: String(exam.id),
      candidateId: String(candidate.id),
      organizationId: String(exam.organization_id),
      reason: `security:${input.reason}`,
      enabled: true,
    }).catch(() => undefined);
  }

  try {
    await admin.from("exam_candidates").update({ status: "submitted" }).eq("id", candidate.id);
  } catch {
    // The attempt is authoritative; candidate status is display metadata.
  }
  await recordResultEvent(admin, {
    organizationId: String(exam.organization_id),
    examId: String(exam.id),
    attemptId: String(attempt.id),
    reason: input.reason,
    submittedAt: nowIso,
    remainingSeconds,
    score,
    max,
  });

  return {
    ok: true,
    status: 200,
    incidentId: (incident?.id as string | undefined) ?? null,
    alreadyRecorded: false,
    remainingSeconds,
    submittedAt: nowIso,
    attemptStatus: "auto_submitted",
  };
}

// ─── Administrator recovery ─────────────────────────────────────────────

export interface RecoveryInput {
  incidentId: string;
  operation: SecurityResolution;
  actorId: string;
  /** Organization scope for an Organization Admin; null for Super Admin. */
  organizationId: string | null;
  isSuperAdmin: boolean;
  nowMs?: number;
}

export interface RecoveryResult {
  ok: boolean;
  error?: string;
  already?: boolean;
  operation?: SecurityResolution;
  incidentId?: string;
  attemptId?: string;
  resultingAttemptId?: string;
  remainingSeconds?: number;
  deadline?: string;
  organizationId?: string;
  examId?: string;
  candidateId?: string;
  studentId?: string | null;
}

async function appendSecurityAction(
  admin: SupabaseClient,
  facts: {
    organizationId: string;
    examId: string;
    incidentId: string;
    attemptId: string;
    candidateId: string;
    studentId: string | null;
    actorId: string;
    action: SecurityResolution;
    resultingAttemptId: string | null;
    remainingSeconds: number;
    metadata: Record<string, unknown>;
  },
) {
  await admin.from("exam_security_actions").insert({
    organization_id: facts.organizationId,
    exam_id: facts.examId,
    incident_id: facts.incidentId,
    attempt_id: facts.attemptId,
    candidate_id: facts.candidateId,
    student_id: facts.studentId,
    actor_id: facts.actorId,
    action: facts.action,
    resulting_attempt_id: facts.resultingAttemptId,
    remaining_seconds: facts.remainingSeconds,
    metadata: facts.metadata,
  });
  // Platform-wide audit trail. Identity is actor_id; the metadata repeats the
  // tenant/student/exam/attempt linkage so a reviewer never has to join by
  // inference. Best-effort: the recovery itself is already committed.
  try {
    await admin.from("audit_logs").insert({
      actor_id: facts.actorId,
      organization_id: facts.organizationId,
      action: `exam.security_${facts.action}`,
      entity: "exam_security_incidents",
      entity_id: facts.incidentId,
      metadata: {
        exam_id: facts.examId,
        student_id: facts.studentId,
        candidate_id: facts.candidateId,
        attempt_id: facts.attemptId,
        resulting_attempt_id: facts.resultingAttemptId,
        remaining_seconds: facts.remainingSeconds,
        ...facts.metadata,
      },
    });
  } catch {
    // Visible in exam_security_actions even if the central audit insert fails.
  }
}

/**
 * CONTINUE EXAM / RESTART EXAM. Organization Admins are scoped by
 * `organizationId`; Super Admins may cross organizations but still pass the
 * incident's tenant explicitly into every audit row.
 */
export async function authorizeSecurityRecovery(
  admin: SupabaseClient,
  input: RecoveryInput,
): Promise<RecoveryResult> {
  const { data: incidentRow } = await admin
    .from("exam_security_incidents")
    .select("*")
    .eq("id", input.incidentId)
    .maybeSingle();
  const incident = incidentRow as Record<string, unknown> | null;
  if (!incident) return { ok: false, error: "That security incident no longer exists." };
  if (!input.isSuperAdmin && incident.organization_id !== input.organizationId) {
    // Do not reveal another tenant's incident.
    return { ok: false, error: "That security incident no longer exists." };
  }

  const organizationId = String(incident.organization_id);
  const examId = String(incident.exam_id);
  const candidateId = String(incident.candidate_id);
  const studentId = (incident.student_id as string | null) ?? null;
  const remainingSeconds = Math.max(0, Number(incident.remaining_seconds ?? 0));

  if (incident.status !== "open") {
    if (incident.resolution_action === input.operation) {
      return {
        ok: true,
        already: true,
        operation: input.operation,
        incidentId: String(incident.id),
        attemptId: String(incident.attempt_id),
        resultingAttemptId: (incident.resolution_attempt_id as string | null) ?? String(incident.attempt_id),
        remainingSeconds,
        organizationId,
        examId,
        candidateId,
        studentId,
      };
    }
    return { ok: false, error: "This incident has already been resolved with a different action." };
  }

  const { data: attemptRow } = await admin
    .from("exam_attempts")
    .select("*")
    .eq("id", incident.attempt_id)
    .maybeSingle();
  const attempt = attemptRow as Record<string, unknown> | null;
  if (!attempt) return { ok: false, error: "The interrupted attempt no longer exists." };
  const { data: examRow } = await admin.from("exams").select("*").eq("id", examId).maybeSingle();
  const exam = examRow as Record<string, unknown> | null;
  if (!exam || exam.deleted_at) return { ok: false, error: "The examination is unavailable." };

  const nowMs = input.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (input.operation === "continue") {
    if (attempt.status !== "auto_submitted" || !attempt.security_reason) {
      return { ok: false, error: "Only a security-submitted attempt can be continued." };
    }
    const deadline = new Date(nowMs + remainingSeconds * 1000).toISOString();
    const { data: resumed, error } = await admin
      .from("exam_attempts")
      .update({
        status: "in_progress",
        submitted_at: null,
        security_deadline_at: deadline,
        security_resume_count: Number(attempt.security_resume_count ?? 0) + 1,
        security_last_action: "continue",
        security_last_action_at: nowIso,
        security_last_action_by: input.actorId,
        // Require a fresh, attested entry through the lockdown browser. The
        // candidate's answers and question order are untouched.
        lockdown_verified: false,
        lockdown_platform: null,
        lockdown_app_version: null,
        lockdown_verified_at: null,
      })
      .eq("id", attempt.id)
      .eq("status", "auto_submitted")
      .eq("security_reason", attempt.security_reason)
      .select("*")
      .maybeSingle();
    if (error) return { ok: false, error: "The attempt could not be restored." };
    if (!resumed) {
      // Another administrator may have completed the same action.
      const { data: stored } = await admin.from("exam_attempts").select("status, security_last_action").eq("id", attempt.id).maybeSingle();
      if (stored?.status === "in_progress" && stored.security_last_action === "continue") {
        return {
          ok: true,
          already: true,
          operation: "continue",
          incidentId: String(incident.id),
          attemptId: String(attempt.id),
          resultingAttemptId: String(attempt.id),
          remainingSeconds,
          organizationId,
          examId,
          candidateId,
          studentId,
        };
      }
      return { ok: false, error: "The attempt changed before it could be restored." };
    }

    await admin
      .from("exam_security_incidents")
      .update({
        status: "continued",
        resolution_action: "continue",
        resolved_by: input.actorId,
        resolved_at: nowIso,
        resolution_attempt_id: attempt.id,
        updated_at: nowIso,
      })
      .eq("id", incident.id)
      .eq("status", "open");
    await admin.from("exam_candidates").update({ status: "in_progress" }).eq("id", candidateId);
    await appendSecurityAction(admin, {
      organizationId,
      examId,
      incidentId: String(incident.id),
      attemptId: String(attempt.id),
      candidateId,
      studentId,
      actorId: input.actorId,
      action: "continue",
      resultingAttemptId: String(attempt.id),
      remainingSeconds,
      metadata: { deadline, source: input.isSuperAdmin ? "super_admin" : "organization_admin" },
    });
    return {
      ok: true,
      operation: "continue",
      incidentId: String(incident.id),
      attemptId: String(attempt.id),
      resultingAttemptId: String(attempt.id),
      remainingSeconds,
      deadline,
      organizationId,
      examId,
      candidateId,
      studentId,
    };
  }

  // ── RESTART EXAM: a genuinely new attempt, preserving the old one. ──────
  const { data: latestRows } = await admin
    .from("exam_attempts")
    .select("attempt_number")
    .eq("exam_id", examId)
    .eq("candidate_id", candidateId)
    .order("attempt_number", { ascending: false })
    .limit(1);
  const latestNumber = Number((latestRows as { attempt_number?: number }[] | null)?.[0]?.attempt_number ?? 1);
  const nextNumber = Math.min(20, Math.max(1, latestNumber + 1));
  if (nextNumber <= latestNumber) return { ok: false, error: "The configured attempt limit has been reached." };

  const order = Array.isArray(attempt.question_order) ? attempt.question_order : [];
  const { data: created, error: createError } = await admin
    .from("exam_attempts")
    .insert({
      exam_id: examId,
      candidate_id: candidateId,
      question_order: order,
      attempt_number: nextNumber,
      previous_attempt_id: attempt.id,
      first_name: attempt.first_name ?? null,
      last_name: attempt.last_name ?? null,
      class_id: attempt.class_id ?? null,
      student_id: attempt.student_id ?? studentId,
      track: attempt.track ?? null,
      status: "in_progress",
      started_at: nowIso,
      security_last_action: "restart",
      security_last_action_at: nowIso,
      security_last_action_by: input.actorId,
    })
    .select("*")
    .maybeSingle();
  if (createError || !created) {
    return { ok: false, error: "A new attempt could not be created. An active attempt may already exist." };
  }

  await admin.from("exam_candidates").update({ status: "in_progress" }).eq("id", candidateId);
  await admin
    .from("exam_security_incidents")
    .update({
      status: "restarted",
      resolution_action: "restart",
      resolved_by: input.actorId,
      resolved_at: nowIso,
      resolution_attempt_id: created.id,
      updated_at: nowIso,
    })
    .eq("id", incident.id)
    .eq("status", "open");
  await appendSecurityAction(admin, {
    organizationId,
    examId,
    incidentId: String(incident.id),
    attemptId: String(attempt.id),
    candidateId,
    studentId,
    actorId: input.actorId,
    action: "restart",
    resultingAttemptId: String(created.id),
    remainingSeconds,
    metadata: {
      previous_attempt_number: Number(attempt.attempt_number ?? 1),
      new_attempt_number: nextNumber,
      source: input.isSuperAdmin ? "super_admin" : "organization_admin",
    },
  });
  return {
    ok: true,
    operation: "restart",
    incidentId: String(incident.id),
    attemptId: String(attempt.id),
    resultingAttemptId: String(created.id),
    remainingSeconds,
    organizationId,
    examId,
    candidateId,
    studentId,
  };
}

/** Tenant-scoped incident list used by both dashboards. */
export async function listSecurityIncidents(
  admin: SupabaseClient,
  scope: { organizationId?: string | null; examId?: string | null; limit?: number },
): Promise<SecurityIncidentView[]> {
  let query = admin
    .from("exam_security_incidents")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(Math.min(200, Math.max(1, scope.limit ?? 100)));
  if (scope.organizationId) query = query.eq("organization_id", scope.organizationId);
  if (scope.examId) query = query.eq("exam_id", scope.examId);
  const { data } = await query;
  const incidents = (data ?? []) as SecurityIncidentView[];
  if (!incidents.length) return [];

  const examIds = [...new Set(incidents.map((row) => row.exam_id))];
  const candidateIds = [...new Set(incidents.map((row) => row.candidate_id))];
  const attemptIds = [...new Set(incidents.map((row) => row.attempt_id))];
  const [{ data: exams }, { data: candidates }, { data: attempts }] = await Promise.all([
    admin.from("exams").select("id, title, organization_id, organizations(name)").in("id", examIds),
    admin.from("exam_candidates").select("id, full_name, candidate_ref").in("id", candidateIds),
    admin.from("exam_attempts").select("id, status, attempt_number").in("id", attemptIds),
  ]);
  const examById = new Map(((exams ?? []) as Record<string, unknown>[]).map((row) => [row.id, row]));
  const candidateById = new Map(((candidates ?? []) as Record<string, unknown>[]).map((row) => [row.id, row]));
  const attemptById = new Map(((attempts ?? []) as Record<string, unknown>[]).map((row) => [row.id, row]));

  return incidents.map((row) => {
    const exam = examById.get(row.exam_id);
    const candidate = candidateById.get(row.candidate_id);
    const attempt = attemptById.get(row.attempt_id);
    return {
      ...row,
      exam_title: (exam?.title as string | undefined) ?? null,
      organization_name:
        ((exam?.organizations as { name?: string } | null)?.name as string | undefined) ?? null,
      student_name: (candidate?.full_name as string | undefined) ?? null,
      candidate_ref: (candidate?.candidate_ref as string | undefined) ?? null,
      attempt_status: (attempt?.status as string | undefined) ?? null,
      attempt_number: (attempt?.attempt_number as number | undefined) ?? null,
    };
  });
}

/** Guard used by the route: the reason must be one the native layer can emit. */
export function isSupportedSecurityReason(value: unknown): boolean {
  return typeof value === "string" && INCIDENT_REASONS.has(value);
}

/** Harmless focus/interface events that must never auto-submit — used for explicit 400 message. */
export function isHarmlessSecurityReason(value: unknown): boolean {
  return typeof value === "string" && HARMLESS_REASONS.has(value);
}
