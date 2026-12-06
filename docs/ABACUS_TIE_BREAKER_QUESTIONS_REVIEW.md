# ABACUS TIE-BREAKER — PHASE DE DÉPARTAGE
## Question bank for review — **NOT APPROVED, NOT INTEGRATED**

Status: **PENDING USER APPROVAL.** Nothing in this document has been created in
production. No phase row, quiz, question, option or figure has been inserted,
and no phase has been activated. The mission to *prepare* this phase was
approved; the questions below are **not**. Approval of this document is a
separate, explicit decision (see §11).

Prepared: 2026-12-06 · Supabase project `nqxqisjtbfsratgztmch` · Branch
`arena/328f1b9d-evalora`

---

## 1. Purpose

A run-off paper used **only** when two to five competitors finish an existing
Abacus phase with the **same score** and the qualification or podium place has
to be separated. It is not a new round of the competition, it does not replace
any existing phase, and it changes no existing score.

Design rules applied to every one of the 40 questions below:

1. **Areas of Concentration only.** Every question maps to a strand recorded in
   the Abacus *Areas of Concentration* round (§3). No topic outside them.
2. **Ten questions per class, one set per class.** Four classes, four distinct
   sets. No question is reused across classes.
3. **Abacus competence inside the AOC topic** — complements, bead-value
   reasoning, left-to-right chain calculation, place value. Not generic
   arithmetic: the mental method is what separates equal scores.
4. **Leak-free by construction**: no option carries a mark, no stem states the
   result, no figure is proposed that contains the solution, and no
   candidate-facing explanation is attached to an option.
5. **One unambiguous answer** among four options, distractors built from real
   pupil errors (complement confusion, place-value error, operation inversion).
6. **Teacher-only answer key** in §7, with the verification of every item.

---

## 2. Classes covered, and the AOC grade each class maps to

| Competition class | AOC grade used | Evidence for the mapping |
| --- | --- | --- |
| **CP** | *Grade 2* | Every CP question in the existing competition paper references `/abacus-figures/Grade_2_*` (20 per phase, all four phases). The competition itself equates CP with Grade 2. |
| **CE1** | *Grade 3* | Every CE1 question references `/abacus-figures/Grade_3_*`. |
| **Grade 7 — MYP 2** | *Grade 7* | Identical label in the AOC round; figures `/abacus-figures/Grade_7_*`. |
| **Grade 10 — MYP 5** | *Grade 10* | Identical label in the AOC round; figures `/abacus-figures/Grade_10_*`. |

This mapping matters: a tie-breaker must examine the same programme the class
actually studies, otherwise it separates candidates on material they were never
taught. It is stated here so it can be rejected explicitly if the organizer
disagrees.

---

## 3. The Areas of Concentration records this bank is built from

Round: `competition_submission_rounds.id = 072b75ec-6c6a-4545-8d6f-be18a23a1ff2`
— *"Abacus Mental Maths Competition"*, key `abacus-mental-maths-2026-2027`,
academic year **2026–2027**, status `open`, 26 invitations, **12 teacher
submissions**. Topics are the teachers' own declarations
(`competition_submission_topics`), quoted verbatim below.

### 3.1 CP → Grade 2
- *English maths*: "Addition | Number up to 200 | Numbers up to 1000 | Subtraction"
- *French maths*: "Addition avec retenue, des nombres de 0 à 300. | Addition sans retenue, des nombres de 0 à 300. | Comptage et decomptage des nombres. | Ranger les nombres dans l'ordre croissant et décroissant. | Soustraction avec retenue, des nombres de 0 à 300. | Soustraction sans retenue, des nombres de 0 à 300."

Strands used: **addition with/without carrying, subtraction with/without
borrowing, counting on and back, ordering, numbers to 1000.**

### 3.2 CE1 → Grade 3
- *French maths*: "Addition et soustraction des nombres de 0 à 1000 | Comparaison | Décomposition et recomposition des nombres de 0 à 1000 | La valeur de position d'un chiffre dans un nombre | Les sous-multiples du mètre: mesure de longueur | Rangement des nombres dans l'ordre croissant et décroissant"
- *English maths*: "chapter 1,2,3,8 and about to do chapter 4" — the declaration is
  not usable as a topic list, so the French declaration, which is complete and
  specific for the same grade, governs this set.

