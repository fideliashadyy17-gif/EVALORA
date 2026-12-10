#!/usr/bin/env node
/**
 * Competition phase attribution.
 *
 * THE BUG THIS SUITE EXISTS FOR
 * -----------------------------
 * `CompetitionBrowser` used to read phases from the EVENT embed
 * (`competition_events -> competition_event_phases`). Phases hang off the event,
 * one row per round, shared by every grade — so that embed describes the event's
 * rounds in general and says nothing about which round a particular paper is in.
 * The code then resolved that array with `one(...)`, which takes index 0, and
 * index 0 is the earliest round. Every paper in a multi-round event was therefore
 * filed under "Elimination".
 *
 * Measured on production before the fix: 20 of 39 competition examinations
 * misattributed; 80% wrong in each of the two multi-phase events.
 *
 * The `legacy` function below reproduces that old behaviour exactly, and the
 * `previous behaviour` tests assert that it really is wrong — so this suite
 * cannot pass vacuously if someone reintroduces the event-level read.
 *
 * THE RULE THE FIX ENFORCES
 * -------------------------
 * A paper's phase comes from its own `competition_phase_classes` row, which
 * carries `exam_id`, `phase_id` and `class_id`. One phase per exam, enforced in
 * the database by `phase_classes_one_exam_idx`. Anything less than one
 * unambiguous, self-consistent link is shown as Unstaged or Needs attention —
 * never guessed. There is no title matching anywhere in this file or in the
 * module under test.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
// The library is TypeScript; load it through the shared harness hook so the
// suite works on any Node that has stripTypeScriptTypes, rather than only on
// whichever version happens to resolve `.ts` natively.
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import { groupCompetitions, attributePhase } from "../src/lib/examCompetitionGroups.ts";

/* ------------------------------------------------------------------------- *
 * Fixtures — realistic, and built to break a wrong implementation
 * ------------------------------------------------------------------------- */

const ORG_OAK = "org-oak";
const ORG_DEMO = "org-demo";

const EVENT_ABACUS = "evt-abacus"; // one event, many grades, five rounds
const EVENT_G9 = "evt-grade9"; // one grade, five sequential rounds
const EVENT_2027 = "evt-2026-2027"; // a second edition of the same competition

const PHASES = {
  elim: { id: "ph-elim", phase_key: "elimination", title: "ABACUS — Elimination Round", sort: 1 },
  qf: { id: "ph-qf", phase_key: "quarter_final", title: "ABACUS — Quarter-Final", sort: 2 },
  sf: { id: "ph-sf", phase_key: "semi_final", title: "ABACUS — Semi-Final", sort: 3 },
  fin: { id: "ph-fin", phase_key: "final", title: "ABACUS — Final", sort: 4 },
  tb: { id: "ph-tb", phase_key: "tie_breaker", title: "ABACUS — Tie-Breaker", sort: 5 },
};

function phaseRow(eventId, phase) {
  return { ...phase, event_id: eventId };
}

/**
 * One competition examination.
 *
 * `phase` is the phase it truly belongs to (null = genuinely unstaged). `link`
 * defaults to the correct single phase-class row; the ambiguity tests override it.
 */
function exam({ id, eventId = EVENT_ABACUS, grade = "Grade 5", phase = null, link, org = ORG_OAK, eventName = "ABACUS MENTAL MATH COMPETITION", year = "2026/2027" }) {
  const correctLink =
    phase === null
      ? []
      : [
          {
            phase_id: phase.id,
            class_id: `cls-${grade}`,
            classes: { name: grade },
            competition_event_phases: phaseRow(eventId, phase),
          },
        ];
  return {
    id,
    event_id: eventId,
    class_id: `cls-${grade}`,
    organization_id: org,
    settings: {},
    competition_events: [{ name: eventName, academic_years: [{ name: year }] }],
    competition_phase_classes: link ?? correctLink,
  };
}

/* ------------------------------------------------------------------------- *
 * The previous implementation, kept only to prove the fix changes something
 * ------------------------------------------------------------------------- */

