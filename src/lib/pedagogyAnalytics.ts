/**
 * Pedagogical analysis: what a set of marked answers actually says.
 *
 * This module answers a teacher's real question — "where did the class lose
 * marks, and on what?" — from data that exists: which questions were answered,
 * whether each answer was judged correct, the points awarded, and the points
 * available. It never guesses at a skill a question did not declare, never
 * turns a missing mark into a wrong answer, and never calls a small sample a
 * pattern.
 *
 * Everything here is deterministic. AI, where the deployment has it configured,
 * is used only to *phrase* a recommendation (see `pedagogyServer.ts`); the
 * findings themselves are computed, so they can be shown as verified and a
 * generated sentence can be shown as generated.
 */

/** One question's outcome across a group of scripts. */
export interface QuestionTally {
  questionId: string;
  /** Topic as the question records it; null when the author declared none. */
  topic: string | null;
  difficulty: "easy" | "medium" | "hard" | null;
  questionType: string;
  prompt: string;
  pointsAvailable: number;

  /** Scripts that contain this question at all. */
  scripts: number;
  /** Scripts where this question was judged correct. */
  correct: number;
  /** Scripts where this question was judged incorrect. */
  incorrect: number;
  /** Scripts where no judgement exists — unmarked, or left blank. */
  unjudged: number;
  /** Scripts where the candidate submitted nothing for this question. */
  unanswered: number;
  /** Points actually awarded, over judged scripts. */
  pointsAwarded: number;
  /** Points available, over judged scripts (unjudged scripts are excluded). */
  pointsPossible: number;
}

export type WeaknessKind =
  /** The class answered badly on a topic that several questions test. */
  | "topic_gap"
  /** One specific question the class mostly got wrong. */
  | "question_gap"
  /** A question most of the class left blank. */
  | "unanswered"
  /** A large share of this group's answers were never judged at all. */
  | "marking_gap";

export interface Weakness {
  key: string;
  kind: WeaknessKind;
  /** What is weak, phrased as a fact with the figure that proves it. */
  statement: string;
  /** The measured share, and the denominator it was measured over. */
  rate: { percent: number; of: number } | null;
  /** How many distinct questions contribute. */
  questions: number;
  topic: string | null;
  severity: "high" | "medium" | "low";
  /**
   * The evidence, spelled out: which questions, and how the class did on each.
   * This is what lets a teacher check the claim instead of trusting it.
   */
  evidence: { questionId: string; prompt: string; correct: number; of: number }[];
}

export interface Remediation {
  key: string;
  forWeakness: string;
  topic: string | null;
  /** Concrete classroom activity, chosen from the kind of weakness. */
  activity: string;
  /** How to check it worked — a measurable follow-up, not encouragement. */
  check: string;
  /** The questions to re-use or mirror. */
  questionIds: string[];
}

/** Below this share correct, a question is a problem. */
export const QUESTION_WEAK_THRESHOLD = 60;
/** Below this share correct, a topic is a gap. */
export const TOPIC_WEAK_THRESHOLD = 60;
/** A topic needs at least this many judged questions to be called a pattern. */
export const MIN_QUESTIONS_FOR_TOPIC = 2;
/** A claim about a group needs at least this many judged answers behind it. */
export const MIN_JUDGED_ANSWERS = 5;
/** Above this share unjudged, the marking itself is the finding. */
export const MARKING_GAP_THRESHOLD = 30;

const percent = (numerator: number, denominator: number): number =>
  denominator === 0 ? 0 : Math.round((numerator / denominator) * 1000) / 10;

/**
 * Turn raw per-question tallies into findings.
 *
 * Ordering is by how much of the group is affected, and severity distinguishes a
 * systemic gap (a topic, several questions) from a single bad question — which
 * may be a badly worded question rather than a weak class, and is labelled so.
 */
