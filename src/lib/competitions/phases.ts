/**
 * The competition phase vocabulary — one list, one set of labels.
 *
 * Before this module the phase keys lived as string literals in the event
 * console, in the phase actions and in a database CHECK constraint, and the
 * three could drift apart (the console was missing `quarter_final` and `final`,
 * which the database has accepted since the live-proctoring work). Adding a
 * phase meant finding every one of those literals.
 *
 * The rule here is deliberately boring: the keys must match
 * `competition_event_phases.phase_key` exactly, and they are the only values the
 * console will label or the phase action will create. Nothing in this module
 * knows about a specific event, organization or examination.
 */

export type CompetitionPhaseKey =
  | "elimination"
  | "quarter_final"
  | "semi_final"
  | "final"
  | "grand_final"
  | "tie_breaker";

/**
 * Every phase key the database accepts, in the order a competition runs.
 *
 * `tie_breaker` is last on purpose: it is not a round every candidate sits. It
 * is opened by the organizer, for tied candidates only, after the round that
 * produced the tie.
 */
export const COMPETITION_PHASE_KEYS: readonly CompetitionPhaseKey[] = [
  "elimination",
  "quarter_final",
  "semi_final",
  "final",
  "grand_final",
  "tie_breaker",
];

/** The phase that exists only for tied candidates, and is never automatic. */
export const TIE_BREAKER_PHASE_KEY = "tie_breaker" as const;

/** Titles shown in the event console. Unknown keys fall back to the row title. */
export const PHASE_LABELS: Record<CompetitionPhaseKey, string> = {
  elimination: "Phase 1 — Elimination Round (Examination)",
  quarter_final: "Phase 2 — Quarter-Final (Examination)",
  semi_final: "Phase 3 — Semi-Final (Live Competition)",
  final: "Phase 4 — Final (Live Competition)",
  grand_final: "Phase 4 — Grand Final (Live Competition)",
  tie_breaker: "Tie-Breaker — Run-off for tied candidates (Examination)",
};

export function isCompetitionPhaseKey(value: unknown): value is CompetitionPhaseKey {
  return typeof value === "string" && (COMPETITION_PHASE_KEYS as readonly string[]).includes(value);
}

export function isTieBreakerPhaseKey(value: unknown): boolean {
  return value === TIE_BREAKER_PHASE_KEY;
}

/** Label for a phase key, or the row's own title when the key is not one of ours. */
export function phaseLabel(key: unknown, fallback?: string | null): string {
  if (isCompetitionPhaseKey(key)) return PHASE_LABELS[key];
  return fallback && fallback.trim() ? fallback : String(key ?? "Phase");
}

/**
 * The `phase_type` the canonical console assigns to each key — the same pairings
 * `PHASE_LABELS` spells out (Examination vs Live Competition) and the same ones
 * the admin event console inserts. Anything that creates a phase must take its
 * type from here rather than from its own idea of what a "round" is.
 */
export const PHASE_TYPES: Record<CompetitionPhaseKey, "examination" | "live_competition"> = {
  elimination: "examination",
  quarter_final: "examination",
  semi_final: "live_competition",
  final: "live_competition",
  grand_final: "live_competition",
  tie_breaker: "examination",
};

/**
 * The organization dashboard's phase select (qualifier / round / semifinal /
 * final / tiebreaker) mapped onto the database vocabulary. The select predates
 * the canonical keys; this table is the single translation, so the org path
 * writes exactly the values `competition_event_phases` accepts instead of the
 * free-text values that violated its CHECK constraints.
 */
export const ORG_PHASE_KEY: Record<string, CompetitionPhaseKey> = {
  qualifier: "elimination",
  round: "quarter_final",
  semifinal: "semi_final",
  final: "final",
  tiebreaker: "tie_breaker",
};

/** Short name of a phase, for a progression label. */
const SHORT_LABEL: Record<CompetitionPhaseKey, string> = {
  elimination: "Elimination",
  quarter_final: "Quarter-Final",
  semi_final: "Semi-Final",
  final: "Final",
  grand_final: "Grand Final",
  tie_breaker: "Tie-Breaker",
};

/**
 * Label for the "compute eligibility" control between two phases.
 *
 * The pairs themselves are read from the phases an event actually has (see the
 * event console: consecutive `sort` values, which is exactly the adjacency
 * `computeEligibility` enforces). Only the wording lives here, so a phase added
 * to an event is given a control without anyone editing a hard-coded pair list.
 */
export function transitionLabel(fromKey: unknown, toKey: unknown): string {
  const from = isCompetitionPhaseKey(fromKey) ? SHORT_LABEL[fromKey] : String(fromKey ?? "Phase");
  const to = isCompetitionPhaseKey(toKey) ? SHORT_LABEL[toKey] : String(toKey ?? "phase");
  if (isTieBreakerPhaseKey(toKey)) return `${from} → Tie-Breaker (tied candidates only)`;
  return `${from} → ${to}`;
}
