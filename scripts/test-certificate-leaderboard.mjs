// Official leaderboard consumption for certificates: finalization gating,
// snapshot precedence, official tie order, read-only recomputation and
// student identity resolution — with a fake Supabase client.
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const { loadFinalizedLeaderboard } = await import("../src/lib/certificates/leaderboard.ts");

const results = [];
function check(name, condition) {
  results.push({ name, passed: Boolean(condition) });
  assert.ok(condition, name);
}

const ORG = "11111111-1111-1111-1111-111111111111";
const SESSION = "22222222-2222-2222-2222-222222222222";

/**
 * Minimal chainable fake covering exactly the queries the loader issues.
 * Rows are plain objects; each from() target replays them.
 */
function fakeAdmin({ session, snapshots = [], participants = [], answers = [], registrations = [], students = [] }) {
  function rowsFor(table) {
    switch (table) {
      case "quiz_sessions": return session ? [session] : [];
      case "live_ranking_snapshots": return snapshots;
      case "session_participants": return participants;
      case "participant_answers": return answers;
      case "competition_registrations": return registrations;
      case "students": return students;
      default: return [];
    }
  }

  // Each from() gets its own chain/state — mirrors supabase-js and keeps
  // Promise.all query pairs independent.
  function from(table) {
    const state = { filters: [], orderBy: null, limit: null };
    function apply(row) {
      for (const [col, val, kind] of state.filters) {
        if (kind === "eq" && row[col] !== val) return false;
        if (kind === "neq" && row[col] === val) return false;
        if (kind === "in" && !val.includes(row[col])) return false;
      }
      return true;
    }
    function pickAll() {
      let out = rowsFor(table).filter(apply);
      if (state.orderBy) {
        const [col, opts] = state.orderBy;
        out = [...out].sort((a, b) => {
          const av = a[col] ?? 0;
          const bv = b[col] ?? 0;
          const cmp = av < bv ? -1 : av > bv ? 1 : 0;
          return opts?.ascending === false ? -cmp : cmp;
        });
      }
      if (state.limit != null) out = out.slice(0, state.limit);
      return out;
    }
    const chain = {
      select() { return chain; },
      eq(col, val) { state.filters.push([col, val, "eq"]); return chain; },
      in(col, vals) { state.filters.push([col, vals, "in"]); return chain; },
      neq(col, val) { state.filters.push([col, val, "neq"]); return chain; },
      not() { return chain; },
      or() { return chain; },
      order(col, opts) { state.orderBy = [col, opts]; return chain; },
      limit(n) { state.limit = n; return chain; },
      maybeSingle() {
        return Promise.resolve({ data: pickAll()[0] ?? null, error: null });
      },
      then(resolve, reject) {
        return Promise.resolve({ data: pickAll(), error: null }).then(resolve, reject);
      },
    };
    return chain;
  }

  return { from };
}

const baseParticipants = [
  { id: "p1", session_id: SESSION, status: "finished", display_name: "Ama", avatar_key: "owl", score: 90, joined_at: "2026-01-01T10:00:00Z", user_id: "u1" },
  { id: "p2", session_id: SESSION, status: "finished", display_name: "Kofi", avatar_key: "owl", score: 95, joined_at: "2026-01-01T10:00:01Z", user_id: null },
  { id: "p3", session_id: SESSION, status: "finished", display_name: "Zara", avatar_key: "owl", score: 90, joined_at: "2026-01-01T10:00:02Z", user_id: null },
];
const baseAnswers = [
  { session_id: SESSION, participant_id: "p1", response_ms: 1200 },
  { session_id: SESSION, participant_id: "p2", response_ms: 900 },
  { session_id: SESSION, participant_id: "p3", response_ms: 1500 },
];

// ── Provisional sessions are rejected ────────────────────────────────────
{
  const admin = fakeAdmin({
    session: { id: SESSION, organization_id: ORG, status: "live", ended_at: null, updated_at: "x" },
    participants: baseParticipants,
    answers: baseAnswers,
  });
  const result = await loadFinalizedLeaderboard(admin, SESSION, ORG);
  check("live (not ended) session → not_finalized", !result.ok && result.error === "not_finalized");
}

{
  const admin = fakeAdmin({
    session: { id: SESSION, organization_id: ORG, status: "lobby", ended_at: null, updated_at: "x" },
  });
  const result = await loadFinalizedLeaderboard(admin, SESSION, ORG);
  check("lobby session → not_finalized", !result.ok && result.error === "not_finalized");
}

