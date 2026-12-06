import { resumeConnectionPause } from "@/lib/connectionLost";
import { attemptRows, gradeAttempt, loadAttemptContext } from "@/lib/exam";
import { authoritativeAttemptDeadline } from "@/lib/examSecurity";
import { hasOrganizerPause, isManuallyPaused } from "@/lib/examPause";
import { attemptAllowsQuizRow, parseTrack } from "@/lib/examTrack";
import { createAdminClient } from "@/lib/supabase/server";
import { validateAnswerPayload } from "@/lib/responseTools";
import { NextResponse } from "next/server";
import { z } from "zod";
import { uuidSchema } from "@/lib/ids";

const NO_STORE = { "Cache-Control": "private, no-store" };
const CLOCK_SKEW_MS = 5_000;
const QUESTION_TYPE_CACHE_TTL_MS = 300_000;
const QUESTION_TYPE_CACHE_MAX = 4096;
const questionTypeCache = new Map<string, { type: string; expiresAt: number }>();

function serviceRoleScope(admin: unknown): string | null {
  if (!admin || typeof admin !== "object") return null;
  const url = (admin as { supabaseUrl?: unknown }).supabaseUrl;
  const key = (admin as { supabaseKey?: unknown }).supabaseKey;
  const serviceKey = typeof process !== "undefined" ? process.env?.SUPABASE_SERVICE_ROLE_KEY : undefined;
  return typeof url === "string" && url.length > 0 && serviceKey && key === serviceKey ? url : null;
}

async function resolveCachedQuestionType(
  admin: ReturnType<typeof createAdminClient>,
  scope: string,
  questionId: string,
): Promise<string | null> {
  const key = `${scope}::${questionId}`;
  const cached = questionTypeCache.get(key);
  if (cached && Date.now() < cached.expiresAt) return cached.type;
  const { data } = await admin.from("questions").select("type").eq("id", questionId).maybeSingle();
  const type = (data as { type?: string | null } | null)?.type ?? null;
  if (type) {
    if (questionTypeCache.size >= QUESTION_TYPE_CACHE_MAX && !questionTypeCache.has(key)) {
      const oldest = questionTypeCache.keys().next().value;
      if (oldest !== undefined) questionTypeCache.delete(oldest);
    }
    questionTypeCache.set(key, { type, expiresAt: Date.now() + QUESTION_TYPE_CACHE_TTL_MS });
  }
  return type;
}

const Body = z.object({
  attempt_id: uuidSchema,
  token: uuidSchema,
  question_id: uuidSchema,
  quiz_question_id: uuidSchema.nullable().optional(),
  answer: z.record(z.string(), z.unknown()),
  flagged: z.array(z.string()).optional(),
  idempotency_key: z.string().min(8).max(128).optional(),
  client_queued_at: z.string().max(64).optional(),
  recovery: z.boolean().optional(),
});

async function readServerPendingSaves(
  admin: ReturnType<typeof createAdminClient>,
  attemptId: string,
): Promise<number> {
  try {
    const { data } = await admin
      .from("exam_presence")
      .select("pending_saves")
      .eq("attempt_id", attemptId)
      .maybeSingle();
    const count = Number((data as { pending_saves?: unknown } | null)?.pending_saves ?? 0);
    return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  } catch {
    return 0;
  }
}

