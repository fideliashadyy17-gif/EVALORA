import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { RoomServiceClient } from "livekit-server-sdk";
import { readLiveKitCredentials } from "@/lib/livekit";
import { recordRoomEvents, roomNameForExam } from "@/lib/proctoring";

/**
 * Revoke a candidate's LiveKit access when their attempt closes (early manual
 * submission, clock deadline, or a security-forced submission).
 *
 * LiveKit access tokens are stateless JWTs, so "revocation" has three distinct
 * layers and this helper applies all three, best-effort, without ever delaying
 * or failing the candidate's submission:
 *
 *   1. `updateParticipant(..., canPublish:false, …)` strips the participant's
 *      publish permissions server-side immediately — effective even against a
 *      tampered client that would ignore a disconnect.
 *   2. `removeParticipant(...)` disconnects the participant, so the supervisor
 *      stops receiving camera / microphone / screen right away.
 *   3. `removeParticipant(..., { revokeTokenTs })` asks LiveKit to invalidate
 *      every token for this identity whose `nbf` predates the timestamp. Every
 *      token minted by `AccessToken.toJwt()` carries `nbf = now` (verified in
 *      livekit-server-sdk), so passing `now + 1s` invalidates ALL tokens issued
 *      up to the closure instant: the old JWT can no longer rejoin the room.
 *
 * Issuing a *new* token was already refused once the attempt is not
 * `in_progress` (`/api/livekit/token` → 403). Together, an already-issued grant
 * can no longer be used after an early submission.
 *
 * Design constraints:
 *   - Exams without proctoring skip every network call (zero added latency).
 *   - A participant that already left is a success, not an error.
 *   - LiveKit being unreachable is logged, never thrown: closing the attempt is
 *     authoritative and must never be blocked by the video provider.
 */

export type ProctoringRoomAdmin = Pick<RoomServiceClient, "updateParticipant" | "removeParticipant">;

export interface RevokeCandidateProctoringInput {
  examId: string;
  candidateId: string;
  organizationId?: string | null;
  /** Why the attempt closed: "candidate", "deadline", or a security reason. */
  reason: string;
  /** `exam.settings.proctoring === true`. Non-proctored exams do no I/O. */
  enabled: boolean;
}

export interface RevokeCandidateProctoringResult {
  attempted: boolean;
  publishRevoked: boolean;
  disconnected: boolean;
  /** True when the participant was no longer in the room (already left). */
  alreadyGone: boolean;
  tokensInvalidated: boolean;
  error: string | null;
}

export interface RevokeCandidateProctoringDeps {
  roomService?: ProctoringRoomAdmin;
  /** Injected for deterministic tests. Defaults to the wall clock. */
  nowMs?: number;
  /** Per-RPC safety budget so a stalled provider cannot hold the response. */
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 4000;

function errorStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const e = error as { status?: unknown; code?: unknown; statusCode?: unknown };
  for (const candidate of [e.status, e.statusCode, e.code]) {
    const n = typeof candidate === "number" ? candidate : typeof candidate === "string" ? Number(candidate) : NaN;
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/** LiveKit reports an absent participant as Twirp `not_found` / HTTP 404. */
export function isParticipantAbsentError(error: unknown): boolean {
  if (errorStatus(error) === 404) return true;
  const message = String((error as { message?: string } | null)?.message ?? error ?? "").toLowerCase();
  return (
    message.includes("not_found") ||
    message.includes("not found") ||
    message.includes("does not exist") ||
    message.includes("no participant") ||
    message.includes("participant not found")
  );
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function revokeCandidateProctoringAccess(
  admin: SupabaseClient,
  input: RevokeCandidateProctoringInput,
  deps: RevokeCandidateProctoringDeps = {},
): Promise<RevokeCandidateProctoringResult> {
  const idle: RevokeCandidateProctoringResult = {
    attempted: false,
    publishRevoked: false,
    disconnected: false,
    alreadyGone: false,
    tokensInvalidated: false,
    error: null,
  };
  if (!input.enabled) return idle;

  let roomService = deps.roomService ?? null;
  if (!roomService) {
    const creds = readLiveKitCredentials();
    if (!creds) return idle;
    roomService = new RoomServiceClient(creds.httpUrl, creds.apiKey, creds.apiSecret);
  }

  const room = roomNameForExam(input.examId);
  const identity = `candidate-${input.candidateId}`;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const nowSeconds = Math.floor((deps.nowMs ?? Date.now()) / 1000);
  // Strictly greater than the `nbf` of every token issued up to this instant,
  // including one minted during the very same second.
  const revokeTokenTs = BigInt(nowSeconds + 1);

  const [updateResult, removeResult] = await Promise.allSettled([
    withTimeout(
      roomService.updateParticipant(room, identity, {
        permission: {
          canPublish: false,
          canSubscribe: false,
          canPublishData: false,
          canPublishSources: [],
          canUpdateMetadata: false,
        },
      }),
      timeoutMs,
      "LiveKit updateParticipant",
    ),
    withTimeout(roomService.removeParticipant(room, identity, { revokeTokenTs }), timeoutMs, "LiveKit removeParticipant"),
  ]);

  const updateAbsent = updateResult.status === "rejected" && isParticipantAbsentError(updateResult.reason);
  const removeAbsent = removeResult.status === "rejected" && isParticipantAbsentError(removeResult.reason);
  const publishRevoked = updateResult.status === "fulfilled";
  const disconnected = removeResult.status === "fulfilled" || removeAbsent;
  const tokensInvalidated = removeResult.status === "fulfilled";
  const alreadyGone = updateAbsent && removeAbsent;

  const unexpectedErrors = [updateResult, removeResult]
    .filter((r): r is PromiseRejectedResult => r.status === "rejected")
    .filter((r) => !isParticipantAbsentError(r.reason))
    .map((r) => String((r.reason as { message?: string } | null)?.message ?? r.reason).slice(0, 200));

  const result: RevokeCandidateProctoringResult = {
    attempted: true,
    publishRevoked,
    disconnected,
    alreadyGone,
    tokensInvalidated,
    error: unexpectedErrors.length ? unexpectedErrors.join(" | ") : null,
  };

  // Append-only room evidence, best-effort: never let journalling surface as a
  // failed submission, and never write when the exam has no persisted room.
  try {
    const { data: roomRow } = await admin
      .from("proctoring_rooms")
      .select("id")
      .eq("room_name", room)
      .maybeSingle();
    if (roomRow?.id) {
      await recordRoomEvents(admin, [
        {
          room_id: String(roomRow.id),
          organization_id: input.organizationId ?? "",
          exam_id: input.examId,
          participant_identity: identity,
          candidate_id: input.candidateId,
          event: "participant_revoked",
          detail: {
            reason: input.reason,
            publish_revoked: publishRevoked,
            disconnected,
            already_gone: alreadyGone,
            tokens_invalidated: tokensInvalidated,
            ...(result.error ? { error: result.error } : {}),
          },
        },
      ]);
    }
  } catch {
    // Evidence is best-effort; the attempt closure is already authoritative.
  }

  if (result.error) {
    console.warn(
      `[livekit-revocation] partial revocation for exam ${input.examId} candidate ${input.candidateId}: ${result.error}`,
    );
  }
  return result;
}