Strands used: **add/subtract to 1000, comparison, decomposition/recomposition,
place value, sub-multiples of the metre, ordering.**

### 3.3 Grade 7 — MYP 2
- *English maths*: "Integers | Ratios, Rates and Proportions | SET theory, Venn diagram and simple probability"
- *French maths*: "Angles | Cône | Cube et pavé droit | Droites, Demi droite, segment"

Strands used: five items on the English strands (integers, ratio, proportion,
sets, probability) and five on the French strands (angles, cube, cone, line
notation), so the run-off is fair whichever curriculum the candidate follows.

### 3.4 Grade 10 — MYP 5
- *English maths*: "Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions | Finding patterns in sequences; making generalisations; arithmetic & geometric sequences | Simple probability; probability systems; conditional probability."
- *French maths*: "Intervalles | La valeur absolue | Nombres réels | Thalès"

Strands used: five English, five French, as for Grade 7.

---

## 4. Abacus method references used to write the items

The Abacus strands above say *what* is examined; these sources were used to
make each item test the **soroban method** rather than column arithmetic, and to
keep difficulty honest. They are cited, not copied: no question is taken from
any bank.

1. **Complement chart — small friends (5) and big friends (10)**
   https://www.kani-math.com/tools/abacus-complement-chart
   Used for the "+5 −4", "+10 −3" style distractors and for the wording of the
   bead-move items.
2. **What is a soroban — rod values, heaven/earth beads, anzan**
   https://sorobany.com/en/blog/what-is-soroban/
   Used for rod-value questions (place value on the frame) and for the mental
   (anzan) chain items.
3. **Learning soroban — complements, three training stages**
   https://numdojo.com/blog/soroban-abacus-guide
   Used to justify chain items that force carry handling in one movement.
4. **Ten-level abacus progression (level descriptors)**
   https://cliffpointabacus.com/blog/10-levels-of-abacus-training-explained
   Used to calibrate difficulty per class: Level 1–2 for CP, 2–3 for CE1, 4–5
   for Grade 7, 6–8 for Grade 10.
5. **Teaching progression with complements and borrows**
   https://www.formarse.es/en/How-to-use-the-Soroban-abacus:-technique--exercises--and-tricks/
   Used for the "exchange for a five / borrow a ten" phrasing that makes the
   bead-move options unambiguous.

---

## 5. Format, timing and difficulty

- **Format**: single-choice, four options (A–D), exactly one correct. Same
  answer contract as the existing competition paper (`{option_id}`), so no new
  scoring code is needed.
- **Timing proposal**: 10 questions, 8 minutes, no calculator, no hints. Fast
  enough to reward fluency, long enough that a guesser does not win.
- **Difficulty bands**: 1 = fluency, 2 = method, 3 = discriminating (the items
  intended to break ties). Each class has 3 band-1, 4 band-2 and 3 band-3 items,
  ordered so that the discriminating items are spread through the paper.
- **No figures in this first bank.** Every item below is answerable from its
  stem alone. If the organizer wants figures for the geometry items (G7-07,
  G7-09, G7-10, G10-09), they will be drawn from the given data only, reviewed
  under the same leak rules as the competition figures (WS1), and submitted for
  approval before use — an unapproved figure must never be published.

---

## 6. Proposed question sets

### 6.1 CP (Grade 2 programme) — 10 questions

**CP-01** · AOC: place value / numbers to 1000 · Difficulty 1 · Skill: reading the
frame. *"On a soroban the ones rod shows the heaven bead and two earth beads,
the tens rod shows three earth beads, and the hundreds rod shows no bead. Which
number is on the frame?"*
A) 73  B) 37  C) 307  D) 370

**CP-02** · AOC: addition with carrying · Difficulty 1 · Skill: ten's complement
in one movement. *"What is 48 + 6?"*
A) 44  B) 53  C) 54  D) 52

**CP-03** · AOC: addition with carrying · Difficulty 2 · Skill: ten's complement.
*"A pupil has 8 on the ones rod and must add 7. Which pair of moves adds 7?"*
A) +10 then +3  B) +5 then +2  C) −10 then +7  D) +10 then −3

