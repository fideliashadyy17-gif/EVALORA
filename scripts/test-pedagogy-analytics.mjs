// ══════════════════════════════════════════════════════════════════════
// Pedagogical analysis — what the marks may and may not be said to prove.
//
// A recommendation that is wrong is worse than no recommendation: a teacher
// re-teaches a topic the class already knows, or tells a parent a child is
// failing on the strength of two blank answers. These checks pin the arithmetic
// and, just as importantly, the refusals — the cases where the right answer is
// "not enough evidence".
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const {
  analyseWeaknesses,
  buildRemediations,
  analyseStudentPattern,
  MIN_JUDGED_ANSWERS,
  MARKING_GAP_THRESHOLD,
  QUESTION_WEAK_THRESHOLD,
} = await import("../src/lib/pedagogyAnalytics.ts");

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};

const tally = (over = {}) => ({
  questionId: "q1",
  topic: "Fractions",
  difficulty: "medium",
  questionType: "short_answer",
  prompt: "Simplify 6/8",
  pointsAvailable: 2,
  scripts: 10,
  correct: 6,
  incorrect: 4,
  unjudged: 0,
  unanswered: 0,
  pointsAwarded: 12,
  pointsPossible: 20,
  ...over,
});

// ── 1. A HEALTHY CLASS PRODUCES NO FINDINGS ──────────────────────────────
{
  const weaknesses = analyseWeaknesses([tally({ correct: 9, incorrect: 1 })]);
  eq(weaknesses, [], "90% correct is not a weakness, and inventing one wastes a teacher's week");
}

// ── 2. SMALL SAMPLES ARE NOT PATTERNS ────────────────────────────────────
{
  const weaknesses = analyseWeaknesses([tally({ correct: 0, incorrect: 3, scripts: 3 })]);
  eq(weaknesses, [], `3 judged answers cannot support a claim (minimum is ${MIN_JUDGED_ANSWERS})`);
}

// ── 3. A WEAK QUESTION IS REPORTED WITH ITS FIGURE ───────────────────────
{
  const weaknesses = analyseWeaknesses([tally({ correct: 2, incorrect: 8 })]);
  const weak = weaknesses.find((w) => w.kind === "question_gap");
  check(Boolean(weak), "20% correct across 10 answers is a finding");
  eq(weak.rate, { percent: 20, of: 10 }, "the rate states its denominator");
  eq(weak.severity, "high", "below 30% is high severity");
  eq(weak.evidence.length, 1, "and it shows the question it is based on");
}

// ── 4. UNJUDGED IS NOT WRONG ─────────────────────────────────────────────
{
  // 10 scripts, 2 judged correct, 8 never marked. The question is not weak: it
  // is unmarked. Treating unjudged as incorrect would report 20% and send a
  // teacher to re-teach a topic nobody has assessed.
  const weaknesses = analyseWeaknesses([tally({ correct: 2, incorrect: 0, unjudged: 8 })]);
  check(
    !weaknesses.some((w) => w.kind === "question_gap"),
    "an unmarked question is never reported as a weak question",
  );
  const marking = weaknesses.find((w) => w.kind === "marking_gap");
  check(Boolean(marking), "but the marking gap itself is reported");
  eq(marking.rate, { percent: 80, of: 10 }, "80% of answers have no judgement");
}

// ── 5. BLANK IS DISTINCT FROM WRONG ──────────────────────────────────────
{
  const weaknesses = analyseWeaknesses([
    tally({ questionId: "q1", prompt: "Hard final question", correct: 1, incorrect: 1, unanswered: 8, scripts: 10 }),
  ]);
  const blank = weaknesses.find((w) => w.kind === "unanswered");
  check(Boolean(blank), "a question most scripts left blank is reported as left blank");
  eq(blank.rate, { percent: 80, of: 10 }, "against the scripts that contain it");
  check(
    !weaknesses.some((w) => w.kind === "question_gap"),
    "and the two that were judged do not become a knowledge gap",
  );
}

// ── 6. A TOPIC NEEDS MORE THAN ONE QUESTION ──────────────────────────────
{
  const oneQuestion = analyseWeaknesses([tally({ questionId: "q1", correct: 1, incorrect: 9 })], );
  check(
    !oneQuestion.some((w) => w.kind === "topic_gap"),
    "one bad question on a topic is a question finding, not a topic finding",
  );

  const twoQuestions = analyseWeaknesses([
    tally({ questionId: "q1", correct: 1, incorrect: 9 }),
    tally({ questionId: "q2", correct: 2, incorrect: 8, prompt: "Add 1/2 + 1/3" }),
  ]);
  const topic = twoQuestions.find((w) => w.kind === "topic_gap");
  check(Boolean(topic), "two questions on the same topic make a topic gap");
  eq(topic.topic, "Fractions", "and it names the topic the questions declared");
  eq(topic.questions, 2, "with the number of questions behind it");
  eq(topic.rate, { percent: 15, of: 20 }, "15% correct across 20 answers");
}

