/**
 * Client side of truthful live execution progress.
 *
 * While a server action runs, the composer polls `/api/ai/progress/<id>`
 * (id = the submission's requestId). Every stage it receives was written by
 * a REAL execution point on the server — the planner, the step loop, the
 * document pipeline — so the label is what the engine is actually doing.
 * There are no client-side timers faking progress and no scripted stages:
 * before the first server row exists the composer says only "Connecting…".
 */

export interface ExecutionProgressView {
  status: string;
  stage: string;
  detail?: string | null;
  stepsDone?: number | null;
  stepsTotal?: number | null;
  /** The real ai_executions id, as soon as the journal row exists (cycle 11). */
  executionId?: string | null;
}

/** Short composer/button labels per real server stage. */
export const STAGE_LABELS: Record<string, string> = {
  connecting: "Connecting…",
  starting: "Receiving…",
  planning: "Planning…",
  running: "Running…",
  authoring: "Writing content…",
  verifying: "Cross-checking…",
  constructing: "Building the file…",
  validating: "Validating…",
  visualqc: "Inspecting layout…",
  correcting: "Correcting…",
  storing: "Saving…",
  complete: "Delivered",
  failed: "Stopped",
  cancelled: "Stopping…",
  awaiting_approval: "Needs approval…",
};

export function stageLabel(stage?: string | null): string {
  if (!stage) return "Connecting…";
  return STAGE_LABELS[stage] ?? "Working…";
}

/** The bubble line: label, real step position, and the stage's detail. */
export function stageLine(progress?: ExecutionProgressView | null): string {
  if (!progress) return "Connecting…";
  const label = stageLabel(progress.stage);
  const steps =
    progress.stepsTotal && progress.stepsDone ? ` · Step ${progress.stepsDone} of ${progress.stepsTotal}` : "";
  const detail = progress.detail ? ` — ${progress.detail}` : "";
  return `${label}${steps}${detail}`;
}

/**
 * Poll the real progress row until the caller stops the poll (the server
 * action settled). Transient failures are ignored — the action's own result
 * is what finally matters.
 */
export function startExecutionProgressPoll(
  requestId: string,
  onUpdate: (view: ExecutionProgressView | null) => void,
): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const tick = async () => {
    if (stopped) return;
    try {
      const res = await fetch(`/api/ai/progress/${requestId}`, { cache: "no-store" });
      if (res.ok) {
        const row = (await res.json()) as ExecutionProgressView;
        if (!stopped) onUpdate(row);
        if (row.status === "cancelled") return;
      }
    } catch {
      /* transient: the next tick retries */
    }
    if (!stopped) timer = setTimeout(tick, 500);
  };

  timer = setTimeout(tick, 250);
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };
}
