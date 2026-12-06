# Grade 10 — four duplicate items: proposed replacements
## For review before anything is changed

**Status: PROPOSAL ONLY.** Nothing in this document has been written to the
database. No existing question, option, answer key or figure has been replaced,
edited, deactivated or deleted. The four duplicates are still live exactly as
they were, and the replacement items below exist only in this file.

Written 2026-12-07 · event `ABACUS MENTAL MATH COMPETITION` (`6b59f9bf…`) ·
class `Grade 10 — MYP 5` · every item 1 point, single choice, 4 options.

---

## 1. What is wrong, precisely

Four Grade 10 items appear in **two different phases** with the same data and the
same answer. A candidate who sat the earlier phase meets the same question — and
remembers its answer — in the later one.

| # | Earlier phase | Later phase | Content | Answer |
| --- | --- | --- | --- | --- |
| 1 | quarter-final `qf_q17` (EN) | final `final_q09` (FR) | Thalès, $AM=2$, $AB=5$, $AN=3$, $AC=8$ | $(MN)\parallel(BC)$ |
| 2 | quarter-final `qf_q19` (EN) | semi-final `semi_q07` (EN) | two fair dice, at least one 6 | $11/36$ |
| 3 | quarter-final `qf_q12` (EN) | semi-final `semi_q20` (EN) | 4 red / 6 other, two draws without replacement, both red | $2/15$ |
| 4 | semi-final `semi_q16` (EN) | final `final_q11` (FR) | $\dfrac{6}{\sqrt3}$ with a whole denominator | $2\sqrt3$ |

---

## 2. Which one is replaced, and why

Only the **later** occurrence is replaced, in each pair. The earlier phase keeps
its item untouched, so one phase's content changes per pair, never both — the
score distribution of the quarter-final and the semi-final stays as designed
except for the one item that was compromised by repetition.

| Replaces | Phase | Keeps its item |
| --- | --- | --- |
| `semi_q07` | semi-final | `qf_q19` (quarter-final) |
| `semi_q20` | semi-final | `qf_q12` (quarter-final) |
| `final_q09` | final | `qf_q17` (quarter-final) |
| `final_q11` | final | `semi_q16` (semi-final) |

---

## 3. The four replacements

Every replacement keeps the same **learning objective**, the same **difficulty
band** (one-step application of a method already taught; no multi-step
reasoning), the same **format** (single choice, 4 options, exactly one correct),
the same **value** (1 point) and the same **language** as the item it replaces.

### R1 — replaces `semi_q07` (probability, compound event) — English

> Two fair dice are rolled. What is the probability that the **sum is 8**?

| Option | Value |
| --- | --- |
| A | $\dfrac{5}{36}$ ✔ |
| B | $\dfrac{1}{6}$ |
| C | $\dfrac{1}{9}$ |
| D | $\dfrac{5}{12}$ |

*Verification*: the sums equal to 8 are (2,6), (3,5), (4,4), (5,3), (6,2) — five
of 36 equally likely outcomes. $\frac{5}{36}$ cannot be simplified.
*Objective kept*: count the favourable outcomes of a two-dice sample space, the
same skill as "at least one 6". *Difficulty*: same band — both need the 36-cell
space, neither needs the complement rule.

### R2 — replaces `semi_q20` (dependent events without replacement) — English

> A jar holds 4 red and 6 green sweets. Two sweets are taken without
> replacement. What is the probability that **exactly one** is red?

| Option | Value |
| --- | --- |
| A | $\dfrac{8}{15}$ ✔ |
| B | $\dfrac{4}{15}$ |
| C | $\dfrac{1}{2}$ |
| D | $\dfrac{7}{15}$ |

*Verification*: red-then-green $=\frac{4}{10}\times\frac{6}{9}=\frac{24}{90}$;
green-then-red $=\frac{6}{10}\times\frac{4}{9}=\frac{24}{90}$; sum
$=\frac{48}{90}=\frac{8}{15}$. Distractors are the single branch ($\frac{4}{15}$
is one branch, $\frac{8}{15}$ doubled by mistake gives $\frac{8}{15}$… note
$\frac{1}{2}$ is the with-replacement value, and $\frac{7}{15}$ is the
"at least one red" value) — each distractor is a real error, not noise.
*Objective kept*: tree of two dependent draws. *Difficulty*: same band; the
original "both red" is one branch, this is the union of two branches — the same
method, one extra addition.

