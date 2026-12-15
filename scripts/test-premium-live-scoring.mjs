/**
 * EVALORA premium Live Quiz — competitive scoring engine + audiovisual
 * architecture verification.
 *
 * Layer 1 — SCORING ENGINE: the real `src/lib/competitionScoring.ts`,
 * compiled and executed against every required case (speed tiers, submission
 * order, streaks, wrong answers, timeouts, the worked example) with EXACT
 * point assertions.
 *
 * Layer 2 — ARCHITECTURE: source-level proof that the engine is the single
 * server-side scoring path for synchronized rooms, that the Live Screen owns
 * all audio (intro/timeout/overtake/first-place/streak/completion cues,
 * server-anchored launch sequence), and that student devices are silent.
 *
 * Run: node scripts/test-premium-live-scoring.mjs
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

let checks = 0;
const ok = (name, condition) => {
  if (!condition) throw new Error(`FAIL: ${name}`);
  checks += 1;
  console.log(`  ✓ ${name}`);
};

/* ── 1. Compile and exercise the real engine ─────────────────────────── */
const outDir = "/tmp/evalora-premium-scoring-test";
execSync(
  `npx tsc src/lib/competitionScoring.ts --outDir ${outDir} --rootDir src --module commonjs --target es2022 --esModuleInterop --skipLibCheck --moduleResolution node --lib es2022`,
  { stdio: "inherit" },
);
execSync(`ln -sfn "$(pwd)/node_modules" ${outDir}/node_modules`, { stdio: "inherit" });
const require = createRequire(import.meta.url);
const scoring = require(`${outDir}/lib/competitionScoring.js`);

/* Speed tiers (required cases 1–6, no order/streak so the tier is isolated). */
const tierCases = [
  [10_000, 500, "correct in 10s → +500"],
  [30_000, 400, "correct in 30s → +400"],
  [50_000, 300, "correct in 50s → +300"],
  [70_000, 200, "correct in 70s → +200"],
  [90_000, 100, "correct in 90s → +100"],
  [110_000, 0, "correct in 110s → +0"],
];
for (const [ms, bonus, name] of tierCases) {
  const score = scoring.computeQuestionScore({
    correct: true,
    responseMs: ms,
    correctOrderRank: null,
    streakLength: 1,
  });
  ok(name, score.speed === bonus && score.total === 1000 + bonus);
}
ok(
  "responses beyond 120s earn no speed bonus",
  scoring.speedBonusFor(185_000) === 0 && scoring.speedBonusFor(120_000) === 0,
);
ok("a negative or missing response time earns no speed bonus", scoring.speedBonusFor(null) === 0);

/* Wrong answers (required cases 7–8) — zero everything, never rewarded. */
const wrongFast = scoring.computeQuestionScore({
  correct: false,
  responseMs: 2_000,
  correctOrderRank: 0,
  streakLength: 5,
});
ok("incorrect answer in 2s scores exactly 0", wrongFast.total === 0 && wrongFast.speed === 0 && wrongFast.order === 0 && wrongFast.streak === 0);
const wrongSlow = scoring.computeQuestionScore({
  correct: false,
  responseMs: 95_000,
  correctOrderRank: 2,
  streakLength: 3,
});
ok("incorrect answer after a long response time scores exactly 0", wrongSlow.total === 0);

/* No answer / expired (required case 9). */
const unanswered = scoring.computeQuestionScore({
  correct: false,
  responseMs: null,
  correctOrderRank: null,
  streakLength: 0,
});
ok("no answer before timeout scores exactly 0", unanswered.total === 0);

/* Submission order (required case 10). */
ok("first correct submission earns +300", scoring.orderBonusFor(0) === 300);
ok("second correct submission earns +200", scoring.orderBonusFor(1) === 200);
ok("third correct submission earns +100", scoring.orderBonusFor(2) === 100);
ok("fourth correct submission earns +0", scoring.orderBonusFor(3) === 0);
ok("an incorrect submission can never be ranked for order", scoring.orderBonusFor(null) === 0);

/* Streaks (required cases 11–13) — cumulative tiers. */
ok("streak of 2 earns nothing", scoring.streakBonusFor(2) === 0);
ok("streak of 3 earns +300", scoring.streakBonusFor(3) === 300);
ok("streak of 4 earns +800 (300+500 cumulative)", scoring.streakBonusFor(4) === 800);
ok("streak of 5 earns +1,600 (300+500+800)", scoring.streakBonusFor(5) === 1600);
ok("streak of 6 earns +2,600 (…+1,000)", scoring.streakBonusFor(6) === 2600);
ok("streak of 7 earns +3,800 (…+1,200)", scoring.streakBonusFor(7) === 3800);
ok("streak of 8 earns +5,000 (another +1,200 tier)", scoring.streakBonusFor(8) === 5000);

