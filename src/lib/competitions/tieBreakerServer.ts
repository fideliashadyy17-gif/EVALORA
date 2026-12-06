import "server-only";

/**
 * Tie-Breaker admission — the database half.
 *
 * The rule itself (and its message) lives in `tieBreaker.ts`; this file only
 * looks up the two facts it needs:
 *
 *   · is this examination the tie-breaker paper of its event, and
 *   · does an approved qualification record place this person in the run-off?
 *
 * The lookup mirrors `verify_phase_admission` (the function the live-competition
 * routes already call), so an examination run-off and a live run-off admit on the
 * same evidence instead of two different rules.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { TIE_BREAKER_PHASE_KEY } from "@/lib/competitions/phases";
import { qualificationNamesPerson, tieBreakerDecision, type TieBreakerDecision } from "@/lib/competitions/tieBreaker";

interface TieBreakerLookup {
  admin: SupabaseClient;
  exam: { id: string; event_id?: string | null; settings?: Record<string, unknown> | null };
  classId: string;
  firstName?: unknown;
  lastName?: unknown;
  studentId?: string | null;
  hasPersonalCode: boolean;
}

/**
 * Resolve whether this examination is a tie-breaker paper at all.
 *
 * Two signals, both existing data: the paper's own `settings.stage`, and the
 * event console's class slot that points at this examination. Requiring only one
 * of them would let a mis-set stage silently disable the gate.
 */
export async function isTieBreakerExam(
  admin: SupabaseClient,
  exam: { id: string; event_id?: string | null; settings?: Record<string, unknown> | null },
): Promise<{ isTieBreaker: boolean; phaseId: string | null }> {
  const settings = (exam.settings ?? {}) as Record<string, unknown>;
  const stageIsTieBreaker = settings.stage === TIE_BREAKER_PHASE_KEY;
  if (!exam.event_id) return { isTieBreaker: stageIsTieBreaker, phaseId: null };

  const [{ data: phase }, { data: link }] = await Promise.all([
    admin
      .from("competition_event_phases")
      .select("id")
      .eq("event_id", exam.event_id)
      .eq("phase_key", TIE_BREAKER_PHASE_KEY)
      .maybeSingle(),
    admin
      .from("competition_phase_classes")
      .select("phase_id")
      .eq("exam_id", exam.id)
      .limit(1)
      .maybeSingle(),
  ]);
  const phaseId = (phase?.id as string | undefined) ?? null;
  const linkedToPhase = Boolean(phaseId && link?.phase_id === phaseId);
  return { isTieBreaker: stageIsTieBreaker || linkedToPhase, phaseId };
}

/**
 * The gate the examination entry calls once it knows the person and their class.
 *
 * Returns `{ allowed: true }` for every ordinary examination, so the caller can
 * apply it unconditionally: a non-tie-breaker paper costs two cheap queries (one
 * of them cached by the caller's own exam row) and no behaviour change.
 */
export async function tieBreakerAdmission(lookup: TieBreakerLookup): Promise<TieBreakerDecision> {
  const { admin, exam, classId, firstName, lastName, studentId, hasPersonalCode } = lookup;
  const { isTieBreaker, phaseId } = await isTieBreakerExam(admin, exam);
  if (!isTieBreaker) return tieBreakerDecision({ isTieBreaker: false, hasPersonalCode, approvedForPhase: false });
  if (hasPersonalCode) return tieBreakerDecision({ isTieBreaker: true, hasPersonalCode: true, approvedForPhase: false });

  let approvedForPhase = false;
  if (phaseId && exam.event_id) {
    const { data: records } = await admin
      .from("qualification_records")
      .select("display_name, student_id")
      .eq("event_id", exam.event_id)
      .eq("to_phase_id", phaseId)
      .eq("class_id", classId)
      .in("status", ["approved", "manual_approved"])
      .eq("approval_status", "approved")
      .limit(500);
    approvedForPhase = ((records ?? []) as { display_name?: unknown; student_id?: unknown }[]).some((record) =>
      qualificationNamesPerson(record, { firstName, lastName, studentId }),
    );
  }
  return tieBreakerDecision({ isTieBreaker: true, hasPersonalCode: false, approvedForPhase });
}
