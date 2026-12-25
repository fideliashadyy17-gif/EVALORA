import "server-only";

/**
 * EVALORA AI CORE — tool handlers.
 *
 * Every handler is a thin, honest adapter over an existing EVALORA service.
 * The rules this file keeps:
 *
 *   - Reads are tenant-scoped by the caller's own `organization_id`, always.
 *   - Writes go through the ordinary authoring services, so plan limits, RBAC,
 *     zod schemas and attempt-lock guards apply exactly as they do in the UI.
 *   - Nothing claims success that the database did not confirm.
 *   - Model output is treated as untrusted data: it is parsed, validated and
 *     bounded before it reaches any write.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { CoreModelError } from "./provider";
import type { MarkingTransport } from "../ai-marking";
import { AGENT_CLIENTS, createAgent, isKnownPermission } from "./agents";
import type { AiOrgSettings } from "./engine";
import { SAAS_HANDLERS } from "./saasTools";
import { ToolError, type ActorIdentity, type CallScope, type ToolResult, type PreviewBlock } from "./types";
import {
  type ProposedExam,
  type ProposedQuestion,
  type ProposedSection,
  type ValidationReport,
  validateProposedExam,
  promptFingerprint,
  VALIDATION_HONESTY_NOTE,
} from "./validation";
import {
  buildExamPlan,
  gradeOrderFromLabel,
  inferDifficultyMix,
  resolveTopics,
  TOPIC_CATALOG,
  topicsForGrade,
  topicLabel,
  type PlanSpec,
  type TopicKey,
} from "./generator";
import { loadOrganizationContext, type AiOrganizationContext } from "./context";
import { normalizeDeclaredArgs, UUID_RE } from "./intent";
import { reviewQuestion, type QuestionIssue, type ReviewableQuestion } from "./questionReview";
import { transcribeAudio, TranscriptionError } from "./transcription";
import { getTool } from "./tools";
import { materializeExam, MaterializeError } from "./examBuilder";
import { materialForCall, sourceMaterialNames, type SourceMaterial } from "./sourceMaterial";
import type { QuestionPayload } from "../services/questionAuthoring";
import { modelExamPlan } from "./model";
import { runDocumentProduction } from "./production/pipeline";
import { runReadWebpage, runWebSearch, type ResearchFinding } from "./research";
import type { ProgressEvent } from "./progress";
import { scoreAnswer } from "../scoring";
import { loadFinalizedLeaderboard, listCertificateSources } from "../certificates/leaderboard";
import { prepareBatch } from "../certificates/issue";
import { loadCertificateSettings } from "../certificates/settings";
import { normalizeTemplateRow } from "../certificates/store";
import { distinctionForRank } from "../certificates/types";

export interface ToolRuntime {
  actor: ActorIdentity;
  scope: CallScope;
  /** Service role: journal, approvals, and reads that must bypass RLS. */
  admin: SupabaseClient;
  /** Request-scoped client (RLS, or the agent's bound-user session). */
  supabase: SupabaseClient;
  settings: AiOrgSettings;
  env: NodeJS.ProcessEnv;
  now: () => Date;
  /** Whole-turn server deadline (cycle 11, see executionBudget.ts). */
  deadlineAt?: number;
  modelTransport?: MarkingTransport;
  /**
   * Permission check for a caller authenticated WITHOUT a browser cookie.
   *
   * The shared authoring services normally resolve permissions through a
   * cookie-bound client. An external agent has no cookies, so it supplies this
   * resolver, which asks the identical `access_has_permission` question under
   * the owner identity the request already proved. Absent on the native path,
   * where the browser session answers for itself.
   */
  authorize?: (permission: string, module?: string) => Promise<boolean>;
  /**
   * Permission check for the ACTING HUMAN, independent of any request client.
   * Used when a tool must decide what to grant rather than whether to proceed
   * (agent registration intersects requested permissions with what the owner
   * really holds).
   */
  hasPermissionFor?: (permission: string) => Promise<boolean>;
  /** Deployment base URL, so a registration can hand back real endpoints. */
  publicBaseUrl?: string;
  /**
   * Files of the current conversation (documents' text, photos and scanned
   * pages) that authoring tools write FROM when the teacher asks for a paper
   * from an attachment. Absent when no file was attached. See sourceMaterial.ts.
   */
  sourceMaterial?: SourceMaterial;
  /**
   * Real Internet sources gathered by web_search steps earlier in THIS plan
   * (cycle 3): the document pipeline cites them in a Sources section. Absent
   * when the request needed no research. See research.ts.
   */
  research?: ResearchFinding[];
  /**
   * Real execution progress for this submission (see progress.ts): the
   * document pipeline reports authoring → constructing → validating →
   * correcting → storing here. Absent when the caller does not observe.
   */
  onProgress?: (event: ProgressEvent) => void | Promise<void>;
  /** Cooperative stop signal; long pipelines check it between units of work. */
  isCancelled?: () => Promise<boolean>;
}

/**
 * What an agent gets when the caller names no permissions: enough to look around
 * and draft, and nothing that publishes, marks, adjusts a score or touches a
 * credential. Deliberately narrower than "every tool the owner can run".
 */
const DEFAULT_AGENT_PERMISSIONS = [
  "dashboard.view",
  "exams.view",
  "questions.view",
  "quizzes.view",
  "grading.view",
  "reports.view",
  "exams.create",
  "questions.create",
  "quizzes.create",
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const requireUuid = (value: unknown, field: string): string => {
  const text = typeof value === "string" ? value.trim() : "";
  if (!UUID.test(text)) throw new ToolError("invalid_arguments", `"${field}" must be a valid id.`);
  return text;
};
const optionalUuid = (value: unknown, field: string): string | null =>
  value === undefined || value === null || value === "" ? null : requireUuid(value, field);
const boundedString = (value: unknown, field: string, max: number, min = 1): string => {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length < min) throw new ToolError("invalid_arguments", `"${field}" is required.`);
  if (text.length > max) throw new ToolError("invalid_arguments", `"${field}" is limited to ${max} characters.`);
  return text;
};
const optionalString = (value: unknown, max: number): string | undefined => {
  if (value === undefined || value === null) return undefined;
  const text = String(value).trim();
  return text ? text.slice(0, max) : undefined;
};
const finiteNumber = (value: unknown, field: string, min: number, max: number): number => {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new ToolError("invalid_arguments", `"${field}" must be a number between ${min} and ${max}.`);
  }
  return n;
};
const optionalNumber = (value: unknown, field: string, min: number, max: number): number | undefined =>
  value === undefined || value === null || value === "" ? undefined : finiteNumber(value, field, min, max);

const truncate = (value: string, max = 400): string => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

/**
 * Confirms that a record belongs to the caller's organization.
 *
 * This is the anti-cross-tenant check used by every handler that accepts an id.
 * RLS already protects the RLS client; the service client does not, so an
 * explicit comparison is mandatory whenever `runtime.admin` is used.
 */
/**
 * Resolves an examination the teacher described in words rather than by id.
 *
 * "the last one", "my Grade 9 draft", "the linear equations exam". Two rules
 * make this safe:
 *   • it only ever considers examinations in the caller's own organization, so a
 *     phrase can never reach another tenant's record;
 *   • it refuses when the phrase matches more than one, instead of picking one
 *     and changing a paper the teacher did not mean.
 *
 * Ordered by `created_at` descending, so "the last one" is the newest — which is
 * what the phrase means to a person.
 */
/** Lower-case, accents removed, whitespace collapsed: « Évaluation  T1 » ≈ "evaluation t1". */
const foldTitle = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

async function resolveExaminationReference(runtime: ToolRuntime, reference: string): Promise<string> {
  const text = reference.toLowerCase();
  // A quoted title is an explicit name. French quotes titles « ainsi »; the
  // apostrophe comes last because French elisions (« l'examen ») make it the
  // least reliable delimiter.
  const search = (
    /[«‹]\s*([^»›]{3,120}?)\s*[»›]/.exec(reference)?.[1] ??
    /["“]([^"”]{3,120})["”]/.exec(reference)?.[1] ??
    /'([^']{3,120})'/.exec(reference)?.[1]
  )?.trim();

  let query = runtime.admin
    .from("exams")
    .select("id, title, status, created_at")
    .eq("organization_id", runtime.scope.organizationId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(50);

  // A quoted title is an explicit name, not a guess.
  if (search) query = query.ilike("title", `%${search}%`);

  const { data, error } = await query;
  if (error) throw new ToolError("internal", "The examination list could not be read.");

  const rows = (data ?? []) as { id: string; title: string; status: string }[];
  if (!rows.length) {
    throw new ToolError(
      "not_found",
      "I could not find an examination matching that description in this workspace.",
      "Name it exactly, or ask me to list the examinations first.",
    );
  }

  // A status word in the sentence narrows the set.
  const wantsDraft = /\bdraft\b/i.test(text);
  const wantsPublished = /\b(published|live|open)\b/i.test(text);
  let candidates = rows;
  if (wantsDraft) candidates = rows.filter((r) => r.status === "draft");
  else if (wantsPublished) candidates = rows.filter((r) => ["published", "open"].includes(r.status));

  // A title spelled out in the sentence without quotes ("publie l'examen
  // Bilan T1") names it too. When several titles appear, the longest — the
  // most specific — wins: "Bilan T1 (copie)" over "Bilan T1".
  if (!search) {
    const plain = foldTitle(reference);
    const named = candidates.filter((r) => foldTitle(r.title).length >= 3 && plain.includes(foldTitle(r.title)));
    if (named.length) {
      const longest = Math.max(...named.map((r) => foldTitle(r.title).length));
      candidates = named.filter((r) => foldTitle(r.title).length === longest);
    }
  }

  // A grade/topic phrase narrows it too, when it is distinctive.
  const gradeMention = /\b(?:myp\s*[1-5]|grade\s*\d{1,2})\b/i.exec(reference)?.[0];
  if (gradeMention) {
    const narrowed = candidates.filter((r) => r.title.toLowerCase().includes(gradeMention.toLowerCase()));
    if (narrowed.length) candidates = narrowed;
  }

  if (candidates.length === 1) return candidates[0].id;
  if (!candidates.length) {
    throw new ToolError(
      "not_found",
      "No examination in this workspace matches that description.",
      `Found ${rows.length} examination(s) in total; none matched.`,
    );
  }

  // "the last one" / "latest" / "most recent" is unambiguous by definition.
  if (/\b(last|latest|newest|most recent)\b/i.test(text)) return candidates[0].id;

  const named = candidates.slice(0, 5).map((r) => `"${r.title}" (${r.status})`);
  throw new ToolError(
    "conflict",
    `${candidates.length} examinations match that description, so nothing was changed.`,
    `Which one? ${named.join("; ")}${candidates.length > 5 ? "; …" : ""}. Give me the id or the exact title.`,
  );
}

/**
 * Binds a described examination ("the last one", a quoted title) to its id.
 *
 * Called by the engine for SENSITIVE tools before the subject gate and before
 * an approval is recorded: the gate must judge the real record, and a human
 * approval must authorise one specific examination — never a description that
 * could match a different one by the time it is executed.
 */
export async function bindExaminationReference(
  runtime: Pick<ToolRuntime, "admin" | "scope">,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (args.examination_id !== undefined) return args;
  const reference = optionalString(args.reference, 400);
  if (!reference) return args;
  const examinationId = await resolveExaminationReference(runtime as ToolRuntime, reference);
  const { reference: _bound, ...rest } = args;
  void _bound;
  return { ...rest, examination_id: examinationId };
}

async function requireOwned<T extends Record<string, unknown>>(
  runtime: ToolRuntime,
  table: string,
  id: string,
  columns = "id",
): Promise<T> {
  const { data, error } = await runtime.admin
    .from(table)
    .select(columns)
    .eq("id", id)
    .eq("organization_id", runtime.scope.organizationId)
    .maybeSingle();
  if (error || !data) {
    throw new ToolError("not_found", `No ${table.replace(/_/g, " ")} with that id exists in this organization.`);
  }
  return data as unknown as T;
}

/** Row → compact, candidate-safe summary. Keys are never included here. */
function examSummary(row: Record<string, unknown>, counts?: { candidates?: number; attempts?: number; marks?: number }) {
  return {
    id: row.id as string,
    title: row.title as string,
    status: row.status as string,
    duration_minutes: Number(row.duration_minutes ?? 0),
    quiz_id: (row.quiz_id as string | null) ?? null,
    created_at: row.created_at as string,
    starts_at: (row.starts_at as string | null) ?? null,
    ends_at: (row.ends_at as string | null) ?? null,
    results_published: Boolean((row.settings as Record<string, unknown> | null)?.results_published),
    ...(counts ?? {}),
  };
}

/* ─────────────────────────── context ─────────────────────────── */

async function getOrgContext(runtime: ToolRuntime): Promise<ToolResult> {
  const context = await loadOrganizationContext(runtime.supabase, { profile: { platform_role: "user" } }, runtime.scope.organizationId);
  const data = {
    organization: context.organization,
    plan: context.plan,
    modules: context.modules.filter((m) => m.enabled).map((m) => ({ key: m.key, label: m.label })),
    classes: context.classes,
    subjects: context.subjects,
    question_types: context.questionTypes,
    topics: TOPIC_CATALOG.map((t) => ({ key: t.key, label: t.label, summary: t.summary })),
    curricula: context.curricula.map((c) => ({ key: c.key, reference: c.reference })),
    counts: context.counts,
    exam_defaults: context.examDefaults,
    assessment: context.assessment,
    notes: context.notes,
  };
  const preview: PreviewBlock = {
    kind: "analysis",
    title: `${context.organization.name} — workspace context`,
    sections: [
      {
        heading: "Structure",
        rows: [
          { label: "Plan", value: `${context.plan.name} (exams limit ${context.plan.maxExams === -1 ? "unlimited" : context.plan.maxExams})` },
          { label: "Classes", value: context.classes.length ? context.classes.map((c) => c.name).join(", ") : "none configured" },
          { label: "Subjects", value: context.subjects.length ? context.subjects.map((s) => s.name).join(", ") : "none configured" },
        ],
      },
      {
        heading: "Content",
        rows: [
          { label: "Questions", value: String(context.counts.questions) },
          { label: "Papers", value: `${context.counts.quizzes} (${context.counts.publishedQuizzes} published)` },
          { label: "Examinations", value: String(context.counts.exams) },
        ],
      },
      ...(context.notes.length ? [{ heading: "Caveats", bullets: context.notes }] : []),
    ],
  };
  return {
    ok: true,
    data,
    summary: `Read the live workspace context for ${context.organization.name}.`,
    preview,
  };
}

/* ─────────────────────────── examinations ─────────────────────────── */

async function listExaminations(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const limit = optionalNumber(args.limit, "limit", 1, 50) ?? 20;
  const status = optionalString(args.status, 20);
  let query = runtime.admin
    .from("exams")
    .select("id, title, status, duration_minutes, quiz_id, settings, created_at, starts_at, ends_at")
    .eq("organization_id", runtime.scope.organizationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (status) query = query.eq("status", status);
  if (typeof args.query === "string" && args.query.trim()) query = query.ilike("title", `%${args.query.trim()}%`);
  const { data, error } = await query;
  if (error) throw new ToolError("internal", "The examination list could not be read.");
  const rows = (data ?? []).map((row) => examSummary(row as Record<string, unknown>));
  return {
    ok: true,
    data: { examinations: rows, count: rows.length },
    summary: `Found ${rows.length} examination(s).`,
    preview: {
      kind: "analysis",
      title: "Examinations",
      sections: rows.length
        ? [{ heading: "Results", rows: rows.map((r) => ({ label: r.title, value: `${r.status} · ${r.duration_minutes} min · ${r.id}` })) }]
        : [{ heading: "Results", paragraphs: ["No examinations match."] }],
    },
  };
}

async function loadExamPaper(runtime: ToolRuntime, examId: string) {
  const exam = await requireOwned<Record<string, unknown>>(
    runtime,
    "exams",
    examId,
    "id, title, description, instructions, duration_minutes, quiz_id, settings, status, organization_id, starts_at, ends_at, created_at, access_code",
  );
  const quizId = (exam.quiz_id as string | null) ?? null;
  if (!quizId) return { exam, questions: [] as PaperQuestion[], quiz: null };
  const { data: quiz } = await runtime.admin
    .from("quizzes")
    .select("id, title, description, settings, status")
    .eq("id", quizId)
    .eq("organization_id", runtime.scope.organizationId)
    .maybeSingle();
  const { data: rows, error } = await runtime.admin
    .from("quiz_questions")
    .select("position, points, questions(id, type, prompt, points, difficulty, topic, subtopic, config, explanation)")
    .eq("quiz_id", quizId)
    .order("position");
  if (error) throw new ToolError("internal", "The examination paper could not be read.");
  const questions = (rows ?? []).map((row) => {
    const q = (row as unknown as { questions: Record<string, unknown> }).questions ?? {};
    const section = ((q.config as Record<string, unknown> | null)?.paper_section as string | undefined) ?? null;
    return {
      id: q.id as string,
      position: Number((row as { position: number }).position),
      points: Number((row as { points: number | null }).points ?? (q.points as number) ?? 0),
      type: (q.type as string) ?? "unknown",
      prompt: (q.prompt as string) ?? "",
      difficulty: (q.difficulty as string) ?? null,
      topic: (q.topic as string) ?? null,
      subtopic: (q.subtopic as string) ?? null,
      section,
    } satisfies PaperQuestion;
  });
  return { exam, questions, quiz: quiz ?? null };
}

interface PaperQuestion {
  id: string;
  position: number;
  points: number;
  type: string;
  prompt: string;
  difficulty: string | null;
  topic: string | null;
  subtopic: string | null;
  section: string | null;
}

async function getExamination(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const examId = requireUuid(args.examination_id, "examination_id");
  const { exam, questions, quiz } = await loadExamPaper(runtime, examId);
  const settings = (exam.settings as Record<string, unknown> | null) ?? {};
  const sections = Array.isArray(settings.sections) ? settings.sections : [];
  const totalMarks = questions.reduce((sum, q) => sum + q.points, 0);
  const data = {
    ...examSummary(exam, { marks: totalMarks }),
    instructions: (exam.instructions as string | null) ?? null,
    paper: quiz ? { id: quiz.id as string, title: quiz.title as string, status: quiz.status as string } : null,
    sections,
    questions,
    totals: { questions: questions.length, marks: totalMarks },
  };
  return {
    ok: true,
    data,
    summary: `Read "${exam.title as string}" — ${questions.length} questions, ${totalMarks} marks.`,
    preview: {
      kind: "exam",
      title: exam.title as string,
      sections: [
        {
          heading: "Examination",
          rows: [
            { label: "Status", value: String(exam.status) },
            { label: "Duration", value: `${exam.duration_minutes} minutes` },
            { label: "Paper", value: quiz ? `${quiz.title as string} (${quiz.status as string})` : "no paper attached" },
            { label: "Total marks", value: String(totalMarks) },
          ],
        },
        ...(questions.length
          ? [{
              heading: "Questions",
              rows: questions.slice(0, 40).map((q) => ({
                label: `${q.position + 1}. ${truncate(q.prompt.replace(/\s+/g, " "), 110)}`,
                value: `${q.points} mark(s) · ${q.type}${q.section ? ` · §${q.section}` : ""}`,
              })),
            }]
          : []),
      ],
    },
  };
}

/** Builds a PlanSpec from either an instruction or explicit parameters. */
export function specFromRequest(args: Record<string, unknown>, context: AiOrganizationContext): PlanSpec {
  const instruction = optionalString(args.instruction, 4000) ?? "";
  const gradeLabel = optionalString(args.grade_label, 80) ?? inferGradeLabel(instruction, context);
  const gradeOrder = gradeOrderFromLabel(gradeLabel);
  const duration = optionalNumber(args.duration_minutes, "duration_minutes", 1, 1440)
    ?? inferDuration(instruction)
    ?? context.examDefaults.durationMinutes;
  const questionCount = optionalNumber(args.question_count, "question_count", 2, 60) ?? inferQuestionCount(instruction) ?? 20;
  const totalMarks = optionalNumber(args.total_marks, "total_marks", 1, 2000) ?? inferTotalMarks(instruction);
  const subject = optionalString(args.subject, 120) ?? inferSubject(instruction, context);
  const curriculum = optionalString(args.curriculum, 20) ?? inferCurriculum(instruction, context);
  const explicitTopics = Array.isArray(args.topics)
    ? args.topics.filter((t): t is string => typeof t === "string")
    : [];
  const topics = (explicitTopics.length ? explicitTopics : resolveTopics(instruction, gradeOrder)) as TopicKey[];
  const mix = args.difficulty_mix && typeof args.difficulty_mix === "object"
    ? normaliseMix(args.difficulty_mix as Record<string, unknown>)
    : inferDifficultyMix(instruction);
  const title = optionalString(args.title, 160) ?? inferTitle(instruction, { gradeLabel, subject, topics });
  const sections = Array.isArray(args.sections)
    ? (args.sections as Record<string, unknown>[])
        .filter((s) => typeof s?.id === "string" && typeof s?.title === "string")
        .slice(0, 12)
        .map((s) => ({
          id: String(s.id).slice(0, 8),
          title: String(s.title).slice(0, 200),
          instructions: optionalString(s.instructions, 1000),
          share: Number.isFinite(Number(s.share)) ? Math.max(0.01, Math.min(1, Number(s.share))) : 1 / (args.sections as unknown[]).length,
        }))
    : inferSections(instruction);
  const seed = optionalString(args.seed, 120) ?? `${title}|${gradeLabel ?? ""}|${questionCount}|${duration}`;

  return {
    title,
    description: instruction ? `Generated from the instruction: ${truncate(instruction, 900)}` : undefined,
    instructions:
      `Answer all questions. Show your working clearly. The total mark for this paper is ${totalMarks ?? "shown at the end"}. ` +
      `Duration: ${duration} minutes.`,
    durationMinutes: duration,
    gradeLabel,
    gradeOrder,
    subject,
    curriculum,
    // The raw instruction is the brief. It is truncated only to keep the prompt
    // bounded, never summarised — a summary would drop the exact notions the
    // teacher asked for.
    teacherBrief: instruction ? truncate(instruction, 4000) : undefined,
    topics: topics.length ? topics : undefined as unknown as TopicKey[],
    questionCount,
    totalMarks,
    difficultyMix: mix,
    sections,
    passMarkPercent: optionalNumber(args.pass_mark_percent, "pass_mark_percent", 0, 100) ?? context.assessment.defaultPassPercent,
    seed,
  };
}

/**
 * Builds a plan, turning a constraint conflict into an actionable refusal.
 *
 * "A 20-mark paper of 60 questions" is a request no generator can satisfy while
 * keeping every question worth at least half a mark. Surfacing that as an
 * internal error would look like a crash; the caller is told what to change.
 */
function buildPlan(spec: Parameters<typeof buildExamPlan>[0]) {
  try {
    return buildExamPlan(spec);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/cannot hold .* questions at the minimum/i.test(message)) {
      throw new ToolError("invalid_arguments", message, "Nothing was created.");
    }
    throw error;
  }
}

function normaliseMix(raw: Record<string, unknown>): { easy: number; medium: number; hard: number } {
  const easy = Math.max(0, Number(raw.easy) || 0);
  const medium = Math.max(0, Number(raw.medium) || 0);
  const hard = Math.max(0, Number(raw.hard) || 0);
  const sum = easy + medium + hard;
  if (sum <= 0) return { easy: 0.35, medium: 0.4, hard: 0.25 };
  return { easy: easy / sum, medium: medium / sum, hard: hard / sum };
}

function inferGradeLabel(instruction: string, context: AiOrganizationContext): string {
  const explicit = /(myp\s*[1-5]|grade\s*\d{1,2}|year\s*\d{1,2}|cm2|cm1|6e|5e|4e|3e|seconde|premiere|terminale)/i.exec(instruction);
  if (explicit) return explicit[0].replace(/\b([a-z])/, (m) => m.toUpperCase());
  // Fall back to the organization's own class names, which is the only real
  // evidence of its level structure.
  const known = context.classes.find((c) => {
    const words = c.name.toLowerCase().split(/[\s—-]+/).filter((w) => w.length > 2);
    return words.some((w) => instruction.toLowerCase().includes(w));
  });
  return known?.name ?? "Grade 9";
}

function inferDuration(instruction: string): number | undefined {
  const m = /(\d{1,4})\s*(?:minutes?|mins?|min\b)/i.exec(instruction);
  if (m) return Number(m[1]);
  const h = /(\d(?:\.\d)?)\s*(?:hours?|hrs?\b)/i.exec(instruction);
  if (h) return Math.round(Number(h[1]) * 60);
  return undefined;
}

function inferQuestionCount(instruction: string): number | undefined {
  const m = /(\d{1,3})\s*(?:questions?|items?|problems?)/i.exec(instruction);
  return m ? Number(m[1]) : undefined;
}

function inferTotalMarks(instruction: string): number | undefined {
  const m = /(\d{1,4})\s*(?:marks?|points?|pts?\b)/i.exec(instruction);
  return m ? Number(m[1]) : undefined;
}

function inferSubject(instruction: string, context: AiOrganizationContext): string {
  const lower = instruction.toLowerCase();
  const known = context.subjects.find((s) => lower.includes(s.name.toLowerCase()));
  if (known) return known.name;
  for (const subject of ["mathematics", "maths", "math", "physics", "chemistry", "biology", "science", "english", "history", "geography", "french"]) {
    if (lower.includes(subject)) return subject === "maths" || subject === "math" ? "Mathematics" : subject.charAt(0).toUpperCase() + subject.slice(1);
  }
  return "Mathematics";
}

function inferCurriculum(instruction: string, context: AiOrganizationContext): string {
  const lower = instruction.toLowerCase();
  if (lower.includes("myp") || lower.includes("ib ")) return "myp";
  if (lower.includes("ap ") || lower.includes("advanced placement")) return "ap";
  if (lower.includes("francophone") || lower.includes("bénin") || lower.includes("benin")) return "beninese";
  const moduleEnabledMath = context.questionTypes.some((t) => t.value === "assess_parts");
  return moduleEnabledMath ? "myp" : "english";
}

function inferTitle(instruction: string, parts: { gradeLabel: string; subject: string; topics: TopicKey[] }): string {
  const topicPart = parts.topics.length ? parts.topics.slice(0, 4).map(topicLabel).join(", ") : "Mathematics";
  const year = new Date().getFullYear();
  return `${parts.gradeLabel} ${parts.subject} Examination — ${topicPart} (${year})`.slice(0, 160);
}

function inferSections(instruction: string): PlanSpec["sections"] {
  const m = /(\d)\s*sections?/i.exec(instruction);
  const count = m ? Math.max(1, Math.min(6, Number(m[1]))) : 2;
  if (count === 1) return [{ id: "A", title: "All questions", share: 1 }];
  if (count === 2) {
    return [
      { id: "A", title: "Section A — Short answer and multiple choice", share: 0.65 },
      { id: "B", title: "Section B — Structured questions", share: 0.35 },
    ];
  }
  return Array.from({ length: count }, (_, i) => ({
    id: String.fromCharCode(65 + i),
    title: `Section ${String.fromCharCode(65 + i)}`,
    share: 1 / count,
  }));
}

/** Renders a plan into the reviewable preview block shown before saving. */
export function planPreview(plan: ProposedExam, report: ValidationReport, sources: { ref: string; topic: TopicKey | null; family: string }[]): PreviewBlock {
  const familyFor = new Map(sources.map((s) => [s.ref, s.family]));
  return {
    kind: "exam",
    title: plan.title,
    sections: [
      {
        heading: "Blueprint",
        rows: [
          { label: "Level", value: plan.gradeLabel ?? "not specified" },
          { label: "Subject", value: plan.subject ?? "not specified" },
          { label: "Duration", value: `${plan.durationMinutes} minutes` },
          { label: "Questions", value: String(report.totals.questions) },
          { label: "Total marks", value: String(report.totals.marks) },
          { label: "Pass mark", value: `${plan.passMarkPercent ?? 50}%` },
          { label: "Sections", value: report.totals.bySection.map((s) => `${s.title} (${s.questions} q · ${s.marks} marks)`).join(" · ") },
          { label: "Difficulty", value: Object.entries(report.totals.byDifficulty).map(([k, v]) => `${k}: ${v}`).join(", ") },
          { label: "Question types", value: Object.entries(report.totals.byType).map(([k, v]) => `${k}: ${v}`).join(", ") },
        ],
      },
      {
        heading: "Questions",
        rows: plan.questions.map((q, index) => ({
          label: `${index + 1}. ${truncate(q.prompt.replace(/\s+/g, " "), 130)}`,
          value: `${q.points} mark(s) · ${q.type} · ${q.difficulty}${familyFor.get(q.ref) ? ` · ${familyFor.get(q.ref)}` : ""}`,
        })),
      },
      {
        heading: "Checks",
        // A preview is shown for a paper that PASSED (or one that was refused,
        // where the errors are the point). Listing warnings as a wall of red
        // text under a successful creation is what made a good result look
        // broken, so a clean paper says so in one line.
        bullets: report.ok
          ? [
              report.warnings.length
                ? `Structural checks passed with ${report.warnings.length} note(s):`
                : "Structural checks passed: title, duration, sections, marks, answer keys and part totals all agree.",
              ...report.warnings.slice(0, 5).map((w) => w.message),
              VALIDATION_HONESTY_NOTE,
            ]
          : [
              `${report.errors.length} blocking error(s) — nothing is saved until these are fixed:`,
              ...report.errors.slice(0, 8).map((e) => e.message),
              VALIDATION_HONESTY_NOTE,
            ],
      },
    ],
  };
}

/** "From the attached file" with no file in the conversation: say so, create nothing. */
function noMaterialError(what: "examination" | "quiz"): ToolError {
  return new ToolError(
    "invalid_arguments",
    `No file is attached to this conversation, so the ${what} cannot be written from one. Nothing was created.`,
    "Attach the document or photo (PDF, DOCX, XLSX, PPTX, image) and ask again.",
  );
}

