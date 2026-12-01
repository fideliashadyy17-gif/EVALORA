// ══════════════════════════════════════════════════════════════════════
// Marking queue derivation — the ordering behind the dedicated grading route.
//
// The grading surface sends a marker straight from one script to the next, so
// its ordering is not cosmetic: if the derivation puts a script back where the
// marker just came from, the marker loses their place and re-marks a paper. And
// if it counts `assess_parts` as "needs a first mark", a teacher is told 17
// scripts are owed when the machine already scored them.
//
// Pure module — no browser, no database. Runs in the default `npm test` set.
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const { buildMarkingQueue, nextScript, queueSummary, FIRST_MARK_REQUIRED, MARKABLE_TYPES } = await import(
  "../src/lib/markingQueue.ts"
);

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};

const PAPER = new Map([
  ["q1", 0],
  ["q2", 1],
  ["q3", 2],
]);

const answer = (over = {}) => ({
  id: "a1",
  questionId: "q1",
  questionType: "open_ended",
  prompt: "Explain…",
  maxPoints: 10,
  isCorrect: null,
  pointsAwarded: null,
  markerNote: null,
  ...over,
});

const attempt = (over = {}) => ({
  id: "t1",
  status: "submitted",
  submittedAt: "2026-12-01T09:00:00Z",
  startedAt: "2026-12-01T08:00:00Z",
  candidateName: "Awa Diallo",
  answers: [answer()],
  paperOrder: PAPER,
  ...over,
});

// ── 1. An attempt still being sat is never markable ─────────────────────
{
  const q = buildMarkingQueue([attempt({ status: "in_progress" })]);
  eq(q.scripts.length, 0, "an in-progress attempt does not appear in the queue");
  eq(q.unmarkedAnswers, 0, "and contributes no owed answers");
  eq(q.totalScripts, 0, "the queue is empty");
}

// ── 2. Objective-only scripts are not in the marking queue at all ───────
{
  const q = buildMarkingQueue([
    attempt({ answers: [answer({ questionType: "single_choice", isCorrect: true })] }),
  ]);
  eq(q.scripts.length, 0, "a script with no written answer is not a marking task");
}

// ── 3. assess_parts is markable but not owed a first mark ────────────────
{
  const q = buildMarkingQueue([
    attempt({
      answers: [answer({ id: "a9", questionType: "assess_parts", isCorrect: true, pointsAwarded: 4 })],
    }),
  ]);
  eq(q.scripts.length, 1, "an assess_parts script is listed for review");
  eq(q.unmarkedScripts, 0, "but it is not counted as owed a first mark");
  eq(q.unmarkedAnswers, 0, "the machine already scored it");
  eq(q.reviewAnswers, 1, "it is counted as reviewable");
  eq(q.scripts[0].answers[0].autoScored, true, "and it is labelled auto-scored, not marked by a person");
  eq(FIRST_MARK_REQUIRED.includes("assess_parts"), false, "assess_parts never requires a first mark");
  eq(MARKABLE_TYPES.includes("assess_parts"), true, "yet it stays in the markable set");
}

// ── 4. Earliest submitted first, and scripts are numbered from 1 ─────────
{
  const q = buildMarkingQueue([
    attempt({ id: "late", submittedAt: "2026-12-01T11:00:00Z", candidateName: "Late" }),
    attempt({ id: "early", submittedAt: "2026-12-01T09:00:00Z", candidateName: "Early" }),
    attempt({ id: "mid", submittedAt: "2026-12-01T10:00:00Z", candidateName: "Mid" }),
  ]);
  eq(
    q.scripts.map((s) => s.attemptId),
    ["early", "mid", "late"],
    "the script that has waited longest comes first",
  );
  eq(
    q.scripts.map((s) => s.position),
    [1, 2, 3],
    "positions are 1-based and contiguous",
  );
}

// ── 5. A script with no submission time cannot jump the queue ────────────
{
  const q = buildMarkingQueue([
    attempt({ id: "undated", submittedAt: null }),
    attempt({ id: "dated", submittedAt: "2026-12-01T09:00:00Z" }),
  ]);
  eq(q.scripts.map((s) => s.attemptId), ["dated", "undated"], "an undated attempt sorts after dated work");
}

// ── 6. Answers inside a script follow the paper, not the database ────────
{
  const q = buildMarkingQueue([
    attempt({
      answers: [
        answer({ id: "c", questionId: "q3" }),
        answer({ id: "a", questionId: "q1" }),
        answer({ id: "b", questionId: "q2" }),
      ],
    }),
  ]);
  eq(q.scripts[0].answers.map((a) => a.questionId), ["q1", "q2", "q3"], "paper order is preserved");
}

