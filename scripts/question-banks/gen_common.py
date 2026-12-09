"""Shared helpers for the per-class question generators.

Authoring contract for every generator:

* the item is built from a *correct* answer plus three *reasoned* distractors
  (each one a real misconception or a plausible mis-step), never random noise;
* the correct letter is placed by a seeded shuffle so the key has no pattern;
* the solution shows the working that produces the correct option **and**
  explains why the strongest distractor is wrong;
* every figure is drawn from the question state.

`Bank` collects items, keeps ids and AOC counts consistent, and refuses to add
an item whose options are not four distinct texts.
"""
from __future__ import annotations

import hashlib
import random
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

import model


class Bank:
    def __init__(self, prefix: str, class_grade: str, class_label: str, language: str,
                 aocs: Sequence[str], seed: int = 17):
        self.prefix = prefix
        self.class_grade = class_grade
        self.class_label = class_label
        self.language = language
        self.aocs = list(aocs)
        self.items: List[Dict] = []
        self.rng = random.Random(seed)
        self._n = 0
        self.aoc_counts: Dict[str, int] = {a: 0 for a in self.aocs}

    # ── core ────────────────────────────────────────────────────────────
    def add(self, aoc: str, difficulty: str, stem: str, correct: str,
            wrongs: Sequence[str], solution: str, skill: str, figure=None,
            seed: Optional[int] = None) -> None:
        if aoc not in self.aoc_counts:
            raise ValueError(f"{self.prefix}: AOC not in the approved set: {aoc!r}")
        options = list(dict.fromkeys([correct] + [w for w in wrongs]))
        # top up if a distractor collapsed onto another (keeps the item honest)
        filler = (["Aucune de ces réponses", "On ne peut pas savoir"] if self.language == "fr"
                  else ["None of these", "Cannot be determined"]) + ["0", "1"]
        for f in filler:
            if len(options) >= 4:
                break
            if f not in options:
                options.append(f)
        if len(options) != 4:
            raise ValueError(f"{self.prefix}: bad option set {options}")
        rng = random.Random(seed if seed is not None else self.rng.randrange(10 ** 9))
        correct_text = options[0]
        distractor_texts = options[1:]
        rng.shuffle(distractor_texts)
        place = rng.randrange(4)
        final = distractor_texts[:]
        final.insert(place, correct_text)
        self._n += 1
        ident = f"{self.prefix}-{self._n:03d}"
        self.items.append(model.item(
            ident, aoc, difficulty, stem, final, "ABCD"[place], solution, skill, figure
        ))
        self.aoc_counts[aoc] += 1

    # ── convenience wrappers ────────────────────────────────────────────
    def numeric(self, aoc: str, difficulty: str, stem: str, value, wrongs: Sequence,
                solution: str, skill: str, fmt=lambda v: f"${v}$", figure=None) -> None:
        self.add(aoc, difficulty, stem, fmt(value), [fmt(w) for w in wrongs],
                 solution, skill, figure)

    @property
    def count(self) -> int:
        return len(self.items)

    def section(self) -> Dict:
        return {
            "class_grade": self.class_grade,
            "class_label": self.class_label,
            "language": self.language,
            "aocs": self.aocs,
            "items": self.items,
        }


# ── number-word helpers ────────────────────────────────────────────────────
FR_UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf",
            "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept",
            "dix-huit", "dix-neuf"]
FR_TENS = {2: "vingt", 3: "trente", 4: "quarante", 5: "cinquante", 6: "soixante",
           7: "soixante-dix", 8: "quatre-vingt", 9: "quatre-vingt-dix"}
EN_UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
            "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
            "seventeen", "eighteen", "nineteen"]
EN_TENS = {2: "twenty", 3: "thirty", 4: "forty", 5: "fifty", 6: "sixty", 7: "seventy",
           8: "eighty", 9: "ninety"}


def fr_number(n: int) -> str:
    if n < 20:
        return FR_UNITS[n]
    if n < 70:
        t, u = divmod(n, 10)
        base = FR_TENS[t]
        if u == 0:
            return base
        if u == 1:
            return f"{base}-et-un"
        return f"{base}-{FR_UNITS[u]}"
    if n < 80:
        u = n - 60
        if u == 11:
            return "soixante-et-onze"
        return f"soixante-{FR_UNITS[u]}"
    if n < 100:
        u = n - 80
        if u == 0:
            return "quatre-vingts"
        return f"quatre-vingt-{FR_UNITS[u]}"
    if n < 1000:
        c, r = divmod(n, 100)
        head = "cent" if c == 1 else f"{FR_UNITS[c]} cent"
        if r == 0:
            return head + ("s" if c > 1 else "")
        return f"{head} {fr_number(r)}"
    return str(n)


def en_number(n: int) -> str:
    if n < 20:
        return EN_UNITS[n]
    if n < 100:
        t, u = divmod(n, 10)
        return EN_TENS[t] if u == 0 else f"{EN_TENS[t]}-{EN_UNITS[u]}"
    if n < 1000:
        c, r = divmod(n, 100)
        head = f"{EN_UNITS[c]} hundred"
        if r == 0:
            return head
        return f"{head} and {en_number(r)}"
    return str(n)


def digits(n: int) -> List[int]:
    s = str(abs(n))
    return [int(c) for c in s]


# ── distractor recipes ────────────────────────────────────────────────────
def near_misses(value: int, spread: Iterable[int] = (1, -1, 10, -10, 2, -2, 100, 8)) -> List[int]:
    out = []
    for d in spread:
        cand = value + d
        if cand >= 0 and cand != value and cand not in out:
            out.append(cand)
        if len(out) == 3:
            break
    return out


def shuffled_digits(n: int) -> Optional[int]:
    ds = digits(n)
    if len(set(ds)) < 2:
        return None
    rng = random.Random(n)
    for _ in range(12):
        rng.shuffle(ds)
        cand = int("".join(map(str, ds)))
        if cand != n and cand >= 0:
            return cand
    return None


# ── figure shorthands ─────────────────────────────────────────────────────
def nl(spec: Dict):
    return ("number_line", spec)


def chart(spec: Dict):
    return ("bar_chart", spec)


def venn(spec: Dict):
    return ("venn2", spec)


def grid(spec: Dict):
    return ("coordinate_grid", spec)


def geom(kind: str, spec: Dict):
    return (kind, spec)


def seeded(*parts) -> int:
    return int(hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()[:12], 16)
