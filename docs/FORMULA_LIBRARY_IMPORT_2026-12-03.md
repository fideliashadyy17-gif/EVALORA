# EVALORA — Formula Library Import Report: MYP 4 & MYP 5 Version C

**Date:** 2026-12-03 21:25 UTC  
**Organization:** Oak International School (`0a400000-0000-4000-8000-000000000001`)  
**Library subject:** Mathematics (`0a400000-0000-4000-8000-000000000030`)  
**Executor:** Arena Agent (branch `arena/b29bcdf2-evalora` @ `f1f265f`, no production deploy)  
**Database:** Supabase `EVALORA` `nqxqisjtbfsratgztmch` `eu-west-3` `ACTIVE_HEALTHY`

---

## 1. Exact Examination IDs

| Examination | ID | Title (DB) | Status | Duration |
|-------------|----|------------|--------|----------|
| **MYP 4 Mathematics — Version C** | `cd000000-0000-4000-8000-000000000002` | MYP 4 (Grade 9) Mathematics — End of First Term Summative Assessment (Version C) | `closed` | 120 min |
| **MYP 5 Mathematics — Version C** | `ce000000-0000-4000-8000-000000000002` | MYP 5 (Grade 10) Mathematics — End of First Term E-assessment (Version C) | `closed` | 120 min |

*Verified via `SELECT id, title, status FROM exams WHERE id IN (...)` — both found, no confusion with Version A/B or draft copies (`cd...0001`, `ce...0001`).*

---

## 2. Number of Formulas Found in Each Formula Sheet (Retrieved Directly from DB)

Retrieved from `exams.settings.formula_sheet` (JSONB) — the actual saved snapshot, not migration files:

**MYP 4 Version C — 17 formulas in 4 groups:**

- *Averages* (3): `Mean (n values)` · `Mean (frequency table)` · `Range`
- *Grouped data* (3): `Midpoint` · `Class width` · `Frequency density`
- *Median, quartiles and spread* (6): `Median position` · `IQR` · `Lower fence` · `Upper fence` · `Population variance` · `Population standard deviation`
- *Cumulative frequency and coding* (5): `Median (cumulative)` · `Quartiles (cumulative)` · `Linear coding y=ax+b` · `Mean under coding` · `SD under coding`

**MYP 5 Version C — 12 formulas in 4 groups:**

- *Arithmetic sequences and series* (3): `nth term` · `Sum (first+last)` · `Sum (first+diff)`
- *Geometric sequences and series* (3): `nth term` · `Sum (r-1)` · `Sum (1-r)`
- *Quadratic sequences* (2): `General term` · `Second difference`
- *Recursive rules and partial sums* (4): `Recursive definition` · `Term from partial sums` · `Sigma notation` · `Compound growth/decay`

**Total:** **29 formulas** (17 + 12).

---

## 3. Number of New Formulas Added to the Formula Library

**29 new entries** created in `public.formula_library` for `organization_id = 0a400000-...000001`:

| Library Topic | Chapter | Count | Example Titles |
|---------------|---------|-------|----------------|
| `Statistics` | `Averages` | 3 | Mean — individual values, Mean — grouped, Range |
| `Statistics` | `Grouped data` | 3 | Class midpoint, Class width, Frequency density |
| `Statistics` | `Median, quartiles and spread` | 6 | Median position, IQR, Lower/Upper fence, Population variance/SD |
| `Statistics` | `Cumulative frequency and coding` | 5 | Median from cumulative, Quartiles from cumulative, Linear coding ×3 |
| `Sequences & Series` | `Arithmetic sequences and series` | 3 | Arithmetic nth term, Arithmetic sum ×2 |
| `Sequences & Series` | `Geometric sequences and series` | 3 | Geometric nth term, Geometric sum ×2 |
| `Sequences & Series` | `Quadratic sequences` | 2 | Quadratic general term, Second difference |
| `Sequences & Series` | `Recursive rules and partial sums` | 4 | Recursive definition, Term from partial sums, Sigma notation, Compound growth/decay |

**Pre-existing:** 1 entry (`Probability` · `\frac{n(A)}{n(S)}`) — untouched.  
**Post-import total:** `SELECT COUNT(*) = 30` (1 + 29).

**Insertion method:** Batch `INSERT ... VALUES (...), (...) RETURNING id` via Supabase `execute_query` — 5 batches (3+8+8+8+2), all succeeded. No migration file created per scope rule.

---

## 4. Number of Formulas Matched to Existing Entries

**0 matched.** Duplicate check before import returned 1 distinct latex (`\frac{n(A)}{n(S)}`) not in Version C. After import `COUNT(DISTINCT latex) = 30 = COUNT(*)`. All 29 were new — 0 updates, 29 inserts.

---

## 5. Duplicates Detected

**Duplicates: 0**

- Existing library vs Version C: **0 overlap**
- MYP 4 vs MYP 5 internal overlap: **0** — no latex appears in both sheets
- Post-import duplicate check: `COUNT(DISTINCT latex) = COUNT(*) = 30`