// ── 7. A question absent from the paper sorts last, never disappears ─────
{
  const q = buildMarkingQueue([
    attempt({ answers: [answer({ id: "x", questionId: "q-orphan" }), answer({ id: "y", questionId: "q1" })] }),
  ]);
  eq(q.scripts[0].answers.length, 2, "an off-paper answer is still shown");
  eq(q.scripts[0].answers[0].questionId, "q1", "the on-paper answer keeps its position first");
  eq(q.scripts[0].answers[1].questionId, "q-orphan", "the off-paper answer falls to the end");
}

// ── 8. Counts add up across scripts ─────────────────────────────────────
{
  const q = buildMarkingQueue([
    attempt({
      id: "t1",
      answers: [answer({ id: "a1" }), answer({ id: "a2", questionId: "q2" })],
    }),
    attempt({ id: "t2", submittedAt: "2026-12-01T09:30:00Z", answers: [answer({ id: "b1", isCorrect: true })] }),
  ]);
  eq(q.unmarkedAnswers, 2, "two answers still owe a first mark");
  eq(q.unmarkedScripts, 1, "and they belong to one script");
  eq(q.totalScripts, 2, "both scripts are in the queue");
}

// ── 9. nextScript skips the script just finished ────────────────────────
{
  const q = buildMarkingQueue([
    attempt({ id: "t1", answers: [answer({ id: "t1a" })] }),
    attempt({ id: "t2", submittedAt: "2026-12-01T09:10:00Z", answers: [answer({ id: "t2a" })] }),
    attempt({ id: "t3", submittedAt: "2026-12-01T09:20:00Z", answers: [answer({ id: "t3a" })] }),
  ]);
  eq(nextScript(q, "t1").attemptId, "t2", "the next unmarked script follows the current one");
  // Marking the answer of the script the marker is standing on must not strand
  // them: the search continues forward, not back at the script just finished.
  const finished = new Set(["t1a"]);
  eq(nextScript(q, "t1", finished).attemptId, "t2", "a finished answer does not keep its script in front");
  eq(nextScript(q, "t1", new Set(["t1a", "t3a"])).attemptId, "t2", "unrelated answers do not disturb the order");
}

// ── 10. nextScript wraps rather than dead-ends ──────────────────────────
{
  const q = buildMarkingQueue([
    attempt({ id: "t1" }),
    attempt({ id: "t2", submittedAt: "2026-12-01T09:10:00Z", answers: [answer({ id: "b1", isCorrect: true })] }),
  ]);
  eq(nextScript(q, "t1").attemptId, "t1", "with nothing after it, the remaining script is offered");
  eq(nextScript(q, null)?.attemptId ?? null, "t1", "with no current script the first owed one is offered");
}

// ── 11. Nothing left owed means nothing is offered ──────────────────────
{
  const q = buildMarkingQueue([attempt({ answers: [answer({ isCorrect: true, pointsAwarded: 8 })] })]);
  eq(nextScript(q, "t1"), null, "a fully marked queue offers no next script");
  check(
    /Every written answer has a mark/.test(queueSummary(q)),
    "and the summary says so rather than showing a zero",
  );
}

// ── 12. Summaries are sentences with correct plurals ────────────────────
{
  eq(queueSummary(buildMarkingQueue([])), "No submitted scripts on this examination yet.", "empty summary");
  const one = buildMarkingQueue([attempt()]);
  eq(queueSummary(one), "1 answer across 1 script still needs a first mark.", "the verb agrees with one answer");
  const two = buildMarkingQueue([attempt({ id: "t1", answers: [answer({ id: "a1" }), answer({ id: "a2", questionId: "q2" })] })]);
  check(queueSummary(two).startsWith("2 answers across 1 script still need"), "two answers take the plural verb");
  const review = buildMarkingQueue([
    attempt({ answers: [answer({ questionType: "assess_parts", isCorrect: true })] }),
  ]);
  check(/can still be reviewed/.test(queueSummary(review)), "review-only queue says review, not owed");
}

// ── 13. An unnamed candidate is labelled, never blank ───────────────────
{
  const q = buildMarkingQueue([attempt({ candidateName: "   " })]);
  eq(q.scripts[0].candidateName, "Unnamed candidate", "a blank candidate name is labelled");
}

// ── 15. A human mark is not labelled auto-scored ─────────────────────────
{
  const q = buildMarkingQueue([attempt({ answers: [answer({ isCorrect: true, pointsAwarded: 7 })] })]);
  eq(q.scripts[0].answers[0].autoScored, false, "an open_ended answer marked by a person is not auto-scored");
}

// ── 14. Input is not mutated ────────────────────────────────────────────
{
  const input = [attempt({ answers: [answer({ questionId: "q2" }), answer({ id: "a2", questionId: "q1" })] })];
  const before = input.map((a) => a.answers.map((x) => x.questionId)).flat();
  buildMarkingQueue(input);
  const after = input.map((a) => a.answers.map((x) => x.questionId)).flat();
  eq(before, after, "building the queue does not reorder the caller's arrays");
}

console.log(`✓ marking queue — ${n} checks passed`);
