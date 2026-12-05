# MetaMath Competition Papers — Delivery Report

**Round:** Abacus Mental Maths Competition · Academic Year 2026–2027
**School:** Oak International School (EVALORA)
**Date:** 5 December 2026
**Status:** Complete and awaiting your approval before any integration

---

## 1. Grades processed

Four grades qualified when the eligibility rule (both mathematics disciplines approved) was applied to the twelve grade records.

| Grade | Folder | English AOC | French AOC | Questions |
|---|---|---|---|---|
| Grade 2 | `GRADE_2` | Arhewoh Amanda | Jérémia Azizidogbe | 65 |
| Grade 3 | `GRADE_3` | Ifeanyi Chidinma Joy | Mr Elias | 65 |
| Grade 7 | `GRADE_7` | Mr SADIKOU | GAMBA ABDEL AFIS | 65 |
| Grade 10 | `GRADE_10` | Mr SADIKOU | GAMBA ABDEL AFIS | 65 |

**Total: 260 original questions**, each traceable to a submitted AOC topic.

Every grade has exactly four stages:

| Stage | Format | Questions |
|---|---|---|
| Elimination | Written MCQ, 60 min | 15 |
| Quarter-Final | Written MCQ, 60 min (harder, all new) | 15 |
| Semi-Final | Live Quiz, 30 min | 15 |
| Final | Live Quiz, 45 min | 20 |

---

## 2. Grades excluded, and why

These eight grades produced **no papers**. Each was checked against the same rule; none was skipped silently.

| Grade | Why it did not qualify |
|---|---|
| KG | English Mathematics AOC not submitted (0 of 1). French approved. |
| Grade 1 | English Mathematics AOC not submitted (0 of 1). French approved. |
| Grade 4 | Neither discipline submitted (0 of 2). |
| Grade 5 | French Mathematics AOC not submitted (0 of 1). English approved. |
| Grade 6 | Neither discipline submitted (0 of 2). |
| Grade 8 | Neither discipline submitted (0 of 2). |
| Grade 9 | French Mathematics AOC not submitted (0 of 1). English approved. |
| Grade 11 | Neither discipline submitted (0 of 2). |
| Grade 12 | Neither discipline submitted (0 of 2). |

Grades 5 and 9 are the cases your rule is designed to catch: one discipline was approved, so a paper *could* have been drafted, but half the class's own syllabus would have gone untested. They are reported here as **INCOMPLETE**, not as eligible.

The full per-grade evidence, including every submitted topic and the exact question topics it produced, is in the coverage report (item 4 below).

---

## 3. The 21 PDFs — exact paths

All files are inside the repository at `/home/user/EVALORA/`, under `METAMATH_COMPETITION/`.

### Grade 2 — `METAMATH_COMPETITION/GRADE_2/`
```
Grade 2_Elimination_Competition.pdf                 3 pages
Grade 2_Quarter-Final_Competition.pdf               3 pages
Grade 2_Semi-Final_Live-Quiz.pdf                    3 pages
Grade 2_Final_Live-Quiz.pdf                         4 pages
Grade 2_Competition_Confidential_Answer-Key.pdf    19 pages
```

### Grade 3 — `METAMATH_COMPETITION/GRADE_3/`
```
Grade 3_Elimination_Competition.pdf                 3 pages
Grade 3_Quarter-Final_Competition.pdf               3 pages
Grade 3_Semi-Final_Live-Quiz.pdf                    3 pages
Grade 3_Final_Live-Quiz.pdf                         4 pages
Grade 3_Competition_Confidential_Answer-Key.pdf    19 pages
```

### Grade 7 — `METAMATH_COMPETITION/GRADE_7/`
```
Grade 7_Elimination_Competition.pdf                 5 pages
Grade 7_Quarter-Final_Competition.pdf               4 pages
Grade 7_Semi-Final_Live-Quiz.pdf                    3 pages
Grade 7_Final_Live-Quiz.pdf                         6 pages
Grade 7_Competition_Confidential_Answer-Key.pdf    22 pages
```

### Grade 10 — `METAMATH_COMPETITION/GRADE_10/`
```
Grade 10_Elimination_Competition.pdf                4 pages
Grade 10_Quarter-Final_Competition.pdf              4 pages
Grade 10_Semi-Final_Live-Quiz.pdf                   4 pages
Grade 10_Final_Live-Quiz.pdf                        5 pages
Grade 10_Competition_Confidential_Answer-Key.pdf   21 pages
```

All 21 files are valid PDFs (3.6 MB total) with no blank pages and no unrendered markup.

---

## 4. AOC coverage report

```
METAMATH_COMPETITION/AOC_AUDIT_REPORT/AOC_Coverage_Report.pdf     6 pages
```

Contents:

1. **Summary of the round** — 26 teachers invited, 12 submissions, 40 topics, 13 grades, 4 eligible.
2. **Eligibility by grade** — all 13 grades, English status, French status, topic counts, verdict, papers issued.
3. **Why the other 9 grades did not qualify** — the database's own reason text for each.
4. **Submitted topics, and where each one is examined** — every submitted topic mapped to the question topics written for it.

That last table is the traceability guarantee: a teacher can find their own submission and read off exactly which question topics came from it.