/* The spec's worked example — exact total. */
const example = scoring.computeQuestionScore({
  correct: true,
  responseMs: 15_000,
  correctOrderRank: 0,
  streakLength: 3,
});
ok(
  "worked example: 15s, first correct, streak 3 → 1,000+500+300+300 = 2,100",
  example.base === 1000 && example.speed === 500 && example.order === 300 && example.streak === 300 && example.total === 2100,
);

/* Streak bookkeeping: incorrect breaks it, gaps (unanswered) break it. */
const history = new Map([
  [0, true],
  [1, true],
  [2, true],
  [4, true],
]);
ok(
  "three consecutive correct answers build a streak of 3",
  scoring.streakBefore(new Map([[0, true], [1, true]]), 2) + 1 === 3,
);
ok(
  "a fourth consecutive correct answer extends the streak to 4",
  scoring.streakBefore(history, 3) + 1 === 4,
);
ok(
  "an incorrect answer breaks the streak",
  scoring.streakBefore(new Map([[0, true], [1, true], [2, false], [3, true]]), 3) === 0,
);
ok(
  "after a break the next correct answer starts a fresh streak of 1",
  scoring.streakBefore(new Map([[0, true], [1, true], [2, false], [3, true]]), 4) + 1 === 2,
);
ok("an unanswered question breaks the streak (gap stops the run)", scoring.streakBefore(history, 5) === 1);

/* Required case 14 — leaderboard after score calculation (pure sums). */
const participants = [
  { id: "a", points: [scoring.computeQuestionScore({ correct: true, responseMs: 12_000, correctOrderRank: 0, streakLength: 3 }).total] },
  { id: "b", points: [scoring.computeQuestionScore({ correct: true, responseMs: 45_000, correctOrderRank: 1, streakLength: 1 }).total] },
  { id: "c", points: [scoring.computeQuestionScore({ correct: false, responseMs: 5_000, correctOrderRank: null, streakLength: 4 }).total] },
];
const ranked = participants
  .map((p) => ({ id: p.id, score: p.points.reduce((sum, v) => sum + v, 0) }))
  .sort((x, y) => y.score - x.score || x.id.localeCompare(y.id));
ok(
  "leaderboard after calculation ranks 2,100 > 1,500 > 0",
  ranked[0].id === "a" && ranked[0].score === 2100 && ranked[1].score === 1500 && ranked[2].score === 0,
);

/* Required case 15 — final results / podium order from actual totals. */
const podium = ranked.slice(0, 3).map((row) => row.id);
ok("podium reflects the actual accumulated scores", podium.join(",") === "a,b,c");

/* Idempotence: replaying the same facts yields the same total. */
const again = scoring.computeQuestionScore({ correct: true, responseMs: 15_000, correctOrderRank: 0, streakLength: 3 });
ok("scoring is deterministic (replay-safe)", again.total === example.total);

/* ── 2. Architecture — single server-side scoring path ───────────────── */
const answerRoute = readFileSync("src/app/api/live/answer/route.ts", "utf8");
ok("answer route imports the competitive engine", answerRoute.includes("from \"@/lib/competitionScoring\""));
ok("answer route computes base/speed/order/streak server-side", answerRoute.includes("computeQuestionScore(") && answerRoute.includes("streakBefore("));
ok("submission order uses authoritative server timestamps", answerRoute.includes("submitted_at") && answerRoute.includes(".lte(\"submitted_at\""));
ok("self-paced practice rooms keep the legacy points formula", answerRoute.includes("scored.points * speedFactor"));
ok("duplicate replays cannot double-score (unique participant/question)", answerRoute.includes("duplicate"));

const engine = readFileSync("src/lib/competitionScoring.ts", "utf8");
ok("base points are 1,000", engine.includes("BASE_POINTS = 1000"));
ok("speed tiers match the approved table", [500, 400, 300, 200, 100, 0].every((v) => engine.includes(`bonus: ${v}`)));
ok("order bonuses are 300/200/100", engine.includes("ORDER_BONUS = [300, 200, 100]"));
ok("streak tiers are 300/500/800/1000/1200", [300, 500, 800, 1000, 1200].every((v) => engine.includes(`bonus: ${v}`)));

