/**
 * Single source of truth for live-competition answer-option colors.
 *
 * The Quiz Master's Live Screen and every student device render the SAME
 * options array (same server payload, same order — `publicQuestion` seeds
 * option randomisation with the session id), so indexing this palette by
 * option position produces an identical color mapping on every device.
 *
 * The palette itself is the original Live Screen design (red → sky → amber →
 * emerald → violet → pink); it is exported here so no interface maintains a
 * private copy. A color is only a visual identifier for the option's
 * position — it carries no correctness information whatsoever.
 *
 * Contrast: every palette color is paired with `text-white` (the Live
 * Screen's existing pairing), which keeps body text legible on all six
 * backgrounds; option letters sit on a white badge with evergreen text.
 */
export const LIVE_OPTION_COLOR_CLASSES = [
  "bg-red-500",
  "bg-sky-600",
  "bg-amber-500",
  "bg-emerald-600",
  "bg-violet-600",
  "bg-pink-600",
] as const;

/** Text color paired with every palette entry (matches the Live Screen). */
export const LIVE_OPTION_TEXT_CLASS = "text-white";

/** Badge style for the option letter — identical on host and student. */
export const LIVE_OPTION_BADGE_CLASS = "bg-white text-evergreen-950";

/**
 * Color class for the option at `index` (0-based, in payload order).
 * Stable across refreshes, reconnects and question changes; wraps for
 * questions with more options than palette entries.
 */
export function liveOptionColorClass(index: number): string {
  const palette = LIVE_OPTION_COLOR_CLASSES;
  const i = Number.isFinite(index) ? Math.trunc(index) : 0;
  return palette[((i % palette.length) + palette.length) % palette.length];
}
