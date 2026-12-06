/**
 * Tie-Breaker admission — who may sit a run-off.
 *
 * A tie-breaker is not a round every candidate sits. It exists because two or
 * more candidates finished a round on the same score, and the organizer decides
 * which of them must sit one more paper. That decision is already stored: it is a
 * `qualification_records` row into the tie-breaker phase, approved by the
 * organizer (the same record the event console creates with "compute
 * eligibility", and the same record the live-session admission function already
 * consults for live phases — `verify_phase_admission`).
 *
 * This module is the examination half of that rule. It answers one question,
 * purely: given what we know about the person at the door, may they enter?
 *
 * Three ways in, all of them organizer-controlled:
 *   1. the event has no tie-breaker phase, or this examination is not the
 *      tie-breaker paper — the gate does not apply;
 *   2. the person holds an approved qualification record for the tie-breaker
 *      phase, in the class they selected;
 *   3. the organizer issued them a personal candidate code on this examination
 *      (a roster row, not the shared link code), which is the explicit, one-person
 *      grant the organizer already uses for late additions.
 *
 * Nothing here reads or writes the database; `tieBreakerServer.ts` does the
 * lookup and calls this.
 */
import { canonicalCandidateName, canonicalCandidateNameFromParts } from "@/lib/candidateIdentity";

/** Shown to a candidate who cannot enter the run-off. Deliberately explanatory. */
export const TIE_BREAKER_REFUSAL =
  "This is the Tie-Breaker run-off, and only the candidates the organizer entered for it can sit it. " +
  "If you tied for a place and were told you are in the run-off, ask the organizer to approve your place, " +
  "then reopen this link and sign in with the same name and class.";

export type TieBreakerReason = "not_tie_breaker" | "personal_code" | "approved_qualification" | "not_approved";

export interface TieBreakerDecisionInput {
  /** Is this examination the tie-breaker paper of its event? */
  isTieBreaker: boolean;
  /** Did the organizer issue this person a personal code on this examination? */
  hasPersonalCode: boolean;
  /** Does an approved qualification record put this person in the run-off? */
  approvedForPhase: boolean;
}

export interface TieBreakerDecision {
  allowed: boolean;
  reason: TieBreakerReason;
}

export function tieBreakerDecision(input: TieBreakerDecisionInput): TieBreakerDecision {
  if (!input.isTieBreaker) return { allowed: true, reason: "not_tie_breaker" };
  if (input.hasPersonalCode) return { allowed: true, reason: "personal_code" };
  if (input.approvedForPhase) return { allowed: true, reason: "approved_qualification" };
  return { allowed: false, reason: "not_approved" };
}

/** The one message a refused candidate sees. Kept in one place so it cannot drift. */
export function tieBreakerRefusalMessage(): string {
  return TIE_BREAKER_REFUSAL;
}

/**
 * Does this qualification record name the person at the door?
 *
 * The record stores a display name and, when the previous round was an
 * examination, the candidate row of THAT paper — never this paper's. So the name
 * is compared canonically (case, spacing, non-breaking and full-width spaces are
 * already folded by `canonicalCandidateName`), and a verified student id is
 * trusted when present.
 */
export function qualificationNamesPerson(
  record: { display_name?: unknown; student_id?: unknown },
  person: { firstName?: unknown; lastName?: unknown; studentId?: string | null },
): boolean {
  const studentId = typeof record.student_id === "string" ? record.student_id : null;
  if (studentId && person.studentId && studentId === person.studentId) return true;
  const typed = canonicalCandidateNameFromParts(person.firstName, person.lastName);
  if (!typed) return false;
  return canonicalCandidateName(record.display_name) === typed;
}
