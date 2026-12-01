/**
 * Per-student hand-in state for assessments.
 *
 * An assessment carries one deadline. A class does not hand work in on one day:
 * one student is early, one is ill, one is three days late. This module holds
 * the rules for recording that per student — and, above all, for deciding what a
 * hand-in state does NOT mean. It is pure: no database, no clock of its own, no
 * imports from the marking or the consolidation engine.
 *
 * The single most important rule here is negative: **a hand-in state is not a
 * mark.** `missed` never becomes a zero, and `submitted` never becomes a
 * placeholder. Marking is still the only thing that produces a score, and the
 * gradebook still leaves an unmarked student out of every average rather than
 * counting them as a failure. `latePenaltyApplied` is always `false` because no
 * automatic late penalty exists on this platform and this module must not
 * invent one.
 */

/** The vocabulary shared with `assessment_contributions.submission_state`. */
export const HANDIN_STATES = ["expected", "submitted", "late", "missed", "returned"] as const;
export type HandinState = (typeof HANDIN_STATES)[number];

export interface HandinRecord {
  studentId: string;
  studentName: string;
  state: HandinState;
  handedInAt: string | null;
  returnedAt: string | null;
  note: string | null;
  updatedAt: string | null;
}

export interface HandinRow {
  studentId: string;
  studentName: string;
  /** The row as stored, or `null` when nothing has been recorded yet. */
  record: HandinRecord | null;
  /**
   * What the row should read as. A student with no record on an assessment that
   * expects hand-ins is `expected` — not missing, not late. Nothing has been
   * claimed about them, and the screen must not claim anything either.
   */
  effectiveState: HandinState;
  /** Whole days from the deadline: negative means before, positive means late. */
  daysLate: number | null;
  /** True when the stored state contradicts the deadline. Surfaced, never "fixed". */
  inconsistent: boolean;
}

export interface HandinSummary {
  rows: HandinRow[];
  total: number;
  expected: number;
  submitted: number;
  late: number;
  missed: number;
  returned: number;
  /** Students whose work has arrived (on time or late). */
  received: number;
  /** Students still to hand something in, including those past the deadline. */
  notReceived: number;
  /** True when at least one hand-in contradicts the deadline. */
  inconsistent: number;
}

export interface BuildHandinsInput {
  students: readonly { id: string; name: string }[];
  records: readonly HandinRecord[];
  /** The assessment deadline, or `null` when the assessment has none. */
  dueOn: string | null;
  /** Injection point for the current time so the caller's clock is honest. */
  today: Date;
}

/** Whole days between the deadline and a hand-in timestamp, both read as dates. */
export function daysLate(dueOn: string | null, handedInAt: string | null): number | null {
  if (!dueOn) return null;
  if (!handedInAt) return null;
  const due = Date.parse(`${dueOn}T00:00:00Z`);
  const handed = Date.parse(handedInAt);
  if (Number.isNaN(due) || Number.isNaN(handed)) return null;
  const handedDay = Date.UTC(
    new Date(handed).getUTCFullYear(),
    new Date(handed).getUTCMonth(),
    new Date(handed).getUTCDate(),
  );
  return Math.round((handedDay - due) / 86_400_000);
}

/**
 * Whether a stored state is consistent with the deadline and the timestamps.
 *
 * This reports a contradiction; it never silently rewrites one. A teacher who
 * marked work `submitted` before its deadline is fine. A teacher who marked work
 * `submitted` after it is also fine — they were correcting a mistake — but the
 * screen says "arrived after the deadline" so nobody reads "on time" into it.
 */
export function handinConsistency(record: HandinRecord, dueOn: string | null): boolean {
  if (!dueOn) return record.state === "late" ? false : true;
  const late = daysLate(dueOn, record.handedInAt);
  if (record.state === "late") {
    // Claiming "late" requires knowing it was actually after the deadline.
    return late !== null && late > 0;
  }
  if (record.state === "missed") {
    // Work cannot be "missed" while it is sitting there handed in.
    return record.handedInAt === null;
  }
  return true;
}

export function buildHandins(input: BuildHandinsInput): HandinSummary {
  const byStudent = new Map<string, HandinRecord>();
  for (const record of input.records) byStudent.set(record.studentId, record);

  // Every student on the roster appears, and a student with a hand-in but no
  // longer on the roster still appears: work that arrived cannot disappear
  // because an enrolment was closed.
  const seen = new Set<string>();
  const all: { id: string; name: string }[] = [];
  for (const student of input.students) {
    if (seen.has(student.id)) continue;
    seen.add(student.id);
    all.push(student);
  }
  for (const record of input.records) {
    if (seen.has(record.studentId)) continue;
    seen.add(record.studentId);
    all.push({ id: record.studentId, name: record.studentName });
  }
  all.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

  const rows: HandinRow[] = all.map((student) => {
    const record = byStudent.get(student.id) ?? null;
    const effectiveState: HandinState = record?.state ?? "expected";
    return {
      studentId: student.id,
      studentName: record?.studentName || student.name,
      record,
      effectiveState,
      daysLate: daysLate(input.dueOn, record?.handedInAt ?? null),
      inconsistent: record ? !handinConsistency(record, input.dueOn) : false,
    };
  });

  const count = (state: HandinState) => rows.filter((row) => row.effectiveState === state).length;
  const submitted = count("submitted");
  const late = count("late");
  const returned = count("returned");
  const missed = count("missed");
  const expected = count("expected");

  return {
    rows,
    total: rows.length,
    expected,
    submitted,
    late,
    missed,
    returned,
    received: submitted + late + returned,
    notReceived: expected + missed,
    inconsistent: rows.filter((row) => row.inconsistent).length,
  };
}

/**
 * What a student is owed next, in one phrase a teacher can act on.
 *
 * Returned work is finished; handed-in work is waiting on a mark; missed work is
 * waiting on a conversation. The wording never implies a score.
 */
export function handinLabel(row: HandinRow): string {
  switch (row.effectiveState) {
    case "submitted":
      return "Handed in, not yet marked";
    case "late":
      return row.daysLate && row.daysLate > 0 ? `Handed in ${row.daysLate} day${row.daysLate === 1 ? "" : "s"} late` : "Handed in late";
    case "returned":
      return "Returned to the student";
    case "missed":
      return "Not handed in";
    case "expected":
      return row.record ? "Waiting to be handed in" : "Nothing recorded yet";
    default:
      return "Nothing recorded yet";
  }
}

/**
 * The state an assessment-level column should read as, derived from its
 * students rather than typed in by hand.
 *
 * The existing `submission_state` column stays authoritative for assessments
 * that do not track hand-ins per student; this function is only used when rows
 * exist. It never returns `not_required`, because a caller with hand-in rows has
 * by definition required them.
 */
export function aggregateHandinState(summary: HandinSummary): HandinState {
  if (summary.total === 0) return "expected";
  if (summary.returned === summary.total) return "returned";
  // Returned OR handed in counts as received for the assessment as a whole; the
  // per-student rows still say which is which.
  if (summary.received === summary.total) return summary.late > 0 ? "late" : "submitted";
  if (summary.received === 0 && summary.missed === summary.total) return "missed";
  return "expected";
}

/**
 * A late penalty is deliberately not computed.
 *
 * The platform has no configured penalty policy, and a hand-in module that
 * quietly subtracts marks would be a second scoring engine — the exact thing the
 * academic workspace was built not to be. If a policy is ever introduced it
 * belongs in the consolidation engine, next to the other weighting rules.
 */
export function latePenaltyApplied(): false {
  return false;
}