/** Exactly the old behaviour: first phase of the event, for every paper. */
function legacy(rows) {
  const byEvent = new Map();
  for (const row of rows) {
    const event = Array.isArray(row.competition_events) ? row.competition_events[0] : row.competition_events;
    const key = row.event_id;
    if (!byEvent.has(key)) byEvent.set(key, { phases: new Map(), event });
    const g = byEvent.get(key);
    const phases = event?.competition_event_phases ?? [];
    const first = Array.isArray(phases) ? phases[0] : phases;
    const phaseKey = first?.phase_key ?? "unstaged";
    if (!g.phases.has(phaseKey)) g.phases.set(phaseKey, []);
    g.phases.get(phaseKey).push(row);
  }
  return byEvent;
}

/** The old SELECT: the event embed, with its whole phase list. */
function legacyEventEmbed(eventId) {
  const byEvent = {
    [EVENT_ABACUS]: [PHASES.elim, PHASES.qf, PHASES.sf, PHASES.fin, PHASES.tb],
    [EVENT_G9]: [PHASES.elim, PHASES.qf, PHASES.sf, PHASES.fin, PHASES.tb],
    [EVENT_2027]: [PHASES.elim, PHASES.fin],
  };
  return [{ competition_event_phases: byEvent[eventId] ?? [] }];
}

/* ------------------------------------------------------------------------- *
 * Scenario 1 — one event, several grades, several phases
 * ------------------------------------------------------------------------- */

test("scenario 1: an event with several grades and several phases files every paper under its own round", () => {
  const rows = [
    exam({ id: "a1", grade: "Grade 2", phase: PHASES.elim }),
    exam({ id: "a2", grade: "Grade 2", phase: PHASES.qf }),
    exam({ id: "a3", grade: "Grade 2", phase: PHASES.sf }),
    exam({ id: "a4", grade: "Grade 2", phase: PHASES.fin }),
    exam({ id: "a5", grade: "Grade 10", phase: PHASES.elim }),
    exam({ id: "a6", grade: "Grade 10", phase: PHASES.qf }),
    exam({ id: "a7", grade: "Grade 10", phase: PHASES.sf }),
    exam({ id: "a8", grade: "Grade 10", phase: PHASES.fin }),
  ];

  const [group] = groupCompetitions(rows);
  assert.equal(group.total, 8, "every paper is counted");

  // Eight buckets: four rounds × two grades. Grades must not merge into one
  // bucket, because Grade 2's semi-final is not Grade 10's.
  assert.equal(group.phases.length, 8);
  assert.equal(group.phases.reduce((n, p) => n + p.exams.length, 0), 8);

  for (const row of rows) {
    const bucket = group.phases.find((p) => p.exams.some((e) => e.id === row.id));
    assert.ok(bucket, `${row.id} appears exactly once`);
    const expected = attributePhase(row);
    assert.equal(bucket.title, expected.title, `${row.id} is under its own round`);
    // The critical assertion: a paper in the final is not under Elimination.
    assert.notEqual(bucket.title, "Elimination round", `${row.id} is not collapsed into round 1`);
  }

  // Ordering follows the stored sort: elimination before final, per grade.
  const titles = group.phases.map((p) => `${p.sort}:${p.grade}`);
  assert.deepEqual(titles, [...titles].sort((a, b) => {
    const [as, ag] = a.split(":");
    const [bs, bg] = b.split(":");
    return Number(as) - Number(bs) || ag.localeCompare(bg);
  }));
  assert.equal(group.phases[0].sort, 1);
  assert.equal(group.phases.at(-1).sort, 4);
});

/* ------------------------------------------------------------------------- *
 * Scenario 2 — one grade, multiple sequential phases
 * ------------------------------------------------------------------------- */

test("scenario 2: one grade across five sequential rounds keeps every round distinct and ordered", () => {
  const rows = [
    exam({ id: "g1", eventId: EVENT_G9, grade: "Grade 9", phase: PHASES.elim }),
    exam({ id: "g2", eventId: EVENT_G9, grade: "Grade 9", phase: PHASES.qf }),
    exam({ id: "g3", eventId: EVENT_G9, grade: "Grade 9", phase: PHASES.sf }),
    exam({ id: "g4", eventId: EVENT_G9, grade: "Grade 9", phase: PHASES.fin }),
    exam({ id: "g5", eventId: EVENT_G9, grade: "Grade 9", phase: PHASES.tb }),
  ];

  const [group] = groupCompetitions(rows);
  assert.deepEqual(
    group.phases.map((p) => p.title),
    [
      "ABACUS — Elimination Round",
      "ABACUS — Quarter-Final",
      "ABACUS — Semi-Final",
      "ABACUS — Final",
      "ABACUS — Tie-Breaker",
    ],
    "stored sort order is preserved end to end",
  );
  for (const p of group.phases) assert.equal(p.exams.length, 1);
});

