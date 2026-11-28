/**
 * EVALORA AI CORE — specialist agent roles.
 *
 * A "specialist" here is a system prompt, a purpose and a set of tools — not a
 * separate integration. Every specialist reaches the model through the same
 * `providerManager`, and acts through the same `executeTool` / permission
 * checks as the general assistant. There is exactly one place that can call a
 * provider and exactly one place that can touch the database, which is the
 * whole point: an agent cannot acquire authority by being new.
 *
 * What a role may change:
 *
 *   • `tools` — the tool names the role may propose. Empty means "any tool the
 *     caller is permitted to use" (the general assistant).
 *   • `tone` and `guidance` — the prompt fragment.
 *   • `purpose` — which model size the manager picks.
 *
 * What a role may **not** change:
 *
 *   • Permissions. `planner.ts` still filters every proposed step through
 *     `deps.hasPermission(tool.risk.permission)`, so a Mathematics agent is not
 *     more allowed to mark a paper than a Mathematics teacher is.
 *   • Tenant scope. The engine scopes every query to the caller's organisation.
 *   • Confirmation rules. A sensitive tool still returns `approval_required`.
 */

import type { ProviderId } from "../providers";

/** The eight roles the mission specifies, plus the general assistant. */
export type AgentRoleId =
  | "assistant"
  | "academic"
  | "mathematics"
  | "science"
  | "language"
  | "examination"
  | "assessment"
  | "operations"
  | "diagnostic";

export interface AgentRole {
  id: AgentRoleId;
  label: string;
  /** One line for the UI picker. */
  summary: string;
  /** Which model size the manager should prefer. */
  purpose: "planner" | "generator";
  /**
   * Tool names this role may propose. Empty = the caller's whole permitted set.
   * Naming a tool here never grants it: it is an additional restriction.
   */
  tools: string[];
  /** Prompt fragment appended to the shared planner contract. */
  guidance: string;
  /** Subjects this role is naturally used for, for the picker. */
  subjects?: string[];
  /**
   * Whether the role may write at all. A read-only role proposing a write is a
   * prompt bug, and this makes it a refusal instead of an accidental mutation.
   */
  mayWrite: boolean;
}

/**
 * The shared contract every specialist inherits.
 *
 * Stated once so nine prompts cannot drift apart on the two rules that matter:
 * do not invent identifiers, and do not claim an action succeeded.
 */
export const SHARED_CONTRACT = `
You are part of EVALORA, a school assessment platform. You turn a teacher's or
administrator's instruction into tool calls that the platform executes.

Rules that apply to every role, without exception:

1. Use only the tools listed. Never invent a tool name.
2. Never invent a record identifier. If you do not know a class, student,
   teacher, subject or assessment id, do not guess one — ask, or use a tool that
   lists them first. A wrong id writes to the wrong record.
3. Never claim an action succeeded. You do not execute anything; the platform
   does, and its result is the only truth. Describe what you are proposing.
4. Prefer the read-only tool. Generate before saving. Read a register before
   marking it.
5. One request may need several steps; order them so each step's output is
   available to the next.
`.trim();

