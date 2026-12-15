/**
 * EVALORA audio engine (browser).
 *
 * A small, dependency-free Web Audio engine that plays the original EVALORA
 * compositions from `liveMusic.ts`. It is deliberately conservative:
 *
 *  · three real buses — master → soft compressor → speakers, with music and
 *    sound-effects gain stages underneath, so the two never fight;
 *  · a look-ahead scheduler (bar-accurate, drift-free) that fades between
 *    sections instead of cutting them, which keeps loops and transitions free
 *    of clicks;
 *  · autoplay-safe: nothing is created until a user gesture unlocks the
 *    context, and the UI is told when the browser is still blocking;
 *  · exactly one owner per room. The public screen/host console plays music;
 *    participants stay silent unless the host or the participant opts in, so a
 *    projector and a phone in the same room never play the same track twice.
 *
 * Sound sources: the engine prefers the professionally rendered assets in
 * `public/live-audio/` (loaded through `liveAudioAssets.ts`) and falls back
 * to the built-in synth scheduler for every cue or track that is not yet
 * decoded — so audio works on first load, offline, and on iOS/Android without
 * CORS, range-request or codec differences.
 */

import {
  CUES,
  MUSIC_TRACKS,
  musicTrack,
  renderBar,
  type CueKey,
  type MusicTrackKey,
} from "./liveMusic";
import {
  DEFAULT_AUDIO_PREFERENCES,
  effectiveGain,
  parseAudioPreferences,
  type AudioPreferences,
  type ServerAudioSettings,
} from "./audioPreferences";
import { cueAssetKey, loadAssetBuffer, peekAssetBuffer, primeLiveAssets, trackAssetKey } from "./liveAudioAssets";

/** Host-selectable arrangement: full energy, calmer, or brighter. */
export type MusicVariant = "evergreen" | "focus" | "celebration";

export interface LiveAudioSnapshot {
  /** Audio context exists and is running. */
  running: boolean;
  /** A music track is scheduled. */
  playing: boolean;
  track: MusicTrackKey | null;
  /** Browser blocked playback until a gesture (an "enable sound" button). */
  blocked: boolean;
  /** This surface is allowed to play music (single-owner rule). */
  ownsMusic: boolean;
  musicGain: number;
  sfxGain: number;
  variant: MusicVariant;
  preferences: AudioPreferences;
}

type Listener = (snapshot: LiveAudioSnapshot) => void;

type CtxFactory = () => AudioContext;

const LOOKAHEAD_SECONDS = 0.4;
const SCHEDULER_MS = 80;
const SECTION_FADE = 0.18;

export class LiveAudioEngine {
  private readonly factory: CtxFactory | null;
  private readonly role: "screen" | "participant" | "host";

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private section: GainNode | null = null;

  private preferences: AudioPreferences = { ...DEFAULT_AUDIO_PREFERENCES };
  private server: ServerAudioSettings = { enabled: true, volume: 0.6 };
  private ownsMusic = true;

  private track: MusicTrackKey | null = null;
  private variant: MusicVariant = "evergreen";
  private barIndex = 0;
  private nextBarAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private generation = 0;
  /** Bumped whenever a section decision or stop supersedes in-flight loads. */
  private sectionEpoch = 0;
  /** The rendered-loop source feeding the current section (asset mode). */
  private assetSource: AudioBufferSourceNode | null = null;
  private running = false;
  private blocked = false;
  private destroyed = false;
  private readonly sources = new Set<AudioScheduledSourceNode>();
  private readonly listeners = new Set<Listener>();
  private unlockBound = false;

  constructor(options: {
    role: "screen" | "participant" | "host";
    server?: ServerAudioSettings;
    preferences?: Partial<AudioPreferences>;
    contextFactory?: CtxFactory;
  }) {
    this.role = options.role;
    this.server = { ...this.server, ...(options.server ?? {}) };
    this.preferences = parseAudioPreferences({ ...DEFAULT_AUDIO_PREFERENCES, ...(options.preferences ?? {}) });
    this.factory =
      options.contextFactory ??
      (typeof window !== "undefined"
        ? () => {
            const Ctor =
              window.AudioContext ??
              (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!Ctor) throw new Error("Web Audio is not available in this browser.");
            return new Ctor();
          }
        : null);
    this.ownsMusic = this.computeOwnership();
  }

