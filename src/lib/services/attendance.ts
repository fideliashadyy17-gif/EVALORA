/**
 * Recording and reading attendance.
 *
 * The rule lives here once, for the same reason `classEnrollment.ts` does: both
 * the dashboard form and the AI assistant must be able to take a register, and
 * two implementations of "who is in this class today" is two chances to
 * disagree. The action supplies a session client and the caller's permission
 * result; the AI tool supplies the same and must pass the same checks. Neither
 * branch is privileged: both name a class and a date in one organization, and
 * both write the same audit event.
 *
 * Three rules are enforced here rather than in the form:
 *
 *   1. The roster is read from `student_enrollments`, never from a copy. A
 *      student who joined last week appears; a student who left does not.
 *   2. A `locked` register refuses edits. That is the brief's "controlled
 *      edits": once a register is locked, correcting it is a deliberate act by
 *      someone with authority, not a silent overwrite.
 *   3. Every write is audited with the caller, the class and the date.
 *
 * The database enforces the tenant boundary and the enrolment boundary
 * independently (`attendance_record_same_org`), so this layer cannot widen
 * either even if it is called with a service-role client.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { audit } from "@/lib/admin";

export type AttendanceStatus = "present" | "absent" | "late" | "excused";
export type SessionSlot = "morning" | "afternoon";

export const ATTENDANCE_STATUSES: readonly AttendanceStatus[] = ["present", "absent", "late", "excused"];
export const SESSION_SLOTS: readonly SessionSlot[] = ["morning", "afternoon"];

export type AttendanceFailure =
  | "class_not_found"
  | "not_a_school_day"
  | "session_locked"
  | "student_not_enrolled"
  | "invalid_status"
  | "write_failed";

export interface RosterStudent {
  student_id: string;
  full_name: string;
  admission_number: string | null;
  status: AttendanceStatus | null;
  reason: string | null;
  minutes_late: number | null;
}

export interface Register {
  ok: boolean;
  failure?: AttendanceFailure;
  detail?: string;
  sessionId?: string;
  sessionSlot?: SessionSlot;
  sessionDate?: string;
  status?: string;
  className?: string;
  roster: RosterStudent[];
  /** Counts by status, plus how many students are still unmarked. */
  totals: Record<AttendanceStatus | "unmarked", number>;
}