### R3 — replaces `final_q09` (Thalès) — **French** (the phase's language)

> Dans un triangle $ABC$, $M \in [AB]$ et $N \in [AC]$. On donne $AM = 3$ cm,
> $AB = 7{,}5$ cm, $AN = 4$ cm et $AC = 10$ cm, les points étant alignés dans le
> même ordre. Que peut-on dire des droites $(MN)$ et $(BC)$ ?

| Option | Value |
| --- | --- |
| A | Elles sont parallèles. ✔ |
| B | Elles sont sécantes. |
| C | Elles sont confondues. |
| D | On ne peut pas conclure. |

*Verification*: $\frac{AM}{AB}=\frac{3}{7{,}5}=0{,}4$ and
$\frac{AN}{AC}=\frac{4}{10}=0{,}4$ — equal ratios in the same order, so the
converse of Thalès gives $(MN)\parallel(BC)$.
*Objective kept*: decide parallelism from a ratio comparison. The original
compared $\frac{2}{5}$ and $\frac{3}{8}$ (unequal → not parallel); this one
compares equal ratios in a non-obvious decimal ($0{,}4$), the same decision with
the opposite outcome — so a candidate who remembers "the answer was *not*
parallel" is wrong, which is precisely what the duplicate made impossible.
*Difficulty*: same band (one ratio comparison), same language, same 4-option
shape.

### R4 — replaces `final_q11` (radicals) — **French**

> En rendant le dénominateur entier, $\dfrac{10}{\sqrt{5}}$ s'écrit :

| Option | Value |
| --- | --- |
| A | $2\sqrt{5}$ ✔ |
| B | $5\sqrt{2}$ |
| C | $\dfrac{\sqrt{5}}{2}$ |
| D | $10\sqrt{5}$ |

*Verification*: $\frac{10}{\sqrt5}=\frac{10\sqrt5}{5}=2\sqrt5$. Distractors are
the classic slips: swapping the factors (B), dividing instead of dividing the
numerator (C), and forgetting to divide by $\sqrt5\cdot\sqrt5=5$ (D).
*Objective kept*: rationalise a one-term radical denominator and simplify.
*Difficulty*: same band as $\frac{6}{\sqrt3}$, different numbers, and no option
is numerically equal to the answer.

---

## 4. Checks the replacements pass

| Check | R1 | R2 | R3 | R4 |
| --- | --- | --- | --- | --- |
| Exactly one correct option | ✔ | ✔ | ✔ | ✔ |
| No option numerically equal to the answer | ✔ | ✔ | ✔ | ✔ |
| Answer not stated in the stem | ✔ | ✔ | ✔ | ✔ |
| Answer not carried by a figure (these items have no figure) | ✔ | ✔ | ✔ | ✔ |
| Same objective as the item it replaces | ✔ | ✔ | ✔ | ✔ |
| Same difficulty band (one-step, method already taught) | ✔ | ✔ | ✔ | ✔ |
| Same language as the phase | EN | EN | FR | FR |
| Format: single choice, 4 options, 1 point | ✔ | ✔ | ✔ | ✔ |
| Duplicate signature vs the other 319 Abacus items (operand sets) | to re-run at insertion | | | |

The last row is deliberately left open: the duplicate-signature search is run
against the live bank at the moment of insertion, not before, so it covers any
item added in the meantime.

---

## 5. What happens on approval

On your approval, and only then, in one bounded transaction:

1. the four items above are inserted as new content in their phases;
2. the four duplicated originals (`semi_q07`, `semi_q20`, `final_q09`,
   `final_q11`) are **deactivated from their phase**, not deleted — the record of
   what was asked stays in the database for audit;
3. the duplicate-signature and one-correct-option checks are re-run against all
   320 items and reported;
4. the change is reported here with the ids, and the phases stay `draft` /
   inactive exactly as they are now — nothing is opened to candidates by this.

If you prefer to keep an original and drop a replacement, say which: the pairing
is one-for-one, so any subset can be applied.