// ── 7. A TOPIC IS NEVER INVENTED ─────────────────────────────────────────
{
  const weaknesses = analyseWeaknesses([
    tally({ questionId: "q1", topic: null, correct: 1, incorrect: 9 }),
    tally({ questionId: "q2", topic: "  ", correct: 1, incorrect: 9 }),
  ]);
  check(
    !weaknesses.some((w) => w.kind === "topic_gap"),
    "questions without a declared topic are not lumped into a made-up topic",
  );
}

// ── 8. OPTIONAL SECTIONS MEASURE AGAINST THEIR OWN SCRIPTS ───────────────
{
  // Only 5 of 40 scripts contained this question. Its 40% unanswered rate is
  // real; an implementation dividing by all 40 attempts would say 50%.
  const weaknesses = analyseWeaknesses([
    tally({ questionId: "q1", scripts: 5, correct: 1, incorrect: 2, unanswered: 2, prompt: "Optional" }),
  ]);
  const blank = weaknesses.find((w) => w.kind === "unanswered");
  eq(blank.rate, { percent: 40, of: 5 }, "the denominator is the scripts that actually contain the question");
}

// ── 9. ORDERING PUTS THE SYSTEMIC AND THE URGENT FIRST ───────────────────
{
  const weaknesses = analyseWeaknesses([
    tally({ questionId: "q1", topic: "Algebra", correct: 5, incorrect: 5 }), // 50%, low
    tally({ questionId: "q2", topic: "Geometry", correct: 1, incorrect: 9, prompt: "G1" }),
    tally({ questionId: "q3", topic: "Geometry", correct: 1, incorrect: 9, prompt: "G2" }),
  ]);
  eq(weaknesses[0].kind, "topic_gap", "the high-severity topic gap leads");
  eq(weaknesses[0].topic, "Geometry", "and it is the geometry one");
  eq(weaknesses.at(-1).kind, "question_gap", "the single 50% question comes last");
}

// ── 10. REMEDIATION IS AN ACTIVITY AND A MEASURABLE CHECK ────────────────
{
  const weaknesses = analyseWeaknesses([
    tally({ questionId: "q1", correct: 1, incorrect: 9 }),
    tally({ questionId: "q2", correct: 2, incorrect: 8, prompt: "Add fractions" }),
  ]);
  const plans = buildRemediations(weaknesses);
  eq(plans.length, weaknesses.length, "every finding gets exactly one plan — no finding is left dangling");
  for (const plan of plans) {
    check(plan.activity.length > 30, `plan ${plan.key} describes a concrete activity, not a slogan`);
    check(plan.check.length > 20, `plan ${plan.key} says how to measure whether it worked`);
  }
  const topicPlan = plans.find((p) => p.forWeakness.startsWith("topic:"));
  check(topicPlan.activity.includes("Fractions"), "the topic plan names the topic");
  check(topicPlan.check.includes("%"), "and its check has a numeric target");
  eq(topicPlan.questionIds.length, 2, "drawn from the questions that exposed the gap");
}

// ── 11. A MARKING GAP BLOCKS ACTION, AND SAYS SO ─────────────────────────
{
  const weaknesses = analyseWeaknesses([
    tally({ questionId: "q1", correct: 2, incorrect: 1, unjudged: 9, scripts: 12 }),
  ]);
  const plans = buildRemediations(weaknesses);
  const markingPlan = plans.find((p) => p.forWeakness === "marking_gap");
  check(Boolean(markingPlan), "the marking gap gets a plan");
  check(
    /mark/i.test(markingPlan.activity) && /before|nothing/i.test(markingPlan.activity),
    "and the plan is to mark first, not to re-teach on partial evidence",
  );
}

// ── 12. A STUDENT'S PATTERN NEEDS ENOUGH EVIDENCE ────────────────────────
{
  const answers = [
    { questionId: "q1", correct: false, topic: "Fractions", prompt: "q1" },
    { questionId: "q2", correct: true, topic: "Fractions", prompt: "q2" },
  ];
  const pattern = analyseStudentPattern("st1", answers, [tally()]);
  eq(pattern.judgedAnswers, 2, "two judged answers");
  eq(pattern.insufficientEvidence, true, "is not enough to describe a pattern");
  eq(pattern.individualGaps, [], "and no individual gap is claimed");
}