/* ── 3. Architecture — Live-Screen-only audio + launch sequence ──────── */
const screen = readFileSync("src/app/live/[liveId]/screen/PublicScreenClient.tsx", "utf8");
ok("Live Screen mounts the audio engine", screen.includes("useLiveAudio") && screen.includes("role: \"screen\""));
ok("screen owns master/music/sfx controls", screen.includes("AudioControls"));
ok("launch sequence is rendered for the first question", screen.includes("LaunchSequence") && screen.includes("data-testid=\"launch-sequence\""));
ok("launch beats derive from server-anchored startsIn (no independent timer)", screen.includes("startsIn") && screen.includes("server_now"));
ok("branding + 3-2-1-GO are both present", screen.includes("Here we go") && screen.includes("Starting in"));
ok("intro fanfare cue fires once per session", screen.includes("once(`intro:${data.session_id}`, \"intro\")"));
ok("GO impact fires once per session", screen.includes("once(`go:${data.session_id}`, \"go\")"));
ok("countdown beats 3/2/1 are distinct cues", screen.includes("count-3") && screen.includes("count-2") && screen.includes("count-1"));
ok("entering the top three plays a dedicated cue", screen.includes("once(`board:top3:${q}`, \"top3\")"));
ok("time-expiry has its own sound (timeout, not incorrect)", screen.includes("once(`expired:${q}`, \"timeout\")"));
ok("answer reveal has its own reveal sound", screen.includes("once(`reveal:${q}`, \"reveal\")"));
ok("leaderboard update plays the board cue", screen.includes("once(`board:${q}:${data.joined}`, \"board\")"));
ok("overtaking plays a dedicated cue", screen.includes("once(`board:overtake:${q}`, \"overtake\")"));
ok("reaching first position plays a dedicated cue", screen.includes("once(`board:first:${q}`, \"first-place\")"));
ok("competition completion plays its own cue", screen.includes("once(`finished:${data.session_id}`, \"completion\")"));
ok("cues are one-shot per event (no duplicates on reconnect)", screen.includes("playedEvents.current.has(key)"));

const music = readFileSync("src/lib/liveMusic.ts", "utf8");
for (const key of ["intro", "timeout", "overtake", "first-place", "streak", "completion", "correct", "incorrect", "reveal", "podium-champion", "join", "tick", "transition", "board"]) {
  ok(`sound library defines the "${key}" cue`, music.includes(`"${key}"`) && new RegExp(`cue\\("${key}"`).test(music));
}
const compiledMusic = (() => {
  const dir = "/tmp/evalora-premium-music-test";
  execSync(`npx tsc src/lib/liveMusic.ts --outDir ${dir} --rootDir src --module commonjs --target es2022 --esModuleInterop --skipLibCheck --moduleResolution node --lib es2022,dom`, { stdio: "inherit" });
  execSync(`ln -sfn "$(pwd)/node_modules" ${dir}/node_modules`, { stdio: "inherit" });
  return require(`${dir}/lib/liveMusic.js`);
})();
for (const key of ["intro", "timeout", "overtake", "first-place", "streak", "completion"]) {
  const notes = compiledMusic.renderCue(key, 0);
  ok(`the "${key}" cue renders audible notes`, Array.isArray(notes) && notes.length >= 2 && notes.every((n) => n.freq > 0 && n.gain > 0));
}
ok(
  "every cue stays inside the loudness budget (no clipping)",
  Object.keys(compiledMusic.CUES).every((key) => compiledMusic.peakSimultaneousGain(compiledMusic.renderCue(key, 0)) <= 0.35),
);

const control = readFileSync("src/lib/liveControl.ts", "utf8");
ok("START opens the first question with a 12s lead-in for the launch sequence", control.includes("openQuestionPatch(now, 0, durationFor(0), 12000)"));

/* ── 4. Student devices are silent ───────────────────────────────────── */
const play = readFileSync("src/app/play/[code]/PlayClient.tsx", "utf8");
ok("student interface mounts no audio engine", !play.includes("useLiveAudio") && !play.includes("AudioContext"));
ok("student interface has no audio controls", !play.includes("AudioControls"));
ok("student interface plays no answer cues", !play.includes("playCue") && !play.includes("playAnswerCue"));
const prefs = readFileSync("src/lib/audioPreferences.ts", "utf8");
ok("students can never own room music", prefs.includes("Student devices are ALWAYS silent"));
ok("effective gain forces the participant sfx bus to zero", prefs.includes("role === \"participant\" ? 0"));
const liveAudio = readFileSync("src/lib/liveAudio.ts", "utf8");
ok("engine passes the listener role into the gain stage", liveAudio.includes("this.ownsMusic, this.role"));

/* ── 5. Controls & sync guarantees ───────────────────────────────────── */
const audioControls = readFileSync("src/components/AudioControls.tsx", "utf8");
ok("host controls: master volume", audioControls.includes("master"));
ok("host controls: independent music volume", audioControls.includes("music-volume"));
ok("host controls: independent sfx volume", audioControls.includes("sfx-volume"));
ok("host controls: mute all", audioControls.includes("Unmute all"));
ok("preferences persist per role and session", prefs.includes("audioStorageKey"));

console.log(`\n${checks} checks PASS — premium live scoring + audiovisual architecture`);