export function analyseWeaknesses(tallies: QuestionTally[]): Weakness[] {
  const weaknesses: Weakness[] = [];

  // ── Marking gaps come first: nothing else can be trusted over unjudged work.
  const totalJudged = tallies.reduce((sum, t) => sum + t.correct + t.incorrect, 0);
  const totalAnswers = tallies.reduce((sum, t) => sum + t.correct + t.incorrect + t.unjudged, 0);
  const unjudgedShare = percent(totalAnswers - totalJudged, totalAnswers);
  if (totalAnswers >= MIN_JUDGED_ANSWERS && unjudgedShare >= MARKING_GAP_THRESHOLD) {
    weaknesses.push({
      key: "marking_gap",
      kind: "marking_gap",
      statement: `${unjudgedShare}% of answers (${totalAnswers - totalJudged} of ${totalAnswers}) have no judgement, so any conclusion about this group is provisional.`,
      rate: { percent: unjudgedShare, of: totalAnswers },
      questions: tallies.filter((t) => t.unjudged > 0).length,
      topic: null,
      severity: unjudgedShare >= 60 ? "high" : "medium",
      evidence: tallies
        .filter((t) => t.unjudged > 0)
        .sort((a, b) => b.unjudged - a.unjudged)
        .slice(0, 5)
        .map((t) => ({ questionId: t.questionId, prompt: t.prompt, correct: t.correct, of: t.correct + t.incorrect })),
    });
  }

  // ── Per-question gaps.
  for (const tally of tallies) {
    const judged = tally.correct + tally.incorrect;
    if (judged < MIN_JUDGED_ANSWERS) continue;
    const rate = percent(tally.correct, judged);
    if (rate >= QUESTION_WEAK_THRESHOLD) continue;
    weaknesses.push({
      key: `question:${tally.questionId}`,
      kind: "question_gap",
      statement: `${rate}% correct (${tally.correct} of ${judged}) on “${truncate(tally.prompt, 90)}”.`,
      rate: { percent: rate, of: judged },
      questions: 1,
      topic: tally.topic,
      severity: rate < 30 ? "high" : rate < 45 ? "medium" : "low",
      evidence: [{ questionId: tally.questionId, prompt: tally.prompt, correct: tally.correct, of: judged }],
    });
  }

  // ── Unanswered questions: distinct from wrong, and worth saying separately.
  for (const tally of tallies) {
    if (tally.scripts < MIN_JUDGED_ANSWERS) continue;
    const unansweredRate = percent(tally.unanswered, tally.scripts);
    // A question almost nobody reached is more often a timing problem than a
    // knowledge problem, so it is labelled as unanswered, not as wrong.
    if (unansweredRate < 40) continue;
    weaknesses.push({
      key: `unanswered:${tally.questionId}`,
      kind: "unanswered",
      statement: `${unansweredRate}% of scripts (${tally.unanswered} of ${tally.scripts}) left “${truncate(tally.prompt, 70)}” blank.`,
      rate: { percent: unansweredRate, of: tally.scripts },
      questions: 1,
      topic: tally.topic,
      severity: unansweredRate >= 70 ? "medium" : "low",
      evidence: [
        { questionId: tally.questionId, prompt: tally.prompt, correct: tally.correct, of: tally.correct + tally.incorrect },
      ],
    });
  }

  // ── Topic gaps: the finding that actually changes a scheme of work. Only
  // topics the questions themselves declared, and only with enough questions to
  // be a pattern rather than one unlucky item.
  const byTopic = new Map<string, QuestionTally[]>();
  for (const tally of tallies) {
    const topic = tally.topic?.trim();
    if (!topic) continue; // never invent a topic
    if (tally.correct + tally.incorrect === 0) continue;
    const list = byTopic.get(topic) ?? [];
    list.push(tally);
    byTopic.set(topic, list);
  }
  for (const [topic, group] of [...byTopic.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (group.length < MIN_QUESTIONS_FOR_TOPIC) continue;
    const correct = group.reduce((sum, t) => sum + t.correct, 0);
    const judged = group.reduce((sum, t) => sum + t.correct + t.incorrect, 0);
    if (judged < MIN_JUDGED_ANSWERS) continue;
    const rate = percent(correct, judged);
    if (rate >= TOPIC_WEAK_THRESHOLD) continue;
    weaknesses.push({
      key: `topic:${topic}`,
      kind: "topic_gap",
      statement: `${rate}% correct across ${group.length} questions on “${topic}” (${correct} of ${judged} answers).`,
      rate: { percent: rate, of: judged },
      questions: group.length,
      topic,
      severity: rate < 40 ? "high" : rate < 55 ? "medium" : "low",
      evidence: group
        .map((t) => ({
          questionId: t.questionId,
          prompt: t.prompt,
          correct: t.correct,
          of: t.correct + t.incorrect,
        }))
        .sort((a, b) => a.correct / Math.max(1, a.of) - b.correct / Math.max(1, b.of)),
    });
  }

  // Severe first, then widest reach. A topic gap outranks a single question at
  // the same severity, because it is the one that changes what to teach.
  const severityRank = { high: 0, medium: 1, low: 2 } as const;
  const kindRank: Record<WeaknessKind, number> = {
    marking_gap: 0,
    topic_gap: 1,
    question_gap: 2,
    unanswered: 3,
  };
  return weaknesses.sort(
    (a, b) =>
      severityRank[a.severity] - severityRank[b.severity] ||
      kindRank[a.kind] - kindRank[b.kind] ||
      (b.rate?.percent ?? 0) - (a.rate?.percent ?? 0) ||
      a.key.localeCompare(b.key),
  );
}

/**
 * A concrete next lesson per finding.
 *
 * Written as an activity a teacher can run tomorrow and a measurable check
 * afterwards, because "revise fractions" is not a plan. Question ids point back
 * at the real questions that exposed the gap, so the follow-up is drawn from the
 * class's own paper rather than a generic worksheet.
 */
export function buildRemediations(weaknesses: Weakness[]): Remediation[] {
  return weaknesses.map((weakness) => {
    const questionIds = weakness.evidence.map((e) => e.questionId);
    if (weakness.kind === "marking_gap") {
      return {
        key: `remediate:${weakness.key}`,
        forWeakness: weakness.key,
        topic: null,
        activity:
          "Mark the outstanding answers before drawing conclusions: open the marking queue and judge the unjudged scripts, oldest first. Nothing below should be acted on until this is complete.",
        check: "Re-run this analysis once the unjudged share falls below 10%; the figures above will move.",
        questionIds,
      };
    }
    if (weakness.kind === "unanswered") {
      return {
        key: `remediate:${weakness.key}`,
        forWeakness: weakness.key,
        topic: weakness.topic,
        activity: `Run the questions in this section under timed conditions — the same question set, ${Math.max(
          5,
          weakness.questions * 3,
        )} minutes — so the class practises allocating time, not just the content.`,
        check: "Re-run the same paper section and compare the blank rate: it should fall below 20%.",
        questionIds,
      };
    }
    if (weakness.kind === "topic_gap") {
      return {
        key: `remediate:${weakness.key}`,
        forWeakness: weakness.key,
        topic: weakness.topic,
        activity: `Re-teach “${weakness.topic}” from the questions the class actually got wrong: work through them one at a time, then set the same questions again with the numbers or context changed.`,
        check: `Set a short topic check on “${weakness.topic}” (3 questions, same difficulty) and target ${Math.min(
          85,
          (weakness.rate?.percent ?? 0) + 25,
        )}% correct.`,
        questionIds,
      };
    }
    return {
      key: `remediate:${weakness.key}`,
      forWeakness: weakness.key,
      topic: weakness.topic,
      activity:
        "Review this question with the class: show the two most common wrong answers and ask the class to explain what each one assumes. Check the wording of the question itself before treating it as a knowledge gap.",
      check: "Re-ask the same question at the end of the next lesson; the correct rate should exceed 70%.",
      questionIds,
    };
  });
}

/** A student's own pattern, built only from their judged answers. */
export interface StudentPattern {
  studentId: string;
  /** Topics where the student is below the same threshold as the class. */
  weakTopics: { topic: string; correct: number; of: number; percent: number }[];
  /** Questions the student got wrong that the class mostly got right. */
  individualGaps: { questionId: string; prompt: string; classCorrect: number; classOf: number }[];
  /** Judged answers behind all of the above. */
  judgedAnswers: number;
  /** True when there is too little evidence to say anything at all. */
  insufficientEvidence: boolean;
}

export const MIN_ANSWERS_FOR_STUDENT_CLAIM = 4;

/**
 * A per-student pattern that is deliberately conservative.
 *
 * `individualGaps` only lists a question when the class did well on it and this
 * student did not — that is the case where extra support is genuinely personal.
 * A question the whole class failed is the class's problem and appears in the
 * group analysis, not here. With fewer than `MIN_ANSWERS_FOR_STUDENT_CLAIM`
 * judged answers the result says so instead of producing a thin claim.
 */
export function analyseStudentPattern(
  studentId: string,
  answers: { questionId: string; correct: boolean; topic: string | null; prompt: string }[],
  classTallies: QuestionTally[],
): StudentPattern {
  const judged = answers.filter((a) => typeof a.correct === "boolean");
  const byTopic = new Map<string, { correct: number; of: number }>();
  for (const answer of judged) {
    const topic = answer.topic?.trim();
    if (!topic) continue;
    const current = byTopic.get(topic) ?? { correct: 0, of: 0 };
    current.of += 1;
    if (answer.correct) current.correct += 1;
    byTopic.set(topic, current);
  }
  const weakTopics = [...byTopic.entries()]
    .map(([topic, v]) => ({ topic, correct: v.correct, of: v.of, percent: percent(v.correct, v.of) }))
    .filter((t) => t.percent < TOPIC_WEAK_THRESHOLD)
    .sort((a, b) => a.percent - b.percent || a.topic.localeCompare(b.topic));

  const tallyById = new Map(classTallies.map((t) => [t.questionId, t]));
  // One entry per question, not per wrong answer.
  //
  // A structured answer can be judged per criterion: a 6-mark question may have
  // four judged rows, of which some are correct and some are not. Mapping over
  // every wrong row listed the same question several times, sometimes twice with
  // the same class counts, which reads as several distinct gaps. The student
  // either got the question right or did not; if any criterion for it was wrong,
  // it is a gap, and it is reported once.
  const missedQuestionIds = new Set(judged.filter((a) => !a.correct).map((a) => a.questionId));
  const individualGaps = [...missedQuestionIds]
    .map((questionId) => {
      const tally = tallyById.get(questionId);
      return { questionId, tally };
    })
    .filter(({ tally }) => {
      if (!tally) return false;
      const classJudged = tally.correct + tally.incorrect;
      // Only where the class as a whole managed it.
      return classJudged >= MIN_JUDGED_ANSWERS && percent(tally.correct, classJudged) >= 60;
    })
    .map(({ questionId, tally }) => ({
      questionId,
      prompt: judged.find((a) => a.questionId === questionId)!.prompt,
      classCorrect: tally!.correct,
      classOf: tally!.correct + tally!.incorrect,
    }))
    .sort((a, b) => a.questionId.localeCompare(b.questionId));

  const insufficientEvidence = judged.length < MIN_ANSWERS_FOR_STUDENT_CLAIM;
  return {
    studentId,
    // Gated here, not only in the view: a caller that reads `weakTopics` or
    // `individualGaps` without checking the flag must not be handed a claim the
    // evidence cannot support.
    weakTopics: insufficientEvidence ? [] : weakTopics,
    individualGaps: insufficientEvidence ? [] : individualGaps,
    judgedAnswers: judged.length,
    insufficientEvidence,
  };
}

function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}
