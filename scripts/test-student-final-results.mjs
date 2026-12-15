/**
 * Mission 6 · Test group A — individual student final results (route level).
 *
 * Drives the REAL /api/live/state route through every presentation stage of
 * the final reveal with a mocked database and authoritative ranking
 * snapshots, asserting that:
 *   • each participant receives THEIR OWN rank/score at the moment the
 *     Live Screen would announce it (never during suspense),
 *   • podium/full-board gating matches the projected screen,
 *   • credentials cannot fetch another participant's result,
 *   • refresh returns the identical payload,
 *   • correct/answered counts come from stored answers,
 *   • the tie-break policy of the existing engine is untouched.
 * Plus source contracts on PlayClient (own name/avatar/score/rank UI,
 * podium medals, completed message, no premature reveal on the client).
 *
 * Run: node scripts/test-student-final-results.mjs
 */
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

/* ── Fixtures: 10 ranked participants, authoritative snapshot ─────────── */
const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const QUIZ_ID = "33333333-3333-4333-8333-333333333333";
const participants = Array.from({ length: 10 }, (_, i) => ({
  id: `${String(i + 1).padStart(8, "0")}-1111-4111-8111-111111111111`,
  session_id: SESSION_ID,
  access_token: `t000000${String(i + 1).padStart(7, "0")}-4aaa-8aaa-aaaa-aaaaaaaaaaaa`,
  display_name: `Student ${i + 1}`,
  avatar_key: "penguin",
  status: "admitted",
  score: 9000 - i * 700,
  current_index: 0,
  extra_time_ms: 0,
  last_seen_at: new Date().toISOString(),
  reconnect_count: 0,
  joined_at: `2026-12-13T10:0${i}:00.000Z`,
}));
const byRank = (rank) => participants[rank - 1];

// Authoritative ranking snapshot exactly as the engine produced it
// (score desc; ties by total_response_ms then joined_at — see rankedParticipants).
const snapshotEntries = participants.map((p, i) => ({
  participant_id: p.id,
  display_name: p.display_name,
  avatar_key: p.avatar_key,
  score: p.score,
  rank: i + 1,
}));
const world = {
  session: {
    id: SESSION_ID,
    quiz_id: QUIZ_ID,
    title: "Final results test",
    status: "ended",
    phase: "completed",
    mode: "synchronized",
    admission_open: false,
    require_approval: false,
    answer_locked: true,
    presentation_stage: "suspense",
    current_question_index: -1,
    question_started_at: null,
    question_deadline_at: null,
    settings: {},
  },
  quiz: { settings: {}, title: "Final quiz" },
  questions: [],
  answers: [
    // Student 3 answered 5 questions, 3 correct.
    ...Array.from({ length: 5 }, (_, i) => ({
      participant_id: byRank(3).id,
      session_id: SESSION_ID,
      quiz_question_id: `qq-${i}`,
      is_correct: i < 3,
      response_ms: 4000 + i,
    })),
    // Everyone else: 4 answers, 2 correct.
    ...participants
      .filter((p) => p.id !== byRank(3).id)
      .flatMap((p) =>
        Array.from({ length: 4 }, (_, i) => ({
          participant_id: p.id,
          session_id: SESSION_ID,
          quiz_question_id: `qq-${i}`,
          is_correct: i < 2,
          response_ms: 5000 + i,
        })),
      ),
  ],
  snapshots: [
    {
      session_id: SESSION_ID,
      question_index: 9,
      is_final: true,
      entries: snapshotEntries, // jsonb decodes to an array, like PostgREST returns
      participant_count: 10,
      answered_count: 10,
      computed_at: new Date().toISOString(),
    },
  ],
};

