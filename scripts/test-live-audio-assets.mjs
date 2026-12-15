#!/usr/bin/env node
/**
 * MISSION 8 — P2 professional audio assets.
 *
 * Asserts that the live competition plays REAL rendered assets (not just
 * renamed files): every composition in src/lib/liveMusic.ts is exported as a
 * professional MP3 under public/live-audio/ with consistent mastering, that
 * the engine loads them with a synth fallback, and that ownership stays
 * host/screen-only (students silent).
 */
import { execSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
let passed = 0;
const failures = [];
const ok = (cond, msg) => {
  if (cond) passed += 1;
  else failures.push(msg);
};

/* ── 1. Recompile the compositions and build the expected asset keys ─ */
const outDir = "/tmp/evalora-live-music-export";
mkdirSync(outDir, { recursive: true });
execSync(
  `npx tsc src/lib/liveMusic.ts --outDir ${outDir} --rootDir src --module commonjs --target es2022 --strict --esModuleInterop --skipLibCheck --moduleResolution node`,
  { stdio: "pipe" },
);
const require2 = createRequire(path.join(root, "package.json"));
const music = require2(path.join(outDir, "lib/liveMusic.js"));

const VARIANTS = ["evergreen", "focus", "celebration"];
const expectedTrackKeys = music.MUSIC_TRACKS.flatMap((t) => VARIANTS.map((v) => `track:${t.key}:${v}`));
const expectedCueKeys = Object.keys(music.CUES).map((k) => `cue:${k}`);
const expectedKeys = [...expectedTrackKeys, ...expectedCueKeys];

/* ── 2. Manifest integrity ─────────────────────────────────────────── */
const manifestPath = path.join(root, "public/live-audio/manifest.json");
ok(existsSync(manifestPath), "public/live-audio/manifest.json must exist");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
ok(manifest.files && typeof manifest.files === "object", "manifest must list files");
ok(/original/i.test(manifest.origin || "") && /no third-party/i.test(manifest.origin || ""),
  "manifest must declare original, third-party-free origin");

for (const key of expectedKeys) {
  ok(Boolean(manifest.files[key]), `manifest must cover ${key}`);
}
const extraKeys = Object.keys(manifest.files).filter((k) => !expectedKeys.includes(k));
ok(extraKeys.length === 0, `manifest must not contain unexpected keys (${extraKeys.join(", ")})`);

/* ── 3. Every file: real MP3, sane size, clean mastering ───────────── */
let totalBytes = 0;
for (const [key, info] of Object.entries(manifest.files)) {
  const file = path.join(root, "public/live-audio", info.file);
  ok(existsSync(file), `${key}: file ${info.file} must exist`);
  if (!existsSync(file)) continue;
  const size = statSync(file).size;
  totalBytes += size;
  ok(size > 0, `${key}: file must not be empty`);
  const head = readFileSync(file).subarray(0, 4);
  ok(head[0] === 0xff && (head[1] & 0xe0) === 0xe0, `${key}: must be a real MP3 (frame sync 0xFFEx)`);
  // 160 kbps stereo ≈ 20 000 B/s — duration and byte size must agree
  ok(size > info.duration_s * 14000 && size < info.duration_s * 32000,
    `${key}: byte size ${size} must match duration ${info.duration_s}s at ~160 kbps`);
  ok(info.clipped === false, `${key}: must be mastered without clipping`);
  ok(info.peak_dbfs <= -0.9 && info.peak_dbfs >= -6,
    `${key}: peak ${info.peak_dbfs} dBFS must sit at/below the -1 dB ceiling but not be nearly silent`);
  const isTrack = key.startsWith("track:");
  const band = isTrack ? [-20.5, -14.5] : [-17.5, -13.5];
  ok(info.rms_dbfs >= band[0] && info.rms_dbfs <= band[1],
    `${key}: RMS ${info.rms_dbfs} dBFS must fall in the loudness band [${band[0]}, ${band[1]}]`);
  ok(info.duration_s > 0.4 && info.duration_s < 40, `${key}: duration ${info.duration_s}s must be musical, not a stub`);
  if (isTrack) {
    ok(Math.abs(info.duration_s - info.block_seconds) < 0.05,
      `${key}: duration must equal the seamless loop block`);
    ok(info.loop_seconds >= 2 && info.loop_seconds <= 12,
      `${key}: per-loop length ${info.loop_seconds}s must match the composition's bar structure`);
    const ratio = info.block_seconds / info.loop_seconds;
    ok(ratio >= 3.9 && ratio <= 4.1, `${key}: block must contain 4 loop repetitions (ratio ${ratio.toFixed(2)})`);
  } else {
    ok(info.duration_s < 5, `${key}: cues must stay short (got ${info.duration_s}s)`);
  }
}

/* ── 4. Assets are rendered FROM the live compositions ─────────────── */
for (const spec of music.MUSIC_TRACKS) {
  const bar = (60 / spec.bpm) * spec.beatsPerBar;
  const loop = bar * spec.loopBars;
  for (const v of VARIANTS) {
    const info = manifest.files[`track:${spec.key}:${v}`];
    if (!info) continue;
    ok(Math.abs(info.loop_seconds - loop) < 0.06,
      `track ${spec.key}/${v}: loop length ${info.loop_seconds}s must equal liveMusic's ${loop.toFixed(3)}s`);
  }
}
for (const [key, spec] of Object.entries(music.CUES)) {
  const info = manifest.files[`cue:${key}`];
  const notes = spec.notes ?? spec;
  if (!info || !Array.isArray(notes) || notes.length === 0) continue;
  const lastNoteEnd = Math.max(...notes.map((n) => n.offset + n.duration));
  ok(info.duration_s >= lastNoteEnd - 0.05 && info.duration_s <= lastNoteEnd + 1.6,
    `cue ${key}: duration ${info.duration_s}s must cover its notes (${lastNoteEnd.toFixed(2)}s) plus reverb tail`);
}
// every cue the engine can fire is covered
for (const key of Object.keys(music.CUES)) {
  ok(Boolean(manifest.files[`cue:${key}`]), `cue ${key} must be exported`);
}

/* ── 5. Engine wiring: asset-first, synth fallback, host-only ──────── */
const assetsSrc = readFileSync(path.join(root, "src/lib/liveAudioAssets.ts"), "utf8");
ok(assetsSrc.includes("fetch("), "asset layer must fetch the manifest/files");
ok(assetsSrc.includes("decodeAudioData"), "asset layer must decode audio buffers");
ok(assetsSrc.includes("return null"), "asset layer must resolve to null (synth fallback) on any failure");

const engineSrc = readFileSync(path.join(root, "src/lib/liveAudio.ts"), "utf8");
ok(engineSrc.includes("trackAssetKey(") && engineSrc.includes("cueAssetKey("), "engine must key rendered assets");
ok(engineSrc.includes("peekAssetBuffer("), "engine cues must prefer the decoded rendered cue");
ok(engineSrc.includes("startAssetSection") && engineSrc.includes("startSynthSection"), "engine must decide asset vs synth per section");
ok(engineSrc.includes("assetSource"), "engine must track its rendered-loop source");
ok(engineSrc.includes("setTimeout(startSynthSection"), "engine must fall back to synth if the asset is not ready");
ok(engineSrc.includes("if (this.assetSource) return;"), "engine must not run the synth scheduler over a rendered loop");
ok(engineSrc.includes('this.role === "screen" || this.role === "host"'), "music ownership must stay screen/host");
const ownershipBody = engineSrc.slice(engineSrc.indexOf("private computeOwnership"), engineSrc.indexOf("private computeOwnership") + 600);
ok(ownershipBody.includes("return false;"), "participants must never own the soundtrack");

const hostSrc = readFileSync(path.join(root, "src/app/live/[liveId]/screen/PublicScreenClient.tsx"), "utf8");
ok(hostSrc.includes("useLiveAudio"), "host Live Screen must run the audio engine");
const playSrc = readFileSync(path.join(root, "src/app/play/[code]/PlayClient.tsx"), "utf8");
ok(!playSrc.includes("useLiveAudio") && !playSrc.includes("liveAudio"), "student Play client must not import the audio engine");
const examSrc = readFileSync(path.join(root, "src/app/take-exam/[attemptId]/TakeExamClient.tsx"), "utf8");
ok(!examSrc.includes("useLiveAudio") && !examSrc.includes("liveAudio"), "exam client must not import the audio engine");

/* ── 6. Inventory numbers for the report ───────────────────────────── */
const trackFiles = Object.entries(manifest.files).filter(([k]) => k.startsWith("track:"));
const cueFiles = Object.entries(manifest.files).filter(([k]) => k.startsWith("cue:"));
const durations = Object.values(manifest.files).map((f) => f.duration_s);
const rmsValues = Object.values(manifest.files).map((f) => f.rms_dbfs);
console.log(`inventory: ${trackFiles.length} track files (${music.MUSIC_TRACKS.length} tracks × ${VARIANTS.length} variants) + ${cueFiles.length} cue files`);
console.log(`durations: ${Math.min(...durations).toFixed(2)}s – ${Math.max(...durations).toFixed(2)}s; loudness band: ${Math.min(...rmsValues).toFixed(1)} – ${Math.max(...rmsValues).toFixed(1)} dBFS`);
console.log(`total asset payload: ${(totalBytes / 1e6).toFixed(1)} MB`);

const total = passed + failures.length;
for (const f of failures) console.error("✗ " + f);
console.log(`\nlive-audio-assets: ${passed}/${total} checks passed${failures.length ? ` (${failures.length} FAILED)` : ""}`);
process.exit(failures.length ? 1 : 0);