  /** Subscribe to state changes (React) — returns an unsubscribe function. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  snapshot(): LiveAudioSnapshot {
    const gains = effectiveGain(this.preferences, this.server, this.ownsMusic, this.role);
    return {
      running: this.running,
      playing: Boolean(this.track) && this.running && gains.music > 0,
      track: this.track,
      blocked: this.blocked,
      ownsMusic: this.ownsMusic,
      musicGain: gains.music,
      sfxGain: gains.sfx,
      variant: this.variant,
      preferences: { ...this.preferences },
    };
  }

  private computeOwnership(): boolean {
    if (this.role === "screen" || this.role === "host") return this.server.enabled;
    // Student devices NEVER own the soundtrack — all competition audio plays
    // through the Quiz Master's Live Screen only, whatever the room shares.
    return false;
  }

  private emit() {
    const state = this.snapshot();
    for (const listener of this.listeners) listener(state);
  }

  /* ── context and buses ─────────────────────────────────────────────── */

  private ensureContext(): AudioContext | null {
    if (this.destroyed) return null;
    if (this.ctx) return this.ctx;
    if (!this.factory) return null;
    const ctx = this.factory();
    const master = ctx.createGain();
    master.gain.value = 0;
    const compressor = ctx.createDynamicsCompressor();
    // Gentle bus compression: no clipping when a celebration cue lands on a
    // full arrangement, and no pumping on quiet passages.
    compressor.threshold.value = -18;
    compressor.knee.value = 22;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.22;
    master.connect(compressor);
    compressor.connect(ctx.destination);

    const musicBus = ctx.createGain();
    musicBus.gain.value = 0;
    const musicFilter = ctx.createBiquadFilter();
    musicFilter.type = "lowpass";
    musicFilter.frequency.value = 9000;
    musicFilter.Q.value = 0.4;
    musicBus.connect(musicFilter);
    musicFilter.connect(master);

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = 0;
    sfxBus.connect(master);

    this.ctx = ctx;
    this.master = master;
    this.musicBus = musicBus;
    this.sfxBus = sfxBus;
    this.applyGains(0.05);
    // Warm the rendered-asset pipeline in the background (manifest + cues);
    // nothing here blocks or can throw into the audio path.
    primeLiveAssets(ctx);
    return ctx;
  }

  private applyGains(ramp = 0.08) {
    const gains = effectiveGain(this.preferences, this.server, this.ownsMusic, this.role);
    if (!this.ctx || !this.master || !this.musicBus || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const masterLevel = this.preferences.muted ? 0 : this.preferences.master * 0.9;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(masterLevel, now, ramp);
    this.musicBus.gain.setTargetAtTime(gains.music > 0 ? Math.min(1, this.preferences.music * 0.9) : 0, now, ramp);
    this.sfxBus.gain.setTargetAtTime(gains.sfx > 0 ? Math.min(1, this.preferences.sfx) : 0, now, ramp);
  }

  /** Attaches one-shot unlock listeners; safe to call repeatedly. */
  bindUnlockHandlers(target: Document | Window | null = typeof document !== "undefined" ? document : null) {
    if (!target || this.unlockBound) return;
    this.unlockBound = true;
    const handler = () => {
      void this.unlock();
      target.removeEventListener("pointerdown", handler, true);
      target.removeEventListener("keydown", handler, true);
      target.removeEventListener("touchstart", handler, true);
    };
    target.addEventListener("pointerdown", handler, true);
    target.addEventListener("keydown", handler, true);
    target.addEventListener("touchstart", handler, true);
  }

  /** Must be called from a user gesture (button click, key press, tap). */
  async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    try {
      if (ctx.state !== "running") await ctx.resume();
    } catch {
      /* iOS may reject resume outside a gesture; the button retries. */
    }
    this.running = ctx.state === "running";
    this.blocked = !this.running;
    if (this.running && this.track) {
      // A track requested before the gesture has no section yet: build it now,
      // exactly as if `playTrack` had run after the unlock.
      if (!this.section || this.section === null) this.beginSection();
      // Sections playing a rendered loop have no scheduler by design — only
      // restart the synth scheduler when this section is actually in synth mode.
      else if (!this.assetSource) this.startScheduler();
    }
    this.emit();
    return this.running;
  }

  /* ── configuration ─────────────────────────────────────────────────── */

  setPreferences(preferences: Partial<AudioPreferences>) {
    this.preferences = parseAudioPreferences({ ...this.preferences, ...preferences });
    this.ownsMusic = this.computeOwnership();
    this.applyGains();
    if (!this.ownsMusic) this.stop();
    this.emit();
  }

  setServerSettings(server: Partial<ServerAudioSettings>) {
    this.server = { ...this.server, ...server };
    const wasOwner = this.ownsMusic;
    this.ownsMusic = this.computeOwnership();
    this.applyGains();
    if (wasOwner && !this.ownsMusic) this.stop();
    if (!wasOwner && this.ownsMusic && this.track) this.startScheduler();
    this.emit();
  }

