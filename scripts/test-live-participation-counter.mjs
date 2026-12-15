/**
 * Mission 7 · Live answer participation counter (route level + UI contracts).
 *
 * Drives the REAL /api/live/screen route with a mocked database and a valid
 * display token, asserting:
 *   • the counter starts at 0 and increments once per DISTINCT eligible
 *     participant with a stored answer (retries/duplicates never double-count),
 *   • removed participants never break answered + not answered = total,
 *   • the close-of-question summary is recoverable from the same payload
 *     after a refresh/reconnect,
 *   • each question has its own independent count (no carry-over),
 *   • participation stays separate from correctness (no key/answer leaks),
 *   • the Live Screen renders the counter and summary without disturbing the
 *     no-scroll layout (source contracts).
 *
 * Run: node scripts/test-live-participation-counter.mjs
 */
process.env.LIVE_DISPLAY_TOKEN_SECRET = "test-only-display-secret";

import "../scripts/_harness-modules.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import ts from "typescript";

function compile(src, dest, stubs = {}) {
  const f = path.resolve(dest);
  const m = new Module(f);
  const old = Module._load;
  m.filename = f;
  m.paths = Module._nodeModulePaths(path.dirname(f));
  Module._load = function (req, parent) {
    if (parent?.filename === f && req in stubs) return stubs[req];
    return old.apply(this, arguments);
  };
  try {
    m._compile(
      ts.transpileModule(readFileSync(src, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      }).outputText,
      f,
    );
    return m.exports;
  } finally {
    Module._load = old;
  }
}

let passed = 0;
const ok = (name, condition) => {
  if (!condition) throw new Error(`FAIL: ${name}`);
  passed += 1;
  console.log(`  ✓ ${name}`);
};

/* ── Fixtures: 5 eligible students + 1 pending + 1 removed ─────────────── */
const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const QUIZ_ID = "33333333-3333-4333-8333-333333333333";
const eligible = Array.from({ length: 5 }, (_, i) => ({
  id: `e${i}000000-0000-4000-8000-000000000000`,
  session_id: SESSION_ID,
  display_name: `Student ${i + 1}`,
  avatar_key: "penguin",
  status: "admitted",
  score: 0,
  joined_at: `2026-12-13T10:0${i}:00.000Z`,
  last_seen_at: new Date().toISOString(),
}));
const pending = {
  id: "p0000000-0000-4000-8000-000000000000",
  session_id: SESSION_ID,
  display_name: "Waiting",
  avatar_key: "owl",
  status: "joined",
  score: 0,
  joined_at: "2026-12-13T10:10:00.000Z",
  last_seen_at: new Date().toISOString(),
};
// Removed AFTER answering — their stored row must not break the invariant.
const removed = {
  id: "r0000000-0000-4000-8000-000000000000",
  session_id: SESSION_ID,
  display_name: "Removed",
  avatar_key: "fox",
  status: "rejected",
  score: 0,
  joined_at: "2026-12-13T10:11:00.000Z",
  last_seen_at: new Date().toISOString(),
};
const participants = [...eligible, pending, removed];

const questionRow = (n) => ({
  id: `qq-${n}`,
  question_id: `q-${n}`,
  quiz_id: QUIZ_ID,
  position: n,
  points: null,
  time_limit_seconds: 30,
  questions: {
    id: `q-${n}`,
    type: "single_choice",
    prompt: `Question ${n}: what is ${n}+${n}?`,
    prompt_doc: null,
    explanation: null,
    explanation_doc: null,
    points: 10,
    config: {},
    question_options: [
      { id: `q${n}-a`, label: `${n + n}`, content_doc: null, is_correct: true, position: 0 },
      { id: `q${n}-b`, label: "nope", content_doc: null, is_correct: false, position: 1 },
    ],
  },
});

const world = {
  session: {
    id: SESSION_ID,
    quiz_id: QUIZ_ID,
    organization_id: null,
    title: "Participation test",
    status: "live",
    mode: "synchronized",
    phase: "question",
    admission_open: true,
    answer_locked: false,
    presentation_stage: null,
    current_question_index: 0,
    question_started_at: new Date(Date.now() - 5_000).toISOString(),
    question_deadline_at: new Date(Date.now() + 25_000).toISOString(),
    display_token_version: 1,
    settings: {},
  },
  quiz: { settings: {}, title: "Participation quiz" },
  org: { name: "Test School", logo_url: null },
  questions: [questionRow(0), questionRow(1)],
  // { participant_id, quiz_question_id, is_correct, response_ms }
  answers: [
    // Removed student answered q1 before being rejected — must not count.
    { participant_id: removed.id, session_id: SESSION_ID, quiz_question_id: "qq-0", is_correct: true, response_ms: 2000 },
  ],
};

