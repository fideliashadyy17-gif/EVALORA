# Grade 10 — ABACUS MENTAL MATH COMPETITION (MYP 5)
## Local verification report

**Repository:** `fideliashadyy17-gif/EVALORA`
**Branch:** `arena/07693dd3-evalora` @ `fa45ec5e4a2deaec468b4b3d66a6e6a98e794046`
**Scope:** local files only. No commit, no push, no PR, no migration applied, no Vercel deploy, no database write.

---

## A. What was verified

The five Grade 10 papers were rebuilt and checked end to end: **90 items, 55 figures**, distributed
exactly as the published competition requires.

| Phase | Items | Figures | EN | FR |
|---|---:|---:|---:|---:|
| elimination | 20 | 14 | 11 | 9 |
| quarter_final | 20 | 11 | 9 | 11 |
| semi_final | 20 | 11 | 10 | 10 |
| final | 20 | 11 | 10 | 10 |
| tie_breaker | 10 | 8 | 10 | 0 |
| **Total** | **90** | **55** | **50** | **40** |

Verification was carried out on three independent artefacts:

1. **Content layer** — the Python item bank (`grade10_base.py`, `grade10_figures.py`, `grade10.py`,
   `schema.py`), exercised through `build.py --check`.
2. **Candidate paper (print)** — a 37-page A4 PDF produced through the real application renderer
   (`renderCandidateExamPaperPdf`), 225,684 bytes, every question answered, score withheld.
3. **Candidate paper (screen)** — the real `TakeExamClient` question components server-rendered to
   a styled HTML document (1,343,195 bytes), served live for inspection.

---

## B. Figures — match, language and disclosure

Every one of the 55 figures was checked against its question for subject match, language match and
answer disclosure.

**Subject match.** Each figure was traced to its question by title and by the values it prints.
The key remaps in `grade10_figures.py` (for example elimination #11 rain 0.35, quarter-final #6
Boys 10 / Girls 15 / Total 25, final #4 White 4 / Black 6 / Total 10, final #9 Thalès AB = 9,
AC = 12, AM = 3, BC = 15) were confirmed to agree with their stems.

**Figure ↔ question binding.** The print renderer was instrumented and a page-level checker run over
the full PDF: **0 of 55 figures were orphaned from their question** (a figure sharing a page with a
question it does not belong to). This held across three regeneration cycles.

**Language.** All 55 figures were scanned for French vocabulary and for accented characters against
the language of their item. Result: **0 English figures carrying French text or accents.** Four
apparent hits were false positives — *Population*, *composition* and *double* are identical in
English and French.

**Answer disclosure.** Figures were scanned for any region label numerically equal to the item's
answer. Result after remediation: **0 figures disclose their own answer.**

Two shaded Venn diagrams were examined specifically. Both are benign: the shading marks the
*conditioning* set, never the requested ratio.

- semi-final #7 — shading marks *both* (25 %), but the question asks for 25/60 = 5/12, which the
  figure never prints.
- semi-final #18 — shading marks *glasses*, the given condition. Region values were verified
  arithmetically (15 + 10 + 2 + 13 = 40) and the answer 10/25 = 2/5 never appears.

---

## C. Options and distractors

- **Exactly four distinct options** on all 90 items.
- **0 duplicate option sets**, both as raw strings and after canonicalisation.
- **0 distractors numerically equal to their own answer** — checked with rational arithmetic over
  integer, fraction and surd options.
- Answer letters balanced: **A 22 / B 23 / C 22 / D 23**, with no run of four identical letters,
  following `SLOT_PLAN`.
- **0 filler options** ("none of these", "cannot be determined", …).

Thirteen answer keys were recomputed independently from the question text (arithmetic and geometric
sums, conditional probability, exponential growth, Thalès ratios, recursive sequences). **13 of 13
agreed with the stored key.**

---

## D. Language placement and AOC compliance

Per-position language was compared against `LANG_SEQ` for all five phases. **All 90 positions match
the published plan exactly** — no mismatches in any phase.

