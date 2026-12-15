// ABACUS live Semi-Final / Final per-question timing (Grades 7, 9, 10).
//
// Two layers of proof, both offline:
//
//   1. MIGRATION TABLE — `supabase/migrations/20261214080000_abacus_live_quiz_question_timing.sql`
//      must carry exactly the six in-scope papers × positions 0..19, every
//      duration in {60, 120, 180, 240, 300}, the reviewed per-paper
//      distributions, and NOTHING that touches question content
//      (no writes to questions / question_options / prompts / answers).
//
//   2. TIMING ENGINE — the real `src/lib/live.ts` + `src/lib/liveControl.ts` +
//      `src/lib/liveControlServer.ts` code, compiled and executed against the
//      durations parsed out of that same migration: every host advance opens
//      the next question with ITS OWN duration (fresh start + deadline, no
//      carry-over), the participant deadline maths matches, and the public
//      question view never leaks the answer key.
//
// Run: node scripts/test-abacus-live-timing.mjs
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const MIGRATION = "supabase/migrations/20261214080000_abacus_live_quiz_question_timing.sql";
const ALLOWED = new Set([60, 120, 180, 240, 300]);

// The six in-scope published phase papers (grade, phase → quiz id).
const PAPERS = [
  ["Grade 7 — Semi-Final", "a6b20d4c-0d84-8a26-7002-3d8dda59e85d", { 60: 8, 120: 8, 180: 4 }, 2160],
  ["Grade 7 — Final", "d05eab85-a841-c6a7-dc30-855015a19498", { 60: 6, 120: 10, 180: 4 }, 2280],
  ["Grade 9 — Semi-Final", "1e243dbc-f261-9fbb-4fd1-8b8a45604a70", { 60: 4, 120: 5, 180: 9, 240: 2 }, 2940],
  ["Grade 9 — Final", "c0bf6195-c08d-e029-5d2b-d52d9527cf64", { 60: 2, 120: 8, 180: 10 }, 2880],
  ["Grade 10 — Semi-Final", "7ed22a34-5d01-a188-a0ad-1f9ea120e4e6", { 120: 8, 180: 10, 240: 2 }, 3240],
  ["Grade 10 — Final", "c761d454-8635-32af-1ac6-5d437bb5c33a", { 60: 3, 120: 5, 180: 9, 240: 2, 300: 1 }, 3180],
];
const PAPER_IDS = new Set(PAPERS.map(([, id]) => id));

let checks = 0;
const ok = (name, condition) => {
  assert.ok(condition, `FAIL: ${name}`);
  checks += 1;
  console.log(`  ✓ ${name}`);
};

/* ── 1. Migration table ──────────────────────────────────────────────── */
const sql = readFileSync(MIGRATION, "utf8");

const tuples = [...sql.matchAll(/\('(uuid-placeholder|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'::uuid, (\d+), (\d+)\)/g)]
  .map((m) => ({ quiz: m[1], pos: Number(m[2]), secs: Number(m[3]) }));
ok("migration carries exactly 120 duration tuples", tuples.length === 120);

const byQuiz = new Map();
for (const t of tuples) {
  ok(`tuple duration is in {60,120,180,240,300} (${t.quiz.slice(0, 8)}#${t.pos})`, ALLOWED.has(t.secs));
  if (!byQuiz.has(t.quiz)) byQuiz.set(t.quiz, []);
  byQuiz.get(t.quiz).push(t);
}
ok("tuples cover exactly the six in-scope papers", byQuiz.size === 6 && [...byQuiz.keys()].every((id) => PAPER_IDS.has(id)));

for (const [label, id, expectedDist, expectedTotal] of PAPERS) {
  const rows = byQuiz.get(id) ?? [];
  ok(`${label}: 20 positions, 0..19 exactly once`, rows.length === 20 && rows.map((r) => r.pos).sort((a, b) => a - b).every((p, i) => p === i));
  const dist = {};
  let total = 0;
  for (const r of rows) {
    dist[r.secs] = (dist[r.secs] ?? 0) + 1;
    total += r.secs;
  }
  const distStr = JSON.stringify(Object.fromEntries(Object.entries(dist).sort((a, b) => a[0] - b[0])));
  const expStr = JSON.stringify(Object.fromEntries(Object.entries(expectedDist).sort((a, b) => a[0] - b[0])));
  ok(`${label}: distribution ${distStr}`, distStr === expStr);
  ok(`${label}: total ${total} s`, total === expectedTotal);
}