/** Autosave one answer (and optionally the flagged list). Deadline-enforced with verified outage recovery. */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400, headers: NO_STORE });
  const {
    attempt_id,
    token,
    question_id,
    quiz_question_id,
    answer,
    flagged,
    idempotency_key,
    client_queued_at,
    recovery,
  } = parsed.data;

  const admin = createAdminClient();
  const rpcScope = serviceRoleScope(admin);
  // Always attempt the single-RPC fast path first — even when the client marks
  // a queued entry with `recovery: true`. `save_exam_answer_fast` automatically
  // returns `code: "fallback_needed"` for paused, expired, or non-in_progress
  // attempts so genuine post-deadline / outage recovery executes the full path
  // below without penalising 100% of normal in-progress saves.
  if (rpcScope && typeof (admin as { rpc?: unknown }).rpc === "function") {
    const cachedType = await resolveCachedQuestionType(admin, rpcScope, question_id);
    if (cachedType !== null) {
      const validatedFast = validateAnswerPayload(cachedType, answer);
      if (!validatedFast.ok) {
        return NextResponse.json({ error: validatedFast.error ?? "Invalid answer." }, { status: 400, headers: NO_STORE });
      }
      const fastNowIso = new Date().toISOString();
      const { data: rpcData, error: rpcError } = await admin.rpc("save_exam_answer_fast", {
        p_attempt_id: attempt_id,
        p_access_token: token,
        p_question_id: question_id,
        p_quiz_question_id: quiz_question_id ?? null,
        p_answer: validatedFast.answer,
        p_flagged: flagged ?? null,
        p_now: fastNowIso,
      });
      if (!rpcError && rpcData && typeof rpcData === "object") {
        const res = rpcData as { ok?: boolean; code?: string; saved_at?: string };
        if (res.ok) {
          return NextResponse.json(
            {
              ok: true,
              saved_at: res.saved_at ?? fastNowIso,
              ...(idempotency_key ? { idempotency_key } : {}),
            },
            { headers: NO_STORE },
          );
        }
        if (res.code === "not_found") {
          return NextResponse.json({ error: "Attempt not found." }, { status: 404, headers: NO_STORE });
        }
        if (res.code === "question_not_in_paper") {
          return NextResponse.json({ error: "Question not in this paper." }, { status: 400, headers: NO_STORE });
        }
        if (res.code === "quiz_question_mismatch") {
          return NextResponse.json({ error: "Question does not match this paper." }, { status: 400, headers: NO_STORE });
        }
        if (res.code === "question_not_in_candidate_paper") {
          return NextResponse.json({ error: "Question not in this candidate's paper." }, { status: 400, headers: NO_STORE });
        }
        // code === "fallback_needed": fall through to full pause / deadline / recovery path below.
      }
    }
  }

  const ctx = await loadAttemptContext(admin, attempt_id, token);
  if (!ctx) return NextResponse.json({ error: "Attempt not found." }, { status: 404, headers: NO_STORE });
  const { attempt, exam } = ctx;

  // An organizer pause blocks composition: the answer stays in the browser's
  // save queue and syncs automatically when the pause is lifted. The pause
  // also freezes the deadline (elapsed pause joins the extension), so a paused
  // attempt can never expire mid-pause.
  const nowMs = Date.now();
  if (attempt.status === "in_progress" && isManuallyPaused(attempt)) {
    if (hasOrganizerPause(attempt)) {
      return NextResponse.json(
        { error: "This assessment is paused by your organizer. Your answer is saved in this browser and will sync automatically when the assessment resumes.", paused: true },
        { status: 409, headers: NO_STORE },
      );
    }
    // Connection-only pause: this authenticated save proves the candidate is
    // back. Clear it (crediting the outage) and accept the answer — a paused
    // attempt is excluded from every timeout handler, and reconnection
    // resumes it automatically (migration 0099).
    const resumed = await resumeConnectionPause(admin, attempt, exam.organization_id);
    if (resumed) {
      attempt.pause_reasons = resumed.reasons;
      attempt.paused_at = null;
      if (resumed.extension_minutes !== null) {
        if (Number(resumed.extension_minutes) !== Number(attempt.extension_minutes ?? 0)) attempt.security_deadline_at = null;
        attempt.extension_minutes = resumed.extension_minutes;
      }
    }
  }

  const now = new Date(nowMs);
  const deadline = authoritativeAttemptDeadline(exam, attempt, nowMs);
  const pastDeadline = now > deadline;

  let isOutageRecovery = false;
  let serverPendingSaves = 0;

  if (attempt.status !== "in_progress" || pastDeadline) {
    if (recovery) {
      serverPendingSaves = await readServerPendingSaves(admin, attempt.id);
      const clientQueuedMs = client_queued_at ? Date.parse(client_queued_at) : NaN;
      const startedMs = Date.parse(String(attempt.started_at ?? ""));
      const queuedBeforeDeadline =
        Number.isFinite(clientQueuedMs) &&
        clientQueuedMs <= deadline.getTime() + CLOCK_SKEW_MS &&
        (!Number.isFinite(startedMs) || clientQueuedMs >= startedMs - 60_000);

      if (attempt.status === "in_progress" && (queuedBeforeDeadline || serverPendingSaves > 0)) {
        isOutageRecovery = true;
      } else if (attempt.status === "auto_submitted" && serverPendingSaves > 0) {
        // Recover pre-deadline queued answers stranded when deadline closure ran before queue flush.
        // Never touch manually confirmed ("submitted") or teacher-graded ("marked") attempts.
        try {
          const { data: existingAnswer } = await admin
            .from("exam_answers")
            .select("marked_by")
            .eq("attempt_id", attempt.id)
            .eq("question_id", question_id)
            .maybeSingle();
          if (!existingAnswer || !(existingAnswer as { marked_by?: unknown }).marked_by) {
            isOutageRecovery = true;
          }
        } catch {
          isOutageRecovery = false;
        }
      }
    }

    if (!isOutageRecovery) {
      if (attempt.status !== "in_progress") {
        return NextResponse.json({ error: "This attempt is already submitted." }, { status: 409, headers: NO_STORE });
      }
      return NextResponse.json({ error: "Time has expired." }, { status: 409, headers: NO_STORE });
    }
  }

  // The question must belong to this exam's paper.
  const { data: belongs } = await admin
    .from("quiz_questions")
    .select("id, questions(type)")
    .eq("quiz_id", exam.quiz_id)
    .eq("question_id", question_id)
    .maybeSingle();
  if (!belongs) return NextResponse.json({ error: "Question not in this paper." }, { status: 400, headers: NO_STORE });
  // Server-side shape validation: a malformed or oversized structured answer
  // must not be stored, and the marking interface must never receive arbitrary
  // JSON. Legacy objective payloads keep their historical permissive shape.
  const questionType = (belongs as { questions?: { type?: string } | null }).questions?.type ?? "";
  const validated = validateAnswerPayload(questionType, answer);
  if (!validated.ok) return NextResponse.json({ error: validated.error ?? "Invalid answer." }, { status: 400, headers: NO_STORE });
  if (quiz_question_id && quiz_question_id !== belongs.id)
    return NextResponse.json({ error: "Question does not match this paper." }, { status: 400, headers: NO_STORE });
  // The question must also be part of THIS candidate's paper (track-filtered order),
  // so an AB attempt cannot store an answer to a BC-only item.
  if (!attemptAllowsQuizRow(attempt.question_order, belongs.id, parseTrack(attempt.track)))
    return NextResponse.json({ error: "Question not in this candidate's paper." }, { status: 400, headers: NO_STORE });

  const nowIso = now.toISOString();
  const upsertQuery = admin.from("exam_answers").upsert(
    {
      attempt_id: attempt.id,
      question_id,
      // Always persist the association resolved from this examination, never
      // an unrelated quiz-question ID supplied by the client.
      quiz_question_id: belongs.id,
      answer: validated.answer,
      updated_at: nowIso,
    },
    { onConflict: "attempt_id,question_id" },
  );

  let error: unknown = null;
  let persistedAt = nowIso;
  if (upsertQuery && typeof (upsertQuery as { select?: unknown }).select === "function") {
    const selected = await (upsertQuery as unknown as {
      select: (cols: string) => { maybeSingle: () => Promise<{ data: { id?: string; updated_at?: string } | null; error: unknown }> };
    }).select("id, updated_at").maybeSingle();
    error = selected.error;
    if (!error && !selected.data) error = new Error("Persistence could not be verified");
    if (selected.data?.updated_at) persistedAt = selected.data.updated_at;
  } else {
    const plain = await (upsertQuery as unknown as PromiseLike<{ error: unknown }>);
    error = plain?.error ?? null;
  }
  if (error) return NextResponse.json({ error: "Could not save." }, { status: 500, headers: NO_STORE });

  if (flagged && attempt.status === "in_progress") {
    const prevFlagged = Array.isArray(attempt.flagged) ? attempt.flagged : [];
    const flaggedChanged =
      flagged.length !== prevFlagged.length || flagged.some((id, idx) => id !== prevFlagged[idx]);
    if (flaggedChanged) {
      const { error: flagError } = await admin.from("exam_attempts").update({ flagged }).eq("id", attempt.id);
      // The answer may already have been stored; do not confirm the combined
      // request when the flag update failed. A retry can re-send both values.
      if (flagError) return NextResponse.json({ error: "Could not save review flags. Please retry." }, { status: 500, headers: NO_STORE });
    }
  }

  if (isOutageRecovery && serverPendingSaves > 0) {
    try {
      await admin
        .from("exam_presence")
        .update({ pending_saves: Math.max(0, serverPendingSaves - 1) })
        .eq("attempt_id", attempt.id);
    } catch {
      // Advisory presence counter update only.
    }
  }

  if (isOutageRecovery && attempt.status === "auto_submitted" && typeof gradeAttempt === "function" && typeof attemptRows === "function") {
    try {
      const paperRows = await attemptRows(admin, { quiz_id: exam.quiz_id, settings: exam.settings ?? {} }, {
        id: attempt.id,
        question_order: attempt.question_order,
      });
      const { score, max } = await gradeAttempt(admin, attempt.id, paperRows);
      await admin
        .from("exam_attempts")
        .update({ score, max_score: max })
        .eq("id", attempt.id)
        .eq("status", "auto_submitted");
    } catch {
      // Answer row is already safely persisted; grading can also be re-run by staff if needed.
    }
  }

  return NextResponse.json(
    {
      ok: true,
      saved_at: persistedAt,
      ...(idempotency_key ? { idempotency_key } : {}),
      ...(isOutageRecovery ? { recovered: true } : {}),
    },
    { headers: NO_STORE },
  );
}