// ── Tenant isolation ─────────────────────────────────────────────────────
{
  const admin = fakeAdmin({
    session: { id: SESSION, organization_id: "99999999-9999-9999-9999-999999999999", status: "ended", ended_at: "t", updated_at: "t" },
    participants: baseParticipants,
    answers: baseAnswers,
  });
  const result = await loadFinalizedLeaderboard(admin, SESSION, ORG);
  check("session from another org → not_found", !result.ok && result.error === "not_found");
}

// ── Final snapshot is authoritative (official order, ties preserved) ─────
{
  const snapshotEntries = [
    { participant_id: "p2", display_name: "Kofi", avatar_key: "owl", score: 95, rank: 1 },
    { participant_id: "p3", display_name: "Zara", avatar_key: "owl", score: 90, rank: 2 },
    { participant_id: "p1", display_name: "Ama", avatar_key: "owl", score: 90, rank: 3 },
  ];
  const admin = fakeAdmin({
    session: { id: SESSION, organization_id: ORG, status: "ended", ended_at: "2026-12-01T12:00:00Z", updated_at: "t" },
    snapshots: [{ session_id: SESSION, question_index: 9, is_final: true, entries: snapshotEntries, computed_at: "2026-12-01T12:00:01Z" }],
    participants: baseParticipants,
    answers: baseAnswers,
    registrations: [
      { participant_id: "p2", organization_id: ORG, student_id: "s2", full_name: "Kofi Owusu", class_id: "c1" },
    ],
    students: [{ id: "s1", organization_id: ORG, user_id: "u1", full_name: "Ama Mensah" }],
  });
  const result = await loadFinalizedLeaderboard(admin, SESSION, ORG);
  check("ended session with final snapshot → ok", result.ok);
  if (result.ok) {
    const lb = result.leaderboard;
    check("snapshot source used", lb.source === "snapshot");
    check("official order preserved (1st = Kofi)", lb.entries[0].participant_id === "p2" && lb.entries[0].rank === 1);
    check("official tie order preserved (Zara ahead of Ama per snapshot)", lb.entries[1].participant_id === "p3" && lb.entries[2].participant_id === "p1");
    check("registered student name wins", lb.entries[0].student_name === "Kofi Owusu");
    check("participant linked via user account resolves student name", lb.entries[2].student_name === "Ama Mensah");
    check("student_id linked from registration", lb.entries[0].student_id === "s2");
    check("finalizedAt from snapshot computed_at", lb.finalizedAt === "2026-12-01T12:00:01Z");
  }
}

// ── Recomputation when no snapshot: official ranking rules ───────────────
{
  const admin = fakeAdmin({
    session: { id: SESSION, organization_id: ORG, status: "ended", ended_at: "2026-12-01T12:00:00Z", updated_at: "t" },
    snapshots: [],
    participants: baseParticipants,
    answers: baseAnswers,
    registrations: [],
    students: [],
  });
  const result = await loadFinalizedLeaderboard(admin, SESSION, ORG);
  check("ended session without snapshot → ok (recomputed)", result.ok);
  if (result.ok) {
    const lb = result.leaderboard;
    check("recompute source used", lb.source === "recomputed");
    check("highest score first (Kofi 95)", lb.entries[0].participant_id === "p2" && lb.entries[0].rank === 1);
    // p1 vs p3 both 90: tie-break = total response ms asc → p1 (1200) before p3 (1500)
    check("tie broken by response time (Ama before Zara)", lb.entries[1].participant_id === "p1" && lb.entries[2].participant_id === "p3");
    check("ranks are 1..3 sequential", lb.entries.map((e) => e.rank).join(",") === "1,2,3");
    check("no fabricated identities (display names kept)", lb.entries.every((e) => e.student_name.length > 0));
  }
}

// ── No participants after finalization ───────────────────────────────────
{
  const admin = fakeAdmin({
    session: { id: SESSION, organization_id: ORG, status: "ended", ended_at: "t", updated_at: "t" },
    snapshots: [],
    participants: [],
    answers: [],
  });
  const result = await loadFinalizedLeaderboard(admin, SESSION, ORG);
  check("empty finalized leaderboard → no_participants", !result.ok && result.error === "no_participants");
}

console.log(`certificate leaderboard: ${results.filter((r) => r.passed).length}/${results.length} checks passed`);
for (const r of results.filter((r) => !r.passed)) console.error(`  ✗ ${r.name}`);
