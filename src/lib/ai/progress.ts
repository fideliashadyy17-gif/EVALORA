/**
 * EVALORA AI CORE — truthful live execution progress.
 *
 * One row per assistant submission (id = the composer's requestId), written
 * ONLY at real execution points: the planner before it plans, before each
 * step it executes, the document pipeline at each production stage, and the
 * server action when the turn finishes or fails. There are no percentages
 * and no scripted timelines — a stage exists because that code ran.
 *
 * The writer must never break the run: every write failure is swallowed
 * (progress is observability, not the operation).
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export type ProgressStage =
  | "starting"
  | "planning"
  | "running"
  | "authoring"
  | "verifying"
  | "constructing"
  | "validating"
  | "correcting"
  | "storing"
  | "complete"
  | "failed"
  | "awaiting_approval";

export type ProgressStatus = "running" | "done" | "failed" | "awaiting_approval";

export interface ProgressEvent {
  stage: ProgressStage;
  detail?: string;
  stepsDone?: number;
  stepsTotal?: number;
  /** Defaults from the stage: complete → done, failed → failed, else running. */
  status?: ProgressStatus;
}

export type ProgressEmitter = (event: ProgressEvent) => Promise<void>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function statusFor(event: ProgressEvent): ProgressStatus {
  if (event.status) return event.status;
  if (event.stage === "complete") return "done";
  if (event.stage === "failed") return "failed";
  if (event.stage === "awaiting_approval") return "awaiting_approval";
  return "running";
}

/**
 * The emitter for one submission. `id` is the client's requestId (uuid);
 * a malformed id disables progress silently rather than inventing a row.
 */
export function progressWriter(
  admin: SupabaseClient,
  row: { id: string; organizationId: string; userId: string },
): ProgressEmitter {
  if (!UUID.test(row.id)) return async () => undefined;
  return async (event: ProgressEvent) => {
    try {
      await admin.from("ai_execution_progress").upsert(
        {
          id: row.id,
          organization_id: row.organizationId,
          user_id: row.userId,
          status: statusFor(event),
          stage: event.stage,
          detail: event.detail ?? null,
          steps_total: event.stepsTotal ?? null,
          steps_done: event.stepsDone ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" },
      );
    } catch {
      /* progress must never break the operation it observes */
    }
  };
}
