/**
 * Question-level pedagogical feedback and the personalised result summary.
 *
 * Two rules govern everything here:
 *
 *  1. Nothing is revealed before the existing release conditions are met. These
 *     functions are pure and are only called with a published result; the gate
 *     lives in `/api/exam/state` (`submitted && resultsPublished`) and is not
 *     re-implemented or relaxed here.
 *  2. The summary describes evidence, not flattery. A score above the pass mark
 *     does not assert mastery of a topic the candidate lost marks on, and a
 *     score below it never humiliates — it names the topics to revise.
 */
import {
  aggregateCriteria,
  criterionBand,
  type CriterionBand,
} from "./examResults";
import { normaliseCriterionShares } from "./criterionShares";

export const DEFAULT_PASS_PERCENT = 50;

/**
 * The pass mark for one examination.
 *
 * An examination may carry its own `settings.pass_mark_percent`. When it does
 * not, the fallback is the CONFIGURED platform/organization default resolved
 * from `assessment.default_pass_percent` (src/lib/assessmentConfig.ts) and
 * passed in by the server caller — not a literal 50 repeated at every call
 * site. Audit finding 3.1: that literal existed in fourteen places while
 * platform_settings.exam_pass_threshold, the setting an administrator was
 * editing, was read by nothing at all.
 *
 * Pure, so the candidate client can use the same function the server used.
 */
export function passMarkFrom(settings: unknown, configuredDefault?: number | null): number {
  const stored =
    settings && typeof settings === "object" && !Array.isArray(settings)
      ? (settings as Record<string, unknown>).pass_mark_percent
      : undefined;
  const fromExam = Number(stored);
  if (Number.isFinite(fromExam) && fromExam >= 0 && fromExam <= 100) return fromExam;
  const fromConfig = Number(configuredDefault);
  if (Number.isFinite(fromConfig) && fromConfig >= 0 && fromConfig <= 100) return fromConfig;
  return DEFAULT_PASS_PERCENT;
}

export { criterionBand };
export type { CriterionBand };

export interface FeedbackInput {
  /** Topic as authored on the question. */
  topic?: string | null;
  /** MYP criterion letter, when the paper is criterion-mapped. */
  criterion?: string | null;
  /** Stored marking scheme (teacher-facing text, shown after release). */
  markingCriteria?: string | null;
  /** Stored "what to do next time" line. */
  nextTimeHint?: string | null;
  /** The published explanation / worked solution. */
  explanation?: string | null;
}

export interface QuestionFeedback {
  /** What the question was assessing. */
  assessed: string | null;
  /** The marking scheme, when the paper published one. */
  scheme: string | null;
  /** How to approach the same idea next time. */
  improve: string | null;
  /** True when at least one field has content. */
  any: boolean;
}

const clean = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
};

/**
 * Assemble the four-part feedback block for a released question. Fields the
 * paper did not author are omitted rather than filled with generic advice —
 * "revise the topic" is not feedback.
 */
export function questionFeedback(input: FeedbackInput): QuestionFeedback {
  const assessedParts: string[] = [];
  const topic = clean(input.topic);
  if (topic) assessedParts.push(topic);
  if (clean(input.criterion)) assessedParts.push(`MYP Criterion ${input.criterion}`);
  const assessed = assessedParts.length ? assessedParts.join(" · ") : null;
  const scheme = clean(input.markingCriteria);
  const improve = clean(input.nextTimeHint);
  return { assessed, scheme, improve, any: Boolean(assessed || scheme || improve) };
}

export interface TopicScore {
  topic: string;
  awarded: number;
  max: number;
  percent: number;
  band: "Strong" | "Developing" | "Needs work";
}

export interface CriterionScore {
  /** Canonical criterion key (trimmed, upper-cased). */
  criterion: string;
  /** "Criterion A" — the short form printed beside a question number. */
  label: string | null;
  /** The official MYP name, or null when the letter has no mapping. */
  title: string | null;
  awarded: number;
  max: number;
  percent: number;
  band: "Strong" | "Developing" | "Needs work";
  /** Indicative MYP level band, only for criterion-mapped papers. */
  level: string | null;
}