// ── 13. INDIVIDUAL GAPS ARE ONLY WHERE THE CLASS SUCCEEDED ───────────────
{
  const classTallies = [
    tally({ questionId: "q1", correct: 9, incorrect: 1 }), // class did well
    tally({ questionId: "q2", correct: 1, incorrect: 9, prompt: "Class-wide problem" }),
  ];
  const answers = [
    { questionId: "q1", correct: false, topic: "Fractions", prompt: "q1" },
    { questionId: "q2", correct: false, topic: "Fractions", prompt: "q2" },
    { questionId: "q3", correct: true, topic: "Algebra", prompt: "q3" },
    { questionId: "q4", correct: true, topic: "Algebra", prompt: "q4" },
  ];
  const pattern = analyseStudentPattern("st1", answers, classTallies);
  eq(pattern.insufficientEvidence, false, "four judged answers is enough to look");
  eq(
    pattern.individualGaps.map((g) => g.questionId),
    ["q1"],
    "only the question the class managed is an individual gap",
  );
  check(
    !pattern.individualGaps.some((g) => g.questionId === "q2"),
    "a question the whole class failed stays a class problem, not a personal one",
  );
  eq(pattern.individualGaps[0].classOf, 10, "and the class figure travels with it as evidence");
}

// ── 13b. ONE GAP PER QUESTION, EVEN WHEN IT IS JUDGED PER CRITERION ─────
// A 6-mark structured question can be judged once per criterion, so a student
// who missed it produces several wrong rows for the same question. Mapping over
// rows rather than questions listed the same gap two or three times, with the
// same class evidence repeated, which reads in the teacher's remediation list as
// several separate weaknesses to prepare for.
{
  const classTallies = [tally({ questionId: "q1", correct: 18, incorrect: 2 })];
  const answers = [
    { questionId: "q1", correct: false, topic: "Algebra", prompt: "Factorise" },
    { questionId: "q1", correct: false, topic: "Algebra", prompt: "Factorise" },
    { questionId: "q1", correct: false, topic: "Algebra", prompt: "Factorise" },
    { questionId: "q1", correct: true, topic: "Algebra", prompt: "Factorise" },
    { questionId: "q2", correct: true, topic: "Algebra", prompt: "q2" },
  ];
  const pattern = analyseStudentPattern("st1", answers, classTallies);
  eq(pattern.individualGaps.length, 1, "three wrong criteria rows on one question are one gap");
  eq(pattern.individualGaps[0].questionId, "q1", "and it is the question that was actually missed");
  eq(pattern.individualGaps[0].prompt, "Factorise", "carrying the prompt, not an empty string");
}

// ── 14. A STUDENT'S TOPICS USE THEIR OWN DENOMINATOR ─────────────────────
{
  const answers = [
    { questionId: "q1", correct: false, topic: "Geometry", prompt: "q1" },
    { questionId: "q2", correct: false, topic: "Geometry", prompt: "q2" },
    { questionId: "q3", correct: true, topic: "Algebra", prompt: "q3" },
    { questionId: "q4", correct: true, topic: "Algebra", prompt: "q4" },
  ];
  const pattern = analyseStudentPattern("st1", answers, []);
  eq(pattern.weakTopics.length, 1, "one weak topic");
  eq(pattern.weakTopics[0], { topic: "Geometry", correct: 0, of: 2, percent: 0 }, "0 of 2 on geometry");
  check(
    !pattern.weakTopics.some((t) => t.topic === "Algebra"),
    "100% on algebra is not listed as a weakness",
  );
}

// ── 15. DETERMINISM ──────────────────────────────────────────────────────
{
  const input = [
    tally({ questionId: "q2", topic: "Algebra", correct: 3, incorrect: 7 }),
    tally({ questionId: "q1", topic: "Fractions", correct: 3, incorrect: 7 }),
    tally({ questionId: "q3", topic: "Algebra", correct: 4, incorrect: 6 }),
  ];
  const a = analyseWeaknesses(input);
  const b = analyseWeaknesses([...input].reverse());
  eq(JSON.stringify(a), JSON.stringify(b), "the input order does not change the findings");
  // Severity must never go backwards down the list: a "high" below a "low"
  // would push the most urgent finding off the top of the page.
  const rank = { high: 0, medium: 1, low: 2 };
  const ranks = a.map((w) => rank[w.severity]);
  eq(
    ranks,
    [...ranks].sort((x, y) => x - y),
    "and severity is monotonically non-decreasing down the list",
  );
}

// ── 16. THRESHOLDS ARE THE DOCUMENTED ONES ───────────────────────────────
{
  eq(QUESTION_WEAK_THRESHOLD, 60, "a question below 60% correct is weak");
  eq(MARKING_GAP_THRESHOLD, 30, "a group with 30%+ unjudged answers has a marking gap");
  // Exactly at the threshold is not below it.
  const atThreshold = analyseWeaknesses([tally({ correct: 6, incorrect: 4 })]);
  eq(atThreshold.filter((w) => w.kind === "question_gap"), [], "60% exactly is acceptable, not a finding");
}

console.log(`\n✓ pedagogical analytics — ${n} checks passed\n`);
