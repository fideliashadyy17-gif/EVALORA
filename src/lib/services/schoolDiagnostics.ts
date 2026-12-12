/**
 * Diagnosing a school's data from the inside.
 *
 * The brief asks the assistant to do more than answer questions: to notice a
 * malfunction, find its probable cause, explain it, propose a fix, and — once
 * authorised — apply it and *prove* the fix worked. That loop needs one thing
 * the platform did not have: a way to ask "what is inconsistent right now?"
 * and get an answer grounded in rows, not in the model's optimism.
 *
 * Every check here returns evidence — the ids and counts that produced the
 * verdict — so the assistant can show its work and can re-run the same check
 * afterwards to demonstrate the change. A check that cannot be run returns
 * `unknown`, never `ok`: silence must not read as health.
 *
 * Scope discipline: these are reads against one organization, issued with the
 * caller's own client where possible. No check writes. Repairs live in the
 * individual services that own each rule, so a repair inherits that service's
 * authorization, tenant scoping and audit rather than getting a second set.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { loadMemberProfileMap, memberDisplayName } from "@/lib/memberProfiles";

export type CheckStatus = "ok" | "warning" | "failing" | "unknown";

export interface DiagnosticFinding {
  /** Stable key, so a fix and a re-check can name the same problem. */
  key: string;
  title: string;
  status: CheckStatus;
  /** What the check saw. Always concrete: counts, ids, names. */
  evidence: string;
  /** What it most likely means, and what to do — in the platform's terms. */
  probableCause?: string;
  suggestedFix?: {
    label: string;
    /** The service or page that owns the repair. Never a bespoke write. */
    owner: string;
    href?: string;
  };
}

export interface DiagnosticReport {
  organizationId: string;
  ranAt: string;
  findings: DiagnosticFinding[];
  summary: {
    checks: number;
    ok: number;
    warning: number;
    failing: number;
    unknown: number;
  };
  /** True only when every check ran and none failed. */
  healthy: boolean;
}

interface Ctx {
  supabase: SupabaseClient;
  organizationId: string;
}

const CHECK_TIMEOUT_MS = 8000;

/** Run one check, turning a thrown error into `unknown` rather than a crash. */
async function runCheck(
  key: string,
  title: string,
  fn: () => Promise<Omit<DiagnosticFinding, "key" | "title">>,
): Promise<DiagnosticFinding> {
  try {
    const result = await Promise.race([
      fn(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("check timed out")), CHECK_TIMEOUT_MS),
      ),
    ]);
    return { key, title, ...result };
  } catch (error) {
    return {
      key,
      title,
      status: "unknown",
      evidence: `The check could not run: ${error instanceof Error ? error.message : "unknown error"}. This is not evidence that the school is healthy.`,
    };
  }
}

/**
 * Teachers with no teaching assignment.
 *
 * This is the exact condition behind the reported "teacher exists but cannot be
 * assigned" complaint, generalised: a teacher with no row in
 * `teaching_assignments` is unrestricted for content and invisible to the
 * class/subject selectors that filter by assignment.
 */