async function createExamination(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const context = await loadOrganizationContext(runtime.supabase, { profile: { platform_role: "user" } }, runtime.scope.organizationId);
  const spec = specFromRequest(args, context);
  const source = (optionalString(args.source, 10) ?? "auto") as "auto" | "model" | "template";
  // A paper requested FROM attached files is written from them. Catalogue
  // topics guessed from the instruction would pull the author away from the
  // material, so only topics the caller named explicitly are kept.
  const material = source !== "template" ? materialForCall(runtime.sourceMaterial, args.from_attachments) : undefined;
  if (args.from_attachments === true && !material) throw noMaterialError("examination");
  if (material) {
    spec.sourceMaterial = material;
    if (!Array.isArray(args.topics)) spec.topics = [];
  }

  let plan: ProposedExam;
  let sources: { ref: string; topic: TopicKey | null; family: string }[] = [];
  let authoredBy: "template" | "model" = "template";
  let modelNote: string | undefined;

  // The model is used only when it is actually configured. Otherwise the
  // deterministic generator authors the paper and the response says so.
  if (source !== "template") {
    try {
      const drafted = await modelExamPlan(spec, context, {
        env: runtime.env,
        preferred: { provider: runtime.settings.preferredProvider, model: runtime.settings.preferredModel },
        transport: runtime.modelTransport,
      });
      // The teacher's explicit title is the record's name — the one they will
      // use to find, publish or share it ("publie l'examen « Bilan T1 »").
      // The author may only fill the title in when none was given.
      const explicitTitle = optionalString(args.title, 160);
      plan = explicitTitle ? { ...drafted.plan, title: explicitTitle } : drafted.plan;
      authoredBy = "model";
      modelNote = material
        ? `Questions authored from the attached file(s) (${sourceMaterialNames(material)}) by ${drafted.provider}/${drafted.model}; every answer was re-checked against the platform scorer.`
        : `Questions authored by ${drafted.provider}/${drafted.model}; every answer was re-checked against the platform scorer.`;
    } catch (error) {
      if (material) {
        // The deterministic generator cannot read a file. Handing back a
        // generic paper for "an examination from this chapter" would be a
        // confident answer that ignored the material — refuse instead.
        const reason =
          error instanceof CoreModelError || error instanceof ToolError
            ? error.message
            : "the model did not return a usable paper";
        throw new ToolError(
          "unconfigured",
          `The examination could not be written from the attached material (${sourceMaterialNames(material)}): ${reason}. Nothing was created — EVALORA's built-in generator cannot read a file, so it was not used in its place.`,
          "Retry in a moment, or attach a shorter excerpt of the material.",
        );
      }
      if (source === "model") {
        const reason =
          error instanceof CoreModelError
            ? error.message
            : error instanceof ToolError
              ? error.message
              : "The model did not return a usable paper.";
        throw new ToolError("unconfigured", `The model could not author this examination: ${reason}`, "Switch source to \"template\" to use EVALORA's deterministic generator instead.");
      }
      // `auto`: fall back honestly and say which engine produced the paper.
      //
      // The deterministic families are Mathematics only. Silently handing a
      // History teacher a maths paper because no model credential is configured
      // would be a worse failure than refusing: the paper is saved into the
      // bank, gets a title saying History, and every question is wrong. So for a
      // non-mathematical subject the fallback refuses and names the fix.
      const { resolveDiscipline: resolveRequestedDiscipline } = await import("./disciplines");
      if (resolveRequestedDiscipline(spec.subject).key !== "mathematics") {
        const reason =
          error instanceof CoreModelError
            ? error.message
            : error instanceof Error
              ? error.message
              : "unknown reason";
        throw new ToolError(
          "unconfigured",
          `This is a ${resolveRequestedDiscipline(spec.subject).label} paper. EVALORA's deterministic generator only authors Mathematics, so it cannot produce this paper, and no model credential is available (${reason}). Nothing was created.`,
          "Configure a model credential to generate non-mathematics papers, or request a Mathematics paper.",
        );
      }
      const built = buildPlan(spec);
      plan = built.plan;
      sources = built.sources;
      modelNote =
        error instanceof CoreModelError && error.code === "unconfigured"
          ? "No model credential is configured, so EVALORA's deterministic generator authored this paper (answers are computed, not generated)."
          : `The model was unavailable (${error instanceof Error ? error.message : "unknown reason"}), so EVALORA's deterministic generator authored this paper.`;
    }
  } else {
    const built = buildPlan(spec);
    plan = built.plan;
    sources = built.sources;
  }

  // A generator that produced nothing must never be reported as success. If a
  // requested topic yielded no questions the paper falls back to grade-appropriate
  // material rather than a silent empty examination.
  if (!plan.questions.length) {
    const rebuilt = buildPlan({ ...spec, topics: undefined, seed: `${spec.seed}|fallback` });
    if (rebuilt.plan.questions.length) {
      plan = rebuilt.plan;
      sources = rebuilt.sources;
      modelNote = [modelNote, "The requested topic produced no items, so grade-appropriate topics were used instead."]
        .filter(Boolean)
        .join(" ");
    }
  }
  if (!plan.questions.length) {
    throw new ToolError(
      "internal",
      "The generator produced no questions for this request, so nothing was saved.",
      "Try naming a supported topic, or ask for a grade-appropriate paper instead.",
    );
  }

  const report = validateProposedExam(plan);
  if (!report.ok) {
    return {
      ok: false,
      error: {
        code: "invalid_arguments",
        message: `The paper did not pass validation, so nothing was saved: ${report.errors
          .map((e) => e.message)
          .join(" ")}`,
      },
      data: { errors: report.errors, warnings: report.warnings, totals: report.totals },
      summary: "The generated paper did not pass structural validation, so nothing was saved.",
      preview: planPreview(plan, report, sources),
    };
  }

  // The acting human's session is rebuilt from their verified membership:
  // the authoring services need a SessionContext, and an agent must never
  // supply one of its own.
  const { sessionContextForUser } = await import("../auth");
  const { getEntitlementFor } = await import("../entitlements");
  const { getCapabilities } = await import("../capabilities");
  const session = await sessionContextForUser(runtime.admin, runtime.actor.userId, runtime.scope.organizationId);
  if (!session) throw new ToolError("permission_denied", "The acting user is not an active member of this organization.");
  const entitlement = await getEntitlementFor(runtime.supabase, session, runtime.scope.organizationId);
  const { capabilities } = await getCapabilities(runtime.supabase, session, runtime.scope.organizationId);

  let materialized;
  try {
    materialized = await materializeExam({
      plan,
      report,
      organizationId: runtime.scope.organizationId,
      userId: runtime.actor.userId,
      supabase: runtime.supabase,
      session,
      entitlement,
      capabilities: { examinations: capabilities.examinations, proctoring: capabilities.proctoring },
      passMarkPercent: plan.passMarkPercent,
      // Present only on the external-agent path: the services then ask the
      // permission question under the identity the agent already proved,
      // instead of through a browser cookie it does not have.
      authorize: runtime.authorize,
    });
  } catch (error) {
    if (error instanceof MaterializeError) {
      throw new ToolError(
        error.code === "limit" ? "conflict" : error.code === "permission" ? "permission_denied" : "internal",
        error.message,
        error.partial.length ? `Partial progress: ${error.partial.join("; ")}.` : undefined,
      );
    }
    throw error;
  }

  const data = {
    examination_id: materialized.examId,
    quiz_id: materialized.quizId,
    question_ids: materialized.questionIds,
    access_code: materialized.accessCode,
    status: "draft",
    title: plan.title,
    totals: report.totals,
    authored_by: authoredBy,
    validated: true,
    honesty: VALIDATION_HONESTY_NOTE,
    ...(material ? { source_files: sourceMaterialNames(material) } : {}),
  };
  return {
    ok: true,
    data,
    summary:
      `Created draft examination "${plan.title}" — ${report.totals.questions} questions, ${report.totals.marks} marks, ` +
      `${plan.sections.length} section(s)${material ? `, written from ${sourceMaterialNames(material)}` : ""}. It is a DRAFT: nothing is published and no candidate is assigned.`,
    preview: planPreview(plan, report, sources),
    links: [{ label: "Open the draft examination", href: materialized.href }],
    ...(modelNote ? { warnings: [modelNote] } : {}),
  } as ToolResult & { warnings?: string[] };
}

async function validateExamination(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const reference = optionalString(args.reference, 400);
  const examId = args.examination_id !== undefined
    ? requireUuid(args.examination_id, "examination_id")
    : reference
      ? await resolveExaminationReference(runtime, reference)
      : (() => { throw new ToolError("invalid_arguments", "Which examination? Give an id or describe it."); })();
  const { exam, questions } = await loadExamPaper(runtime, examId);
  const proposed = await proposedFromStored(runtime, questions);
  const report = validateProposedExam({
    title: String(exam.title),
    durationMinutes: Number(exam.duration_minutes ?? 60),
    sections: sectionsFromStored(exam, questions),
    questions: proposed,
  });
  return {
    ok: true,
    data: { examination_id: examId, report },
    summary: `Validated "${exam.title as string}": ${report.errors.length} error(s), ${report.warnings.length} warning(s).`,
    preview: {
      kind: "analysis",
      title: `Validation — ${exam.title as string}`,
      sections: [
        {
          heading: "Totals",
          rows: [
            { label: "Questions", value: String(report.totals.questions) },
            { label: "Marks", value: String(report.totals.marks) },
            { label: "Sections", value: report.totals.bySection.map((s) => `${s.title}: ${s.questions} q / ${s.marks} marks`).join(" · ") || "none" },
          ],
        },
        {
          heading: "Findings",
          bullets: [
            ...(report.errors.length ? report.errors.map((e) => `Error: ${e.message}`) : ["No blocking errors."]),
            ...(report.warnings.length ? report.warnings.map((w) => `Warning: ${w.message}`) : []),
            VALIDATION_HONESTY_NOTE,
          ],
        },
      ],
    },
  };
}

/**
 * Reads a stored paper back into the validator's shape, including keys, because
 * validation must be able to run the real scorer. The result is never returned
 * to a client: only the report is.
 */
async function proposedFromStored(runtime: ToolRuntime, questions: PaperQuestion[]): Promise<ProposedQuestion[]> {
  const ids = questions.map((q) => q.id);
  if (!ids.length) return [];
  const { data: full } = await runtime.admin
    .from("questions")
    .select("id, type, prompt, points, difficulty, topic, subtopic, config, question_options(label, is_correct, position)")
    .in("id", ids);
  const byId = new Map((full ?? []).map((row) => [(row as { id: string }).id, row as Record<string, unknown>]));
  return questions.map((q) => {
    const row = byId.get(q.id) ?? {};
    const config = ((row.config as Record<string, unknown> | null) ?? {}) as Record<string, unknown>;
    const options = ((row.question_options as { label: string; is_correct: boolean; position: number }[] | undefined) ?? [])
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((o) => ({ label: o.label, is_correct: Boolean(o.is_correct) }));
    return {
      ref: q.id,
      type: (row.type as ProposedQuestion["type"]) ?? (q.type as ProposedQuestion["type"]),
      prompt: (row.prompt as string) ?? q.prompt,
      points: q.points,
      difficulty: ((row.difficulty as ProposedQuestion["difficulty"]) ?? "medium"),
      topic: (row.topic as string) ?? undefined,
      subtopic: (row.subtopic as string) ?? undefined,
      explanation: (row.explanation as string) ?? undefined,
      options,
      config,
      parts: Array.isArray(config.parts) ? (config.parts as ProposedQuestion["parts"]) : undefined,
      markingCriteria: typeof config.marking_criteria === "string" ? config.marking_criteria : undefined,
    };
  });
}

function sectionsFromStored(exam: Record<string, unknown>, questions: PaperQuestion[]): ProposedSection[] {
  const settings = (exam.settings as Record<string, unknown> | null) ?? {};
  const declared = Array.isArray(settings.sections) ? (settings.sections as Record<string, unknown>[]) : [];
  if (declared.length) {
    return declared.map((section) => {
      const id = String(section.id ?? "A");
      return {
        id,
        title: String(section.title ?? `Section ${id}`),
        instructions: typeof section.instructions === "string" ? section.instructions : undefined,
        refs: questions.filter((q) => q.section === id).map((q) => q.id),
      };
    });
  }
  return [{ id: "A", title: "All questions", refs: questions.map((q) => q.id) }];
}

async function updateExamination(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const reference = optionalString(args.reference, 400);
  const examId = args.examination_id !== undefined
    ? requireUuid(args.examination_id, "examination_id")
    : reference
      ? await resolveExaminationReference(runtime, reference)
      : (() => { throw new ToolError("invalid_arguments", "Which examination? Give an id or describe it."); })();
  const exam = await requireOwned<Record<string, unknown>>(runtime, "exams", examId, "id, title, status, settings, quiz_id");
  const patch: Record<string, unknown> = {};
  const changes: string[] = [];

  const title = optionalString(args.title, 160);
  if (title) {
    patch.title = title;
    changes.push("title");
  }
  const description = optionalString(args.description, 1000);
  if (description !== undefined) {
    patch.description = description;
    changes.push("description");
  }
  const instructions = optionalString(args.instructions, 4000);
  if (instructions !== undefined) {
    patch.instructions = instructions;
    changes.push("instructions");
  }
  const duration = optionalNumber(args.duration_minutes, "duration_minutes", 1, 1440);
  if (duration !== undefined) {
    patch.duration_minutes = duration;
    changes.push("duration");
  }
  const starts = optionalString(args.starts_at, 40);
  const ends = optionalString(args.ends_at, 40);
  if (starts) {
    const d = new Date(starts);
    if (!Number.isFinite(d.getTime())) throw new ToolError("invalid_arguments", "\"starts_at\" is not a valid timestamp.");
    patch.starts_at = d.toISOString();
    changes.push("start");
  }
  if (ends) {
    const d = new Date(ends);
    if (!Number.isFinite(d.getTime())) throw new ToolError("invalid_arguments", "\"ends_at\" is not a valid timestamp.");
    patch.ends_at = d.toISOString();
    changes.push("end");
  }
  const passMark = optionalNumber(args.pass_mark_percent, "pass_mark_percent", 0, 100);
  const settings = { ...((exam.settings as Record<string, unknown> | null) ?? {}) };
  if (passMark !== undefined) {
    settings.pass_mark_percent = passMark;
    changes.push("pass mark");
  }
  if (!changes.length) throw new ToolError("invalid_arguments", "No change was requested.");
  if (passMark !== undefined) patch.settings = settings;

  const { error } = await runtime.supabase
    .from("exams")
    .update(patch)
    .eq("id", examId)
    .eq("organization_id", runtime.scope.organizationId);
  if (error) throw new ToolError("internal", `The examination could not be updated: ${error.message}`);

  return {
    ok: true,
    data: { examination_id: examId, changed: changes },
    summary: `Updated ${changes.join(", ")} on "${(title ?? exam.title) as string}". Question content was not touched.`,
    links: [{ label: "Open the examination", href: `/dashboard/exams/${examId}` }],
  };
}

async function duplicateExamination(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const examId = requireUuid(args.examination_id, "examination_id");
  const exam = await requireOwned<Record<string, unknown>>(runtime, "exams", examId, "id, title, quiz_id, status");
  const quizId = (exam.quiz_id as string | null) ?? null;
  if (!quizId) throw new ToolError("conflict", "That examination has no paper to copy.");

  const newTitle = (optionalString(args.title, 160) ?? `${exam.title as string} (AI revision)`).slice(0, 160);
  const { data: source, error: readError } = await runtime.admin
    .from("quizzes")
    .select("description")
    .eq("id", quizId)
    .eq("organization_id", runtime.scope.organizationId)
    .maybeSingle();
  if (readError || !source) throw new ToolError("not_found", "The examination's paper could not be read.");

  const { data: rows } = await runtime.admin
    .from("quiz_questions")
    .select("question_id, position")
    .eq("quiz_id", quizId)
    .order("position");
  const questionIds = (rows ?? []).map((r) => (r as { question_id: string }).question_id);
  if (!questionIds.length) throw new ToolError("conflict", "That examination's paper has no questions to copy.");

  // A duplicate is a NEW paper through the SAME authoring service, so plan
  // limits, tenant scoping and the lock guard all apply. The original rows are
  // never modified, so an attempt in progress keeps exactly its paper.
  const { sessionContextForUser } = await import("../auth");
  const { savePaperForActor } = await import("../services/paperAuthoring");
  const session = await sessionContextForUser(runtime.admin, runtime.actor.userId, runtime.scope.organizationId);
  if (!session) throw new ToolError("permission_denied", "The acting user is not an active member of this organization.");
  const copy = await savePaperForActor(
    {
      title: newTitle,
      description: (source.description as string | null) ?? "",
      status: "draft",
      randomize_questions: false,
      randomize_options: false,
      time_per_question_seconds: 60,
      question_ids: questionIds,
    },
    { ctx: session, organizationId: runtime.scope.organizationId, supabase: runtime.supabase },
  );
  if ("error" in copy) throw new ToolError("internal", `The copy could not be created: ${copy.error}`);

  return {
    ok: true,
    data: { quiz_id: copy.id, source_quiz_id: quizId, source_examination_id: examId, question_ids: questionIds },
    summary:
      `Copied "${exam.title as string}" into a new draft paper "${newTitle}" (id ${copy.id}, ${questionIds.length} questions). ` +
      "The original examination and its attempts are untouched; publish the copy when it is ready.",
    links: [{ label: "Open the copied paper", href: `/dashboard/paper-builder/${copy.id}` }],
  };
}

async function publishExamination(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  // The engine binds a reference to an id before the approval is recorded
  // (bindExaminationReference); this fallback serves direct handler calls.
  const reference = optionalString(args.reference, 400);
  const examId = args.examination_id !== undefined
    ? requireUuid(args.examination_id, "examination_id")
    : reference
      ? await resolveExaminationReference(runtime, reference)
      : (() => { throw new ToolError("invalid_arguments", "Which examination? Give an id or describe it."); })();
  const status = String(args.status ?? "");
  if (!["scheduled", "open"].includes(status)) throw new ToolError("invalid_arguments", "\"status\" must be \"scheduled\" or \"open\".");
  if (args.confirm !== true) throw new ToolError("invalid_arguments", "\"confirm\" must be true to publish an examination.");
  const exam = await requireOwned<Record<string, unknown>>(runtime, "exams", examId, "id, title, status, quiz_id");
  if (exam.status !== "draft" && exam.status !== "scheduled") {
    throw new ToolError("conflict", `Only a draft or scheduled examination can be published; this one is ${exam.status}.`);
  }
  // A paper with no questions cannot be sat. Refuse before changing status.
  const { count } = await runtime.admin
    .from("quiz_questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", (exam.quiz_id as string) ?? "");
  if (!count) throw new ToolError("conflict", "The examination's paper has no questions, so it cannot be published.");

  const { data, error } = await runtime.supabase
    .from("exams")
    .update({ status })
    .eq("id", examId)
    .eq("organization_id", runtime.scope.organizationId)
    .select("id, status")
    .maybeSingle();
  if (error || !data) throw new ToolError("internal", "The examination status could not be changed; nothing was published.");

  return {
    ok: true,
    data: { examination_id: examId, status: data.status },
    summary: `"${exam.title as string}" is now ${data.status}. Candidates reach it through its access link.`,
    links: [{ label: "Open the examination", href: `/dashboard/exams/${examId}` }],
  };
}

async function compareExaminations(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const leftId = requireUuid(args.left_id, "left_id");
  const rightId = requireUuid(args.right_id, "right_id");
  const [left, right] = await Promise.all([loadExamPaper(runtime, leftId), loadExamPaper(runtime, rightId)]);
  const fingerprint = (qs: PaperQuestion[]) => new Set(qs.map((q) => q.prompt.toLowerCase().replace(/\s+/g, " ").trim()));
  const leftSet = fingerprint(left.questions);
  const rightSet = fingerprint(right.questions);
  const onlyLeft = left.questions.filter((q) => !rightSet.has(q.prompt.toLowerCase().replace(/\s+/g, " ").trim()));
  const onlyRight = right.questions.filter((q) => !leftSet.has(q.prompt.toLowerCase().replace(/\s+/g, " ").trim()));
  const totals = (qs: PaperQuestion[]) => ({
    questions: qs.length,
    marks: qs.reduce((s, q) => s + q.points, 0),
    byDifficulty: countBy(qs, (q) => q.difficulty ?? "unset"),
    byTopic: countBy(qs, (q) => q.topic ?? "untagged"),
  });
  return {
    ok: true,
    data: {
      left: { id: leftId, title: left.exam.title, ...totals(left.questions) },
      right: { id: rightId, title: right.exam.title, ...totals(right.questions) },
      only_in_left: onlyLeft.map((q) => truncate(q.prompt, 160)),
      only_in_right: onlyRight.map((q) => truncate(q.prompt, 160)),
    },
    summary: `Compared "${left.exam.title as string}" with "${right.exam.title as string}": ${onlyLeft.length} question(s) only in the first, ${onlyRight.length} only in the second.`,
    preview: {
      kind: "diff",
      title: "Version comparison",
      sections: [
        {
          heading: "Totals",
          rows: [
            { label: String(left.exam.title), value: `${left.questions.length} questions · ${totals(left.questions).marks} marks` },
            { label: String(right.exam.title), value: `${right.questions.length} questions · ${totals(right.questions).marks} marks` },
          ],
        },
        { heading: "Only in the first version", bullets: onlyLeft.slice(0, 20).map((q) => truncate(q.prompt, 140)) },
        { heading: "Only in the second version", bullets: onlyRight.slice(0, 20).map((q) => truncate(q.prompt, 140)) },
      ],
    },
  };
}

function countBy<T>(items: T[], key: (item: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of items) out[key(item)] = (out[key(item)] ?? 0) + 1;
  return out;
}

/* ─────────────────────────── questions ─────────────────────────── */

async function getQuestionBank(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const limit = optionalNumber(args.limit, "limit", 1, 50) ?? 20;
  let query = runtime.admin
    .from("questions")
    .select("id, type, prompt, points, difficulty, topic, status, created_at")
    .eq("organization_id", runtime.scope.organizationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  const type = optionalString(args.type, 40);
  if (type) query = query.eq("type", type);
  const difficulty = optionalString(args.difficulty, 20);
  if (difficulty) query = query.eq("difficulty", difficulty);
  const status = optionalString(args.status, 20);
  if (status) query = query.eq("status", status);
  if (typeof args.query === "string" && args.query.trim()) query = query.ilike("prompt", `%${args.query.trim()}%`);
  const { data, error } = await query;
  if (error) throw new ToolError("internal", "The question bank could not be read.");
  const rows = (data ?? []).map((q) => ({
    id: q.id as string,
    type: q.type as string,
    prompt: truncate((q.prompt as string) ?? "", 200),
    points: Number(q.points ?? 0),
    difficulty: q.difficulty as string,
    topic: (q.topic as string | null) ?? null,
    status: q.status as string,
  }));
  return {
    ok: true,
    data: { questions: rows, count: rows.length },
    summary: `Found ${rows.length} question(s).`,
    preview: {
      kind: "questions",
      title: "Question bank",
      sections: rows.length
        ? [{ heading: "Questions", rows: rows.map((q) => ({ label: truncate(q.prompt.replace(/\s+/g, " "), 120), value: `${q.points} mark(s) · ${q.type} · ${q.status}` })) }]
        : [{ heading: "Questions", paragraphs: ["No question matches."] }],
    },
  };
}

async function createQuestion(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const allowed = ["single_choice", "multiple_select", "true_false", "short_answer", "numeric", "open_ended", "assess_parts"];
  const type = String(args.type ?? "");
  if (!allowed.includes(type)) throw new ToolError("invalid_arguments", `"type" must be one of ${allowed.join(", ")}.`);
  const prompt = boundedString(args.prompt, "prompt", 8000);
  const points = finiteNumber(args.points, "points", 0, 1000);
  const difficulty = String(args.difficulty ?? "medium");
  if (!["easy", "medium", "hard", "competition"].includes(difficulty)) {
    throw new ToolError("invalid_arguments", "\"difficulty\" must be easy, medium, hard or competition.");
  }
  const options = Array.isArray(args.options)
    ? (args.options as { label?: unknown; is_correct?: unknown }[])
        .filter((o) => typeof o?.label === "string" && o.label.trim())
        .slice(0, 12)
        .map((o) => ({ label: String(o.label).slice(0, 2000), is_correct: o.is_correct === true }))
    : [];
  const config: Record<string, unknown> = {};
  if (type === "numeric") {
    if (!Number.isFinite(Number(args.numeric_answer))) throw new ToolError("invalid_arguments", "A numeric question needs \"numeric_answer\".");
    config.numeric_answer = Number(args.numeric_answer);
    config.tolerance = optionalNumber(args.tolerance, "tolerance", 0, 1000) ?? 0;
  }
  if (type === "open_ended") {
    const criteria = boundedString(args.marking_criteria, "marking_criteria", 4000);
    config.marking_criteria = criteria;
  }
  if (type === "assess_parts" && Array.isArray(args.parts)) {
    config.parts = (args.parts as Record<string, unknown>[]).slice(0, 12);
  }

  const proposed: ProposedQuestion = {
    ref: "q1",
    type: type as ProposedQuestion["type"],
    prompt,
    points,
    difficulty: difficulty as ProposedQuestion["difficulty"],
    topic: optionalString(args.topic, 120),
    explanation: optionalString(args.explanation, 4000),
    options,
    config,
    parts: config.parts as ProposedQuestion["parts"],
    markingCriteria: config.marking_criteria as string | undefined,
  };
  const report = validateProposedExam({
    title: "Single question check",
    durationMinutes: 60,
    sections: [{ id: "A", title: "All", refs: ["q1"] }],
    questions: [proposed],
  });
  if (report.errors.some((e) => e.code !== "marks_per_minute")) {
    const message = `The question was not saved: ${report.errors.map((e) => e.message).join(" ")}`;
    return {
      ok: false,
      error: { code: "invalid_arguments", message },
      data: { errors: report.errors },
      summary: message,
    };
  }

  // A question saved without a subject sits outside the subject policies, which
  // is exactly the gap a teacher restricted to one subject could exploit — or
  // fall foul of. The name is resolved within the caller's organization and
  // stored with the row; a name the school has not registered leaves it null,
  // which is the same unrestricted case as a question authored before the field
  // existed. Resolution failures are reported, never swallowed.
  const subjectName = optionalString(args.subject, 120);
  let subjectId: string | null = null;
  if (subjectName) {
    const { resolveSubjectIdByName } = await import("@/lib/subjects");
    try {
      subjectId = await resolveSubjectIdByName(runtime.admin, runtime.scope.organizationId, subjectName);
    } catch (error) {
      throw new ToolError("internal", error instanceof Error ? error.message : "The subject could not be resolved.");
    }
  }

  const { saveQuestion } = await import("@/app/dashboard/questions/actions");
  const saved = await saveQuestion({
    type: type as never,
    prompt,
    explanation: proposed.explanation,
    points,
    difficulty: proposed.difficulty,
    topic: proposed.topic,
    subject_id: subjectId,
    status: "draft",
    // A question the assistant wrote is labelled as such, so it can be reviewed
    // and filtered separately from a teacher's own work.
    creation_method: "ai_generated",
    config,
    options,
  });
  if (!("ok" in saved) || !saved.ok || !saved.id) {
    throw new ToolError("internal", ("error" in saved && saved.error) || "The question could not be saved.");
  }
  return {
    ok: true,
    data: { question_id: saved.id },
    summary: `Created draft question ${saved.id} (${type}, ${points} mark(s)).`,
    links: [{ label: "Open the question", href: `/dashboard/questions/${saved.id}` }],
  };
}

async function generateQuestion(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const topic = String(args.topic ?? "");
  if (!TOPIC_CATALOG.some((t) => t.key === topic)) {
    throw new ToolError("invalid_arguments", `"topic" must be one of ${TOPIC_CATALOG.map((t) => t.key).join(", ")}.`);
  }
  const difficulty = (String(args.difficulty ?? "medium") as "easy" | "medium" | "hard");
  if (!["easy", "medium", "hard"].includes(difficulty)) {
    throw new ToolError("invalid_arguments", "\"difficulty\" must be easy, medium or hard.");
  }
  const gradeLabel = optionalString(args.grade_label, 80) ?? "Grade 9";
  const count = optionalNumber(args.count, "count", 1, 20) ?? 1;
  const seed = optionalString(args.seed, 120) ?? `${topic}|${difficulty}|${count}|${Date.now()}`;

  // Author one question per index from the same deterministic families the
  // examination generator uses, so a saved question is byte-for-byte the kind
  // of item a real paper contains — computed answers, not model guesses.
  const built = buildExamPlan({
    title: "Practice questions",
    durationMinutes: 30,
    questionCount: count,
    topics: [topic as TopicKey],
    // An explicit spread wins; otherwise the named difficulty fills the batch.
    difficultyMix:
      args.difficulty_mix && typeof args.difficulty_mix === "object"
        ? normaliseMix(args.difficulty_mix as Record<string, unknown>)
        : difficulty === "easy"
          ? { easy: 1, medium: 0, hard: 0 }
          : difficulty === "medium"
            ? { easy: 0, medium: 1, hard: 0 }
            : { easy: 0, medium: 0, hard: 1 },
    seed,
    gradeLabel,
    sections: [{ id: "qa", title: "Practice", share: 1 }],
  });

  // Every generated item passes the SAME structural review a whole paper does.
  // A malformed or unmarkable item is dropped here rather than saved, and if
  // nothing survives the caller is told why instead of receiving an empty list.
  const report = validateProposedExam(built.plan);
  const problemFor = new Map(report.errors.filter((e) => e.where).map((e) => [e.where as string, e]));
  const usable = built.plan.questions.filter((q) => !problemFor.has(q.ref));
  if (!usable.length) {
    const first = report.errors[0];
    throw new ToolError(
      "internal",
      first
        ? `The generator could not produce a valid question on "${topic}" for ${gradeLabel}: ${first.message}`
        : `No question could be generated for "${topic}" at ${gradeLabel}; try another topic.`,
    );
  }

  // Duplicate wordings are removed before saving: the bank must not fill with
  // the same item twice because a seed happened to repeat.
  const seen = new Set<string>();
  const unique = usable.filter((q) => {
    const fingerprint = promptFingerprint(q.prompt);
    if (seen.has(fingerprint)) return false;
    seen.add(fingerprint);
    return true;
  });

  if (args.save === true) {
    const saved: { id: string; prompt: string; points: number; type: string }[] = [];
    const failures: string[] = [];
    for (const question of unique) {
      try {
        const result = await createQuestion(runtime, {
          type: question.type,
          prompt: question.prompt,
          points: question.points,
          difficulty: question.difficulty,
          topic: question.topic,
          // Carries the subject through, so a question authored for a teacher is
          // filed under the subject they teach instead of landing subjectless and
          // outside the scope rules.
          subject: args.subject,
          explanation: question.explanation,
          options: question.options,
          numeric_answer: question.config?.numeric_answer,
          tolerance: question.config?.tolerance,
          parts: question.parts,
          marking_criteria: question.markingCriteria,
        });
        const id = String((result.data as Record<string, unknown> | undefined)?.question_id ?? "");
        saved.push({ id, prompt: question.prompt, points: question.points, type: question.type });
      } catch (error) {
        // One refused item must not discard items the bank already accepted.
        failures.push(
          error instanceof ToolError
            ? error.message
            : `Question "${truncate(question.prompt, 60)}" could not be saved.`,
        );
      }
    }
    if (!saved.length) {
      throw new ToolError(
        "conflict",
        failures[0] ?? "None of the generated questions could be saved to the bank.",
      );
    }
    const bankHref = "/dashboard/questions";
    return {
      ok: true,
      data: {
        saved: true,
        questions: unique,
        question_ids: saved.map((s) => s.id),
        saved_count: saved.length,
        rejected_count: unique.length - saved.length,
        seed,
      },
      summary:
        `Saved ${saved.length} ${difficulty} ${topic.replace(/_/g, " ")} question(s) to the Question Bank` +
        (failures.length ? ` (${failures.length} could not be saved).` : ".") +
        " They are available in the bank now.",
      preview: {
        kind: "questions",
        title: `${saved.length} question(s) saved to the bank`,
        sections: unique.slice(0, 6).map((question, index) => ({
          heading: `${index + 1}. ${truncate(question.prompt.replace(/\s+/g, " "), 160)}`,
          rows: [
            { label: "Type", value: `${question.type} · ${question.points} mark(s) · ${question.difficulty}` },
            {
              label: "Answer",
              value: String(
                question.options?.find((o) => o.is_correct)?.label ??
                  question.config?.numeric_answer ??
                  "see marking criteria",
              ),
            },
          ],
          paragraphs: question.explanation ? [`Worked solution: ${question.explanation}`] : undefined,
        })),
      },
      links: [{ label: "Open the Question Bank", href: bankHref }],
      ...(failures.length ? { warnings: failures.slice(0, 5) } : {}),
    } as ToolResult & { warnings?: string[] };
  }

  const question = unique[0];
  return {
    ok: true,
    data: {
      questions: unique,
      count: unique.length,
      explanation: question?.explanation,
      seeded: true,
      note:
        `These ${unique.length} question(s) are computed, not model-generated. ` +
        "They were NOT saved: ask for them to be saved (or set save=true) to add them to the bank.",
    },
    summary: `Generated ${unique.length} ${difficulty} ${topic.replace(/_/g, " ")} question(s) for review; nothing was saved.`,
    preview: {
      kind: "questions",
      title: "Generated question(s)",
      sections: unique.slice(0, 6).map((q, index) => ({
        heading: `${index + 1}. ${truncate(q.prompt.replace(/\s+/g, " "), 160)}`,
        rows: [
          {
            label: "Answer",
            value: String(q.options?.find((o) => o.is_correct)?.label ?? q.config?.numeric_answer ?? "see marking criteria"),
          },
        ],
        paragraphs: q.explanation ? [`Worked solution: ${q.explanation}`] : undefined,
      })),
    },
  };
}

/* ─────────────────────────── quizzes ─────────────────────────── */

/**
 * Review stored questions for CONFIRMED structural errors. Read-only and
 * tenant-scoped: it reports only what the row itself proves (missing answer
 * key, duplicate options, no numeric key, …) so every finding is actionable
 * with update_question. It never guesses and never changes anything.
 */
async function reviewQuestions(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const ids = Array.isArray(args.question_ids)
    ? args.question_ids
        .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
        .map((x) => x.trim())
        .slice(0, 20)
    : [];
  const limit = optionalNumber(args.limit, "limit", 1, 50) ?? 20;
  let query = runtime.admin
    .from("questions")
    .select("id, type, prompt, points, config, status, created_at, options:question_options(label, is_correct, position)")
    .eq("organization_id", runtime.scope.organizationId)
    .order("created_at", { ascending: false });
  if (ids.length) {
    query = query.in("id", ids).limit(20);
  } else {
    const type = optionalString(args.type, 40);
    if (type) query = query.eq("type", type);
    const status = optionalString(args.status, 20);
    if (status) query = query.eq("status", status);
    if (typeof args.query === "string" && args.query.trim()) query = query.ilike("prompt", `%${args.query.trim()}%`);
    query = query.limit(limit);
  }
  const { data, error } = await query;
  if (error) throw new ToolError("internal", "The questions could not be read.");
  type Row = ReviewableQuestion & {
    status: string;
    options?: { label: string; is_correct: boolean; position: number | null }[] | null;
  };
  const rows = (data ?? []) as Row[];
  const problems: { question_id: string; type: string; status: string; prompt: string; issues: QuestionIssue[] }[] = [];
  for (const row of rows) {
    const options = (row.options ?? [])
      .slice()
      .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0))
      .map((o) => ({ label: String(o.label ?? ""), is_correct: o.is_correct === true }));
    const issues = reviewQuestion(row, options);
    if (issues.length) {
      problems.push({
        question_id: row.id,
        type: String(row.type),
        status: String(row.status),
        prompt: truncate(String(row.prompt ?? ""), 160),
        issues,
      });
    }
  }
  const summary = problems.length
    ? `Reviewed ${rows.length} question(s): ${problems.length} have confirmed errors. Fix them with update_question — ids and positions stay intact.`
    : `Reviewed ${rows.length} question(s): no confirmed structural errors.`;
  return {
    ok: true,
    data: { reviewed: rows.length, flagged: problems.length, problems },
    summary,
    preview: {
      kind: "questions",
      title: "Question review",
      sections: problems.length
        ? [
            {
              heading: "Confirmed errors",
              rows: problems.map((p) => ({
                label: p.prompt,
                value: p.issues.map((i) => i.code).join(", "),
              })),
            },
          ]
        : [{ heading: "Confirmed errors", paragraphs: [`No confirmed structural errors in ${rows.length} question(s).`] }],
    },
  };
}