---

## 5. How to open or download the files

**In this workspace** (paths relative to `/home/user/EVALORA/`):

```
METAMATH_COMPETITION/GRADE_2/Grade 2_Elimination_Competition.pdf
METAMATH_COMPETITION/GRADE_10/Grade 10_Competition_Confidential_Answer-Key.pdf
METAMATH_COMPETITION/AOC_AUDIT_REPORT/AOC_Coverage_Report.pdf
```

Every file is also presented in the Arena file viewer as it was built — click any of the PDFs above to open it.

**To download the whole set**, archive the folder:

```bash
cd /home/user/EVALORA
zip -r metamath-papers.zip METAMATH_COMPETITION/
```

The archive is then available as `metamath-papers.zip` in the workspace root.

The generator that produces these files is kept alongside them for review:

```
tools/metamath/build_papers.py      builds the 20 student paper / key PDFs
tools/metamath/build_coverage.py    builds the AOC coverage report
tools/metamath/qa_audit.py          the quality gate (see item 7)
```

---

## 6. Quality assurance performed

**Every question was verified independently of its own answer text.** Each carries a `check` function that recomputes the answer from the numbers in the stem and compares it with the option the key names. All 260 checks pass. Keys are verified by *value*, never by position, so a reordered option list cannot silently break a proof.

| Check | Result |
|---|---|
| Questions per grade | 15 / 15 / 15 / 20 = 65 in all four grades |
| Exactly four options per question | 260 / 260 |
| Key names a real option | 260 / 260 |
| No repeated question within a grade | 260 / 260 distinct |
| No two options share a value | 0 collisions |
| Every question names an AOC topic | 260 / 260 |
| Every submitted AOC topic is exercised | 31 / 31 |
| Both languages present in every stage | 16 / 16 stages |
| Longest single-language run | 2 questions (interleaved, not blocked) |
| Answer key spread | 4 / 4 / 4 / 3 per stage; at most 6 of 20 in a final |
| Every `$…$` run balanced, every command known | 0 faults |
| Numeric proof per question | 260 / 260 pass |

Two defects were found and fixed during QA rather than shipped:

- **Answer-key clustering.** The first drafts drifted towards option B — 11 of 15 in one paper, which would have given a candidate who always answers B a score above 70%. The keys were rebalanced to 4 / 4 / 4 / 3 per stage, with a validator that proves no question text was damaged by the move (an earlier attempt silently corrupted two French strings).
- **A duplicated option value.** One Grade 10 final had two options that were the same number written differently (30/56 and 15/28). Both are now distinct, so exactly one option is correct.

**PDF integrity:** all 21 files parse, contain text on every page, carry title/subject metadata, and contain no stray `\`, `$`, `{`, `}` or `□` characters.

---

## 7. Figures

Diagrams appear only where the picture carries information the words cannot:

| Figure | Used for |
|---|---|
| Thalès configuration | Grade 10 parallel-line proportion questions |
| Venn diagram | Grade 10 inclusion–exclusion |
| Exponential graph | Grade 10 growth and intercepts |
| Coordinate grid | Grade 10 doubling versus adding |
| Parallel lines with transversal | Grade 7 angle questions |
| Cone, cube, rectangle | Grade 7 solid geometry |
| Ruler, number line, segment | Grade 2 / 3 / 7 measurement and integers |

No question refers to a figure that is not printed, and no figure is decorative. Labels are typeset with the same math engine as the text, so `∠B`, `MN ∥ BC` and `y = 3 × 2ˣ` render correctly.

---

## 8. Confirmation of scope

I confirm the following, and have verified each against the repository and the live database:

- **Nothing was inserted into the Question Bank.** The `questions` table holds 2,512 rows, the newest created 2026-11-28 — a week before this session. `question_pool_items` is 0 and unchanged.
- **No competition was created or published.** The `competitions` table holds 29 rows, the newest created 2026-11-04. `competition_events` is unchanged at 1.
- **The AOC records were not modified.** `competition_submissions` remains 12, `competition_submission_topics` remains 40, `competition_submission_rounds` remains 1 — identical to the audit snapshot.
- **No application code was touched.** `git status` shows only two additions: `METAMATH_COMPETITION/` (the PDFs) and `tools/` (the generator). There are zero changes under `src/`, `supabase/`, or any configuration file. The git HEAD is unchanged at `fa36e59`.
- **No examination was triggered**, no student record altered, and no production configuration changed.

All work sits in a reviewable, non-production content area.

---

## 9. Additions

- **The round contains 13 grades**, KG and Grade 1 to Grade 12. Item 1 lists the four that qualified and item 2 lists the other nine, so the two tables together account for all thirteen.
- Every question is **original**. No OSMC or IMC question was copied; the standard aimed at is international-competition reasoning, but every stem, number and distractor was written for this round.
- Grade 3's English submission is a single topic titled *"chapter 1,2,3,8 and about to do chapter 4"*. Its description lists the substrands, and questions were written only for those substrands — nothing was inferred from a chapter the teacher said had not been taught yet.

---

## Awaiting approval

I have not integrated anything, published anything, or created any record. Please review the papers and the coverage report. I will proceed with integration only on your explicit instruction.