// Scope guard: the file may only write time_limit_seconds on quiz_questions,
// the fallback on the six quizzes, and the two Grade 9 exam flags.
const qqUpdates = [...sql.matchAll(/update public\.quiz_questions[\s\S]*?;/g)];
ok("exactly one UPDATE of quiz_questions", qqUpdates.length === 1);
ok("quiz_questions update only assigns time_limit_seconds", /set time_limit_seconds = v\.seconds/.test(sql) && !/update public\.quiz_questions[\s\S]*?set (?![\s\S]*?time_limit_seconds = v\.seconds)/.test(sql.split("update public.quiz_questions")[1]?.split(";")[0] ?? ""));
const fallbackIds = [...sql.matchAll(/update public\.quizzes[\s\S]*?where q\.id in \(([\s\S]*?)\)/g)]
  .flatMap((m) => [...m[1].matchAll(/'([0-9a-f-]{36})'/g)].map((x) => x[1]));
ok("fallback update targets exactly the six papers", fallbackIds.length === 6 && fallbackIds.every((id) => PAPER_IDS.has(id)));
const examIds = [...sql.matchAll(/e\.id in \('([0-9a-f-]{36})', '([0-9a-f-]{36})'\)/g)].flatMap((m) => [m[1], m[2]]);
ok("exam flags update targets the two Grade 9 phase exams",
  examIds.includes("3e6ccaf3-b41a-fad2-625c-8499353fcccf") && examIds.includes("801bb5e8-cc3f-0c6b-085b-41f725e15a4c"));
ok("no writes to question content tables",
  !/insert into public\.questions/i.test(sql)
  && !/update public\.questions/i.test(sql)
  && !/question_options/i.test(sql)
  && !/\bset (prompt|explanation|answer|options)\b/i.test(sql));
ok("migration embeds its own verification block", sql.includes("$abacus_live_timing_verify$"));

/* ── 2. Timing engine (real src/ code, migration durations) ──────────── */
const outDir = "/tmp/evalora-abacus-live-timing-test";
execSync(
  `npx tsc src/lib/live.ts src/lib/liveControl.ts src/lib/liveControlServer.ts --outDir ${outDir} --rootDir src --module commonjs --target es2022 --strict --esModuleInterop --skipLibCheck --moduleResolution node`,
  { stdio: "inherit" },
);
execSync(`ln -sfn "$(pwd)/node_modules" ${outDir}/node_modules`, { stdio: "inherit" });
const require = createRequire(import.meta.url);
const live = require(`${outDir}/lib/live.js`);
const engine = require(`${outDir}/lib/liveControl.js`);
const server = require(`${outDir}/lib/liveControlServer.js`);

const DUR = Object.fromEntries(PAPERS.map(([, id]) => [id, byQuiz.get(id).sort((a, b) => a.pos - b.pos).map((r) => r.secs)]));
const durationForFactory = (id) => {
  const list = DUR[id];
  return (index) => list[index] ?? 180;
};

// — per-question resolution —
const row = (secs) => ({ time_limit_seconds: secs, questions: {} });
ok("explicit row limit wins over the quiz fallback", live.questionDurationSeconds(row(240), { time_per_question_seconds: 30 }) === 240);
ok("NULL row falls back to the quiz reference (180)", live.questionDurationSeconds(row(null), { time_per_question_seconds: 180 }) === 180);
ok("missing settings keep the platform default of 30", live.questionDurationSeconds(row(null), {}) === 30);
ok("sub-five-second limits are clamped up to 5", live.questionDurationSeconds(row(2), {}) === 5);

const started = "2026-12-14T10:00:00.000Z";
const deadline = live.questionDeadlineAt({ question_started_at: started }, row(300), {});
ok("deadline = start + the question's own duration (300 s)",
  deadline === new Date(Date.parse(started) + 300_000).toISOString());
const participantDeadline = live.participantDeadlineAt(
  { question_started_at: started, question_deadline_at: live.questionDeadlineAt({ question_started_at: started }, row(120), {}) },
  row(120), {}, 0,
);
ok("participant deadline matches the room deadline for the same question",
  participantDeadline === new Date(Date.parse(started) + 120_000).toISOString());