/**
 * Update ONE existing question in place. The row keeps its id — and with it
 * its position and every quiz/exam link — and only the fields the caller
 * passed are rewritten. Options keep their ids whenever the labels and keys
 * do not change (saveQuestionForActor skips the rewrite). Publication status
 * is passed through untouched: status changes stay on the question bank page
 * where the publish checks and filters live, so nothing is published here.
 */
async function updateQuestion(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const questionId = typeof args.question_id === "string" ? args.question_id.trim() : "";
  if (!UUID_RE.test(questionId)) {
    throw new ToolError("invalid_arguments", "\"question_id\" must be the id of an existing question.");
  }
  const { data: row, error } = await runtime.admin
    .from("questions")
    .select("*")
    .eq("id", questionId)
    .eq("organization_id", runtime.scope.organizationId)
    .maybeSingle();
  if (error) throw new ToolError("internal", `The question could not be loaded: ${error.message}`);
  if (!row) {
    return {
      ok: false,
      error: { code: "not_found", message: "No question with that id exists in this organization." },
      data: {},
      summary: "No question with that id exists in this organization.",
    };
  }
  const { data: optRows, error: optError } = await runtime.admin
    .from("question_options")
    .select("label, is_correct, position")
    .eq("question_id", questionId)
    .order("position", { ascending: true });
  if (optError) throw new ToolError("internal", `The question's options could not be loaded: ${optError.message}`);
  const existingOptions = ((optRows ?? []) as { label: string; is_correct: boolean }[]).map((o) => ({
    label: String(o.label ?? ""),
    is_correct: o.is_correct === true,
  }));

  const has = (key: string) => args[key] !== undefined && args[key] !== null;
  const prompt = has("prompt") ? boundedString(args.prompt, "prompt", 8000) : String(row.prompt ?? "");
  const explanation = has("explanation")
    ? boundedString(args.explanation, "explanation", 4000, 0)
    : ((row.explanation as string | null) ?? undefined);
  const points = has("points") ? finiteNumber(args.points, "points", 0, 1000) : Number(row.points ?? 0);
  const difficulty = has("difficulty") ? String(args.difficulty) : String(row.difficulty ?? "medium");
  if (!["easy", "medium", "hard", "competition"].includes(difficulty)) {
    throw new ToolError("invalid_arguments", "\"difficulty\" must be easy, medium, hard or competition.");
  }
  const topic = has("topic") ? (optionalString(args.topic, 120) ?? "") : ((row.topic as string | null) ?? undefined);

  let options = existingOptions;
  if (Array.isArray(args.options)) {
    options = (args.options as { label?: unknown; is_correct?: unknown }[])
      .filter((o) => typeof o?.label === "string" && o.label.trim())
      .slice(0, 12)
      .map((o) => ({ label: String(o.label).slice(0, 2000), is_correct: o.is_correct === true }));
  }

  const config: Record<string, unknown> =
    row.config && typeof row.config === "object" && !Array.isArray(row.config)
      ? { ...(row.config as Record<string, unknown>) }
      : {};
  if (has("numeric_answer")) {
    if (!Number.isFinite(Number(args.numeric_answer))) {
      throw new ToolError("invalid_arguments", "\"numeric_answer\" must be a number.");
    }
    config.numeric_answer = Number(args.numeric_answer);
  }
  if (has("tolerance")) config.tolerance = optionalNumber(args.tolerance, "tolerance", 0, 1000) ?? 0;
  if (has("marking_criteria")) config.marking_criteria = boundedString(args.marking_criteria, "marking_criteria", 4000, 0);

  let subjectId = (row.subject_id as string | null) ?? null;
  if (has("subject")) {
    const subjectName = optionalString(args.subject, 120);
    if (subjectName) {
      const { resolveSubjectIdByName } = await import("@/lib/subjects");
      try {
        subjectId = await resolveSubjectIdByName(runtime.admin, runtime.scope.organizationId, subjectName);
      } catch (subjectError) {
        throw new ToolError("internal", subjectError instanceof Error ? subjectError.message : "The subject could not be resolved.");
      }
    } else {
      subjectId = null;
    }
  }

  const creationMethod = ["manual", "imported", "ai_generated"].includes(String(row.creation_method))
    ? (row.creation_method as "manual" | "imported" | "ai_generated")
    : undefined;

  const { saveQuestion } = await import("@/app/dashboard/questions/actions");
  const saved = await saveQuestion({
    id: questionId,
    type: row.type as never,
    prompt,
    explanation,
    points,
    difficulty: difficulty as never,
    topic: topic as string | undefined,
    status: row.status as never,
    category_id: (row.category_id as string | null) ?? null,
    class_id: (row.class_id as string | null) ?? null,
    subject_id: subjectId,
    curriculum: (row.curriculum as string | null) ?? null,
    curriculum_course: (row.curriculum_course as string | null) ?? null,
    subtopic: (row.subtopic as string | null) ?? null,
    source_reference: (row.source_reference as string | null) ?? null,
    source_url: row.source_url ? String(row.source_url) : null,
    creation_method: creationMethod,
    config,
    options,
  });
  if (!("ok" in saved) || !saved.ok) {
    throw new ToolError("internal", ("error" in saved && saved.error) || "The question could not be saved.");
  }
  return {
    ok: true,
    data: { question_id: questionId, options_rewritten: Array.isArray(args.options) },
    summary: `Updated question ${questionId} in place — its id, position and links are unchanged.`,
    links: [{ label: "Open the question", href: `/dashboard/questions/${questionId}` }],
  };
}

async function listQuizzes(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const limit = optionalNumber(args.limit, "limit", 1, 50) ?? 20;
  let query = runtime.admin
    .from("quizzes")
    .select("id, title, status, description, settings, created_at")
    .eq("organization_id", runtime.scope.organizationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  const status = optionalString(args.status, 20);
  if (status) query = query.eq("status", status);
  if (typeof args.query === "string" && args.query.trim()) query = query.ilike("title", `%${args.query.trim()}%`);
  const { data, error } = await query;
  if (error) throw new ToolError("internal", "The paper list could not be read.");
  const rows = (data ?? []).map((q) => ({
    id: q.id as string,
    title: q.title as string,
    status: q.status as string,
    sections: Array.isArray((q.settings as Record<string, unknown> | null)?.sections) ? ((q.settings as Record<string, unknown>).sections as unknown[]).length : 0,
  }));
  return {
    ok: true,
    data: { quizzes: rows, count: rows.length },
    summary: `Found ${rows.length} paper(s).`,
  };
}

async function getQuiz(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const quizId = requireUuid(args.quiz_id, "quiz_id");
  const quiz = await requireOwned<Record<string, unknown>>(runtime, "quizzes", quizId, "id, title, description, status, settings, created_at");
  const { data: rows } = await runtime.admin
    .from("quiz_questions")
    .select("position, points, questions(id, type, prompt, difficulty, points)")
    .eq("quiz_id", quizId)
    .order("position");
  const questions = (rows ?? []).map((row) => {
    const q = (row as unknown as { questions: Record<string, unknown> }).questions ?? {};
    return {
      id: q.id as string,
      position: Number((row as { position: number }).position),
      points: Number((row as { points: number | null }).points ?? (q.points as number) ?? 0),
      type: (q.type as string) ?? "",
      prompt: truncate((q.prompt as string) ?? "", 200),
      difficulty: (q.difficulty as string) ?? null,
    };
  });
  const settings = (quiz.settings as Record<string, unknown> | null) ?? {};
  return {
    ok: true,
    data: {
      id: quiz.id,
      title: quiz.title,
      status: quiz.status,
      description: quiz.description,
      sections: settings.sections ?? [],
      randomize_questions: settings.randomize_questions === true,
      randomize_options: settings.randomize_options === true,
      questions,
      totals: { questions: questions.length, marks: questions.reduce((s, q) => s + q.points, 0) },
    },
    summary: `Read paper "${quiz.title as string}" — ${questions.length} questions.`,
  };
}

async function createQuiz(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const title = boundedString(args.title, "title", 160, 2);

  // Retry / interrupted-execution guard: a re-run of the same request must not
  // create a second draft with the same title. The recent same-title draft is
  // returned as the result — honestly labelled — instead of being created
  // again. Older drafts with the same title are the teacher's own later work
  // and are never touched.
  const RECENT_QUIZ_WINDOW_MS = 10 * 60 * 1000;
  const { data: sameTitle } = await runtime.admin
    .from("quizzes")
    .select("id, created_at, title, status")
    .eq("organization_id", runtime.scope.organizationId)
    .eq("title", title)
    .eq("status", "draft")
    .order("created_at", { ascending: false })
    .limit(20);
  const recent = (sameTitle ?? []).find(
    (row) => Date.now() - new Date(String(row.created_at)).getTime() < RECENT_QUIZ_WINDOW_MS,
  );
  if (recent) {
    const { data: linked } = await runtime.admin
      .from("quiz_questions")
      .select("question_id")
      .eq("quiz_id", recent.id)
      .order("position", { ascending: true });
    const linkedIds = (linked ?? []).map((row) => String(row.question_id));
    return {
      ok: true,
      data: {
        quiz_id: recent.id,
        question_ids: linkedIds,
        status: "draft",
        already_exists: true,
        authored_questions: 0,
        duration_minutes: null,
      },
      summary:
        `A draft paper titled "${title}" was created moments ago (id ${recent.id}) and no second one was made: ` +
        `the retry returned the existing paper with its ${linkedIds.length} question(s) instead of duplicating it.`,
      links: [{ label: "Open the paper", href: `/dashboard/paper-builder/${recent.id}` }],
    };
  }

  const generate = args.generate && typeof args.generate === "object" ? (args.generate as Record<string, unknown>) : null;
  const existing = Array.isArray(args.question_ids) ? (args.question_ids as unknown[]).map((id) => requireUuid(id, "question_ids")) : [];

  const questionIds: string[] = [];
  const drafts: ProposedQuestion[] = [];

  if (existing.length) {
    // Only questions from this organization may enter the paper.
    const { data: owned } = await runtime.admin
      .from("questions")
      .select("id")
      .eq("organization_id", runtime.scope.organizationId)
      .in("id", existing);
    const ownedIds = new Set((owned ?? []).map((row) => (row as { id: string }).id));
    if (ownedIds.size !== existing.length) throw new ToolError("invalid_arguments", "One or more question ids do not belong to this organization.");
    questionIds.push(...existing);
  }

  // The duration the teacher asked for, not a fixed 30. Quizzes store their
  // timing in `settings.time_per_question_seconds`, so a 20-minute/10-question
  // quiz must be 120 s per question rather than the previous hardcoded 60 (which
  // produced a 10-minute quiz that claimed to be 20).
  const durationMinutes = optionalNumber(args.duration_minutes, "duration_minutes", 1, 1440);
  const optionsPerQuestion = optionalNumber(args.options_per_question, "options_per_question", 2, 8);

  // A quiz requested FROM attached files is written from them by the model.
  // The deterministic generator cannot read a file, so it is never used in
  // its place: a generic maths quiz for "un quiz sur ce chapitre" would be a
  // confident answer that ignored the material.
  const material = existing.length && !generate ? undefined : materialForCall(runtime.sourceMaterial, args.from_attachments);
  if (args.from_attachments === true && !material && !existing.length) throw noMaterialError("quiz");
  let materialNote: string | undefined;

  if (material) {
    const count = optionalNumber(generate?.question_count, "generate.question_count", 1, 60) ?? 5;
    const requestedTopics = Array.isArray(generate?.topics) ? (generate?.topics as unknown[]).filter((t): t is string => typeof t === "string") : [];
    const context = await loadOrganizationContext(runtime.supabase, { profile: { platform_role: "user" } }, runtime.scope.organizationId);
    const brief = [
      optionalString(args.instructions, 4000),
      optionalString(args.description, 1000),
      requestedTopics.length ? `Focus on: ${requestedTopics.join(", ")}.` : undefined,
    ]
      .filter(Boolean)
      .join("\n");
    const spec: PlanSpec = {
      title,
      durationMinutes: durationMinutes ?? 30,
      questionCount: count,
      gradeLabel: optionalString(args.grade_label, 80),
      subject: optionalString(args.subject, 120),
      teacherBrief: brief || undefined,
      difficultyMix: generate?.difficulty_mix && typeof generate.difficulty_mix === "object" ? normaliseMix(generate.difficulty_mix as Record<string, unknown>) : undefined,
      preferredOptions: optionsPerQuestion,
      sections: [{ id: "A", title: "All questions", share: 1 }],
      seed: `${title}|${count}|quiz|material`,
      sourceMaterial: material,
    };
    let drafted: Awaited<ReturnType<typeof modelExamPlan>>;
    try {
      drafted = await modelExamPlan(spec, context, {
        env: runtime.env,
        preferred: { provider: runtime.settings.preferredProvider, model: runtime.settings.preferredModel },
        transport: runtime.modelTransport,
      });
    } catch (error) {
      const reason =
        error instanceof CoreModelError || error instanceof ToolError ? error.message : "the model did not return a usable paper";
      throw new ToolError(
        "unconfigured",
        `The quiz could not be written from the attached material (${sourceMaterialNames(material)}): ${reason}. Nothing was created — EVALORA's built-in generator cannot read a file, so it was not used in its place.`,
        "Retry in a moment, or attach a shorter excerpt of the material.",
      );
    }
    const authored = optionsPerQuestion
      ? drafted.plan.questions.filter((q) => (q.options?.length ?? 0) === optionsPerQuestion)
      : drafted.plan.questions;
    if (!authored.length) {
      throw new ToolError(
        "invalid_arguments",
        `None of the questions written from the attached material has exactly ${optionsPerQuestion} options, so nothing was created.`,
        "Drop the option requirement or ask again.",
      );
    }
    drafts.push(...authored.slice(0, count));
    materialNote = `written from ${sourceMaterialNames(material)} by ${drafted.provider}/${drafted.model}`;
  } else if (generate) {
    const count = optionalNumber(generate.question_count, "generate.question_count", 1, 60) ?? 10;
    const topics = Array.isArray(generate.topics) ? (generate.topics as string[]).filter((t): t is TopicKey => TOPIC_CATALOG.some((c) => c.key === t)) : [];
    // An unresolvable topic must never be dropped silently: the paper would then
    // be filled with grade-appropriate material and be about the wrong subject.
    const requestedTopics = Array.isArray(generate.topics) ? (generate.topics as unknown[]).filter((t): t is string => typeof t === "string") : [];
    const unknownTopics = requestedTopics.filter((t) => !TOPIC_CATALOG.some((c) => c.key === t));
    if (unknownTopics.length && !topics.length) {
      throw new ToolError(
        "invalid_arguments",
        `"${unknownTopics.join('", "')}" ${unknownTopics.length === 1 ? "is not a topic" : "are not topics"} EVALORA can generate from, so nothing was created.`,
        `Supported topics: ${TOPIC_CATALOG.map((c) => c.key).join(", ")}.`,
      );
    }
    const built = buildExamPlan({
      title,
      durationMinutes: durationMinutes ?? 30,
      questionCount: count,
      topics: topics.length ? topics : topicsForGrade(gradeOrderFromLabel(optionalString(args.grade_label, 80))),
      // Carried into the generator so the option count is honoured while the
      // questions are authored, not checked after the fact.
      preferredOptions: optionsPerQuestion,
      difficultyMix: generate.difficulty_mix && typeof generate.difficulty_mix === "object" ? normaliseMix(generate.difficulty_mix as Record<string, unknown>) : undefined,
      seed: `${title}|${count}|quiz`,
      gradeLabel: optionalString(args.grade_label, 80),
    });
    drafts.push(...built.plan.questions);

    // "four options per question" is a requirement, not decoration. Most
    // generator families are numeric or short-answer, so a four-option demand
    // cannot be met for every topic — and silently returning two-option items
    // would be the assistant claiming something it did not do. Say so instead,
    // before anything is written.
    if (optionsPerQuestion) {
      const wrongShape = drafts.filter((q) => (q.options?.length ?? 0) !== optionsPerQuestion);
      if (wrongShape.length) {
        throw new ToolError(
          "invalid_arguments",
          `${wrongShape.length} of ${drafts.length} generated item(s) on this topic cannot have exactly ${optionsPerQuestion} options, so nothing was created.`,
          wrongShape.length === drafts.length
            ? "This topic generates short-answer or numeric questions rather than multiple choice. Ask for a multiple-choice topic (quadratics, probability, sequences or inequalities), or drop the option requirement."
            : `Choose a topic whose items are multiple choice, or ask for ${drafts[0].options?.length ?? 0} options.`,
        );
      }
    }

  }

  if (drafts.length) {
    const { saveQuestion } = await import("@/app/dashboard/questions/actions");
    for (const question of drafts) {
      const saved = await saveQuestion({
        type: question.type as never,
        prompt: question.prompt,
        explanation: question.explanation,
        points: question.points,
        difficulty: question.difficulty,
        topic: question.topic,
        status: "draft",
        creation_method: "ai_generated",
        config: { ...(question.config ?? {}), ...(question.parts ? { parts: question.parts } : {}) },
        options: (question.options ?? []).map((o) => ({ label: o.label, is_correct: o.is_correct })),
      });
      if (!("ok" in saved) || !saved.ok || !saved.id) {
        throw new ToolError("internal", ("error" in saved && saved.error) || "A generated question could not be saved; the paper was not created.");
      }
      questionIds.push(saved.id);
    }
  }

  if (!questionIds.length) throw new ToolError("invalid_arguments", "Provide question_ids or a generate block: a paper needs questions.");

  const sectionTitles = Array.isArray(args.section_titles) ? (args.section_titles as unknown[]).filter((t): t is string => typeof t === "string").slice(0, 12) : [];
  const sections = sectionTitles.length
    ? sectionTitles.map((t, i) => ({
        id: String.fromCharCode(65 + i),
        title: t.slice(0, 200),
        questions: Math.ceil(questionIds.length / sectionTitles.length),
        marks: 0,
      }))
    : [{ id: "A", title: "All questions", questions: questionIds.length, marks: 0 }];

  const { saveQuiz } = await import("@/app/dashboard/quizzes/actions");
  const saved = await saveQuiz({
    title,
    description: optionalString(args.description, 1000) ?? "",
    status: "draft",
    randomize_questions: args.randomize_questions === true,
    randomize_options: args.randomize_options === true,
    time_per_question_seconds: durationMinutes
      ? Math.max(5, Math.min(3600, Math.round((durationMinutes * 60) / Math.max(1, questionIds.length))))
      : 60,
    question_ids: questionIds,
    sections,
    grade_label: optionalString(args.grade_label, 80) ?? "",
    subject: optionalString(args.subject, 120) ?? "",
    instructions: optionalString(args.instructions, 4000) ?? "",
  });
  if (!("ok" in saved) || !saved.ok || !saved.id) {
    throw new ToolError("internal", ("error" in saved && saved.error) || "The paper could not be saved.");
  }

  // Read-back: success is claimed only after the row is retrieved from the
  // database and matches what was asked for — identity (id + this
  // organization), the title, the draft status, and every question attached.
  const { data: created, error: readBackError } = await runtime.admin
    .from("quizzes")
    .select("id, organization_id, title, status")
    .eq("id", saved.id)
    .eq("organization_id", runtime.scope.organizationId)
    .maybeSingle();
  if (readBackError) {
    throw new ToolError(
      "internal",
      `The paper was reported as saved (id ${saved.id}) but could not be read back (${readBackError.message}). Success is not claimed.`,
    );
  }
  if (!created) {
    throw new ToolError(
      "internal",
      `The paper was reported as saved (id ${saved.id}) but no quiz with that id exists in this organization. Success is not claimed.`,
    );
  }
  if (created.title !== title || created.status !== "draft") {
    throw new ToolError(
      "internal",
      `The saved paper came back as title "${String(created.title)}" / status "${String(created.status)}" instead of "${title}" / "draft". Success is not claimed.`,
    );
  }
  const { count: linkedCount, error: linkedError } = await runtime.admin
    .from("quiz_questions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", saved.id);
  if (linkedError || linkedCount !== questionIds.length) {
    throw new ToolError(
      "internal",
      `The paper was saved but holds ${linkedCount ?? "an unreadable number of"} of ${questionIds.length} question(s). Success is not claimed.`,
    );
  }

  return {
    ok: true,
    data: {
      quiz_id: saved.id,
      question_ids: questionIds,
      status: "draft",
      authored_questions: drafts.length,
      duration_minutes: durationMinutes ?? null,
      ...(material ? { source_files: sourceMaterialNames(material) } : {}),
    },
    summary:
      `Created draft paper "${title}" with ${questionIds.length} question(s)` +
      `${drafts.length ? ` (${drafts.length} newly authored${materialNote ? `, ${materialNote}` : ""})` : ""}` +
      `${durationMinutes ? `, ${durationMinutes} minutes` : ""}.`,
    links: [{ label: "Open the paper", href: `/dashboard/paper-builder/${saved.id}` }],
  };
}

async function updateQuiz(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const quizId = requireUuid(args.quiz_id, "quiz_id");
  const quiz = await requireOwned<Record<string, unknown>>(runtime, "quizzes", quizId, "id, title, description, settings");
  const settings = { ...((quiz.settings as Record<string, unknown> | null) ?? {}) };
  const patch: Record<string, unknown> = {};
  const changes: string[] = [];
  const title = optionalString(args.title, 160);
  if (title) {
    patch.title = title;
    changes.push("title");
  }
  const description = optionalString(args.description, 1000);
  if (description !== undefined) {
    patch.description = description;
    changes.push("description");
  }
  const instructions = optionalString(args.instructions, 4000);
  if (instructions !== undefined) {
    settings.instructions = instructions;
    changes.push("instructions");
  }
  if (args.randomize_questions !== undefined) {
    settings.randomize_questions = args.randomize_questions === true;
    changes.push("randomize_questions");
  }
  if (args.randomize_options !== undefined) {
    settings.randomize_options = args.randomize_options === true;
    changes.push("randomize_options");
  }
  if (!changes.length) throw new ToolError("invalid_arguments", "No change was requested.");
  patch.settings = settings;
  patch.updated_at = new Date().toISOString();

  const { error } = await runtime.supabase
    .from("quizzes")
    .update(patch)
    .eq("id", quizId)
    .eq("organization_id", runtime.scope.organizationId);
  if (error) {
    // The attempt-lock guard is surfaced verbatim: it is the honest answer.
    throw new ToolError(
      "conflict",
      error.message.includes("ASSESSMENT_SOURCE_IMMUTABLE")
        ? "This paper's questions belong to an examination attempt already in progress, so its content is locked. Its title, instructions and settings can still be saved."
        : `The paper could not be updated: ${error.message}`,
    );
  }
  return {
    ok: true,
    data: { quiz_id: quizId, changed: changes },
    summary: `Updated ${changes.join(", ")} on paper "${(title ?? quiz.title) as string}". Question content was not rewritten.`,
    links: [{ label: "Open the paper", href: `/dashboard/paper-builder/${quizId}` }],
  };
}

/* ─────────────────────────── marking ─────────────────────────── */

async function getMarkingScheme(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const examId = requireUuid(args.examination_id, "examination_id");
  const { exam, questions } = await loadExamPaper(runtime, examId);
  const ids = questions.map((q) => q.id);
  const rows = ids.length
    ? (
        await runtime.admin
          .from("questions")
          .select("id, type, prompt, points, config, explanation, question_options(label, is_correct, position)")
          .in("id", ids)
      ).data ?? []
    : [];
  const byId = new Map((rows as Record<string, unknown>[]).map((r) => [r.id as string, r]));
  const scheme = questions.map((q) => {
    const row = (byId.get(q.id) ?? {}) as Record<string, unknown>;
    const config = (row.config as Record<string, unknown> | null) ?? {};
    const options = ((row.question_options as { label: string; is_correct: boolean; position: number }[] | undefined) ?? [])
      .slice()
      .sort((a, b) => a.position - b.position);
    const key =
      q.type === "numeric"
        ? config.numeric_answer !== undefined
          ? `numeric answer ${String(config.numeric_answer)} ± ${String(config.tolerance ?? 0)}`
          : null
        : q.type === "short_answer"
          ? options.filter((o) => o.is_correct).map((o) => o.label).join(" / ")
          : q.type === "single_choice" || q.type === "true_false" || q.type === "multiple_select"
            ? options.filter((o) => o.is_correct).map((o) => o.label).join(" / ")
            : q.type === "assess_parts"
              ? `${Array.isArray(config.parts) ? (config.parts as unknown[]).length : 0} typed parts, each with its own key`
              : null;
    return {
      question_id: q.id,
      position: q.position + 1,
      type: q.type,
      points: q.points,
      prompt: truncate(q.prompt, 300),
      key,
      marking_criteria: typeof config.marking_criteria === "string" ? config.marking_criteria : null,
      worked_solution: (row.explanation as string | null) ?? null,
      automatically_marked: ["single_choice", "multiple_select", "true_false", "short_answer", "numeric", "assess_parts"].includes(q.type),
    };
  });
  return {
    ok: true,
    data: { examination_id: examId, title: exam.title, total_marks: questions.reduce((s, q) => s + q.points, 0), scheme },
    summary: `Read the marking scheme for "${exam.title as string}" — ${scheme.length} question(s), ${scheme.filter((s) => s.automatically_marked).length} automatically marked.`,
    preview: {
      kind: "marking",
      title: `Marking scheme — ${exam.title as string}`,
      sections: [
        {
          heading: "Questions",
          rows: scheme.map((s) => ({
            label: `Q${s.position} (${s.points} mark(s), ${s.type})`,
            value: s.key ? truncate(s.key, 120) : s.marking_criteria ? truncate(s.marking_criteria, 120) : "manual marking",
          })),
        },
      ],
    },
  };
}

async function getStudentResponses(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const examId = requireUuid(args.examination_id, "examination_id");
  await requireOwned(runtime, "exams", examId, "id");
  const attemptId = optionalUuid(args.attempt_id, "attempt_id");
  const limit = optionalNumber(args.limit, "limit", 1, 100) ?? 20;
  let attemptQuery = runtime.admin
    .from("exam_attempts")
    .select("id, candidate_id, status, score, max_score, submitted_at, exam_candidates(full_name)")
    .eq("exam_id", examId)
    .order("submitted_at", { ascending: false })
    .limit(limit);
  if (attemptId) attemptQuery = attemptQuery.eq("id", attemptId);
  const { data: attempts, error } = await attemptQuery;
  if (error) throw new ToolError("internal", "The attempts could not be read.");
  const ids = (attempts ?? []).map((a) => a.id as string);
  const answers = ids.length
    ? (
        await runtime.admin
          .from("exam_answers")
          .select("attempt_id, question_id, answer, is_correct, points_awarded, marked_by, grading_status")
          .in("attempt_id", ids)
      ).data ?? []
    : [];
  const byAttempt = new Map<string, typeof answers>();
  for (const answer of answers) {
    const list = byAttempt.get(answer.attempt_id as string) ?? [];
    list.push(answer);
    byAttempt.set(answer.attempt_id as string, list);
  }
  const rows = (attempts ?? []).map((attempt) => {
    const candidate = (attempt as unknown as { exam_candidates?: { full_name?: string } | null }).exam_candidates;
    return {
      attempt_id: attempt.id as string,
      candidate_name: candidate?.full_name ?? "Unknown candidate",
      status: attempt.status as string,
      score: attempt.score === null ? null : Number(attempt.score),
      max_score: attempt.max_score === null ? null : Number(attempt.max_score),
      submitted_at: (attempt.submitted_at as string | null) ?? null,
      responses: (byAttempt.get(attempt.id as string) ?? []).map((a) => ({
        question_id: a.question_id as string,
        answered: Boolean(a.answer && Object.keys(a.answer as object).length),
        points_awarded: a.points_awarded === null ? null : Number(a.points_awarded),
        is_correct: a.is_correct as boolean | null,
        marked_by: (a.marked_by as string | null) ?? null,
        grading_status: (a.grading_status as string | null) ?? null,
      })),
    };
  });
  return {
    ok: true,
    data: { examination_id: examId, attempts: rows, count: rows.length },
    summary: `Read ${rows.length} attempt(s) for the examination. ${rows.filter((r) => r.responses.length).length} have saved responses.`,
  };
}

/**
 * Proposes criterion marks for ONE open response.
 *
 * This deliberately reuses the existing proposal table and its constraints:
 * a rubric must be linked to the examination, the response must belong to a
 * submitted attempt in this organization, and the row is written with the
 * service role so a client can never fabricate a "model" suggestion. A human
 * accepts or rejects it in the marking screen; no mark is awarded here.
 */
async function markResponses(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const examId = requireUuid(args.examination_id, "examination_id");
  const attemptId = requireUuid(args.attempt_id, "attempt_id");
  const questionId = requireUuid(args.question_id, "question_id");
  const { describeAiMarking, suggestCriterionMarks, AiMarkingError } = await import("../ai-marking");
  const availability = describeAiMarking(runtime.env);
  if (!availability.configured) {
    throw new ToolError(
      "unconfigured",
      "AI marking is not configured on this deployment, so no proposal can be made. Nothing was changed.",
      availability.reason,
    );
  }

  const exam = await requireOwned<Record<string, unknown>>(runtime, "exams", examId, "id, quiz_id");
  const { data: attempt } = await runtime.admin
    .from("exam_attempts")
    .select("id, exam_id, status")
    .eq("id", attemptId)
    .eq("exam_id", examId)
    .maybeSingle();
  if (!attempt) throw new ToolError("not_found", "That attempt does not belong to this examination.");
  if (!["submitted", "auto_submitted", "marked"].includes(attempt.status as string)) {
    throw new ToolError("conflict", "The candidate has not submitted yet, so there is nothing to mark.");
  }

  const { data: answer } = await runtime.admin
    .from("exam_answers")
    .select("id, answer, points_awarded, marked_by")
    .eq("attempt_id", attemptId)
    .eq("question_id", questionId)
    .maybeSingle();
  if (!answer) throw new ToolError("not_found", "No response is saved for that question.");
  if (answer.marked_by) {
    throw new ToolError("conflict", "A teacher has already marked this response. AI proposals never overwrite a human mark.");
  }

  const { data: question } = await runtime.admin
    .from("questions")
    .select("id, prompt, points, type, organization_id")
    .eq("id", questionId)
    .eq("organization_id", runtime.scope.organizationId)
    .maybeSingle();
  if (!question) throw new ToolError("not_found", "That question does not belong to this organization.");
  if (question.type !== "open_ended") {
    throw new ToolError(
      "invalid_arguments",
      "Only constructed-response (open-ended) questions need marking proposals; objective questions are already scored by the platform.",
    );
  }

  const { data: quizQuestion } = await runtime.admin
    .from("quiz_questions")
    .select("id, points")
    .eq("quiz_id", (exam.quiz_id as string) ?? "")
    .eq("question_id", questionId)
    .maybeSingle();
  if (!quizQuestion) throw new ToolError("not_found", "That question is not part of this examination's paper.");
  const maxPoints = Number(quizQuestion.points ?? question.points ?? 0);

  // A rubric must be attached to this examination for the proposal to be
  // storable — the same precondition the marking screen enforces.
  const { data: link } = await runtime.admin
    .from("exam_rubric_links")
    .select("rubric_id")
    .eq("exam_id", examId)
    .or(`question_id.is.null,question_id.eq.${questionId}`)
    .limit(1)
    .maybeSingle();
  if (!link?.rubric_id) {
    throw new ToolError(
      "conflict",
      "This examination has no grading rubric attached, so a proposal could not be stored. Attach a rubric in the marking screen first. No mark was awarded.",
    );
  }
  const { data: criteria } = await runtime.admin
    .from("grading_rubric_criteria")
    .select("id, code, label, description, max_marks, position")
    .eq("rubric_id", link.rubric_id as string)
    .order("position");
  if (!criteria?.length) throw new ToolError("conflict", "The attached rubric has no criteria, so no proposal can be made.");

  const answerText = typeof (answer.answer as { text?: string } | null)?.text === "string"
    ? (answer.answer as { text: string }).text
    : "";
  let outcome;
  try {
    outcome = await suggestCriterionMarks(
      {
        question: String(question.prompt ?? "").slice(0, 4000),
        answer: answerText.slice(0, 8000),
        criteria: criteria.map((c) => ({
          id: c.id as string,
          code: (c.code as string | null) ?? null,
          label: c.label as string,
          description: (c.description as string | null) ?? null,
          maxMarks: Number(c.max_marks),
        })),
        maxPoints,
      },
      { env: runtime.env, transport: runtime.modelTransport },
    );
  } catch (error) {
    if (error instanceof AiMarkingError) {
      throw new ToolError(error.code === "unconfigured" ? "unconfigured" : "internal", error.message);
    }
    throw new ToolError("internal", "The model could not produce a proposal. No mark was changed.");
  }

  // A newer suggestion supersedes the old live ones; decided history is untouched.
  const { error: supersedeError } = await runtime.admin
    .from("ai_marking_proposals")
    .update({ status: "superseded" })
    .eq("answer_id", answer.id)
    .eq("status", "proposed");
  if (supersedeError) throw new ToolError("internal", "The existing proposals could not be replaced, so nothing was stored.");

  const { createHash } = await import("node:crypto");
  const answerDigest = createHash("sha256").update(answerText).digest("hex");
  const { error: insertError } = await runtime.admin.from("ai_marking_proposals").insert(
    outcome.suggestions.map((suggestion) => ({
      answer_id: answer.id,
      attempt_id: attemptId,
      exam_id: examId,
      organization_id: runtime.scope.organizationId,
      rubric_id: link.rubric_id,
      criterion_id: suggestion.criterionId,
      proposed_marks: suggestion.marks,
      rationale: suggestion.rationale,
      provider: outcome.provider,
      model: outcome.model,
      prompt_digest: outcome.promptDigest,
      answer_digest: answerDigest,
      status: "proposed",
      requested_by: runtime.actor.userId,
    })),
  );
  if (insertError) throw new ToolError("internal", "The proposal could not be stored, so no mark was awarded.");

  const total = Math.round(outcome.suggestions.reduce((sum, s) => sum + s.marks, 0) * 100) / 100;
  return {
    ok: true,
    data: {
      attempt_id: attemptId,
      question_id: questionId,
      proposals: outcome.suggestions.map((s) => ({ criterion_id: s.criterionId, marks: s.marks, rationale: s.rationale })),
      proposed_total: total,
      max: maxPoints,
      status: "proposed",
      provider: outcome.provider,
      model: outcome.model,
    },
    summary:
      `Proposed ${total}/${maxPoints} across ${outcome.suggestions.length} criterion(a). ` +
      "This is a PROPOSAL, not a mark: a teacher must accept or reject it before anything is awarded.",
    links: [{ label: "Review in the marking screen", href: `/dashboard/exams/${examId}` }],
  };
}

/* ─────────────────────────── adjustments & results ─────────────────────────── */

async function previewGradeAdjustment(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const examId = requireUuid(args.examination_id, "examination_id");
  const points = finiteNumber(args.points, "points", 0.01, 1000);
  const { loadExamScoreAdjustmentContext, previewScoreAdjustmentServer } = await import("../scoreAdjustmentsServer");
  const context = await loadExamScoreAdjustmentContext(runtime.admin, examId, { requiredOrganizationId: runtime.scope.organizationId });
  if (!context) throw new ToolError("not_found", "That examination does not belong to this organization.");
  const categoryKey = optionalString(args.category_key, 120) ?? context.categories[0]?.categoryKey ?? "";
  const categoryType = context.categories.find((c) => c.categoryKey === categoryKey)?.categoryType ?? "overall";
  if (!categoryKey) throw new ToolError("conflict", "This examination has no adjustable category, so no adjustment can be previewed.");
  const sessionCtx = await buildSessionContext(runtime);
  const result = await previewScoreAdjustmentServer(
    runtime.admin,
    sessionCtx,
    examId,
    "workspace",
    runtime.scope.organizationId,
    { categoryType, categoryKey, pointsRequested: points, scope: "all_eligible" },
  );
  if (!result.ok) throw new ToolError("conflict", result.error);
  const preview = result.preview;
  return {
    ok: true,
    data: {
      examination_id: examId,
      category: { type: preview.category.categoryType, key: preview.category.categoryKey, label: preview.category.categoryLabel },
      points_requested: preview.pointsRequested,
      applicable_rows: preview.applicableCount,
      capped_rows: preview.cappedCount,
      total_points_to_add: preview.totalPointsToAdd,
      can_confirm: preview.canConfirm,
      idempotency_key: result.idempotencyKey,
      sample: preview.applicableRows.slice(0, 20).map((r) => ({
        candidate: r.candidateName,
        before: r.originalExamScore,
        after: r.adjustedExamScore,
        applied: r.pointsApplied,
        capped: r.capped,
      })),
    },
    summary: `Previewed +${points} on ${preview.category.categoryLabel}: ${preview.applicableCount} candidate(s) would gain up to ${preview.totalPointsToAdd} total marks; ${preview.cappedCount} would be capped. Nothing was written.`,
    preview: {
      kind: "analysis",
      title: `Adjustment preview — ${preview.category.categoryLabel}`,
      sections: [
        {
          heading: "Impact",
          rows: preview.applicableRows.slice(0, 25).map((r) => ({
            label: r.candidateName,
            value: `${r.originalExamScore} → ${r.adjustedExamScore} (+${r.pointsApplied}${r.capped ? ", capped" : ""})`,
          })),
        },
        ...(preview.warnings.length ? [{ heading: "Warnings", bullets: preview.warnings }] : []),
      ],
    },
  };
}

async function applyGradeAdjustment(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const examId = requireUuid(args.examination_id, "examination_id");
  const points = finiteNumber(args.points, "points", 0.01, 1000);
  const reason = boundedString(args.reason, "reason", 500, 3);
  if (args.confirm !== true) throw new ToolError("invalid_arguments", "\"confirm\" must be true to apply an adjustment.");
  const { loadExamScoreAdjustmentContext, previewScoreAdjustmentServer, applyScoreAdjustmentServer } = await import("../scoreAdjustmentsServer");
  const context = await loadExamScoreAdjustmentContext(runtime.admin, examId, { requiredOrganizationId: runtime.scope.organizationId });
  if (!context) throw new ToolError("not_found", "That examination does not belong to this organization.");
  const categoryKey = optionalString(args.category_key, 120) ?? context.categories[0]?.categoryKey ?? "";
  const categoryType = context.categories.find((c) => c.categoryKey === categoryKey)?.categoryType ?? "overall";
  if (!categoryKey) throw new ToolError("conflict", "This examination has no adjustable category.");
  const sessionCtx = await buildSessionContext(runtime);

  // The ledger requires a preview token from a preview of the SAME request.
  const preview = await previewScoreAdjustmentServer(runtime.admin, sessionCtx, examId, "workspace", runtime.scope.organizationId, {
    categoryType,
    categoryKey,
    pointsRequested: points,
    scope: "all_eligible",
  });
  if (!preview.ok) throw new ToolError("conflict", preview.error);

  const applied = await applyScoreAdjustmentServer(runtime.admin, sessionCtx, examId, "workspace", runtime.scope.organizationId, {
    categoryType,
    categoryKey,
    pointsRequested: points,
    scope: "all_eligible",
    reason,
    idempotencyKey: preview.idempotencyKey,
  });
  if (!applied.ok) throw new ToolError("conflict", applied.error);
  return {
    ok: true,
    data: {
      examination_id: examId,
      adjustment_id: applied.adjustmentId,
      students_affected: applied.studentsAffected,
      capped_students: applied.cappedStudents,
      total_points_added: applied.totalPointsAdded,
      reason,
    },
    summary:
      `Applied +${points} to ${applied.studentsAffected} candidate(s) on ${preview.preview.category.categoryLabel} ` +
      `(${applied.totalPointsAdded} marks total; ${applied.cappedStudents} capped). Ledger entry ${applied.adjustmentId}.`,
    links: [{ label: "Open the adjustment ledger", href: `/dashboard/exams/${examId}/grade-adjustments` }],
  };
}

/**
 * Reconstructs the session shape the adjustment service expects.
 *
 * The services were written for a server action that has a full `SessionContext`
 * (profile + memberships). The AI core has the actor and the organization, so it
 * rebuilds the minimum this path reads: the profile status/role and the
 * membership for the target organization. A Super Admin is the only role for
 * which a synthetic membership is legitimate, and it is marked as such.
 */
async function buildSessionContext(runtime: ToolRuntime) {
  const { data: profile } = await runtime.admin
    .from("profiles")
    .select("id, email, full_name, platform_role, status")
    .eq("id", runtime.actor.userId)
    .maybeSingle();
  if (!profile) throw new ToolError("permission_denied", "The acting user's profile could not be resolved.");
  const { data: membership } = await runtime.admin
    .from("organization_members")
    .select("organization_id, role, organizations(id, name, slug, status)")
    .eq("user_id", runtime.actor.userId)
    .eq("organization_id", runtime.scope.organizationId)
    .eq("status", "active")
    .maybeSingle();
  const isSuper = profile.platform_role === "super_admin";
  if (!membership && !isSuper) {
    throw new ToolError("permission_denied", "The acting user is not an active member of this organization.");
  }
  return {
    user: { id: profile.id as string, email: (profile.email as string) ?? "" },
    profile,
    memberships: membership
      ? [membership as never]
      : [
          {
            organization_id: runtime.scope.organizationId,
            role: "owner" as const,
            organizations: { id: runtime.scope.organizationId, name: "Workspace", slug: "workspace", status: "active" },
          },
        ],
    tenantSlug: null,
    tenantDenied: false,
    workspaceSelected: true,
  };
}

async function getExamResults(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const examId = requireUuid(args.examination_id, "examination_id");
  const exam = await requireOwned<Record<string, unknown>>(runtime, "exams", examId, "id, title, settings, status");
  const settings = (exam.settings as Record<string, unknown> | null) ?? {};
  const { data: attempts, error } = await runtime.admin
    .from("exam_attempts")
    .select("id, status, score, max_score, submitted_at, exam_candidates(full_name)")
    .eq("exam_id", examId);
  if (error) throw new ToolError("internal", "The results could not be read.");
  const marked = (attempts ?? []).filter((a) => a.status === "marked" && a.score !== null);
  const submitted = (attempts ?? []).filter((a) => a.status === "submitted" || a.status === "auto_submitted" || a.status === "marked");
  const percents = marked.map((a) => (Number(a.max_score) > 0 ? (Number(a.score) / Number(a.max_score)) * 100 : 0));
  const passMark = Number(settings.pass_mark_percent ?? 50);
  const rows = (attempts ?? []).map((attempt) => {
    const candidate = (attempt as unknown as { exam_candidates?: { full_name?: string } | null }).exam_candidates;
    return {
      attempt_id: attempt.id as string,
      candidate_name: candidate?.full_name ?? "Unknown candidate",
      status: attempt.status as string,
      score: attempt.score === null ? null : Number(attempt.score),
      max_score: attempt.max_score === null ? null : Number(attempt.max_score),
      percent: attempt.score !== null && Number(attempt.max_score) > 0 ? Math.round((Number(attempt.score) / Number(attempt.max_score)) * 10000) / 100 : null,
    };
  });
  const data = {
    examination_id: examId,
    title: exam.title,
    results_published: Boolean(settings.results_published),
    results_validated: Boolean(settings.results_validated),
    pass_mark_percent: passMark,
    counts: {
      candidates: rows.length,
      submitted: submitted.length,
      marked: marked.length,
      unmarked: rows.length - marked.length,
    },
    average_percent: percents.length ? Math.round((percents.reduce((s, p) => s + p, 0) / percents.length) * 100) / 100 : null,
    pass_rate_percent: percents.length ? Math.round((percents.filter((p) => p >= passMark).length / percents.length) * 10000) / 100 : null,
    candidates: rows,
    note:
      marked.length === 0
        ? "No attempt has been marked yet, so no average can be reported. Nothing is estimated."
        : undefined,
  };
  return {
    ok: true,
    data,
    summary:
      marked.length === 0
        ? `"${exam.title as string}": ${rows.length} candidate(s), none marked yet — no statistics are available.`
        : `"${exam.title as string}": ${marked.length}/${rows.length} marked, average ${data.average_percent}%, pass rate ${data.pass_rate_percent}%. Results are ${data.results_published ? "published" : "not published"}.`,
    preview: {
      kind: "analysis",
      title: `Results — ${exam.title as string}`,
      sections: [
        {
          heading: "Summary",
          rows: [
            { label: "Candidates", value: String(rows.length) },
            { label: "Marked", value: String(marked.length) },
            { label: "Average", value: data.average_percent === null ? "not available" : `${data.average_percent}%` },
            { label: "Pass rate", value: data.pass_rate_percent === null ? "not available" : `${data.pass_rate_percent}%` },
            { label: "Publication", value: data.results_published ? "published" : "not published" },
          ],
        },
        {
          heading: "Candidates",
          rows: rows.slice(0, 40).map((r) => ({ label: r.candidate_name, value: r.percent === null ? r.status : `${r.percent}%` })),
        },
      ],
    },
  };
}

async function publishResults(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const examId = requireUuid(args.examination_id, "examination_id");
  const publish = args.publish === true;
  if (args.confirm !== true) throw new ToolError("invalid_arguments", "\"confirm\" must be true.");
  const exam = await requireOwned<Record<string, unknown>>(runtime, "exams", examId, "id, title, settings");
  const settings = { ...((exam.settings as Record<string, unknown> | null) ?? {}) };

  if (publish) {
    // The platform requires validation before publication (assessmentConfig).
    // The AI does not get a shortcut around it.
    const { count: unmarked } = await runtime.admin
      .from("exam_attempts")
      .select("id", { count: "exact", head: true })
      .eq("exam_id", examId)
      .in("status", ["in_progress"]);
    if (unmarked) throw new ToolError("conflict", `${unmarked} attempt(s) are still in progress, so results cannot be published.`);
    settings.results_validated = true;
  }
  settings.results_published = publish;
  settings.results_published_at = publish ? new Date().toISOString() : null;

  const { data, error } = await runtime.supabase
    .from("exams")
    .update({ settings })
    .eq("id", examId)
    .eq("organization_id", runtime.scope.organizationId)
    .select("id")
    .maybeSingle();
  if (error || !data) throw new ToolError("internal", "The publication flag could not be written; nothing was published.");
  return {
    ok: true,
    data: { examination_id: examId, results_published: publish },
    summary: publish
      ? `Published the results of "${exam.title as string}". Candidates can now see their marks.`
      : `Withdrew the published results of "${exam.title as string}".`,
    links: [{ label: "Open the examination", href: `/dashboard/exams/${examId}` }],
  };
}

/* ─────────────────────────── analytics ─────────────────────────── */

async function getClassStatistics(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const classId = requireUuid(args.class_id, "class_id");
  await requireOwned(runtime, "classes", classId, "id, name");
  const examId = optionalUuid(args.examination_id, "examination_id");

  let examQuery = runtime.admin
    .from("exams")
    .select("id, title, settings")
    .eq("organization_id", runtime.scope.organizationId);
  if (examId) examQuery = examQuery.eq("id", examId);
  const { data: exams } = await examQuery.limit(50);
  const examIds = (exams ?? []).map((e) => e.id as string);
  if (!examIds.length) {
    return { ok: true, data: { class_id: classId, examinations: 0, note: "No examination exists in this workspace yet." }, summary: "No examination data exists, so no statistics are reported." };
  }
  const { data: attempts } = await runtime.admin
    .from("exam_attempts")
    .select("id, exam_id, status, score, max_score, submitted_at, exam_candidates(full_name, class_id)")
    .in("exam_id", examIds);
  const classAttempts = (attempts ?? []).filter((a) => {
    const candidate = (a as unknown as { exam_candidates?: { class_id?: string | null } | null }).exam_candidates;
    return candidate?.class_id === classId;
  });
  const marked = classAttempts.filter((a) => a.status === "marked" && a.score !== null && Number(a.max_score) > 0);
  const percents = marked.map((a) => (Number(a.score) / Number(a.max_score)) * 100);
  const byExam = examIds
    .map((id) => {
      const rows = classAttempts.filter((a) => a.exam_id === id && a.status === "marked" && Number(a.max_score) > 0);
      if (!rows.length) return null;
      const ps = rows.map((a) => (Number(a.score) / Number(a.max_score)) * 100);
      return {
        examination_id: id,
        title: (exams ?? []).find((e) => e.id === id)?.title as string,
        candidates: rows.length,
        average_percent: Math.round((ps.reduce((s, p) => s + p, 0) / ps.length) * 100) / 100,
        lowest: Math.round(Math.min(...ps) * 100) / 100,
        highest: Math.round(Math.max(...ps) * 100) / 100,
      };
    })
    .filter(Boolean);
  return {
    ok: true,
    data: {
      class_id: classId,
      attempts: classAttempts.length,
      marked: marked.length,
      average_percent: percents.length ? Math.round((percents.reduce((s, p) => s + p, 0) / percents.length) * 100) / 100 : null,
      by_examination: byExam,
      note:
        classAttempts.length === 0
          ? "No attempt in this class is linked to those examinations, so there is nothing to average."
          : marked.length === 0
            ? "Attempts exist but none is marked yet; no average is reported."
            : undefined,
    },
    summary:
      marked.length === 0
        ? "No marked attempt exists for this class in those examinations; no statistics were produced."
        : `${marked.length} marked attempt(s), class average ${Math.round((percents.reduce((s, p) => s + p, 0) / percents.length) * 100) / 100}%.`,
  };
}

async function analyzeExamPerformance(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const reference = optionalString(args.reference, 400);
  const examId = args.examination_id !== undefined
    ? requireUuid(args.examination_id, "examination_id")
    : reference
      ? await resolveExaminationReference(runtime, reference)
      : (() => { throw new ToolError("invalid_arguments", "Which examination? Give an id or describe it."); })();
  const { exam, questions } = await loadExamPaper(runtime, examId);
  const { data: attempts } = await runtime.admin
    .from("exam_attempts")
    .select("id, status")
    .eq("exam_id", examId);
  const attemptIds = (attempts ?? []).filter((a) => a.status !== "in_progress").map((a) => a.id as string);
  if (!attemptIds.length) {
    return {
      ok: true,
      data: { examination_id: examId, attempts: 0, note: "No submitted attempt exists yet, so no analysis is possible." },
      summary: `"${exam.title as string}" has no submitted attempt: there is nothing to analyse.`,
    };
  }
  const { data: answers } = await runtime.admin
    .from("exam_answers")
    .select("attempt_id, question_id, is_correct, points_awarded, marked_by")
    .in("attempt_id", attemptIds);
  const byQuestion = new Map<string, { answered: number; correct: number; awarded: number; manual: number }>();
  for (const question of questions) byQuestion.set(question.id, { answered: 0, correct: 0, awarded: 0, manual: 0 });
  for (const answer of answers ?? []) {
    const entry = byQuestion.get(answer.question_id as string);
    if (!entry) continue;
    entry.answered++;
    if (answer.is_correct === true) entry.correct++;
    entry.awarded += Number(answer.points_awarded ?? 0);
    if (answer.marked_by) entry.manual++;
  }
  const perQuestion = questions.map((q) => {
    const entry = byQuestion.get(q.id)!;
    return {
      question_id: q.id,
      position: q.position + 1,
      points: q.points,
      section: q.section,
      topic: q.topic,
      answered: entry.answered,
      success_rate: entry.answered ? Math.round((entry.correct / entry.answered) * 10000) / 100 : null,
      average_points: entry.answered ? Math.round((entry.awarded / entry.answered) * 100) / 100 : null,
    };
  });
  const measured = perQuestion.filter((q) => q.success_rate !== null);
  const hardest = [...measured].sort((a, b) => (a.success_rate ?? 0) - (b.success_rate ?? 0)).slice(0, 5);
  const easiest = [...measured].sort((a, b) => (b.success_rate ?? 0) - (a.success_rate ?? 0)).slice(0, 5);
  const byTopic = new Map<string, { n: number; ok: number }>();
  for (const q of measured) {
    const key = q.topic ?? "untagged";
    const entry = byTopic.get(key) ?? { n: 0, ok: 0 };
    entry.n += q.answered;
    entry.ok += Math.round(((q.success_rate ?? 0) / 100) * q.answered);
    byTopic.set(key, entry);
  }
  return {
    ok: true,
    data: {
      examination_id: examId,
      attempts: attemptIds.length,
      questions_measured: measured.length,
      hardest,
      easiest,
      topics: [...byTopic.entries()].map(([topic, v]) => ({
        topic,
        answered: v.n,
        success_rate: v.n ? Math.round((v.ok / v.n) * 10000) / 100 : null,
      })),
      note:
        measured.length < questions.length
          ? `${questions.length - measured.length} question(s) have no marked response yet, so they are excluded rather than reported as zero.`
          : undefined,
    },
    summary: `Analysed ${attemptIds.length} submitted attempt(s) across ${measured.length}/${questions.length} question(s). Recommendations are based only on the measured success rates.`,
    preview: {
      kind: "analysis",
      title: `Performance — ${exam.title as string}`,
      sections: [
        { heading: "Hardest questions", rows: hardest.map((q) => ({ label: `Q${q.position}`, value: `${q.success_rate}% correct${q.topic ? ` · ${q.topic}` : ""}` })) },
        { heading: "Easiest questions", rows: easiest.map((q) => ({ label: `Q${q.position}`, value: `${q.success_rate}% correct${q.topic ? ` · ${q.topic}` : ""}` })) },
        { heading: "By topic", rows: [...byTopic.entries()].map(([topic, v]) => ({ label: topic, value: v.n ? `${Math.round((v.ok / v.n) * 10000) / 100}%` : "no data" })) },
      ],
    },
  };
}

/* ─────────────────────────── agents ─────────────────────────── */

async function listAiAgents(runtime: ToolRuntime): Promise<ToolResult> {
  const { data } = await runtime.admin
    .from("ai_agents")
    .select("id, name, client, status, scopes, created_at, approved_at, revoked_at, token_last_rotated_at")
    .eq("organization_id", runtime.scope.organizationId)
    .order("created_at", { ascending: false });
  const rows = (data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    client: row.client as string,
    status: row.status as string,
    scopes: row.scopes ?? [],
    created_at: row.created_at as string,
    approved_at: (row.approved_at as string | null) ?? null,
    revoked_at: (row.revoked_at as string | null) ?? null,
  }));
  return {
    ok: true,
    data: { agents: rows, count: rows.length },
    summary: `${rows.length} external agent credential(s) registered; ${rows.filter((r) => r.status === "approved").length} approved.`,
  };
}