/* ── Compact mock DB ──────────────────────────────────────────────────── */
function makeAdmin() {
  const from = (table) => {
    const q = {
      _table: table,
      _filters: {},
      _in: {},
      _count: false,
      _maybe: false,
      _single: false,
      select(_cols, opts) {
        if (opts?.count === "exact" && opts?.head) q._count = true;
        return q;
      },
      eq(k, v) {
        q._filters[k] = v;
        return q;
      },
      in(k, values) {
        q._in[k] = values;
        return q;
      },
      order() {
        return q;
      },
      limit() {
        return q;
      },
      maybeSingle() {
        q._maybe = true;
        return q;
      },
      single() {
        q._single = true;
        return q;
      },
      then(resolve, reject) {
        return Promise.resolve(run()).then(resolve, reject);
      },
    };
    const match = (row) =>
      Object.entries(q._filters).every(([k, v]) => row[k] === v) &&
      Object.entries(q._in).every(([k, values]) => values.includes(row[k]));
    function run() {
      if (q._table === "quiz_sessions") {
        const rows = [world.session].filter(match);
        if (q._maybe || q._single) return { data: rows[0] ?? null, error: rows[0] ? null : { message: "not found" } };
        return { data: rows, error: null };
      }
      if (q._table === "competitions") return { data: null, error: null };
      if (q._table === "quizzes") return { data: { ...world.quiz }, error: null };
      if (q._table === "organizations") return { data: { ...world.org }, error: null };
      if (q._table === "session_participants") {
        const rows = participants.filter(match);
        if (q._count) return { data: null, count: rows.length, error: null };
        if (q._maybe || q._single) return { data: rows[0] ? { ...rows[0] } : null, error: null };
        return { data: rows.map((r) => ({ ...r })), error: null };
      }
      if (q._table === "participant_answers") {
        const rows = world.answers.filter(match);
        if (q._count) return { data: null, count: rows.length, error: null };
        if (q._maybe || q._single) return { data: rows[0] ? { ...rows[0] } : null, error: null };
        return { data: rows.map((r) => ({ ...r })), error: null };
      }
      if (q._table === "quiz_questions") {
        return { data: world.questions.filter((r) => !q._filters.quiz_id || r.quiz_id === q._filters.quiz_id), error: null };
      }
      if (q._table === "live_ranking_snapshots") return { data: [], error: null };
      return { data: null, error: null };
    }
    return q;
  };
  return { from, rpc: async () => ({ data: { allowed: true }, error: null }) };
}
const admin = makeAdmin();

const nextServerStub = { NextResponse: { json: (body, init) => ({ status: init?.status ?? 200, body }) } };
const screenRoute = compile("src/app/api/live/screen/route.ts", "scripts/__participation_screen.cjs", {
  "@/lib/supabase/server": { createAdminClient: () => admin },
  "next/server": nextServerStub,
});
const tokens = compile("src/lib/liveDisplayToken.ts", "scripts/__participation_token.cjs", {});
const token = tokens.createDisplayToken(SESSION_ID, 1);

async function fetchScreen() {
  const res = await screenRoute.GET({
    url: `http://localhost/api/live/screen?id=${SESSION_ID}&token=${token}`,
  });
  assert.equal(res.status, 200, `screen 200 (got ${res.status}: ${JSON.stringify(res.body)})`);
  return res.body;
}
const invariant = (p, label) =>
  ok(`${label}: answered + not answered = total (${p.answered}+${p.not_answered}=${p.total})`,
    p.answered + p.not_answered === p.total);

/* ── 1. Screen link security still holds ──────────────────────────────── */
const noToken = await screenRoute.GET({ url: `http://localhost/api/live/screen?id=${SESSION_ID}` });
ok("screen requires a display token", noToken.status === 401);

/* ── 2. Initial state:0 answered of 5 eligible ────────────────────────── */
let body = await fetchScreen();
ok("counter starts at 0 for a fresh question", body.participation?.answered === 0);
ok("eligible total excludes the pending participant", body.participation?.total === 5);
ok("answered_current matches the participation counter", body.answered_current === 0);
invariant(body.participation, "initial");

