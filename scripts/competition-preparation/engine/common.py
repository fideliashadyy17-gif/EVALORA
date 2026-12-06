"""Shared helpers for the EVALORA competition-preparation question engine."""

from __future__ import annotations

import hashlib
import math
import random
import re
from typing import Any

# ---------------------------------------------------------------------------
# Normalisation — must match the SQL in corpus/README.md exactly.
# ---------------------------------------------------------------------------

def normalize(text: str) -> str:
    """Reproduce the SQL normalisation used to build the originality corpus."""
    s = text.replace("\t", " ").replace("\n", " ").replace("\r", " ")
    s = re.sub(" +", " ", s)
    s = s.lower()
    s = re.sub("[0-9]+", "N", s)
    return s


def stable_rng(*parts: Any) -> random.Random:
    """Deterministic RNG seeded from stable string parts."""
    key = "|".join(str(p) for p in parts)
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
    return random.Random(int(digest[:16], 16))


# ---------------------------------------------------------------------------
# Question construction
# ---------------------------------------------------------------------------

def question(
    stem: str,
    solution: list[str],
    answer: str,
    figure: str | None = None,
    tier: int = 1,
) -> dict:
    """Build one question record. Solution steps must be >= 2 and explanatory."""
    stem = stem.strip()
    answer = answer.strip()
    assert stem, "empty stem"
    assert solution and len(solution) >= 2, f"solution too short: {stem[:60]!r}"
    assert all(s.strip() for s in solution), f"empty solution step: {stem[:60]!r}"
    assert answer, f"empty answer: {stem[:60]!r}"
    return {
        "stem": stem,
        "solution": [s.strip() for s in solution],
        "solution_steps": max(2, len(solution)),
        "answer": answer,
        "figure": figure,
        "tier": int(tier),
    }


# ---------------------------------------------------------------------------
# Number helpers
# ---------------------------------------------------------------------------

def gcd(a: int, b: int) -> int:
    while b:
        a, b = b, a % b
    return abs(a)


def lcm(a: int, b: int) -> int:
    return abs(a * b) // gcd(a, b) if a and b else 0


def simp(num: int, den: int) -> tuple[int, int]:
    g = gcd(num, den)
    return num // g, den // g


def frac_tex(num: int, den: int) -> str:
    n, d = simp(num, den)
    if d == 1:
        return str(n)
    if d < 0:
        n, d = -n, -d
    return rf"\frac{{{n}}}{{{d}}}"


def frac_text(num: int, den: int, lang: str) -> str:
    n, d = simp(num, den)
    if d == 1:
        return str(n)
    if d < 0:
        n, d = -n, -d
    return f"{n}/{d}"


def rng_int(rng: random.Random, lo: int, hi: int) -> int:
    return rng.randint(lo, hi)


def distinct(rng: random.Random, lo: int, hi: int, k: int) -> list[int]:
    return rng.sample(range(lo, hi + 1), k)


def shuffled(rng: random.Random, items: list[Any]) -> list[Any]:
    out = list(items)
    rng.shuffle(out)
    return out


def int_with_commas(n: int) -> str:
    return f"{n:,}".replace(",", "\\,")


def words_en(n: int) -> str:
    """English number words up to 999 999 (for number-name questions)."""
    ones = [
        "zero", "one", "two", "three", "four", "five", "six", "seven", "eight",
        "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen",
        "sixteen", "seventeen", "eighteen", "nineteen",
    ]
    tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy",
            "eighty", "ninety"]

    def under1000(x: int) -> str:
        if x < 20:
            return ones[x]
        if x < 100:
            t, o = divmod(x, 10)
            return tens[t] + ("-" + ones[o] if o else "")
        h, r = divmod(x, 100)
        return ones[h] + " hundred" + (" and " + under1000(r) if r else "")

    if n < 1000:
        return under1000(n)
    th, r = divmod(n, 1000)
    return under1000(th) + " thousand" + (" " + under1000(r) if r else "")


ONES_FR = [
    "zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit",
    "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize",
    "dix-sept", "dix-huit", "dix-neuf",
]
DIZ_FR = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante",
          "soixante", "quatre-vingt", "quatre-vingt"]


def words_fr_100(n: int) -> str:
    """French number words up to 99 (sufficient for CP/CE1 level)."""
    if n < 20:
        return ONES_FR[n]
    t, o = divmod(n, 10)
    if t == 7 or t == 9:
        base = DIZ_FR[t] + "-" + ONES_FR[10 + o]
        return base.replace("vingt-et-onze", "vingt et onze").replace(
            "quatre-vingt-onze", "quatre-vingt-onze")
    if t == 8 and o == 0:
        return "quatre-vingts"
    s = DIZ_FR[t]
    if o == 1 and t != 8:
        return s + " et un"
    if o:
        return s + "-" + ONES_FR[o]
    return s


def words_fr(n: int) -> str:
    """French number words up to 999 999 (standard modern French)."""
    if n < 100:
        return words_fr_100(n)
    if n < 1000:
        h, r = divmod(n, 100)
        head = ("cent" if h == 1 else ONES_FR[h] + " cent")
        if h > 1 and r == 0:
            head += "s"
        return head + (" " + words_fr(r) if r else "")
    if n < 1_000_000:
        th, r = divmod(n, 1000)
        if th == 1:
            head = "mille"
        else:
            head = words_fr(th) + " mille"
        return head + (" " + words_fr(r) if r else "")
    return str(n)


# ---------------------------------------------------------------------------
# Small LaTeX builders
# ---------------------------------------------------------------------------

def op_tex(kind: str) -> str:
    return {"add": "+", "sub": "-", "mul": "\\times", "div": "\\div"}[kind]


OP_WORD = {
    "en": {"add": "Add", "sub": "Subtract", "mul": "Multiply", "div": "Divide"},
    "fr": {"add": "Additionne", "sub": "Soustrais", "mul": "Multiplie",
           "div": "Divise"},
}


def vertical_block(a: int, b: int, kind: str, op: str = "?") -> str:
    """A monospace-style column calculation block used inside stems."""
    res_a, res_b, sym = str(a), str(b), op
    width = max(len(res_a), len(res_b)) + 1
    lines = [
        res_a.rjust(width),
        (sym + " " + res_b).rjust(width) if kind == "sub" else ("+ " + res_b).rjust(width),
        "-" * width,
    ]
    return "\n".join(lines)


def deg(n: int | float) -> str:
    return f"{n}^\\circ"