/* ------------------------------------------------------------------------- *
 * Scenario 3 — several exams in the same phase
 * ------------------------------------------------------------------------- */

test("scenario 3: several papers in one phase share one bucket and are not deduplicated", () => {
  const rows = [
    exam({ id: "s1", grade: "Grade 3", phase: PHASES.qf }),
    exam({ id: "s2", grade: "Grade 3", phase: PHASES.qf }),
    exam({ id: "s3", grade: "Grade 3", phase: PHASES.qf }),
  ];
  const [group] = groupCompetitions(rows);
  assert.equal(group.phases.length, 1);
  assert.equal(group.phases[0].exams.length, 3);
  assert.deepEqual(group.phases[0].exams.map((e) => e.id), ["s1", "s2", "s3"]);
});

/* ------------------------------------------------------------------------- *
 * Scenario 4 — exams with no assigned phase
 * ------------------------------------------------------------------------- */

test("scenario 4: an unphased paper is shown as Unstaged, counted, and never filed under a round", () => {
  const rows = [
    exam({ id: "u1", grade: "Grade 2", phase: PHASES.fin }),
    exam({ id: "u2", grade: "Grade 2", phase: null, link: [] }),
  ];
  const [group] = groupCompetitions(rows);
  assert.equal(group.total, 2, "the unstaged paper still counts toward the event");
  assert.equal(group.unstaged.length, 1);
  assert.equal(group.unstaged[0].id, "u2");
  assert.ok(
    !group.phases.some((p) => p.exams.some((e) => e.id === "u2")),
    "an unphased paper must not inherit a phase from its event",
  );
  // Nothing is lost: what the reader can see equals the total.
  const visible = group.phases.reduce((n, p) => n + p.exams.length, 0) + group.unstaged.length + group.ambiguous.length;
  assert.equal(visible, group.total);
});

/* ------------------------------------------------------------------------- *
 * Scenario 5 — several academic years / editions
 * ------------------------------------------------------------------------- */

test("scenario 5: the same competition in two academic years stays in two separate editions", () => {
  const rows = [
    exam({ id: "y1", eventId: EVENT_ABACUS, year: "2026/2027", grade: "Grade 5", phase: PHASES.fin }),
    exam({ id: "y2", eventId: EVENT_2027, year: "2027/2028", grade: "Grade 5", phase: PHASES.elim }),
  ];
  const groups = groupCompetitions(rows);
  assert.equal(groups.length, 2, "two events, two editions");
  const editions = groups.map((g) => g.edition).sort();
  assert.deepEqual(editions, ["2026/2027", "2027/2028"]);
  for (const g of groups) assert.equal(g.total, 1);
});

/* ------------------------------------------------------------------------- *
 * Scenario 6 — exams from different organisations
 * ------------------------------------------------------------------------- */

test("scenario 6: organisations do not leak into each other's competition groups", () => {
  const rows = [
    exam({ id: "o1", org: ORG_OAK, grade: "Grade 5", phase: PHASES.fin }),
    exam({ id: "o2", org: ORG_DEMO, grade: "Grade 5", phase: PHASES.elim }),
  ];
  // Grouping is per event; the page's tenant pin is what separates them. Here we
  // assert the grouping does not itself invent a merge of two tenants' papers.
  const [group] = groupCompetitions(rows);
  assert.equal(group.phases.length, 2, "a quarter-final and a final are not merged");
  const ids = group.phases.flatMap((p) => p.exams.map((e) => e.id)).sort();
  assert.deepEqual(ids, ["o1", "o2"]);
  for (const p of group.phases) {
    const orgs = new Set(p.exams.map((e) => e.organization_id));
    assert.equal(orgs.size, 1, "one phase bucket never mixes tenants");
  }
});

/* ------------------------------------------------------------------------- *
 * Scenario 7 — ambiguous or incomplete phase relationships
 * ------------------------------------------------------------------------- */

