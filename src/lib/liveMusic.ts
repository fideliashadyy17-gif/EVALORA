/**
 * EVALORA live music — original compositions.
 *
 * Every note in this file is composed for EVALORA. There are no third-party
 * recordings, samples or sound-alikes: the tracks are described as note data
 * (MIDI numbers, rhythms, chord progressions) and synthesised in the browser by
 * `liveAudio.ts`. Nothing is downloaded, and nothing resembles another quiz
 * platform's audio.
 *
 * The engine loops four-bar progressions: because each progression returns to
 * its starting harmony, the loop point is musical rather than a hard restart.
 */

export type MusicTrackKey = "lobby" | "question" | "countdown" | "leaderboard" | "podium" | "champion";

export type CueKey =
  | "transition"
  | "correct"
  | "incorrect"
  | "tick"
  | "join"
  | "lock"
  | "reveal"
  | "podium-third"
  | "podium-second"
  | "podium-champion"
  | "board"
  | "intro"
  | "timeout"
  | "overtake"
  | "first-place"
  | "streak"
  | "completion"
  /* Premium identity: distinct launch beats, GO impact, top-three entry. */
  | "count-3"
  | "count-2"
  | "count-1"
  | "go"
  | "top3";

export type NoteRole = "bass" | "chord" | "lead" | "percussion";

export interface NoteEvent {
  /** Seconds from the start of the rendered bar. */
  offset: number;
  /** Frequency in Hz. */
  freq: number;
  /** Seconds the oscillator is held. */
  duration: number;
  /** Per-note peak gain (already scaled for headroom). */
  gain: number;
  wave: OscillatorType;
  role: NoteRole;
}

export interface MusicSpec {
  key: MusicTrackKey;
  bpm: number;
  beatsPerBar: number;
  /** Distinct bars before the progression repeats. */
  loopBars: number;
  /** Chord voicing per bar (MIDI numbers). */
  chords: number[][];
  /** Eight eighth-notes per bar; null is a rest. Absent entries rest. */
  lead: (number | null)[][];
  /**
   * Eight eighth-notes per bar of bass movement, as semitones above the chord
   * root one octave down. `null` is a rest.
   */
  bass: (number | null)[][];
  drums: "four-on-floor" | "backbeat" | "none";
  /** Overall track level, 0..1 of the music bus. */
  level: number;
}

/** MIDI number → frequency, A4 (69) = 440 Hz. */
export function midiToFreq(note: number): number {
  return 440 * 2 ** ((note - 69) / 12);
}

const rest = (count: number) => Array.from({ length: count }, () => null as number | null);

const LOBBY_BASS: (number | null)[][] = [
  [0, null, 7, null, 0, 12, 7, null],
  [0, null, 7, null, 0, 12, 7, null],
  [0, null, 7, null, 12, 7, 0, 7],
  [0, null, 7, null, 12, 7, 0, 7],
];

const LOBBY_LEAD: (number | null)[][] = [
  [72, 74, 76, 79, 76, 74, 72, 67],
  [69, 72, 76, 79, 81, 79, 76, 72],
  [72, 74, 77, 81, 77, 74, 72, 69],
  [71, 74, 79, 83, 79, 74, 71, 67],
];

const QUESTION_LEAD: (number | null)[][] = [
  [69, 72, 76, 72, 79, 76, 72, 69],
  [65, 69, 72, 69, 77, 72, 69, 65],
  [67, 72, 76, 72, 79, 76, 72, 67],
  [67, 71, 74, 79, 74, 71, 67, 62],
];

const QUESTION_BASS: (number | null)[][] = [
  [0, 0, null, 7, 0, 0, 12, 7],
  [0, 0, null, 7, 0, 0, 12, 7],
  [0, 0, null, 7, 0, 12, 7, 0],
  [0, 0, null, 7, 0, 12, 7, 0],
];

