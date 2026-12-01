/**
 * The marking queue for one examination — pure, so it can be tested without a
 * database and reasoned about without a browser.
 *
 * The examination page already derives "what still awaits a human mark" inline.
 * This module exists because a *grading* surface needs a different question
 * answered: not "what is in the pile" but "what do I open next, and where do I
 * go when I have marked it". That ordering has to be stable — a marker who
 * saves a mark and lands on a different script has lost their place — so it is
 * decided here, once, and both the loader and the tests read the same function.
 *
 * Rules encoded below, each of which was a defect in a naive ordering:
 *
 *   * an attempt that is still being sat is not markable, and must never appear;
 *   * `assess_parts` answers arrive auto-scored from their typed parts, so they
 *     are not "awaiting a first mark" — they are review candidates and sort
 *     after every genuinely unmarked script;
 *   * within one attempt the order is the paper's order, not the database's;
 *   * scripts submitted earliest come first: a candidate whose paper has waited
 *     longest is the one whose result is blocking the most people.
 */

/** One answer that a marker may award a first mark to. */
export interface MarkableAnswer {
  answerId: string;
  questionId: string;
  questionType: string;
  prompt: string;
  maxPoints: number;
  /** true when a mark has been recorded — by a person or by the parts engine. */
  marked: boolean;
  /** true when the parts engine scored it: a marker may still review it. */
  autoScored: boolean;
  pointsAwarded: number | null;
  markerNote: string | null;
}

/** One candidate script (attempt), with its markable answers in paper order. */
export interface MarkableScript {
  attemptId: string;
  candidateName: string;
  /** Position in `exam_attempts.started_at` order, 1-based. */
  position: number;
  submittedAt: string | null;
  unmarkedCount: number;
  answers: MarkableAnswer[];
}

export interface MarkingQueue {
  scripts: MarkableScript[];
  /** Answers a human must mark before the attempt can reach `marked`. */
  unmarkedAnswers: number;
  /** Scripts with at least one unmarked answer. */
  unmarkedScripts: number;
  /** Answers auto-scored from typed parts that a marker may still review. */
  reviewAnswers: number;
  totalScripts: number;
}

export interface QueueInputAttempt {
  id: string;
  status: string;
  submittedAt: string | null;
  startedAt: string | null;
  candidateName: string | null;
  answers: {
    id: string;
    questionId: string;
    questionType: string;
    prompt: string;
    maxPoints: number;
    isCorrect: boolean | null;
    pointsAwarded: number | null;
    markerNote: string | null;
  }[];
  /** Paper order: question id → index. Unknown questions sort last. */
  paperOrder: Map<string, number>;
}

/** Answer types a human marks. Mirrors the exam page and `MARKABLE_QUESTION_TYPES`. */
export const MARKABLE_TYPES: readonly string[] = ["open_ended", "assess_parts"];

/** Types that require a first human mark; `assess_parts` is auto-scored. */
export const FIRST_MARK_REQUIRED: readonly string[] = ["open_ended"];

const STATUSES_MARKABLE = new Set(["submitted", "auto_submitted", "marked"]);

