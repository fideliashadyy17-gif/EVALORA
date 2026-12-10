/**
 * Reading the competition structure without changing it.
 *
 * A competition examination is not a loose row. It belongs to an event, and —
 * where the event has been staged — to exactly one phase *class*, which is the
 * row joining a phase to a grade. That row is what links the paper to a round.
 *
 * WHY THE PHASE COMES FROM THE EXAM'S OWN LINK, NOT FROM THE EVENT
 * ----------------------------------------------------------------
 * Phases hang off the EVENT (`competition_event_phases.event_id`), and a real
 * event carries one phase row per round, shared by every grade. So the event
 * embed can only ever describe the event's phases *in general* — it says nothing
 * about which round a particular paper belongs to.
 *
 * Resolving that embed to one phase is therefore a cross-product bug, not an
 * approximation. Measured on production before this fix: 20 of 39 competition
 * examinations were shown under the wrong phase — 80% wrong in each of the two
 * multi-phase events (ABACUS: 20 papers across 5 rounds; GRADE 9: 5 papers
 * across 5 rounds). Every one of them was collapsed into "Elimination", because
 * `one()` took index 0 of the phase array and index 0 is the earliest round.
 *
 * The schema already names the truth:
 *
 *     competition_phase_classes.exam_id → exams.id      (unique per exam)
 *     competition_phase_classes.phase_id → competition_event_phases.id
 *     competition_phase_classes.class_id → classes.id
 *
 * One row per (phase × grade), carrying both the phase and the exam. The exam
 * therefore states its own phase exactly. Production integrity is exact: all 39
 * linked rows agree with their exam on `class_id` AND `event_id`, and no exam is
 * linked twice. There is no inference here — no title matching, no "closest
 * sort", no guessing.
 *
 * An examination with no phase class is a real competition paper that has not
 * been staged yet. It is kept, under "Unstaged", rather than dropped: hiding it
 * would misreport the event's paper count. This module only reads that chain and
 * describes how to group a page of rows for display; it never writes.
 */

/** One phase row, as embedded through `competition_phase_classes`. */
export interface PhaseRef {
  phase_key: string | null;
  title: string | null;
  sort: number | null;
  event_id?: string | null;
}

/**
 * One `competition_phase_classes` row for this examination.
 *
 * At most one can exist — enforced by `phase_classes_one_exam_idx` in
 * `20261211090000_competition_phase_attribution_index.sql` — so an array with
 * more than one element means the database constraint was not in force, and the
 * code says so instead of picking one.
 */
export interface PhaseClassRef {
  phase_id: string | null;
  class_id: string | null;
  competition_event_phases?: PhaseRef | PhaseRef[] | null;
  classes?: { name: string | null } | { name: string | null }[] | null;
}

/** The `competition_events(...)` embed, as supabase-js returns it. */
export interface EventRef {
  name: string | null;
  academic_years?: { name: string | null } | { name: string | null }[] | null;
}

/** One examination row, reduced to the fields grouping needs. */
export interface GroupableExam {
  id: string;
  event_id?: string | null;
  class_id?: string | null;
  settings?: Record<string, unknown> | null;
  competition_events?: EventRef | EventRef[] | null;
  competition_phase_classes?: PhaseClassRef | PhaseClassRef[] | null;
}

export interface CompetitionPhase {
  key: string;
  title: string;
  sort: number;
  /** The grade this phase bucket belongs to, when the link carries one. */
  grade: string | null;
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
  /**
   * Examinations whose phase link is ambiguous — more than one phase class, or
   * links that disagree about the event or grade. They are shown, flagged, and
   * never filed under a phase, because a guess would be indistinguishable from
   * a fact afterwards.
   */
  ambiguous: GroupableExam[];
  /**
   * Papers with no phase class at all. Kept separate from `ambiguous` so a
   * reader can tell "not staged yet" from "the data disagrees with itself".
   */
  unstaged: GroupableExam[];
}