test("scenario 7a: two phase links for one paper is ambiguity, not a choice between them", () => {
  const row = exam({
    id: "amb1",
    grade: "Grade 5",
    link: [
      { phase_id: PHASES.sf.id, class_id: "cls-Grade 5", competition_event_phases: phaseRow(EVENT_ABACUS, PHASES.sf) },
      { phase_id: PHASES.fin.id, class_id: "cls-Grade 5", competition_event_phases: phaseRow(EVENT_ABACUS, PHASES.fin) },
    ],
  });
  const verdict = attributePhase(row);
  assert.equal(verdict.kind, "ambiguous");

  const [group] = groupCompetitions([row]);
  assert.equal(group.ambiguous.length, 1);
  assert.equal(group.phases.length, 0, "no phase is invented from two candidates");
  assert.equal(group.total, 1);
});

test("scenario 7b: a phase link pointing at a different event is refused", () => {
  const row = exam({
    id: "amb2",
    eventId: EVENT_ABACUS,
    grade: "Grade 5",
    link: [
      {
        phase_id: PHASES.fin.id,
        class_id: "cls-Grade 5",
        competition_event_phases: phaseRow(EVENT_G9, PHASES.fin),
      },
    ],
  });
  assert.equal(attributePhase(row).kind, "ambiguous");
});

test("scenario 7c: a phase class staged for a different grade is refused", () => {
  const row = exam({
    id: "amb3",
    grade: "Grade 5",
    phase: PHASES.sf,
    link: [
      {
        phase_id: PHASES.sf.id,
        class_id: "cls-Grade 9",
        classes: { name: "Grade 9" },
        competition_event_phases: phaseRow(EVENT_ABACUS, PHASES.sf),
      },
    ],
  });
  assert.equal(attributePhase(row).kind, "ambiguous");
});

test("scenario 7d: a link with no phase row is incomplete, not Unstaged", () => {
  const row = exam({
    id: "amb4",
    grade: "Grade 5",
    link: [{ phase_id: "ph-missing", class_id: "cls-Grade 5", competition_event_phases: null }],
  });
  const verdict = attributePhase(row);
  assert.equal(verdict.kind, "ambiguous", "an unreadable phase is not the same as no phase");
});

/* ------------------------------------------------------------------------- *
 * The regression that must fail under the previous implementation
 * ------------------------------------------------------------------------- */

test("REGRESSION: the old event-level read misattributes exactly the papers this fix corrects", () => {
  const rows = [
    exam({ id: "p1", grade: "Grade 2", phase: PHASES.elim }),
    exam({ id: "p2", grade: "Grade 2", phase: PHASES.qf }),
    exam({ id: "p3", grade: "Grade 2", phase: PHASES.sf }),
    exam({ id: "p4", grade: "Grade 2", phase: PHASES.fin }),
    exam({ id: "p5", grade: "Grade 10", phase: PHASES.elim }),
    exam({ id: "p6", grade: "Grade 10", phase: PHASES.fin }),
  ];

  // Decorate with the OLD select so `legacy` sees what it used to see.
  const legacyRows = rows.map((r) => ({
    ...r,
    competition_events: legacyEventEmbed(r.event_id),
    competition_phase_classes: undefined,
  }));

  const legacyGroups = legacy(legacyRows);
  const legacyBuckets = [...legacyGroups.values()][0].phases;
  assert.equal(legacyBuckets.size, 1, "the old code put every paper in ONE phase");
  assert.deepEqual([...legacyBuckets.keys()], ["elimination"]);
  assert.equal(legacyBuckets.get("elimination").length, 6, "all six papers collapsed into Elimination");

  // The new code must not reproduce that.
  const [group] = groupCompetitions(rows);
  // Six buckets, not four: four rounds × two grades. Grade 2 has a final and
  // Grade 10 has a final, and merging them would hide one of them.
  assert.equal(group.phases.length, 6, "elimination, quarter-final, semi-final and final, per grade");
  // Two final buckets, one per grade — so find them by their papers, not by id.
  const finalBuckets = group.phases.filter((p) => p.title === "ABACUS — Final");
  assert.equal(finalBuckets.length, 2, "Grade 2 and Grade 10 each have a final");
  assert.deepEqual(
    finalBuckets.flatMap((p) => p.exams.map((e) => e.id)).sort(),
    ["p4", "p6"],
    "both papers in the final are under the final",
  );
  assert.ok(
    !group.phases.some((p) => p.sort === 1 && p.exams.length === 6),
    "the cross-product collapse is gone",
  );
});