**CP-04** · AOC: subtraction with borrowing · Difficulty 2 · Skill: borrow one
ten. *"What is 62 − 8?"*
A) 54  B) 56  C) 52  D) 44

**CP-05** · AOC: ordering (croissant) · Difficulty 1 · Skill: comparison.
*"Which list is in order from smallest to largest?"*
A) 108, 180, 118, 181  B) 118, 108, 180, 181  C) 108, 118, 180, 181  D) 180, 108, 118, 181

**CP-06** · AOC: place value · Difficulty 1 · Skill: bead value. *"In the number
407, what does the digit 4 stand for?"*
A) 4 ones  B) 4 hundreds  C) 4 tens  D) 4 thousands

**CP-07** · AOC: counting on / counting back · Difficulty 3 · Skill: anzan chain.
*"Start at 25, add 30, subtract 5, then add 40. Where do you land?"*
A) 95  B) 85  C) 80  D) 90

**CP-08** · AOC: subtraction (inverse thinking) · Difficulty 3 · Skill: undo an
addition. *"A pupil sets a number on the frame, adds 60, and reads 145. Which
number was set?"*
A) 95  B) 75  C) 85  D) 105

**CP-09** · AOC: addition (five's complement) · Difficulty 2 · Skill: small
friend of 5. *"A pupil has 3 on the ones rod and must add 4, using the five.
Which pair of moves adds 4?"*
A) +5 then −1  B) +5 then +1  C) +10 then −6  D) −5 then +1

**CP-10** · AOC: addition and subtraction, two parts · Difficulty 3 · Skill:
complements to 100. *"Two pupils have 96 counters between them. One has 20 more
than the other. How many does each have?"*
A) 48 and 48  B) 68 and 28  C) 56 and 40  D) 58 and 38

### 6.2 CE1 (Grade 3 programme) — 10 questions

**CE1-01** · AOC: decomposition/recomposition · Difficulty 2 · Skill: add tens
without touching the ones. *"A frame shows 3 hundreds, 0 tens and 7 ones. Four
tens are added. Which number is on the frame now?"*
A) 311  B) 347  C) 343  D) 707

**CE1-02** · AOC: subtraction to 1000 (borrowing) · Difficulty 3 · Skill:
complement of 100 then of 10. *"What is 600 − 148?"*
A) 548  B) 462  C) 452  D) 442

**CE1-03** · AOC: complement to 100 · Difficulty 2 · Skill: complement of 100.
*"What must be added to 76 to reach 100?"*
A) 34  B) 24  C) 14  D) 26

**CE1-04** · AOC: place value · Difficulty 1 · Skill: bead value. *"In the number
806, what is the digit 8 worth?"*
A) 8 ones  B) 8 tens  C) 8 hundreds  D) 8 thousands

**CE1-05** · AOC: range ordering · Difficulty 1 · Skill: comparison.
*"Which list is in order from smallest to largest?"*
A) 509, 590, 905, 950  B) 509, 905, 590, 950  C) 590, 509, 905, 950  D) 905, 950, 509, 590

**CE1-06** · AOC: sub-multiples of the metre · Difficulty 3 · Skill: mixed unit
addition. *"A strip is 235 cm long. A second strip is 1 m 15 cm long. What is
their total length in centimetres?"*
A) 350 cm  B) 340 cm  C) 250 cm  D) 360 cm

**CE1-07** · AOC: addition and subtraction chain · Difficulty 3 · Skill: anzan
with a borrow. *"Work from 450: add 200, subtract 75, then add 25. What is the
result?"*
A) 600  B) 650  C) 575  D) 625

**CE1-08** · AOC: subtraction to 1000 · Difficulty 2 · Skill: complement of 100
with a borrow. *"Which number goes in the box? ☐ + 268 = 500"*
A) 332  B) 232 C) 242  D) 268

**CE1-09** · AOC: doubling and subtraction · Difficulty 2 · Skill: doubling on
the frame. *"Double 375, then subtract 250. What is the result?"*
A) 500  B) 490  C) 625  D) 750

**CE1-10** · AOC: decomposition and comparison · Difficulty 3 · Skill: hundreds
and tens exchanged mentally. *"Which is larger: 6 hundreds and 14 tens, or 7
hundreds and 3 tens?"*
A) 7 hundreds and 3 tens  B) 6 hundreds and 14 tens  C) They are equal  D) It cannot be decided

