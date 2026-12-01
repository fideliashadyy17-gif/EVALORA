// ══════════════════════════════════════════════════════════════════════
// Teacher workspace derivation — the dashboard's "what needs you" queue.
//
// Phase 1B found the dashboard showing five running totals and no task. This
// suite pins the replacement: every row is actionable, ordered by urgency, free
// of duplicates, and correct about singular/plural and empty states.
//
// Pure module — no browser, no database. Runs in the default `npm test` set.
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const { deriveWorkspace, examinationWindowSentence, MARKABLE_QUESTION_TYPES } = await import("../src/lib/teacherWorkspace.ts");

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};

const NOW = new Date("2026-12-01T10:00:00Z");

const exam = (over = {}) => ({
  id: "e1",
  title: "Paper",
  status: "closed",
  created_at: "2026-11-20T00:00:00Z",
  attempts: [],
  ...over,
});

// ── 1. Empty workspace says something useful, not nothing ────────────────
{
  const m = deriveWorkspace([], NOW);
  eq(m.queue, [], "no exams → no queue rows");
  eq(m.summary.awaitingMarking, 0, "no marking");
  check(m.queueSentence.length > 20, "the empty state is a sentence, not a blank");
  check(/Create an assessment|question bank|Nothing/.test(m.queueSentence), "the empty sentence suggests a next step");
}

// ── 2. Unmarked written answers become the top task ─────────────────────
{
  const m = deriveWorkspace(
    [
      exam({
        status: "closed",
        attempts: [
          { id: "a1", status: "submitted", score: 12, max_score: 20, writtenAwaitingMark: 3 },
          { id: "a2", status: "auto_submitted", score: null, max_score: 20, writtenAwaitingMark: 2 },
        ],
      }),
    ],
    NOW,
  );
  eq(m.summary.awaitingMarking, 5, "counts every unmarked written answer");
  eq(m.summary.papersAwaitingMarking, 1, "one paper owes marking");
  eq(m.queue.length, 1, "one row, not one per answer");
  eq(m.queue[0].kind, "mark", "the row is a marking task");
  eq(m.queue[0].count, 5, "the row carries the count");
  check(m.queue[0].headline.startsWith("5 written answers"), "headline is the work");
  check(/5 scripts across 2 submissions/.test(m.queue[0].detail), "detail explains the spread");
  check(m.queue[0].href === "/dashboard/exams/e1", "the row links to a real route");
}

// ── 3. Singular reads like English, not like a template ─────────────────
{
  const m = deriveWorkspace(
    [exam({ attempts: [{ id: "a1", status: "submitted", score: 5, max_score: 20, writtenAwaitingMark: 1 }] })],
    NOW,
  );
  eq(m.queue[0].headline, "1 written answer to mark", "singular headline");
  check(/One script is waiting/.test(m.queue[0].detail), "singular detail");
  check(m.queueSentence.includes("1 written answer across 1 paper"), "singular summary sentence");
}

// ── 4. Marking outranks publishing; publishing outranks drafts ──────────
{
  const m = deriveWorkspace(
    [
      exam({ id: "draft", title: "Draft", status: "draft", attempts: [] }),
      exam({
        id: "done",
        title: "Marked",
        status: "closed",
        attempts: [{ id: "a1", status: "marked", score: 18, max_score: 20, writtenMarked: 4 }],
      }),
      exam({
        id: "busy",
        title: "Busy",
        status: "closed",
        attempts: [{ id: "a2", status: "submitted", score: 9, max_score: 20, writtenAwaitingMark: 2 }],
      }),
    ],
    NOW,
  );
  eq(
    m.queue.map((i) => i.examId),
    ["busy", "done", "draft"],
    "marking → publication → draft",
  );
  const urgencies = m.queue.map((i) => i.urgency);
  eq([...urgencies].sort((a, b) => b - a), urgencies, "urgent first");
}

// ── 5. No duplicate row for a closed, fully-marked, unpublished paper ───
// Regression: an earlier draft produced two "publish" rows for one paper,
// which teaches the reader to distrust the list.
{
  const m = deriveWorkspace(
    [
      exam({
        status: "closed",
        attempts: [{ id: "a1", status: "marked", score: 18, max_score: 20, writtenMarked: 4 }],
      }),
    ],
    NOW,
  );
  const keys = m.queue.map((i) => `${i.examId}:${i.kind}`);
  eq(new Set(keys).size, keys.length, "one row per (paper, kind)");
  eq(m.queue.filter((i) => i.kind === "publish").length, 1, "exactly one publication row");
  eq(m.summary.awaitingPublication, 1, "counted once");
}

// ── 6. A published paper is not work ────────────────────────────────────
{
  const m = deriveWorkspace(
    [
      exam({
        status: "closed",
        grades_published_at: "2026-11-29T10:00:00Z",
        attempts: [{ id: "a1", status: "marked", score: 18, max_score: 20, writtenMarked: 4 }],
      }),
    ],
    NOW,
  );
  eq(m.queue, [], "nothing to do once results are out");
  eq(m.summary.awaitingPublication, 0, "not awaiting publication");
}