/** All live tracks. Order is stable for tests and for the phase mapping. */
export const MUSIC_TRACKS: MusicSpec[] = [
  {
    key: "lobby",
    bpm: 118,
    beatsPerBar: 4,
    loopBars: 4,
    // C major: I – vi – IV – V, upbeat welcome loop.
    chords: [
      [60, 64, 67],
      [57, 60, 64],
      [53, 57, 60],
      [55, 59, 62],
    ],
    lead: LOBBY_LEAD,
    bass: LOBBY_BASS,
    drums: "four-on-floor",
    level: 0.9,
  },
  {
    key: "question",
    bpm: 128,
    beatsPerBar: 4,
    loopBars: 4,
    // A minor: i – VI – III – VII, steady driving concentration loop.
    chords: [
      [57, 60, 64],
      [53, 57, 60],
      [48, 52, 55],
      [55, 59, 62],
    ],
    lead: QUESTION_LEAD,
    bass: QUESTION_BASS,
    drums: "backbeat",
    level: 0.85,
  },
  {
    key: "countdown",
    bpm: 146,
    beatsPerBar: 4,
    loopBars: 2,
    // Same tonic, lifted energy for the final seconds: rising semitone line.
    chords: [
      [57, 60, 64],
      [59, 62, 66],
    ],
    lead: [
      [81, 83, 84, 86, 88, 86, 84, 83],
      [84, 86, 88, 91, 93, 91, 88, 86],
    ],
    bass: [
      [0, 0, 12, 0, 7, 7, 12, 7],
      [0, 0, 12, 0, 7, 7, 12, 12],
    ],
    drums: "four-on-floor",
    level: 0.9,
  },
  {
    key: "leaderboard",
    bpm: 124,
    beatsPerBar: 4,
    loopBars: 4,
    // F major lift: IV – V – vi – I, competitive but friendly.
    chords: [
      [53, 57, 60],
      [55, 59, 62],
      [57, 60, 64],
      [48, 52, 55],
    ],
    lead: [
      [72, 76, 77, 81, 77, 76, 72, 69],
      [71, 74, 79, 83, 79, 74, 71, 67],
      [72, 76, 79, 84, 79, 76, 72, 69],
      [72, 76, 79, 84, 88, 84, 79, 76],
    ],
    bass: [
      [0, null, 7, null, 0, 12, 7, null],
      [0, null, 7, null, 0, 12, 7, null],
      [0, null, 7, null, 0, 12, 7, null],
      [0, null, 7, null, 12, 7, 0, 7],
    ],
    drums: "four-on-floor",
    level: 0.9,
  },
  {
    key: "podium",
    bpm: 112,
    beatsPerBar: 4,
    loopBars: 4,
    // Ceremony progression: C – G – Am – F, stately and bright.
    chords: [
      [60, 64, 67],
      [55, 59, 62],
      [57, 60, 64],
      [53, 57, 60],
    ],
    lead: [
      [72, 76, 79, 84, 79, 76, 72, 76],
      [74, 79, 83, 86, 83, 79, 74, 71],
      [72, 76, 81, 84, 81, 76, 72, 69],
      [72, 77, 81, 84, 81, 77, 72, 67],
    ],
    bass: [
      [0, null, null, 7, null, 12, null, 7],
      [0, null, null, 7, null, 12, null, 7],
      [0, null, null, 7, null, 12, null, 7],
      [0, null, 12, null, 7, null, 0, null],
    ],
    drums: "backbeat",
    level: 0.88,
  },
  {
    key: "champion",
    bpm: 116,
    beatsPerBar: 4,
    loopBars: 4,
    // Celebration: F – C – G – Am with a high, singable fanfare line.
    chords: [
      [53, 57, 60],
      [48, 52, 55],
      [55, 59, 62],
      [57, 60, 64],
    ],
    lead: [
      [77, 81, 84, 89, 84, 81, 77, 81],
      [79, 84, 88, 91, 88, 84, 79, 76],
      [79, 83, 86, 91, 86, 83, 79, 74],
      [81, 84, 88, 93, 88, 84, 81, 76],
    ],
    bass: [
      [0, 0, 7, 0, 12, 12, 7, 0],
      [0, 0, 7, 0, 12, 12, 7, 0],
      [0, 0, 7, 0, 12, 12, 7, 0],
      [0, 0, 7, 0, 12, 7, 0, 12],
    ],
    drums: "four-on-floor",
    level: 0.9,
  },
];

export function musicTrack(key: MusicTrackKey): MusicSpec {
  const found = MUSIC_TRACKS.find((track) => track.key === key);
  if (!found) throw new Error(`Unknown music track: ${key}`);
  return found;
}