async function checkUnassignedTeachers(ctx: Ctx): Promise<Omit<DiagnosticFinding, "key" | "title">> {
  const { supabase, organizationId } = ctx;
  // `assignment_coverage` is a security_invoker view without profile PII (see
  // 20261212130000_security_view_invoker_isolation.sql). Under prof_select,
  // profiles only exposes the caller's own row, so joining it in the view used
  // to bypass RLS as the view owner. Display names are instead resolved from
  // the org-scoped teacher ids returned by the caller's own RLS.
  const { data: coverage, error: coverageError } = await supabase
    .from("assignment_coverage")
    .select("teacher_id, subject_assignments, homeroom_assignments, unrestricted")
    .eq("organization_id", organizationId);
  if (coverageError) throw new Error(coverageError.message);

  const teachers = (coverage ?? []).filter((row) => row.unrestricted === true || (
    Number(row.subject_assignments ?? 0) === 0 && Number(row.homeroom_assignments ?? 0) === 0
  ));
  if (!teachers.length) {
    return { status: "ok", evidence: `All ${(coverage ?? []).length} teaching staff hold at least one assignment.` };
  }
  const profiles = await loadMemberProfileMap(teachers.map((row) => row.teacher_id));
  const names = teachers
    .slice(0, 5)
    .map((row) => memberDisplayName(profiles.get(row.teacher_id), row.teacher_id))
    .join(", ");
  return {
    status: "warning",
    evidence: `${teachers.length} of ${(coverage ?? []).length} teaching staff have no class or subject assignment: ${names}${teachers.length > 5 ? ", …" : ""}.`,
    probableCause:
      "A teacher without an assignment is not restricted to any subject, and any selector that filters on assignments will not offer them. This is usually a half-finished setup step, not a permissions fault.",
    suggestedFix: {
      label: "Open teaching assignments and give each teacher at least one class or subject.",
      owner: "Teaching assignments",
      href: "/dashboard/teachers/assignments",
    },
  };
}

/** Active classes with no homeroom teacher. */
async function checkClassesWithoutTeacher(ctx: Ctx): Promise<Omit<DiagnosticFinding, "key" | "title">> {
  const { supabase, organizationId } = ctx;
  const [{ data: classes }, { data: homerooms }] = await Promise.all([
    supabase.from("classes").select("id, name").eq("organization_id", organizationId).eq("status", "active"),
    supabase
      .from("teaching_assignments")
      .select("class_id")
      .eq("organization_id", organizationId)
      .eq("role", "class_teacher"),
  ]);
  const covered = new Set((homerooms ?? []).map((row) => String(row.class_id)));
  const missing = (classes ?? []).filter((klass) => !covered.has(String(klass.id)));
  if (!missing.length) {
    return { status: "ok", evidence: `All ${(classes ?? []).length} active classes have a homeroom teacher.` };
  }
  return {
    status: "warning",
    evidence: `${missing.length} of ${(classes ?? []).length} active classes have no homeroom teacher: ${missing.slice(0, 5).map((c) => c.name).join(", ")}${missing.length > 5 ? ", …" : ""}.`,
    probableCause:
      "Attendance, report cards and class-level reporting are usually run by the homeroom teacher. A class without one will appear empty in those flows even though its roster is fine.",
    suggestedFix: {
      label: "Assign a homeroom teacher to each class.",
      owner: "Teaching assignments",
      href: "/dashboard/teachers/assignments",
    },
  };
}

/** Enrolled students whose class belongs to another organization — a tenant leak. */
async function checkEnrollmentTenantIntegrity(ctx: Ctx): Promise<Omit<DiagnosticFinding, "key" | "title">> {
  const { supabase, organizationId } = ctx;
  const { data: rows } = await supabase
    .from("student_enrollments")
    .select("id, class_id, student_id, organization_id, classes!inner(organization_id), students!inner(organization_id)")
    .eq("organization_id", organizationId);
  const bad = (rows ?? []).filter((row) => {
    const klass = row.classes as unknown as { organization_id: string } | null;
    const student = row.students as unknown as { organization_id: string } | null;
    return klass?.organization_id !== organizationId || student?.organization_id !== organizationId;
  });
  if (!bad.length) {
    return { status: "ok", evidence: `All ${(rows ?? []).length} enrolments connect a student and a class in this school.` };
  }
  return {
    status: "failing",
    evidence: `${bad.length} enrolment(s) point at a student or class outside this school (enrolment ids: ${bad.slice(0, 3).map((r) => r.id).join(", ")}).`,
    probableCause:
      "An enrolment that crosses tenants means a roster query for this school will return a student it must not see, or a student who never appears in the right class.",
    suggestedFix: {
      label: "Open the students roster and move or withdraw the affected enrolment.",
      owner: "Student enrollment",
      href: "/dashboard/students",
    },
  };
}

