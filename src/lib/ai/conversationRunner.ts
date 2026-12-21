/**
 * Advances a native-assistant conversation by one instruction.
 *
 * `runInstruction` plans and runs one instruction; this layer is what makes
 * consecutive messages ONE conversation: it detects and remembers the
 * conversation language, hands the transcript and the open clarification to the
 * planner, and turns the outcome back into the next conversation state. A
 * question leaves `pending` set with the arguments gathered so far; a completed
 * action clears it. A NEW conversation carries no state at all, so two
 * conversations never leak details into each other.
 *
 * The UI (server action) and the acceptance tests both drive THIS function, so
 * what the tests assert is the workflow the deployed assistant runs.
 */

import { runInstruction, type PlannedRun, type PlannerDeps } from "./planner";
import {
  conversationTitle,
  detectConversationLanguage,
  isQuestion,
  MAX_HELD_OPERATIONS,
  type ConversationState,
  type ConversationTurn,
  type HeldOperation,
  type PendingClarification,
} from "./conversation";

export interface ConversationTurnResult {
  run: PlannedRun;
  /** The conversation after this turn: transcript, pending ask, language. */
  state: ConversationState;
}

/** A compact transcript reply: what the assistant actually said. */
export function composeTranscriptReply(run: PlannedRun): string {
  if (run.plan.refusal) return run.plan.refusal;
  const lines = run.outcomes.map((outcome) => (outcome.ok ? outcome.summary : outcome.detail) ?? "").filter(Boolean);
  const body = lines.join("\n\n") || "Done.";
  // Cycle 5: multi-step runs end with the concise execution summary the
  // planner built from what actually happened (never from what was planned).
  return run.summary ? `${body}\n\n${run.summary}` : body;
}

/**
 * Runs one instruction as part of a conversation and returns the advanced
 * conversation state. The caller may replace the transcript's assistant text
 * with a richer rendering of the same reply — the state logic does not care.
 */
export async function runConversationTurn(
  state: ConversationState,
  instruction: string,
  deps: PlannerDeps,
  composeReply: (run: PlannedRun) => string = composeTranscriptReply,
): Promise<ConversationTurnResult> {
  // The conversation language is the user's language, detected from their own
  // words (short answers inherit the previous turn's language). It controls
  // how the assistant REPLIES only — content-language arguments travel
  // independently inside the plan.
  const language = detectConversationLanguage(instruction, state.language);

  // Files attached to THIS message travel with the user turn: documents keep
  // their extracted text (follow-ups stay in context), images keep their
  // pixels (re-sent as vision parts while within budget).
  const attachments = (deps.attachments ?? []).map((a) => ({
    name: a.name,
    kind: a.kind,
    note: a.note,
    text: a.text,
    dataUri: a.dataUri,
  }));
  const userTurn: ConversationTurn = {
    role: "user",
    text: instruction,
    ...(attachments.length ? { attachments } : {}),
  };

  // Approving from the chat re-sends the request with the approval id: the
  // step that asked for that approval is run as it was approved.
  const resumed = deps.approvalId ? (state.held ?? []).find((h) => h.approvalId === deps.approvalId) : undefined;

  const run = await runInstruction(instruction, {
    ...deps,
    history: [...state.turns, userTurn],
    pending: state.pending,
    replyLanguage: language,
    heldStep: resumed ? { tool: resumed.tool, args: resumed.args } : deps.heldStep,
  });

  // ── Steps held for an approval ───────────────────────────────────────
  // Outcomes follow the plan's steps in order (execution stops at the first
  // failure), so outcome i is step i. A resumed step is done with, whatever
  // its result: its approval is consumed or no longer usable.
  const held: HeldOperation[] = (state.held ?? []).filter((h) => h !== resumed);
  run.outcomes.forEach((outcome, i) => {
    const step = run.plan.steps[i];
    if (outcome.code !== "approval_required" || !outcome.approvalId || !step || step.tool !== outcome.tool) return;
    const kept = held.findIndex((h) => h.approvalId === outcome.approvalId);
    if (kept >= 0) held.splice(kept, 1);
    held.push({ approvalId: outcome.approvalId, tool: step.tool, args: step.args });
  });

  // ── Pending clarification lifecycle ──────────────────────────────────
  // The plan carries its own pending state when it stopped on a question
  // (model `pending` payload, schema needsInfo, rule deferral, or a handler
  // clarification during execution). A refusal that is a question but did not
  // build a payload still opens one, so the answer is never lost. A run whose
  // steps succeeded closes the question: the operation is done.
  let pending: PendingClarification | null = null;
  if (run.plan.pending) {
    pending = run.plan.pending;
  } else if (run.plan.refusal && isQuestion(run.plan.refusal)) {
    pending = {
      tool: state.pending?.tool,
      args: { ...(state.pending?.args ?? {}) },
      question: run.plan.refusal.slice(0, 500),
      missing: state.pending?.missing ?? [],
      original: state.pending?.original || instruction,
    };
  } else if (run.plan.steps.length && run.outcomes.some((o) => o.ok)) {
    pending = null;
  } else {
    pending = state.pending && !run.plan.refusal ? state.pending : null;
  }

  const turns: ConversationTurn[] = [
    ...state.turns,
    userTurn,
    { role: "assistant", text: composeReply(run) },
  ];

  return {
    run,
    state: {
      id: state.id,
      title: state.title || conversationTitle(instruction),
      turns,
      pending,
      language,
      held: held.slice(-MAX_HELD_OPERATIONS),
    },
  };
}
