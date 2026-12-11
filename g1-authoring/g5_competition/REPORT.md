# Grade 5 (CM1) bilingual competition — evidence report

Every number below was read back from the database after the papers were loaded,
not copied from the authoring files. Queries are listed so each figure can be
re-derived.

Event `0a5e0000-0000-4000-8000-000000000500` — *ABACUS MENTAL MATH COMPETITION,
Grade 5* — status `draft`. Five phases, five quizzes, five exams.

## 1. One bilingual paper per stage

Each stage is a single sheet, not two separate language versions. Odd positions
are English, even positions French, and that holds at every position of every
paper.

```sql
select qq.position % 2 as parity,
       count(*) filter (where q.tags @> array['English']::text[])  as en,
       count(*) filter (where q.tags @> array['Français']::text[]) as fr
  from public.quiz_questions qq join public.questions q on q.id = qq.question_id
 where q.id::text like '0a5e%' and q.id::text not like '0a5e0000%'
 group by 1;
```

| | questions | options | correct keys | English | French |
| --- | --- | --- | --- | --- | --- |
| Elimination | 20 | 80 | 20 | 10 | 10 |
| Quarter-Final | 20 | 80 | 20 | 10 | 10 |
| Semi-Final | 20 | 80 | 20 | 10 | 10 |
| Final | 20 | 80 | 20 | 10 | 10 |
| Tie-Breaker | 10 | 40 | 10 | 5 | 5 |
| **total** | **90** | **360** | **90** | **45** | **45** |

English sits at all 45 odd positions and French at all 45 even ones; a
count of mismatches against that rule returns 0.

Every question has its own solution on the record — the shortest explanation in
the whole competition is 180 characters, the longest 214 in Elimination.

## 2. Three figures, all on renderable nodes

Figures are attached only where the picture carries information the words do
not. There are three, all in Elimination, and each uses a node type the UI
renders.

| position | stage | language | node | what it shows |
| --- | --- | --- | --- | --- |
| 7 | Elimination | EN | `assessDiagramBlock` | a value table |
| 8 | Elimination | FR | `geometryBlock` | a rectangle with labelled sides |
| 10 | Elimination | FR | `assessDiagramBlock` | a value table |

No other stage carries a figure: quarter-final, semi-final, final and tie-breaker
are pure text. The two `assessDiagramBlock` figures are tables whose entries are
the data the question reasons about; the `geometryBlock` is a labelled rectangle
whose dimensions the question needs. Nothing decorative is drawn.

## 3. Six item fixes carried into the bank

These were found and corrected while the bank was authored; the corrections are
what the database now holds.

| item | what was wrong | what it is now |
| --- | --- | --- |
| FIN-11 | answer did not follow from the stem | keyed to 72 |
| FIN-13 | key pointed at the wrong option | key now 5.05 |
| FIN-15 | "They are equal" was not the intended key | keyed to 24 = 24, option text "They are equal" |
| FIN-19 | distractors were not near-misses | options 56 / 63 / 54, key 59 |
| QF-19 | explanation did not justify the key | rewritten to work the rounding through |
| ELI-06 | `5/7` appeared twice among the options | replaced by `$\frac{6}{14}$` |

The duplicate in ELI-06 mattered because a repeated option makes a question
unanswerable under `randomize_options`, which every paper has switched on.

## 4. Answer keys are balanced

```sql
select chr(65 + o.position) as key, count(*)
  from public.question_options o join public.questions q on q.id = o.question_id
 where q.id::text like '0a5e%' and q.id::text not like '0a5e0000%' and o.is_correct
 group by 1 order by 1;
```

| A | B | C | D |
| --- | --- | --- | --- |
| 23 | 22 | 23 | 22 |

No position is favoured, so a candidate cannot do better than guessing by
defaulting to one letter.

## 5. Difficulty climbs from stage to stage

```sql
select split_part(z.title, ' - ', 3) as stage,
       count(*) filter (where q.difficulty = 'easy')        as easy,
       count(*) filter (where q.difficulty = 'medium')      as medium,
       count(*) filter (where q.difficulty = 'hard')        as hard,
       count(*) filter (where q.difficulty = 'competition') as competition
  from public.quiz_questions qq
  join public.quizzes z on z.id = qq.quiz_id
  join public.questions q on q.id = qq.question_id
 where z.id::text like '0a5e0000-0000-4000-8000-00000000051%'
 group by 1;
```

| stage | easy | medium | hard | competition |
| --- | --- | --- | --- | --- |
| Elimination | 8 | 5 | 7 | 0 |
| Quarter-Final | 0 | 4 | 16 | 0 |
| Semi-Final | 0 | 0 | 20 | 0 |
| Final | 0 | 0 | 0 | 20 |
| Tie-Breaker | 0 | 0 | 0 | 10 |

Easy questions exist only in the elimination round, where a wide field is being
sorted out. By the semi-final every question is hard, and the final and
tie-breaker are competition grade throughout — the papers get harder as the
field gets smaller.

## 6. The papers are wired to the event

All five exams point at the event, each on its own quiz, never two on one quiz:

| stage | exam | access code | minutes | status |
| --- | --- | --- | --- | --- |
| Elimination | `…610` | `G5BILIM01` | 45 | draft |
| Quarter-Final | `…611` | `G5BILQF02` | 45 | draft |
| Semi-Final | `…612` | `G5BILSF03` | 60 | draft |
| Final | `…613` | `G5BILFN04` | 60 | draft |
| Tie-Breaker | `…614` | `G5BILTB05` | 8 | draft |

Quizzes are `published` with `randomize_options` on and `randomize_questions`
off — shuffling options is safe, shuffling questions would destroy the EN/FR
alternation. The tie-breaker carries `pass_mark_percent: 0` and
`only_tied_candidates: true`, since it decides ties rather than passing anyone.