export interface ResultSummary {
  awarded: number;
  max: number;
  percent: number;
  passPercent: number;
  passed: boolean;
  /** Objective (auto-marked) questions. */
  objective: { awarded: number; max: number; percent: number; count: number };
  /** Structured / constructed-response questions (auto or manual). */
  structured: { awarded: number; max: number; percent: number; count: number };
  topics: TopicScore[];
  criteria: CriterionScore[];
  strongTopics: string[];
  weakTopics: string[];
  /** True when some structured answers still await a human mark. */
  pendingManual: boolean;
  /** Number of questions whose result is not final. */
  pendingCount: number;
  message: string;
}

/**
 * Only what the summary needs. Keeping this structural (rather than importing
 * the full published result) means the summary works identically for the
 * candidate screen, a teacher report and a print export without dragging the
 * rendered-explanation payload through every caller.
 */
export interface ResultQuestion {
  type: string;
  topic?: string | null;
  criterion?: string | null;
  /** Set when one question carries marks in more than one criterion. */
  criterionShares?: { criterion: string; points: number }[] | null;
  points: number;
  result: { points_awarded?: number | null; is_correct?: boolean | null } | null;
}

const OBJECTIVE_TYPES = new Set([
  "single_choice", "multiple_choice", "multiple_select", "true_false", "numeric",
  "short_answer", "ordering", "matching", "dragdrop", "math_workspace", "poll",
]);

/** Question types whose mark is decided by a human, not by the scorer. */
export const isManualType = (type: string) => type === "open_ended";

// The band and level rules now live with the criterion vocabulary they belong
// to (src/lib/examResults.ts) so a report and a result screen can never
// disagree about what "Level 5–6" means.
const band = criterionBand;

function pct(awarded: number, max: number): number {
  return max > 0 ? Math.round((awarded / max) * 1000) / 10 : 0;
}

/**
 * Build the complete result summary from the questions the candidate received.
 * Unanswered questions count as zero (they are part of the paper), and an
 * unmarked structured answer is excluded from the totals but reported as
 * pending so a provisional percentage is never presented as final.
 */
