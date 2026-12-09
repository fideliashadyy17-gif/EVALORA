# Part 2 — preparation question banks and PDFs (2026-12-09)

Companion record for PR #242. Part 1 (competition upgrades for Grade 1, 3, 7, 9, 10)
was delivered in PR #241 and is already live; this part adds the preparation PDFs
for the remaining classes and records what was verified.

## A. Part 2 scope — decided from the live AOC submissions

Each class was inspected in Supabase (`competition_submissions` /
`competition_submission_topics`, project `nqxqisjtbfsratgztmch`), independently per
language — never inferred from the existence of a class.

| Class | Approved AOC languages | Decision |
| --- | --- | --- |
| KG | French (single 11-topic submission) | one French PDF |
| Grade 2 (CP) | English (4 topics) **and** French (6 topics) | **one bilingual PDF** |
| Grade 5 (CM1) | English (6 topics) | one English PDF |
| Grade 6 (CM2 — MYP 1) | English (6 topics) | one English PDF |
| Grade 11 | French (2 topics) | one French PDF |
| Grade 12 | French (3 topics) | one French PDF |
| Grade 1, 3, 7, 9, 10 | — | existing banks, **not** regenerated |
| CE2, Grade 8, Grade 13, AP1/AP2, JSS/SSS | none approved | nothing produced |

Grade 5 (CM1) and Grade 6 have no French submission, so no French part was invented;
Grade 11 and Grade 12 have no English submission, so no English part was invented.

## B. Documents delivered

| File | Class | Language | Questions | Pages |
| --- | --- | --- | --- | --- |
| `question-banks/KG_Mathematiques_Banque_Questions_FR.pdf` | KG | French | 227 | 86 |
| `question-banks/Grade2_CP_Mathematics_Question_Bank_Bilingual_EN_FR.pdf` | Grade 2 | EN + FR | 214 + 200 = 414 | 143 |
| `question-banks/Grade5_CM1_Mathematics_Question_Bank_EN.pdf` | Grade 5 | English | 203 | 68 |
| `question-banks/Grade6_MYP1_Mathematics_Question_Bank_EN.pdf` | Grade 6 | English | 213 | 75 |
| `question-banks/Grade11_Mathematiques_Banque_Questions_FR.pdf` | Grade 11 | French | 204 | 70 |
| `question-banks/Grade12_Mathematiques_Banque_Questions_FR.pdf` | Grade 12 | French | 200 | 71 |

Every document has: cover page with the exact approved AOC list, contents page,
question paper ordered Consolidation → Development → Competition, answer key, and
fully worked solutions that name the assessed skill, with running headers, footers
and page numbers — localised per language part. `question-banks/manifest.json`
records the checksum, difficulty mix and answer distribution of each bank.

## C. Validation performed

`python3 scripts/question-banks/build.py --check` — 7 language sections, **0 errors
each**, against these gates:

- ≥ 200 items per section;
- every item's AOC is inside the approved submission for that class and language;
- 4 distinct options, answer letter within A–D;
- balanced `$` delimiters, supported LaTeX only, no raw command reaching the paper;
- no option text leaking the answer into the stem, no duplicate option or stem;
- answer key spread checked (e.g. Grade 11: A 55 / B 43 / C 47 / D 59).

Visual spot-checks were rendered from the built PDFs (cover, question pages of each
band, answer-key page, solution page, and figure-bearing pages of KG, Grade 6 and
Grade 12) and inspected page by page.

## D. Engine fixes shipped with the banks

- Difficulty bands now render in order on the paper (previously a medium band could be
  followed by an easy one).
- Answer key prints as a compact Nº/R grid instead of a wrapping table.
- Cover, contents, answer-key and footer strings localise per language part;
  classes whose local name equals the grade no longer print "Grade 11 — Grade 11".
- Long AOC lists (KG, bilingual Grade 2) use a two-column cover and get their own
  contents page.
- `dot_pair` no longer draws a dangling "+" for a single dot group; `\square` renders
  as □ rather than the word "square"; French banks get French filler options.

## E. Deployment record

| Step | Evidence |
| --- | --- |
| Commit | `8a79b5c` — "Add Part 2 preparation question banks and PDFs" (this document added in `0ef5666`) |
| Branch | `arena/83c6b25b-evalora`, pushed to `origin` |
| PR | #242 — checks on the final head: `Vercel` pass, `Vercel Preview Comments` pass, `build-windows` pass (3m31s) |
| Merge | Squash-merged to `main` as **`8014a07`**; Vercel status `success` (deployment `HVZAH913gQFKUbcw2jLcwRmaWEms`) |
| Production probe (`production-version.yml`, run 48332120432, on `8014a07`) | `evalora-edu.online` and `ois.evalora-edu.online` both answer `/api/health` with `{"ok":true,"status":"healthy"}` and serve the same chunk `0314a5f654f2ee80.js` |
| Production smoke (`production-exam-smoke.yml`, run 48332414457, on `8014a07`) | 7/7 PASS — health 200; save refused without a session (400); malformed id rejected (400); media grant refused (404); state refused (400); paper download refused (401); malformed examination id (404) |
| Application code affected | none — `scripts/question-banks/**`, `question-banks/**` and one `docs/` file, so the deployed behaviour is unchanged and the PDFs stay in the repository rather than on the CDN |

## F. Competition data verified live (Part 1 carry-over)

Read directly from the production Supabase project `nqxqisjtbfsratgztmch` after the
Part 1 deploy:

| Class | Live competitions | Questions |
| --- | --- | --- |
| Grade 3 (CE1) | ABACUS + Oak Grand Final + Semi-Final | 86 |
| Grade 7 (MYP 2) | ABACUS + Oak Grand Final + Semi-Final | 329 |
| Grade 9 (MYP 4) | ABACUS EN + ABACUS FR + Oak Grand Final + Semi-Final | 463 |
| Grade 10 (MYP 5) | ABACUS + Oak Grand Final + Semi-Final | 368 |

- **320** questions across Grades 2, 3, 7 and 10 now point at an
  `/abacus-figures/*_corrected.png` figure (answer-neutral redraw), and all **31**
  `_corrected.png` files referenced by those questions exist in
  `public/abacus-figures/` (351 assets total). Original assets were left untouched, so
  historical `exam_attempts` still render exactly as they did.
- Grade 2's Elimination Round figures (`Grade_2_elim_q06`, `Grade_2_elim_q13`) were
  deliberately **not** repointed — that round has live historical attempts.
- There is still **no** ABACUS competition row for Grade 5, 6, 11, 12 or KG, which is
  why no question import was attempted for those classes; their Part 2 deliverable is
  the PDF bank only.