  /**
   * Arrangement variant from the host's settings: `focus` drops the percussion
   * texture, `celebration` lifts the whole mix. It applies from the next bar, so
   * changing it mid-question never clicks or restarts the loop.
   */
  setVariant(variant: MusicVariant) {
    if (this.variant === variant) return;
    this.variant = variant;
    this.emit();
  }

  /* ── music ─────────────────────────────────────────────────────────── */

  /** Play (or keep playing) a track. Passing the current track is a no-op. */
  playTrack(key: MusicTrackKey | null) {
    if (key === null) {
      this.stop();
      return;
    }
    if (this.track === key && this.timer) {
      this.emit();
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state !== "running") {
      // Autoplay policy: remember the track and wait for a gesture.
      this.track = key;
      this.blocked = true;
      this.emit();
      return;
    }
    this.running = true;
    this.blocked = false;
    this.track = key;
    this.beginSection();
    // Pre-decode all arrangement variants of this track so a mid-run variant
    // switch from the host's settings is instant and click-free.
    void loadAssetBuffer(ctx, trackAssetKey(key, "evergreen"));
    void loadAssetBuffer(ctx, trackAssetKey(key, "focus"));
    void loadAssetBuffer(ctx, trackAssetKey(key, "celebration"));
    this.emit();
  }

  private beginSection() {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.track) return;
    this.generation += 1;
    const epoch = ++this.sectionEpoch;
    const track = this.track;
    const variant = this.variant;
    const previous = this.section;
    const previousAsset = this.assetSource;
    this.assetSource = null;
    if (previous) {
      const now = ctx.currentTime;
      previous.gain.cancelScheduledValues(now);
      previous.gain.setTargetAtTime(0, now, SECTION_FADE / 3);
      const old = previous;
      setTimeout(() => {
        try {
          old.disconnect();
        } catch {
          /* already disconnected */
        }
      }, SECTION_FADE * 1000 + 200);
      if (previousAsset) {
        // Let the previous rendered loop ring out under the same fade.
        try {
          previousAsset.stop(now + SECTION_FADE + 0.25);
        } catch {
          /* already stopped */
        }
      }
    }
    const section = ctx.createGain();
    section.gain.setValueAtTime(0, ctx.currentTime);
    section.gain.setTargetAtTime(1, ctx.currentTime, SECTION_FADE / 3);
    section.connect(this.musicBus);
    this.section = section;
    this.barIndex = 0;
    this.nextBarAt = ctx.currentTime + 0.12;

