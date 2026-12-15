/**
 * EVALORA rendered-audio asset layer.
 *
 * The compositions live in `src/lib/liveMusic.ts` (single source of truth,
 * validated by the test suites). `scripts/render_live_audio.py` renders those
 * exact note events offline into professional MP3 assets under
 * `public/live-audio/` with a production chain the browser cannot run
 * (convolution reverb, sidechain ducking, bus mastering, loudness matching).
 *
 * This module is the browser-side loader: manifest → fetch → decode → cache,
 * with graceful fallbacks. Every failure mode resolves to `null` so the
 * engine keeps its in-browser synth path — audio never stops because a file
 * is missing, slow or undecodable.
 */

export interface LiveAssetFileInfo {
  file: string;
  bytes: number;
  duration_s: number;
  rms_dbfs: number;
  peak_dbfs: number;
}

export interface LiveAssetManifest {
  generator: string;
  source?: string;
  origin?: string;
  encoding?: string;
  sample_rate?: number;
  files: Record<string, LiveAssetFileInfo>;
}

const BASE_PATH = "/live-audio";

/** `track:<key>:<variant>` → file name, resolved once per page load. */
let fileMapPromise: Promise<Record<string, string> | null> | null = null;
const bufferPromises = new Map<string, Promise<AudioBuffer | null>>();
const bufferCache = new Map<string, AudioBuffer>();

export function trackAssetKey(track: string, variant: string): string {
  return `track:${track}:${variant}`;
}

export function cueAssetKey(cue: string): string {
  return `cue:${cue}`;
}

/** Fetch and parse the manifest once; `null` = assets unavailable (synth mode). */
export function resolveAssetFileMap(): Promise<Record<string, string> | null> {
  if (!fileMapPromise) {
    fileMapPromise = (async () => {
      if (typeof fetch === "undefined") return null;
      try {
        const response = await fetch(`${BASE_PATH}/manifest.json`, { cache: "no-store" });
        if (!response.ok) return null;
        const manifest = (await response.json()) as LiveAssetManifest;
        if (!manifest || typeof manifest.files !== "object") return null;
        const map: Record<string, string> = {};
        for (const [key, info] of Object.entries(manifest.files)) {
          if (info && typeof info.file === "string") map[key] = info.file;
        }
        return Object.keys(map).length > 0 ? map : null;
      } catch {
        return null;
      }
    })();
  }
  return fileMapPromise;
}

/** Cached decoded buffer for an asset key, or `undefined` when not loaded yet. */
export function peekAssetBuffer(key: string): AudioBuffer | undefined {
  return bufferCache.get(key);
}

/**
 * Fetch + decode one asset. Concurrent calls share one request; failures
 * resolve to `null` and are not cached as permanent failures (a later call
 * may retry). Buffers stay cached for the lifetime of the page.
 */
export function loadAssetBuffer(ctx: AudioContext, key: string): Promise<AudioBuffer | null> {
  const cached = bufferCache.get(key);
  if (cached) return Promise.resolve(cached);
  const pending = bufferPromises.get(key);
  if (pending) return pending;
  const promise = (async () => {
    try {
      const map = await resolveAssetFileMap();
      if (!map) return null;
      const file = map[key];
      if (!file) return null;
      const response = await fetch(`${BASE_PATH}/${file}`);
      if (!response.ok) return null;
      const raw = await response.arrayBuffer();
      const decoded = await ctx.decodeAudioData(raw);
      bufferCache.set(key, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      bufferPromises.delete(key);
    }
  })();
  bufferPromises.set(key, promise);
  return promise;
}

/**
 * Warm the asset pipeline: manifest first, then every musical cue (small,
 * timing-critical — decoded early so countdown ticks and reveals play the
 * rendered version from their first occurrence). Tracks are loaded on demand
 * by the engine so a page never decodes variants it does not play.
 */
export function primeLiveAssets(ctx: AudioContext): void {
  void (async () => {
    const map = await resolveAssetFileMap();
    if (!map) return;
    for (const key of Object.keys(map)) {
      if (key.startsWith("cue:")) await loadAssetBuffer(ctx, key);
    }
  })();
}

/** Test hook: reset module state (page-level caches are per-load in the browser). */
export function resetAssetCacheForTests() {
  fileMapPromise = null;
  bufferPromises.clear();
  bufferCache.clear();
}