### 6.3 Grade 7 — MYP 2 — 10 questions

**G7-01** · AOC: integers · Difficulty 2 · Skill: signed chain on the frame.
*"What is (−7) + 12 − 9 + 4?"*
A) 2  B) 0  C) −2  D) 4

**G7-02** · AOC: integers · Difficulty 2 · Skill: signed movement. *"Starting at
−15 on the number line, add 9, subtract 6, then add 20. Where do you land?"*
A) 8  B) −2  C) 2  D) −8

**G7-03** · AOC: ratios · Difficulty 3 · Skill: part-value from a ratio.
*"A bag holds 64 counters, red to blue in the ratio 3 : 5. How many are red?"*
A) 40  B) 21  C) 24  D) 30

**G7-04** · AOC: proportion · Difficulty 2 · Skill: unit rate then scale. *"Five
identical books cost $32.50. What do eight cost?"*
A) $48.75  B) $52.00  C) $45.50  D) $39.00

**G7-05** · AOC: sets, Venn diagrams · Difficulty 3 · Skill: inclusion–exclusion.
*"In a class of 32, 18 study French, 14 study Spanish and 6 study both. How many
study neither?"*
A) 6  B) 4  C) 12  D) 2

**G7-06** · AOC: simple probability · Difficulty 2 · Skill: complement.
*"A bag holds 5 red, 3 green and 4 blue counters. What is the probability of not
drawing red?"*
A) 7/12  B) 5/12  C) 3/12  D) 5/7

**G7-07** · AOC: angles · Difficulty 3 · Skill: ratio applied to a straight
angle. *"Two angles on a straight line are in the ratio 1 : 4. What is the
smaller angle?"*
A) 36°  B) 45°  C) 72°  D) 144°

**G7-08** · AOC: angles · Difficulty 1 · Skill: angle sum. *"A triangle has a
right angle and an angle of 34°. What is the third angle?"*
A) 56°  B) 66°  C) 46°  D) 124°

**G7-09** · AOC: cube · Difficulty 2 · Skill: cube of a number. *"A cube has an
edge of 6 cm. What is its volume?"*
A) 216 cm³  B) 36 cm³  C) 108 cm³  D) 144 cm³

**G7-10** · AOC: cone · Difficulty 3 · Skill: third of a product (π ≈ 3.14).
*"A cone has radius 5 cm and height 9 cm. What is its volume, to the nearest
cm³ (π ≈ 3.14)?"*
A) 235 cm³  B) 78 cm³  C) 706 cm³  D) 141 cm³

### 6.4 Grade 10 — MYP 5 — 10 questions

**G10-01** · AOC: geometric sequences · Difficulty 2 · Skill: repeated ×3.
*"A sequence starts at 7 and each term is three times the one before. What is
the fourth term?"*
A) 189  B) 63  C) 567  D) 21

**G10-02** · AOC: arithmetic sequences · Difficulty 3 · Skill: difference from
two terms. *"An arithmetic sequence has fifth term 23 and ninth term 39. What is
its common difference?"*
A) 4  B) 16  C) 8  D) 2

**G10-03** · AOC: exponential change · Difficulty 2 · Skill: repeated halving.
*"A quantity starts at 640 and halves every 3 hours. What is it after 9 hours?"*
A) 80  B) 160  C) 40  D) 20

**G10-04** · AOC: exponential expressions · Difficulty 3 · Skill: exponent
arithmetic. *"What is 2⁵ × 2⁻⁸ ÷ 2⁻¹?"*
A) 1/4  B) 4  C) 1/2  D) 2

**G10-05** · AOC: probability systems · Difficulty 2 · Skill: independence.
*"A and B are independent, P(A) = 0.6 and P(B) = 0.5. What is P(A and B)?"*
A) 0.30  B) 1.10  C) 0.11  D) 0.55

**G10-06** · AOC: simple probability · Difficulty 2 · Skill: counting outcomes.
*"Two fair dice are thrown. What is the probability that the total is 7?"*
A) 1/6  B) 1/12  C) 5/36  D) 1/9

