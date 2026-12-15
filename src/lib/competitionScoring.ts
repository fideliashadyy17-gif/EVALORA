/**
 * EVALORA competitive scoring engine (Live Quiz, synchronized mode).
 *
 * The single authoritative implementation of the competition rules:
 *
 *   base        1,000 points for a correct answer, 0 otherwise.
 *   speed       tiered bonus on the measured response time (server clock):
 *               ≤20s +500 · ≤40s +400 · ≤60s +300 · ≤80s +200 · ≤100s +100 · ≤120s +0.
 *   order       correct-submission order bonus: 1st +300 · 2nd +200 · 3rd +100.
 *   streak      cumulative consecutive-correct tiers: 3 →+300 · 4 →+500 · 5 →+800 ·
 *               6 →+1,000 · each further level ≥7 →+1,200 (cumulative across tiers).
 *
 * Total = base + speed + order + streak. An incorrect or unanswered question
 * always scores 0 and breaks the streak. Speed, order and streak are never
 * awarded for a wrong answer — accuracy first, speed second, consistency third.
 *
 * Everything here is pure: the answer route feeds it authoritative server-side
 * facts (measured response time, committed submission order, the participant's
 * answer history) and stores the result. The leaderboard only ever sums the
 * stored points, so the Live Screen, student view and final results cannot
 * disagree.
 */

export const BASE_POINTS = 1000;

/** Speed bonus tiers in seconds (inclusive upper bounds). */
export const SPEED_TIERS: ReadonlyArray<{ upToSeconds: number; bonus: number }> = [
  { upToSeconds: 20, bonus: 500 },
  { upToSeconds: 40, bonus: 400 },
  { upToSeconds: 60, bonus: 300 },
  { upToSeconds: 80, bonus: 200 },
  { upToSeconds: 100, bonus: 100 },
  { upToSeconds: 120, bonus: 0 },
];

/** Order bonus for the 1st, 2nd and 3rd correct submissions of a question. */
export const ORDER_BONUS = [300, 200, 100] as const;

/** Cumulative streak tier bonuses keyed by the consecutive-correct count. */
export const STREAK_TIERS: ReadonlyArray<{ atCount: number; bonus: number }> = [
  { atCount: 3, bonus: 300 },
  { atCount: 4, bonus: 500 },
  { atCount: 5, bonus: 800 },
  { atCount: 6, bonus: 1000 },
  { atCount: 7, bonus: 1200 },
];

/** +1,200 for every streak level beyond 7 (7 or more → 1,200 per applicable tier). */
export const STREAK_TIER_BEYOND_7 = 1200;

export interface QuestionScoreInput {
  correct: boolean;
  /** Server-measured time from question open to submission, ms. */
  responseMs: number | null;
  /** 0-based rank among correct submissions for this question. */
  correctOrderRank: number | null;
  /** Consecutive correct answers INCLUDING this one (only when correct). */
  streakLength: number;
}

export interface QuestionScoreBreakdown {
  base: number;
  speed: number;
  order: number;
  streak: number;
  total: number;
  correctOrderRank: number | null;
  streakLength: number;
  responseMs: number | null;
}

export function speedBonusFor(responseMs: number | null): number {
  if (responseMs === null || !Number.isFinite(responseMs) || responseMs < 0) return 0;
  const seconds = responseMs / 1000;
  for (const tier of SPEED_TIERS) {
    if (seconds <= tier.upToSeconds) return tier.bonus;
  }
  return 0;
}

export function orderBonusFor(rank: number | null): number {
  if (rank === null || rank < 0 || rank >= ORDER_BONUS.length) return 0;
  return ORDER_BONUS[rank];
}

/**
 * Cumulative streak bonus: every tier reached contributes, so a streak of 4
 * earns 300 + 500 = 800, a streak of 7 earns 300+500+800+1000+1200 = 3,800,
 * and each level past 7 adds another 1,200.
 */
export function streakBonusFor(streakLength: number): number {
  if (!Number.isFinite(streakLength) || streakLength < 3) return 0;
  let total = 0;
  for (const tier of STREAK_TIERS) {
    if (streakLength >= tier.atCount) total += tier.bonus;
  }
  if (streakLength > 7) total += STREAK_TIER_BEYOND_7 * (streakLength - 7);
  return total;
}

export function computeQuestionScore(input: QuestionScoreInput): QuestionScoreBreakdown {
  if (!input.correct) {
    return {
      base: 0,
      speed: 0,
      order: 0,
      streak: 0,
      total: 0,
      correctOrderRank: null,
      streakLength: 0,
      responseMs: input.responseMs,
    };
  }
  const speed = speedBonusFor(input.responseMs);
  const order = orderBonusFor(input.correctOrderRank);
  const streak = streakBonusFor(input.streakLength);
  const base = BASE_POINTS;
  return {
    base,
    speed,
    order,
    streak,
    total: base + speed + order + streak,
    correctOrderRank: input.correctOrderRank,
    streakLength: input.streakLength,
    responseMs: input.responseMs,
  };
}

/**
 * Length of the consecutive-correct run ending immediately before `currentIndex`,
 * given the participant's per-index answer map (index → correct?). A missing
 * index (never answered) or a wrong answer stops the run — both break streaks.
 */
export function streakBefore(
  correctByIndex: ReadonlyMap<number, boolean>,
  currentIndex: number,
): number {
  let streak = 0;
  for (let index = currentIndex - 1; index >= 0; index -= 1) {
    const correct = correctByIndex.get(index);
    if (correct === undefined) break;
    if (!correct) break;
    streak += 1;
  }
  return streak;
}

/**
 * Display-only helper: the consecutive-correct run ending at the participant's
 * LATEST ANSWERED question, using exactly the same break rules as
 * `streakBefore` (a wrong answer or an unanswered gap ends the run). The
 * projector uses it to celebrate real 3+ streaks; it never awards points.
 */
export function latestStreak(correctByIndex: ReadonlyMap<number, boolean>): number {
  if (correctByIndex.size === 0) return 0;
  let index = -Infinity;
  for (const key of correctByIndex.keys()) if (key > index) index = key;
  let streak = 0;
  while (correctByIndex.get(index) === true) {
    streak += 1;
    index -= 1;
  }
  return streak;
}