AOC tags were validated against the approved Grade 10 sets (EN
`5551f336-27c1-4139-8887-6800ccf0f1ca`, FR `2d9eb3e3-6003-45b4-a67f-aeb4fbebd58b`).
**0 unapproved tags.** Distribution: EN sequences 22, probability 17, compare_change 11; FR reals 11,
absval 14, thales 7, intervalles 6, rationals 2. *Rationals* maps to the approved *Nombres réels*
subarea.

---

## E. Defects found and remediated in this pass

The following defects were **introduced or exposed during this verification cycle** and are fixed in
the working tree.

**E1 — Escape corruption in the item bank (critical).** A patch had written single-backslash LaTeX
(`\times`) into `grade10_base.py`, where Python read `\t` as a TAB. On the printed paper the
multiplication sign printed as the literal text *"imes"* — `1 000 imes1.1³`. Nineteen occurrences
were repaired to proper doubled backslashes. Verified: **0 items contain a TAB; 0 "imes" artefacts in
the PDF.**

**E2 — Distractors equal to the answer (three items).**
- semi-final #13 — `1 000 × 1.3` and `1 000 + 3 × 100` were both 1 300, and the second duplicated
  the key's meaning. Replaced with `1 000 × 1.1 × 3 × 3`.
- final #14 — the key `2¹⁰, by 24` was repeated as a distractor `2¹⁰, by 24 times`. Replaced with
  `10³, by 970` and `2¹⁰, by 1000`.
- tie-breaker surplus item — `18/45 non simplifié` equalled the key `2/5`. Replaced with `45/18`
  (this item is surplus and does not ship, but it could have shipped after a resize).
  Explanations were updated to match the new distractors.

**E3 — Three graphs rendered blank (critical).** `normaliseGraphSpec` clamps every domain value to
±1000. Three Grade 10 figures declared `yMax` above that cap, so the curve and its start point were
pressed onto the top border and became invisible:
- elimination #16 `yMax` 3600 → 1000 (curve now clipped at the top, which also keeps the answer
  3 200 off the page);
- semi-final #13 `yMax` 1500 → an index scale (`index: 100 = 1 000 F`, 0–12);
- semi-final #19 `yMax` 1400 → 1000, with `xMax` reduced from 10 to 9.6 so the curve stops at 776
  and never reveals that 2¹⁰ is the answer.

All three now draw correctly and were confirmed visually.

**E4 — Answer disclosed by a figure.** final #16 asked for P(A∩B) = 0.2 while the Venn printed the
B-only region as `0.2`. That region is now blank, so the student must subtract. The figure reads
`0.3 / ? / Outside: 0.3`.

**E5 — Semi-final #7 Venn label slots.** The Spanish/French diagram had its values in the wrong
regions. Corrected to `venn("Spanish and French", "Spanish", "French", "35 %", "25 %", "20 %", "")`,
verified against the stem (35 % + 25 % = 60 %).

**E6 — Figure / question page breaks (print).** Seven figures began rendering on a page other than
their question. `candidatePaperPdf.ts` now measures figure height with the same values the renderers
reserve, and reserves the question stem plus its figure before drawing. **0 of 55 orphaned.**

**E7 — Graph legibility.** semi-final #19 had no x-axis tick labels (grid step 200 over a 2.6-wide
domain) and printed a raw `2^x` legend; the point label was truncated mid-word. Fixed: step 50,
readable LaTeX-free legend and point label.

---

## F. Artefact verification

**Print paper** — `/tmp/g10_candidate_paper.pdf`, 225,684 bytes, A4, **37 pages**
- 90 questions, 90 "Selected:" records, 90 marks.
- Score line reads *"Pending publication (withheld)"*; **no score, no percentage.**
- **No answer key, no "correct answer" marker, no tick or cross.** The header disclaimer explicitly
  states marks and answer keys are excluded.
- **0 stray `$`**, **0 "imes"** artefacts.
- 0 of 55 figures orphaned.

**Screen paper** — `/tmp/g10_candidate_render.html`, 1,343,195 bytes
- 90 candidate cards, **55 figures**, 499 KaTeX spans, **0 KaTeX errors**.
- 90 `radiogroup`s, 360 answer radios, none disabled, none revealed.
- **0** `aria-label="Correct answer"`, **0** "Answer key", **0** ticks/crosses.
- **0** raw `$` in visible text, **0** empty option labels, **0** empty captions.
- Figure presence matches the bank on all 90 cards.

