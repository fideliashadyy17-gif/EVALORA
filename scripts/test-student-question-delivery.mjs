/**
 * Workstream A — student question-delivery lifecycle (route level).
 *
 * Drives the REAL /api/live/state and /api/live/answer routes through the
 * production sequence — lobby → START (real applyLiveCommand patch) → countdown
 * → active question → submission → advance — with a mocked database, and
 * reproduces the production defect where closing admission ("Close joining")
 * froze every student while the Live Screen kept working.
 *
 * Run: node scripts/test-student-question-delivery.mjs
 */
import "../scripts/_harness-modules.mjs";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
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

/* ── Shared fixtures ─────────────────────────────────────────────────── */
const nowIso = () => new Date().toISOString();

function makeQuestionRow(id, prompt) {
  return {
    id,
    question_id: `q-${id}`,
    position: 0,
    points: null,
    time_limit_seconds: 30,
    questions: {
      id: `q-${id}`,
      type: "single_choice",
      prompt,
      prompt_doc: null,
      explanation: "Because arithmetic.",
      explanation_doc: null,
      points: 10,
      config: {},
      question_options: [
        { id: "opt-a", label: "3", content_doc: null, is_correct: false, position: 0 },
        { id: "opt-b", label: "4", content_doc: null, is_correct: true, position: 1 },
      ],
    },
  };
}

/**
 * Mock database. `rpcMode` switches the admission verdict between the
 * PRE-FIX production semantics (denies when admission_open is false) and the
 * POST-FIX semantics from migration 20261216100000 (admission_open never
 * part of the re-check), so both sides of the defect stay executable.
 */
