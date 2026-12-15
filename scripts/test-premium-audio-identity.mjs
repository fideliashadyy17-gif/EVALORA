/**
 * Workstream B — premium audio identity integration test.
 *
 * Verifies the required sound categories A–I actually exist, are wired to
 * real events on the Live Screen, render as distinct, in-budget audio, and
 * that student devices stay completely silent.
 *
 * Run: node scripts/test-premium-audio-identity.mjs
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

let passed = 0;
const ok = (name, condition) => {
  if (!condition) throw new Error(`FAIL: ${name}`);
  passed += 1;
  console.log(`  ✓ ${name}`);
};

/* ── Compile the real sound library ──────────────────────────────────── */
const dir = "/tmp/evalora-audio-identity";
execSync(
  `npx tsc src/lib/liveMusic.ts --outDir ${dir} --rootDir src --module commonjs --target es2022 --esModuleInterop --skipLibCheck --moduleResolution node --lib es2022,dom`,
  { stdio: "inherit" },
);
execSync(`ln -sfn "$(pwd)/node_modules" ${dir}/node_modules`, { stdio: "inherit" });
const { createRequire } = await import("node:module");
const require = createRequire(import.meta.url);
const music = require(`${dir}/lib/liveMusic.js`);

const screen = readFileSync("src/app/live/[liveId]/screen/PublicScreenClient.tsx", "utf8");
const play = readFileSync("src/app/play/[code]/PlayClient.tsx", "utf8");
const liveAudio = readFileSync("src/lib/liveAudio.ts", "utf8");
const prefs = readFileSync("src/lib/audioPreferences.ts", "utf8");

/* ── 1. Asset inventory ──────────────────────────────────────────────── */
const REQUIRED_CUES = [
  "intro", "count-3", "count-2", "count-1", "go",
  "transition", "correct", "incorrect", "timeout", "reveal",
  "board", "overtake", "top3", "first-place", "streak",
  "podium-third", "podium-second", "podium-champion", "completion",
  "tick", "join", "lock",
];
ok("22 distinct cues are defined", Object.keys(music.CUES).length === 22);
ok("every required category cue exists", REQUIRED_CUES.every((key) => Boolean(music.CUES[key])));
ok(
  "every cue renders audible notes",
  REQUIRED_CUES.every((key) => {
    const notes = music.renderCue(key, 0);
    return notes.length >= 2 && notes.every((n) => n.freq > 0 && n.gain > 0 && n.duration > 0);
  }),
);

const fingerprints = REQUIRED_CUES.map(
  (key) => key + ":" + music.renderCue(key, 0).map((n) => `${Math.round(n.freq)}@${n.offset.toFixed(2)}x${n.wave}`).join(","),
);
ok("every cue has a unique sonic fingerprint (no duplicates)", new Set(fingerprints).size === fingerprints.length);

ok(
  "every cue stays inside the loudness budget (no clipping)",
  REQUIRED_CUES.every((key) => music.peakSimultaneousGain(music.renderCue(key, 0)) <= 0.35),
);

/* ── 2. A. Lobby atmosphere ──────────────────────────────────────────── */
const lobby = music.musicTrack("lobby");
ok("lobby track exists with an energetic tempo", lobby.bpm >= 110 && lobby.bpm <= 132);
ok("lobby uses a danceable four-on-floor foundation", lobby.drums === "four-on-floor");
ok("lobby plays while the room waits", music.trackForPhase("waiting", { status: "lobby" }) === "lobby");
ok("lobby arrivals play a join blip", screen.includes("once(`join:${data.joined}`, \"join\")"));
ok("lobby music runs from the Live Screen soundtrack", screen.includes("trackForPhase(data.phase"));