export function buildMarkingQueue(attempts: readonly QueueInputAttempt[]): MarkingQueue {
  const scripts: MarkableScript[] = [];

  for (const attempt of attempts) {
    if (!STATUSES_MARKABLE.has(attempt.status)) continue;
    const markable = attempt.answers
      .filter((ans) => MARKABLE_TYPES.includes(ans.questionType))
      .sort((a, b) => {
        const ai = attempt.paperOrder.get(a.questionId) ?? Number.MAX_SAFE_INTEGER;
        const bi = attempt.paperOrder.get(b.questionId) ?? Number.MAX_SAFE_INTEGER;
        if (ai !== bi) return ai - bi;
        return a.id.localeCompare(b.id);
      });
    if (markable.length === 0) continue;

    const answers: MarkableAnswer[] = markable.map((ans) => ({
      answerId: ans.id,
      questionId: ans.questionId,
      questionType: ans.questionType,
      prompt: ans.prompt,
      maxPoints: ans.maxPoints,
      marked: ans.isCorrect !== null,
      // Auto-scored by the parts engine rather than by a person. The two are
      // distinguished because a marker reading "marked" assumes a human has
      // seen it, and for assess_parts nobody has.
      autoScored: ans.isCorrect !== null && !FIRST_MARK_REQUIRED.includes(ans.questionType),
      pointsAwarded: ans.pointsAwarded,
      markerNote: ans.markerNote,
    }));

    scripts.push({
      attemptId: attempt.id,
      candidateName: attempt.candidateName?.trim() || "Unnamed candidate",
      position: 0,
      submittedAt: attempt.submittedAt,
      unmarkedCount: answers.filter((a) => !a.marked && FIRST_MARK_REQUIRED.includes(a.questionType)).length,
      answers,
    });
  }

  // Submitted earliest first; an attempt with no submission time falls back to
  // its position in the input (which the loader supplies in `started_at` order)
  // rather than to the epoch, so it cannot jump ahead of work that really waited.
  const ordered = scripts
    .map((script, index) => ({ script, index }))
    .sort((a, b) => {
      const at = a.script.submittedAt ? Date.parse(a.script.submittedAt) : Number.POSITIVE_INFINITY;
      const bt = b.script.submittedAt ? Date.parse(b.script.submittedAt) : Number.POSITIVE_INFINITY;
      if (at !== bt) return at - bt;
      return a.index - b.index;
    });

  const finalScripts = ordered.map(({ script }, index) => ({ ...script, position: index + 1 }));

  return {
    scripts: finalScripts,
    unmarkedAnswers: finalScripts.reduce((sum, s) => sum + s.unmarkedCount, 0),
    unmarkedScripts: finalScripts.filter((s) => s.unmarkedCount > 0).length,
    reviewAnswers: finalScripts.reduce(
      (sum, s) => sum + s.answers.filter((a) => !FIRST_MARK_REQUIRED.includes(a.questionType)).length,
      0,
    ),
    totalScripts: finalScripts.length,
  };
}

/**
 * The next script to open after a mark is saved.
 *
 * `markedAnswerIds` are the answers the marker has just finished with, so the
 * next target is the first script that still has an unmarked answer *other than
 * those* — a marker who saves the last answer of script 3 must land on script 4,
 * not be sent back to script 3's now-empty row.
 */
export function nextScript(
  queue: MarkingQueue,
  current: string | null,
  markedAnswerIds: ReadonlySet<string> = new Set(),
): MarkableScript | null {
  const stillOwed = (script: MarkableScript) =>
    script.answers.some(
      (ans) => !ans.marked && FIRST_MARK_REQUIRED.includes(ans.questionType) && !markedAnswerIds.has(ans.answerId),
    );

  const candidates = queue.scripts.filter(stillOwed);
  if (candidates.length === 0) return null;
  if (!current) return candidates[0];
  const currentIndex = queue.scripts.findIndex((s) => s.attemptId === current);
  if (currentIndex === -1) return candidates[0];
  return candidates.find((s) => s.position > queue.scripts[currentIndex].position) ?? candidates[0];
}

/** A short, readable summary for the queue header. */
export function queueSummary(queue: MarkingQueue): string {
  if (queue.totalScripts === 0) return "No submitted scripts on this examination yet.";
  if (queue.unmarkedAnswers === 0) {
    return queue.reviewAnswers > 0
      ? "Every written answer has a mark. Typed working can still be reviewed below."
      : "Every written answer has a mark.";
  }
  const scripts = queue.unmarkedScripts === 1 ? "1 script" : `${queue.unmarkedScripts} scripts`;
  const answers = queue.unmarkedAnswers === 1 ? "1 answer" : `${queue.unmarkedAnswers} answers`;
  // The verb agrees with the subject of the sentence, which is the answers.
  return `${answers} across ${scripts} still ${queue.unmarkedAnswers === 1 ? "needs" : "need"} a first mark.`;
}
