# ABACUS MENTAL MATH COMPETITION 2026–27
## PHASE 1 — Delivery Report · 20 questions per stage

**Prepared:** 5 December 2026 · Oak International School · EVALORA
**Status:** complete and awaiting your approval. **No database work has been done.**

---

## 1. Eligible grades

Four grades are in scope. **Grade 9 has no competition and no papers** — it was
never part of this delivery and is not included.

| Grade | Label | Stages |
|---|---|---|
| Grade 2 | CP | 4 |
| Grade 3 | CE1 | 4 |
| Grade 7 | MYP 2 | 4 |
| Grade 10 | MYP 5 | 4 |

## 2. Question count per stage — exactly 20 everywhere

| Grade | Elimination | Quarter-Final | Semi-Final | Final | Total |
|---|---|---|---|---|---|
| Grade 2 | 20 | 20 | 20 | 20 | **80** |
| Grade 3 | 20 | 20 | 20 | 20 | **80** |
| Grade 7 | 20 | 20 | 20 | 20 | **80** |
| Grade 10 | 20 | 20 | 20 | 20 | **80** |
| **All grades** | **80** | **80** | **80** | **80** | **320** |

The previous 15-question stages are now 20. **The Final was not regenerated**:
its 20 questions, illustrations, answers and explanations are the ones you
already approved.

## 3. Deliverables

- **16 student papers** (4 grades × 4 stages)
- **4 confidential answer keys** — each covering all **80** questions of its grade
- **121 pages of papers + 163 pages of keys = 284 pages**
- **20 previous PDFs preserved** in `PREVIOUS_APPROVED/`

| Grade | Elimination | Quarter-Final | Semi-Final | Final |
|---|---|---|---|---|
| 2 | 7 | 7 | 7 | 8 |
| 3 | 7 | 7 | 6 | 7 |
| 7 | 7 | 8 | 7 | 9 |
| 10 | 8 | 8 | 9 | 9 |

(Columns: Elimination · Quarter-Final · Semi-Final · Final.)

Answer keys: Grade 2 42 p · Grade 3 40 p · Grade 7 40 p · Grade 10 41 p (163 p in all).

## 4. The 60 new questions

Five were written for each of the three extended stages in each grade.
Every one is a genuine competition problem on a **submitted AOC topic**, with a
worked solution, distractor rationales, a difficulty band, a response time, an
executable answer check, and a purpose-drawn figure.

**Grade 2** — counting on in tens, column addition with carrying, missing-number
subtraction, subtraction without carrying, place value (elimination); ordering
four numbers, adding three numbers, subtracting from a round hundred, rounding
to ten, counting back in fives (quarter-final); doubles and near doubles, tens
inside a hundred, comparing three-digit numbers, sums of round tens, subtracting
a round ten (semi-final).

**Grade 3** — digit value in a four-digit number, centimetres in metres,
rounding to a hundred, subtracting from 1000, parity of three odds
(elimination); second-largest of four numbers, numerals in words, a number
between two bounds, recombining expanded form, decomposing a number
(quarter-final); ten more, parity of a product, reading a numeral aloud,
smallest of four lengths, a missing number in a subtraction (semi-final).

**Grade 7** — sharing in a ratio, complementary angles, multiplying two
negatives, volume of a cube, probability of a complement (elimination);
volume of a cone, cube of a negative, a midpoint, angles of a triangle,
probability from an urn (quarter-final); greatest of four negatives, proportion
with money, angles on a straight line, area of a face, probability of two tails
(semi-final).

**Grade 10** — fifth term of a geometric sequence, intersection of intervals,
conditional probability from a table, |x| = 7, negative exponents
(elimination); simplifying a surd, the converse of Thalès, sum of the first ten
integers, independent events, |x − 2| ≤ 3 (quarter-final); rationalising a
denominator, union of intervals, multiplying powers, Thalès length, probability
without replacement (semi-final).

## 5. Corrections made to existing material

The brief allows corrections only where a defect is objective. These were found
and fixed; each is reported here in full.