/* ── 3. B. Competition introduction ──────────────────────────────────── */
const intro = music.renderCue("intro", 0);
ok("intro fanfare is a multi-note launch call", intro.length >= 7);
ok(
  "intro fanfare sustains a landing chord",
  intro.filter((n) => n.duration >= 0.5).length >= 3,
);
ok("intro fanfare fires once per session", screen.includes("once(`intro:${data.session_id}`, \"intro\")"));
ok("EVALORA branding gates the launch sequence", screen.includes("const branding = startsIn > 4"));

/* ── 4. C. Countdown 3 → 2 → 1 → GO ──────────────────────────────────── */
const baseOf = (key) => Math.min(...music.renderCue(key, 0).map((n) => n.freq));
ok("count-3 is the lowest beat", baseOf("count-3") < baseOf("count-2"));
ok("count-2 rises above count-3", baseOf("count-2") < baseOf("count-1"));
ok("count-1 is the highest beat", baseOf("count-1") > baseOf("count-2"));
const go = music.renderCue("go", 0);
ok("GO has a sub-bass impact", go.some((n) => n.freq < 150 && n.duration >= 0.3));
ok("GO is among the most forceful cues", music.peakSimultaneousGain(go) >= 0.28);
ok(
  "countdown beats are wired distinctly (3/2/1/GO)",
  screen.includes('startsIn === 3 ? "count-3" : startsIn === 2 ? "count-2" : "count-1"') &&
    screen.includes("once(`go:${data.session_id}`, \"go\")"),
);
ok("the old generic GO (transition) is gone", !screen.includes("once(`go:${data.session_id}`, \"transition\")"));

/* ── 5. D. Question atmosphere ───────────────────────────────────────── */
const question = music.musicTrack("question");
ok("question suspense track exists", question.bpm >= 118 && question.bpm <= 140);
ok("question track plays during answering", music.trackForPhase("question", { status: "live" }) === "question");
ok(
  "final five seconds escalate to the countdown track",
  music.trackForPhase("question", { status: "live", remaining: 4 }) === "countdown",
);
ok("question open plays the transition cue", screen.includes("once(`question:${q}`, \"transition\")"));
ok(
  "question music stops into the leaderboard progression",
  music.trackForPhase("answer_reveal", { status: "live" }) === "leaderboard",
);

/* ── 6. E. Answer feedback: correct / incorrect / timeout ────────────── */
ok("correct cue is a rich reward (5+ notes)", music.renderCue("correct", 0).length >= 5);
ok("incorrect cue never uses a square wave", music.renderCue("incorrect", 0).every((n) => n.wave !== "square"));
ok(
  "timeout is sonically distinct from incorrect",
  JSON.stringify(music.renderCue("timeout", 0).map((n) => Math.round(n.freq))) !==
    JSON.stringify(music.renderCue("incorrect", 0).map((n) => Math.round(n.freq))),
);
ok(
  "reveal outcome uses the factual room counts",
  screen.includes("data.answered_current === 0 ? \"timeout\" : data.correct_current === 0 ? \"incorrect\" : \"correct\""),
);
ok("reveal outcome cannot double-fire (reserved key)", screen.includes("playedEvents.current.add(outcomeKey)"));
ok("reveal outcome respects the current phase (no stale playback)", screen.includes("dataRef.current?.phase === \"answer_reveal\""));
ok("expiry plays timeout, never incorrect", screen.includes("once(`expired:${q}`, \"timeout\")"));

/* ── 7. F. Answer reveal ─────────────────────────────────────────────── */
const reveal = music.renderCue("reveal", 0);
ok("reveal cue is an anticipation roll landing on a chord", reveal.length >= 16 && reveal.some((n) => n.duration >= 0.4));
ok("reveal fires once per question", screen.includes("once(`reveal:${q}`, \"reveal\")"));

