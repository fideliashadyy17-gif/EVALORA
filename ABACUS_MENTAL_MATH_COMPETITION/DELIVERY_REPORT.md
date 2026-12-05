# ABACUS MENTAL MATH COMPETITION 2026–27
## Delivery Report — Oak International School · EVALORA

**Prepared:** 5 December 2026
**Scope:** four grades (2, 3, 7, 10) × four stages, 260 original questions
**Status:** complete — all quality gates pass

---

### 1. What is delivered

| Folder | Contents |
|---|---|
| `REVISED_QUESTION_PAPERS/` | 16 question papers (4 grades × 4 stages) |
| `CONFIDENTIAL_ANSWER_KEYS/` | 4 answer keys, one per grade |
| `ORIGINAL_BACKUP/` | The 21 PDFs as first delivered, plus the original audit report, kept unmodified for comparison |

Papers per grade: **Elimination** (15 Q), **Quarter-Final** (15 Q), **Semi-Final** (15 Q, live round), **Final** (20 Q, live round) — 65 questions per grade.

**Grade 9 is not part of this delivery and has no papers.** It was excluded from scope; no Grade 9 paper exists, and none existed in the original delivery either.

### 2. Quality gates — all passing

| Gate | Result |
|---|---|
| Questions per grade | 65 (15 / 15 / 15 / 20) × 4 grades = **260** |
| Answer keys balanced | **0 changes needed** — every stage within tolerance |
| Per-question answer check | **260 / 260 pass** |
| Figure on every question | **260 / 260** |
| Math markup renders | **2 730 strings checked, zero leaked commands** |
| Bilingual balance | every stage mixes EN/FR, no run longer than 2 |
| Topic traceability | all 7 submitted AOC topics trace to questions |
| Page overflow | **0** blocks in any footer margin |
| Total pages | **210** |

### 3. Answer-key distribution

Every stage is balanced so that no letter is over-represented. Elim/QF/Semi run A4·B4·C4·D3; Finals run near-uniform (G2/G3 A6·B5·C5·D4, G7 A4·B6·C6·D4, G10 A5·B6·C5·D4).

### 4. Work completed in this revision

**Content.** Every question carries a worked solution, a distractor rationale, a difficulty band, a time allowance, and an executable answer check. Three questions that had no check (G10 elim 4, elim 8, qf 9) and nine G7 questions now verify programmatically. All four grades were reviewed for duplicate options, key correctness and language balance.

**Figures.** Every question now carries a figure built to measure — geometry is computed from the stated numbers, so a drawing cannot contradict its own text. New in this revision: interval diagrams with open/filled endpoints, outcome grids with per-cell text and two-level highlighting, sequence plots, bar models, and a corrected Thalès configuration.

Three figure defects were found by inspection and fixed at the engine level:

- **Thalès**: the parallel-chevron marks were drawn unconditionally. On a question whose answer is *"the lines are not parallel"* the picture asserted the opposite. The figure now places N independently and draws chevrons only when the two ratios genuinely agree.
- **Venn diagram**: the "A only" number was pinned a fixed distance from the circle centre and collided with the stroke. It is now centred in the crescent between the two strokes.
- **Parallel lines**: the angle label was drawn in a fixed corner and printed on top of the transversal. It now sits on the bisector of the marked wedge.

Further figure corrections made after inspecting the printed pages:

- **Frequency grids**: several marked counts disagreed with their own answer key (a "not a 3" grid marked five *including* the 3; a dice-sum grid showed 1–36 instead of the sums; a conditional-probability grid marked 12 of 30 where the answer was 12 of 18). Every grid now derives its highlight from the arithmetic and shows real cell text, so a pupil reading the picture reaches the printed answer.
- **Cube and box questions**: the box diagram still drew a flat rectangle, and a 4 × 3 × 2 box was drawn as a single layer. `BlockTower` now carries real depth and the picture shows 24 cubes for 4 × 3 × 2.
- **"Increasing order"** was drawn as a bar chart of the wrong four numbers; it is now a number line carrying the numbers the options actually use.
- **Supplementary angles** were drawn as three stacked numbers; a new `LinearPairFigure` shows the two wedges on a straight line.

**Engine.** Two layout defects that affected every paper were fixed:

- An option containing a stacked fraction measured 15.6 pt but drew 22.8 pt tall, so the next option printed over it. Paragraph height now measures the ink actually drawn.
- Two-column option rows were measured using only the first row, and the rows were paired (A,C)/(B,D) instead of (A,B)/(C,D).

**Tooling.** Added `lint_math.py`, which tokenises every string that reaches a page and fails if any math command would print literally. It found and cleared 18 real leaks, including a `\dfrac` that the renderer silently printed as raw text, nine double-escaped `\uXXXX` sequences, `\$` placed outside math mode in figure captions, and `\,` thin spaces outside math spans.

### 5. How to check the files

```
python3 tools/metamath/qa_audit.py       # structural + key audit
python3 tools/metamath/lint_math.py      # math markup audit
python3 tools/metamath/balance_keys.py   # confirms keys need no adjustment
python3 tools/metamath/build_papers.py   # rebuilds all 20 PDFs (16 papers + 4 keys)
```

`serve_files.py` serves this folder read-only for review.