export function resultSummary(questions: ResultQuestion[], passPercent = DEFAULT_PASS_PERCENT): ResultSummary {
  let awarded = 0;
  let max = 0;
  let pendingCount = 0;
  const objective = { awarded: 0, max: 0, count: 0 };
  const structured = { awarded: 0, max: 0, count: 0 };
  const topicMap = new Map<string, { awarded: number; max: number }>();
  // Criterion rows are collected here and aggregated by the shared helper, so
  // the per-criterion maths is identical wherever it is reported.
  const criterionRows: { criterion: string | null; points: number; awarded: number }[] = [];

  for (const question of questions) {
    const points = Number(question.points) || 0;
    const result = question.result;
    const isObjective = OBJECTIVE_TYPES.has(question.type);
    const manualPending = isManualType(question.type) && (!result || result.points_awarded === null);
    if (manualPending) { pendingCount += 1; continue; }

    const got = Math.max(0, Math.min(points, Number(result?.points_awarded ?? 0)));
    awarded += got;
    max += points;

    const bucket = isObjective ? objective : structured;
    bucket.awarded += got;
    bucket.max += points;
    bucket.count += 1;

    const topic = (question.topic ?? "General").trim() || "General";
    const t = topicMap.get(topic) ?? { awarded: 0, max: 0 };
    t.awarded += got; t.max += points; topicMap.set(topic, t);

    const shares = normaliseCriterionShares(question.criterionShares, points);
    if (shares) {
      // A split question contributes its own share of the marks to each
      // criterion. The award is split in the same proportion, so the criterion
      // percentages cannot exceed their printed maxima and the paper total is
      // still counted exactly once.
      for (const share of shares) {
        criterionRows.push({
          criterion: share.criterion,
          points: share.points,
          awarded: round(got * (share.points / points)),
        });
      }
    } else {
      criterionRows.push({ criterion: question.criterion ?? null, points, awarded: got });
    }
  }

  const topics: TopicScore[] = [...topicMap.entries()]
    .map(([topic, value]) => ({ topic, awarded: round(value.awarded), max: round(value.max), percent: pct(value.awarded, value.max), band: band(pct(value.awarded, value.max)) }))
    .sort((a, b) => b.max - a.max || a.topic.localeCompare(b.topic));

  const criteria: CriterionScore[] = aggregateCriteria(criterionRows).map((row) => ({
    criterion: row.criterion,
    label: row.label,
    title: row.title,
    awarded: row.awarded,
    max: row.max,
    percent: row.percent,
    band: row.band,
    level: row.level,
  }));

  const percent = pct(awarded, max);
  const passed = percent >= passPercent;
  const strongTopics = topics.filter((topic) => topic.band === "Strong").map((topic) => topic.topic);
  const weakTopics = topics.filter((topic) => topic.band === "Needs work").map((topic) => topic.topic);

  return {
    awarded: round(awarded),
    max: round(max),
    percent,
    passPercent,
    passed,
    objective: { awarded: round(objective.awarded), max: round(objective.max), percent: pct(objective.awarded, objective.max), count: objective.count },
    structured: { awarded: round(structured.awarded), max: round(structured.max), percent: pct(structured.awarded, structured.max), count: structured.count },
    topics,
    criteria,
    strongTopics,
    weakTopics,
    pendingManual: pendingCount > 0,
    pendingCount,
    message: passed
      ? passMessage({ percent, passPercent, strongTopics, weakTopics, pendingCount })
      : belowPassMessage({ percent, passPercent, strongTopics, weakTopics, topics, pendingCount }),
  };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function list(names: string[], limit = 3): string {
  const shown = names.slice(0, limit);
  if (!shown.length) return "";
  if (shown.length === 1) return shown[0];
  return `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
}

export interface MessageInput {
  percent: number;
  passPercent: number;
  strongTopics: string[];
  weakTopics: string[];
  topics?: TopicScore[];
  pendingCount: number;
}

/**
 * Encouraging, honest message for a candidate at or above the pass mark.
 * It never claims mastery: any topic below "Strong" is named as still to
 * strengthen, and a pending manual mark is disclosed.
 */
export function passMessage(input: MessageInput): string {
  const base = `Congratulations! You have achieved the required average with ${input.percent}% against a pass mark of ${input.passPercent}%. Your performance shows that you are making good progress towards your upcoming examination. You are on the right track and building the skills needed to face challenging examination questions.`;
  const strengthen = input.weakTopics.length
    ? ` Do not read this as mastery of every topic: ${list(input.weakTopics)} still need work, so revise those before the examination.`
    : input.topics?.some((topic) => topic.band === "Developing")
      ? ` Keep strengthening the topics marked “Developing” — a pass mark is a floor, not a ceiling.`
      : " Keep practising under timed conditions so this standard holds on the day.";
  const pending = input.pendingCount
    ? ` ${input.pendingCount} structured answer${input.pendingCount === 1 ? " is" : "s are"} still awaiting your examiner's mark, so this percentage may change.`
    : "";
  return `${base}${strengthen}${pending} Well done!`;
}

/**
 * Constructive message for a candidate below the pass mark. It names the
 * topics to revise and points at the method rather than at the candidate.
 */
export function belowPassMessage(input: MessageInput): string {
  const focus = input.weakTopics.length
    ? input.weakTopics
    : (input.topics ?? []).filter((topic) => topic.band === "Developing").map((topic) => topic.topic);
  const target = focus.length ? ` Start with ${list(focus)}: those are the topics where you lost the most marks.` : "";
  const pending = input.pendingCount
    ? ` ${input.pendingCount} structured answer${input.pendingCount === 1 ? " is" : "s are"} still awaiting marking, so this percentage may rise.`
    : "";
  return `You have not yet reached the required average (${input.percent}% against a pass mark of ${input.passPercent}%), but this is an opportunity to improve before your upcoming examination.${target} Review the feedback underneath each question, study the marking scheme carefully and practise similar problems. Focus on understanding the mathematical methods rather than memorising answers: the worked solutions show the reasoning a marker is looking for. With consistent practice, you can improve your performance.${pending} Keep working hard!`;
}