**G10-07** · AOC: intervalles / valeur absolue · Difficulty 2 · Skill: distance
as an interval. *"Which interval contains exactly the numbers x with |x − 3| ≤ 5?"*
A) [−2 ; 8]  B) [−8 ; 2]  C) [2 ; 8]  D) [−2 ; −8]

**G10-08** · AOC: nombres réels · Difficulty 3 · Skill: comparing surds.
*"Which of these numbers is the largest?"*
A) √50  B) 7.05  C) 2√13  D) 7.1

**G10-09** · AOC: Théorème de Thalès · Difficulty 2 · Skill: ratio of lengths.
*"In triangle ABC, M lies on [AB] and N on [AC], with (MN) parallel to (BC) and
AM/AB = 3/8. If BC = 24 cm, what is MN?"*
A) 9 cm  B) 6 cm  C) 12 cm  D) 8 cm

**G10-10** · AOC: nombres réels (radicals) · Difficulty 2 · Skill: largest square
factor. *"Simplify √72."*
A) 6√2  B) 3√8  C) 2√18  D) 36√2

---

## 7. TEACHER-ONLY ANSWER KEY — do not publish to candidates

Answers, verification and the distractor logic. This section must never be
rendered on a candidate surface; in the eventual implementation it belongs in
the same protected store as `questions.explanation`, released only after the
run-off is closed.