/**
 * Which original track belongs to a live phase. `null` means silence: the
 * paused room and the formal, completed states never carry music.
 */
export function trackForPhase(phase: string, options: { status?: string; stage?: string; remaining?: number | null } = {}): MusicTrackKey | null {
  if (options.status === "paused") return null;
  const stage = options.stage ?? "idle";
  if (["suspense", "third", "second"].includes(stage)) return "podium";
  if (stage === "champion") return "champion";
  if (stage === "board") return "leaderboard";
  if (stage === "finished") return "lobby";
  switch (phase) {
    case "waiting":
      return "lobby";
    case "countdown":
      return "countdown";
    case "question":
      // The final seconds move to the high-energy countdown track; once time is
      // up the room resolves into the bright leaderboard progression.
      return options.remaining !== null && options.remaining !== undefined && options.remaining > 0 && options.remaining <= 5
        ? "countdown"
        : "question";
    case "time_expired":
      return "leaderboard";
    case "answer_reveal":
      return "leaderboard";
    case "leaderboard":
      return "leaderboard";
    case "podium":
      return "podium";
    case "completed":
      return null;
    default:
      return null;
  }
}

/**
 * Renders one bar of a track as timed note events. `barStart` is the absolute
 * time (seconds on the AudioContext clock) of the first beat, so the caller can
 * schedule ahead of the playhead for a seamless loop.
 */
export function renderBar(spec: MusicSpec, barIndex: number, barStart = 0): NoteEvent[] {
  const step = 60 / spec.bpm / 2;
  const bar = ((barIndex % spec.loopBars) + spec.loopBars) % spec.loopBars;
  const events: NoteEvent[] = [];

  // Harmony: two sustained pads per bar (beats 1 and 3), quiet and warm.
  const chord = spec.chords[bar] ?? spec.chords[0];
  for (const beat of [0, 4]) {
    for (const note of chord) {
      events.push({
        offset: barStart + beat * step,
        freq: midiToFreq(note),
        duration: step * 3.4,
        gain: 0.026 * spec.level,
        wave: "triangle",
        role: "chord",
      });
    }
  }
  // Offbeat chord plucks on the "and" of beats 2 and 4: the danceable
  // comping layer that keeps a game-show bed moving without extra notes in
  // the melody. Staccato, quiet, always inside the headroom budget.
  if (spec.drums !== "none") {
    for (const offbeat of [2, 6]) {
      for (const note of chord) {
        events.push({
          offset: barStart + offbeat * step + step * 0.5,
          freq: midiToFreq(note + 12),
          duration: step * 0.42,
          gain: 0.028 * spec.level,
          wave: "triangle",
          role: "chord",
        });
      }
    }
  }

  // Bass: eighth-note groove under the harmony, doubled with a quiet sine
  // sub an octave down for the controlled low end a big room needs.
  const bassLine = spec.bass[bar] ?? rest(8);
  const root = (chord[0] ?? 48) - 24;
  bassLine.slice(0, 8).forEach((semitones, index) => {
    if (semitones === null || semitones === undefined) return;
    const freq = midiToFreq(root + semitones);
    events.push({
      offset: barStart + index * step,
      freq,
      duration: step * 0.85,
      gain: 0.07 * spec.level,
      wave: "sawtooth",
      role: "bass",
    });
    // Sub layer only when it stays in the audible, room-friendly range.
    if (freq / 2 >= 30) {
      events.push({
        offset: barStart + index * step,
        freq: freq / 2,
        duration: step * 0.8,
        gain: 0.045 * spec.level,
        wave: "sine",
        role: "bass",
      });
    }
  });

  // Lead: the melody on eighths, doubled with a slightly detuned unison
  // voice so the tune reads as a produced instrument, not a single beeper.
  const lead = spec.lead[bar] ?? rest(8);
  lead.slice(0, 8).forEach((note, index) => {
    if (note === null || note === undefined) return;
    const accent = index % 4 === 0 ? 1 : index % 2 === 0 ? 0.86 : 0.74;
    const duration = step * (index % 4 === 0 ? 0.95 : 0.7);
    const gain = 0.062 * accent * spec.level;
    const freq = midiToFreq(note);
    events.push({
      offset: barStart + index * step,
      freq,
      duration,
      gain,
      wave: "square",
      role: "lead",
    });
    events.push({
      offset: barStart + index * step,
      freq: freq * 2 ** (7 / 1200),
      duration,
      gain: gain * 0.45,
      wave: "sawtooth",
      role: "lead",
    });
  });

  // Percussion: a steady foundation, never the main event — now layered like
  // a produced kit (body + clap + two-tier hats) instead of single beeps.
  if (spec.drums !== "none") {
    const kickSteps = spec.drums === "four-on-floor" ? [0, 2, 4, 6] : [0, 3, 4, 6];
    for (const index of kickSteps) {
      events.push({
        offset: barStart + index * step,
        freq: 62,
        duration: 0.13,
        gain: 0.15 * spec.level,
        wave: "sine",
        role: "percussion",
      });
      // Sub tail under the kick for a felt, not just heard, pulse.
      events.push({
        offset: barStart + index * step,
        freq: 46,
        duration: 0.1,
        gain: 0.05 * spec.level,
        wave: "sine",
        role: "percussion",
      });
    }
    const backbeats = spec.drums === "backbeat" ? [2, 6] : [2, 6];
    for (const index of backbeats) {
      events.push({
        offset: barStart + index * step,
        freq: 260,
        duration: 0.07,
        gain: 0.06 * spec.level,
        wave: "triangle",
        role: "percussion",
      });
      // Clap layer on the backbeat: the snare/clap stack of a game-show kit.
      events.push({
        offset: barStart + index * step + 0.008,
        freq: 430,
        duration: 0.055,
        gain: 0.05 * spec.level,
        wave: "triangle",
        role: "percussion",
      });
      events.push({
        offset: barStart + index * step + 0.02,
        freq: 560,
        duration: 0.04,
        gain: 0.035 * spec.level,
        wave: "square",
        role: "percussion",
      });
    }
    for (let index = 0; index < 8; index += 1) {
      events.push({
        offset: barStart + index * step,
        freq: 6400,
        duration: 0.035,
        gain: (index % 2 === 0 ? 0.022 : 0.014) * spec.level,
        wave: "square",
        role: "percussion",
      });
      // Sixteenth-note ghost hats between the eighths: the "shaker" layer
      // that makes the bed feel performed rather than looped.
      events.push({
        offset: barStart + index * step + step * 0.5,
        freq: 7600,
        duration: 0.032,
        gain: (index % 2 === 0 ? 0.01 : 0.014) * spec.level,
        wave: "square",
        role: "percussion",
      });
    }
  }

  return events.sort((a, b) => a.offset - b.offset);
}