/**
 * Registers an external agent credential through the SAME infrastructure Agent
 * Management uses (`createAgent`), so the AI cannot invent a parallel, weaker
 * registration path.
 *
 * Least privilege is enforced here rather than trusted from the request:
 *   - the requested permissions are intersected with what the OWNER actually
 *     holds, so an agent can never be granted more than the person it acts for;
 *   - when nothing is requested the agent gets read-only discovery plus the
 *     ability to draft, which is the smallest set that is still useful;
 *   - approval is immediate only when the caller owns the credential, exactly
 *     as the dashboard requires.
 *
 * The token is returned once, in this response only. It is never written to the
 * activity journal, the preview block or any log.
 */
async function registerAiAgent(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const name = boundedString(args.name, "name", 120, 2);
  const client = String(args.client ?? "custom");
  if (!AGENT_CLIENTS.includes(client as (typeof AGENT_CLIENTS)[number])) {
    throw new ToolError("invalid_arguments", `"client" must be one of ${AGENT_CLIENTS.join(", ")}.`);
  }

  // The owner defaults to the caller. Naming someone else is allowed (a manager
  // onboarding a colleague) but that credential must wait for approval — the
  // same rule the dashboard applies.
  let ownerId = runtime.actor.userId;
  const ownerEmail = optionalString(args.owner_email, 320)?.toLowerCase();
  if (ownerEmail && ownerEmail !== (runtime.actor.userEmail ?? "").toLowerCase()) {
    const { data: membershipRows } = await runtime.admin
      .from("organization_members")
      .select("user_id, profile:profiles(email)")
      .eq("organization_id", runtime.scope.organizationId)
      .eq("status", "active");
    const match = ((membershipRows ?? []) as unknown as { user_id: string; profile: { email: string | null } | null }[]).find(
      (row) => (row.profile?.email ?? "").toLowerCase() === ownerEmail,
    );
    if (!match) {
      throw new ToolError(
        "invalid_arguments",
        `"${ownerEmail}" is not an active member of this organization, so a credential for them could never be used.`,
      );
    }
    ownerId = match.user_id;
  }

  // Ask the platform what the owner may do, then keep only requested keys the
  // owner really holds. A permission the owner lacks is dropped, not granted.
  // The engine always resolves this (falling back to the same hasPermission the
  // caller already proved), so a missing resolver is a wiring bug, not input.
  const checkPermission = runtime.hasPermissionFor ?? ((permission: string) => runtime.authorize!(permission));
  const requested = String(args.allowed_permissions ?? "")
    .split(/[\s,]+/)
    .map((key) => key.trim())
    .filter((key) => key && isKnownPermission(key));

  const held: string[] = [];
  for (const permission of requested.length ? requested : DEFAULT_AGENT_PERMISSIONS) {
    const allowed = await checkPermission(permission);
    if (allowed) held.push(permission);
  }
  const refused = requested.filter((permission) => !held.includes(permission));
  if (!held.length) {
    throw new ToolError(
      "permission_denied",
      "None of the requested permissions are held by the agent's owner, so the credential would be powerless. Ask an administrator to grant them first.",
    );
  }

  const autoApprove = ownerId === runtime.actor.userId;
  const created = await createAgent(runtime.admin, {
    organizationId: runtime.scope.organizationId,
    name,
    description: optionalString(args.description, 2000),
    client: client as (typeof AGENT_CLIENTS)[number],
    ownerId,
    allowedPermissions: held,
    // Everything else is denied explicitly, so a later role change cannot widen
    // an existing credential without someone editing it.
    deniedPermissions: refused,
    rateLimitPerMinute: optionalNumber(args.rate_limit_per_minute, "rate_limit_per_minute", 1, 600) ?? 60,
    dailyCallLimit: optionalNumber(args.daily_call_limit, "daily_call_limit", 1, 1_000_000) ?? 2000,
    autoApprove,
    createdBy: runtime.actor.userId,
  });

  const status = created.agent.status;
  return {
    ok: true,
    data: {
      agent_id: created.agent.id,
      name: created.agent.name,
      client: created.agent.client,
      status,
      allowed_permissions: held,
      denied_permissions: refused,
      owner_id: ownerId,
      token: created.token,
      token_shown_once: true,
      endpoints: {
        rest: `${runtime.publicBaseUrl ?? ""}/api/ai/v1`,
        mcp: `${runtime.publicBaseUrl ?? ""}/api/mcp`,
      },
    },
    summary:
      `Registered agent "${created.agent.name}" (${created.agent.client}) with ${held.length} permission(s); status: ${status}. ` +
      "Copy the token now — it is shown once and cannot be retrieved again.",
    preview: {
      kind: "agent",
      title: `Agent "${created.agent.name}"`,
      sections: [
        {
          heading: "Credential",
          rows: [
            { label: "Status", value: status },
            { label: "Client", value: created.agent.client },
            { label: "Token prefix", value: created.token.slice(0, 18) },
            { label: "Owner", value: ownerId === runtime.actor.userId ? "you" : ownerEmail ?? ownerId },
          ],
        },
        { heading: "Permitted permissions", bullets: held },
        ...(refused.length ? [{ heading: "Not granted (owner lacks them)", bullets: refused }] : []),
      ],
    },
    links: [{ label: "Open Agent Management", href: "/dashboard/ai/agents" }],
  } as ToolResult;
}

async function revokeAiAgent(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const agentId = requireUuid(args.agent_id, "agent_id");
  const reason = boundedString(args.reason, "reason", 500, 3);
  if (args.confirm !== true) throw new ToolError("invalid_arguments", "\"confirm\" must be true to revoke an agent.");
  const agent = await requireOwned<Record<string, unknown>>(runtime, "ai_agents", agentId, "id, name, status");
  if (agent.status === "revoked") throw new ToolError("conflict", "That agent is already revoked.");
  const { error } = await runtime.admin.rpc("ai_revoke_agent", { p_agent_id: agentId, p_reason: reason });
  if (error) throw new ToolError("internal", "The agent could not be revoked. Its credential may still be valid; check Agent Management.");
  return {
    ok: true,
    data: { agent_id: agentId, name: agent.name, status: "revoked", reason },
    summary: `Revoked "${agent.name as string}". Its credential stops working immediately.`,
  };
}

/* ─────────────────────── school management ─────────────────────── */

/**
 * The school's live structure.
 *
 * Read through `runtime.admin` deliberately. The caller is already
 * authenticated, the organization is resolved server-side from the agent or
 * session, and every query is scoped by it — reading through a policy-bound
 * client here would only hide rows the caller is entitled to see, and would
 * present a partial school as the whole one.
 */
async function getSchoolStructure(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const { loadSchoolStructure } = await import("../services/schoolStructure");
  const structure = await loadSchoolStructure(runtime.admin, runtime.scope.organizationId);
  const includeCounts = args.include_counts !== false;

  const summary = [
    `${structure.organization.name}: ${structure.classes.length} class(es), ${structure.subjects.length} subject(s), ${structure.teachers.length} teacher(s)`,
    includeCounts ? `${structure.counts.students} student(s)` : null,
    structure.notes.length ? "Some lists could not be read (see notes)." : null,
  ]
    .filter(Boolean)
    .join("; ");

  return {
    ok: true,
    data: {
      organization: structure.organization,
      years: structure.years,
      grades: structure.grades,
      classes: structure.classes,
      subjects: structure.subjects,
      teachers: structure.teachers,
      ...(includeCounts ? { counts: structure.counts } : {}),
      notes: structure.notes,
    },
    summary,
  };
}

async function listStudents(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const limit = optionalNumber(args.limit, "limit", 1, 200) ?? 50;
  const query = optionalString(args.query, 120);
  const status = typeof args.status === "string" ? args.status : null;
  const classId = typeof args.class_id === "string" ? args.class_id : null;

  // Filtering by class goes through the enrollment table rather than the student
  // row, because a student's placement is the enrollment, not a column.
  let studentIdsForClass: string[] | null = null;
  if (classId) {
    const { data, error } = await runtime.admin
      .from("student_enrollments")
      .select("student_id")
      .eq("organization_id", runtime.scope.organizationId)
      .eq("class_id", classId)
      .eq("status", "active");
    if (error) throw new ToolError("internal", `Students in that class could not be read: ${error.message}`);
    studentIdsForClass = (data ?? []).map((row) => (row as { student_id: string }).student_id);
    if (!studentIdsForClass.length) {
      return { ok: true, data: { students: [], count: 0 }, summary: "No students are enrolled in that class." };
    }
  }

  let builder = runtime.admin
    .from("students")
    .select("id, full_name, email, student_ref, status")
    .eq("organization_id", runtime.scope.organizationId)
    .order("full_name")
    .limit(limit);
  if (status) builder = builder.eq("status", status);
  if (studentIdsForClass) builder = builder.in("id", studentIdsForClass);
  if (query) builder = builder.or(`full_name.ilike.%${query}%,email.ilike.%${query}%,student_ref.ilike.%${query}%`);

  const { data, error } = await builder;
  if (error) throw new ToolError("internal", `Students could not be read: ${error.message}`);

  const students = (data ?? []) as Record<string, unknown>[];
  return {
    ok: true,
    data: { students, count: students.length },
    summary: students.length
      ? `${students.length} student(s) found${query ? ` matching "${query}"` : ""}.`
      : "No students matched.",
  };
}

