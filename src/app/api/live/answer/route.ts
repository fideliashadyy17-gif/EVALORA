import {
  effectivePhase,
  loadQuizQuestions,
  normalizeExtraTimeMs,
  participantDeadlineAt,
  questionDeadlineAt,
  questionDurationSeconds,
  seededShuffle,
} from "@/lib/live";
import { scoreAnswer, type AnswerPayload } from "@/lib/scoring";
import { computeQuestionScore, streakBefore } from "@/lib/competitionScoring";
import { createAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { uuidSchema } from "@/lib/ids";

const Body = z.object({
  participant_id: uuidSchema,
  token: uuidSchema,
  quiz_question_id: uuidSchema,
  answer: z.record(z.string(), z.unknown()),
});

const GRACE_MS = 2000;

/**
 * Server-authoritative answer submission:
 *  - validates the participant token and that this is THE current question
 *  - enforces the server-side time window (synchronized mode)
 *  - scores objective questions on the server; synchronized Live Quiz rounds
 *    use the EVALORA competitive engine (base + speed + order + streak)
 *  - idempotent via the unique (participant, question) constraint
 */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { participant_id, token, quiz_question_id, answer } = parsed.data;

  const admin = createAdminClient();
  const { data: participant } = await admin
    .from("session_participants")
    .select("*")
    .eq("id", participant_id)
    .eq("access_token", token)
    .maybeSingle();
  if (!participant || ["rejected", "blocked"].includes(participant.status))
    return NextResponse.json({ error: "Participant not found." }, { status: 404 });

  // Re-check approved qualification / organization / event / phase / class on
  // every submission as well as every state poll. This is a backend gate.
  const { data: verdict } = await admin.rpc("verify_participant_phase_admission", { p_participant_id: participant.id });
  const admission = (verdict ?? null) as { allowed?: boolean; reason?: string } | null;
  if (!admission?.allowed)
    return NextResponse.json({ error: admission?.reason ?? "Admission is restricted to approved candidates." }, { status: 403 });

  if (["pending", "joined"].includes(participant.status))
    return NextResponse.json({ error: "Your entry is waiting for organizer approval." }, { status: 403 });

  const { data: session } = await admin.from("quiz_sessions").select("*").eq("id", participant.session_id).single();
  if (session.status !== "live")
    return NextResponse.json({ error: "The session is not live." }, { status: 409 });
  // Organizer answer lock: submissions are refused while the presentation
  // continues, and no answer already stored is touched.
  if (session.answer_locked)
    return NextResponse.json({ error: "Answers are locked by the organizer." }, { status: 423 });

  const { data: quiz } = await admin.from("quizzes").select("settings").eq("id", session.quiz_id).single();
  const quizSettings = (quiz?.settings ?? {}) as Record<string, unknown>;
  const rows = await loadQuizQuestions(admin, session.quiz_id);
  const effectiveRows =
    session.mode === "self_paced" && quizSettings.randomize_questions
      ? seededShuffle(rows, participant.id)
      : rows;

  const expectedIndex =
    session.mode === "synchronized" ? session.current_question_index : participant.current_index;
  const row = effectiveRows[expectedIndex];
  if (!row || row.id !== quiz_question_id)
    return NextResponse.json({ error: "That question is no longer active." }, { status: 409 });

  const timeLimit = questionDurationSeconds(row, quizSettings);
  const now = Date.now();
  let responseMs: number | null = null;
  let speedFactor = 1;

  if (session.mode === "synchronized") {
    const phase = effectivePhase(session, row, quizSettings, new Date(now));
    if (phase === "countdown")
      return NextResponse.json({ error: "This question has not opened yet." }, { status: 409 });
    // A host-granted personal allowance reopens a window that has already
    // closed FOR THE ROOM. Every other phase rule is unchanged, so extra time
    // never lets anyone answer a question that has not opened or that the
    // organizer has closed.
    const extraTimeMs = normalizeExtraTimeMs(participant.extra_time_ms);
    if (phase !== "question" && !(phase === "time_expired" && extraTimeMs > 0))
      return NextResponse.json({ error: "Answers are closed for this question." }, { status: 409 });

    const started = session.question_started_at ? new Date(session.question_started_at).getTime() : now;
    responseMs = now - started;
    if (responseMs < 0)
      return NextResponse.json({ error: "This question has not opened yet." }, { status: 409 });
    const roomDeadlineValue = questionDeadlineAt(session, row, quizSettings);
    const roomDeadline = roomDeadlineValue ? new Date(roomDeadlineValue).getTime() : started + timeLimit * 1000;
    const deadlineValue = participantDeadlineAt(session, row, quizSettings, extraTimeMs);
    const deadline = deadlineValue ? new Date(deadlineValue).getTime() : roomDeadline + extraTimeMs;
    if (now > deadline + GRACE_MS)
      return NextResponse.json({ error: "Time expired for this question." }, { status: 409 });
    // Faster correct answers earn more: 100% → 50% of the points across the window.
    // The allowance is not a penalty: time spent inside it cannot push the
    // factor below the value it had when the room's own window closed.
    const measured = Math.min(responseMs, Math.max(0, roomDeadline - started));
    speedFactor = 1 - 0.5 * Math.min(1, Math.max(0, measured / (timeLimit * 1000)));
  }

  const q = row.questions;
  let scored: ReturnType<typeof scoreAnswer>;
  try {
    scored = scoreAnswer(
      { type: q.type, points: q.points, config: q.config },
      q.question_options,
      answer as AnswerPayload,
      row.points,
    );
  } catch {
    return NextResponse.json({ error: "This answer could not be verified. Contact the organizer." }, { status: 409 });
  }
  // ── EVALORA competitive scoring (synchronized Live Quiz) ──────────────
  // Accuracy first (1,000 base), then speed tiers, then correct-submission
  // order, then cumulative streaks — computed only from authoritative
  // server-side facts. Self-paced practice rooms keep the classic
  // points × speed-factor behaviour so existing records stay comparable.
  let submittedAtIso: string | null = null;
  let awarded: number;
  if (session.mode === "synchronized") {
    const indexById = new Map(effectiveRows.map((entry, index) => [entry.id, index]));
    const currentIndex = indexById.get(row.id) ?? -1;
    const { data: history } = await admin
      .from("participant_answers")
      .select("quiz_question_id, is_correct")
      .eq("participant_id", participant.id)
      .eq("session_id", session.id);
    const correctByIndex = new Map<number, boolean>();
    for (const entry of history ?? []) {
      const index = indexById.get(entry.quiz_question_id);
      if (index !== undefined) correctByIndex.set(index, Boolean(entry.is_correct));
    }
    const streakLength = scored.isCorrect === true && currentIndex >= 0
      ? streakBefore(correctByIndex, currentIndex) + 1
      : 0;
    // Rank among correct submissions by committed server timestamps: everything
    // already committed is visible; concurrent same-instant commits converge to
    // the same rank (never more generous than one tier per collision).
    const submittedAt = new Date().toISOString();
    let correctOrderRank: number | null = null;
    if (scored.isCorrect === true) {
      const { count } = await admin
        .from("participant_answers")
        .select("id", { count: "exact", head: true })
        .eq("session_id", session.id)
        .eq("quiz_question_id", row.id)
        .eq("is_correct", true)
        .lte("submitted_at", submittedAt);
      correctOrderRank = count ?? 0;
    }
    const computed = computeQuestionScore({
      correct: scored.isCorrect === true,
      responseMs,
      correctOrderRank,
      streakLength,
    });
    awarded = computed.total;
    submittedAtIso = submittedAt;
  } else {
    awarded =
      scored.isCorrect === null ? 0 : Math.round(scored.points * speedFactor * 100) / 100;
  }

  const { error } = await admin.from("participant_answers").insert({
    session_id: session.id,
    participant_id: participant.id,
    quiz_question_id: row.id,
    question_id: q.id,
    answer,
    is_correct: scored.isCorrect,
    points_awarded: awarded,
    response_ms: responseMs,
    ...(session.mode === "synchronized" && submittedAtIso ? { submitted_at: submittedAtIso } : {}),
  });

  if (error) {
    // Duplicate → idempotent replay of the original result
    const { data: existing } = await admin
      .from("participant_answers")
      .select("is_correct, points_awarded")
      .eq("participant_id", participant.id)
      .eq("quiz_question_id", row.id)
      .maybeSingle();
    if (existing) {
      if (session.mode === "synchronized") {
        return NextResponse.json({ ok: true, duplicate: true, submitted: true });
      }
      return NextResponse.json({
        ok: true,
        duplicate: true,
        submitted: true,
        is_correct: existing.is_correct,
        points_awarded: Number(existing.points_awarded),
        explanation: q.explanation, explanation_doc: q.explanation_doc ?? null,
      });
    }
    return NextResponse.json({ error: "Could not record your answer." }, { status: 500 });
  }

  const patch: Record<string, unknown> = {
    score: Number(participant.score) + awarded,
    last_seen_at: new Date().toISOString(),
  };
  if (session.mode === "self_paced") {
    const next = participant.current_index + 1;
    patch.current_index = next;
    if (next >= effectiveRows.length) patch.status = "finished";
  }
  await admin.from("session_participants").update(patch).eq("id", participant.id);

  if (session.mode === "synchronized") {
    // Correctness, earned points and the explanation are released by
    // the organizer in answer-reveal phase, not at submission time.
    return NextResponse.json({ ok: true, submitted: true, response_ms: responseMs });
  }

  return NextResponse.json({
    ok: true,
    submitted: true,
    is_correct: scored.isCorrect,
    points_awarded: awarded,
    explanation: q.explanation, explanation_doc: q.explanation_doc ?? null,
    needs_marking: scored.isCorrect === null && q.type === "open_ended",
  });
}
