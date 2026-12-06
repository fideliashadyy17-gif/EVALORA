# Originality corpus — existing EVALORA competition questions

Extracted 2026-12-06 from production Supabase `nqxqisjtbfsratgztmch`.

## Scope

Every question reachable from `competition_phase_classes → quiz_questions →
questions` — i.e. **all questions of all phases of both competition events**
(ABACUS MENTAL MATH COMPETITION and Oak International School Mental Math
Competition): **1,396 questions**, plus the 40-question Abacus tie-breaker pack
in `docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md` (checked separately).

## Normalisation (SQL side)

```sql
regexp_replace(replace(replace(replace(prompt, chr(9),' '), chr(10),' '), chr(13),' '), ' +',' ','g')  -- n
regexp_replace(lower(n), '[0-9]+', 'N')  -- g
```

Equivalent Python implementation lives in `engine/common.py::normalize()` and is
unit-tested against the recorded structures.

## Files

- `existing_structures_part1.tsv`, `part2.tsv`, `part3.tsv` — all **461**
  distinct non-counting structures, format `instances<TAB>structure`.
- `counting_family_notes.md` — the remaining **176** structures (emoji counting
  and group-comparison items in both languages) characterised by template.

## How the workbooks are checked against it

1. **Exact structural match** — normalised, digit-generalised stem of every
   generated question must not equal any corpus structure (0 collisions).
2. **Fuzzy match** — `difflib.SequenceMatcher` ratio ≥ 0.75 or token Jaccard ≥
   0.70 against any corpus structure is flagged for manual review.
3. **Tie-breaker pack** — same two checks against stems extracted from the
   markdown document.