async function getStudent(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const studentId = typeof args.student_id === "string" ? args.student_id : null;
  const reference = optionalString(args.reference, 60);
  if (!studentId && !reference) {
    throw new ToolError("invalid_arguments", "Give either student_id or reference.");
  }

  let builder = runtime.admin
    .from("students")
    .select("id, full_name, email, student_ref, gender, date_of_birth, phone, guardian_name, guardian_contact, status")
    .eq("organization_id", runtime.scope.organizationId);
  builder = studentId ? builder.eq("id", requireUuid(studentId, "student_id")) : builder.ilike("student_ref", reference as string);

  const { data, error } = await builder.maybeSingle();
  if (error) throw new ToolError("internal", `That student could not be read: ${error.message}`);
  if (!data) throw new ToolError("not_found", "No student with that id or reference exists in this school.");

  const { data: enrollment } = await runtime.admin
    .from("student_enrollments")
    .select("class_id, academic_year_id, status, classes(name)")
    .eq("organization_id", runtime.scope.organizationId)
    .eq("student_id", data.id as string)
    .eq("status", "active")
    .maybeSingle();
  const row = enrollment as { class_id: string | null; classes?: { name?: string } | null } | null;

  return {
    ok: true,
    data: {
      ...data,
      class_id: row?.class_id ?? null,
      class_name: row?.classes?.name ?? null,
    },
    summary: `${data.full_name as string}${row?.classes?.name ? ` — ${row.classes.name}` : ""} (${data.status as string}).`,
    links: [{ label: "Open the student", href: `/dashboard/students/${data.id as string}` }],
  };
}

/** The school's classes, with their year and current enrollment. */
async function listClasses(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const limit = optionalNumber(args.limit, "limit", 1, 200) ?? 50;
  const query = optionalString(args.query, 120);
  const status = typeof args.status === "string" ? args.status : null;
  const yearId = typeof args.academic_year_id === "string" ? requireUuid(args.academic_year_id, "academic_year_id") : null;

  let builder = runtime.admin
    .from("classes")
    .select("id, name, level, academic_year_id, status, academic_years(name)")
    .eq("organization_id", runtime.scope.organizationId)
    .order("name")
    .limit(limit);
  if (status) builder = builder.eq("status", status);
  if (yearId) builder = builder.eq("academic_year_id", yearId);
  if (query) builder = builder.ilike("name", `%${query}%`);

  const { data, error } = await builder;
  if (error) throw new ToolError("internal", `Classes could not be read: ${error.message}`);
  const rows = (data ?? []) as Record<string, unknown>[];
  if (!rows.length) {
    return { ok: true, data: { classes: [], count: 0 }, summary: "No classes matched." };
  }

  // One query for the counts, rather than one per class: a school with 60 classes
  // should not turn a listing into 60 round trips.
  const ids = rows.map((row) => row.id as string);
  const { data: enrollments } = await runtime.admin
    .from("student_enrollments")
    .select("class_id")
    .eq("organization_id", runtime.scope.organizationId)
    .eq("status", "active")
    .in("class_id", ids);
  const counts = new Map<string, number>();
  for (const row of (enrollments ?? []) as { class_id: string }[]) {
    counts.set(row.class_id, (counts.get(row.class_id) ?? 0) + 1);
  }

  const classes = rows.map((row) => ({
    id: row.id,
    name: row.name,
    level: row.level ?? null,
    status: row.status,
    academic_year: (row.academic_years as { name?: string } | null)?.name ?? null,
    students: counts.get(row.id as string) ?? 0,
  }));

  return {
    ok: true,
    data: { classes, count: classes.length },
    summary: `${classes.length} class(es)${query ? ` matching "${query}"` : ""}, ${classes.reduce((sum, c) => sum + c.students, 0)} active enrollment(s).`,
  };
}

/** The subjects this school teaches, and how many teachers hold each. */
async function listSubjects(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const limit = optionalNumber(args.limit, "limit", 1, 200) ?? 100;
  const query = optionalString(args.query, 120);

  let builder = runtime.admin
    .from("subjects")
    .select("id, name, code")
    .eq("organization_id", runtime.scope.organizationId)
    .order("name")
    .limit(limit);
  if (query) builder = builder.ilike("name", `%${query}%`);

  const { data, error } = await builder;
  if (error) throw new ToolError("internal", `Subjects could not be read: ${error.message}`);
  const rows = (data ?? []) as { id: string; name: string; code: string | null }[];
  if (!rows.length) {
    return { ok: true, data: { subjects: [], count: 0 }, summary: "No subjects matched." };
  }

  const ids = rows.map((row) => row.id);
  const [{ data: assignments }, { data: links }] = await Promise.all([
    runtime.admin
      .from("teaching_assignments")
      .select("subject_id")
      .eq("organization_id", runtime.scope.organizationId)
      .eq("role", "subject_teacher")
      .in("subject_id", ids),
    runtime.admin
      .from("class_subjects")
      .select("subject_id, class_id")
      .in("subject_id", ids),
  ]);
  const teachers = new Map<string, number>();
  for (const row of (assignments ?? []) as { subject_id: string | null }[]) {
    if (row.subject_id) teachers.set(row.subject_id, (teachers.get(row.subject_id) ?? 0) + 1);
  }
  const classes = new Map<string, number>();
  for (const row of (links ?? []) as { subject_id: string; class_id: string }[]) {
    classes.set(row.subject_id, (classes.get(row.subject_id) ?? 0) + 1);
  }

  const subjects = rows.map((row) => ({
    id: row.id,
    name: row.name,
    code: row.code,
    teachers: teachers.get(row.id) ?? 0,
    classes: classes.get(row.id) ?? 0,
  }));

  return {
    ok: true,
    data: { subjects, count: subjects.length },
    // A subject with no teacher is a real answer to "who can mark this?" and is
    // worth saying out loud rather than leaving to be counted.
    summary: `${subjects.length} subject(s): ${subjects.map((s) => `${s.name} (${s.teachers} teacher(s))`).join(", ")}.`,
  };
}

/**
 * Moves a student between classes through the SAME service the dashboard uses.
 *
 * The service owns the rule — end the other active enrollment in the same year,
 * mark it transferred, write the audit. This handler only binds the agent's
 * identity to it, exactly as `create_student` binds to the registration service.
 */
/**
 * Creating the structure everything else hangs from.
 *
 * There were no tools for this, so the assistant could read the class list but
 * never add to it — an operator that can only look. Both handlers check the
 * caller's own permission through the same `canOperate` the dashboard uses, and
 * both scope the write to `runtime.scope.organizationId`, so an agent bound to
 * one school cannot create structure in another.
 *
 * The form's action (`saveClassInline`) is not reused directly because it
 * resolves the caller from a browser cookie; an agent authenticated by token
 * has no cookie. The permission check, the tenant scoping and the audit event
 * are the same ones, applied to the resolved actor.
 */
async function createClassTool(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  if (args.confirm !== true) {
    throw new ToolError("invalid_arguments", `"confirm" must be true; confirm the details with a human first.`);
  }
  const name = boundedString(args.name, "name", 120);
  const code = optionalString(args.code, 40) ?? null;
  const academicYearId = optionalUuid(args.academic_year_id, "academic_year_id");
  const levelId = optionalUuid(args.level_id, "level_id");
  const capacity = args.capacity === undefined ? null : finiteNumber(args.capacity, "capacity", 1, 1000);

  const sessionCtx = await buildSessionContext(runtime);
  const { canOperateWithClient } = await import("../operationalAccess");
  const allowed = await canOperateWithClient(runtime.admin, sessionCtx, runtime.scope.organizationId, "classes.create", "classes");
  if (!allowed) throw new ToolError("permission_denied", "You are not allowed to create classes in this school.");

  // Referenced rows must belong to this school, or the class would point across
  // a tenant boundary.
  if (academicYearId) {
    const { data } = await runtime.admin
      .from("academic_years")
      .select("id")
      .eq("id", academicYearId)
      .eq("organization_id", runtime.scope.organizationId)
      .maybeSingle();
    if (!data) throw new ToolError("not_found", "That academic year does not belong to this school.");
  }
  if (levelId) {
    const { data } = await runtime.admin
      .from("education_levels")
      .select("id")
      .eq("id", levelId)
      .eq("organization_id", runtime.scope.organizationId)
      .maybeSingle();
    if (!data) throw new ToolError("not_found", "That education level does not belong to this school.");
  }

  const { data: created, error } = await runtime.admin
    .from("classes")
    .insert({
      organization_id: runtime.scope.organizationId,
      name,
      code,
      academic_year_id: academicYearId,
      level_id: levelId,
      ...(capacity !== null ? { capacity } : {}),
      status: "active",
    })
    .select("id, name, code")
    .single();
  if (error || !created) {
    if (error?.code === "23505") {
      return { ok: false, error: { code: "conflict", message: "A class with that code already exists in this school." }, data: {}, summary: "A class with that code already exists." };
    }
    return { ok: false, error: { code: "internal", message: error?.message ?? "The class could not be created." }, data: {}, summary: "The class could not be created." };
  }

  const { audit } = await import("../admin");
  await audit(
    { user: { id: runtime.actor.userId } } as never,
    "class.created_by_ai",
    "classes",
    String(created.id),
    runtime.scope.organizationId,
    { name, via: "assistant" },
  );

  return {
    ok: true,
    data: { class_id: created.id, name: created.name, code: created.code },
    summary: `Created the class ${created.name}. Students can now be enrolled in it, and attendance and assessments can be scoped to it.`,
    links: [{ label: "Open classes", href: "/dashboard/academics/classes" }],
  };
}

async function createSubjectTool(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  if (args.confirm !== true) {
    throw new ToolError("invalid_arguments", `"confirm" must be true; confirm the name with a human first.`);
  }
  const name = boundedString(args.name, "name", 120);
  const code = optionalString(args.code, 40) ?? null;

  const sessionCtx = await buildSessionContext(runtime);
  const { canOperateWithClient } = await import("../operationalAccess");
  const allowed = await canOperateWithClient(runtime.admin, sessionCtx, runtime.scope.organizationId, "classes.create", "subjects");
  if (!allowed) throw new ToolError("permission_denied", "You are not allowed to create subjects in this school.");

  const { data: existing } = await runtime.admin
    .from("subjects")
    .select("id, name")
    .eq("organization_id", runtime.scope.organizationId)
    .ilike("name", name)
    .maybeSingle();
  if (existing) {
    return {
      ok: false,
      error: { code: "conflict", message: `This school already has a subject called ${existing.name}.` },
      data: { subject_id: existing.id },
      summary: `This school already has a subject called ${existing.name}; nothing was created.`,
    };
  }

  const { data: created, error } = await runtime.admin
    .from("subjects")
    .insert({ organization_id: runtime.scope.organizationId, name, code })
    .select("id, name")
    .single();
  if (error || !created) {
    return { ok: false, error: { code: "internal", message: error?.message ?? "The subject could not be created." }, data: {}, summary: "The subject could not be created." };
  }

  const { audit } = await import("../admin");
  await audit(
    { user: { id: runtime.actor.userId } } as never,
    "subject.created_by_ai",
    "subjects",
    String(created.id),
    runtime.scope.organizationId,
    { name, via: "assistant" },
  );

  return {
    ok: true,
    data: { subject_id: created.id, name: created.name },
    summary: `Added ${created.name} to the subject catalogue.`,
    links: [{ label: "Open subjects", href: "/dashboard/subjects" }],
  };
}

/**
 * Diagnosing the school.
 *
 * Read-only, and deliberately so: a diagnostic that also repairs is a
 * diagnostic nobody can trust, because every run changes the thing it claims to
 * measure. The agent reads here, then calls the ordinary repair tool (or tells
 * the user which screen owns it), then calls this again to compare.
 */
async function diagnoseSchoolTool(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const requested = optionalString(args.check, 400);
  const only = requested
    ? requested.split(",").map((value) => value.trim()).filter(Boolean)
    : undefined;

  const { diagnoseSchool, DIAGNOSTIC_CHECK_KEYS } = await import("../services/schoolDiagnostics");
  if (only?.length) {
    const unknown = only.filter((key) => !DIAGNOSTIC_CHECK_KEYS.includes(key));
    if (unknown.length) {
      throw new ToolError(
        "invalid_arguments",
        `Unknown check(s): ${unknown.join(", ")}. Available: ${DIAGNOSTIC_CHECK_KEYS.join(", ")}.`,
      );
    }
  }

  const report = await diagnoseSchool(
    { supabase: runtime.admin, organizationId: runtime.scope.organizationId },
    only,
  );

  const problems = report.findings.filter((finding) => finding.status !== "ok");
  const summary = problems.length
    ? `${problems.length} of ${report.summary.checks} checks need attention: ${problems.map((p) => p.title).join("; ")}.`
    : report.summary.unknown > 0
      ? `${report.summary.unknown} check(s) could not run — that is not a clean result.`
      : `All ${report.summary.checks} checks ran and passed.`;

  return {
    ok: true,
    data: {
      healthy: report.healthy,
      summary: report.summary,
      findings: report.findings,
      ran_at: report.ranAt,
    },
    summary,
    links: problems
      .map((p) => p.suggestedFix?.href)
      .filter((href): href is string => Boolean(href))
      .slice(0, 3)
      .map((href) => ({ label: "Open the screen that repairs this", href })),
  };
}

/**
 * Assessments and homework.
 *
 * Homework is already a first-class assessment category in this platform — it
 * scores, consolidates and audits exactly like a class test. So there is no
 * separate homework tool here: "set a homework task" and "create an assessment"
 * are the same operation, and inventing a second one would be the duplicate
 * system the brief forbids.
 *
 * Both handlers bind to `assessmentContributionsServer`, which performs its own
 * authorizeAssessmentActor check. That check runs against a SessionContext
 * built from the acting user, so an agent cannot borrow the executor's
 * permissions to write a grade.
 */
/**
 * Creates a competition as a DRAFT.
 *
 * Mirrors the admin action's draft creation, deliberately thinner: no access
 * code and no registrations — those are administrator steps on the Competitions
 * pages. The status is written as `draft` here and cannot be anything else, so
 * an AI write never opens registration or publishes a competition.
 */
/**
 * Creates a competition as a DRAFT, with its phases and its questions.
 *
 * Mirrors the admin draft creation, deliberately thinner: no access code and no
 * registrations — those are administrator steps on the Competitions pages. The
 * status is written as `draft` here and cannot be anything else, so an AI write
 * never opens registration or publishes a competition.
 *
 * Questions come from the existing Evalora authoring mechanism — the same
 * `saveQuestionForActor` / `savePaperForActor` path the examination builder
 * uses — so bank validation, plan limits and permissions all apply. Each phase
 * declares its exact question count; the handler generates exactly that many
 * and refuses to write anything structural if the generator cannot honour it.
 */
async function createCompetition(runtime: ToolRuntime, rawArgs: Record<string, unknown>): Promise<ToolResult> {
  // Every surface enters through the same normalization the planner applies:
  // a caller (or model) that says `name`/`level`, or phases with `name`/
  // `questions`, is corrected to the declared property names. Never guessed,
  // never silently dropped.
  const declaredProps =
    ((getTool("create_competition")!.input ?? {}) as { properties?: Record<string, never> }).properties ?? {};
  const args = normalizeDeclaredArgs(rawArgs, declaredProps);
  // A missing title is a question, never a raw "title is required" error and
  // never a partial creation — on every surface, including direct tool calls.
  if (args.title === undefined || args.title === null || String(args.title).trim() === "") {
    throw new ToolError(
      "invalid_arguments",
      "What should the competition be called? Give me its title and I will create the draft.",
    );
  }
  const title = boundedString(args.title, "title", 160, 2);
  const description = optionalString(args.description, 1000) ?? null;
  const category = (optionalString(args.category, 40) ?? "general").toLowerCase();
  const educationLevel = optionalString(args.education_level, 40) ?? null;
  const gradeLabel = optionalString(args.grade_label, 80) ?? null;

  // ── Class catalogue ─────────────────────────────────────────────────
  // The level must name a REAL class of this school. An unknown label (say a
  // level from another catalogue) is never mapped to a "nearest" class: the
  // user is asked which class they mean, with the school's actual classes.
  let classId: string | null = null;
  if (gradeLabel) {
    const { data: classRows, error: classErr } = await runtime.admin
      .from("classes")
      .select("id, name")
      .eq("organization_id", runtime.scope.organizationId)
      .limit(500);
    if (classErr) throw new ToolError("internal", `The class catalogue could not be read: ${classErr.message}`);
    const catalogue = (classRows ?? []) as { id: string; name: string | null }[];
    const wanted = gradeLabel.trim().toLowerCase();
    const match = catalogue.find((c) => String(c.name ?? "").trim().toLowerCase() === wanted);
    if (!match) {
      const labels = catalogue.map((c) => (c.name ?? "").trim()).filter(Boolean);
      throw new ToolError(
        "invalid_arguments",
        labels.length
          ? `\u00ab${gradeLabel}\u00bb is not a class in this school. Which class do you mean? The classes are: ${labels.join(", ")}.`
          : `This school has no class called \u00ab${gradeLabel}\u00bb, and no classes are defined yet. Create the class first, or omit the level.`,
      );
    }
    classId = match.id;
  }
  const format = optionalString(args.format, 40) ?? "live_synchronous";
  const FORMATS = new Set([
    "live_synchronous",
    "scheduled_individual",
    "online_examination",
    "school_vs_school",
    "individual_ranking",
    "team",
  ]);
  if (!FORMATS.has(format)) {
    throw new ToolError("invalid_arguments", `Unknown competition format "${format}". Use one of: ${[...FORMATS].join(", ")}.`);
  }
  // Visibility is an explicit parameter and is written to the row; the default
  // is private, and visibility never implies publication — status stays draft.
  const visibility = optionalString(args.visibility, 20) ?? "private";
  if (!["private", "unlisted", "public"].includes(visibility)) {
    throw new ToolError(
      "invalid_arguments",
      `\u00ab${visibility}\u00bb is not a visibility I can set. Should the draft be private, unlisted or public?`,
    );
  }
  const startsAt = optionalString(args.starts_at, 40) ?? null;
  const endsAt = optionalString(args.ends_at, 40) ?? null;
  for (const [field, value] of [["starts_at", startsAt], ["ends_at", endsAt]] as const) {
    if (value && Number.isNaN(Date.parse(value))) {
      throw new ToolError("invalid_arguments", `"${field}" must be an ISO 8601 date or time, e.g. 2026-03-01T09:00:00Z.`);
    }
  }
  if (startsAt && endsAt && new Date(endsAt) < new Date(startsAt)) {
    throw new ToolError("invalid_arguments", "The competition cannot end before it starts.");
  }
  const maxParticipants = optionalNumber(args.max_participants, "max_participants", 1, 100000);

  // ── Phases ───────────────────────────────────────────────────────────
  // A single phase is the ordinary case; the structure is never forced. The
  // phase keys follow the closed vocabulary of `competition_event_phases`
  // (see src/lib/competitions/phases.ts), in competition order — the
  // tie-breaker is reserved: it is created on demand by organizers only.
  const PHASE_KEYS = ["elimination", "quarter_final", "semi_final", "final", "grand_final"] as const;
  const rawPhases = Array.isArray(args.phases) ? (args.phases as unknown[]).filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === "object") : [];
  if (rawPhases.length > PHASE_KEYS.length) {
    throw new ToolError("invalid_arguments", `A competition can declare at most ${PHASE_KEYS.length} phases (the tie-breaker is created on demand, not declared).`);
  }
  const phases = rawPhases.map((phase, index) => {
    if (phase.title === undefined || phase.title === null || String(phase.title).trim() === "") {
      throw new ToolError("invalid_arguments", `What should phase ${index + 1} be called? Give me its name.`);
    }
    const phaseTitle = boundedString(phase.title, `phases[${index}].title`, 160, 2);
    const phaseType = optionalString(phase.phase_type, 40) ?? "examination";
    if (!["examination", "live_competition"].includes(phaseType)) {
      throw new ToolError("invalid_arguments", `Unknown phase type "${phaseType}" for phase "${phaseTitle}". Use examination or live_competition.`);
    }
    const questionCountRaw = phase.max_questions;
    if (questionCountRaw === undefined || questionCountRaw === null || questionCountRaw === "") {
      throw new ToolError(
        "invalid_arguments",
        `How many questions should phase \u00ab${phaseTitle}\u00bb run? Give me an exact count (1\u201360) and I will create everything in one go.`,
      );
    }
    const questionCount = optionalNumber(questionCountRaw, `phases[${index}].max_questions`, 1, 60);
    if (questionCount == null) {
      throw new ToolError("invalid_arguments", `phases[${index}].max_questions must be an exact question count (1\u201360).`);
    }
    const topics = (Array.isArray(phase.topics) ? (phase.topics as unknown[]) : [])
      .filter((t): t is TopicKey => typeof t === "string" && TOPIC_CATALOG.some((c) => c.key === t));
    return {
      title: phaseTitle,
      phaseType,
      questionCount,
      topics,
      phaseKey: PHASE_KEYS[index],
      sort: index + 1,
    };
  });

  // ── Questions: the existing Evalora authoring mechanism ──────────────
  // The acting human's session is rebuilt from their verified membership: the
  // authoring services need a SessionContext, and an agent must never supply
  // one of its own (the same rule the examination builder follows).
  const { sessionContextForUser } = await import("../auth");
  const session = await sessionContextForUser(runtime.admin, runtime.actor.userId, runtime.scope.organizationId);
  if (!session) throw new ToolError("permission_denied", "The acting user is not an active member of this organization.");
  const authoringActor = {
    ctx: session,
    organizationId: runtime.scope.organizationId,
    supabase: runtime.supabase,
    // Present only on the external-agent path, exactly as the exam builder.
    authorize: runtime.authorize,
  };

  const questionIdsByPhase: string[][] = [];
  const allQuestionIds: string[] = [];
  if (phases.length) {
    const { saveQuestionForActor } = await import("../services/questionAuthoring");
    for (const phase of phases) {
      const built = buildExamPlan({
        title: phase.title,
        durationMinutes: 30,
        questionCount: phase.questionCount,
        topics: phase.topics.length ? phase.topics : topicsForGrade(gradeOrderFromLabel(gradeLabel ?? undefined)),
        // One flat section so the generator's count is exact for any number,
        // including small ones the default section split would round up.
        sections: [{ id: "A", title: "Q", share: 1 }],
        seed: `${title}|${phase.title}|${phase.questionCount}|competition`,
        gradeLabel: gradeLabel ?? undefined,
      });
      // The exact count is a requirement, not a hope: a phase promised 20
      // questions must not ship with 17 and a silent gap.
      if (built.plan.questions.length !== phase.questionCount) {
        throw new ToolError(
          "internal",
          `The generator produced ${built.plan.questions.length} of the ${phase.questionCount} questions promised for phase "${phase.title}", so nothing was created.`,
        );
      }
      const ids: string[] = [];
      for (const question of built.plan.questions) {
        const config: Record<string, unknown> = { ...(question.config ?? {}) };
        if (question.type === "assess_parts" && question.parts?.length) config.parts = question.parts;
        if (question.type === "open_ended" && question.markingCriteria) config.marking_criteria = question.markingCriteria;
        if (question.topic) config.topic_label = question.topic;
        const saved = await saveQuestionForActor(
          {
            type: question.type as QuestionPayload["type"],
            prompt: question.prompt,
            explanation: question.explanation,
            points: Number(question.points),
            difficulty: question.difficulty,
            topic: question.topic,
            subtopic: question.subtopic,
            status: "draft",
            config,
            options: (question.options ?? []).map((o) => ({ label: o.label, is_correct: o.is_correct })),
          },
          authoringActor,
        );
        if ("error" in saved) {
          throw new ToolError(
            "internal",
            `A generated question for phase "${phase.title}" was refused (${saved.error})${ids.length ? ` after ${ids.length} were saved as drafts in the bank` : ""}, so the competition was not created.`,
          );
        }
        ids.push(saved.id);
      }
      if (ids.length !== phase.questionCount) {
        throw new ToolError("internal", `Phase "${phase.title}" kept ${ids.length} of ${phase.questionCount} saved questions, so nothing was created.`);
      }
      questionIdsByPhase.push(ids);
      allQuestionIds.push(...ids);
    }
  }

  // ── The paper that carries the questions ─────────────────────────────
  // A competition runs on a quiz/paper: the admin console counts the
  // competition's questions from the linked quiz. One section per phase keeps
  // each phase's share explicit in the paper structure.
  let quizId: string | null = null;
  if (allQuestionIds.length) {
    const { savePaperForActor } = await import("../services/paperAuthoring");
    const saved = await savePaperForActor(
      {
        title,
        description: description ?? undefined,
        status: "draft",
        randomize_questions: false,
        randomize_options: false,
        time_per_question_seconds: 60,
        question_ids: allQuestionIds,
        sections: phases.map((phase, index) => ({
          id: String.fromCharCode(65 + index),
          title: phase.title,
          questions: phase.questionCount,
          marks: 0,
        })),
        grade_label: gradeLabel ?? undefined,
        subject: category === "general" ? undefined : category,
      },
      authoringActor,
    );
    if ("error" in saved) {
      throw new ToolError("internal", `The competition paper was refused (${saved.error}); the generated questions remain as drafts in the question bank and the competition was not created.`);
    }
    quizId = saved.id;
  }

  // ── Structure: event, competition, phases ────────────────────────────
  let eventId: string | null = null;
  let competitionId: string | null = null;
  const cleanup = async () => {
    // Best-effort: the draft questions in the bank are kept (they are valid
    // bank items on their own, exactly as the quiz tool leaves them).
    try {
      if (competitionId) await runtime.admin.from("competitions").delete().eq("id", competitionId).eq("organization_id", runtime.scope.organizationId);
    } catch { /* best effort */ }
    try {
      if (eventId) await runtime.admin.from("competition_events").delete().eq("id", eventId).eq("organization_id", runtime.scope.organizationId);
    } catch { /* best effort */ }
    try {
      if (quizId) await runtime.admin.from("quizzes").delete().eq("id", quizId).eq("organization_id", runtime.scope.organizationId);
    } catch { /* best effort */ }
  };

  try {
    if (phases.length) {
      // The event name is unique per organization; a reused name gets a suffix
      // rather than failing the whole creation.
      let eventName = title;
      for (let attempt = 0; attempt < 2 && !eventId; attempt += 1) {
        const { data, error } = await runtime.admin
          .from("competition_events")
          .insert({
            organization_id: runtime.scope.organizationId,
            name: eventName,
            status: "draft",
            settings: {},
            created_by: runtime.actor.userId ?? null,
          })
          .select("id")
          .single();
        if (data && !error) eventId = data.id as string;
        else eventName = `${title} (${crypto.randomUUID().slice(0, 6)})`;
      }
      if (!eventId) throw new ToolError("internal", "The competition event could not be created, so nothing was written.");
    }

    const { data: competition, error: competitionError } = await runtime.admin
      .from("competitions")
      .insert({
        organization_id: runtime.scope.organizationId,
        title,
        description,
        category,
        format,
        education_level: educationLevel,
        starts_at: startsAt,
        ends_at: endsAt,
        max_participants: maxParticipants,
        visibility,
        // Draft is the only status this tool may write: publication is an
        // administrator action on the Competitions pages, never an AI write.
        status: "draft",
        created_by: runtime.actor.userId ?? null,
        settings: gradeLabel ? { grade_label: gradeLabel } : {},
        ...(classId ? { class_id: classId } : {}),
        ...(eventId ? { event_id: eventId } : {}),
        ...(quizId ? { quiz_id: quizId } : {}),
      })
      .select("id, title, status, visibility")
      .single();
    if (competitionError || !competition) {
      throw new ToolError("internal", competitionError?.message || "The competition could not be created.");
    }
    competitionId = competition.id as string;

    const phaseRows: { id: string; title: string; phase_key: string; max_questions: number }[] = [];
    if (phases.length) {
      const { data: rows, error: phasesError } = await runtime.admin
        .from("competition_event_phases")
        .insert(
          phases.map((phase) => ({
            event_id: eventId,
            phase_key: phase.phaseKey,
            phase_type: phase.phaseType,
            title: phase.title,
            status: "draft",
            max_questions: phase.questionCount,
            qualification_rule: {},
            sort: phase.sort,
          })),
        )
        .select("id, title, phase_key, max_questions");
      if (phasesError || !rows || rows.length !== phases.length) {
        throw new ToolError("internal", phasesError?.message || "The competition phases could not be created.");
      }
      phaseRows.push(...(rows as typeof phaseRows));
    }

    // ── Read back what production actually holds before reporting success ──
    // A successful response without persisted data is not a successful
    // operation: the counts reported to the user are re-read from the database,
    // and a creation that did not persist completely is an error that rolls
    // back — never a summary of rows that do not exist.
    const { data: savedCompetition, error: readCompetitionError } = await runtime.admin
      .from("competitions")
      .select("id, title, status, visibility")
      .eq("id", competitionId)
      .eq("organization_id", runtime.scope.organizationId)
      .maybeSingle();
    const { data: savedPhaseRowsRaw, error: readPhasesError } = eventId
      ? await runtime.admin
          .from("competition_event_phases")
          .select("id, title, phase_key, max_questions")
          .eq("event_id", eventId)
          .order("sort")
      : { data: [], error: null };
    const { data: savedLinkRows, error: readLinksError } = quizId
      ? await runtime.admin.from("quiz_questions").select("question_id").eq("quiz_id", quizId)
      : { data: [], error: null };
    const phasesRead = (savedPhaseRowsRaw ?? []) as typeof phaseRows;
    const verifiedQuestions = savedLinkRows?.length ?? 0;
    if (
      readCompetitionError ||
      readPhasesError ||
      readLinksError ||
      !savedCompetition ||
      phasesRead.length !== phases.length ||
      verifiedQuestions !== allQuestionIds.length
    ) {
      throw new ToolError(
        "internal",
        `The competition was written but reading it back did not match the request (competition ${savedCompetition ? "found" : "missing"}, phases ${phasesRead.length}/${phases.length}, linked questions ${verifiedQuestions}/${allQuestionIds.length}); it has been rolled back rather than reported as created.`,
      );
    }

    const totalQuestions = verifiedQuestions;
    return {
      ok: true,
      data: {
        id: competitionId,
        title,
        status: "draft",
        visibility,
        quiz_id: quizId,
        event_id: eventId,
        phases: phaseRows,
        question_count: totalQuestions,
        question_ids: allQuestionIds,
      },
      summary:
        `Created the draft competition \u201c${title}\u201d (visibility: ${savedCompetition.visibility})` +
        (phaseRows.length
          ? ` with ${phaseRows.length} phase(s): ${phaseRows.map((p) => `${p.title} \u2014 ${p.max_questions} question(s)`).join(", ")}. ${totalQuestions} question(s) were generated, saved as drafts in the question bank and attached to the competition paper.`
          : `. No phases or questions were requested.`) +
        ` Publication and registration stay closed \u2014 an administrator opens them from Admin \u2192 Competitions.` +
        (totalQuestions ? ` Verified in the database: ${totalQuestions} question(s) linked to the paper.` : ""),
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

async function createAssessmentTool(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  if (args.confirm !== true) {
    throw new ToolError("invalid_arguments", `"confirm" must be true; confirm the details with a human first.`);
  }
  const title = boundedString(args.title, "title", 160);
  const categoryKey = boundedString(args.category_key, "category_key", 40);
  const assessedOn = requireDate(args.assessed_on, "assessed_on");
  const maxScore = finiteNumber(args.max_score, "max_score", 0.5, 1000);
  const classId = optionalUuid(args.class_id, "class_id");
  const subjectId = optionalUuid(args.subject_id, "subject_id");
  const dueOn = args.due_on ? requireDate(args.due_on, "due_on") : null;
  if (dueOn && dueOn < assessedOn) {
    throw new ToolError("invalid_arguments", `"due_on" cannot be earlier than "assessed_on".`);
  }

  const sessionCtx = await buildSessionContext(runtime);
  const { createAssessment } = await import("../assessmentContributionsServer");
  const result = await createAssessment(runtime.admin, sessionCtx, runtime.scope.organizationId, {
    title,
    categoryKey,
    assessedOn,
    dueOn,
    maxScore,
    classId,
    subjectId,
    description: optionalString(args.description, 4000) ?? null,
    termLabel: optionalString(args.term_label, 120) ?? null,
    // The service creates every assessment as a draft. Publishing stays a human
    // decision, so nothing here can publish one by omission.
  });

  if (!result.ok) {
    const code =
      result.status === 403 ? "permission_denied" : result.status === 400 ? "invalid_arguments" : "internal";
    return { ok: false, error: { code, message: result.error }, data: {}, summary: result.error };
  }

  return {
    ok: true,
    data: { assessment_id: result.id, title, category_key: categoryKey, due_on: dueOn, max_score: maxScore },
    summary: `Created the ${categoryKey.replace(/_/g, " ")} "${title}"${dueOn ? `, due ${dueOn}` : ""}, as a draft. It can be scored and later consolidated into results.`,
    links: [{ label: "Open the assessment", href: `/dashboard/assessments/${result.id}` }],
  };
}

async function recordAssessmentScores(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  if (args.confirm !== true) {
    throw new ToolError("invalid_arguments", `"confirm" must be true; confirm the marks with a human first.`);
  }
  const assessmentId = requireUuid(args.assessment_id, "assessment_id");
  const rawEntries = Array.isArray(args.entries) ? args.entries : [];
  if (!rawEntries.length) throw new ToolError("invalid_arguments", `"entries" must list at least one student.`);

  const entries = rawEntries.map((entry, index) => {
    const row = (entry ?? {}) as Record<string, unknown>;
    return {
      studentId: requireUuid(row.student_id, `entries[${index}].student_id`),
      score: finiteNumber(row.score, `entries[${index}].score`, 0, 1000),
      comment: optionalString(row.comment, 1000) ?? null,
    };
  });

  const sessionCtx = await buildSessionContext(runtime);
  const { saveAssessmentScores } = await import("../assessmentContributionsServer");
  const result = await saveAssessmentScores(runtime.admin, sessionCtx, runtime.scope.organizationId, assessmentId, entries);

  if (!result.ok) {
    const code =
      result.status === 403 ? "permission_denied" : result.status === 404 ? "not_found" : result.status === 400 ? "invalid_arguments" : "internal";
    return { ok: false, error: { code, message: result.error }, data: {}, summary: result.error };
  }

  const skipped = result.skipped ?? [];
  const summary = skipped.length
    ? `Saved ${result.saved} mark(s). ${skipped.length} were refused: ${skipped.slice(0, 3).map((s) => s.error).join("; ")}.`
    : `Saved ${result.saved} mark(s) for that assessment.`;

  return {
    ok: true,
    data: { assessment_id: assessmentId, saved: result.saved, skipped },
    summary,
    links: [{ label: "Open the assessment", href: `/dashboard/assessments/${assessmentId}` }],
  };
}

/**
 * Attendance — read, record, lock.
 *
 * These bind the agent to the same `services/attendance` the dashboard form
 * uses, so "mark the class present" from a chat produces exactly the register a
 * teacher would have produced by hand: same roster rule, same locked-register
 * refusal, same audit event. The handler's only job is to translate the tool's
 * arguments and map the service's failure vocabulary onto the tool error codes
 * an agent can branch on.
 */
const ATTENDANCE_SLOTS = ["morning", "afternoon"] as const;
type AttendanceSlotArg = (typeof ATTENDANCE_SLOTS)[number];

function requireSlot(value: unknown): AttendanceSlotArg {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (text !== "morning" && text !== "afternoon") {
    throw new ToolError("invalid_arguments", `"session_slot" must be "morning" or "afternoon".`);
  }
  return text;
}

function requireDate(value: unknown, field: string): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new ToolError("invalid_arguments", `"${field}" must be a date in YYYY-MM-DD form.`);
  }
  const parsed = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
    throw new ToolError("invalid_arguments", `"${field}" is not a real calendar date.`);
  }
  return text;
}