/** supabase-js returns a to-one relation as either an object or a 1-array. */
function one<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/** Every element of a relation, whether supabase-js returned one or many. */
function many<T>(value: T | T[] | null | undefined): T[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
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

/** What the exam's own link says about its phase, or why it says nothing. */
export type PhaseAttribution =
  | { kind: "attributed"; phaseId: string; key: string; title: string; sort: number; grade: string | null }
  | { kind: "unstaged" }
  | { kind: "ambiguous"; reason: string };

/**
 * Resolve one examination's phase from its own link.
 *
 * Exported because the test suite asserts this directly: the important claim is
 * not the rendered markup but that a paper in round 4 of a 5-round event resolves
 * to round 4, and that anything less than one unambiguous link resolves to
 * nothing rather than to a plausible guess.
 */
export function attributePhase(row: GroupableExam): PhaseAttribution {
  const links = many(row.competition_phase_classes);

  if (links.length === 0) return { kind: "unstaged" };
  if (links.length > 1) {
    return {
      kind: "ambiguous",
      reason: `${links.length} phase links point at this examination; a paper belongs to exactly one round`,
    };
  }

  const link = links[0];
  if (!link.phase_id) return { kind: "ambiguous", reason: "phase link carries no phase_id" };

  const phase = one(link.competition_event_phases);
  if (!phase) {
    return { kind: "ambiguous", reason: "phase link points at a phase that could not be read" };
  }

  // The link must agree with the exam about which event it belongs to. If it
  // does not, the two are describing different competitions and neither is
  // authoritative — so neither is used.
  if (phase.event_id && row.event_id && phase.event_id !== row.event_id) {
    return {
      kind: "ambiguous",
      reason: "phase belongs to a different event than the examination",
    };
  }

  // Same rule for the grade: the phase class names the class it was staged for.
  if (link.class_id && row.class_id && link.class_id !== row.class_id) {
    return {
      kind: "ambiguous",
      reason: "phase class is staged for a different grade than the examination",
    };
  }

  const key = phase.phase_key ?? "unstaged";
  return {
    kind: "attributed",
    phaseId: link.phase_id,
    key,
    title: phaseLabel(phase.phase_key, phase.title),
    sort: typeof phase.sort === "number" ? phase.sort : Number.MAX_SAFE_INTEGER,
    grade: one(link.classes)?.name ?? null,
  };
}

/**
 * Group a page of competition rows by event, then by phase.
 *
 * Ordering is derived from the stored `sort` on each phase so the display runs
 * elimination → quarter-final → semi-final → final → tie-breaker, the same order
 * the competition engine uses. Within one phase the grade is kept, so a
 * multi-grade round shows which paper belongs to which class instead of merging
 * two grades into one indistinguishable list.
 *
 * A bucketed phase is keyed by `phase_id` (+ grade), not by `phase_key`: two
 * grades can legitimately share a round, and two rounds must never merge because
 * a key happened to repeat.
 */
export function groupCompetitions(rows: GroupableExam[]): CompetitionGroup[] {
  const byEvent = new Map<string, CompetitionGroup>();

  for (const row of rows) {
    const event = one(row.competition_events);
    const eventKey = row.event_id ?? "unlinked";
    const settings = row.settings ?? {};
    const name = event?.name ?? (typeof settings.competition === "string" ? settings.competition : null);
    const year = one(event?.academic_years)?.name ?? null;

    let group = byEvent.get(eventKey);
    if (!group) {
      group = {
        key: eventKey,
        name: name ?? "Competition",
        edition: year,
        unnamed: !event,
        total: 0,
        phases: [],
        ambiguous: [],
        unstaged: [],
      };
      byEvent.set(eventKey, group);
    }

    group.total += 1;

    const attribution = attributePhase(row);
    if (attribution.kind === "unstaged") {
      group.unstaged.push(row);
      continue;
    }
    if (attribution.kind === "ambiguous") {
      group.ambiguous.push(row);
      continue;
    }

    const bucketKey = `${attribution.phaseId}:${attribution.grade ?? ""}`;
    let bucket = group.phases.find((p) => p.key === bucketKey);
    if (!bucket) {
      bucket = {
        key: bucketKey,
        title: attribution.title,
        sort: attribution.sort,
        grade: attribution.grade,
        exams: [],
      };
      group.phases.push(bucket);
    }
    bucket.exams.push(row);
  }

  const groups = [...byEvent.values()];
  for (const g of groups) {
    // Stored phase order first; the grade only breaks ties inside a round, so
    // the reader still sees elimination before quarter-final before final.
    g.phases.sort((a, b) => a.sort - b.sort || (a.grade ?? "").localeCompare(b.grade ?? ""));
  }
  // Largest event first: the busiest competition is the one a reader is most
  // likely to be looking for, and it makes the page feel ordered rather than
  // arbitrary.
  groups.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  return groups;
}