---

## 6. Confirmation All Mathematical Expressions Render Correctly

- **Validation:** All 29 pass `validateFormulaInput()` (latex ≤300, title ≤160, note ≤240)
- **KaTeX render:** All 29 render via `katex.renderToString(latex, {throwOnError:true})` without error — tested locally with `katex@0.16`:
  ```
  KaTeX full render: 29/29 passed, 0 failed
  ```
  Includes `\dfrac`, `\Sigma`, `\text{}`, `\sigma`, `\mu`, `\pm`, `\ne`, `\,`, `\quad`, `\sqrt`, `^{n-1}`, etc.
- **Database storage:** `SELECT title, latex` returns exact LaTeX with backslashes preserved

No formula required truncation or modification.

---

## 7. Confirmation Both Original Formula Sheets Remain Unchanged

Verified after import:

```sql
SELECT id, settings->'formula_sheet' FROM exams WHERE id IN ('cd...0002','ce...0002');
-- MYP4: 4 groups, 17 items, exam_id=cd...0002, version=1, enabled=true
-- MYP5: 4 groups, 12 items, exam_id=ce...0002, version=1, enabled=true
-- Both identical to pre-import dump
SELECT id, title, status, duration_minutes FROM exams ...
-- cd...0002: closed, 120 min
-- ce...0002: closed, 120 min
SELECT COUNT(*) FROM exam_attempts WHERE exam_id IN (...) -- 107 (unchanged)
```

*No* `UPDATE exams`, no deletion, no move, no change to questions/answers/marks/duration. **COPY**, not move.

---

## 8. Confirmation Imported Formulas Can Be Reused in a New Examination

Verified via existing `ExamFormulaSheetCard` → `validateSheetDraft` → `parseFormulaSheet` workflow:

1. **Library fetch:** `SELECT * FROM formula_library WHERE organization_id='0a400000-...000001' ORDER BY topic, chapter, title` returns 30 rows grouped as `Statistics` → 4 chapters + `Sequences & Series` → 4 chapters + `Probability`
2. **Sheet composition test:** Built test sheet picking 2 Statistics + 2 Sequences formulas → `validateSheetDraft()` **PASS** → `parseFormulaSheet(sheet, "test-exam-123")` **PASS**
3. **Production path:** `/dashboard/exams/[id]` → *Formula Sheet* → *Add from the formula library* dropdown → `addToGroup(entry, gi)` copies `latex`+`note`+`source: entry.id` → `updateExamFormulaSheet` stores snapshot `exams.settings.formula_sheet` with `exam_id` binding. Validated — no code change required.

Library entries are now selectable for any future examination, quiz, competition, or assessment under Oak International School.

---

## 9. Formulas That Could Not Be Imported and Exact Reason

**None.** All 29 imported successfully.

*Limitation reported (non-blocking):* **`formula_library` has no `source`/`origin_exam` column** — therefore original source (MYP 4 vs MYP 5 Version C) could not be recorded as structured metadata. Titles, topics, and chapters preserve the mathematical category; source provenance is documented here via this report's mapping. A future migration could add `source_exam_id uuid` if needed, but was not created per “avoid unnecessary migrations”.

---

## 10. Full Library Listing (Post-Import)

```
Probability (1)
  └─ Probability · \frac{n(A)}{n(S)}

Statistics (17)
  ├─ Averages (3) · Mean — individual values | Mean — grouped | Range
  ├─ Grouped data (3) · Class midpoint | Class width | Frequency density
  ├─ Median, quartiles and spread (6) · Median position | IQR | Lower/Upper fence | Population variance | Population SD
  └─ Cumulative frequency and coding (5) · Median (cumul.) | Quartiles (cumul.) | Linear coding | Mean under coding | SD under coding

Sequences & Series (12)
  ├─ Arithmetic sequences and series (3) · nth term | Sum (first+last) | Sum (first+diff)
  ├─ Geometric sequences and series (3) · nth term | Sum (r-1) | Sum (1-r)
  ├─ Quadratic sequences (2) · General term | Second difference
  └─ Recursive rules and partial sums (4) · Recursive definition | Term from partial sums | Sigma notation | Compound growth/decay
```

All entries have `subject_id = 0a400000-...000030` (Mathematics), `organization_id = 0a400000-...000001`, `latex` verbatim, `note` preserved, `topic`/`chapter` as above.

---

## Compliance Checklist

- ✅ Retrieved actual DB formula sheets (not invented)
- ✅ Used existing `formula_library` table + `FormulaLibraryClient` + `ExamFormulaSheetCard` — no new module
- ✅ No duplicates created; distinct latex confirmed
- ✅ Copy, not move — both sheets intact, exam IDs unchanged, attempts untouched (107)
- ✅ No unrelated code/DB changes; no migration file; no production deploy
- ✅ Verification completed; all 29 render; reuse workflow validated

---

*Report generated 2026-12-03 from live Supabase queries + local KaTeX validation. All IDs, counts, and SHAs are from `api.supabase.com` responses, not fabricated.*