function attendanceFailure(result: { failure?: string; detail?: string }): ToolResult {
  const message =
    result.failure === "class_not_found"
      ? "No class with that id belongs to this school."
      : result.failure === "session_locked"
        ? "That register is locked, so it cannot be edited until it is unlocked."
        : result.failure === "student_not_enrolled"
          ? (result.detail ?? "One or more students are not enrolled in that class.")
          : result.failure === "invalid_status"
            ? (result.detail ?? "One of the statuses is not valid.")
            : (result.detail ?? "The register could not be saved.");
  const code =
    result.failure === "class_not_found"
      ? "not_found"
      : result.failure === "session_locked"
        ? "conflict"
        : result.failure === "student_not_enrolled" || result.failure === "invalid_status"
          ? "invalid_arguments"
          : "internal";
  return { ok: false, error: { code, message }, data: {}, summary: message };
}

async function readAttendanceRegister(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const classId = requireUuid(args.class_id, "class_id");
  const sessionDate = requireDate(args.session_date, "session_date");
  const sessionSlot = requireSlot(args.session_slot ?? "morning");

  const { loadRegister } = await import("../services/attendance");
  const register = await loadRegister(runtime.admin, {
    organizationId: runtime.scope.organizationId,
    classId,
    sessionDate,
    sessionSlot,
  });
  if (!register.ok) {
    const message =
      register.failure === "class_not_found"
        ? "No class with that id belongs to this school."
        : (register.detail ?? "The register could not be read.");
    return { ok: false, error: { code: register.failure === "class_not_found" ? "not_found" : "invalid_arguments", message }, data: {}, summary: message };
  }

  const absent = register.roster.filter((row) => row.status === "absent").map((row) => row.full_name);
  const late = register.roster.filter((row) => row.status === "late").map((row) => row.full_name);
  const taken = register.status !== undefined && register.sessionId !== undefined;
  const summary = taken
    ? `${register.className} ${sessionDate} ${sessionSlot}: ${register.totals.present} present, ${register.totals.absent} absent, ${register.totals.late} late, ${register.totals.excused} excused.` +
      (absent.length ? ` Absent: ${absent.join(", ")}.` : "") +
      (late.length ? ` Late: ${late.join(", ")}.` : "")
    : `${register.className} has ${register.roster.length} enrolled students, and no ${sessionSlot} register was taken on ${sessionDate}.`;

  return {
    ok: true,
    data: {
      class_name: register.className,
      session_date: sessionDate,
      session_slot: sessionSlot,
      register_status: register.status ?? "not_taken",
      totals: register.totals,
      roster: register.roster,
    },
    summary,
    links: [{ label: "Open attendance", href: "/dashboard/attendance" }],
  };
}

async function recordAttendance(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  if (args.confirm !== true) {
    throw new ToolError("invalid_arguments", `"confirm" must be true; confirm the marks with a human first.`);
  }
  const classId = requireUuid(args.class_id, "class_id");
  const sessionDate = requireDate(args.session_date, "session_date");
  const sessionSlot = requireSlot(args.session_slot ?? "morning");

  const rawEntries = Array.isArray(args.entries) ? args.entries : [];
  if (!rawEntries.length) throw new ToolError("invalid_arguments", `"entries" must list at least one student.`);
  const entries = rawEntries.map((entry, index) => {
    const row = (entry ?? {}) as Record<string, unknown>;
    const status = String(row.status ?? "");
    if (!["present", "absent", "late", "excused"].includes(status)) {
      throw new ToolError("invalid_arguments", `entries[${index}].status must be present, absent, late or excused.`);
    }
    return {
      student_id: requireUuid(row.student_id, `entries[${index}].student_id`),
      status: status as "present" | "absent" | "late" | "excused",
      reason: row.reason ? String(row.reason).slice(0, 500) : null,
    };
  });

  const { saveRegister } = await import("../services/attendance");
  const result = await saveRegister(runtime.admin, {
    organizationId: runtime.scope.organizationId,
    classId,
    sessionDate,
    sessionSlot,
    subjectId: null,
    entries,
    actorId: runtime.actor.userId,
    // The executor has already checked classes.edit; passing it through keeps
    // the service honest if it is ever called from somewhere that has not.
    allowed: true,
  });
  if (!result.ok) return attendanceFailure(result);

  return {
    ok: true,
    data: { class_name: result.className, session_date: sessionDate, session_slot: sessionSlot, saved: result.saved, session_id: result.sessionId },
    summary: `Saved ${result.saved} mark(s) for ${result.className} on ${sessionDate} (${sessionSlot}). Re-saving updates the same register.`,
    links: [{ label: "Open attendance", href: "/dashboard/attendance" }],
  };
}

async function lockAttendanceRegister(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  if (args.confirm !== true) {
    throw new ToolError("invalid_arguments", `"confirm" must be true.`);
  }
  if (typeof args.locked !== "boolean") throw new ToolError("invalid_arguments", `"locked" must be true or false.`);
  const classId = requireUuid(args.class_id, "class_id");
  const sessionDate = requireDate(args.session_date, "session_date");
  const sessionSlot = requireSlot(args.session_slot ?? "morning");

  const { setRegisterLock } = await import("../services/attendance");
  // Resolve the session through a read first: the service locks by session id,
  // and the agent names a class and a day.
  const { loadRegister } = await import("../services/attendance");
  const register = await loadRegister(runtime.admin, {
    organizationId: runtime.scope.organizationId,
    classId,
    sessionDate,
    sessionSlot,
  });
  if (!register.ok || !register.sessionId) {
    return {
      ok: false,
      error: { code: "not_found", message: "There is no register for that class, day and session yet, so there is nothing to lock." },
      data: {},
      summary: "There is no register for that class, day and session yet.",
    };
  }

  const result = await setRegisterLock(runtime.admin, {
    organizationId: runtime.scope.organizationId,
    sessionId: register.sessionId,
    locked: args.locked,
    actorId: runtime.actor.userId,
    allowed: true,
  });
  if (!result.ok) {
    return { ok: false, error: { code: "internal", message: result.detail ?? "The register could not be updated." }, data: {}, summary: result.detail ?? "The register could not be updated." };
  }

  return {
    ok: true,
    data: { class_name: register.className, session_date: sessionDate, session_slot: sessionSlot, locked: args.locked },
    summary: `${register.className} ${sessionDate} (${sessionSlot}) is now ${args.locked ? "locked" : "open for edits"}.`,
    links: [{ label: "Open attendance", href: "/dashboard/attendance" }],
  };
}

async function transferStudent(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  if (args.confirm !== true) {
    throw new ToolError("invalid_arguments", "\"confirm\" must be true; confirm the destination with a human first.");
  }
  const studentId = requireUuid(args.student_id, "student_id");
  const classId = requireUuid(args.class_id, "class_id");

  const { transferStudentToClass } = await import("../services/classEnrollment");
  const result = await transferStudentToClass(runtime.admin, {
    organizationId: runtime.scope.organizationId,
    studentId,
    classId,
    actorId: runtime.actor.userId,
  });

  if (!result.ok) {
    const message =
      result.failure === "student_not_found"
        ? "No student with that id is enrolled in this school."
        : result.failure === "class_archived"
          ? "That class is archived; a student cannot be moved into it."
          : result.failure === "class_not_found"
            ? "No class with that id belongs to this school."
            : `The move could not be completed: ${result.detail ?? "the enrollment write failed"}.`;
    // The result codes describe the enrollment outcome; the tool error codes are
    // the fixed vocabulary an agent can branch on. Map rather than leak the former.
    const code =
      result.failure === "student_not_found" || result.failure === "class_not_found"
        ? "not_found"
        : result.failure === "class_archived"
          ? "conflict"
          : "internal";
    return { ok: false, error: { code, message }, data: {}, summary: message };
  }

  return {
    ok: true,
    data: { student_id: studentId, class_id: classId, student_name: result.studentName, class_name: result.className },
    summary: `${result.studentName} moved to ${result.className}. The previous placement is recorded as transferred.`,
    links: [{ label: "Open the students list", href: "/dashboard/students" }],
  };
}

/**
 * Registers a student through the SAME service the dashboard form uses.
 *
 * The service enforces `students.create`, checks the class belongs to this
 * school, protects duplicate references and emails, and rolls the insert back if
 * enrollment fails. Nothing about a student record is re-implemented here; this
 * handler only binds the agent's identity to that service.
 */
async function createStudent(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const fullName = boundedString(args.full_name, "full_name", 160);
  const { registerStudentForActor } = await import("../services/studentRegistration");
  const { sessionContextForUser } = await import("../auth");

  const session = await sessionContextForUser(runtime.admin, runtime.actor.userId, runtime.scope.organizationId);
  if (!session) throw new ToolError("permission_denied", "The acting user is not an active member of this organization.");

  const result = await registerStudentForActor(
    {
      full_name: fullName,
      email: optionalString(args.email, 200) ?? undefined,
      student_ref: optionalString(args.student_ref, 60) ?? undefined,
      gender: optionalString(args.gender, 40) ?? undefined,
      date_of_birth: optionalString(args.date_of_birth, 40) ?? undefined,
      phone: optionalString(args.phone, 40) ?? undefined,
      guardian_name: optionalString(args.guardian_name, 160) ?? undefined,
      guardian_contact: optionalString(args.guardian_contact, 120) ?? undefined,
      class_id: typeof args.class_id === "string" ? requireUuid(args.class_id, "class_id") : undefined,
    },
    {
      ctx: session,
      organizationId: runtime.scope.organizationId,
      supabase: runtime.admin,
      // No browser session exists on the agent path, so the permission question
      // is asked through the resolver the request already authenticated with.
      authorize: runtime.authorize,
    },
  );

  if (!result.ok || !result.student) {
    return {
      ok: false,
      error: { code: "invalid_arguments", message: result.error ?? "The student could not be registered." },
      data: {},
      summary: result.error ?? "The student could not be registered.",
    };
  }

  return {
    ok: true,
    data: { student_id: result.student.id, class_id: result.student.class_id ?? null },
    summary: `Registered ${result.student.full_name}${result.student.class_id ? " and enrolled them in the chosen class" : " (no class selected)"}.`,
    links: [{ label: "Open the student", href: `/dashboard/students/${result.student.id}` }],
  };
}

async function listTeachers(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const { loadSchoolStructure } = await import("../services/schoolStructure");
  const structure = await loadSchoolStructure(runtime.admin, runtime.scope.organizationId);
  const query = optionalString(args.query, 120)?.toLowerCase();
  const subjectId = typeof args.subject_id === "string" ? args.subject_id : null;

  let teachers = structure.teachers;
  if (query) {
    teachers = teachers.filter(
      (t) => t.fullName.toLowerCase().includes(query) || (t.email ?? "").toLowerCase().includes(query),
    );
  }
  if (subjectId) teachers = teachers.filter((t) => t.subjectIds.includes(subjectId));

  return {
    ok: true,
    data: { teachers, count: teachers.length, notes: structure.notes },
    summary: teachers.length
      ? `${teachers.length} teacher(s).${structure.notes.length ? " Some lists could not be read." : ""}`
      : "No teachers matched.",
  };
}

async function getTeacherResponsibilities(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const teacherId = requireUuid(args.teacher_id, "teacher_id");
  const { loadTeacherResponsibilities } = await import("../services/schoolStructure");
  const responsibilities = await loadTeacherResponsibilities(runtime.admin, runtime.scope.organizationId, teacherId);
  if (!responsibilities) {
    throw new ToolError("not_found", "No teacher with that id is an active member of this school.");
  }

  // The grandfathering branch is stated, not implied. Reporting "no subjects"
  // for a teacher with no assignments would claim a restriction that the
  // policies do not apply.
  const summary = responsibilities.configured
    ? `${responsibilities.fullName}: ${responsibilities.homeroom.length} homeroom class(es), ${responsibilities.subjects.length} subject responsibility(ies).`
    : `${responsibilities.fullName} has no teaching assignment recorded, so the current policy does not restrict them by subject. Record their responsibilities to change that.`;

  return {
    ok: true,
    data: { ...responsibilities },
    summary,
    links: [{ label: "Open teaching assignments", href: "/dashboard/teachers/assignments" }],
  };
}

/**
 * Adds or revokes ONE teaching responsibility.
 *
 * Deliberately one row at a time: "make this teacher a homeroom teacher of JSS
 * 1A" is a statement an administrator or an assistant can state and a reader can
 * check. A tool that replaced a teacher's whole set would let a single mistaken
 * call revoke every responsibility they hold, including ones it never mentioned.
 * The bulk form exists in the UI, where the whole set is on screen.
 */
async function manageTeachingAssignment(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const action = String(args.action ?? "");
  if (!["add", "revoke"].includes(action)) {
    throw new ToolError("invalid_arguments", "\"action\" must be \"add\" or \"revoke\".");
  }
  if (args.confirm !== true) {
    throw new ToolError("invalid_arguments", "\"confirm\" must be true; state the change to a human first.");
  }
  const teacherId = requireUuid(args.teacher_id, "teacher_id");
  const role = String(args.role ?? "");
  if (!["class_teacher", "subject_teacher"].includes(role)) {
    throw new ToolError("invalid_arguments", "\"role\" must be \"class_teacher\" or \"subject_teacher\".");
  }
  const classId = typeof args.class_id === "string" ? requireUuid(args.class_id, "class_id") : null;
  const subjectId = typeof args.subject_id === "string" ? requireUuid(args.subject_id, "subject_id") : null;

  if (role === "class_teacher" && (!classId || subjectId)) {
    throw new ToolError("invalid_arguments", "A homeroom responsibility names a class and no subject.");
  }
  if (role === "subject_teacher" && !subjectId) {
    throw new ToolError("invalid_arguments", "A subject responsibility must name a subject.");
  }

  // The teacher must be an active member of THIS organization. A profile id from
  // another school is not enough, and the assignments table has no way to say so
  // on its own.
  const { data: membership } = await runtime.admin
    .from("organization_members")
    .select("user_id, role, status, profiles(full_name)")
    .eq("organization_id", runtime.scope.organizationId)
    .eq("user_id", teacherId)
    .eq("status", "active")
    .maybeSingle();
  if (!membership) throw new ToolError("not_found", "That person is not an active member of this school.");
  if (!["teacher", "admin", "owner", "organizer"].includes(membership.role as string)) {
    throw new ToolError("permission_denied", "That member's role cannot hold a teaching responsibility.");
  }
  const teacherName =
    ((membership.profiles as unknown as { full_name?: string } | null)?.full_name as string) ?? "the teacher";

  const { loadTeachingContext, setTeachingAssignments } = await import("../teachingAssignments");
  const { assignments } = await loadTeachingContext(runtime.admin, runtime.scope.organizationId, teacherId);
  const matches = (row: { classId: string | null; subjectId: string | null; role: string }) =>
    row.role === role && (row.classId ?? null) === classId && (row.subjectId ?? null) === subjectId;
  const existing = assignments.some(matches);

  if (action === "add" && existing) {
    return {
      ok: true,
      data: { changed: false, teacher_id: teacherId, role, class_id: classId, subject_id: subjectId },
      summary: `${teacherName} already holds that responsibility; nothing was changed.`,
    };
  }
  if (action === "revoke" && !existing) {
    return {
      ok: false,
      error: { code: "not_found", message: "That responsibility is not recorded for this teacher." },
      data: {},
      summary: "That responsibility is not recorded for this teacher, so there was nothing to revoke.",
    };
  }

  // The desired set is the existing set plus or minus this one row. Passing it
  // through `setTeachingAssignments` means the tenant checks, the one-homeroom
  // rule and the audit trail all apply exactly as they do in the admin UI.
  const desired = assignments
    .filter((row) => !(action === "revoke" && matches(row)))
    .map((row) => ({ classId: row.classId, subjectId: row.subjectId, role: row.role }));
  if (action === "add") desired.push({ classId, subjectId, role: role as "class_teacher" | "subject_teacher" });

  let outcome: { added: number; removed: number };
  try {
    outcome = await setTeachingAssignments(runtime.admin, {
      organizationId: runtime.scope.organizationId,
      teacherId,
      assignedBy: runtime.actor.userId,
      desired,
    });
  } catch (error) {
    // A conflicting homeroom teacher raises here. Passing the database's reason
    // through is the difference between "it failed" and "JSS 1A already has a
    // homeroom teacher".
    throw new ToolError("conflict", error instanceof Error ? error.message : "The assignment could not be saved.");
  }

  const { audit } = await import("../admin");
  const session = await (await import("../auth")).sessionContextForUser(
    runtime.admin,
    runtime.actor.userId,
    runtime.scope.organizationId,
  );
  if (session) {
    await audit(session, "teacher.assignments_saved", "teaching_assignments", teacherId, runtime.scope.organizationId, {
      via: "ai_core",
      action,
      role,
      class_id: classId,
      subject_id: subjectId,
      added: outcome.added,
      removed: outcome.removed,
    });
  }

  return {
    ok: true,
    data: { changed: true, teacher_id: teacherId, role, class_id: classId, subject_id: subjectId, ...outcome },
    summary:
      action === "add"
        ? `Recorded ${role === "class_teacher" ? "a homeroom responsibility" : "a subject responsibility"} for ${teacherName}.`
        : `Revoked that responsibility from ${teacherName}.`,
    links: [{ label: "Open teaching assignments", href: "/dashboard/teachers/assignments" }],
  };
}

/**
 * What the acting user may actually do, and why.
 *
 * Two different questions are answered together because a refusal is only
 * useful when both are known: the permission (`questions.create`) and the
 * subject scope (which subjects that permission actually covers). A teacher who
 * holds `questions.create` but is assigned Mathematics cannot author Literature,
 * and an assistant that says only "you lack questions.create" would be lying.
 */
async function getEffectivePermissions(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  void args;
  const { loadTeachingContext } = await import("../teachingAssignments");

  const { data: membership } = await runtime.admin
    .from("organization_members")
    .select("role, status")
    .eq("organization_id", runtime.scope.organizationId)
    .eq("user_id", runtime.actor.userId)
    .maybeSingle();

  // Read from the registry rather than a copied list: a tool added later is
  // covered without anyone remembering to add its permission here.
  const { TOOLS } = await import("./tools");
  const permissions: string[] = [];
  for (const permission of [...new Set(TOOLS.map((tool) => tool.risk.permission))].sort()) {
    const allowed = runtime.hasPermissionFor
      ? await runtime.hasPermissionFor(permission)
      : runtime.authorize
        ? await runtime.authorize(permission)
        : false;
    if (allowed) permissions.push(permission);
  }

  const { configured, assignments } = await loadTeachingContext(
    runtime.admin,
    runtime.scope.organizationId,
    runtime.actor.userId,
  );
  const subjectIds = [...new Set(assignments.filter((a) => a.role === "subject_teacher" && a.subjectId).map((a) => a.subjectId as string))];

  return {
    ok: true,
    data: {
      organization_id: runtime.scope.organizationId,
      member_role: (membership?.role as string) ?? null,
      member_status: (membership?.status as string) ?? null,
      actor_kind: runtime.actor.kind,
      permissions,
      teaching: {
        configured,
        subject_ids: subjectIds,
        homeroom_class_ids: assignments.filter((a) => a.role === "class_teacher").map((a) => a.classId),
        note: configured
          ? "Content authorship is limited to the subjects above."
          : "No teaching assignment is recorded, so subject scope does not currently restrict this account.",
      },
    },
    summary: configured
      ? `${permissions.length} permission(s); content authorship limited to ${subjectIds.length} subject(s).`
      : `${permissions.length} permission(s); no teaching assignment recorded.`,
  };
}

/* ─────────────────────────── dispatch ─────────────────────────── */

/* ─── Competitions (read) ─────────────────────────────────────────────── */

/** Lists the organization's competitions. Read-only. */
async function listCompetitions(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const limit = typeof args.limit === "number" ? Math.min(Math.max(Math.round(args.limit), 1), 50) : 20;
  const status = typeof args.status === "string" && args.status.trim() ? args.status.trim() : null;
  let query = runtime.supabase
    .from("competitions")
    .select("*")
    .eq("organization_id", runtime.scope.organizationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) return { ok: false, error: { code: "internal", message: `Competitions could not be read: ${error.message}` }, data: {}, summary: "Competitions could not be read." };
  const rows = ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: String(row.id),
    title: String(row.title),
    category: (row.category as string | null) ?? null,
    grade_label: ((row.settings as Record<string, unknown> | null)?.grade_label as string | null) ?? null,
    status: String(row.status ?? "draft"),
    visibility: (row.visibility as string | null) ?? null,
  }));
  const summary = rows.length
    ? `${rows.length} competition(s):\n` +
      rows
        .map((r) => `- \u00ab${r.title}\u00bb (${r.category ?? "no category"}, ${r.grade_label ?? "no level"}) \u2014 status: ${r.status}, visibility: ${r.visibility ?? "private"}`)
        .join("\n")
    : "No competition matches this request.";
  return { ok: true, data: { competitions: rows }, summary, links: [{ label: "Open competitions", href: "/admin/competitions" }] };
}

/** Returns one competition with its phases and attached question counts. Read-only. */
async function getCompetition(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const id = typeof args.competition_id === "string" && args.competition_id.trim() ? args.competition_id.trim() : null;
  const title = typeof args.title === "string" && args.title.trim() ? args.title.trim() : null;
  if (!id && !title) {
    return { ok: false, error: { code: "invalid_arguments", message: "Pass competition_id, or title to search by name." }, data: {}, summary: "Pass competition_id, or title to search by name." };
  }
  let query = runtime.supabase
    .from("competitions")
    .select("*")
    .eq("organization_id", runtime.scope.organizationId);
  query = id ? query.eq("id", id) : query.ilike("title", `%${title}%`);
  const { data, error } = await query.limit(5);
  if (error) return { ok: false, error: { code: "internal", message: `Competition could not be read: ${error.message}` }, data: {}, summary: "Competition could not be read." };
  const rows = (data ?? []) as Record<string, unknown>[];
  if (!rows.length) return { ok: false, error: { code: "not_found", message: "No competition matches. Use list_competitions to see the existing ones." }, data: {}, summary: "No competition matches. Use list_competitions to see the existing ones." };
  const comp = {
    ...rows[0],
    grade_label: ((rows[0].settings as Record<string, unknown> | null)?.grade_label as string | null) ?? null,
  } as { id: string; title: string; category: string | null; grade_label: string | null; status: string; visibility: string | null; event_id: string | null; quiz_id: string | null };
  let phases: { title: string; phase_type: string | null; max_questions: number | null; status: string | null; phase_key: string | null }[] = [];
  if (comp.event_id) {
    const { data: phaseRows } = await runtime.supabase
      .from("competition_event_phases")
      .select("title, phase_type, max_questions, status, phase_key")
      .eq("event_id", comp.event_id)
      .order("sort", { ascending: true });
    phases = (phaseRows ?? []) as typeof phases;
  }
  let questionCount = 0;
  if (comp.quiz_id) {
    const { count } = await runtime.supabase
      .from("quiz_questions")
      .select("id", { count: "exact", head: true })
      .eq("quiz_id", comp.quiz_id);
    questionCount = count ?? 0;
  }
  const phaseLines = phases.length
    ? phases
        .map((p, i) => `  ${i + 1}. \u00ab${p.title}\u00bb \u2014 type: ${p.phase_type ?? "examination"}, questions: ${p.max_questions ?? "?"} (status: ${p.status ?? "draft"})`)
        .join("\n")
    : "  (no phases)";
  const summary =
    `Competition \u00ab${comp.title}\u00bb \u2014 status: ${comp.status}, visibility: ${comp.visibility ?? "private"}, ` +
    `category: ${comp.category ?? "none"}, level: ${comp.grade_label ?? "none"}.\n` +
    `Phases:\n${phaseLines}\nQuestions attached to its paper: ${questionCount}.`;
  return {
    ok: true,
    data: { competition: comp, phases, question_count: questionCount },
    summary,
    links: [{ label: "Open competitions", href: "/admin/competitions" }],
  };
}

/**
 * Content edits for a DRAFT competition. The field rules mirror the
 * platform's own creation rules (format vocabulary, visibility vocabulary,
 * ISO dates, participant bounds); only supplied non-empty fields change, and
 * phases/questions are never touched. Once published, content editing stops —
 * states belong to set_competition_status, later edits to the Competitions
 * pages.
 */
async function updateCompetition(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const competitionId = typeof args.competition_id === "string" ? args.competition_id.trim() : "";
  if (!UUID_RE.test(competitionId)) {
    throw new ToolError("invalid_arguments", "\"competition_id\" must be a competition id.");
  }
  const { data: row, error } = await runtime.admin
    .from("competitions")
    .select("*")
    .eq("id", competitionId)
    .eq("organization_id", runtime.scope.organizationId)
    .maybeSingle();
  if (error) throw new ToolError("internal", `The competition could not be loaded: ${error.message}`);
  if (!row) {
    return {
      ok: false,
      error: { code: "not_found", message: "No competition with that id exists in this organization." },
      data: {},
      summary: "No competition with that id exists in this organization.",
    };
  }
  if (String(row.status) !== "draft") {
    return {
      ok: false,
      error: {
        code: "conflict",
        message: `«${String(row.title)}» is ${String(row.status)}, so its content cannot be edited here. Use set_competition_status to change its state; published-content edits stay on the Competitions pages.`,
      },
      data: { competition_id: competitionId, status: row.status },
      summary: `Only draft competitions can be edited; this one is ${String(row.status)}.`,
    };
  }

  const has = (key: string) => args[key] !== undefined && args[key] !== null && String(args[key]).trim() !== "";
  const patch: Record<string, unknown> = {};
  if (has("title")) patch.title = boundedString(args.title, "title", 160, 2);
  if (has("description")) patch.description = boundedString(args.description, "description", 1000, 0);
  if (has("category")) patch.category = boundedString(args.category, "category", 40).toLowerCase();
  if (has("education_level")) patch.education_level = boundedString(args.education_level, "education_level", 40);
  if (has("format")) {
    const format = boundedString(args.format, "format", 40);
    if (
      !["live_synchronous", "scheduled_individual", "online_examination", "school_vs_school", "individual_ranking", "team"].includes(format)
    ) {
      throw new ToolError("invalid_arguments", `Unknown competition format «${format}».`);
    }
    patch.format = format;
  }
  if (has("visibility")) {
    const visibility = boundedString(args.visibility, "visibility", 20);
    if (!["private", "unlisted", "public"].includes(visibility)) {
      throw new ToolError("invalid_arguments", `«${visibility}» is not a visibility I can set (private, unlisted or public).`);
    }
    patch.visibility = visibility;
  }
  if (has("starts_at")) {
    const value = boundedString(args.starts_at, "starts_at", 40);
    if (Number.isNaN(Date.parse(value))) {
      throw new ToolError("invalid_arguments", "\"starts_at\" must be an ISO 8601 date or time, e.g. 2026-03-01T09:00:00Z.");
    }
    patch.starts_at = value;
  }
  if (has("ends_at")) {
    const value = boundedString(args.ends_at, "ends_at", 40);
    if (Number.isNaN(Date.parse(value))) {
      throw new ToolError("invalid_arguments", "\"ends_at\" must be an ISO 8601 date or time, e.g. 2026-03-01T15:00:00Z.");
    }
    patch.ends_at = value;
  }
  const startsAt = (patch.starts_at as string | undefined) ?? (row.starts_at as string | null) ?? null;
  const endsAt = (patch.ends_at as string | undefined) ?? (row.ends_at as string | null) ?? null;
  if (startsAt && endsAt && new Date(endsAt) < new Date(startsAt)) {
    throw new ToolError("invalid_arguments", "The competition cannot end before it starts.");
  }
  if (args.max_participants !== undefined && args.max_participants !== null) {
    patch.max_participants = finiteNumber(args.max_participants, "max_participants", 1, 100000);
  }

  const fields = Object.keys(patch);
  if (!fields.length) {
    return {
      ok: true,
      data: { competition_id: competitionId, updated_fields: [] },
      summary: "Nothing to change — no editable fields were supplied.",
    };
  }
  patch.updated_at = new Date().toISOString();
  const { error: updateError } = await runtime.admin
    .from("competitions")
    .update(patch)
    .eq("id", competitionId)
    .eq("organization_id", runtime.scope.organizationId);
  if (updateError) throw new ToolError("internal", `The competition could not be updated: ${updateError.message}`);

  const { audit } = await import("../admin");
  await audit(
    { user: { id: runtime.actor.userId } } as never,
    "competition.updated",
    "competitions",
    competitionId,
    runtime.scope.organizationId,
    { fields, via: "assistant" },
  );

  return {
    ok: true,
    data: { competition_id: competitionId, updated_fields: fields },
    summary: `Updated ${fields.length} field(s) on draft competition «${String(row.title)}» (${fields.join(", ")}).`,
    links: [{ label: "Open competitions", href: "/dashboard/competitions" }],
  };
}

/**
 * The Competitions page's own state machine, exposed as a SENSITIVE tool so
 * the engine demands human approval before it runs — nothing publishes
 * silently. Same permitted states, same session-closing side effect, same
 * org scoping as `setOrgCompetitionStatus`; live/paused transitions stay in
 * the host console.
 */