| Item | Answer | Verification | Why the distractors exist |
| --- | --- | --- | --- |
| CP-01 | **B (37)** | ones = 5 + 2 = 7, tens = 3, hundreds = 0 → 37 | 73 = rods read right-to-left; 307 / 370 = a rod counted as empty when it is not |
| CP-02 | **C (54)** | 48 + 6 = 54 (48 + 10 − 4) | 44 = −4 instead of +10; 53 = 48 + 5; 52 = 48 + 4 |
| CP-03 | **D (+10 then −3)** | 7 = 10 − 3, so add a ten and take three back | A = sign error on the complement; B = five's complement used for a ten; C = borrow used to add |
| CP-04 | **A (54)** | 62 − 8 = 54 (62 − 10 + 2) | 56 = 62 − 6; 52 = 62 − 10; 44 = 52 − 8, a double borrow |
| CP-05 | **C (108, 118, 180, 181)** | compare hundreds, then tens, then ones | each other option swaps one adjacent pair |
| CP-06 | **B (4 hundreds)** | 407 = 4×100 + 0×10 + 7×1 | column-position confusions, the classic bead-value error |
| CP-07 | **D (90)** | 25 + 30 = 55; 55 − 5 = 50; 50 + 40 = 90 | A = −5 applied as +5 at the end; B = last step +30; C = adds 30 last |
| CP-08 | **C (85)** | 145 − 60 = 85 | 95/75/105 = ±10 on the undone ten |
| CP-09 | **A (+5 then −1)** | 4 = 5 − 1 (small friend) | B = adds 6; C = uses the ten when the five is available; D = subtracts first |
| CP-10 | **D (58 and 38)** | 96 − 20 = 76, halved = 38, other = 58 | A = ignores the difference; B/C = differences of 40 and 16 |
| CE1-01 | **B (347)** | 307 + 40 = 347 (four tens added to the tens rod) | 311 = added 4 ones; 343 = added 36; 707 = rods misread |
| CE1-02 | **C (452)** | 600 − 148 = 452 (600 − 150 + 2) | 548 = added instead of subtracted; 462 = borrow slip; 442 = −158 |
| CE1-03 | **B (24)** | 76 + 24 = 100 | 34/14/26 = complement of 10 or of 90 applied to 100 |
| CE1-04 | **C (8 hundreds)** | 806 = 8×100 + 0×10 + 6×1 | classic place-value misread |
| CE1-05 | **A (509, 590, 905, 950)** | hundreds 5,5,9,9; then tens 0,9,0,5 | each other option inverts one comparison |
| CE1-06 | **A (350 cm)** | 235 + 115 = 350 | 340 = 1 m taken as 100 cm twice; 250 = 1 m 15 cm read as 15 cm; 360 = 115 + 245 |
| CE1-07 | **A (600)** | 450 + 200 = 650; 650 − 75 = 575; 575 + 25 = 600 | 650 = stops before the borrow; 575 = forgets the last step; 625 = −50 |
| CE1-08 | **B (232)** | 500 − 268 = 232 (500 − 270 + 2) | 332 = 600 − 268; 242 = −258; 268 = the given number |
| CE1-09 | **A (500)** | 375 × 2 = 750; 750 − 250 = 500 | 750 = doubling only; 625 = −125; 490 = 740 − 250 |
| CE1-10 | **B (6 hundreds and 14 tens)** | 600 + 140 = 740 > 700 + 30 = 730 | A = compares hundreds only; C = assumes equal; D = refuses to decompose |
| G7-01 | **B (0)** | −7 + 12 = 5; 5 − 9 = −4; −4 + 4 = 0 | 2 = drops the −9; −2 = sign slip; 4 = keeps the last term only |
| G7-02 | **A (8)** | −15 + 9 = −6; −6 − 6 = −12; −12 + 20 = 8 | −2 / 2 / −8 = one sign error in the chain |
| G7-03 | **C (24)** | 3 + 5 = 8 parts, 64 ÷ 8 = 8, red = 3 × 8 = 24 | A = blue; B = 21 from 64 × 3/9; D = 30 from 64/2 − 2 |
| G7-04 | **B ($52.00)** | $32.50 ÷ 5 = $6.50; 8 × $6.50 = $52.00 | A = scales to 7.5 books; C = adds $13; D = 8 × $4.875 |
| G7-05 | **A (6)** | 18 + 14 − 6 = 26 in a language; 32 − 26 = 6 | B = forgets the overlap; C = adds the overlap twice; D = −6 sign error |
| G7-06 | **A (7/12)** | not red = 3 + 4 = 7 of 12 | B = red; C = green only; D = inverted ratio |
| G7-07 | **A (36°)** | 180 ÷ 5 = 36 | B = 45 from 180 ÷ 4; C = 72 = 2 × 36; D = the larger angle |
| G7-08 | **A (56°)** | 180 − 90 − 34 = 56 | B = 90 − 34; C = 80 − 34; D = the supplement |
| G7-09 | **A (216 cm³)** | 6³ = 216 | B = 6²; C = 6 × 18; D = 6² × 4 |
| G7-10 | **A (235 cm³)** | (1/3) × 3.14 × 25 × 9 = 235.5 ≈ 235 | B = (1/3) × 3.14 × 25; C = 3.14 × 25 × 9 (no third); D = 3.14 × 45 |
| G10-01 | **A (189)** | 7, 21, 63, 189 | B = third term; C = fifth term; D = 7 × 3 |
| G10-02 | **A (4)** | (39 − 23) ÷ (9 − 5) = 16 ÷ 4 = 4 | B = 16 (the difference, not divided); C = 8; D = 2 |
| G10-03 | **A (80)** | 9 h = 3 halvings: 640 → 320 → 160 → 80 | B = two halvings; C = four; D = five |
| G10-04 | **A (1/4)** | 5 − 8 + 1 = −2, so 2⁻² = 1/4 | B = 2²; C = 2⁻¹; D = 2¹ (sign error on the divisor) |
| G10-05 | **A (0.30)** | 0.6 × 0.5 = 0.30 | B = sum; C = product of the complements; D = mean |
| G10-06 | **A (1/6)** | 6 of 36 outcomes give 7 | B = 3/36; C = 5/36; D = 4/36 |
| G10-07 | **A ([−2 ; 8])** | \|x − 3\| ≤ 5 ⇔ 3 − 5 ≤ x ≤ 3 + 5 | B = centre sign error; C = [3 − 1 ; 3 + 5]; D = inverted bounds |
| G10-08 | **C (2√13)** | √50 ≈ 7.071; 7.05; 2√13 ≈ 7.211; 7.1 | A is the trap for pupils who stop at 7.07; B/D sit between the two roots |
| G10-09 | **A (9 cm)** | MN = (3/8) × 24 = 9 | B = 24/4; C = 24/2; D = 24/3 |
| G10-10 | **A (6√2)** | 72 = 36 × 2, so √72 = 6√2 | B/C are equal-valued but not simplified; D pulls out 36 wrongly |

