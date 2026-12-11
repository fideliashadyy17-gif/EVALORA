# Grade 1 (CI) Abacus Mental Math Competition — Rebuild Acceptance Report

Date: 2026-12-09
Branch: `arena/83c6b25b-evalora`
Supabase project: `nqxqisjtbfsratgztmch`
Event: `8912ac87-2004-9297-8ef7-3d6f790c7b6b` — Abacus Mental Math Competition

## What was rebuilt

The full five-paper competition for Grade 1 (CI): 90 questions, 45 English and
45 French, strictly alternating English at every odd position. Content is drawn
only from the two Grade 1 areas of competence verbatim — the English Programme
submission (`17785358-6528-40ee-aab2-6245ae8508ea`) and the Beninese Programme
submission (`baacf696-883d-4042-b8f7-91f557ae778b`).

| Phase | Paper (quiz) | Questions | Options | Visuals |
|---|---|---|---|---|
| Elimination | `61e3214e-4060-6b1b-b078-7ff68821b95a` | 20 | 80 | 12 |
| Quarter-Final | `020cb4e0-3d90-33a5-6153-f7161f2eb8aa` | 20 | 80 | 17 |
| Semi-Final | `c6417ad1-0968-17af-6c76-424de725be43` | 20 | 80 | 16 |
| Final | `fce05dd0-1335-4703-ae44-1930d832121f` | 20 | 80 | 16 |
| Tie-Breaker | `5dc4de25-31c0-6d95-ae6b-382982a6a52d` | 10 | 40 | 8 |
| **Total** | | **90** | **360** | **69** |

Difficulty progresses medium → hard → competition across the rounds, and every
paper mixes the reading, comparison, place-value and addition objectives from
the source topics.

## Authoring and deployment toolchain

- `lib.py` — diagram builders (`counters`, `counter_groups`, `number_line`,
  `table`, `tape`, `shape_spec`) plus `validate()` and `check_phase_order()`.
- `eli.py`, `qf.py`, `sf.py`, `fin.py`, `tb.py` — the five papers.
- `codec.py` — lossless compact visual codes (`C:`, `CT:`, `G:`, `GT:`, `L:`,
  `LT:`, `T:`, `S:`) with an 85-visual `selftest()`.
- `build.py` — compiles the modules to `out/questions.json`; refuses to build
  if `validate()` reports any problem, and strips authoring-only recipe tags.
- `emit_apply.py` — the deployment path. Emits one single-statement,
  self-verifying `DO` block per phase, small enough to pass through the
  Supabase connector in one call.
- `emit_sql.py` — bulk whole-competition SQL, kept for local review only; at
  250 KB it is deliberately *not* the deployment path.
- `audit.py` — independent auditor, including the answer-leakage check.
- `out/create_helper.sql` — the verified block promoted to the temporary
  `public.g1_rebuild_paper(...)` function used to apply all five papers.
  **This helper has been dropped from production** — the migration
  `g1_drop_helper` removed it, and `pg_proc` confirms zero `g1_*` functions
  remain.

## Safeguards honoured

- **No infrastructure touched.** Event, 5 phases, 5 papers, 5 exams, 5
  phase-class links and class CI are all still in place. Post-deployment
  verification: 5 phases, 5 phase-class links, 84 exams overall.
- **No student data lost.** The apply function fails closed if any
  `exam_answers`, `question_usage` or `exam_candidates` row exists for a paper.
  Question rows were updated in place, so existing UUIDs were preserved rather
  than deleted and reinserted. `exam_answers` still holds 6,332 rows.
- **No schema debris.** The temporary helper is gone.

## Independent production verification

Re-read straight from PostgreSQL after all five applies:

- Counts 20 / 20 / 20 / 20 / 10, 20 / 20 / 20 / 20 / 10 distinct questions.
- 360 options in total; every question has exactly one `is_correct`.
- 90 / 90 questions `status = 'published'` and carry a `prompt_doc`.
- 45 English (`curriculum = 'english'`), 45 French (`curriculum = 'beninese'`).
- Position-by-position alternation verified per paper, for all five:
  `EN FR EN FR …` with English at every odd position.
- Diagram specs stored intact: `shape_pattern`, `double_number_line` and
  `table` kinds, with column counts, number-line ticks and group labels
  round-tripping exactly through the compact codec.

## Paper settings

The papers now alternate language question by question, so each exam's
`settings.language` was set to `"auto"` — the product's "detect from the paper"
value — instead of the stale `"bilingual"` label.

`settings.randomize_questions` was pinned to `false` on all five exams. The
admin form ships that checkbox both `defaultChecked` and mislabelled ("Enable
LiveKit video proctoring"), so a later organizer re-save could have silently
shuffled the 20 questions and destroyed the English/French rhythm. Unset already
meant authored order, and it is now explicit.

## Audit result

```
questions: 90    options: 360    english: 45    french: 45
with a visual: 69    with option art: 4    structural problems: 0
arithmetic items re-derived: 5    failures: 0
visuals that would be clipped or off-frame: 0
pictures that show the answer: 0
```

Two same-wording pairs are reported informationally and are intentional
template drills with different objectives and different numbers — they are not
duplicate content:

- `G1C-ELI-14` ("4 + 1", objective *Ajouter 1*) and `G1C-ELI-16` ("7 + 0",
  objective *Ajouter 0*), same paper, different sub-topics.
- `G1C-SF-03` (8 + 9 near-doubles) and `G1C-QF-09` (6 + 7 doubles), different
  papers, so no candidate ever sits both.

## Defects fixed before deployment

Duplicate QF-10 versus ELI-12; answer leakage into the stem on QF-12, FIN-06,
FIN-13 and FIN-19; duplicate stems or table formats on SF-06, SF-16, SF-17,
QF-19, TB-06 and TB-07; joke distractors (`70`, `400`, `205`, `74`,
`[5, 10, 20, 100]`) replaced with plausible near-misses.

## Preserved deliverable

The 76-page Grade 1 CI English Mathematics question bank PDF is frozen at commit
`a0f2bba`:
`docs/question-banks/grade-1/Grade-1-CI-English-Mathematics-Question-Bank-200-Questions.pdf`
SHA-256 `ee41d7cce85a9384be088b25ea9eaca479a25f1a4bb07c2dacaf6413eed9230f`.

## Production migrations

`g1_rebuild_helper`, `g1_elimination_apply`, `g1_quarter_final_apply`,
`g1_semi_final_apply`, `g1_final_apply`, `g1_tie_breaker_apply`,
`g1_exam_settings_lock`, `g1_drop_helper`.