/* ── Compact mock DB ──────────────────────────────────────────────────── */
function makeAdmin() {
  const from = (table) => {
    const q = {
      _table: table,
      _filters: {},
      _count: false,
      _maybe: false,
      _single: false,
      _insert: null,
      _update: null,
      select(_cols, opts) {
        if (opts?.count === "exact" && opts?.head) q._count = true;
        return q;
      },
      eq(k, v) {
        q._filters[k] = v;
        return q;
      },
      in(k, values) {
        (q._in ??= {})[k] = values;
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
      insert(row) {
        q._insert = row;
        return q;
      },
      update(patch) {
        q._update = patch;
        return q;
      },
      then(resolve, reject) {
        return Promise.resolve(run()).then(resolve, reject);
      },
    };
    const match = (row) =>
      Object.entries(q._filters).every(([k, v]) => row[k] === v) &&
      Object.entries(q._in ?? {}).every(([k, values]) => values.includes(row[k]));
    function run() {
      if (q._table === "session_participants") {
        if (q._update) {
          for (const row of world_answers_participants()) if (match(row)) Object.assign(row, q._update);
          return { data: null, error: null };
        }
        const rows = participants.filter(match);
        if (q._count) return { data: null, count: rows.length, error: null };
        if (q._maybe) return { data: rows[0] ?? null, error: null };
        if (q._single) return { data: rows[0] ?? null, error: rows[0] ? null : { message: "not found" } };
        return { data: rows, error: null };
      }
      if (q._table === "quiz_sessions") {
        const rows = [world.session].filter(match);
        if (q._maybe) return { data: rows[0] ?? null, error: null };
        if (q._single) return { data: rows[0] ?? null, error: rows[0] ? null : { message: "not found" } };
        return { data: rows, error: null };
      }
      if (q._table === "quizzes") return { data: { ...world.quiz }, error: null };
      if (q._table === "quiz_questions") return { data: [], error: null };
      if (q._table === "participant_answers") {
        let rows = world.answers.filter(match);
        if (q._count) return { data: null, count: rows.length, error: null };
        if (q._maybe) return { data: rows[0] ? { ...rows[0] } : null, error: null };
        return { data: rows.map((r) => ({ participant_id: r.participant_id, response_ms: r.response_ms })), error: null };
      }
      if (q._table === "live_ranking_snapshots") {
        let rows = world.snapshots.filter(match);
        rows = [...rows].sort((a, b) => Number(b.question_index) - Number(a.question_index)).slice(0, 12);
        return { data: rows, error: null };
      }
      return { data: null, error: null };
    }
    return q;
  };
  const world_answers_participants = () => participants;
  return {
    from,
    // Production semantics (verified in the live DB): the RPC's ended guard
    // denies EVERY call for ended sessions. The state route must therefore
    // skip this gate once the session has ended — otherwise no student could
    // ever receive their final results (the original defect).
    rpc: async () => ({
      data: { allowed: false, reason: "The live session is not available." },
      error: null,
    }),
  };
}
const admin = makeAdmin();

const nextServerStub = {
  NextResponse: { json: (body, init) => ({ status: init?.status ?? 200, body }) },
};
const stateRoute = compile("src/app/api/live/state/route.ts", "scripts/__final_results_state.cjs", {
  "@/lib/supabase/server": { createAdminClient: () => admin },
  "next/server": nextServerStub,
});

const stateReq = (p) => ({
  url: `http://localhost/api/live/state?participant_id=${p.id}&token=${p.access_token}`,
});

async function stateFor(p) {
  const res = await stateRoute.GET(stateReq(p));
  assert.equal(res.status, 200, `state 200 for ${p.display_name} (got ${res.status}: ${JSON.stringify(res.body)})`);
  return res.body;
}

/* ── 1. Suspense: no placement leaks before the reveal ────────────────── */
world.session.presentation_stage = "suspense";
for (const p of participants) {
  const body = await stateFor(p);
  assert.ok(body.final, "final block present during results stages");
  ok(
    `suspense: ${p.display_name} sees no rank/entry/podium before the reveal`,
    body.final.my_entry === null && body.final.my_rank === null && body.final.podium.length === 0 && body.final.full === null,
  );
  ok(`suspense: ${p.display_name} still sees their own score`, body.final.my_score === p.score);
}
ok("suspense stage never leaks a placement (no premature results)", true);

/* ── 2. Reveal progression: each student learns their place when it is called */
const stageExpectations = [
  { stage: "third", sees: [1], hides: [2, 3, 4, 10] },
  { stage: "second", sees: [1, 2], hides: [3, 4, 10] },
  { stage: "champion", sees: [1, 2, 3], hides: [4, 5, 10] },
  { stage: "board", sees: [1, 2, 3, 4, 5, 10], hides: [] },
];
for (const { stage, sees, hides } of stageExpectations) {
  world.session.presentation_stage = stage;
  for (const rank of sees) {
    const body = await stateFor(byRank(rank));
    ok(`${stage}: rank ${rank} student sees their own entry`, body.final?.my_entry?.rank === rank);
    ok(
      `${stage}: rank ${rank} entry carries their own name and score`,
      body.final.my_entry.display_name === byRank(rank).display_name && body.final.my_entry.score === byRank(rank).score,
    );
    ok(`${stage}: my_rank matches authoritative rank`, body.final.my_rank === rank);
  }
  for (const rank of hides) {
    const body = await stateFor(byRank(rank));
    ok(`${stage}: rank ${rank} student does NOT see their place yet`, body.final?.my_entry === null && body.final?.my_rank === null);
    ok(`${stage}: rank ${rank} still receives their own score`, body.final?.my_score === byRank(rank).score);
  }
  const any = await stateFor(byRank(1));
  ok(`${stage}: podium only shows revealed places`, any.final.podium.length === Math.min(any.final.revealed, 3));
  ok(`${stage}: full board only at board stage`, (any.final.full !== null) === (stage === "board"));
}

/* ── 3. Board: every student, own place, own marking, full ranking ─────── */
world.session.presentation_stage = "board";
let rank3Body = await stateFor(byRank(3));
ok("board: full ranking lists every participant", rank3Body.final.full.length === 10);
ok(
  "board: is_me marks only the requesting participant",
  rank3Body.final.full.filter((row) => row.is_me).length === 1 &&
    rank3Body.final.full.find((row) => row.is_me).rank === 3,
);
ok("board: ranks run 1..10 in authoritative order", rank3Body.final.full.every((row, i) => row.rank === i + 1));
ok("board: correct-count from stored answers (3/5)", rank3Body.final.correct_count === 3 && rank3Body.final.answered_count === 5);
const rank7Body = await stateFor(byRank(7));
ok("board: rank 7 sees rank 7 — not the winner's result", rank7Body.final.my_entry.rank === 7 && rank7Body.final.my_score === byRank(7).score);
ok("board: rank 7 correct-count is their own (2/4)", rank7Body.final.correct_count === 2 && rank7Body.final.answered_count === 4);

/* ── 4. Refresh / reconnect restores the same result ───────────────────── */
const again = await stateFor(byRank(3));
ok("refresh returns an identical final payload", JSON.stringify(again.final) === JSON.stringify(rank3Body.final));
ok("refresh returns identical session state", again.session.presentation_stage === "board" && again.participant.score === rank3Body.participant.score);

/* ── 4b. The live-phase admission gate stays active while live ────────── */
world.session.status = "live";
const liveDenied = await stateRoute.GET(stateReq(byRank(1)));
ok("live session + denied admission verdict → 403 (gate not weakened)", liveDenied.status === 403 && !liveDenied.body?.final);
world.session.status = "ended";

/* ── 5. Cross-participant access is impossible with mixed credentials ─── */
const mixed = await stateRoute.GET({
  url: `http://localhost/api/live/state?participant_id=${byRank(1).id}&token=${byRank(2).access_token}`,
});
ok("participant_id of one student + token of another → 404, no result", mixed.status === 404 && !mixed.body?.final);
const noCreds = await stateRoute.GET({ url: "http://localhost/api/live/state" });
ok("missing credentials → 400", noCreds.status === 400);

/* ── 6. Pending (not admitted) participant gets no final block ────────── */
participants[9].status = "joined";
const pendingBody = await stateFor(byRank(10));
ok("pending participant receives no final block", pendingBody.final === null);
participants[9].status = "admitted";

/* ── 7. Existing tie-break policy is untouched (engine order) ─────────── */
const live = compile("src/lib/live.ts", "scripts/__final_results_live.cjs", {});
const tied = [
  { id: "a", display_name: "A", score: 500, joined_at: "2026-12-13T10:00:00Z" },
  { id: "b", display_name: "B", score: 500, joined_at: "2026-12-13T10:01:00Z" },
  { id: "c", display_name: "C", score: 500, joined_at: "2026-12-13T09:59:00Z" },
  { id: "d", display_name: "D", score: 600, joined_at: "2026-12-13T10:02:00Z" },
];
const answers = [
  { participant_id: "a", response_ms: 900 },
  { participant_id: "b", response_ms: 700 },
  { participant_id: "c", response_ms: 700 },
];
const ranked = live.rankedParticipants(tied, answers);
ok("tie-break: higher score first", ranked[0].id === "d");
ok("tie-break: equal score → faster total_response_ms first", ranked[1].id === "c" && ranked[2].id === "b");
ok("tie-break: equal response time → earlier joined_at first", ranked[1].id === "c" && ranked[2].id === "b" && ranked[3].id === "a");
ok("tie-break: no-response participant sorts last among ties", ranked[3].id === "a");

/* ── 7b. Real organizer command sequence drives the student transition ── */
// The exact production path: end → (Show Full Board | full podium reveal).
// Commands run through the REAL applyLiveCommand engine; every student then
// polls the REAL state route and must transition with no refresh/click.
const control = compile("src/lib/liveControl.ts", "scripts/__final_results_control.cjs", {});
const apply = (command) => {
  const out = control.applyLiveCommand({
    command,
    session: { ...world.session },
    questionCount: 10,
    durationFor: () => 30,
    now: new Date(),
    leadInMs: 3000,
  });
  assert.ok(!out.error, `command ${command} accepted: ${out.error ?? "ok"}`);
  if (out.patch) Object.assign(world.session, out.patch);
  return out;
};

// Reported production path: Show Full Board straight from "final pending".
world.session.status = "ended";
world.session.phase = "completed";
world.session.presentation_stage = "final_pending";
apply("show_full_board");
ok("Show Full Board patches presentation_stage=board (real engine)", world.session.presentation_stage === "board" && world.session.phase === "podium");
let transitioned = 0;
for (const p of participants) {
  const body = await stateFor(p);
  if (body.final?.stage === "board" && body.final.my_entry?.rank === participants.indexOf(p) + 1) transitioned += 1;
}
ok(`all ${participants.length} students transition to their own results automatically after Full Board`, transitioned === participants.length);

// Full podium sequence also stays synchronized student-by-student.
world.session.presentation_stage = "final_pending";
world.session.phase = "completed";
apply("reveal_results");
ok("reveal_results opens the suspense stage (real engine)", world.session.presentation_stage === "suspense");
let suspenseClean = 0;
for (const p of participants) {
  const body = await stateFor(p);
  if (body.final?.stage === "suspense" && body.final.my_entry === null && body.final.my_rank === null) suspenseClean += 1;
}
ok("suspense shows the results screen but leaks no placement to any student", suspenseClean === participants.length);
apply("reveal_next"); // third
let thirdSeen = 0;
for (const p of participants) {
  const body = await stateFor(p);
  if (p === byRank(1) ? body.final?.my_entry?.rank === 1 : body.final?.my_entry === null) thirdSeen += 1;
}
ok("third-place call reveals exactly the champion on student devices", thirdSeen === participants.length);
apply("reveal_next"); // second
apply("reveal_next"); // champion
let top3 = 0;
for (const rank of [1, 2, 3]) {
  const body = await stateFor(byRank(rank));
  if (body.final?.my_entry?.rank === rank) top3 += 1;
}
ok("podium sequence reveals 1st, 2nd, 3rd to their own devices in order", top3 === 3);
apply("show_full_board");
const finalBoard = await stateFor(byRank(9));
ok("final Full Board delivers rank 9 to student 9", finalBoard.final?.stage === "board" && finalBoard.final.my_entry?.rank === 9);

/* ── 8. Source contracts — student UI (Part A) ─────────────────────────── */
const playSrc = readFileSync("src/app/play/[code]/PlayClient.tsx", "utf8");
const finalResultBody = playSrc.slice(playSrc.indexOf("function FinalResult"), playSrc.indexOf("function NextRoundCard"));
ok("UI: final result renders the student's own avatar", finalResultBody.includes("avatarKey={mine.avatar_key}"));
ok("UI: final result renders own name and score", playSrc.includes("{mine.display_name}") && playSrc.includes("{mine.score} points"));
ok("UI: rank uses ordinal labelling (1st/2nd/3rd)", playSrc.includes("const suffix = rank % 100 >= 11"));
ok("UI: podium medal visuals for 1st/2nd/3rd", playSrc.includes('"🥇"') && playSrc.includes('"🥈"') && playSrc.includes('"🥉"'));
ok("UI: own card highlights gold/silver/bronze", playSrc.includes('medal.cls') && playSrc.includes("Gold medal"));
ok("UI: competition-completed message", playSrc.includes("Competition completed"));
ok("UI: correct-answer count shown when available", playSrc.includes("answers correct") && playSrc.includes("final.correct_count"));
ok("UI: podium list shows medals per place", playSrc.includes('row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈"'));
ok(
  "UI: no client-side score/rank recomputation (server payload used verbatim)",
  !/Math\.max\(0,[^)]*score/.test(finalResultBody) && !/score\s*[+\-]\s*\d/.test(finalResultBody) && !/\+\s*\d+\s*points/.test(finalResultBody) && !/rank\s*[:=]\s*\d+\s*\+/.test(finalResultBody),
);
ok("UI: final branch renders FinalResult with explicit onLeave", playSrc.includes("<FinalResult final={state.final} onLeave={resetParticipantSession} />"));
ok(
  "UI: no automatic return — FinalResult contains no timer/auto effect",
  !/function FinalResult[\s\S]{0,6000}setTimeout/.test(playSrc) && !/function FinalResult[\s\S]{0,6000}useEffect/.test(playSrc),
);

/* ── 9. Source contracts — reveal gating in the state route ────────────── */
const stateSrc = readFileSync("src/app/api/live/state/route.ts", "utf8");
ok("route: own placement gated by revealedPlaces", stateSrc.includes("mineRow.rank <= places"));
ok("route: suspense (places 0) hides every own placement", stateSrc.includes("const places = revealedPlaces(stage)"));
ok("route: full board only at board stage", stateSrc.includes('full: stage === "board" ? rows.map(decorate) : null'));
ok("route: correct/answered counts from participant_answers", stateSrc.includes('from("participant_answers")') && stateSrc.includes("eq(\"is_correct\", true)"));
ok("route: final uses the Live Screen's authoritative view", stateSrc.includes("loadRankingView(admin, session.id, stage)"));

console.log(`\n${passed} passed`);