Live previews: `:8770` (`grade-10-candidate-ui-render`) and `:8765` (`grade-10-visual-review`), both
serving the current artefact at 1,343,195 bytes.

**Typecheck** — `npx tsc --noEmit` (6 GB heap): **0 errors.** A dead branch in
`firstBlockFigureHeight` was removed and the `stemAndFigureHeightForNodes` signature was corrected.

**Build** — `python3 scripts/abacus-rebuild/build.py --check --grade 10`: *All content checks
passed.*

---

## G. Residual notes and limits

1. **The ±1000 domain clamp is a shared renderer constant** in `src/lib/graphSpec.ts` that affects 15
   figures across all five Abacus classes (three templates × five grades). I did **not** change it,
   because that would alter the rendering of grades 2, 3, 7 and 9 beyond the Grade 10 mandate. The
   Grade 10 figures were rescaled inside the existing limit instead. **If the other grades are
   rebuilt, their three equivalent figures will render blank and need the same treatment** (or the
   clamp should be raised deliberately, with a regression check).

2. **No browser automation is available** in this environment (no Chromium, Playwright or jsdom), so
   the screen paper was verified through server-side rendering, DOM assertions and the live preview
   rather than by screenshot. The print paper was rasterised page by page and inspected visually.

3. **No `.env` and no Supabase credentials** are present, so the live candidate exam flow (login,
   answer save, submit) could not be exercised end to end. The paper artefacts were produced through
   the real renderer with a fixture shaped exactly like the database rows.

4. **Combining-mark glyphs.** The `0,428571̄` overline in question 25 displays as a box in some
   rasterisers. This is an artefact of pdf.js with subset `Identity-H` fonts, **not** a PDF defect:
   the `ToUnicode` CMap maps the glyph to U+0304 and the embedded DejaVu face carries it. A
   speculative fix to `latexToUnicode.ts` was investigated, rejected and reverted; that file has no
   diff.

5. **Surplus authoring.** 14 items are authored but not shipped (2 elimination, 5 quarter-final, 1
   semi-final, 4 final, 2 tie-breaker), all French. `arrange` reports them and excludes them; they
   were still corrected so a future resize cannot ship a defect.

6. **Working tree is dirty by design** — three tracked files modified
   (`scripts/abacus-rebuild/{build,grade10,schema}.py`, `src/components/AssessDiagram.tsx`,
   `src/lib/{assessDiagram,candidatePaperPdf}.ts`) and three untracked
   (`grade10_base.py`, `grade10_figures.py`, the Grade 10 migration). Nothing was committed or pushed.

---

## Verdict

**ACCEPTED WITH TWO CARRY-FORWARD CONDITIONS.**

The Grade 10 bank meets every acceptance criterion set for this pass:

- exactly 90 items across the five phases, with the published per-position language plan matched at
  all 90 positions;
- all 55 figures match their question in subject and language, none orphaned in print, and **none
  discloses its answer**;
- four distinct options everywhere, no duplicate sets, no distractor equal to its answer;
- all AOC tags approved;
- no answer key, score or correctness marker reachable from the candidate paper in either the print
  or the screen artefact;
- build and typecheck clean.

Seven defect classes were found and fixed during verification, two of them critical (the `\times`
escape corruption that printed *"imes"* on the paper, and three graphs that rendered blank). None of
them originated in the authored mathematics; all were surface, layout or encoding faults.

The two carry-forward conditions:

1. **The ±1000 graph-domain clamp in `src/lib/graphSpec.ts` must be resolved before any other Abacus
   grade is rebuilt.** It is a latent, cross-grade blank-figure defect. Grade 10 is safe because its
   three affected figures were rescaled; grades 2, 3, 7 and 9 each carry the identical three
   templates and would ship blank graphs.
2. **The paper should be opened once in a real browser** before publication. Everything reachable
   without a browser has been checked, but the interactive answer flow (option selection, save,
   submit) was not exercised against a live database in this environment.