/* ── 3. First student submits → 1 ─────────────────────────────────────── */
world.answers.push({ participant_id: eligible[0].id, session_id: SESSION_ID, quiz_question_id: "qq-0", is_correct: true, response_ms: 1500 });
body = await fetchScreen();
ok("first submission increments the counter to 1", body.participation.answered === 1 && body.answered_current === 1);
invariant(body.participation, "after first submission");

/* ── 4. Second student submits → 2 ────────────────────────────────────── */
world.answers.push({ participant_id: eligible[1].id, session_id: SESSION_ID, quiz_question_id: "qq-0", is_correct: false, response_ms: 3000 });
body = await fetchScreen();
ok("second submission increments the counter to 2", body.participation.answered === 2);
invariant(body.participation, "after second submission");

/* ── 5. Duplicate rows (retry/reconnect/answer change) never double-count ─ */
world.answers.push({ participant_id: eligible[1].id, session_id: SESSION_ID, quiz_question_id: "qq-0", is_correct: true, response_ms: 4000 });
world.answers.push({ participant_id: eligible[1].id, session_id: SESSION_ID, quiz_question_id: "qq-0", is_correct: true, response_ms: 4100 });
body = await fetchScreen();
ok("duplicate submissions by one student keep the count at 2", body.participation.answered === 2);
ok("removed participant's stored answer is not counted", body.participation.answered === 2);
invariant(body.participation, "after duplicates + removed student");

/* ── 6. Refresh / reconnect returns the identical counter ─────────────── */
const again = await fetchScreen();
ok("refresh returns the identical participation payload",
  JSON.stringify(again.participation) === JSON.stringify(body.participation));

/* ── 7. Close the question: summary stays recoverable ─────────────────── */
world.session.phase = "time_expired";
world.session.question_deadline_at = new Date(Date.now() - 1_000).toISOString();
body = await fetchScreen();
ok("closed question keeps the authoritative summary (recoverable)",
  body.participation?.answered === 2 && body.participation.not_answered === 3 && body.participation.total === 5);
invariant(body.participation, "closed question");
ok("phase derivation shows time_expired", body.phase === "time_expired");

/* ── 8. Next question starts its own count at 0 ───────────────────────── */
world.session.phase = "question";
world.session.current_question_index = 1;
world.session.question_deadline_at = new Date(Date.now() + 25_000).toISOString();
body = await fetchScreen();
ok("next question starts at 0 (no carry-over)", body.participation.answered === 0 && body.participation.total === 5);
invariant(body.participation, "next question");

/* ── 9. Participation stays separate from correctness ─────────────────── */
world.answers.push({ participant_id: eligible[2].id, session_id: SESSION_ID, quiz_question_id: "qq-1", is_correct: true, response_ms: 900 });
body = await fetchScreen();
ok("counter counts the submission regardless of correctness", body.participation.answered === 1);
ok("participation payload carries no correctness fields",
  !("correct" in body.participation) && !("incorrect" in body.participation) && Object.keys(body.participation).sort().join() === "answered,not_answered,total");
ok("no answer key in the participation data", !JSON.stringify(body.participation).includes("is_correct"));

/* ── 10. Source contracts — Live Screen UI ────────────────────────────── */
const screen = readFileSync("src/app/live/[liveId]/screen/PublicScreenClient.tsx", "utf8");
ok("counter uses the required presentation", screen.includes("ANSWERS RECEIVED:"));
ok("counter reads the authoritative participation payload", screen.includes("data.participation?.answered"));
ok("close-of-question summary is rendered", screen.includes("Question Participation") && screen.includes("Not answered:"));
ok("summary shows answered / not answered / total", screen.includes("data.participation.not_answered") && screen.includes("data.participation.total"));
ok("summary only appears when a question closes", screen.includes('data.phase === "time_expired" || data.phase === "answer_reveal"'));
ok("summary and counter are shrink-0 (no-scroll layout preserved)", /shrink-0 rounded-xl border border-white\/15 bg-white\/\[0\.07\]/.test(screen));
ok("counter lives in a compact header chip (no extra vertical block)", /truncate rounded-full bg-white\/10[\s\S]{0,600}ANSWERS RECEIVED:/.test(screen));
const routeSrc = readFileSync("src/app/api/live/screen/route.ts", "utf8");
ok("route counts DISTINCT eligible participants", routeSrc.includes("new Set(") && routeSrc.includes('in("status", ["admitted", "finished"])'));
ok("route never computes participation from correctness", routeSrc.includes("participation = {") && !/participation[^=]*=[^;]*is_correct/.test(routeSrc));

console.log(`\n${passed} passed`);
