/**
 * Reading the competition structure without changing it.
 *
 * A competition examination is not a loose row: it belongs to an event, and —
 * where the event has been staged — to one phase class (a phase × a grade),
 * which is what links the paper to `competition_event_phases` and
 * `competition_phase_classes`.
 *
 * This module only *reads* that chain and describes how to group a page of rows
 * for display. It never writes, reorders or recreates a phase. Grouping is a
 * view concern: the same rows, in a shape that shows which event, which edition
 * and which phase each paper belongs to, so a reader can tell the elimination
 * round from the final without opening anything.
 */

/** One phase as embedded on the examination row. */
export interface PhaseRef {
  phase_key: string | null;
  title: string | null;
  sort: number | null;
}

/** The `competition_events(...)` embed, as supabase-js returns it. */
export interface EventRef {
  name: string | null;
  academic_years?: { name: string | null } | { name: string | null }[] | null;
  competition_event_phases?: PhaseRef | PhaseRef[] | null;
}

/** One examination row, reduced to the fields grouping needs. */
export interface GroupableExam {
  id: string;
  event_id?: string | null;
  settings?: Record<string, unknown> | null;
  competition_events?: EventRef | EventRef[] | null;
}

export interface CompetitionPhase {
  key: string;
  title: string;
  sort: number;
  exams: GroupableExam[];
}

export interface CompetitionGroup {
  key: string;
  /** The event name, e.g. "ABACUS MENTAL MATH COMPETITION". */
  name: string;
  /** The academic year/edition, when the event carries one. */
  edition: string | null;
  /** True when the event row could not be embedded (stale link). */
  unnamed: boolean;
  total: number;
  phases: CompetitionPhase[];
}

/** supabase-js returns a to-one relation as either an object or a 1-array. */
function one<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/** Human label for a phase key, used when the phase row is not embedded. */
export function phaseLabel(key: string | null | undefined, title?: string | null): string {
  if (title) return title;
  switch (key) {
    case "elimination":
      return "Elimination round";
    case "quarter_final":
      return "Quarter-final";
    case "semi_final":
      return "Semi-final";
    case "final":
      return "Final";
    case "tie_breaker":
      return "Tie-breaker";
    default:
      return "Unstaged";
  }
}

/**
 * Group a page of competition rows by event, then by phase.
 *
 * Ordering is derived from the stored `sort` on each phase so the display runs
 * elimination → quarter-final → semi-final → final → tie-breaker, the same order
 * the competition engine uses. A paper with no phase class is kept, under an
 * "Unstaged" phase, rather than dropped: it is a real competition paper and
 * hiding it would misreport the event's paper count.
 */
export function groupCompetitions(rows: GroupableExam[]): CompetitionGroup[] {
  const byEvent = new Map<string, CompetitionGroup>();

  for (const row of rows) {
    const event = one(row.competition_events);
    const key = row.event_id ?? "unlinked";
    const settings = row.settings ?? {};
    const name = event?.name ?? (typeof settings.competition === "string" ? settings.competition : null);
    const year = one(event?.academic_years)?.name ?? null;

    let group = byEvent.get(key);
    if (!group) {
      group = {
        key,
        name: name ?? "Competition",
        edition: year,
        unnamed: !event,
        total: 0,
        phases: [],
      };
      byEvent.set(key, group);
    }

    const phase = one(event?.competition_event_phases);
    const phaseKey = phase?.phase_key ?? "unstaged";
    const sort = phase?.sort ?? Number.MAX_SAFE_INTEGER;

    let bucket = group.phases.find((p) => p.key === phaseKey);
    if (!bucket) {
      bucket = {
        key: phaseKey,
        title: phaseLabel(phase?.phase_key, phase?.title),
        sort,
        exams: [],
      };
      group.phases.push(bucket);
    }
    bucket.exams.push(row);
    group.total += 1;
  }

  const groups = [...byEvent.values()];
  for (const g of groups) g.phases.sort((a, b) => a.sort - b.sort);
  // Largest event first: the busiest competition is the one a reader is most
  // likely to be looking for, and it makes the page feel ordered rather than
  // arbitrary.
  groups.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  return groups;
}