export interface MarkEntry {
  student_id: string;
  status: AttendanceStatus;
  reason?: string | null;
  minutes_late?: number | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function emptyTotals(): Record<AttendanceStatus | "unmarked", number> {
  return { present: 0, absent: 0, late: 0, excused: 0, unmarked: 0 };
}

function isStatus(value: unknown): value is AttendanceStatus {
  return typeof value === "string" && (ATTENDANCE_STATUSES as readonly string[]).includes(value);
}

export function isSessionSlot(value: unknown): value is SessionSlot {
  return typeof value === "string" && (SESSION_SLOTS as readonly string[]).includes(value);
}

/** A date-only string that round-trips — rejects 2026-02-31. */
export function isValidSessionDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/**
 * Read the roster for one class on one day, with whatever has already been
 * recorded. Creating the session row on read would be a write inside a GET, so
 * this returns an empty roster for a class with no register yet and lets
 * `saveRegister` create it.
 */
export async function loadRegister(
  supabase: SupabaseClient,
  args: { organizationId: string; classId: string; sessionDate: string; sessionSlot: SessionSlot; subjectId?: string | null },
): Promise<Register> {
  const { organizationId, classId, sessionDate, sessionSlot } = args;
  const totals = emptyTotals();

  if (!UUID.test(classId) || !isValidSessionDate(sessionDate) || !isSessionSlot(sessionSlot)) {
    return { ok: false, failure: "not_a_school_day", detail: "A class, a real date and a session slot are required.", roster: [], totals };
  }

  const { data: klass } = await supabase
    .from("classes")
    .select("id, name")
    .eq("id", classId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (!klass) {
    return { ok: false, failure: "class_not_found", roster: [], totals };
  }

  // Roster: active enrolments only, in the class and the organization.
  const { data: enrollments } = await supabase
    .from("student_enrollments")
    .select("student_id, students(id, full_name, admission_number)")
    .eq("organization_id", organizationId)
    .eq("class_id", classId)
    .eq("status", "active");

  const students = ((enrollments ?? []) as unknown as {
    student_id: string;
    students: { id: string; full_name: string | null; admission_number: string | null } | null;
  }[])
    .filter((row) => Boolean(row.students))
    .map((row) => ({
      student_id: row.student_id,
      full_name: row.students?.full_name ?? "Unnamed student",
      admission_number: row.students?.admission_number ?? null,
    }))
    .sort((a, b) => a.full_name.localeCompare(b.full_name));

  const { data: session } = await supabase
    .from("attendance_sessions")
    .select("id, status, session_date, session_slot")
    .eq("organization_id", organizationId)
    .eq("class_id", classId)
    .eq("session_date", sessionDate)
    .eq("session_slot", sessionSlot)
    .maybeSingle();

  const marks = new Map<string, { status: AttendanceStatus; reason: string | null; minutes_late: number | null }>();
  if (session?.id) {
    const { data: records } = await supabase
      .from("attendance_records")
      .select("student_id, status, reason, minutes_late")
      .eq("organization_id", organizationId)
      .eq("session_id", session.id);
    for (const row of records ?? []) {
      if (isStatus(row.status)) {
        marks.set(row.student_id, { status: row.status, reason: row.reason ?? null, minutes_late: row.minutes_late ?? null });
      }
    }
  }

  const roster: RosterStudent[] = students.map((student) => {
    const mark = marks.get(student.student_id);
    if (mark) totals[mark.status] += 1;
    else totals.unmarked += 1;
    return {
      ...student,
      status: mark?.status ?? null,
      reason: mark?.reason ?? null,
      minutes_late: mark?.minutes_late ?? null,
    };
  });

  return {
    ok: true,
    sessionId: session?.id,
    sessionSlot,
    sessionDate,
    status: session?.status ?? "open",
    className: klass.name,
    roster,
    totals,
  };
}

export interface SaveRegisterArgs {
  organizationId: string;
  classId: string;
  sessionDate: string;
  sessionSlot: SessionSlot;
  subjectId?: string | null;
  entries: MarkEntry[];
  actorId: string;
  /** The caller's permission result — the service never decides this itself. */
  allowed: boolean;
  academicYearId?: string | null;
}

export interface SaveResult {
  ok: boolean;
  failure?: AttendanceFailure;
  detail?: string;
  sessionId?: string;
  saved?: number;
  className?: string;
}

/**
 * Create or update the register for one class, day and slot.
 *
 * Idempotent by design: re-saving the same marks updates rather than
 * duplicating, because the database has a unique key on
 * (session_id, student_id) and we upsert on it.
 */
export async function saveRegister(supabase: SupabaseClient, args: SaveRegisterArgs): Promise<SaveResult> {
  const { organizationId, classId, sessionDate, sessionSlot, entries, actorId, allowed } = args;

  if (!allowed) return { ok: false, failure: "write_failed", detail: "You are not allowed to record attendance for this organization." };
  if (!UUID.test(classId) || !isValidSessionDate(sessionDate) || !isSessionSlot(sessionSlot)) {
    return { ok: false, failure: "not_a_school_day", detail: "A class, a real date and a session slot are required." };
  }

  const cleaned: MarkEntry[] = [];
  for (const entry of entries) {
    if (!UUID.test(String(entry.student_id))) continue;
    if (!isStatus(entry.status)) return { ok: false, failure: "invalid_status", detail: `Unknown status: ${String(entry.status)}` };
    const minutes = entry.minutes_late;
    if (minutes != null && (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440)) {
      return { ok: false, failure: "invalid_status", detail: "Minutes late must be between 0 and 1440." };
    }
    cleaned.push({
      student_id: entry.student_id,
      status: entry.status,
      reason: entry.reason?.slice(0, 500) ?? null,
      minutes_late: minutes ?? null,
    });
  }
  // One mark per student, last write wins within a single submission.
  const byStudent = new Map(cleaned.map((entry) => [entry.student_id, entry]));

  const { data: klass } = await supabase
    .from("classes")
    .select("id, name, academic_year_id")
    .eq("id", classId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (!klass) return { ok: false, failure: "class_not_found", detail: "That class is not in this organization." };

  // Which of these students are actually enrolled? Refuse the request rather
  // than silently dropping marks the caller believes they saved.
  const { data: enrolled } = await supabase
    .from("student_enrollments")
    .select("student_id")
    .eq("organization_id", organizationId)
    .eq("class_id", classId)
    .eq("status", "active")
    .in("student_id", [...byStudent.keys()]);
  const enrolledSet = new Set((enrolled ?? []).map((row) => row.student_id));
  const outsiders = [...byStudent.keys()].filter((id) => !enrolledSet.has(id));
  if (outsiders.length) {
    return {
      ok: false,
      failure: "student_not_enrolled",
      detail: `${outsiders.length} student(s) are not enrolled in ${klass.name}. Reload the roster and try again.`,
    };
  }

  const { data: existing } = await supabase
    .from("attendance_sessions")
    .select("id, status")
    .eq("organization_id", organizationId)
    .eq("class_id", classId)
    .eq("session_date", sessionDate)
    .eq("session_slot", sessionSlot)
    .maybeSingle();

  if (existing?.status === "locked") {
    return { ok: false, failure: "session_locked", detail: "This register is locked. Unlock it before editing." };
  }

  let sessionId = existing?.id;
  if (!sessionId) {
    const { data: created, error } = await supabase
      .from("attendance_sessions")
      .insert({
        organization_id: organizationId,
        class_id: classId,
        academic_year_id: args.academicYearId ?? klass.academic_year_id ?? null,
        session_date: sessionDate,
        session_slot: sessionSlot,
        subject_id: args.subjectId ?? null,
        recorded_by: actorId,
      })
      .select("id")
      .single();
    if (error || !created) return { ok: false, failure: "write_failed", detail: error?.message ?? "The register could not be created." };
    sessionId = created.id as string;
  }

  if (byStudent.size) {
    const rows = [...byStudent.values()].map((entry) => ({
      organization_id: organizationId,
      session_id: sessionId,
      student_id: entry.student_id,
      status: entry.status,
      reason: entry.reason,
      minutes_late: entry.minutes_late,
      marked_by: actorId,
    }));
    const { error } = await supabase
      .from("attendance_records")
      .upsert(rows, { onConflict: "session_id,student_id" });
    if (error) return { ok: false, failure: "write_failed", detail: error.message };
  }

  await audit(
    { user: { id: actorId } } as never,
    "attendance.register_saved",
    "attendance_sessions",
    sessionId!,
    organizationId,
    { class_id: classId, session_date: sessionDate, session_slot: sessionSlot, marked: byStudent.size },
  );

  return { ok: true, sessionId: sessionId!, saved: byStudent.size, className: klass.name };
}

/** Lock or unlock a register — the "controlled edits" switch. */
export async function setRegisterLock(
  supabase: SupabaseClient,
  args: { organizationId: string; sessionId: string; locked: boolean; actorId: string; allowed: boolean },
): Promise<{ ok: boolean; detail?: string }> {
  if (!args.allowed) return { ok: false, detail: "You are not allowed to change attendance for this organization." };
  if (!UUID.test(args.sessionId)) return { ok: false, detail: "Unknown register." };

  const { data: session } = await supabase
    .from("attendance_sessions")
    .select("id, class_id, session_date, session_slot, status")
    .eq("id", args.sessionId)
    .eq("organization_id", args.organizationId)
    .maybeSingle();
  if (!session) return { ok: false, detail: "That register is not in this organization." };

  const { error } = await supabase
    .from("attendance_sessions")
    .update({
      status: args.locked ? "locked" : "open",
      submitted_at: args.locked ? new Date().toISOString() : null,
    })
    .eq("id", args.sessionId)
    .eq("organization_id", args.organizationId);
  if (error) return { ok: false, detail: error.message };

  await audit(
    { user: { id: args.actorId } } as never,
    args.locked ? "attendance.register_locked" : "attendance.register_unlocked",
    "attendance_sessions",
    args.sessionId,
    args.organizationId,
    { class_id: session.class_id, session_date: session.session_date, session_slot: session.session_slot },
  );
  return { ok: true };
}