async function setCompetitionStatus(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const competitionId = typeof args.competition_id === "string" ? args.competition_id.trim() : "";
  if (!UUID_RE.test(competitionId)) {
    throw new ToolError("invalid_arguments", "\"competition_id\" must be a competition id.");
  }
  const status = String(args.status ?? "").trim();
  const allowed = ["draft", "published", "scheduled", "ended", "cancelled", "archived"];
  if (!allowed.includes(status)) {
    throw new ToolError("invalid_arguments", `«${status}» is not a permitted competition state. Use one of: ${allowed.join(", ")}.`);
  }
  const { data: row, error } = await runtime.admin
    .from("competitions")
    .select("id, title, status, session_id")
    .eq("id", competitionId)
    .eq("organization_id", runtime.scope.organizationId)
    .maybeSingle();
  if (error) throw new ToolError("internal", `The competition could not be loaded: ${error.message}`);
  if (!row) {
    return {
      ok: false,
      error: { code: "not_found", message: "No competition with that id exists in this organization." },
      data: {},
      summary: "No competition with that id exists in this organization.",
    };
  }
  if (String(row.status) === status) {
    return {
      ok: true,
      data: { competition_id: competitionId, status, changed: false },
      summary: `«${String(row.title)}» is already ${status}; nothing changed.`,
    };
  }

  // Ending, cancelling or archiving also closes the live session — exactly
  // like the Competitions page — and never touches an unrelated session.
  if (row.session_id && ["ended", "cancelled", "archived"].includes(status)) {
    const { error: sessionError } = await runtime.admin
      .from("quiz_sessions")
      .update({
        status: "ended",
        phase: "completed",
        phase_started_at: new Date().toISOString(),
        question_deadline_at: null,
        ended_at: new Date().toISOString(),
      })
      .eq("id", row.session_id)
      .neq("status", "ended");
    if (sessionError) throw new ToolError("internal", `The live session could not be closed: ${sessionError.message}`);
  }

  const { error: updateError } = await runtime.admin
    .from("competitions")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", competitionId)
    .eq("organization_id", runtime.scope.organizationId);
  if (updateError) throw new ToolError("internal", `The competition state could not be changed: ${updateError.message}`);

  const { audit } = await import("../admin");
  await audit(
    { user: { id: runtime.actor.userId } } as never,
    `competition.status_${status}`,
    "competitions",
    competitionId,
    runtime.scope.organizationId,
    { via: "assistant" },
  );

  return {
    ok: true,
    data: { competition_id: competitionId, status, changed: true },
    summary: `Competition «${String(row.title)}» is now ${status}.`,
    links: [{ label: "Open competitions", href: "/dashboard/competitions" }],
  };
}

/* ─── Competition rankings & certificates ─────────────────────────────── */

/**
 * Final standings of ONE competition, read from its finalized live
 * leaderboard (the same service the Certificates endpoints use). Every state
 * that is not "final and populated" is returned as an honest error code with
 * a sentence the model can repeat — standings are never inferred, and a
 * competition in another organization simply does not exist here.
 */
async function getCompetitionRankings(
  runtime: ToolRuntime,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  const competitionId = typeof args.competition_id === "string" ? args.competition_id.trim() : "";
  if (!UUID_RE.test(competitionId)) {
    const message = "\"competition_id\" must be a competition id.";
    return { ok: false, error: { code: "invalid_arguments", message }, data: {}, summary: message };
  }
  const { data: comp, error } = await runtime.supabase
    .from("competitions")
    .select("id, title, status, session_id")
    .eq("id", competitionId)
    .eq("organization_id", runtime.scope.organizationId)
    .maybeSingle();
  if (error) {
    const message = `The competition could not be read: ${error.message}`;
    return { ok: false, error: { code: "internal", message }, data: {}, summary: message };
  }
  if (!comp) {
    const message = "No competition with that id exists in this organization.";
    return { ok: false, error: { code: "not_found", message }, data: {}, summary: message };
  }
  const title = String(comp.title ?? "Competition");
  const sessionId = typeof comp.session_id === "string" ? comp.session_id : null;
  if (!sessionId) {
    const message = `«${title}» has no live session linked, so no rankings exist yet — standings come from its session once one has been run.`;
    return {
      ok: false,
      error: { code: "not_found", message },
      data: { competition_id: competitionId, status: comp.status },
      summary: message,
    };
  }
  const result = await loadFinalizedLeaderboard(runtime.admin, sessionId, runtime.scope.organizationId);
  if (!result.ok) {
    const message =
      result.error === "not_finalized"
        ? `The live session of «${title}» has not ended, so the final standings are not official yet. Rankings are read only from the finalized leaderboard.`
        : result.error === "no_participants"
          ? `The live session of «${title}» ended with no participants, so there are no standings to report.`
          : result.error === "not_found"
            ? `The live session of «${title}» no longer exists in this organization.`
            : `The final standings of «${title}» could not be read from the database.`;
    const code = result.error === "database" ? "internal" : result.error === "not_finalized" ? "conflict" : "not_found";
    return {
      ok: false,
      error: { code, message },
      data: { competition_id: competitionId, session_id: sessionId, state: result.error },
      summary: message,
    };
  }
  const entries = [...result.leaderboard.entries].sort((a, b) => a.rank - b.rank);
  const lines = entries.slice(0, 100).map((e) => `  ${e.rank}. ${e.student_name} — ${e.score} pts`);
  const summary =
    `Final standings of «${title}» — ${entries.length} participant(s), ` +
    `source: ${result.leaderboard.source} (finalized ${result.leaderboard.finalizedAt}).\n${lines.join("\n")}` +
    (entries.length > 100 ? `\n…and ${entries.length - 100} more.` : "");
  return {
    ok: true,
    data: {
      competition_id: competitionId,
      title,
      session_id: sessionId,
      source: result.leaderboard.source,
      finalized_at: result.leaderboard.finalizedAt,
      entries,
    },
    summary,
    links: [{ label: "Open rankings", href: "/dashboard/competitions/rankings" }],
  };
}

/**
 * Certificate eligibility report for ONE competition — the platform's own
 * rules, not a second opinion: sources resolve through
 * `listCertificateSources` (standalone competitions and Final-Quiz phases
 * only), results through `loadFinalizedLeaderboard`, and distinctions through
 * the template's own rank list. Read-only: it prepares and issues nothing.
 */
async function getCertificateEligibility(
  runtime: ToolRuntime,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  const competitionId = typeof args.competition_id === "string" ? args.competition_id.trim() : "";
  if (!UUID_RE.test(competitionId)) {
    const message = "\"competition_id\" must be a competition id.";
    return { ok: false, error: { code: "invalid_arguments", message }, data: {}, summary: message };
  }
  const templateId = typeof args.template_id === "string" && args.template_id.trim() ? args.template_id.trim() : null;
  if (templateId && !UUID_RE.test(templateId)) {
    const message = "\"template_id\" must be a certificate template id.";
    return { ok: false, error: { code: "invalid_arguments", message }, data: {}, summary: message };
  }
  const { data: comp, error } = await runtime.supabase
    .from("competitions")
    .select("id, title, session_id, status")
    .eq("id", competitionId)
    .eq("organization_id", runtime.scope.organizationId)
    .maybeSingle();
  if (error) {
    const message = `The competition could not be read: ${error.message}`;
    return { ok: false, error: { code: "internal", message }, data: {}, summary: message };
  }
  if (!comp) {
    const message = "No competition with that id exists in this organization.";
    return { ok: false, error: { code: "not_found", message }, data: {}, summary: message };
  }
  const title = String(comp.title ?? "Competition");

  const sources = await listCertificateSources(runtime.admin, runtime.scope.organizationId);
  const eligible = sources.filter((s) => s.competition_id === competitionId);
  if (!eligible.length) {
    // Diagnose honestly: does this competition have phase links at all? If it
    // does, the Final-Quiz rule is what excluded them; if it does not, there
    // is simply no session to certify yet.
    const { data: phaseLinks } = await runtime.supabase
      .from("competition_phase_classes")
      .select("id, phase_id, session_id, competition_event_phases(phase_key)")
      .eq("competition_id", competitionId)
      .limit(50);
    const hasPhaseSources = Array.isArray(phaseLinks) && phaseLinks.length > 0;
    const reason = hasPhaseSources
      ? `its phases are not Final-Quiz sources: certificates are issued only for standalone competitions or Final-Quiz (final / grand_final) phases — preliminary, elimination, quarter-final and semi-final phases are never certificate sources`
      : `it has no live session linked yet: certificates are prepared against a competition session, which this competition does not have`;
    const message = `«${title}» is not certificate-eligible: ${reason}.`;
    return {
      ok: false,
      error: { code: "not_found", message },
      data: { competition_id: competitionId },
      summary: message,
    };
  }

  const { data: templateRows, error: templateError } = await runtime.supabase
    .from("certificate_templates")
    .select("*")
    .eq("organization_id", runtime.scope.organizationId)
    .order("created_at", { ascending: true })
    .limit(50);
  if (templateError) {
    const message = `Certificate templates could not be read: ${templateError.message}`;
    return { ok: false, error: { code: "internal", message }, data: {}, summary: message };
  }
  const templates = (templateRows ?? []).map((row) => normalizeTemplateRow(row as Record<string, unknown>));
  let template = templates.find((t) => t.id === templateId) ?? null;
  if (templateId && !template) {
    const message = "No certificate template with that id exists in this organization.";
    return { ok: false, error: { code: "not_found", message }, data: {}, summary: message };
  }
  if (!template) template = templates.find((t) => t.is_default) ?? templates[0] ?? null;

  const source = eligible.find((s) => s.kind === "competition" && s.session_id) ?? eligible[0]!;
  let finalized = false;
  let leaderboardState = "no_session";
  let entries: { rank: number; student_name: string; score: number; distinction: string | null }[] = [];
  if (source.session_id) {
    const lb = await loadFinalizedLeaderboard(runtime.admin, source.session_id, runtime.scope.organizationId);
    if (lb.ok) {
      finalized = true;
      leaderboardState = "finalized";
      entries = [...lb.leaderboard.entries]
        .sort((a, b) => a.rank - b.rank)
        .map((e) => ({
          rank: e.rank,
          student_name: e.student_name,
          score: e.score,
          distinction: template ? distinctionForRank(e.rank, template.distinctions) : null,
        }));
    } else {
      leaderboardState = lb.error;
    }
  }

  const stateSentence =
    leaderboardState === "finalized"
      ? `Results are final: ${entries.length} ranked participant(s) are eligible under template «${template?.name ?? "—"}».`
      : leaderboardState === "not_finalized"
        ? "The session has not ended, so the final ranks are not official yet — a batch may be pre-prepared, but results are consumed from the finalized leaderboard only at completion."
        : leaderboardState === "no_participants"
          ? "The session ended with no participants, so there is nothing to certify."
          : leaderboardState === "not_found"
            ? "The linked session no longer exists, so no results can be certified."
            : leaderboardState === "database"
              ? "The final results could not be read from the database."
              : "This competition has no session, so there are no results to certify yet.";
  const distinctionLines = template
    ? template.distinctions.slice(0, 10).map((d, i) => `  rank ${i + 1}: ${d}`)
    : [];
  const summary =
    `Certificate eligibility for «${title}» — source: ${source.label} (${source.kind}${source.phase_key ? `, ${source.phase_key}` : ""}).\n` +
    `${stateSentence}` +
    (distinctionLines.length ? `\nTemplate «${template!.name}» distinctions:\n${distinctionLines.join("\n")}` : "");
  return {
    ok: true,
    data: {
      competition_id: competitionId,
      title,
      finalized,
      leaderboard_state: leaderboardState,
      sources: eligible.map((s) => ({
        id: s.id,
        kind: s.kind,
        label: s.label,
        phase_key: s.phase_key,
        session_id: s.session_id,
        finalized: s.finalized,
      })),
      template: template
        ? { id: template.id, name: template.name, distinctions: template.distinctions }
        : null,
      templates: templates.map((t) => ({ id: t.id, name: t.name, distinctions: t.distinctions, is_default: t.is_default })),
      entries,
      suggested: { start_rank: 1, positions: Math.min(entries.length || 0, 100) },
    },
    summary,
    links: [{ label: "Open certificates", href: "/dashboard/certificates" }],
  };
}

/**
 * Prepare a numbered certificate batch for rank positions of an eligible
 * competition source — the SAME service the Certificates page's prepare
 * endpoint runs (`prepareBatch`): batch row, one pre-print certificate per
 * position through the organization's numbering sequence, rank distinctions
 * from the template, and the `batch_prepared` audit event. The handler adds
 * one guard the browser flow does not need: overlapping rank ranges for the
 * same source are refused, so a repeated instruction can never mint the same
 * certificate twice. RBAC (certificates.issue) is enforced by the engine
 * before this runs; results are consumed only at completion, from the
 * finalized leaderboard.
 */