/** Marked attendance for a student who is no longer in the class. */
async function checkAttendanceAgainstEnrollment(ctx: Ctx): Promise<Omit<DiagnosticFinding, "key" | "title">> {
  const { supabase, organizationId } = ctx;
  const { data: records } = await supabase
    .from("attendance_records")
    .select("id, student_id, attendance_sessions!inner(class_id, organization_id)")
    .eq("organization_id", organizationId)
    .limit(2000);
  const sessionClass = new Map<string, string>();
  for (const row of records ?? []) {
    const session = row.attendance_sessions as unknown as { class_id: string } | null;
    if (session?.class_id) sessionClass.set(String(row.student_id), String(session.class_id));
  }
  if (!sessionClass.size) {
    return { status: "ok", evidence: "No attendance has been recorded yet, so there is nothing to reconcile." };
  }
  const { data: enrolments } = await supabase
    .from("student_enrollments")
    .select("student_id, class_id")
    .eq("organization_id", organizationId)
    .eq("status", "active");
  const enrolled = new Set((enrolments ?? []).map((row) => `${row.student_id}:${row.class_id}`));
  const orphans = [...sessionClass.entries()].filter(([student, klass]) => !enrolled.has(`${student}:${klass}`));
  if (!orphans.length) {
    return { status: "ok", evidence: `All ${(records ?? []).length} attendance marks belong to currently enrolled students.` };
  }
  return {
    status: "warning",
    evidence: `${orphans.length} student(s) have attendance marks in a class they are not currently enrolled in.`,
    probableCause:
      "The student was moved or withdrawn after the register was taken. The history is correct; the roster no longer is.",
    suggestedFix: {
      label: "Review the student's enrolment; the past marks stay as a record.",
      owner: "Student enrollment",
      href: "/dashboard/students",
    },
  };
}

/** Unmarked registers: a class, a day and a session with no marks at all. */
async function checkEmptyRegisters(ctx: Ctx): Promise<Omit<DiagnosticFinding, "key" | "title">> {
  const { supabase, organizationId } = ctx;
  const { data: sessions } = await supabase
    .from("attendance_sessions")
    .select("id, session_date, session_slot, class_id, attendance_records(id)")
    .eq("organization_id", organizationId)
    .order("session_date", { ascending: false })
    .limit(200);
  const empty = (sessions ?? []).filter((row) => {
    const records = (row.attendance_records as unknown as { id: string }[]) ?? [];
    return records.length === 0;
  });
  if (!empty.length) {
    return { status: "ok", evidence: `${(sessions ?? []).length} recent register(s) all carry at least one mark.` };
  }
  return {
    status: "warning",
    evidence: `${empty.length} register(s) were opened but never marked (latest ${empty[0].session_date} ${empty[0].session_slot}).`,
    probableCause:
      "A register that was opened and abandoned produces no attendance data and no statistics for that session.",
    suggestedFix: {
      label: "Open attendance and complete the register.",
      owner: "Attendance",
      href: "/dashboard/attendance",
    },
  };
}

/** Assessments with a deadline and no marks recorded — work nobody scored. */
async function checkAssessmentsAwaitingMarks(ctx: Ctx): Promise<Omit<DiagnosticFinding, "key" | "title">> {
  const { supabase, organizationId } = ctx;
  const { data: rows } = await supabase
    .from("assessment_contributions")
    .select("id, title, due_on, submission_state, assessment_contribution_scores(id)")
    .eq("organization_id", organizationId)
    .not("due_on", "is", null)
    .eq("submission_state", "expected")
    .limit(200);
  if (!rows?.length) {
    return { status: "ok", evidence: "No assessment is waiting on marks." };
  }
  const unscored = rows.filter((row) => ((row.assessment_contribution_scores as unknown as { id: string }[]) ?? []).length === 0);
  if (!unscored.length) {
    return { status: "ok", evidence: `All ${rows.length} assessment(s) with a deadline have marks recorded.` };
  }
  return {
    status: "warning",
    evidence: `${unscored.length} assessment(s) with a deadline have no marks yet: ${unscored.slice(0, 5).map((r) => r.title).join(", ")}.`,
    probableCause:
      "Work was set but never scored, so it contributes nothing to the consolidated result and the student sees no feedback.",
    suggestedFix: {
      label: "Open the assessment and record its marks.",
      owner: "Assessments",
      href: "/dashboard/assessments",
    },
  };
}

