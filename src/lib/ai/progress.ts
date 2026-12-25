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
import { staleAfterMs } from "./executionBudget";

export type ProgressStage =
  | "starting"
  | "planning"
  | "running"
  | "authoring"
  | "verifying"
  | "constructing"
  | "validating"
  | "visualqc"
  | "correcting"
  | "storing"
  | "complete"
  | "failed"
  | "awaiting_approval";

export type ProgressStatus = "running" | "done" | "failed" | "awaiting_approval" | "cancelled";

export interface ProgressEvent {
  stage: ProgressStage;
  detail?: string;
  stepsDone?: number;
  stepsTotal?: number;
  /** Defaults from the stage: complete → done, failed → failed, else running. */
  status?: ProgressStatus;
}

export type ProgressEmitter = (event: ProgressEvent) => Promise<void>;

/**
 * The terminal progress event for a finished turn (cycle 10): only REAL
 * successes count as completed. A turn whose operations all failed ends as
 * `failed` with the first failure's detail — a failed document generation
 * must never be shown as "complete / N operation(s) completed". Preview
 * refusals (`not_executed`) are not failures: nothing was meant to run.
 */
export function terminalProgressFor(executed: {
  ok: boolean;
  code?: string | null;
  detail?: string | null;
}[]): ProgressEvent {
  if (executed.some((e) => e.code === "approval_required")) {
    return {
      stage: "awaiting_approval",
      detail: "A human approval is required — nothing has been changed",
      status: "awaiting_approval",
    };
  }
  const failures = executed.filter((e) => !e.ok && e.code !== "not_executed");
  const okCount = executed.filter((e) => e.ok).length;
  if (failures.length && okCount === 0) {
    const first = failures[0];
    return {
      stage: "failed",
      detail:
        first.detail ||
        (first.code ? `The operation failed (${first.code}).` : "The operation failed."),
      status: "failed",
    };
  }
  if (failures.length) {
    return {
      stage: "complete",
      detail: `${okCount} of ${executed.length} operation(s) completed`,
      status: "done",
    };
  }
  return {
    stage: "complete",
    detail: executed.length ? `${executed.length} operation(s) completed` : "Reply ready",
    status: "done",
  };
}

/**
 * Cycle 11 - self-healing lifecycle: a function killed at the platform cap
 * cannot write its own terminal state, so nothing else would ever clear it.
 * Entry points (a new turn, the progress poll) run this first: rows still
 * `running`/`started` from BEFORE the safe window are marked failed with the
 * truthful reason. Idempotent, bounded, never throws.
 */
export async function reconcileStaleExecutions(admin: SupabaseClient): Promise<void> {
  const cutoff = new Date(Date.now() - staleAfterMs()).toISOString();
  try {
    await admin
      .from("ai_execution_progress")
      .update({
        status: "failed",
        stage: "failed",
        detail: "The server execution reached its time limit and was terminated - nothing further ran for this attempt.",
        updated_at: new Date().toISOString(),
      })
      .eq("status", "running")
      .lt("updated_at", cutoff);
    await admin
      .from("ai_executions")
      .update({
        status: "failed",
        error_code: "internal",
        error_message:
          "Execution reached the server function time limit and was terminated before finishing. Nothing was saved from this attempt.",
        latency_ms: staleAfterMs(),
      })
      .eq("status", "started")
      .lt("created_at", cutoff);
  } catch {
    /* observability and repair never break the operation */
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Cooperative stop: the composer's Stop button marks this submission's
 * progress row `cancelled`; the server checks this at its real execution
 * boundaries (before planning, before each step, between document sections)
 * and stops without starting new work. An in-flight model call finishes its
 * current request — stopping is honest about that boundary.
 */
export async function isCancelled(admin: SupabaseClient, requestId: string): Promise<boolean> {
  if (!UUID.test(requestId)) return false;
  try {
    const { data } = await admin
      .from("ai_execution_progress")
      .select("status")
      .eq("id", requestId)
      .maybeSingle();
    return (data as { status?: string } | null)?.status === "cancelled";
  } catch {
    return false;
  }
}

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