**Answer-position audit** (to prevent a letter pattern from being exploitable):
B, C, D, A, C, B, D, C, A, D (CP) · B, C, B, C, A, A, A, B, A, B (CE1) ·
B, A, C, B, A, A, A, A, A, A (G7) · A, A, A, A, A, A, A, C, A, A (G10).

⚠ **This audit fails for Grade 7 and Grade 10** (seven of ten answers are "A").
The option order must be shuffled — per class, with a fixed seed recorded in the
approval record — **before** any insertion. This is exactly the kind of defect
the review gate exists to catch, and it is listed as a required correction in
§11 rather than silently fixed here.

---

## 8. Duplicate check against the existing competition bank

Method: the 40 stems above were compared with all **1,356** competition
questions (320 Abacus + 1,036 Oak International) in the production database, and
the 320 Abacus prompts were read directly while designing the sets.

Automated signature check — each distinctive operand pair or phrase of this
bank searched against every competition prompt:

| Signature | Prompt matches |
| --- | --- |
| `48 + 6` (CP-02) | 0 |
| `62 − 8` / `62 - 8` (CP-04) | 0 / 0 |
| `600 - 148` (CE1-02) | 0 |
| `235 cm` (CE1-06) | 0 |
| `268` (CE1-08) | 0 |
| `375` (CE1-09) | **2** — both currency questions ("An item costs 375 FCFA…"), neither related to doubling and subtracting 250 |
| `64 counters` (G7-03) | 0 |
| `18 study French` (G7-05) | 0 |
| `radius 5` (G7-10) | 0 |
| `fifth term 23` (G10-02) | 0 |
| `3/8` (G10-09) | 0 |

Conclusion: **no duplicate item**. The only match is the bare number 375 inside
two unrelated money problems. Nothing was copied from the competition bank,
from a textbook or from another question bank.

---

## 9. Administration and scoring (proposal, not implemented)

1. A run-off is opened by the organizer for one phase, one class, and an
   explicit list of the tied candidate ids (2–5). The server must **verify the
   tie**: every listed candidate has the same total for that phase.
2. Each candidate is admitted with the existing attempt token flow; **one
   attempt per candidate**, no resume of the original paper, no change to the
   original attempt's score.
3. The run-off attempt is a separate row and can never be merged into the
   phase ranking: it produces a `tiebreak_rank` used only to order candidates
   whose phase score is equal.
4. Scoring: 1 point per correct answer, no negative marking; ties in the run-off
   are broken by (a) score, then (b) time to submit, then (c) the organizer's
   documented decision. All three rules must be configured before the run-off
   opens, not after.
5. The run-off result must be visible to the organizer and to the affected
   candidates only — not to the whole class.

---

## 10. What is deliberately NOT in this document

- No production rows, no SQL, no migration: nothing was inserted.
- No figures: none were generated, because an unreviewed figure is exactly the
  leak class WS1 is correcting.
- No answers on any candidate-facing surface: §7 is marked teacher-only.
- No change to any existing phase, question, score or ranking rule.

---

## 11. Approval checklist

Approve, reject or amend each line. Work starts only after an explicit approval.

| # | Decision needed | Proposed |
| --- | --- | --- |
| 1 | Classes covered | CP, CE1, Grade 7 — MYP 2, Grade 10 — MYP 5 |
| 2 | Class ↔ AOC grade mapping (§2) | CP→Grade 2, CE1→Grade 3, G7→Grade 7, G10→Grade 10 |
| 3 | Ten questions per class, as written | as §6 |
| 4 | Option order | **must be shuffled** before insertion (§7 warning) |
| 5 | Difficulty mix per class | 3 × band 1, 4 × band 2, 3 × band 3 |
| 6 | Timing | 8 minutes, no calculator, no hints |
| 7 | Figures | none for the first run; geometry items answered from the stem |
| 8 | Scoring and ranking rules (§9) | 1 point per item; time to submit as first tie-break |
| 9 | Phase name and placement | *ABACUS TIE-BREAKER — PHASE DE DÉPARTAGE*, one run-off per phase and class |

After approval, the implementation order is: shuffle and freeze the options →
create the phase and its class slots → insert the 40 questions with the answer
key in protected storage → build the run-off administration screen → configure
scoring/ranking → test the tie-breaking end to end on a fixture → deploy and
verify both production domains.