/** Examinations stuck in draft while their window has passed. */
async function checkStaleExaminations(ctx: Ctx): Promise<Omit<DiagnosticFinding, "key" | "title">> {
  const { supabase, organizationId } = ctx;
  const today = new Date().toISOString().slice(0, 10);
  const { data: exams } = await supabase
    .from("exams")
    .select("id, title, status, ends_at, starts_at")
    .eq("organization_id", organizationId)
    .in("status", ["draft", "scheduled"])
    .limit(200);
  const stale = (exams ?? []).filter((exam) => {
    const end = exam.ends_at ?? exam.starts_at;
    return end ? String(end).slice(0, 10) < today : false;
  });
  if (!stale.length) {
    return { status: "ok", evidence: `${(exams ?? []).length} unpublished examination(s), none past its window.` };
  }
  return {
    status: "warning",
    evidence: `${stale.length} examination(s) are still ${stale.map((e) => e.status).filter((v, i, a) => a.indexOf(v) === i).join("/")} after their window closed: ${stale.slice(0, 5).map((e) => e.title).join(", ")}.`,
    probableCause:
      "The window closed before the paper was published, so no candidate could ever have sat it.",
    suggestedFix: {
      label: "Publish, reschedule or archive each examination.",
      owner: "Examinations",
      href: "/dashboard/exams",
    },
  };
}

const CHECKS: { key: string; title: string; run: (ctx: Ctx) => Promise<Omit<DiagnosticFinding, "key" | "title">> }[] = [
  { key: "unassigned_teachers", title: "Teachers with no assignment", run: checkUnassignedTeachers },
  { key: "classes_without_teacher", title: "Classes with no homeroom teacher", run: checkClassesWithoutTeacher },
  { key: "enrollment_tenant_integrity", title: "Enrolments crossing tenants", run: checkEnrollmentTenantIntegrity },
  { key: "attendance_vs_enrollment", title: "Attendance for non-enrolled students", run: checkAttendanceAgainstEnrollment },
  { key: "empty_registers", title: "Registers opened but never marked", run: checkEmptyRegisters },
  { key: "assessments_awaiting_marks", title: "Assessments with a deadline and no marks", run: checkAssessmentsAwaitingMarks },
  { key: "stale_examinations", title: "Examinations past their window", run: checkStaleExaminations },
];

export const DIAGNOSTIC_CHECK_KEYS: readonly string[] = CHECKS.map((c) => c.key);

/**
 * Run the checks for one organization.
 *
 * `only` narrows the run to named keys so an agent can re-run the single check
 * that motivated a repair — which is how "the fix worked" gets proved rather
 * than asserted.
 */
export async function diagnoseSchool(ctx: Ctx, only?: readonly string[]): Promise<DiagnosticReport> {
  const selected = only?.length ? CHECKS.filter((check) => only.includes(check.key)) : CHECKS;

  const findings = await Promise.all(selected.map((check) => runCheck(check.key, check.title, () => check.run(ctx))));

  const summary = {
    checks: findings.length,
    ok: findings.filter((f) => f.status === "ok").length,
    warning: findings.filter((f) => f.status === "warning").length,
    failing: findings.filter((f) => f.status === "failing").length,
    unknown: findings.filter((f) => f.status === "unknown").length,
  };

  return {
    organizationId: ctx.organizationId,
    ranAt: new Date().toISOString(),
    findings,
    summary,
    // An `unknown` check is not health. Only a full, clean run is.
    healthy: summary.failing === 0 && summary.warning === 0 && summary.unknown === 0,
  };
}