| Grade | Stage | Question | Defect | Correction |
|---|---|---|---|---|
| 7 | Elimination | 14 | Stem said "the two bar models" but the figure had already been replaced by blocks | Stem now says "the blocks" |
| 7 | Quarter-Final | 15 | An angle question illustrated on a **number line graded in degrees** — a turn drawn as a length | New `AngleBisectorFigure`: the angle with its two equal halves |
| 10 | Semi-Final | 20 | **Duplicate** of Final Q18 (identical stem) | Rewritten as a distinct two-draw probability problem |
| 2 | Elimination | 14 | Bar models carried no addition information | Two place-value block sets, which is how the addition is done |

Two defects in the **rendering engine** were also found and fixed, because they
affected every paper:

- An option containing a stacked fraction measured 15.6 pt but drew 22.8 pt, so
  the next option printed over it. Paragraph height now measures the ink drawn.
- The answer key's contents table stated "15 multiple-choice" from a literal.
  It now derives every count from the data.
- The answer key reserved only the head of each entry plus 40 pt, so long
  solutions kept drawing **past the bottom of the page**. Text was being lost
  on 34 pages. Each entry now reserves its measured height; the keys grew from
  129 to 163 pages, which is the text that was previously off the page.
- `LinearPairFigure` put the second angle's label back inside the first wedge,
  and its upper-arm label collided with the question stem. Both are fixed.

## 6. Quality assurance — all gates pass

| Gate | Result |
|---|---|
| 20 questions in every stage | **16/16 stages pass** |
| 80 questions per grade | **4/4 grades pass** |
| Answer check executed per question | **320/320 pass** |
| Figure present | **320/320** |
| Duplicate stems within a grade | **0** |
| Duplicate options within a question | **0** |
| AOC traceability | **every topic maps to a submitted AOC** |
| English/French balance | **≥ 8 of each language in every stage** |
| Answer-key spread | balanced in all 16 stages; 0 changes needed |
| Math markup | **3 317 strings, zero leaks** |
| Duration, Elimination & Quarter-Final | **45 minutes, printed on cover** |
| Section headings | **"Questions 1 – 20" on all 16 papers** |
| Rendered PDFs inspected | yes — pages rendered and read |
| Text corruption in PDFs | **0 suspicious runs** |

Run them yourself:

```
python3 tools/metamath/qa_phase1.py      # counts, checks, duplicates, AOC, balance
python3 tools/metamath/lint_math.py      # math markup
python3 tools/metamath/qa_audit.py       # structural + key audit
python3 tools/metamath/balance_keys.py   # confirms keys need no adjustment
```

## 7. File locations

Everything is in `ABACUS_MENTAL_MATH_COMPETITION/`:

```
ABACUS_MENTAL_MATH_COMPETITION/
├── DELIVERY_REPORT.md
├── REVISED_QUESTION_PAPERS/
│   ├── GRADE_2/   Grade 2_Elimination_Competition.pdf
│   │              Grade 2_Quarter-Final_Competition.pdf
│   │              Grade 2_Semi-Final_Live-Quiz.pdf
│   │              Grade 2_Final_Live-Quiz.pdf
│   ├── GRADE_3/   (same four)
│   ├── GRADE_7/   (same four)
│   └── GRADE_10/  (same four)
├── CONFIDENTIAL_ANSWER_KEYS/
│   ├── GRADE_2/   Grade 2_Competition_Confidential_Answer-Key.pdf
│   ├── GRADE_3/ … GRADE_7/ … GRADE_10/
├── PREVIOUS_APPROVED/     ← the 20 PDFs you approved, untouched
└── ORIGINAL_BACKUP/       ← the first delivery, untouched
```

The files are served read-only for download at the preview URL, and are in the
repository under `ABACUS_MENTAL_MATH_COMPETITION/`.

---

## 8. Stopping here

Phase 2 has **not** been started. Nothing has been imported into the Question
Bank, no competition record has been created, no stage has been configured, and
nothing has been published. The database is untouched.

**Awaiting your explicit approval of these PDFs.**
