import type { TrendPoint } from "@/components/charts/InteractiveCharts";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatUtcKey(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatShortUtc(d: Date): string {
  return `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

function formatFullUtc(d: Date): string {
  return `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/**
 * Bucket ISO timestamps into a contiguous daily series ending at `now` (UTC).
 * When `timestamps` span outside `days`, only rows inside the window are counted.
 * Returns exact zero for quiet days — never fabricates values.
 */
export function buildDailyTrend(
  timestamps: (string | null | undefined)[],
  days = 30,
  now: Date = new Date(),
): TrendPoint[] {
  const count = Math.max(1, Math.min(90, Math.floor(days)));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const byDay = new Map<string, number>();

  for (const raw of timestamps) {
    if (!raw) continue;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) continue;
    const key = formatUtcKey(parsed);
    byDay.set(key, (byDay.get(key) ?? 0) + 1);
  }

  const out: TrendPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(end.getTime() - i * 86_400_000);
    const key = formatUtcKey(d);
    out.push({
      key,
      label: formatShortUtc(d),
      fullLabel: formatFullUtc(d),
      value: byDay.get(key) ?? 0,
    });
  }
  return out;
}

/**
 * Computes a real trailing-window percentage delta only when there is sufficient
 * non-zero baseline data in the prior window (avoids misleading division by zero
 * or fabricated growth tags on new deployments).
 */
export function computeWindowDelta(
  points: TrendPoint[],
  windowDays = 7,
): { label: string; tone: "positive" | "negative" | "neutral" } | null {
  if (points.length < windowDays * 2) return null;
  const recent = points.slice(-windowDays).reduce((s, p) => s + p.value, 0);
  const prior = points.slice(-windowDays * 2, -windowDays).reduce((s, p) => s + p.value, 0);
  if (prior <= 0 || (recent === 0 && prior === 0)) return null;
  const pct = Math.round(((recent - prior) / prior) * 100);
  if (pct === 0) return { label: `0% vs prior ${windowDays}d`, tone: "neutral" };
  return {
    label: `${pct > 0 ? "+" : ""}${pct}% vs prior ${windowDays}d`,
    tone: pct > 0 ? "positive" : "negative",
  };
}

export interface ScoreBandSummary {
  excellent: number; // 85-100%
  proficient: number; // 70-84%
  developing: number; // 50-69%
  below: number; // <50%
  gradedCount: number;
  averagePct: number | null;
}

/**
 * Classifies scored, submitted/graded attempts into standard achievement bands.
 * Only attempts with numeric `score` and `max_score > 0` are counted.
 */
export function computeScoreBands(
  attempts: { score: number | null; max_score: number | null; status?: string | null }[],
): ScoreBandSummary {
  let excellent = 0;
  let proficient = 0;
  let developing = 0;
  let below = 0;
  let gradedCount = 0;
  let sumPct = 0;

  for (const a of attempts) {
    if (a.status === "in_progress") continue;
    const score = typeof a.score === "number" ? a.score : null;
    const max = typeof a.max_score === "number" ? a.max_score : null;
    if (score == null || max == null || max <= 0) continue;
    const pct = Math.max(0, Math.min(100, (score / max) * 100));
    gradedCount++;
    sumPct += pct;
    if (pct >= 85) excellent++;
    else if (pct >= 70) proficient++;
    else if (pct >= 50) developing++;
    else below++;
  }

  return {
    excellent,
    proficient,
    developing,
    below,
    gradedCount,
    averagePct: gradedCount > 0 ? sumPct / gradedCount : null,
  };
}

/** Formats snake_case / dot.notation audit action names into crisp readable titles. */
export function humanizeAuditAction(action: string): string {
  const clean = (action || "event").replace(/[._-]+/g, " ").trim();
  if (!clean) return "Platform event";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}
