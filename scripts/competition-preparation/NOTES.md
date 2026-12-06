# EVALORA Competition Preparation Workbooks — build notes

Single source of truth for this build. Extracted 2026-12-06 from Supabase
project `nqxqisjtbfsratgztmch` (production) and from this repository.

## 1. Eligibility — classes with an operational competition

Two competition events exist in `competition_events`:

| Event | Classes (via `competition_phase_classes`) | Phases |
|---|---|---|
| `ABACUS MENTAL MATH COMPETITION` (draft) | CP, CE1, Grade 7 — MYP 2, Grade 10 — MYP 5 | elimination, quarter_final, semi_final, final, tie_breaker |
| `Oak International School Mental Math Competition` (draft; elimination phase **open**) | KG, CI, CP, CE1, CE2, CM1, Grade 6/CM2 — MYP 1, Grade 7, Grade 8, Grade 9, Grade 10, Grade 11, Grade 12, Grade 13 | elimination, semi_final, grand_final |

Union = **14 classes in competition scope**.
(Abacus event ⊂ Oak event.)

## 2. AOC compositions available (round `abacus-mental-maths-2026-2027`, status open)

13 approved submissions, 46 topics total. Topic title/description quoted verbatim
from `competition_submission_topics`.

| Class (grade) | Class label | Subject | Teacher | # AOCs |
|---|---|---|---|---|
| KG | KG | french_maths | HOUNGBEDJI ROSALINE | 1 |
| Grade 1 | CI | french_maths | AKODOGBO Thimoté | 1 |
| Grade 2 | CP | english_maths | Arhewoh Amanda | 4 |
| Grade 2 | CP | french_maths | Jérémia Azandegbe | 6 |
| Grade 3 | CE1 | english_maths | Ifeanyi Chidinma Joy | 1 |
| Grade 3 | CE1 | french_maths | Mr Elias | 6 |
| Grade 5 | CM1 | english_maths | NWACHUKWU GLADYS | 1 |
| Grade 6 | Grade 6 / CM2 — MYP 1 | english_maths | Oluwole Ayokunmi Esther | 6 |
| Grade 7 | Grade 7 — MYP 2 | english_maths | Mr SADIKOU | 3 |
| Grade 7 | Grade 7 — MYP 2 | french_maths | GAMBA ABDEL AFIS | 4 |
| Grade 9 | Grade 9 — MYP 4 | english_maths | Mr SADIKOU | 6 |
| Grade 10 | Grade 10 — MYP 5 | english_maths | Mr SADIKOU | 3 |
| Grade 10 | Grade 10 — MYP 5 | french_maths | GAMBA ABDEL AFIS | 4 |

**Eligible classes (competition ∧ composition) = 9:** KG, Grade 1, Grade 2,
Grade 3, Grade 5, Grade 6, Grade 7, Grade 9, Grade 10.

**In competition scope but NO composition (report, do not invent):**
Grade 4 (CE2), Grade 8, Grade 11, Grade 12, Grade 13.

Totals: 9 PDFs · 46 AOCs · 200 questions/AOC = **9,200 questions**.

## 3. AOC topic lists (verbatim)

See `registry.py` — every topic title/description is stored there exactly as
submitted. Language of each subject composition must be preserved
(en → English section, fr → French section).

## 4. Originality corpus

`corpus/existing_structures_part{1,2,3}.tsv` = every distinct normalised stem of
the 1,396 competition-phase questions (461 non-counting structures, format
`count<TAB>structure`). Normalisation (must match Python `normalize()` in
`engine/common.py` exactly):

```
replace chr(9),chr(10),chr(13) → space ; collapse runs of spaces → one
lower() ; regex [0-9]+ → N
```

The remaining 176 structures (85 EN + 91 FR) are emoji counting / group
comparison items — see `corpus/counting_family_notes.md`.
Tie-breaker pack (40 questions, `docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md`)
is also checked at validation time.

## 5. Decisions

- Eligibility = union of both events (14 classes); the mission's phase list
  (Eliminatory, Quarter-Finals, Semi-Finals, Finals) matches the Abacus event,
  the Oak event supplies the remaining operational classes.
- One PDF per class, filename `EVALORA_<GRADE>_COMPETITION_PREPARATION.pdf`
  (KG → `EVALORA_KG_…`).
- ~200 questions per AOC (exactly 200), 4 difficulty stages per AOC mapped to
  preparation for Eliminatory → Quarter-Final → Semi-Final → Finals.
- Solutions immediately after each question; no separate answer key.
- Delivery: `docs/competition-preparation/` + README, committed and pushed to
  branch `arena/0810e67b-evalora`.

## 6. Pipeline

```
engine/generate.py   → generated/<grade>.json     (content)
engine/validate.py   → validation_report.md       (counts, dedup, similarity, leakage)
render/build.mjs     → build/<grade>.html → pdf   (KaTeX + Chromium print-to-PDF, 2-pass TOC)
```
