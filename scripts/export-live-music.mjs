/**
 * Export the EVALORA live compositions (liveMusic.ts) as JSON note data for
 * the offline professional renderer (scripts/render_live_audio.py).
 *
 * liveMusic.ts stays the single source of truth for what is played — the
 * tests validate it, the browser synth falls back to it, and the offline
 * renderer consumes exactly the same rendered note events.
 *
 * Run: node scripts/export-live-music.mjs [output.json]
 */
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const outDir = "/tmp/evalora-live-music-export";
mkdirSync(outDir, { recursive: true });
execSync(
  `npx tsc src/lib/liveMusic.ts --outDir ${outDir} --rootDir src --module commonjs --target es2022 --strict --esModuleInterop --skipLibCheck --moduleResolution node`,
  { stdio: "inherit" },
);
const require = createRequire(import.meta.url);
const music = require(path.join(outDir, "lib/liveMusic.js"));

const tracks = music.MUSIC_TRACKS.map((spec) => ({
  key: spec.key,
  bpm: spec.bpm,
  beatsPerBar: spec.beatsPerBar,
  loopBars: spec.loopBars,
  drums: spec.drums,
  level: spec.level,
  events: music.renderLoop(spec, spec.loopBars),
}));

const cues = {};
for (const key of Object.keys(music.CUES)) {
  cues[key] = music.renderCue(key, 0);
}

const payload = {
  generator: "scripts/export-live-music.mjs",
  source: "src/lib/liveMusic.ts",
  tracks,
  cues,
};
const target = process.argv[2] || "/tmp/live-music-notes.json";
writeFileSync(target, JSON.stringify(payload));
const noteCount = tracks.reduce((n, t) => n + t.events.length, 0) + Object.values(cues).reduce((n, c) => n + c.length, 0);
console.log(`exported ${tracks.length} tracks (${noteCount - Object.values(cues).reduce((n, c) => n + c.length, 0)} notes) + ${Object.keys(cues).length} cues (${Object.values(cues).reduce((n, c) => n + c.length, 0)} notes) → ${target}`);
