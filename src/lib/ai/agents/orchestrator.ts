/**
 * EVALORA AI CORE — multi-agent orchestration.
 *
 * The orchestrator does not call providers and does not touch the database. It
 * decides *which specialist* should answer, builds that specialist's prompt, and
 * then hands the result to the existing planner. Execution, permissions and
 * confirmation stay exactly where they are.
 *
 * That shape is deliberate. A multi-agent layer is easy to build in a way that
 * quietly becomes a second authorisation system — each agent holding its own
 * client, its own scope, its own idea of what it may do. This one cannot: it
 * produces a *plan proposal*, and `runInstruction` treats it like any other.
 *
 * Three things are classified before anything is proposed, because the mission
 * requires the user to be able to tell them apart:
 *
 *   • `recommendation` — advice, no tool call.
 *   • `read`            — only read-only tools proposed.
 *   • `write_confirm`   — a sensitive tool is proposed; the platform will ask.
 *   • `write`           — an ordinary write is proposed.
 */

import { getTool } from "../tools";
import { AGENT_ROLES, isAgentRoleId, type AgentRoleId } from "./roles";
import type { PlanStep } from "../intent";

/** What the proposal is allowed to become. */
export type ProposalKind = "recommendation" | "read" | "write" | "write_confirm";

export interface RoleSelection {
  role: AgentRoleId;
  /** Why this role, in the user's language. */
  reason: string;
  /** How confident the deterministic router is; the model path ignores this. */
  confidence: number;
}

/**
 * Keywords per role.
 *
 * Two classes of signal, because they answer different questions:
 *
 *   • **task** words say *what is being asked* ("homework", "examination",
 *     "attendance"). These decide the role.
 *   • **subject** words say *what it is about* ("fractions", "physics").
 *     These only decide the role when no task word did.
 *
 * Without that split, "set a homework on fractions" picks the Mathematics agent
 * because "fractions" is present — but the request is to create an assessment,
 * which is the Assessment agent's job. The subject is the *content*; the task
 * is the *work*.
 */