async function prepareCompetitionCertificates(
  runtime: ToolRuntime,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  const competitionId = typeof args.competition_id === "string" ? args.competition_id.trim() : "";
  const templateId = typeof args.template_id === "string" ? args.template_id.trim() : "";
  if (!UUID_RE.test(competitionId) || !UUID_RE.test(templateId)) {
    const message = "\"competition_id\" and \"template_id\" must be a competition id and a certificate template id.";
    return { ok: false, error: { code: "invalid_arguments", message }, data: {}, summary: message };
  }
  const positionsRaw = typeof args.positions === "number" ? args.positions : Number(args.positions);
  const startRankRaw = typeof args.start_rank === "number" ? args.start_rank : args.start_rank == null ? 1 : Number(args.start_rank);
  if (!Number.isFinite(positionsRaw) || positionsRaw < 1 || positionsRaw > 100) {
    const message = "\"positions\" must be a whole number between 1 and 100.";
    return { ok: false, error: { code: "invalid_arguments", message }, data: {}, summary: message };
  }
  if (!Number.isFinite(startRankRaw) || startRankRaw < 1 || startRankRaw > 1000) {
    const message = "\"start_rank\" must be a whole number between 1 and 1000.";
    return { ok: false, error: { code: "invalid_arguments", message }, data: {}, summary: message };
  }
  const positions = Math.trunc(positionsRaw);
  const startRank = Math.trunc(startRankRaw);

  const { data: comp, error } = await runtime.supabase
    .from("competitions")
    .select("id, title, session_id")
    .eq("id", competitionId)
    .eq("organization_id", runtime.scope.organizationId)
    .maybeSingle();
  if (error) {
    const message = `The competition could not be read: ${error.message}`;
    return { ok: false, error: { code: "internal", message }, data: {}, summary: message };
  }
  if (!comp) {
    const message = "No competition with that id exists in this organization.";
    return { ok: false, error: { code: "not_found", message }, data: {}, summary: message };
  }
  const title = String(comp.title ?? "Competition");

  // Source resolution goes through the platform's single eligibility rule
  // (standalone competition with a session, or a Final-Quiz phase source) —
  // the same list the pickers and the prepare endpoint resolve through.
  const sources = await listCertificateSources(runtime.admin, runtime.scope.organizationId);
  const eligible = sources.filter((s) => s.competition_id === competitionId);
  const source = eligible.find((s) => s.kind === "competition" && s.session_id) ?? eligible.find((s) => s.session_id) ?? null;
  if (!source) {
    const message = comp.session_id
      ? `«${title}» has no certificate-eligible source: certificates are issued only for standalone competitions or Final-Quiz (final / grand_final) phases.`
      : `«${title}» has no live session linked, so certificates cannot be prepared yet.`;
    return {
      ok: false,
      error: { code: "not_found", message },
      data: { competition_id: competitionId },
      summary: message,
    };
  }

  const { data: templateRow, error: templateError } = await runtime.supabase
    .from("certificate_templates")
    .select("*")
    .eq("organization_id", runtime.scope.organizationId)
    .eq("id", templateId)
    .maybeSingle();
  if (templateError) {
    const message = `The certificate template could not be read: ${templateError.message}`;
    return { ok: false, error: { code: "internal", message }, data: {}, summary: message };
  }
  if (!templateRow) {
    const message = "No certificate template with that id exists in this organization.";
    return { ok: false, error: { code: "not_found", message }, data: {}, summary: message };
  }
  const template = normalizeTemplateRow(templateRow as Record<string, unknown>);

  // Duplicate guard: any existing batch for this same source whose prepared
  // ranks overlap the requested range means those certificates already exist.
  const { data: batchRows, error: batchError } = await runtime.admin
    .from("certificate_batches")
    .select("id, status, positions, competition_id, session_id, phase_id, template_id")
    .eq("organization_id", runtime.scope.organizationId)
    .limit(200);
  if (batchError) {
    const message = `Existing certificate batches could not be read: ${batchError.message}`;
    return { ok: false, error: { code: "internal", message }, data: {}, summary: message };
  }
  const wantedEnd = startRank + positions - 1;
  const sameSource = (b: { competition_id: string | null; session_id: string | null; phase_id: string | null }) =>
    (source.session_id && b.session_id === source.session_id) ||
    (source.competition_id && b.competition_id === source.competition_id && !source.session_id) ||
    (source.phase_id && b.phase_id === source.phase_id && !source.session_id);
  for (const row of (batchRows ?? []) as Array<{ id: string; status: string | null; positions: unknown } & { competition_id: string | null; session_id: string | null; phase_id: string | null }>) {
    if (!sameSource(row)) continue;
    const taken = (Array.isArray(row.positions) ? row.positions : [])
      .map((p) => (p && typeof p === "object" ? Number((p as { rank?: unknown }).rank) : NaN))
      .filter((r) => Number.isFinite(r));
    const overlap = taken.filter((r) => r >= startRank && r <= wantedEnd);
    if (overlap.length) {
      const message =
        `Rank position(s) ${overlap.sort((a, b) => a - b).join(", ")} already have prepared certificates ` +
        `(batch ${row.id}${row.status ? `, status ${row.status}` : ""}) for «${title}». Choose a free rank range so no certificate is prepared twice.`;
      return {
        ok: false,
        error: { code: "conflict", message },
        data: { competition_id: competitionId, conflicting_batch_id: row.id, overlapping_ranks: overlap.sort((a, b) => a - b) },
        summary: message,
      };
    }
  }

  const settings = await loadCertificateSettings(runtime.admin, runtime.scope.organizationId);
  let prepared: Awaited<ReturnType<typeof prepareBatch>>;
  try {
    prepared = await prepareBatch({
      admin: runtime.admin,
      organizationId: runtime.scope.organizationId,
      actorUserId: runtime.actor.userId,
      template,
      settings,
      source: {
        competition_name: source.competition_name,
        phase_title: source.phase_title,
        season: source.season,
        class_name: source.class_name,
        competition_id: source.competition_id,
        event_id: source.event_id,
        phase_id: source.phase_id,
        class_id: source.class_id,
        session_id: source.session_id,
      },
      positions,
      startRank,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Batch preparation failed.";
    return { ok: false, error: { code: "internal", message }, data: {}, summary: message };
  }

  const ranks = prepared.positions.map((p) => p.rank);
  const numbers = prepared.positions.map((p) => p.certificate_number);
  const summary =
    `Prepared ${prepared.positions.length} certificate position(s) for «${title}» ` +
    `(ranks ${Math.min(...ranks)}–${Math.max(...ranks)}) under template «${template.name}»: ` +
    `numbers ${numbers[0]}–${numbers[numbers.length - 1]}. Batch ${prepared.batchId} is ready on the Certificates page.`;
  return {
    ok: true,
    data: {
      batch_id: prepared.batchId,
      competition_id: competitionId,
      template_id: template.id,
      start_rank: startRank,
      positions: prepared.positions.map((p) => ({
        rank: p.rank,
        distinction: p.distinction,
        certificate_number: p.certificate_number,
      })),
    },
    summary,
    links: [{ label: "Open certificate batches", href: "/dashboard/certificates/registry" }],
  };
}

/* ─── Live Class ──────────────────────────────────────────────────────── */

/**
 * Live Class creator gate, identical to the Live Class API routes: an active
 * organization member whose role is one of CREATOR_ROLES. Throws ToolError
 * exactly like the engine's own pre-flight refusals, which surface as
 * { ok: false, code: "permission_denied", detail } outcomes.
 */
async function liveClassCreatorGate(runtime: ToolRuntime): Promise<void> {
  const auth = await import("../auth");
  const ctx = await auth.sessionContextForUser(runtime.admin, runtime.actor.userId, runtime.scope.organizationId);
  if (!ctx) {
    throw new ToolError("permission_denied", "The acting user is not an active member of this organization.");
  }
  if (!auth.can(ctx, runtime.scope.organizationId, auth.CREATOR_ROLES)) {
    throw new ToolError("permission_denied", "Your role cannot manage Live Classes.");
  }
}

/** Lists the organization's Live Classes. Read-only. */
async function listLiveClasses(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const limit = typeof args.limit === "number" ? Math.min(Math.max(Math.round(args.limit), 1), 50) : 20;
  const status = typeof args.status === "string" && args.status.trim() ? args.status.trim() : null;
  let query = runtime.admin
    .from("live_classes")
    .select("id, title, subject, format, status, scheduled_at, duration_minutes, created_at")
    .eq("organization_id", runtime.scope.organizationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (status) query = query.eq("status", status);
  const { data, error } = await query;
  if (error) return { ok: false, error: { code: "internal", message: `Live Classes could not be read: ${error.message}` }, data: {}, summary: "Live Classes could not be read." };
  const rows = (data ?? []) as { id: string; title: string; subject: string | null; format: string; status: string; scheduled_at: string | null }[];
  const ids = rows.map((r) => r.id);
  const counts = new Map<string, number>();
  if (ids.length) {
    const { data: parts } = await runtime.admin
      .from("live_class_participants")
      .select("class_id")
      .in("class_id", ids);
    for (const part of (parts ?? []) as { class_id: string }[]) {
      counts.set(part.class_id, (counts.get(part.class_id) ?? 0) + 1);
    }
  }
  const summary = rows.length
    ? `${rows.length} Live Class(es):\n` +
      rows
        .map(
          (r) =>
            `- \u00ab${r.title}\u00bb (${r.format}${r.subject ? `, ${r.subject}` : ""}) \u2014 status: ${r.status}` +
            `${r.scheduled_at ? `, starts ${r.scheduled_at}` : ""}, participants: ${counts.get(r.id) ?? 0}`,
        )
        .join("\n")
    : "No Live Class matches this request.";
  return { ok: true, data: { live_classes: rows }, summary, links: [{ label: "Open Live Classes", href: "/live-class" }] };
}

/** Returns one Live Class with its participants. Read-only. */
async function getLiveClass(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const id = typeof args.class_id === "string" && args.class_id.trim() ? args.class_id.trim() : null;
  const title = typeof args.title === "string" && args.title.trim() ? args.title.trim() : null;
  if (!id && !title) return { ok: false, error: { code: "invalid_arguments", message: "Pass class_id, or title to search by name." }, data: {}, summary: "Pass class_id, or title to search by name." };
  const liveClass = await import("../liveClass");
  let row = null;
  if (id) {
    row = await liveClass.loadClass(runtime.admin, id);
  } else {
    const { data } = await runtime.admin
      .from("live_classes")
      .select("*")
      .eq("organization_id", runtime.scope.organizationId)
      .ilike("title", `%${title}%`)
      .limit(5);
    row = ((data ?? []) as (typeof row)[])[0] ?? null;
  }
  if (!row) return { ok: false, error: { code: "not_found", message: "No Live Class matches. Use list_live_classes to see the existing ones." }, data: {}, summary: "No Live Class matches. Use list_live_classes to see the existing ones." };
  const klass = row as { id: string; title: string; format: string; status: string; scheduled_at: string | null; organization_id: string };
  if (klass.organization_id !== runtime.scope.organizationId) {
    return { ok: false, error: { code: "not_found", message: "No Live Class matches in this organization." }, data: {}, summary: "No Live Class matches in this organization." };
  }
  const { data: participants } = await runtime.admin
    .from("live_class_participants")
    .select("display_name, role, status")
    .eq("class_id", klass.id);
  const people = (participants ?? []) as { display_name: string | null; role: string; status: string }[];
  const summary =
    `Live Class \u00ab${klass.title}\u00bb \u2014 format: ${klass.format}, status: ${klass.status}` +
    `${klass.scheduled_at ? `, starts ${klass.scheduled_at}` : ""}.\nParticipants (${people.length}):\n` +
    (people.length ? people.map((p) => `- ${p.display_name ?? p.role} (${p.role}, ${p.status})`).join("\n") : "  (none)");
  return { ok: true, data: { live_class: row, participants: people }, summary, links: [{ label: "Open Live Classes", href: "/live-class" }] };
}

/** Creates a Live Class through the platform's own Live Class service. */
async function createLiveClassTool(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  await liveClassCreatorGate(runtime);
  const liveClass = await import("../liveClass");
  const parsed = liveClass.CreateClassInput.safeParse({
    organization_id: runtime.scope.organizationId,
    title: args.title,
    description: args.description ?? undefined,
    format: args.format,
    subject: args.subject ?? undefined,
    scheduled_at: args.starts_at ?? undefined,
    duration_minutes: args.duration_minutes ?? undefined,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: { code: "invalid_arguments", message: parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") },
      data: {},
      summary: parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "),
    };
  }
  const result = await liveClass.createLiveClass(runtime.admin, parsed.data, runtime.actor.userId);
  if (!result.ok) return { ok: false, error: { code: "internal", message: result.error }, data: {}, summary: result.error };
  const klass = result.class;
  const summary =
    `Live Class \u00ab${klass.title}\u00bb created (id ${klass.id}, format: ${klass.format}, status: ${klass.status}` +
    `${klass.scheduled_at ? `, starts ${klass.scheduled_at}` : ""}). ` +
    "You are its teacher participant. No participant has been invited yet.";
  return {
    ok: true,
    data: { live_class: klass },
    summary,
    links: [{ label: "Open Live Classes", href: "/live-class" }],
  };
}

/** Creates an invitation link for a Live Class. */
async function inviteLiveClassParticipant(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  await liveClassCreatorGate(runtime);
  const classId = requireUuid(args.class_id, "class_id");
  const liveClass = await import("../liveClass");
  const parsed = liveClass.CreateInvitationInput.safeParse({
    email: args.email ?? undefined,
    expires_in_hours: args.expires_in_hours ?? undefined,
    max_uses: args.max_uses ?? undefined,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: { code: "invalid_arguments", message: parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") },
      data: {},
      summary: parsed.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "),
    };
  }
  const result = await liveClass.createInvitation(runtime.admin, classId, runtime.actor.userId, parsed.data);
  if (!result.ok) return { ok: false, error: { code: "internal", message: result.error }, data: {}, summary: result.error };
  const summary =
    `Invitation created for Live Class ${classId} \u2014 link: ${result.url} (expires ${result.expires_at}). ` +
    "Share it with the participants; the class stays in its current state until they join.";
  return {
    ok: true,
    data: { token: result.token, url: result.url, expires_at: result.expires_at },
    summary,
  };
}

/* ─── Proctoring (read) ───────────────────────────────────────────────── */

/** Lists proctoring incident reviews. Read-only. */
async function listProctoringReviews(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const proctoring = await import("../proctoring");
  const examId = typeof args.examination_id === "string" && args.examination_id.trim() ? args.examination_id.trim() : undefined;
  const decision = typeof args.decision === "string" && args.decision.trim() ? args.decision.trim() : undefined;
  const limit = typeof args.limit === "number" ? Math.min(Math.max(Math.round(args.limit), 1), 200) : 50;
  const rows = await proctoring.loadReviewHistory(runtime.admin, {
    organizationId: runtime.scope.organizationId,
    examId,
    decision: decision as never,
    limit,
  });
  const summary = rows.length
    ? `${rows.length} proctoring review(s), newest first:\n` +
      rows
        .slice(0, 20)
        .map(
          (r: { decision: string; reviewer_email: string | null; created_at: string; exams?: { title?: string } | null; exam_candidates?: { full_name?: string } | null }) =>
            `- ${r.decision} \u2014 ${r.exams?.title ?? "exam"} / ${r.exam_candidates?.full_name ?? "candidate"} by ${r.reviewer_email ?? "reviewer"} (${r.created_at})`,
        )
        .join("\n") +
      (rows.length > 20 ? `\n\u2026 and ${rows.length - 20} more.` : "")
    : "No proctoring review matches this request.";
  return {
    ok: true,
    data: { reviews: rows },
    summary,
    links: [{ label: "Open proctoring", href: "/admin/proctoring" }],
  };
}

/**
 * Audio → text through the deployment's configured transcription service
 * (server-side only; the key never reaches the browser). Every refusal is a
 * typed, user-safe sentence: not configured, not attested, unsupported type,
 * too large, rate-limited or provider failure — never a stack, never a key.
 */
async function transcribeAudioTool(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const dataBase64 = typeof args.audio_base64 === "string" ? args.audio_base64 : "";
  if (!dataBase64.trim()) {
    throw new ToolError("invalid_arguments", "\"audio_base64\" is required — pass the recording as base64.");
  }
  const mime = optionalString(args.mime, 80);
  if (!mime) {
    throw new ToolError("invalid_arguments", "\"mime\" is required — the audio MIME type, e.g. audio/mpeg.");
  }
  const fileName = optionalString(args.file_name, 120);
  try {
    const result = await transcribeAudio({ dataBase64, mime, fileName });
    return {
      ok: true,
      data: { transcript: result.text, characters: result.text.length, model: result.model },
      summary: `Transcribed ${fileName ?? "the recording"} (${result.text.length} characters): ${truncate(
        result.text.replace(/\s+/g, " "),
        240,
      )}`,
    };
  } catch (error) {
    if (error instanceof TranscriptionError) {
      const code =
        error.code === "not_configured"
          ? "unconfigured"
          : error.code === "attestation_required"
            ? "permission_denied"
            : error.code === "rate_limited"
              ? "rate_limited"
              : error.code === "unsupported" || error.code === "too_large"
                ? "invalid_arguments"
                : "internal";
      throw new ToolError(code, error.message);
    }
    throw error;
  }
}

/**
 * Document production (organization context): the shared pipeline authors
 * with the Arena-routed model, renders, inspects page by page, stores the
 * validated file and returns real download/preview links — or refuses with
 * nothing saved. See production/pipeline.ts.
 */
async function produceDocument(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  return runDocumentProduction({
    admin: runtime.admin,
    organizationId: runtime.scope.organizationId,
    userId: runtime.actor.userId,
    toolName: "produce_document",
    flavor: "org",
    env: runtime.env,
    preferred: { provider: runtime.settings.preferredProvider, model: runtime.settings.preferredModel },
    modelTransport: runtime.modelTransport,
    sourceMaterial: runtime.sourceMaterial,
    research: runtime.research,
    onProgress: runtime.onProgress,
    isCancelled: runtime.isCancelled,
    now: runtime.now,
    deadlineAt: runtime.deadlineAt,
    args,
  });
}

/**
 * SaaS twin of `produceDocument`: the SAME pipeline, platform flavor. Defense
 * in depth — the engine already gates the SaaS context and the super-admin
 * identity; the handler re-verifies both, as every SaaS handler does.
 */
async function producePlatformReport(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  if (!(runtime.scope.context === "saas" && runtime.actor.isPlatformSuperAdmin)) {
    return {
      ok: false,
      data: {},
      summary: "Platform operations require a verified platform super admin in the SaaS console. Nothing was created.",
      error: { code: "permission_denied", message: "Not the SaaS Super Admin context." },
    };
  }
  return runDocumentProduction({
    admin: runtime.admin,
    organizationId: runtime.scope.organizationId,
    userId: runtime.actor.userId,
    toolName: "produce_platform_report",
    flavor: "saas",
    env: runtime.env,
    preferred: { provider: runtime.settings.preferredProvider, model: runtime.settings.preferredModel },
    modelTransport: runtime.modelTransport,
    sourceMaterial: runtime.sourceMaterial,
    research: runtime.research,
    onProgress: runtime.onProgress,
    isCancelled: runtime.isCancelled,
    now: runtime.now,
    deadlineAt: runtime.deadlineAt,
    args,
  });
}

/**
 * Internet research (organization context): a REAL search against a public
 * search endpoint and REAL page reads, answered with cited sources — or an
 * honest failure that invents nothing. See research.ts.
 */
async function webSearch(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  return runWebSearch(runtime, args);
}

async function readWebpageTool(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  return runReadWebpage(runtime, args);
}

/**
 * SaaS twins of the research tools: same real search, platform context.
 * Defense in depth — the engine already gates the SaaS context and the
 * super-admin identity; the handler re-verifies both, as every SaaS handler
 * does (see producePlatformReport).
 */
async function platformWebSearch(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  if (!(runtime.scope.context === "saas" && runtime.actor.isPlatformSuperAdmin)) {
    return {
      ok: false,
      data: {},
      summary: "Platform operations require a verified platform super admin in the SaaS console. Nothing was searched.",
      error: { code: "permission_denied", message: "Not the SaaS Super Admin context." },
    };
  }
  return runWebSearch(runtime, args);
}

async function platformReadWebpageTool(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  if (!(runtime.scope.context === "saas" && runtime.actor.isPlatformSuperAdmin)) {
    return {
      ok: false,
      data: {},
      summary: "Platform operations require a verified platform super admin in the SaaS console. Nothing was read.",
      error: { code: "permission_denied", message: "Not the SaaS Super Admin context." },
    };
  }
  return runReadWebpage(runtime, args);
}

/* ── Cycle 8 — deeper operational reads ─────────────────────────────── */

/** Marking progress for ONE examination, from attempts and answers. */
async function getMarkingProgress(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const id = requireUuid(args.examination_id, "examination_id");
  const exam = await requireOwned(runtime, "exams", id, "id, title, status");
  const [candidatesRes, attemptsRes] = await Promise.all([
    runtime.admin.from("exam_candidates").select("id, full_name, status").eq("exam_id", id),
    runtime.admin
      .from("exam_attempts")
      .select("id, status, score, exam_candidates(full_name)")
      .eq("exam_id", id)
      .limit(500),
  ]);
  if (candidatesRes.error) {
    return {
      ok: false,
      data: {},
      summary: "The candidates could not be read.",
      error: { code: "internal", message: `Candidates could not be read: ${candidatesRes.error.message}` },
    };
  }
  if (attemptsRes.error) {
    return {
      ok: false,
      data: {},
      summary: "The attempts could not be read.",
      error: { code: "internal", message: `Attempts could not be read: ${attemptsRes.error.message}` },
    };
  }
  const candidates = (candidatesRes.data ?? []) as { id: string; full_name: string; status: string }[];
  const attempts = (attemptsRes.data ?? []) as unknown as {
    id: string;
    status: string;
    score: number | null;
    exam_candidates: { full_name: string }[] | { full_name: string } | null;
  }[];
  const candidateName = (embed: { full_name: string }[] | { full_name: string } | null): string =>
    Array.isArray(embed) ? embed[0]?.full_name ?? "candidate" : embed?.full_name ?? "candidate";
  const byState: Record<string, number> = {};
  for (const attempt of attempts) byState[attempt.status] = (byState[attempt.status] ?? 0) + 1;
  const submitted = attempts.filter((a) => a.status === "submitted");
  const marked = attempts.filter((a) => a.status === "marked");
  const unmarkedNames = submitted
    .slice(0, 20)
    .map((a) => candidateName(a.exam_candidates))
    .filter((name, index, all) => all.indexOf(name) === index);
  const awaitingAnswers = submitted.length
    ? await runtime.admin
        .from("exam_answers")
        .select("id", { count: "exact", head: true })
        .in("attempt_id", submitted.map((a) => a.id))
        .is("marked_by", null)
        .is("points_awarded", null)
    : { count: 0, error: null };
  if (awaitingAnswers.error) {
    return {
      ok: false,
      data: {},
      summary: "The answers awaiting a mark could not be read.",
      error: { code: "internal", message: `Answers could not be read: ${awaitingAnswers.error.message}` },
    };
  }
  const summary =
    `Marking for «${exam.title}» — ${candidates.length} candidate(s), ${attempts.length} attempt(s): ` +
    Object.entries(byState)
      .map(([state, count]) => `${count} ${state}`)
      .join(", ") +
    (submitted.length ? `. ${submitted.length} submitted script(s) still await a mark (${awaitingAnswers.count ?? 0} answer(s) unmarked).` : ". Nothing is awaiting a mark.") +
    (marked.length ? ` ${marked.length} attempt(s) already marked.` : "");
  return {
    ok: true,
    data: {
      examination_id: id,
      title: exam.title,
      status: exam.status,
      candidates: candidates.length,
      attempts_total: attempts.length,
      attempts_by_state: byState,
      submitted_awaiting_mark: submitted.length,
      answers_awaiting_mark: awaitingAnswers.count ?? 0,
      unmarked_candidates: unmarkedNames,
      marked_scores: marked.slice(0, 50).map((a) => ({ name: candidateName(a.exam_candidates), score: a.score == null ? null : Number(a.score) })),
    },
    summary,
    preview: {
      kind: "marking",
      title: `Marking — ${exam.title}`,
      sections: [
        {
          heading: "Attempts",
          rows: Object.entries(byState).map(([state, count]) => ({ label: state, value: String(count) })),
        },
        { heading: "Remaining", rows: [{ label: "Submitted awaiting a mark", value: String(submitted.length) }, { label: "Answers unmarked", value: String(awaitingAnswers.count ?? 0) }] },
      ],
    },
  };
}

/** Shape of the whole question bank: topics, difficulties, statuses, gaps. */
async function getQuestionCoverage(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const subjectId = optionalUuid(args.subject_id, "subject_id");
  let query = runtime.admin
    .from("questions")
    .select("id, topic, difficulty, status, subject_id")
    .eq("organization_id", runtime.scope.organizationId)
    .limit(5000);
  if (subjectId) query = query.eq("subject_id", subjectId);
  const { data, error } = await query;
  if (error) {
    return {
      ok: false,
      data: {},
      summary: "The question bank could not be read.",
      error: { code: "internal", message: `Questions could not be read: ${error.message}` },
    };
  }
  const rows = (data ?? []) as { id: string; topic: string | null; difficulty: string | null; status: string | null }[];
  const byTopic: Record<string, { total: number; published: number; drafts: number }> = {};
  const byDifficulty: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  for (const row of rows) {
    const topic = row.topic ?? "uncategorised";
    byTopic[topic] ??= { total: 0, published: 0, drafts: 0 };
    byTopic[topic].total += 1;
    if (row.status === "published") byTopic[topic].published += 1;
    else byTopic[topic].drafts += 1;
    byDifficulty[row.difficulty ?? "unspecified"] = (byDifficulty[row.difficulty ?? "unspecified"] ?? 0) + 1;
    byStatus[row.status ?? "unknown"] = (byStatus[row.status ?? "unknown"] ?? 0) + 1;
  }
  const gaps = TOPIC_CATALOG.map((t) => t.key).filter((key) => (byTopic[key]?.published ?? 0) === 0);
  const topicRows = Object.entries(byTopic)
    .sort((a, b) => b[1].published - a[1].published || b[1].total - a[1].total)
    .map(([topic, counts]) => ({ topic, ...counts }));
  const summary =
    `${rows.length} question(s) in the bank${subjectId ? " for this subject" : ""}: ` +
    `${Object.entries(byStatus).map(([status, count]) => `${count} ${status}`).join(", ")}. ` +
    (gaps.length
      ? `No published questions on: ${gaps.slice(0, 10).join(", ")}${gaps.length > 10 ? ` (+${gaps.length - 10} more)` : ""}.`
      : "Every catalogue topic holds at least one published question.");
  return {
    ok: true,
    data: {
      questions_total: rows.length,
      by_topic: topicRows.slice(0, 50),
      by_difficulty: byDifficulty,
      by_status: byStatus,
      topics_without_published_questions: gaps,
      truncated: rows.length >= 5000,
    },
    summary,
    preview: {
      kind: "analysis",
      title: "Question bank coverage",
      sections: [
        { heading: "Status", rows: Object.entries(byStatus).map(([status, count]) => ({ label: status, value: String(count) })) },
        { heading: "Difficulty", rows: Object.entries(byDifficulty).map(([level, count]) => ({ label: level, value: String(count) })) },
        { heading: "Topics with no published question", bullets: gaps.length ? gaps.slice(0, 12) : ["none — full coverage"] },
      ],
    },
  };
}

/** Registration list and status counts for ONE competition. */
async function listCompetitionRegistrations(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const competitionId = requireUuid(args.competition_id, "competition_id");
  const competition = await requireOwned(runtime, "competitions", competitionId, "id, title");
  const limit = typeof args.limit === "number" ? Math.min(Math.max(Math.round(args.limit), 1), 100) : 50;
  const status = typeof args.status === "string" && args.status.trim() ? args.status.trim() : null;
  const allowedStatuses = ["registered", "admitted", "removed"];
  if (status && !allowedStatuses.includes(status)) {
    return {
      ok: false,
      data: {},
      summary: `Status must be one of: ${allowedStatuses.join(", ")}.`,
      error: { code: "invalid_arguments", message: `Unknown registration status "${status}".` },
    };
  }
  let query = runtime.admin
    .from("competition_registrations")
    .select("id, full_name, status, source, class_id, student_id, created_at, classes(name)")
    .eq("organization_id", runtime.scope.organizationId)
    .eq("competition_id", competitionId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (status) query = query.eq("status", status);
  const [rowsRes, countsRes] = await Promise.all([
    query,
    runtime.admin
      .from("competition_registrations")
      .select("status")
      .eq("organization_id", runtime.scope.organizationId)
      .eq("competition_id", competitionId)
      .limit(2000),
  ]);
  if (rowsRes.error || countsRes.error) {
    const message = rowsRes.error?.message ?? countsRes.error?.message ?? "unknown error";
    return {
      ok: false,
      data: {},
      summary: "The registrations could not be read.",
      error: { code: "internal", message: `Registrations could not be read: ${message}` },
    };
  }
  const counts: Record<string, number> = { registered: 0, admitted: 0, removed: 0 };
  for (const row of (countsRes.data ?? []) as { status: string }[]) {
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  }
  const rows = ((rowsRes.data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: String(row.id),
    full_name: String(row.full_name),
    status: String(row.status),
    source: (row.source as string | null) ?? null,
    class_name: ((row.classes as { name: string } | null)?.name ?? null),
    registered_at: String(row.created_at),
  }));
  const summary =
    `Registrations for «${competition.title}» — ${counts.registered} registered, ${counts.admitted} admitted, ${counts.removed} removed` +
    (rows.length ? `. Showing ${rows.length}:\n` + rows.map((r) => `- ${r.full_name} (${r.status}${r.class_name ? `, ${r.class_name}` : ""})`).join("\n") : ".");
  return {
    ok: true,
    data: { competition_id: competitionId, title: competition.title, counts, registrations: rows, truncated: rows.length >= limit },
    summary,
    links: [{ label: "Open competition", href: `/admin/competitions/${competitionId}` }],
  };
}

/** Issued-certificate tracking with counts by status. */
async function listCertificates(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const status = optionalString(args.status, 40) ?? null;
  const competitionId = optionalUuid(args.competition_id, "competition_id");
  const batchId = optionalUuid(args.batch_id, "batch_id");
  const limit = typeof args.limit === "number" ? Math.min(Math.max(Math.round(args.limit), 1), 100) : 50;
  let detail = runtime.admin
    .from("certificates")
    .select("id, certificate_number, student_name, class_name, competition_name, phase_title, score, rank, distinction, status, batch_id, issued_at, created_at")
    .eq("organization_id", runtime.scope.organizationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  let statusScope = runtime.admin
    .from("certificates")
    .select("status")
    .eq("organization_id", runtime.scope.organizationId)
    .limit(2000);
  if (status) {
    detail = detail.eq("status", status);
    statusScope = statusScope.eq("status", status);
  }
  if (competitionId) {
    detail = detail.eq("competition_id", competitionId);
    statusScope = statusScope.eq("competition_id", competitionId);
  }
  if (batchId) {
    detail = detail.eq("batch_id", batchId);
    statusScope = statusScope.eq("batch_id", batchId);
  }
  const [rowsRes, scopeRes] = await Promise.all([detail, statusScope]);
  if (rowsRes.error || scopeRes.error) {
    const message = rowsRes.error?.message ?? scopeRes.error?.message ?? "unknown error";
    return {
      ok: false,
      data: {},
      summary: "The certificates could not be read.",
      error: { code: "internal", message: `Certificates could not be read: ${message}` },
    };
  }
  const counts: Record<string, number> = {};
  for (const row of (scopeRes.data ?? []) as { status: string }[]) {
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  }
  const rows = ((rowsRes.data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: String(row.id),
    certificate_number: (row.certificate_number as string | null) ?? null,
    student_name: (row.student_name as string | null) ?? null,
    class_name: (row.class_name as string | null) ?? null,
    competition_name: (row.competition_name as string | null) ?? null,
    phase_title: (row.phase_title as string | null) ?? null,
    rank: (row.rank as number | null) ?? null,
    distinction: (row.distinction as string | null) ?? null,
    status: String(row.status),
    issued_at: (row.issued_at as string | null) ?? null,
  }));
  const scopeNote = [status && `status ${status}`, competitionId && "one competition", batchId && "one batch"].filter(Boolean).join(", ");
  const summary =
    `${Object.values(counts).reduce((a, b) => a + b, 0)} certificate(s)${scopeNote ? ` (${scopeNote})` : ""}: ` +
    (Object.entries(counts).map(([key, value]) => `${value} ${key}`).join(", ") || "none yet") +
    (rows.length ? `. Showing ${rows.length} most recent.` : ".");
  return {
    ok: true,
    data: { counts, certificates: rows, truncated: rows.length >= limit },
    summary,
    links: [{ label: "Open certificates", href: "/admin/certificates" }],
  };
}

/** One student's results across examinations plus attendance counts. */
async function getStudentProgress(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const studentId = requireUuid(args.student_id, "student_id");
  const student = await requireOwned(runtime, "students", studentId, "id, full_name, student_ref");
  const from = args.from ? requireDate(args.from, "from") : null;
  const to = args.to ? requireDate(args.to, "to") : null;
  const attemptsRes = await runtime.admin
    .from("exam_attempts")
    .select("id, status, score, exam_id, exams(title)")
    .eq("student_id", studentId)
    .limit(500);
  if (attemptsRes.error) {
    return {
      ok: false,
      data: {},
      summary: "The attempt history could not be read.",
      error: { code: "internal", message: `Attempts could not be read: ${attemptsRes.error.message}` },
    };
  }
  const attempts = (attemptsRes.data ?? []) as Record<string, unknown>[];
  const results = attempts.map((row) => ({
    exam_id: String(row.exam_id),
    title: String((row.exams as { title: string } | null)?.title ?? "examination"),
    status: String(row.status),
    score: row.score == null ? null : Number(row.score),
  }));
  const scores = results.map((r) => r.score).filter((s): s is number => typeof s === "number");
  const average = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : null;

  let periodSessionsQuery = runtime.admin
    .from("attendance_sessions")
    .select("id")
    .eq("organization_id", runtime.scope.organizationId)
    .limit(2000);
  if (from) periodSessionsQuery = periodSessionsQuery.gte("session_date", from);
  if (to) periodSessionsQuery = periodSessionsQuery.lte("session_date", to);
  const periodSessionsRes = await periodSessionsQuery;
  if (periodSessionsRes.error) {
    return {
      ok: false,
      data: {},
      summary: "The attendance history could not be read.",
      error: { code: "internal", message: `Attendance could not be read: ${periodSessionsRes.error.message}` },
    };
  }
  const periodSessionIds = ((periodSessionsRes.data ?? []) as { id: string }[]).map((row) => row.id);
  const attendanceCounts: Record<string, number> = {};
  if (periodSessionIds.length) {
    const attendanceRes = await runtime.admin
      .from("attendance_records")
      .select("id, status")
      .eq("student_id", studentId)
      .in("session_id", periodSessionIds)
      .limit(2000);
    if (attendanceRes.error) {
      return {
        ok: false,
        data: {},
        summary: "The attendance history could not be read.",
        error: { code: "internal", message: `Attendance could not be read: ${attendanceRes.error.message}` },
      };
    }
    for (const row of (attendanceRes.data ?? []) as { status: string }[]) {
      attendanceCounts[row.status] = (attendanceCounts[row.status] ?? 0) + 1;
    }
  }
  const period = [from && `from ${from}`, to && `to ${to}`].filter(Boolean).join(" ") || "all time";
  const summary =
    `${student.full_name} — ${results.length} examination attempt(s) (${period}): ` +
    (scores.length ? `average ${average} across ${scores.length} marked score(s). ` : "no marked scores yet. ") +
    (Object.keys(attendanceCounts).length
      ? `Attendance: ${Object.entries(attendanceCounts).map(([key, value]) => `${value} ${key}`).join(", ")}.`
      : "No attendance records in this period.");
  return {
    ok: true,
    data: {
      student: { id: studentId, full_name: student.full_name, student_ref: student.student_ref ?? null },
      attempts: results,
      average_score: average,
      attendance: attendanceCounts,
      period: { from, to },
    },
    summary,
    links: [{ label: "Open student", href: `/dashboard/students/${studentId}` }],
  };
}

/** Absence/lateness analytics for a class or the whole organization. */
async function getAttendanceSummary(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const classId = optionalUuid(args.class_id, "class_id");
  const to = args.to ? requireDate(args.to, "to") : new Date().toISOString().slice(0, 10);
  const from = args.from ? requireDate(args.from, "from") : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  let sessionsQuery = runtime.admin
    .from("attendance_sessions")
    .select("id, class_id, session_date, session_slot, status, classes(name)")
    .eq("organization_id", runtime.scope.organizationId)
    .gte("session_date", from)
    .lte("session_date", to)
    .order("session_date", { ascending: false })
    .limit(2000);
  if (classId) sessionsQuery = sessionsQuery.eq("class_id", classId);
  const sessionsRes = await sessionsQuery;
  if (sessionsRes.error) {
    return {
      ok: false,
      data: {},
      summary: "The registers could not be read.",
      error: { code: "internal", message: `Registers could not be read: ${sessionsRes.error.message}` },
    };
  }
  const sessions = ((sessionsRes.data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: String(row.id),
    class_name: ((row.classes as { name: string } | null)?.name ?? null),
    session_date: String(row.session_date),
    session_slot: String(row.session_slot ?? ""),
    status: String(row.status),
  }));
  const sessionIds = sessions.map((s) => s.id);
  const sessionsByStatus: Record<string, number> = {};
  for (const s of sessions) sessionsByStatus[s.status] = (sessionsByStatus[s.status] ?? 0) + 1;

  type AttendanceRecordRow = {
    status: string;
    student_id: string;
    minutes_late: number | null;
    students: { full_name: string }[] | { full_name: string } | null;
    session_id: string;
  };
  let records: AttendanceRecordRow[] = [];
  if (sessionIds.length) {
    const recordsRes = await runtime.admin
      .from("attendance_records")
      .select("id, status, minutes_late, student_id, session_id, students(full_name)")
      .in("session_id", sessionIds)
      .limit(5000);
    if (recordsRes.error) {
      return {
        ok: false,
        data: {},
        summary: "The attendance records could not be read.",
        error: { code: "internal", message: `Records could not be read: ${recordsRes.error.message}` },
      };
    }
    records = (recordsRes.data ?? []) as unknown as AttendanceRecordRow[];
  }
  const recordCounts: Record<string, number> = {};
  const absenceByStudent: Record<string, { name: string; absences: number; lates: number }> = {};
  const filledSessions = new Set<string>();
  for (const record of records) {
    recordCounts[record.status] = (recordCounts[record.status] ?? 0) + 1;
    filledSessions.add(record.session_id);
    const key = record.student_id;
    const embed = record.students;
    const studentName = Array.isArray(embed) ? embed[0]?.full_name ?? "student" : embed?.full_name ?? "student";
    absenceByStudent[key] ??= { name: studentName, absences: 0, lates: 0 };
    if (record.status === "absent") absenceByStudent[key].absences += 1;
    if (record.status === "late") absenceByStudent[key].lates += 1;
  }
  const emptyRegisters = sessions.filter((s) => !filledSessions.has(s.id));
  const topAbsentees = Object.entries(absenceByStudent)
    .filter(([, v]) => v.absences > 0 || v.lates > 0)
    .sort((a, b) => b[1].absences - a[1].absences || b[1].lates - a[1].lates)
    .slice(0, 10)
    .map(([student_id, v]) => ({ student_id, name: v.name, absences: v.absences, lates: v.lates }));
  const summary =
    `Attendance ${from} → ${to}${classId ? " for this class" : " (whole organization)"}: ` +
    `${sessions.length} register(s) (${Object.entries(sessionsByStatus).map(([key, value]) => `${value} ${key}`).join(", ") || "none"}), ` +
    `${records.length} record(s) (${Object.entries(recordCounts).map(([key, value]) => `${value} ${key}`).join(", ") || "none"}). ` +
    (emptyRegisters.length ? `${emptyRegisters.length} register(s) started but left empty. ` : "") +
    (topAbsentees.length ? `Most affected: ${topAbsentees.slice(0, 5).map((s) => `${s.name} (${s.absences} absent, ${s.lates} late)`).join("; ")}.` : "No absences recorded.");
  return {
    ok: true,
    data: {
      period: { from, to },
      registers_total: sessions.length,
      registers_by_status: sessionsByStatus,
      registers_empty: emptyRegisters.slice(0, 20).map((s) => ({ date: s.session_date, slot: s.session_slot, class_name: s.class_name })),
      records_total: records.length,
      records_by_status: recordCounts,
      top_absentees: topAbsentees,
      truncated: records.length >= 5000 || sessions.length >= 2000,
    },
    summary,
    preview: {
      kind: "analysis",
      title: `Attendance ${from} → ${to}`,
      sections: [
        { heading: "Registers", rows: Object.entries(sessionsByStatus).map(([key, value]) => ({ label: key, value: String(value) })) },
        { heading: "Records", rows: Object.entries(recordCounts).map(([key, value]) => ({ label: key, value: String(value) })) },
        { heading: "Most absences", bullets: topAbsentees.slice(0, 8).map((s) => `${s.name} — ${s.absences} absent, ${s.lates} late`) },
      ],
    },
  };
}

/** The organization's journaled AI operations (audit trail). */
async function getOrgActivity(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const limit = typeof args.limit === "number" ? Math.min(Math.max(Math.round(args.limit), 1), 50) : 20;
  const status = optionalString(args.status, 30) ?? null;
  const allowedStatuses = ["started", "succeeded", "failed", "denied", "awaiting_approval"];
  if (status && !allowedStatuses.includes(status)) {
    return {
      ok: false,
      data: {},
      summary: `Status must be one of: ${allowedStatuses.join(", ")}.`,
      error: { code: "invalid_arguments", message: `Unknown status "${status}".` },
    };
  }
  let detail = runtime.admin
    .from("ai_executions")
    .select("id, tool_name, risk, status, surface, latency_ms, error_code, created_at")
    .eq("organization_id", runtime.scope.organizationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  let scope = runtime.admin
    .from("ai_executions")
    .select("status")
    .eq("organization_id", runtime.scope.organizationId)
    .limit(2000);
  if (status) {
    detail = detail.eq("status", status);
    scope = scope.eq("status", status);
  }
  const [rowsRes, scopeRes] = await Promise.all([detail, scope]);
  if (rowsRes.error || scopeRes.error) {
    const message = rowsRes.error?.message ?? scopeRes.error?.message ?? "unknown error";
    return {
      ok: false,
      data: {},
      summary: "The activity journal could not be read.",
      error: { code: "internal", message: `Activity could not be read: ${message}` },
    };
  }
  const counts: Record<string, number> = {};
  for (const row of (scopeRes.data ?? []) as { status: string }[]) {
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  }
  const rows = ((rowsRes.data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: String(row.id),
    tool: String(row.tool_name),
    status: String(row.status),
    risk: (row.risk as string | null) ?? null,
    surface: (row.surface as string | null) ?? null,
    latency_ms: (row.latency_ms as number | null) ?? null,
    error_code: (row.error_code as string | null) ?? null,
    at: String(row.created_at),
  }));
  const summary =
    `${Object.values(counts).reduce((a, b) => a + b, 0)} journaled operation(s) in this workspace` +
    (status ? ` with status ${status}` : "") +
    `: ${Object.entries(counts).map(([key, value]) => `${value} ${key}`).join(", ") || "none"}. ` +
    (rows.length
      ? `Recent: ${rows.slice(0, 5).map((r) => `${r.tool} (${r.status}${r.error_code ? `, ${r.error_code}` : ""})`).join("; ")}.`
      : "Nothing journaled yet.");
  return {
    ok: true,
    data: { counts, operations: rows, truncated: rows.length >= limit },
    summary,
  };
}

/** Workspace members and their roles (who can sign in), from the real membership rows. */
async function listOrgMembers(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const limit = typeof args.limit === "number" ? Math.min(Math.max(Math.round(args.limit), 1), 100) : 50;
  const role = optionalString(args.role, 40) ?? null;
  let detail = runtime.admin
    .from("organization_members")
    .select("id, user_id, role, status, created_at, profiles(email, full_name)")
    .eq("organization_id", runtime.scope.organizationId)
    .order("created_at", { ascending: true })
    .limit(limit);
  let scope = runtime.admin
    .from("organization_members")
    .select("role, status")
    .eq("organization_id", runtime.scope.organizationId)
    .limit(2000);
  if (role) {
    detail = detail.eq("role", role);
    scope = scope.eq("role", role);
  }
  const [rowsRes, scopeRes] = await Promise.all([detail, scope]);
  if (rowsRes.error || scopeRes.error) {
    const message = rowsRes.error?.message ?? scopeRes.error?.message ?? "unknown error";
    return {
      ok: false,
      data: {},
      summary: "The member list could not be read.",
      error: { code: "internal", message: `Members could not be read: ${message}` },
    };
  }
  const counts: Record<string, number> = {};
  let active = 0;
  for (const row of (scopeRes.data ?? []) as { role: string; status: string }[]) {
    counts[row.role] = (counts[row.role] ?? 0) + 1;
    if (row.status === "active") active += 1;
  }
  const rows = ((rowsRes.data ?? []) as Record<string, unknown>[]).map((row) => ({
    user_id: String(row.user_id),
    email: ((row.profiles as { email: string } | null)?.email ?? null),
    full_name: ((row.profiles as { full_name: string } | null)?.full_name ?? null),
    role: String(row.role),
    status: String(row.status),
    joined_at: String(row.created_at),
  }));
  const summary =
    `${Object.values(counts).reduce((a, b) => a + b, 0)} member(s)${role ? ` with role ${role}` : ""} — ${active} active: ` +
    (Object.entries(counts).map(([key, value]) => `${value} ${key}`).join(", ") || "none") +
    (rows.length ? `. Showing ${rows.length}.` : ".");
  return {
    ok: true,
    data: { counts, members: rows, truncated: rows.length >= limit },
    summary,
    links: [{ label: "Open Team & Roles", href: "/dashboard/team" }],
  };
}

/** One assessment's scores and roster, through the gradebook's own service. */
async function getAssessmentResults(runtime: ToolRuntime, args: Record<string, unknown>): Promise<ToolResult> {
  const assessmentId = requireUuid(args.assessment_id, "assessment_id");
  const ctx = await buildSessionContext(runtime);
  // Loaded lazily: the gradebook service pulls the Next/Supabase server graph,
  // which only exists at request time — never when the registry is imported.
  const { loadAssessmentDetail } = await import("../assessmentContributionsServer");
  const detail = await loadAssessmentDetail(runtime.admin, ctx, runtime.scope.organizationId, assessmentId);
  if (!detail) {
    return {
      ok: false,
      data: {},
      summary: "No readable assessment with that id exists in this organization.",
      error: { code: "not_found", message: `Assessment ${assessmentId} was not found or is not visible with your permissions.` },
    };
  }
  const scores = detail.scores.slice(0, 200).map((row) => ({
    student_id: row.studentId,
    student_name: row.studentName,
    score: row.score,
    max_score: row.maxScore,
    percent: row.percent,
    status: row.status,
    comment: row.comment,
  }));
  const missingMarks = detail.roster.filter((entry) => !entry.hasScore).map((entry) => entry.name);
  const events = detail.events.slice(0, 10).map((row) => ({
    action: row.eventType,
    actor: row.actorEmail,
    reason: row.reason,
  }));
  const summary =
    `Assessment «${detail.title}» — status ${detail.status}, category ${detail.categoryLabel}: ` +
    `${scores.length} score(s) recorded, ${missingMarks.length} roster member(s) still missing a mark` +
    (missingMarks.length ? ` (${missingMarks.slice(0, 8).join(", ")}${missingMarks.length > 8 ? "…" : ""})` : "") +
    (events.length ? `. Recent events: ${events.map((e) => e.action).join(", ")}.` : ". No audit events.");
  return {
    ok: true,
    data: {
      assessment_id: assessmentId,
      title: detail.title,
      status: detail.status,
      category: detail.categoryLabel,
      class_name: detail.klass?.name ?? null,
      subject_name: detail.subject?.name ?? null,
      scores,
      scores_returned: scores.length,
      missing_marks: missingMarks,
      recent_events: events,
    },
    summary,
    links: [{ label: "Open gradebook", href: "/dashboard/results" }],
  };
}

const HANDLERS: Record<string, (runtime: ToolRuntime, args: Record<string, unknown>) => Promise<ToolResult>> = {
  get_org_context: (r) => getOrgContext(r),
  list_examinations: listExaminations,
  get_examination: getExamination,
  create_examination: createExamination,
  validate_examination: validateExamination,
  update_examination: updateExamination,
  duplicate_examination: duplicateExamination,
  publish_examination: publishExamination,
  compare_examinations: compareExaminations,
  get_question_bank: getQuestionBank,
  review_questions: reviewQuestions,
  create_question: createQuestion,
  update_question: updateQuestion,
  generate_question: generateQuestion,
  list_quizzes: listQuizzes,
  get_quiz: getQuiz,
  create_quiz: createQuiz,
  update_quiz: updateQuiz,
  get_marking_scheme: getMarkingScheme,
  get_student_responses: getStudentResponses,
  mark_responses: markResponses,
  preview_grade_adjustment: previewGradeAdjustment,
  apply_grade_adjustment: applyGradeAdjustment,
  get_exam_results: getExamResults,
  get_marking_progress: getMarkingProgress,
  get_question_coverage: getQuestionCoverage,
  list_competition_registrations: listCompetitionRegistrations,
  list_certificates: listCertificates,
  get_student_progress: getStudentProgress,
  get_attendance_summary: getAttendanceSummary,
  get_org_activity: getOrgActivity,
  list_org_members: listOrgMembers,
  get_assessment_results: getAssessmentResults,
  publish_results: publishResults,
  get_class_statistics: getClassStatistics,
  analyze_exam_performance: analyzeExamPerformance,
  list_ai_agents: (r) => listAiAgents(r),
  register_ai_agent: registerAiAgent,
  revoke_ai_agent: revokeAiAgent,
  get_school_structure: getSchoolStructure,
  list_students: listStudents,
  get_student: getStudent,
  create_student: createStudent,
  list_teachers: listTeachers,
  get_teacher_responsibilities: getTeacherResponsibilities,
  manage_teaching_assignment: manageTeachingAssignment,
  get_effective_permissions: getEffectivePermissions,
  list_classes: listClasses,
  list_subjects: listSubjects,
  create_class: createClassTool,
  create_subject: createSubjectTool,
  diagnose_school: diagnoseSchoolTool,
  create_assessment: createAssessmentTool,
  create_competition: createCompetition,
  list_competitions: listCompetitions,
  get_competition: getCompetition,
  update_competition: updateCompetition,
  set_competition_status: setCompetitionStatus,
  get_competition_rankings: getCompetitionRankings,
  get_certificate_eligibility: getCertificateEligibility,
  prepare_competition_certificates: prepareCompetitionCertificates,
  list_live_classes: listLiveClasses,
  get_live_class: getLiveClass,
  create_live_class: createLiveClassTool,
  invite_live_class_participant: inviteLiveClassParticipant,
  list_proctoring_reviews: listProctoringReviews,
  transcribe_audio: transcribeAudioTool,
  produce_document: produceDocument,
  produce_platform_report: producePlatformReport,
  web_search: webSearch,
  read_webpage: readWebpageTool,
  platform_web_search: platformWebSearch,
  platform_read_webpage: platformReadWebpageTool,
  record_assessment_scores: recordAssessmentScores,
  read_attendance_register: readAttendanceRegister,
  record_attendance: recordAttendance,
  lock_attendance_register: lockAttendanceRegister,
  transfer_student: transferStudent,
  /* SaaS Super Admin platform tools (context-gated, read-only). */
  ...SAAS_HANDLERS,

};

export async function runTool(name: string, args: Record<string, unknown>, runtime: ToolRuntime): Promise<ToolResult> {
  const handler = HANDLERS[name];
  if (!handler) throw new ToolError("unsupported", `There is no handler for "${name}".`);
  return handler(runtime, args);
}

/** Exported for tests: the scorer is the same one candidates are marked with. */
export { scoreAnswer };
