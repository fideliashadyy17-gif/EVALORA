# Competition phase attribution: the defect, the fix, the evidence

## The defect

`CompetitionBrowser` showed which phase a competition paper belonged to by
reading the **event's** phase list:

```
competition_events → competition_event_phases(phase_key, title, sort)
```

Phases hang off the *event* (`competition_event_phases.event_id`), with one row
per round, shared by every grade. Resolving that array to a single phase with
`one()` — which takes index 0, and index 0 is the earliest round — attributed
every paper in an event to **Elimination**.

This is not an approximation. It is a cross-product error: the query returns the
event's rounds, and nothing in that response says which one a paper is in.

### Measured on production before the fix

```
competition exams   40
attributed          39   (1 paper has no phase class)
would be wrong      21   (52.5% of the bucket)
```

Two of the three events were wrong in 80% of their rows; the third was single-
phase and happened to be right.

| event | papers | old logic claimed | truth |
|---|---|---|---|
| ABACUS MENTAL MATH COMPETITION | 20 across 5 rounds | all Elimination | 5 rounds × 4 grades |
| ABACUS — GRADE 9 | 5 across 5 rounds | all Elimination | 5 distinct rounds |
| Oak Mental Math Competition | 14, one round | Elimination | Elimination ✓ |

## The relationship the schema already had

```
competition_phase_classes
  exam_id   → exams.id                      (FK, unique per exam after this change)
  phase_id  → competition_event_phases.id
  class_id  → classes.id
```

One row per *(phase × grade)*, carrying **both** the phase and the exam. The exam
therefore names its own round. Production integrity is exact:

```
phase-class rows linked to an exam          39
rows whose class_id disagrees with the exam  0
rows whose event_id disagrees with the exam  0
exams linked to more than one phase class    0
```

No title matching, no "closest sort", no heuristic anywhere.

## What changed

**`supabase/migrations/20261211090000_competition_phase_attribution_index.sql`**
— additive only, no table, column or row touched:

- `phase_classes_exam_idx` on `competition_phase_classes(exam_id)`. The table was
  indexed on `(phase_id, class_id)` and `class_id`, but not `exam_id` — so the
  reverse embed scanned the whole link table once per row on the page. Now the
  per-exam lookup is an `Index Scan` (verified: `Execution Time: 0.118 ms`).
- `phase_classes_one_exam_idx`, a partial unique index on `exam_id`, making "one
  phase per examination" a database fact. If two links ever pointed at one paper
  the browser could show it under two rounds and could not say which is true.

**`src/lib/examCompetitionGroups.ts`** — `attributePhase()` reads the exam's own
link and returns one of three verdicts:

| verdict | when | shown as |
|---|---|---|
| `attributed` | exactly one link, phase readable, event and grade agree | the real round |
| `unstaged` | no link | **Unstaged**, counted |
| `ambiguous` | two links, unreadable phase, or event/grade disagreement | **Needs attention**, counted, never filed |

`groupCompetitions()` buckets by `phase_id` + grade — never by `phase_key` — so
two rounds that share a key stay apart, and two grades sharing a round stay apart.

**`CompetitionBrowser.tsx`** renders the grade pill on each bucket, plus the
Unstaged and Needs-attention sections, both with counts, so the event total always
equals what the reader can see.

**`examBrowserQuery.ts`** embeds the real chain in both list literals:

```
competition_events(name, academic_years(name)),
competition_phase_classes(phase_id, class_id, classes(name),
                          competition_event_phases(phase_key, title, sort, event_id))
```

## Evidence

**Rendered** — `artifacts/exam-browser/competitions-desktop-1440.png`. The
fixture holds two grades × four rounds plus an unstaged paper and a contradictory
link:

```
ABACUS MENTAL MATH COMPETITION  2026/2027   6 phases  8 papers  1 unstaged
  Elimination Round  Grade 7 — MYP 2   1 paper   ABACUS — Grade 7 — Elimination Round
  Elimination Round  Grade 8 — MYP 3   1 paper   ABACUS — Grade 8 — Elimination Round
  Quarter-Final      Grade 7 — MYP 2   1 paper   ABACUS — Grade 7 — Quarter-Final
  Quarter-Final      Grade 8 — MYP 3   1 paper   ABACUS — Grade 8 — Quarter-Final
  Semi-Final         Grade 7 — MYP 2   1 paper   ABACUS — Grade 7 — Semi-Final
  Final              Grade 7 — MYP 2   1 paper   ABACUS — Grade 7 — Final
  Unstaged                             1 paper   ABACUS — Grade 2 — not yet staged
  Needs attention                      1 paper   ABACUS — Grade 9 — link needs attention
Oak International School Mental Math Competition   4 phases  4 papers
  Elimination Round / Quarter-Final / Semi-Final / Final, CE1, one paper each
```

Twelve papers, twelve buckets, each paper under its own round, the final under
Final.

**Regression** — `scripts/test-competition-phase-attribution.mjs`, 15 tests. It
contains the **old implementation verbatim** and asserts it collapses all six
fixture papers into one Elimination bucket, then asserts the new code does not.
Mutating `attributePhase` back to the event-level read makes the suite fail:

```
# pass 14  # fail 1     ← with the old behaviour restored
# pass 15  # fail 0     ← with the fix
```

**Database** — the reverse embed and the index are proven in SQL above; the
production partition reconciles exactly (40 = 39 attributed + 1 unstaged, 0
linked twice).

## Test scenarios from the brief

| # | scenario | covered by |
|---|---|---|
| 1 | one event, several grades, several phases | `scenario 1` (8 buckets) |
| 2 | one grade, multiple sequential phases | `scenario 2` (5 rounds in order) |
| 3 | several exams in the same phase | `scenario 3` |
| 4 | exams with no assigned phase | `scenario 4` (Unstaged, still counted) |
| 5 | multiple academic years / editions | `scenario 5` |
| 6 | exams from different organisations | `scenario 6` (no cross-tenant bucket) |
| 7 | ambiguous / incomplete relationships | `scenario 7a–7d` |
| — | every exam appears exactly once | `INVARIANT` test |
| — | old behaviour must fail | `REGRESSION` tests |

## What was deliberately not done

No phase was recreated or reordered. No examination, candidate, attempt, score or
competition result was written. The 1 paper with no phase class stays unstaged
rather than being assigned a plausible round. `competition_events` was not
duplicated.