const ROLE_SIGNALS: { role: AgentRoleId; weight: number; kind: "task" | "subject"; test: RegExp }[] = [
  // Diagnostics first: "what is wrong" must not be read as an operations request.
  { role: "diagnostic", weight: 3, kind: "task", test: /\b(diagnos\w*|health ?check|integrity|broken|inconsisten\w*|what(?:'s| is) (?:wrong|failing)|troubleshoot|not working)\b/i },
  // Mathematics before science: "maths" is unambiguous.
  { role: "mathematics", weight: 3, kind: "subject", test: /\b(maths?|mathematics|algebra|geometry|calculus|trigonometry|fractions?|equations?|statistics|probability)\b/i },
  { role: "science", weight: 3, kind: "subject", test: /\b(physics|chemistry|biology|science|photosynthesis|reaction|circuit|cell|organism|experiment|practical)\b/i },
  { role: "language", weight: 3, kind: "subject", test: /\b(english|french|literature|grammar|essay|comprehension|poem|poetry|vocabulary|language)\b/i },
  // Examination before assessment: "examination" is the narrower word.
  { role: "examination", weight: 3, kind: "task", test: /\b(exam|examination|paper|mock|past paper)\b/i },
  { role: "assessment", weight: 3, kind: "task", test: /\b(homework|assignment|class ?test|coursework|marks?|scores?|grades?|rubric|marking|results?)\b/i },
  { role: "operations", weight: 2, kind: "task", test: /\b(student|pupil|teacher|staff|class|subject|enrol|enroll|attendance|register|transfer|timetable|assign)\b/i },
  { role: "academic", weight: 1, kind: "task", test: /\b(curriculum|academic year|structure|term|grade level|syllabus)\b/i },
];

/**
 * Choose a specialist from the instruction alone.
 *
 * Deterministic and explainable: the same sentence always picks the same role,
 * and the reason is shown to the user. A wrong guess is cheap here — the role
 * only narrows the *prompt*, and the permission filter still governs what may
 * actually run.
 */
export function selectRole(instruction: string, explicit?: string | null): RoleSelection {
  if (explicit && isAgentRoleId(explicit)) {
    return { role: explicit, reason: `You chose the ${AGENT_ROLES[explicit].label}.`, confidence: 1 };
  }

  const text = instruction;
  // Pass 1: a task word decides the role. Highest weight, then earliest in the
  // table (which is ordered by specificity).
  let taskMatch: RoleSelection | null = null;
  let taskWeight = -1;
  for (const signal of ROLE_SIGNALS) {
    if (signal.kind !== "task" || !signal.test.test(text)) continue;
    if (signal.weight <= taskWeight) continue;
    taskWeight = signal.weight;
    taskMatch = {
      role: signal.role,
      reason: `The request asks to ${text.match(signal.test)?.[0] ?? "do this"}, which is the ${AGENT_ROLES[signal.role].label}'s job.`,
      confidence: signal.weight,
    };
  }
  // Pass 2: the subject, if one is named.
  let subjectMatch: RoleSelection | null = null;
  for (const signal of ROLE_SIGNALS) {
    if (signal.kind !== "subject" || !signal.test.test(text)) continue;
    subjectMatch = {
      role: signal.role,
      reason: `The request is about ${text.match(signal.test)?.[0] ?? "this subject"}, which belongs to the ${AGENT_ROLES[signal.role].label}.`,
      confidence: signal.weight,
    };
    break;
  }

  if (taskMatch && subjectMatch) {
    // "Make a physics paper on circuits" is both content and a paper: the
    // subject specialist wins, because it can also build and validate
    // examinations, so it is the narrower fit.
    //
    // "Set a homework on fractions" is different. A homework is owned by the
    // Assessment agent whatever it is about — the subject is a parameter, not
    // the owner. And an enrolment has no subject at all, so the task specialist
    // keeps it.
    const CONTENT_TASKS: AgentRoleId[] = ["examination"];
    if (CONTENT_TASKS.includes(taskMatch.role)) {
      return {
        role: subjectMatch.role,
        reason: `This is ${text.match(/(physics|chemistry|biology|science|maths?|mathematics|english|french|literature)/i)?.[0] ?? "subject"} work, so the ${AGENT_ROLES[subjectMatch.role].label} will build it.`,
        confidence: Math.max(taskMatch.confidence, subjectMatch.confidence),
      };
    }
    return taskMatch;
  }

  return taskMatch ?? subjectMatch ?? {
    role: "assistant",
    reason: "No single specialist matched, so the general assistant will handle it.",
    confidence: 0,
  };

}

/**
 * Whether a proposed plan is advice, a read, or a write — and whether any step
 * needs confirmation.
 *
 * Reads the tool registry rather than a hand-kept list, so a new tool is
 * classified correctly the day it is registered.
 */
export function classifyProposal(steps: PlanStep[]): { kind: ProposalKind; sensitive: string[]; writes: string[] } {
  if (!steps.length) return { kind: "recommendation", sensitive: [], writes: [] };
  const sensitive: string[] = [];
  const writes: string[] = [];
  for (const step of steps) {
    const tool = getTool(step.tool);
    if (!tool) continue;
    // `mayRequireApproval` is the registry's own statement that this tool can
    // need a human decision; `risk: "sensitive"` is the class it belongs to.
    if (tool.risk.mayRequireApproval || tool.risk.risk === "sensitive") sensitive.push(step.tool);
    if (tool.risk.writes) writes.push(step.tool);
  }
  if (sensitive.length) return { kind: "write_confirm", sensitive, writes };
  if (writes.length) return { kind: "write", sensitive, writes };
  return { kind: "read", sensitive, writes };
}

/**
 * The tools a role narrows the caller's permitted set to.
 *
 * Returns null when the role imposes no restriction (the general assistant), so
 * the caller can distinguish "no opinion" from "no tools".
 */
export function roleToolFilter(role: AgentRoleId): Set<string> | null {
  const spec = AGENT_ROLES[role];
  if (!spec.tools.length) return null;
  return new Set(spec.tools);
}

/** Whether a role is permitted to propose any write at all. */
export function roleMayWrite(role: AgentRoleId): boolean {
  return AGENT_ROLES[role].mayWrite;
}

/**
 * The role fragment appended to the planner system prompt.
 *
 * Exported so the planner composes one prompt rather than the orchestrator
 * inventing a parallel one.
 */
export function rolePrompt(role: AgentRoleId): string {
  const spec = AGENT_ROLES[role];
  return [
    `## Active specialist: ${spec.label}`,
    spec.summary,
    spec.guidance,
    spec.tools.length ? `You may propose only these tools: ${spec.tools.join(", ")}.` : "You may propose any tool the caller is permitted to use.",
    spec.mayWrite ? "" : "This role is read-only: do not propose a tool that writes.",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * A human-readable label for the proposal kind, for the assistant's reply.
 *
 * The distinction the mission asks for — recommendation vs read vs confirmed
 * write vs actual mutation — is only useful if it reaches the user, so the text
 * lives here next to the classification rather than in the UI.
 */
export function describeProposalKind(kind: ProposalKind, tools: string[]): string {
  switch (kind) {
    case "recommendation":
      return "This is a recommendation; nothing was changed.";
    case "read":
      return `Read-only: ${tools.join(", ")}. Nothing is changed.`;
    case "write":
      return `This would change data (${tools.join(", ")}).`;
    case "write_confirm":
      return `This is sensitive (${tools.join(", ")}) and needs your confirmation before anything is written.`;
  }
}