test("REGRESSION: the phase array is never resolved by index", () => {
  // Guard against the specific mechanism: taking [0] of the event's phases.
  // A paper in the final must resolve to the final even when the event has five
  // rounds and the final is last in the array.
  const row = exam({ id: "z1", grade: "Grade 5", phase: PHASES.tb });
  row.competition_events[0].competition_event_phases = [PHASES.elim, PHASES.qf, PHASES.sf, PHASES.fin, PHASES.tb];
  const verdict = attributePhase(row);
  assert.equal(verdict.kind, "attributed");
  assert.equal(verdict.sort, 5);
  assert.equal(verdict.title, "ABACUS — Tie-Breaker");
});

test("REGRESSION: attributePhase never consults the event's phase list", () => {
  // Same paper, with the event embed carrying a DIFFERENT event's phases or none
  // at all: the answer must be identical, because the answer comes from the link.
  const withPhases = exam({ id: "same", grade: "Grade 5", phase: PHASES.fin });
  const withoutPhases = exam({ id: "same", grade: "Grade 5", phase: PHASES.fin });
  delete withoutPhases.competition_events[0].competition_event_phases;
  withoutPhases.competition_events = [{ name: "ABACUS MENTAL MATH COMPETITION" }];
  assert.deepEqual(attributePhase(withPhases), attributePhase(withoutPhases));
});

/* ------------------------------------------------------------------------- *
 * Invariants across every scenario at once
 * ------------------------------------------------------------------------- */

test("INVARIANT: every examination appears exactly once across all buckets", () => {
  const rows = [
    exam({ id: "i1", grade: "Grade 2", phase: PHASES.elim }),
    exam({ id: "i2", grade: "Grade 2", phase: PHASES.fin }),
    exam({ id: "i3", grade: "Grade 7", phase: PHASES.sf }),
    exam({ id: "i4", grade: "Grade 7", phase: null, link: [] }),
    exam({ id: "i5", eventId: EVENT_G9, grade: "Grade 9", phase: PHASES.qf }),
    exam({ id: "i6", eventId: EVENT_2027, year: "2027/2028", grade: "Grade 5", phase: PHASES.fin }),
    exam({
      id: "i7",
      grade: "Grade 5",
      link: [
        { phase_id: PHASES.sf.id, class_id: "cls-Grade 5", competition_event_phases: phaseRow(EVENT_ABACUS, PHASES.sf) },
        { phase_id: PHASES.fin.id, class_id: "cls-Grade 5", competition_event_phases: phaseRow(EVENT_ABACUS, PHASES.fin) },
      ],
    }),
  ];

  const groups = groupCompetitions(rows);
  const seen = [];
  for (const g of groups) {
    for (const p of g.phases) seen.push(...p.exams.map((e) => e.id));
    seen.push(...g.unstaged.map((e) => e.id));
    seen.push(...g.ambiguous.map((e) => e.id));
    // The group total equals what is visible under it.
    const visible = g.phases.reduce((n, p) => n + p.exams.length, 0) + g.unstaged.length + g.ambiguous.length;
    assert.equal(visible, g.total, `group ${g.name} total matches its visible papers`);
  }
  assert.equal(seen.length, rows.length, "no duplicates, no omissions");
  assert.deepEqual([...seen].sort(), rows.map((r) => r.id).sort());
});

test("INVARIANT: a bucket is keyed by phase id, so equal phase_keys from two rounds never merge", () => {
  // Two distinct phase rows that happen to share a phase_key (a real possibility
  // across editions or grades). They are different rounds and must stay apart.
  const twinA = { id: "ph-twin-a", phase_key: "final", title: "Final (2026 A)", sort: 4 };
  const twinB = { id: "ph-twin-b", phase_key: "final", title: "Final (2026 B)", sort: 4 };
  const rows = [
    exam({ id: "t1", grade: "Grade 5", phase: twinA }),
    exam({ id: "t2", grade: "Grade 5", phase: twinB }),
  ];
  const [group] = groupCompetitions(rows);
  assert.equal(group.phases.length, 2, "same key, different round, different bucket");
  assert.deepEqual(group.phases.map((p) => p.title).sort(), ["Final (2026 A)", "Final (2026 B)"]);
});
