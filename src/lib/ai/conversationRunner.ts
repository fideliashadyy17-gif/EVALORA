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
  type ConversationState,
  type ConversationTurn,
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
  return lines.join("\n\n") || "Done.";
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

  const run = await runInstruction(instruction, {
    ...deps,
    history: [...state.turns, userTurn],
    pending: state.pending,
    replyLanguage: language,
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
    },
  };
}