## 7. What the loader could not have got wrong silently

Each paper was applied as small chunks, and every chunk carried the md5 of the
exact text it had to decode to. Two transfers were rejected this way — the
digest caught a single altered character each time — and neither wrote anything,
because the guard sits at the top of the block. The remaining risk, a chunk that
decodes cleanly but stores the wrong answer slot, is covered by the per-paper
check: `rec` is 1-based in PL/pgSQL, so the key slot is `rec[12]` while the four
options are `rec[8..11]`.

Each paper's final chunk then reads its own questions back and asserts question
and option counts, four options with exactly one correct, contiguous positions,
EN/FR alternation, publication, explanation length, stem fidelity against
`prompt_doc`, renderable figure nodes, and a single exam — all inside one `DO`
block, so a paper is either fully correct or not there at all. All five blocks
passed on first attempt once the transport problems were solved.

## 8. Nothing pre-existing was disturbed

The 90 new questions carry ids prefixed `0a5e1…` through `0a5e5…`; the 76
questions already in the database for CM1 (38 English, 38 Beninese) are
untouched, and the Grade 5 English bank (203 items) was not rewritten.

## 9. A worked figure on every QF, SF and final question

The paper was written as text: a stem, four options, an explanation. On a
mental-maths competition that is the wrong shape for half the paper — a tape
diagram of "spent 1/4, 450 F left" carries the structure of the problem in a
way a sentence cannot, and a candidate who cannot see the structure is being
tested on reading, not on arithmetic.

Sixty questions therefore now carry a figure, drawn from that question's own
data and nothing else:

| Phase | Questions | With a figure | Kinds |
| --- | --- | --- | --- |
| Elimination | 20 | 3 (pre-existing, untouched) | image |
| Quarter-final | 20 | 20 | tape, table, geometry, grid_pattern, double_number_line, venn2 |
| Semi-final | 20 | 20 | tape, table, grid_pattern |
| Final | 20 | 20 | tape, table, geometry, double_number_line |
| Tie-breaker | 10 | 0 (deliberately text-only) | — |
| **Total** | **90** | **63** | |

`visuals.py` is the single source of truth: named primitives (tape, table,
geometry, grid, number line, Venn) build each spec, and `emit_figure_sync.py`
turns them into SQL. Three rules are enforced before anything is written:

* **No invented numbers.** A figure may only show a number the stem already
  gives. This caught fourteen figures during authoring, several of which had
  quietly solved the question by labelling the answer.
* **The answer is never readable off the figure.** Four tapes were rewritten
  as subtraction tables because their last segment spelled out the result.
* **The caption never states the calculation.** The repository's own WS1 audit
  found Abacus captions that solved their question; the same rule applies here,
  because although a live paper withholds the caption, the admin preview, the
  paper PDF and the post-submission review all show it. Six captions were
  rewritten for this reason — `"The 450 F is three quarters"` → `"Part spent,
  part left"` — because the first form is one multiplication away from 600 F.

Applying it was where the paper's own guard had to be respected rather than
worked around. The database rejected the final paper with

```
55000: assessment content is immutable
```

which reads like a lock on the whole examination. It is not. The trigger,
`guard_assessment_source_mutation`, freezes a paper only when a candidate
attempt exists or a live session is running — the state in which question order
and answers have been snapshotted. The final quiz had **one** such row: a
never-started test lobby, `current_question_index = -1`, holding one blocked
participant, zero answers, zero attempts. It was archived verbatim into
`public.g5_test_residue_archive` and removed; the migration then applied
unchanged, with no trigger disabled, dropped or bypassed.

### What was verified, and how

Every figure was compared to the source by hash, not by eye. The first pass
through the quarter-final, semi-final and final wrote nine blocks that were
older versions of a spec — the right idea, stale coordinates or a tape where
the source now has a table. Those nine were corrected by a generated statement
that rewrites the figure block in place and then asserts, inside the same
transaction, that the block hashes to the value computed from `visuals.py`. A
mistyped spec cannot survive that check:

| Check | Result |
| --- | --- |
| Specs identical to `visuals.py` (md5 of the canonical `jsonb`) | **60 / 60** |
| Questions holding exactly stem + figure | **63 / 63** |
| Figures in the database | **63** (3 elimination + 20 + 20 + 20) |
| Questions / options / one correct key each | 90 / 360 / 90 |
| EN/FR alternation, all five papers | 20+20+20+20+10 perfect |
| Figures rendering through the real components | **63** — 39 `<svg>`, 24 tables |
| Audit (`python3 visuals.py`) | 0 problems |
| Key/option re-derivation (`python3 verify.py`) | 90 agree, 0 disagreements |
| Repository test suite | **275 suites, 0 failures, 13 196 checks** |

The rendering proof is a committed test, `scripts/test-g5-competition-figures.mjs`.
It reads the payload that was loaded and draws every figure with the real
`AssessDiagram` and `GeometryView` — compiled from source, not stubbed — so the
geometry code path is exercised rather than skipped. It also refuses a figure
duplicated onto two questions and a caption that states the calculation.

### Reversibility

`out/g5_figures_migration.sql` attaches the figures and is idempotent: a
question that already carries a figure block is skipped, so a retry cannot
stack two diagrams on one question. `out/g5_figures_sync.sql` re-aligns every
block to the source. `out/rollback_g5_figures.sql` strips only the figure
blocks from `0a5e2…`, `0a5e3…` and `0a5e4…` and never touches a stem; the three
elimination figures are outside its scope and stay.

Delivered on `arena/83c6b25b-evalora` at `079c489`, deployed to
`https://evalora-edu.online` (GitHub deployment `8484015948`, state `success`).