    // Section decision: rendered asset when it is decoded in time, otherwise
    // the built-in synth scheduler. Whichever resolves first wins — never both
    // — and a superseded decision (new section / stop) starts nothing.
    let decided = false;
    const stillCurrent = () => !this.destroyed && epoch === this.sectionEpoch && this.section === section;
    const startSynthSection = () => {
      if (decided || !stillCurrent()) return;
      decided = true;
      this.startScheduler();
    };
    const startAssetSection = (buffer: AudioBuffer) => {
      if (decided || !stillCurrent() || !this.musicBus) return;
      decided = true;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(section);
      try {
        source.start(ctx.currentTime + 0.06);
      } catch {
        decided = false;
        startSynthSection();
        return;
      }
      this.assetSource = source;
    };
    if (typeof document === "undefined") {
      // Non-browser runtimes (unit tests, SSR): no asset layer exists there —
      // start the legacy synth path synchronously, exactly as before.
      startSynthSection();
      return;
    }
    void loadAssetBuffer(ctx, trackAssetKey(track, variant)).then((buffer) => {
      if (buffer) startAssetSection(buffer);
      else startSynthSection();
    });
    // If the asset is not on the wire within 1.2s, start synth now; a late
    // asset is discarded for this section (the next section will have it).
    setTimeout(startSynthSection, 1200);
  }

  private startScheduler() {
    if (this.timer || !this.ctx || !this.track) return;
    this.tick();
    this.timer = setInterval(() => this.tick(), SCHEDULER_MS);
  }

  private tick() {
    const ctx = this.ctx;
    if (!ctx || !this.track || !this.section || this.destroyed) return;
    // Rendered-loop sections run from their AudioBuffer — no synth scheduler.
    if (this.assetSource) return;
    if (ctx.state !== "running") {
      this.running = false;
      this.blocked = true;
      this.emit();
      return;
    }
    const spec = musicTrack(this.track);
    const barLength = (60 / spec.bpm) * spec.beatsPerBar;
    while (this.nextBarAt < ctx.currentTime + LOOKAHEAD_SECONDS) {
      const rendered = renderBar(spec, this.barIndex, this.nextBarAt);
      const events =
        this.variant === "focus"
          ? rendered.filter((event) => event.role !== "percussion").map((event) => ({ ...event, gain: event.gain * 0.8 }))
          : this.variant === "celebration"
            ? rendered.map((event) => ({ ...event, gain: Math.min(0.18, event.gain * 1.08) }))
            : rendered;
      this.schedule(events, this.section);
      this.barIndex += 1;
      this.nextBarAt += barLength;
    }
  }

  private schedule(events: { offset: number; freq: number; duration: number; gain: number; wave: OscillatorType }[], destination: GainNode) {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const event of events) {
      if (event.offset < ctx.currentTime - 0.05) continue;
      const osc = ctx.createOscillator();
      osc.type = event.wave;
      osc.frequency.setValueAtTime(event.freq, event.offset);
      // A whisper of detune keeps the square lead from sounding sterile.
      if (event.wave === "square") osc.detune.setValueAtTime(4, event.offset);
      const voice = ctx.createGain();
      const attack = Math.min(0.02, event.duration / 3);
      voice.gain.setValueAtTime(0.0001, event.offset);
      voice.gain.linearRampToValueAtTime(event.gain, event.offset + attack);
      voice.gain.exponentialRampToValueAtTime(0.0004, event.offset + Math.max(event.duration, attack + 0.03));
      osc.connect(voice);
      voice.connect(destination);
      osc.start(event.offset);
      osc.stop(event.offset + Math.max(event.duration, attack + 0.03) + 0.02);
      this.sources.add(osc);
      osc.onended = () => {
        this.sources.delete(osc);
        try {
          voice.disconnect();
        } catch {
          /* already gone */
        }
      };
    }
  }

  /** Play a short musical cue on the sound-effects bus. */
  cue(key: CueKey) {
    if (!CUES[key]) return;
    const gains = effectiveGain(this.preferences, this.server, this.ownsMusic, this.role);
    if (gains.sfx <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || ctx.state !== "running") return;
    const start = ctx.currentTime + 0.03;
    // Prefer the rendered cue asset when it is already decoded (the prime
    // step loads all cues right after the context exists); otherwise play the
    // synth cue immediately — timing beats fidelity for countdown ticks — and
    // warm the asset so the next occurrence renders professionally.
    const rendered = peekAssetBuffer(cueAssetKey(key));
    if (rendered) {
      const source = ctx.createBufferSource();
      source.buffer = rendered;
      const tail = ctx.createGain();
      tail.gain.value = 1;
      source.connect(tail);
      tail.connect(this.sfxBus);
      try {
        source.start(start);
      } catch {
        /* context raced to suspended — synth path would hit the same wall */
      }
      source.onended = () => {
        try {
          tail.disconnect();
        } catch {
          /* already gone */
        }
      };
      return;
    }
    void loadAssetBuffer(ctx, cueAssetKey(key));
    const spec = CUES[key];
    this.schedule(
      spec.notes.map((note) => ({
        offset: start + note.offset,
        freq: note.freq,
        duration: note.duration,
        gain: note.gain,
        wave: note.wave,
      })),
      this.sfxBus,
    );
  }

  stop() {
    this.generation += 1;
    this.sectionEpoch += 1;
    this.track = null;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const ctx = this.ctx;
    const section = this.section;
    this.section = null;
    const asset = this.assetSource;
    this.assetSource = null;
    if (asset && ctx) {
      // Ring out under the same short fade as the section bus.
      try {
        asset.stop(ctx.currentTime + SECTION_FADE + 0.25);
      } catch {
        /* not started or already stopped */
      }
      setTimeout(() => {
        try {
          asset.disconnect();
        } catch {
          /* already disconnected */
        }
      }, SECTION_FADE * 1000 + 350);
    }
    if (ctx && section) {
      const now = ctx.currentTime;
      section.gain.cancelScheduledValues(now);
      section.gain.setTargetAtTime(0, now, SECTION_FADE / 3);
      setTimeout(() => {
        try {
          section.disconnect();
        } catch {
          /* already disconnected */
        }
      }, SECTION_FADE * 1000 + 250);
    }
    this.emit();
  }

  destroy() {
    this.destroyed = true;
    this.stop();
    for (const source of Array.from(this.sources)) {
      try {
        source.stop();
      } catch {
        /* not started */
      }
    }
    this.sources.clear();
    this.listeners.clear();
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    if (ctx) void ctx.close().catch(() => undefined);
  }

  /** Track keys available for the host's "theme" picker and for tests. */
  static tracks(): MusicTrackKey[] {
    return MUSIC_TRACKS.map((track) => track.key);
  }
}