// ── 7. An open paper goes to the live strip, not the queue ─────────────
{
  const m = deriveWorkspace(
    [
      exam({
        status: "open",
        ends_at: "2026-12-01T10:25:00Z",
        attempts: [
          { id: "a1", status: "in_progress" },
          { id: "a2", status: "in_progress" },
        ],
      }),
    ],
    NOW,
  );
  eq(m.live.length, 1, "one live paper");
  eq(m.summary.liveAttempts, 2, "two candidates sitting");
  eq(m.summary.openPapers, 1, "one open paper");
  eq(m.live[0].headline, "2 candidates sitting now", "live headline states the headcount");
  check(/Closes in 25 minutes/.test(m.live[0].detail), `window sentence, got: ${m.live[0].detail}`);
  eq(m.queue.filter((i) => i.kind === "monitor").length, 0, "a live paper is not a to-do row");
}

// ── 8. Scheduled papers are "coming up", not tasks ─────────────────────
{
  const m = deriveWorkspace(
    [exam({ status: "scheduled", starts_at: "2026-12-03T09:00:00Z", ends_at: "2026-12-03T11:00:00Z" })],
    NOW,
  );
  eq(m.upcoming.length, 1, "listed as upcoming");
  eq(m.queue, [], "not a task");
  // A scheduled paper that has both a start and an end still has work attached
  // to its END (the sitting closes then), so "Closes in 2 days" is the honest
  // sentence. With a start only, it reads "Opens in 2 days" — asserted below.
  eq(m.upcoming[0].detail, "Closes in 2 days", "window sentence names the deadline");
  const startOnly = deriveWorkspace(
    [exam({ status: "scheduled", starts_at: "2026-12-03T09:00:00Z", ends_at: null })],
    NOW,
  );
  eq(startOnly.upcoming[0].detail, "Opens in 2 days", "start-only paper says when it opens");
}

// ── 9. Window sentences are honest about the past ──────────────────────
{
  eq(examinationWindowSentence({ ends_at: "2026-12-01T09:00:00Z" }, NOW), "Closed 1 hour ago", "past tense");
  eq(examinationWindowSentence({ ends_at: "2026-11-28T10:00:00Z" }, NOW), "Closed 3 days ago", "days ago");
  eq(examinationWindowSentence({ ends_at: "2026-12-01T10:10:00Z" }, NOW), "Closes in 10 minutes", "minutes to go");
  eq(examinationWindowSentence({ ends_at: null, starts_at: null }, NOW), null, "no window → no sentence");
}

// ── 10. In-progress attempts never count as submitted ──────────────────
{
  const m = deriveWorkspace(
    [exam({ status: "open", attempts: [{ id: "a1", status: "in_progress" }, { id: "a2", status: "in_progress" }] })],
    NOW,
  );
  eq(m.summary.awaitingPublication, 0, "no submissions yet means nothing to publish");
  eq(m.queue.length, 0, "no task invented from in-progress work");
}

// ── 11. The markable set matches the exam page's own queue ─────────────
// `exams/[id]/page.tsx` treats open_ended AND assess_parts as written work
// awaiting a marker. Counting only open_ended (as dashboard/results did)
// understates the queue — production held 92 open_ended and 17 assess_parts
// unmarked at the time of this audit.
{
  eq([...MARKABLE_QUESTION_TYPES], ["open_ended", "assess_parts"], "both written types are markable");
}

// ── 12. Every row carries a route that exists ──────────────────────────
{
  const m = deriveWorkspace(
    [
      exam({ id: "one", attempts: [{ id: "a1", status: "submitted", writtenAwaitingMark: 1 }] }),
      exam({ id: "two", status: "draft", attempts: [] }),
      exam({ id: "three", status: "open", attempts: [{ id: "a3", status: "in_progress" }] }),
    ],
    NOW,
  );
  for (const item of [...m.queue, ...m.live, ...m.upcoming]) {
    check(/^\/dashboard\/exams\/[^/]+$/.test(item.href), `route shape for ${item.examId}: ${item.href}`);
    check(item.headline.length > 3, "row has a headline");
    check(item.statusLabel.length > 0, "row names its lifecycle status");
  }
}

// ── 13. Determinism: same input and clock → same output ────────────────
{
  const input = [
    exam({ id: "x", attempts: [{ id: "a1", status: "submitted", writtenAwaitingMark: 2 }] }),
    exam({ id: "y", status: "open", ends_at: "2026-12-01T12:00:00Z", attempts: [{ id: "a2", status: "in_progress" }] }),
  ];
  const a = JSON.stringify(deriveWorkspace(input, NOW));
  const b = JSON.stringify(deriveWorkspace(input, NOW));
  eq(a, b, "pure: same clock, same result");
}

console.log(`\n${n} teacher-workspace checks passed.`);