function makeWorld() {
  const world = {
    rpcMode: "current-production",
    participant: {
      id: "11111111-1111-4111-8111-111111111111",
      session_id: "22222222-2222-4222-8222-222222222222",
      access_token: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      display_name: "Amina",
      avatar_key: "penguin",
      status: "admitted",
      score: 0,
      current_index: 0,
      extra_time_ms: 0,
      last_seen_at: null,
      reconnect_count: 0,
    },
    session: {
      id: "22222222-2222-4222-8222-222222222222",
      quiz_id: "33333333-3333-4333-8333-333333333333",
      title: "Mission delivery test",
      status: "lobby",
      phase: "waiting",
      mode: "synchronized",
      admission_open: true,
      require_approval: false,
      answer_locked: false,
      presentation_stage: null,
      current_question_index: -1,
      question_started_at: null,
      question_deadline_at: null,
      settings: {},
    },
    quiz: { settings: {}, title: "Delivery quiz" },
    rows: [makeQuestionRow("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "What is 2+2?"), makeQuestionRow("cccccccc-cccc-4ccc-8ccc-cccccccccccc", "What is 3+3?")],
    answers: [], // {participant_id, session_id, quiz_question_id, is_correct, points_awarded, ...}
    updates: [],
    inserts: [],
    rpcCalls: [],
  };

  const rpcVerdict = () => {
    if (world.rpcMode === "current-production") {
      // Mirrors verify_participant_phase_admission BEFORE the fix.
      if (world.session.status === "ended" || world.session.status === "cancelled" || world.session.admission_open === false) {
        return { allowed: false, reason: "The live session is not available." };
      }
      return { allowed: true, reason: "Ordinary live session; no phase admission rule." };
    }
    // Mirrors migration 20261216100000: admission_open is not part of the
    // re-check; ended/cancelled still deny; ordinary sessions allow.
    if (world.session.status === "ended" || world.session.status === "cancelled") {
      return { allowed: false, reason: "The live session is not available." };
    }
    return { allowed: true, reason: "Ordinary live session; no phase admission rule." };
  };

  const answerBy = (filters) =>
    world.answers.find((row) =>
      Object.entries(filters).every(([key, value]) => row[key] === value),
    ) ?? null;

  function from(table) {
    const q = {
      _table: table,
      _filters: {},
      _mode: "many",
      _update: null,
      _insert: null,
      _count: false,
      select(_cols, opts) {
        if (opts?.count === "exact") q._count = true;
        return q;
      },
      eq(col, val) {
        q._filters[col] = val;
        return q;
      },
      in(col, val) {
        q._filters[`__in_${col}`] = val;
        return q;
      },
      lte(col, val) {
        q._filters[`__lte_${col}`] = val;
        return q;
      },
      order() {
        return q;
      },
      limit() {
        return q;
      },
      maybeSingle() {
        q._mode = "maybe";
        return q;
      },
      single() {
        q._mode = "one";
        return q;
      },
      update(patch) {
        q._update = patch;
        return q;
      },
      insert(row) {
        q._insert = row;
        return q;
      },
      then(resolve, reject) {
        return Promise.resolve(run()).then(resolve, reject);
      },
    };

    function run() {
      if (q._update) {
        world.updates.push({ table, ...q._update });
        if (table === "session_participants") Object.assign(world.participant, q._update);
        if (table === "quiz_sessions") Object.assign(world.session, q._update);
        return { data: null, error: null };
      }
      if (q._insert) {
        const existing = answerBy({
          participant_id: q._insert.participant_id,
          quiz_question_id: q._insert.quiz_question_id,
        });
        if (existing) return { data: null, error: { message: "duplicate key value violates unique constraint" } };
        const row = { id: `ans-${world.answers.length + 1}`, ...q._insert };
        world.answers.push(row);
        world.inserts.push({ table, ...q._insert });
        return { data: [row], error: null };
      }
      if (table === "session_participants") {
        if (q._filters.id && q._filters.access_token !== undefined) {
          const match =
            world.participant.id === q._filters.id && world.participant.access_token === q._filters.access_token;
          return { data: match ? { ...world.participant } : null, error: null };
        }
        if (q._filters.id && !("session_id" in q._filters)) {
          return { data: { ...world.participant }, error: null };
        }
        // Roster / leaderboard reads.
        if (q._count) return { data: null, count: world.answers.length, error: null };
        return { data: [{ ...world.participant }], error: null };
      }
      if (table === "quiz_sessions") return { data: { ...world.session }, error: null };
      if (table === "quizzes") return { data: { ...world.quiz }, error: null };
      if (table === "quiz_questions") {
        const filtered = q._filters.quiz_id
          ? world.rows // fixture rows are already for this quiz
          : world.rows;
        return { data: filtered.map((row) => ({ ...row })), error: null };
      }
      if (table === "participant_answers") {
        if (q._insert) return { data: null, error: null };
        if (q._count) {
          const matches = world.answers.filter(
            (row) =>
              row.session_id === q._filters.session_id &&
              row.quiz_question_id === q._filters.quiz_question_id &&
              row.is_correct === true,
          );
          return { data: null, count: matches.length, error: null };
        }
        if (q._mode === "maybe" || q._mode === "one") {
          const filters = { ...q._filters };
          delete filters.__in_status;
          Object.keys(filters).forEach((key) => key.startsWith("__") && delete filters[key]);
          const row = answerBy(filters);
          return { data: row ? { ...row } : null, error: null };
        }
        // History list (streak) — participant-scoped.
        const list = world.answers.filter(
          (row) => row.participant_id === q._filters.participant_id && row.session_id === q._filters.session_id,
        );
        return { data: list.map((row) => ({ ...row })), error: null };
      }
      return { data: null, error: null };
    }

    return q;
  }

  const admin = {
    from,
    rpc: async (name, args) => {
      world.rpcCalls.push({ name, args });
      return { data: rpcVerdict(), error: null };
    },
    auth: { getUser: async () => ({ data: { user: null }, error: null }) },
  };
  return { world, admin };
}

const nextServerStub = {
  NextResponse: {
    json: (body, init) => ({ status: init?.status ?? 200, body }),
  },
};

/* ── Compile the real routes ─────────────────────────────────────────── */
const { world, admin } = makeWorld();
const stateRoute = compile(
  "src/app/api/live/state/route.ts",
  "scripts/__student_delivery_state.cjs",
  { "@/lib/supabase/server": { createAdminClient: () => admin }, "next/server": nextServerStub },
);
const answerRoute = compile(
  "src/app/api/live/answer/route.ts",
  "scripts/__student_delivery_answer.cjs",
  { "@/lib/supabase/server": { createAdminClient: () => admin }, "next/server": nextServerStub },
);
const liveControl = compile("src/lib/liveControl.ts", "scripts/__student_delivery_control.cjs", {});

const stateReq = () => ({
  url: `http://localhost/api/live/state?participant_id=${world.participant.id}&token=${world.participant.access_token}`,
});
const answerReq = (payload) => ({ json: async () => payload });

/* ── 1. Migration carries the fix ────────────────────────────────────── */
const migration = readFileSync(
  "supabase/migrations/20261216100000_live_existing_participants_keep_state_access.sql",
  "utf8",
);
ok("migration file exists for the admission-cutoff fix", migration.length > 0);
const functionBody = migration.split("as $$")[1]?.split("$$;")[0] ?? "";
ok("migration file contains the re-check function", functionBody.length > 0);
ok(
  "migration removes `admission_open is false` from the participant re-check",
  !functionBody.includes("admission_open is false"),
);
ok(
  "migration still denies ended/cancelled sessions",
  migration.includes("v_session.status in ('ended','cancelled')"),
);
ok(
  "migration keeps the qualification re-check intact",
  migration.includes("No approved qualification record matches this participant and phase."),
);
ok(
  "migration documents why admission_open only gates new joins",
  migration.includes("admission_open is intentionally NOT part of this re-check"),
);

/* ── 2. Lobby: student is admitted, no question yet ──────────────────── */
let res = await stateRoute.GET(stateReq());
ok("lobby state returns 200", res.status === 200);
ok("lobby phase is waiting", res.body.session.phase === "waiting");
ok("lobby shows no question", res.body.question === null);
ok("participant is admitted (not pending)", res.body.participant.status === "admitted");

/* ── 3. START through the real command engine ────────────────────────── */
const outcome = liveControl.applyLiveCommand({
  command: "start",
  session: { ...world.session },
  questionCount: world.rows.length,
  durationFor: () => 30,
  now: new Date(),
  leadInMs: 3000,
});
ok("START produces a patch", Boolean(outcome.patch) && Object.keys(outcome.patch).length > 0);
ok("START sets status live", outcome.patch.status === "live");
ok("START opens question index 0", outcome.patch.current_question_index === 0);
ok("START arms a future question start", new Date(outcome.patch.question_started_at).getTime() > Date.now());
Object.assign(world.session, outcome.patch);

res = await stateRoute.GET(stateReq());
ok("during countdown the state is 200", res.status === 200);
ok("during countdown phase is countdown", res.body.session.phase === "countdown");
ok("during countdown the question is not exposed early", res.body.question === null);

/* ── 4. Countdown ends → the active question arrives ─────────────────── */
Object.assign(world.session, {
  question_started_at: new Date(Date.now() - 5_000).toISOString(),
  question_deadline_at: new Date(Date.now() + 25_000).toISOString(),
});
res = await stateRoute.GET(stateReq());
ok("active question state returns 200", res.status === 200);
ok("active question phase is question", res.body.session.phase === "question");
ok("STUDENT RECEIVES THE ACTIVE QUESTION", res.body.question !== null);
ok("question carries the quiz_question id", res.body.question?.quiz_question_id === "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
ok("question prompt is serialized", res.body.question?.prompt === "What is 2+2?");
ok("ALL answer options are serialized", Array.isArray(res.body.question?.options) && res.body.question.options.length === 2);
ok("option labels are readable", res.body.question.options.map((o) => o.label).join(",") === "3,4");
ok("progress reports question 1 of 2", res.body.progress.index === 0 && res.body.progress.total === 2);
ok("timer publishes the room deadline", Boolean(res.body.session.question_deadline_at));

/* ── 5. Submission works, duplicates replay, inactive questions refuse ─ */
res = await answerRoute.POST(
  answerReq({
    participant_id: world.participant.id,
    token: world.participant.access_token,
    quiz_question_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    answer: { option_id: "opt-b" },
  }),
);
const submitRes = res;
ok("student can submit the active answer", submitRes.status === 200 && submitRes.body.submitted === true);
ok("answer row recorded once", world.answers.length === 1);

res = await answerRoute.POST(
  answerReq({
    participant_id: world.participant.id,
    token: world.participant.access_token,
    quiz_question_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    answer: { option_id: "opt-b" },
  }),
);
ok(
  "duplicate submission is an idempotent replay (no second row, no re-score)",
  res.status === 200 && res.body.duplicate === true && world.answers.length === 1,
);

res = await stateRoute.GET(stateReq());
ok("after submitting, state still 200 with same question", res.status === 200 && res.body.question?.quiz_question_id === "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
ok("my_answer reflects the recorded submission", res.body.my_answer?.submitted === true);

/* ── 6. Advance: next question replaces the old one ──────────────────── */
const nextOutcome = liveControl.applyLiveCommand({
  command: "next",
  session: { ...world.session },
  questionCount: world.rows.length,
  durationFor: () => 30,
  now: new Date(),
  leadInMs: 2000,
});
ok("NEXT closes question 1 toward the between-questions board", nextOutcome.patch.current_question_index === 1 && nextOutcome.patch.phase === "leaderboard");
Object.assign(world.session, nextOutcome.patch);
const openOutcome = liveControl.applyLiveCommand({
  command: "next",
  session: { ...world.session },
  questionCount: world.rows.length,
  durationFor: () => 30,
  now: new Date(),
  leadInMs: 2000,
});
ok("NEXT from the board opens question 2", openOutcome.patch.current_question_index === 1 && openOutcome.patch.phase === "countdown");
Object.assign(world.session, openOutcome.patch, {
  question_started_at: new Date(Date.now() - 2_000).toISOString(),
  question_deadline_at: new Date(Date.now() + 28_000).toISOString(),
});
res = await stateRoute.GET(stateReq());
const nextBody = res.body;
ok("every student receives the next question", nextBody.question?.quiz_question_id === "cccccccc-cccc-4ccc-8ccc-cccccccccccc");
ok("progress advances to question 2", res.body.progress.index === 1);

res = await answerRoute.POST(
  answerReq({
    participant_id: world.participant.id,
    token: world.participant.access_token,
    quiz_question_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    answer: { option_id: "opt-b" },
  }),
);
ok("the previous question can no longer be answered", res.status === 409);

/* ── 7. THE PRODUCTION DEFECT: closing admission froze students ──────── */
Object.assign(world.session, { admission_open: false });
world.rpcMode = "current-production";
res = await stateRoute.GET(stateReq());
ok(
  "DEFECT REPRODUCED: with pre-fix semantics, closing admission blocks student state (403)",
  res.status === 403,
);
res = await answerRoute.POST(
  answerReq({
    participant_id: world.participant.id,
    token: world.participant.access_token,
    quiz_question_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    answer: { option_id: "opt-a" },
  }),
);
ok(
  "DEFECT REPRODUCED: with pre-fix semantics, closed admission blocks submissions (403)",
  res.status === 403,
);
ok("the failed attempts wrote nothing", world.answers.length === 1);

/* ── 8. With the migration applied, closed admission keeps students in ─ */
world.rpcMode = "fixed";
res = await stateRoute.GET(stateReq());
ok("POST-FIX: student state works while admission is closed", res.status === 200);
ok("POST-FIX: the active question still arrives", res.body.question?.quiz_question_id === "cccccccc-cccc-4ccc-8ccc-cccccccccccc");
res = await answerRoute.POST(
  answerReq({
    participant_id: world.participant.id,
    token: world.participant.access_token,
    quiz_question_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    answer: { option_id: "opt-a" },
  }),
);
ok("POST-FIX: submissions work while admission is closed", res.status === 200 && res.body.submitted === true);
ok("POST-FIX: exactly one new answer row", world.answers.length === 2);

/* ── 9. Reconnect / refresh mid-question: same state, no duplicates ──── */
const before = JSON.stringify(world.answers);
res = await stateRoute.GET(stateReq());
ok("refresh during an active question returns the same question", res.body.question?.quiz_question_id === "cccccccc-cccc-4ccc-8ccc-cccccccccccc");
ok("refresh does not touch answers or scores", JSON.stringify(world.answers) === before);
ok("presence heartbeat is written on poll", world.updates.some((u) => u.table === "session_participants" && u.last_seen_at));

/* ── 10. Pending approval still gates (by design) ────────────────────── */
world.participant.status = "pending";
res = await stateRoute.GET(stateReq());
ok("a pending participant never receives the question", res.body.question === null);
ok("a pending participant is reported as pending", res.body.participant.status === "pending");
world.participant.status = "admitted";

/* ── 11. Ended sessions deliver state (results delivery) ─────────────── */
// Production root cause of the stuck-student defect: the admission RPC
// denies ended sessions, and the state route used to enforce that denial on
// every poll — so after "end" no student ever received the final results,
// even after Show Full Board. The route now skips the LIVE-phase gate once
// the session has ended (no live questions exist; the answer route still
// denies submissions via the same RPC).
world.session.status = "ended";
res = await stateRoute.GET(stateReq());
ok("ended sessions still return state to the student (200, not 403)", res.status === 200);
ok("ended session without a reveal carries no final block yet", res.body.final === null);
world.session.presentation_stage = "board";
res = await stateRoute.GET(stateReq());
ok("Show Full Board publishes the final payload to the student", res.status === 200 && res.body.final?.stage === "board");
ok("final payload arrives without any client refresh (same poll)", res.body.final !== null && res.body.final.total >= 0);
world.session.presentation_stage = null;
world.session.status = "live";
// While the session is LIVE the admission gate must remain fully active.
world.rpcMode = "fixed"; // fixed mode still denies nothing for live sessions…
const liveGate = await stateRoute.GET(stateReq());
ok("live sessions still pass the admission gate normally", liveGate.status === 200);
world.rpcMode = "current-production"; // …and current-production allows live too;
// the gate matters for restricted phases — simulated by a denied verdict:
const originalRpc = world.rpcMode;
world.rpcMode = "current-production";
world.session.admission_open = false; // pre-fix semantics deny ANY poll
res = await stateRoute.GET(stateReq());
ok("live session + denied admission verdict still blocks state (403)", res.status === 403);
world.session.admission_open = true;
world.rpcMode = originalRpc;

/* ── 12. Student UI renders the question (source-level) ──────────────── */
const play = readFileSync("src/app/play/[code]/PlayClient.tsx", "utf8");
ok("student UI renders QuestionRunner when a question arrives", play.includes("<QuestionRunner"));
ok("student UI submits through /api/live/answer", play.includes('"/api/live/answer"'));
ok("student UI stays silent (no audio engine)", !play.includes("useLiveAudio") && !play.includes("playCue"));

console.log(`\n${passed} checks PASS — student question delivery lifecycle`);