// — host progression over each paper's real durations —
for (const [label, id] of PAPERS) {
  const durationFor = durationForFactory(id);
  const list = DUR[id];
  let session = { status: "lobby", phase: "waiting", current_question_index: -1, mode: "synchronized", settings: { leaderboard_between_questions: false } };
  let now = new Date("2026-12-14T10:00:00.000Z");

  // Host starts: first question opens with its own duration.
  let out = engine.applyLiveCommand({ command: "start", session, questionCount: 20, durationFor, now });
  ok(`${label}: start opens question 1 with ${list[0]} s`,
    out.patch.current_question_index === 0
    && Date.parse(out.patch.question_deadline_at) - Date.parse(out.patch.question_started_at) === list[0] * 1000
    && Date.parse(out.patch.question_started_at) - now.getTime() === 12000
    && out.patch.phase === "countdown"
    && out.patch.answer_locked === false);

  // Walk questions 2..20: every advance resets the timer to the NEXT
  // question's own duration — never the previous remaining time.
  for (let k = 0; k < 19; k += 1) {
    session = { ...session, ...out.patch, phase: "time_expired", status: "live" };
    now = new Date(now.getTime() + list[k] * 1000 + 5_000);
    out = engine.applyLiveCommand({ command: "next", session, questionCount: 20, durationFor, now });
    const got = Date.parse(out.patch.question_deadline_at) - Date.parse(out.patch.question_started_at);
    if (got !== list[k + 1] * 1000 || out.patch.current_question_index !== k + 1) {
      assert.fail(`${label}: question ${k + 2} opened with ${got / 1000} s (expected ${list[k + 1]} s)`);
    }
    ok(`${label}: question ${k + 2} uses its own ${list[k + 1]} s and resets the countdown`,
      out.patch.phase === "countdown" && out.patch.answer_locked === false);
  }

  // The 20th "next" finishes the paper and locks answers.
  session = { ...session, ...out.patch, phase: "time_expired" };
  out = engine.applyLiveCommand({ command: "next", session, questionCount: 20, durationFor, now });
  ok(`${label}: finishing the last question ends the session locked`,
    out.patch.status === "ended" && out.patch.answer_locked === true && out.patch.question_deadline_at === null);
}

// — default leaderboard flow (board between questions) still re-opens with
//   the exact next duration —
{
  const id = "c761d454-8635-32af-1ac6-5d437bb5c33a"; // G10 Final, has all five durations
  const durationFor = durationForFactory(id);
  const list = DUR[id];
  const now = new Date("2026-12-14T11:00:00.000Z");
  const onQ0 = { status: "live", phase: "time_expired", current_question_index: 0, mode: "synchronized", settings: {} };
  const board = engine.applyLiveCommand({ command: "next", session: onQ0, questionCount: 20, durationFor, now });
  ok("default flow shows the board between questions (no timer running)",
    board.patch.phase === "leaderboard" && board.patch.current_question_index === 1
    && board.patch.question_started_at === null && board.patch.question_deadline_at === null);
  const opened = engine.applyLiveCommand({ command: "next", session: { ...onQ0, ...board.patch }, questionCount: 20, durationFor, now });
  ok(`default flow then opens question 2 with its own ${list[1]} s`,
    Date.parse(opened.patch.question_deadline_at) - Date.parse(opened.patch.question_started_at) === list[1] * 1000);
}

// — loadControlTiming: the exact reader that feeds host commands —
{
  const fakeRows = [
    { id: "q1", position: 0, time_limit_seconds: 60, questions: { id: "a" } },
    { id: "q2", position: 1, time_limit_seconds: null, questions: { id: "b" } },
    { id: "q3", position: 2, time_limit_seconds: 300, questions: { id: "c" } },
    { id: "q4", position: 3, time_limit_seconds: 2, questions: { id: "d" } },
  ];
  const fakeAdmin = {
    from(table) {
      const single = table === "quizzes" ? { settings: { time_per_question_seconds: 180 } } : null;
      const rows = table === "quiz_questions" ? fakeRows : [];
      const chain = {
        select: () => chain, eq: () => chain, order: () => chain, in: () => chain, limit: () => chain,
        maybeSingle: async () => ({ data: single, error: null }),
        then: (res, rej) => Promise.resolve({ data: rows, error: null }).then(res, rej),
      };
      return chain;
    },
  };
  const timing = await server.loadControlTiming(fakeAdmin, "paper");
  ok("loadControlTiming: row limits win, NULL rows take the 180 s reference",
    timing.durationFor(0) === 60 && timing.durationFor(1) === 180 && timing.durationFor(2) === 300);
  ok("loadControlTiming: tiny explicit limits clamp to the 5 s floor", timing.durationFor(3) === 5);
  ok("loadControlTiming: unknown index keeps the fallback", timing.durationFor(99) === 180);
}

// — answer-key isolation on the projected/participant view —
{
  const publicRow = {
    id: "qq", question_id: "q", position: 0, time_limit_seconds: 180,
    questions: {
      id: "q", type: "single_choice", prompt: "What is $2+2$?", prompt_doc: null,
      explanation: "Four.", explanation_doc: null, points: 1, config: {},
      question_options: [
        { id: "o1", label: "A", content_doc: null, is_correct: false, position: 0 },
        { id: "o2", label: "B", content_doc: null, is_correct: true, position: 1 },
      ],
    },
  };
  const view = live.publicQuestion(publicRow, {});
  ok("projected/public question carries no correctness flags before reveal",
    !JSON.stringify(view).includes("is_correct") && !JSON.stringify(view).includes("Four."));
}

console.log(`\nPASS: ${checks} checks — ABACUS live timing migration table and engine agree.`);