/** Renders `bars` consecutive bars from bar 0 of the loop, for the engine. */
export function renderLoop(spec: MusicSpec, bars: number): NoteEvent[] {
  const events: NoteEvent[] = [];
  const barLength = (60 / spec.bpm) * spec.beatsPerBar;
  for (let index = 0; index < bars; index += 1) {
    events.push(...renderBar(spec, index, index * barLength));
  }
  return events;
}

/* ── Musical cues (short, melodic, never horror-style) ──────────────────── */

export interface CueSpec {
  key: CueKey;
  notes: { offset: number; freq: number; duration: number; gain: number; wave: OscillatorType }[];
}

const cue = (key: CueKey, notes: CueSpec["notes"]): CueSpec => ({ key, notes });

const CUE_LIST: CueSpec[] = [
  // ── Launch & question flow ─────────────────────────────────────────────
  // Question open: a four-note ascending motif with a sustained landing —
  // announces the question without stealing attention from reading it.
  cue("transition", [
    { offset: 0, freq: midiToFreq(72), duration: 0.12, gain: 0.07, wave: "square" },
    { offset: 0.09, freq: midiToFreq(76), duration: 0.12, gain: 0.07, wave: "square" },
    { offset: 0.18, freq: midiToFreq(79), duration: 0.14, gain: 0.075, wave: "triangle" },
    { offset: 0.28, freq: midiToFreq(84), duration: 0.36, gain: 0.08, wave: "triangle" },
    { offset: 0.28, freq: midiToFreq(88), duration: 0.36, gain: 0.055, wave: "triangle" },
  ]),
  // Distinct countdown beats — 3, 2, 1 each rise in pitch and brightness so
  // the ears confirm what the eyes read, without any generic metronome tick.
  cue("count-3", [
    { offset: 0, freq: midiToFreq(55), duration: 0.17, gain: 0.09, wave: "sine" },
    { offset: 0, freq: midiToFreq(67), duration: 0.13, gain: 0.065, wave: "triangle" },
    { offset: 0.02, freq: midiToFreq(79), duration: 0.1, gain: 0.04, wave: "triangle" },
  ]),
  cue("count-2", [
    { offset: 0, freq: midiToFreq(57), duration: 0.17, gain: 0.09, wave: "sine" },
    { offset: 0, freq: midiToFreq(69), duration: 0.13, gain: 0.065, wave: "triangle" },
    { offset: 0.02, freq: midiToFreq(81), duration: 0.1, gain: 0.04, wave: "triangle" },
  ]),
  cue("count-1", [
    { offset: 0, freq: midiToFreq(59), duration: 0.17, gain: 0.09, wave: "sine" },
    { offset: 0, freq: midiToFreq(71), duration: 0.13, gain: 0.07, wave: "triangle" },
    { offset: 0.02, freq: midiToFreq(83), duration: 0.11, gain: 0.045, wave: "square" },
  ]),
  // GO: sub impact + major stack burst + rising tail. The loudest one-shot
  // in the library, still inside the headroom budget by design.
  cue("go", [
    { offset: 0, freq: midiToFreq(36), duration: 0.4, gain: 0.08, wave: "sine" },
    { offset: 0.05, freq: midiToFreq(60), duration: 0.22, gain: 0.06, wave: "square" },
    { offset: 0.05, freq: midiToFreq(64), duration: 0.22, gain: 0.055, wave: "square" },
    { offset: 0.05, freq: midiToFreq(67), duration: 0.5, gain: 0.06, wave: "triangle" },
    { offset: 0.16, freq: midiToFreq(72), duration: 0.55, gain: 0.06, wave: "triangle" },
    { offset: 0.3, freq: midiToFreq(76), duration: 0.6, gain: 0.05, wave: "triangle" },
    { offset: 0.3, freq: midiToFreq(79), duration: 0.6, gain: 0.045, wave: "triangle" },
  ]),
  // Launch fanfare: five-note call landing on a sustained major stack with
  // an octave shimmer — the official competition identity.
  cue("intro", [
    { offset: 0, freq: midiToFreq(67), duration: 0.16, gain: 0.075, wave: "square" },
    { offset: 0.15, freq: midiToFreq(72), duration: 0.16, gain: 0.075, wave: "square" },
    { offset: 0.3, freq: midiToFreq(76), duration: 0.16, gain: 0.08, wave: "square" },
    { offset: 0.45, freq: midiToFreq(79), duration: 0.2, gain: 0.08, wave: "triangle" },
    { offset: 0.64, freq: midiToFreq(84), duration: 0.85, gain: 0.075, wave: "square" },
    { offset: 0.64, freq: midiToFreq(79), duration: 0.85, gain: 0.06, wave: "triangle" },
    { offset: 0.64, freq: midiToFreq(76), duration: 0.85, gain: 0.055, wave: "triangle" },
    { offset: 0.64, freq: midiToFreq(88), duration: 0.7, gain: 0.05, wave: "triangle" },
    { offset: 0.9, freq: midiToFreq(96), duration: 0.55, gain: 0.04, wave: "triangle" },
  ]),
  // Friendly lobby join blip: bright, welcoming, three notes.
  cue("join", [
    { offset: 0, freq: midiToFreq(76), duration: 0.1, gain: 0.06, wave: "triangle" },
    { offset: 0.09, freq: midiToFreq(83), duration: 0.13, gain: 0.06, wave: "triangle" },
    { offset: 0.18, freq: midiToFreq(88), duration: 0.24, gain: 0.065, wave: "sine" },
  ]),
  // Answer lock: a low, reassuring close — conclusive, never alarming.
  cue("lock", [
    { offset: 0, freq: midiToFreq(50), duration: 0.18, gain: 0.08, wave: "sine" },
    { offset: 0.1, freq: midiToFreq(43), duration: 0.3, gain: 0.07, wave: "sine" },
    { offset: 0.1, freq: midiToFreq(62), duration: 0.22, gain: 0.04, wave: "triangle" },
  ]),

  // ── Answer feedback ────────────────────────────────────────────────────
  // Correct: a five-note rising arpeggio landing on a bright stacked chord —
  // rewarding, produced, clearly not the same sound as anything else.
  cue("correct", [
    { offset: 0, freq: midiToFreq(79), duration: 0.12, gain: 0.075, wave: "triangle" },
    { offset: 0.09, freq: midiToFreq(84), duration: 0.12, gain: 0.075, wave: "triangle" },
    { offset: 0.18, freq: midiToFreq(88), duration: 0.14, gain: 0.08, wave: "square" },
    { offset: 0.27, freq: midiToFreq(91), duration: 0.2, gain: 0.08, wave: "triangle" },
    { offset: 0.36, freq: midiToFreq(96), duration: 0.2, gain: 0.075, wave: "triangle" },
    { offset: 0.44, freq: midiToFreq(99), duration: 0.4, gain: 0.06, wave: "sine" },
    { offset: 0.44, freq: midiToFreq(103), duration: 0.4, gain: 0.05, wave: "triangle" },
  ]),
  // Incorrect: warm falling third on sine/triangle only — honest, kind, and
  // never a square wave (tests enforce it), never a horror sting.
  cue("incorrect", [
    { offset: 0, freq: midiToFreq(67), duration: 0.26, gain: 0.07, wave: "sine" },
    { offset: 0.18, freq: midiToFreq(64), duration: 0.44, gain: 0.065, wave: "sine" },
    { offset: 0.18, freq: midiToFreq(55), duration: 0.4, gain: 0.04, wave: "triangle" },
  ]),
  // No answer / timeout: a single low pulse with a metallic ping on top —
  // neutral and conclusive, deliberately unlike the incorrect falling third.
  cue("timeout", [
    { offset: 0, freq: midiToFreq(52), duration: 0.3, gain: 0.08, wave: "sine" },
    { offset: 0.2, freq: midiToFreq(45), duration: 0.5, gain: 0.07, wave: "sine" },
    { offset: 0.2, freq: midiToFreq(71), duration: 0.34, gain: 0.045, wave: "triangle" },
    { offset: 0.44, freq: midiToFreq(74), duration: 0.3, gain: 0.035, wave: "triangle" },
  ]),
  // Final-seconds / countdown tick: a clean bell-body tick, not a beep.
  cue("tick", [
    { offset: 0, freq: midiToFreq(96), duration: 0.07, gain: 0.055, wave: "sine" },
    { offset: 0, freq: midiToFreq(103), duration: 0.05, gain: 0.03, wave: "triangle" },
  ]),

  // ── Reveal & leaderboard ───────────────────────────────────────────────
  // Reveal: a rising anticipation roll that LANDS on a resolved chord —
  // tension, then arrival, exactly when the answer appears.
  cue("reveal", [
    ...Array.from({ length: 16 }, (_, index) => ({
      offset: index * 0.07,
      freq: midiToFreq(64 + (index % 4) + Math.floor(index / 4)),
      duration: 0.06,
      gain: 0.028 + index * 0.003,
      wave: (index % 3 === 0 ? "square" : "triangle") as OscillatorType,
    })),
    { offset: 1.16, freq: midiToFreq(79), duration: 0.5, gain: 0.08, wave: "triangle" },
    { offset: 1.16, freq: midiToFreq(84), duration: 0.5, gain: 0.065, wave: "square" },
    { offset: 1.16, freq: midiToFreq(88), duration: 0.5, gain: 0.055, wave: "triangle" },
  ]),
  // Leaderboard update: a confident four-note fanfare stab with a stacked
  // landing — the board has changed, in a good way.
  cue("board", [
    { offset: 0, freq: midiToFreq(72), duration: 0.11, gain: 0.07, wave: "square" },
    { offset: 0.09, freq: midiToFreq(79), duration: 0.11, gain: 0.07, wave: "square" },
    { offset: 0.18, freq: midiToFreq(84), duration: 0.13, gain: 0.075, wave: "triangle" },
    { offset: 0.3, freq: midiToFreq(86), duration: 0.38, gain: 0.075, wave: "triangle" },
    { offset: 0.3, freq: midiToFreq(79), duration: 0.38, gain: 0.05, wave: "sine" },
  ]),
  // Overtaking: a three-step upward swoosh that keeps climbing — motion and
  // momentum, clearly shorter and lighter than a first-place celebration.
  cue("overtake", [
    { offset: 0, freq: midiToFreq(74), duration: 0.09, gain: 0.065, wave: "triangle" },
    { offset: 0.07, freq: midiToFreq(79), duration: 0.09, gain: 0.07, wave: "triangle" },
    { offset: 0.14, freq: midiToFreq(86), duration: 0.2, gain: 0.075, wave: "square" },
    { offset: 0.24, freq: midiToFreq(91), duration: 0.26, gain: 0.05, wave: "triangle" },
  ]),
  // Entering the top three: three rising stabs resolving into a bright
  // chord — its own identity, clearly between overtake and first place.
  cue("top3", [
    { offset: 0, freq: midiToFreq(72), duration: 0.11, gain: 0.075, wave: "square" },
    { offset: 0.1, freq: midiToFreq(76), duration: 0.11, gain: 0.075, wave: "square" },
    { offset: 0.2, freq: midiToFreq(79), duration: 0.14, gain: 0.08, wave: "square" },
    { offset: 0.32, freq: midiToFreq(84), duration: 0.42, gain: 0.075, wave: "triangle" },
    { offset: 0.32, freq: midiToFreq(88), duration: 0.42, gain: 0.06, wave: "triangle" },
    { offset: 0.32, freq: midiToFreq(91), duration: 0.46, gain: 0.05, wave: "triangle" },
  ]),
  // First position: a compact triumphant leap with a double shimmer on top.
  cue("first-place", [
    { offset: 0, freq: midiToFreq(72), duration: 0.13, gain: 0.085, wave: "square" },
    { offset: 0.11, freq: midiToFreq(79), duration: 0.13, gain: 0.085, wave: "square" },
    { offset: 0.22, freq: midiToFreq(84), duration: 0.3, gain: 0.09, wave: "triangle" },
    { offset: 0.32, freq: midiToFreq(91), duration: 0.36, gain: 0.065, wave: "triangle" },
    { offset: 0.44, freq: midiToFreq(96), duration: 0.4, gain: 0.05, wave: "triangle" },
    { offset: 0.44, freq: midiToFreq(88), duration: 0.4, gain: 0.045, wave: "sine" },
  ]),

  // ── Streak & completion ────────────────────────────────────────────────
  // Streak: a fast two-octave shimmering run landing on a bright chord —
  // consistency deserves its own celebration.
  cue("streak", [
    ...[76, 80, 83, 88, 92, 95, 100].map((note, index) => ({
      offset: index * 0.055,
      freq: midiToFreq(note),
      duration: 0.08,
      gain: 0.055 + index * 0.004,
      wave: (index % 2 === 0 ? "triangle" : "square") as OscillatorType,
    })),
    { offset: 0.42, freq: midiToFreq(104), duration: 0.4, gain: 0.07, wave: "triangle" },
    { offset: 0.42, freq: midiToFreq(95), duration: 0.4, gain: 0.055, wave: "sine" },
    { offset: 0.42, freq: midiToFreq(88), duration: 0.4, gain: 0.05, wave: "sine" },
  ]),
  // Completion: a warm four-note resolution settling into the tonic chord
  // with a closing sparkle — the room is done, and it feels finished.
  cue("completion", [
    { offset: 0, freq: midiToFreq(79), duration: 0.18, gain: 0.075, wave: "triangle" },
    { offset: 0.16, freq: midiToFreq(76), duration: 0.18, gain: 0.075, wave: "triangle" },
    { offset: 0.32, freq: midiToFreq(72), duration: 0.6, gain: 0.08, wave: "triangle" },
    { offset: 0.32, freq: midiToFreq(76), duration: 0.6, gain: 0.06, wave: "sine" },
    { offset: 0.32, freq: midiToFreq(79), duration: 0.6, gain: 0.06, wave: "sine" },
    { offset: 0.72, freq: midiToFreq(84), duration: 0.5, gain: 0.05, wave: "triangle" },
    { offset: 0.88, freq: midiToFreq(91), duration: 0.5, gain: 0.04, wave: "triangle" },
  ]),

  // ── Podium ceremony ────────────────────────────────────────────────────
  // Third place: a warm four-note motif with a soft harmony tail.
  cue("podium-third", [
    { offset: 0, freq: midiToFreq(76), duration: 0.2, gain: 0.075, wave: "triangle" },
    { offset: 0.15, freq: midiToFreq(72), duration: 0.24, gain: 0.075, wave: "triangle" },
    { offset: 0.4, freq: midiToFreq(67), duration: 0.5, gain: 0.07, wave: "sine" },
    { offset: 0.4, freq: midiToFreq(79), duration: 0.5, gain: 0.045, wave: "triangle" },
  ]),
  // Second place: a rising three-note lift with a sustained bright tail —
  // clearly above third, clearly below the champion fanfare.
  cue("podium-second", [
    { offset: 0, freq: midiToFreq(79), duration: 0.18, gain: 0.075, wave: "triangle" },
    { offset: 0.14, freq: midiToFreq(83), duration: 0.18, gain: 0.075, wave: "square" },
    { offset: 0.3, freq: midiToFreq(86), duration: 0.28, gain: 0.08, wave: "triangle" },
    { offset: 0.6, freq: midiToFreq(88), duration: 0.55, gain: 0.07, wave: "triangle" },
    { offset: 0.6, freq: midiToFreq(79), duration: 0.55, gain: 0.05, wave: "sine" },
  ]),
  // Champion: full fanfare — roll-up, trumpet stack, octave sparkle —
  // the biggest celebration in the library, built as an actual fanfare.
  cue("podium-champion", [
    { offset: 0, freq: midiToFreq(60), duration: 0.12, gain: 0.06, wave: "square" },
    { offset: 0.1, freq: midiToFreq(64), duration: 0.12, gain: 0.065, wave: "square" },
    { offset: 0.2, freq: midiToFreq(67), duration: 0.12, gain: 0.07, wave: "square" },
    { offset: 0.3, freq: midiToFreq(72), duration: 0.16, gain: 0.075, wave: "square" },
    { offset: 0.46, freq: midiToFreq(79), duration: 0.16, gain: 0.08, wave: "square" },
    { offset: 0.46, freq: midiToFreq(76), duration: 0.16, gain: 0.07, wave: "triangle" },
    { offset: 0.62, freq: midiToFreq(84), duration: 0.5, gain: 0.08, wave: "square" },
    { offset: 0.62, freq: midiToFreq(79), duration: 0.5, gain: 0.06, wave: "triangle" },
    { offset: 0.62, freq: midiToFreq(76), duration: 0.5, gain: 0.055, wave: "triangle" },
    { offset: 0.9, freq: midiToFreq(91), duration: 0.7, gain: 0.05, wave: "triangle" },
    { offset: 0.9, freq: midiToFreq(96), duration: 0.7, gain: 0.04, wave: "triangle" },
  ]),
];

export const CUES: Record<CueKey, CueSpec> = Object.fromEntries(
  CUE_LIST.map((entry) => [entry.key, entry]),
) as Record<CueKey, CueSpec>;

export function renderCue(key: CueKey, start = 0): NoteEvent[] {
  const spec = CUES[key];
  if (!spec) return [];
  return spec.notes.map((note) => ({
    offset: start + note.offset,
    freq: note.freq,
    duration: note.duration,
    gain: note.gain,
    wave: note.wave,
    role: "lead" as NoteRole,
  }));
}

/**
 * Sum of simultaneous gains at the densest moment of a rendered track, used by
 * tests to guarantee headroom (the engine also runs a soft compressor).
 */
export function peakSimultaneousGain(events: NoteEvent[]): number {
  let peak = 0;
  for (let i = 0; i < events.length; i += 1) {
    const time = events[i].offset;
    const sum = events
      .filter((event) => event.offset <= time + 0.001 && event.offset + event.duration > time)
      .reduce((total, event) => total + event.gain, 0);
    peak = Math.max(peak, sum);
  }
  return Math.round(peak * 1000) / 1000;
}