/* ── 8. G. Leaderboard effects ───────────────────────────────────────── */
ok("leaderboard update plays the board cue", screen.includes("once(`board:${q}:${data.joined}`, \"board\")"));
ok("overtaking has a dedicated cue", screen.includes("once(`board:overtake:${q}`, \"overtake\")"));
ok("entering the top three has a dedicated cue", screen.includes("once(`board:top3:${q}`, \"top3\")"));
ok("first position has a dedicated cue", screen.includes("once(`board:first:${q}`, \"first-place\")"));
ok(
  "celebration precedence: first > streak > top3 > overtake",
  screen.indexOf("board:first:") < screen.indexOf("board:streak:") &&
    screen.indexOf("board:streak:") < screen.indexOf("board:top3:") &&
    screen.indexOf("board:top3:") < screen.indexOf("board:overtake:"),
);
ok("overtake and first-place sound different", music.peakSimultaneousGain(music.renderCue("overtake", 0)) < music.peakSimultaneousGain(music.renderCue("first-place", 0)));

/* ── 9. H. Streak achievements ───────────────────────────────────────── */
const streak = music.renderCue("streak", 0);
ok("streak cue is a fast rising celebration", streak.length >= 8 && Math.max(...streak.map((n) => n.freq)) > Math.min(...streak.map((n) => n.freq)));
ok("streak fires from real streak data", screen.includes("once(`board:streak:${q}`, \"streak\")"));
ok("streak threshold is a real 3-run", screen.includes("(row.streak ?? 0) >= 3"));
const screenRoute = readFileSync("src/app/api/live/screen/route.ts", "utf8");
ok("streak data is computed server-side from stored answers", screenRoute.includes("latestStreak(") && screenRoute.includes('"participant_id, quiz_question_id, is_correct"'));

/* ── 10. I. Final celebration ────────────────────────────────────────── */
ok("third place has its own ceremony cue", screen.includes("once(\"reveal:third\", \"podium-third\")"));
ok("second place has its own ceremony cue", screen.includes("once(\"reveal:second\", \"podium-second\")"));
ok("champion has the biggest fanfare", music.renderCue("podium-champion", 0).length >= 6);
ok("completion has its own resolution cue", screen.includes("once(`finished:${data.session_id}`, \"completion\")"));
ok("three podium cues sound different", new Set([music.renderCue("podium-third", 0), music.renderCue("podium-second", 0), music.renderCue("podium-champion", 0)].map((n) => n.map((x) => Math.round(x.freq)).join(","))).size === 3);

/* ── 11. Music quality & transitions ─────────────────────────────────── */
for (const key of ["lobby", "question", "countdown", "leaderboard", "podium", "champion"]) {
  const track = music.musicTrack(key);
  ok(`${key} track carries a full arrangement (chords + lead + bass)`, track.chords.length > 0 && track.lead.length > 0 && track.bass.length > 0);
}
ok("countdown track accelerates past the question track", music.musicTrack("countdown").bpm > question.bpm);
ok("champion celebration is the most energetic track", music.musicTrack("champion").bpm >= 112);
const renderedBar = music.renderBar(music.musicTrack("lobby"), 0, 0);
ok(
  "bars now layer sub-bass, unison lead, plucks and ghost hats",
  renderedBar.some((n) => n.role === "bass" && n.wave === "sine") &&
    renderedBar.filter((n) => n.role === "lead").length >= 12 &&
    renderedBar.some((n) => n.role === "chord" && n.duration < 0.2) &&
    renderedBar.filter((n) => n.role === "percussion").length >= 20,
);
ok("engine keeps a compressor on the master bus", liveAudio.includes("createDynamicsCompressor"));
ok("music and SFX ride separate buses", liveAudio.includes("musicBus") && liveAudio.includes("sfxBus"));

/* ── 12. Strict audio ownership: students stay silent ────────────────── */
ok("student page has no audio engine", !play.includes("useLiveAudio") && !play.includes("playCue") && !play.includes("AudioControls"));
ok("participants never own the soundtrack", prefs.includes("defaultOwnsMusic") && prefs.includes("return false"));
ok("participant gain zeroes SFX in every role path", prefs.includes('role === "participant" ? 0'));

console.log(`\n${passed} checks PASS — premium audio identity`);