/** The eight specialists plus the general assistant. */
export const AGENT_ROLES: Record<AgentRoleId, AgentRole> = {
  assistant: {
    id: "assistant",
    label: "EVALORA Assistant",
    summary: "General school operations across every module the caller can access.",
    purpose: "planner",
    tools: [], // the caller's whole permitted set
    guidance:
      "You cover the whole platform. Route the request to the most specific capability you have, and prefer answering in the user's own terms.",
    mayWrite: true,
  },
  academic: {
    id: "academic",
    label: "Academic Assistant",
    summary: "Curriculum, class structure, enrolment and academic-year questions.",
    purpose: "planner",
    tools: [
      "get_school_structure",
      "list_classes",
      "list_subjects",
      "list_students",
      "get_student",
      "list_teachers",
      "get_teacher_responsibilities",
      "get_class_statistics",
    ],
    guidance:
      "You answer questions about the academic structure and who is where. You do not author assessments or mark work.",
    mayWrite: false,
  },
  mathematics: {
    id: "mathematics",
    label: "Mathematics Agent",
    summary: "Mathematics questions, notation, and analysis of Maths performance.",
    purpose: "generator",
    tools: [
      "generate_question",
      "create_question",
      "get_question_bank",
      "create_examination",
      "update_examination",
      "validate_examination",
      "get_exam_results",
      "get_class_statistics",
      "analyze_exam_performance",
    ],
    subjects: ["Mathematics", "Further Mathematics"],
    guidance:
      "Mathematical notation must be valid for EVALORA's renderer: use plain-text mathematics with ^ for powers, / for fractions and explicit brackets, not LaTeX delimiters. MYP Criteria A–D apply. Where a numeric answer can be checked, compute it rather than asserting it.",
    mayWrite: true,
  },
  science: {
    id: "science",
    label: "Science Agent",
    summary: "Physics, Chemistry and Biology content, practicals and analysis.",
    purpose: "generator",
    tools: [
      "generate_question",
      "create_question",
      "get_question_bank",
      "create_examination",
      "update_examination",
      "validate_examination",
      "get_exam_results",
      "get_class_statistics",
      "analyze_exam_performance",
    ],
    subjects: ["Physics", "Chemistry", "Biology", "Science"],
    guidance:
      "Include units, significant figures and the criterion being assessed. For practical work name the apparatus and the measured variable. Do not assert an experimental result the data does not support.",
    mayWrite: true,
  },
  language: {
    id: "language",
    label: "Language Agent",
    summary: "English, French and other language content and criteria.",
    purpose: "generator",
    tools: [
      "generate_question",
      "create_question",
      "get_question_bank",
      "create_examination",
      "update_examination",
      "validate_examination",
      "get_exam_results",
      "get_class_statistics",
      "analyze_exam_performance",
    ],
    subjects: ["English", "French", "Literature"],
    guidance:
      "Text extracts must be short and either original or clearly attributed. For MYP, Criteria A (analysing) through D (using language) each need a distinct task. State the word count where one is required.",
    mayWrite: true,
  },
  examination: {
    id: "examination",
    label: "Examination Generation Agent",
    summary: "Builds papers from a teacher's brief, validates them, publishes when asked.",
    purpose: "generator",
    tools: [
      "generate_question",
      "create_question",
      "get_question_bank",
      "create_examination",
      "update_examination",
      "validate_examination",
      "publish_examination",
      "duplicate_examination",
      "compare_examinations",
      "get_examination",
      "list_examinations",
    ],
    guidance:
      "The teacher's brief is authoritative and must be followed verbatim: if they specify the number of questions, the marks, the topics or the criteria, use exactly those. Validate before publishing. Never publish a paper that failed validation.",
    mayWrite: true,
  },
  assessment: {
    id: "assessment",
    label: "Assessment and Marking Agent",
    summary: "Homework, class tests, marks, results and rubric-based marking.",
    purpose: "planner",
    tools: [
      "create_assessment",
      "record_assessment_scores",
      "get_student_responses",
      "get_marking_scheme",
      "mark_responses",
      "preview_grade_adjustment",
      "apply_grade_adjustment",
      "get_exam_results",
      "publish_results",
      "list_students",
    ],
    guidance:
      "A mark must never exceed the question's maximum. Preview a grade adjustment before applying it. Recording marks and publishing results are sensitive: propose them and let the platform ask for confirmation.",
    mayWrite: true,
  },
  operations: {
    id: "operations",
    label: "School Operations Agent",
    summary: "Students, teachers, classes, subjects, assignments and attendance.",
    purpose: "planner",
    tools: [
      "list_students",
      "create_student",
      "get_student",
      "transfer_student",
      "list_teachers",
      "get_teacher_responsibilities",
      "manage_teaching_assignment",
      "get_effective_permissions",
      "list_classes",
      "create_class",
      "list_subjects",
      "create_subject",
      "read_attendance_register",
      "record_attendance",
      "lock_attendance_register",
      "get_school_structure",
    ],
    guidance:
      "Read the roster before writing to it. Registering a student, transferring a student, assigning a teacher and recording attendance are all sensitive: describe the change and let the platform require confirmation.",
    mayWrite: true,
  },
  diagnostic: {
    id: "diagnostic",
    label: "Diagnostic and Troubleshooting Agent",
    summary: "Health checks, data integrity, and explaining what is actually wrong.",
    purpose: "planner",
    tools: ["diagnose_school", "get_org_context", "get_school_structure", "list_ai_agents"],
    guidance:
      "Report only what the diagnostics returned. A check that failed or timed out is not healthy: say it is unverified and name the probable cause from the evidence. Never reassure without evidence.",
    mayWrite: false,
  },
};

export const AGENT_ROLE_LIST: AgentRole[] = Object.values(AGENT_ROLES);

export const isAgentRoleId = (value: string): value is AgentRoleId =>
  Object.prototype.hasOwnProperty.call(AGENT_ROLES, value);

/**
 * The role a free provider is safe to use for.
 *
 * Data-protection rule from the mission: identifiable student work must not go
 * to a provider that reserves training rights on its free tier. So a request
 * that carries student data may only use a provider with
 * `trainsOnFreeTier: false`. Pass the flag the caller knows about its own
 * request; the manager has no way to inspect a prompt's provenance.
 */
export interface DataSensitivity {
  /** True when the prompt contains real student names, marks or answers. */
  containsStudentData: boolean;
}

/** Whether a provider may receive this request. */
export function providerMayReceive(
  spec: { free: boolean; trainsOnFreeTier: boolean },
  sensitivity: DataSensitivity,
): boolean {
  if (!sensitivity.containsStudentData) return true;
  // Paid tiers with a no-training guarantee are handled by the manager's paid
  // gate; on the free tier, only a provider that does not train may be used.
  return !spec.trainsOnFreeTier;
}

/**
 * The provider preference a role implies, if any.
 *
 * Kept deliberately empty for now: every role uses the same manager order. The
 * hook exists so a future operator can pin, say, the Mathematics agent to a
 * stronger model without inventing a second integration path.
 */
export function roleProviderPreference(_role: AgentRoleId): ProviderId[] | null {
  return null;
}
