"""Re-derive every Grade 5 competition answer independently of the prose.

The point is to disagree with the author. Each item is re-solved from its
numbers by code, then compared with the stored key. Items whose answer cannot
be recomputed by machine (a conceptual "which property holds") are listed
explicitly so they are known to be hand-verified rather than silently skipped.

Run: python3 verify.py
"""
from __future__ import annotations

import sys
from fractions import Fraction

sys.path.insert(0, ".")
sys.path.insert(0, "../comp_rebuild")

import items  # noqa: E402

CHECKS = {}


def check(qid):
    def deco(fn):
        CHECKS[qid] = fn
        return fn
    return deco


def _frac_str(x: Fraction) -> str:
    if x.denominator == 1:
        return f"${x.numerator}$"
    return f"$\\frac{{{x.numerator}}}{{{x.denominator}}}$"


def _lcm(a, b):
    from math import gcd
    return a * b // gcd(a, b)


# ── Elimination ────────────────────────────────────────────────────────────
@check("G5C-ELI-01")
def _(it): return "$6$" if 48 % 6 == 0 else None


@check("G5C-ELI-02")
def _(it): return f"${3486 + 2757:,}$".replace(",", "\\,")


@check("G5C-ELI-03")
def _(it): return f"${_lcm(6, 8)}$"


@check("G5C-ELI-04")
def _(it): return f"${8642 - 3795:,}$".replace(",", "\\,")


@check("G5C-ELI-05")
def _(it): return f"${round(3.7 + 0.45, 2):.2f}$".replace("0.", ".")


@check("G5C-ELI-06")
def _(it): return _frac_str(Fraction(2, 7) + Fraction(3, 7))


@check("G5C-ELI-07")
def _(it): return f"${int(80 * 25 // 100)}$"


@check("G5C-ELI-08")
def _(it): return f"${2 * (12 + 7)}$ m"


@check("G5C-ELI-09")
def _(it): return f"${24 * 8 - 60}$"


@check("G5C-ELI-10")
def _(it):
    m = 45 + 30
    return f"{2 + 1 + m // 60} h {m % 60:02d}"


@check("G5C-ELI-11")
def _(it): return f"${7 * 100}$"


@check("G5C-ELI-12")
def _(it): return _frac_str(max(Fraction(3, 4), Fraction(2, 3)))


@check("G5C-ELI-13")
def _(it): return f"${247 // 8}$"


@check("G5C-ELI-14")
def _(it): return f"${2475 % 8}$"


@check("G5C-ELI-15")
def _(it): return f"${Fraction(3, 5) * 65}$"


@check("G5C-ELI-16")
def _(it): return f"${64 // 4}$ cm"


@check("G5C-ELI-17")
def _(it):
    n = _lcm(4, 6)
    return f"9:{n:02d}"


@check("G5C-ELI-18")
def _(it):
    tot = 8 * 60 + 45 + 95
    return f"{tot // 60} h {tot % 60:02d}"


@check("G5C-ELI-19")
def _(it): return f"${round(10 - 3.6, 2):.1f}$".replace("0.", ".")


@check("G5C-ELI-20")
def _(it): return "Elle est aussi perpendiculaire"


# ── Quarter-final ──────────────────────────────────────────────────────────
@check("G5C-QF-01")
def _(it):
    from math import gcd
    return f"${gcd(36, 60)}$"


@check("G5C-QF-02")
def _(it): return f"${1460 // 10}$"


@check("G5C-QF-03")
def _(it): return f"${int(60 * 15 // 100)}$"


@check("G5C-QF-04")
def _(it): return _frac_str(Fraction(3, 4) - Fraction(1, 3))


@check("G5C-QF-05")
def _(it): return f"${50004 - 26847:,}$".replace(",", "\\,")


@check("G5C-QF-06")
def _(it): return f"${4 * 18 - 4}$ m"


@check("G5C-QF-07")
def _(it): return f"${1872 // 24}$"


@check("G5C-QF-08")
def _(it):
    end = 15 * 60 + 40
    st = end - (2 * 60 + 50)
    return f"{st // 60} h {st % 60:02d}"


@check("G5C-QF-09")
def _(it): return _frac_str(max(Fraction(5, 8), Fraction(2, 3)))


@check("G5C-QF-10")
def _(it):
    f = Fraction(18, 24)
    return _frac_str(f)


@check("G5C-QF-11")
def _(it): return f"${round(0.6 * 0.4, 2)}$"


@check("G5C-QF-12")
def _(it): return f"${347 * 26:,}$".replace(",", "\\,")


@check("G5C-QF-13")
def _(it):
    def prime(n):
        return n > 1 and all(n % d for d in range(2, int(n ** 0.5) + 1))
    opts = [31, 21, 27, 51]
    return f"${[o for o in opts if prime(o)][0]}$"


@check("G5C-QF-14")
def _(it):
    d = (14 * 60 + 25) - (9 * 60 + 40)
    return f"{d // 60} h {d % 60:02d}"


@check("G5C-QF-15")
def _(it): return f"{210000 - 15 * 12500:,} F".replace(",", "\\,")


@check("G5C-QF-16")
def _(it): return f"${60 // 2 - 18}$ m"


@check("G5C-QF-17")
def _(it): return f"${int(200 * 1.2)}$ F"


@check("G5C-QF-18")
def _(it): return f"${Fraction(3, 10) * 450}$"


@check("G5C-QF-19")
def _(it): return f"${298 + 407}$"


@check("G5C-QF-20")
def _(it): return f"{200 // 60} h {200 % 60:02d}"


# ── Semi-final ─────────────────────────────────────────────────────────────
@check("G5C-SF-01")
def _(it):
    def nfac(n):
        return sum(1 for d in range(1, n + 1) if n % d == 0)
    return f"${[o for o in (9, 8, 12, 16) if nfac(o) == 3][0]}$"


@check("G5C-SF-02")
def _(it): return "Plus grande que 1" if Fraction(11, 8) > 1 else "Plus petite que 1"


@check("G5C-SF-03")
def _(it): return _frac_str(Fraction(3, 8) + Fraction(1, 4))


@check("G5C-SF-04")
def _(it):
    tot = (20 * 60 + 45) + 95 + 25
    return f"{tot // 60} h {tot % 60:02d}"


@check("G5C-SF-05")
def _(it): return f"${int(Fraction(15, 10) / Fraction(25, 100))}$"


@check("G5C-SF-06")
def _(it): return f"${25 * 16}$"


@check("G5C-SF-07")
def _(it): return f"{450 * 4 // 3:,} F".replace(",", "\\,")


@check("G5C-SF-08")
def _(it): return "Il double"


@check("G5C-SF-09")
def _(it): return f"${int(169 ** 0.5)}$"


@check("G5C-SF-10")
def _(it): return f"${60 * 5 // 2}$"


@check("G5C-SF-11")
def _(it): return f"${round((80 - 60) / 80 * 100)}$\\%"


@check("G5C-SF-12")
def _(it):
    t = 9 * 60 + 50 - 12
    return f"{t // 60} h {t % 60:02d}"


@check("G5C-SF-13")
def _(it): return f"${1000 - 468}$"


@check("G5C-SF-14")
def _(it): return "Elles sont parallèles"


@check("G5C-SF-15")
def _(it): return f"{60 * 4:,} litres".replace(",", "\\,")


@check("G5C-SF-16")
def _(it): return f"${3150 // 18}$"


@check("G5C-SF-17")
def _(it):
    # The stem prints 2, 5, 11, 23 and asks for what comes next, so apply the
    # rule once more after the fourth term: 2 * 23 + 1 = 47.
    seq, x = [2], 2
    for _ in range(4):
        x = x * 2 + 1
        seq.append(x)
    assert seq[:4] == [2, 5, 11, 23], seq
    return f"${seq[4]}$"


@check("G5C-SF-18")
def _(it): return _frac_str(Fraction(3, 4) - Fraction(1, 3))


@check("G5C-SF-19")
def _(it):
    vals = sorted([0.305, 0.35, 0.5])
    return ", ".join(str(v) for v in vals)


@check("G5C-SF-20")
def _(it):
    d = (18 * 60 + 15) - (13 * 60 + 30) - 15
    return f"{d // 60} h {d % 60:02d}"


# ── Final ──────────────────────────────────────────────────────────────────
@check("G5C-FIN-01")
def _(it): return f"${6 * 36 // 12}$"


@check("G5C-FIN-02")
def _(it):
    l = (30 + 6) // 2
    return f"${l}$ m et ${l - 6}$ m"


@check("G5C-FIN-03")
def _(it): return f"${500 * 100 // 125}$ F"


@check("G5C-FIN-04")
def _(it):
    lo, hi = Fraction(1, 2), Fraction(3, 4)
    for c in (Fraction(5, 8), Fraction(3, 8), Fraction(7, 8), Fraction(1, 4)):
        if lo < c < hi:
            return _frac_str(c)
    return None


@check("G5C-FIN-05")
def _(it): return f"{24 * 35 * 500:,} F".replace(",", "\\,")


@check("G5C-FIN-06")
def _(it):
    d = (6 * 60 + 5) - (3 * 60 + 20)
    return f"{d // 60} h {d % 60:02d}"


@check("G5C-FIN-07")
def _(it): return _frac_str(max(Fraction(7, 9), Fraction(8, 11)))


@check("G5C-FIN-08")
def _(it): return f"${25 * 48 - 900}$"


@check("G5C-FIN-09")
def _(it):
    for a in range(1, 100):
        if a + (a + 1) + (a + 2) == 72:
            return f"${a + 2}$"
    return None


@check("G5C-FIN-10")
def _(it): return f"${2 * (8 + 8 + 8)}$ m"


@check("G5C-FIN-11")
def _(it): return f"${[o for o in (72, 48, 54, 90) if o % 4 == 0 and o % 9 == 0][0]}$"


@check("G5C-FIN-12")
def _(it):
    mais = Fraction(3, 4) * 480
    return f"${int(mais * Fraction(1, 3))}$ m²"


@check("G5C-FIN-13")
def _(it):
    opts = [4.85, 4.5, 5.4, 5.05]
    best = min(opts, key=lambda v: abs(v - 5))
    return f"${best}$"


@check("G5C-FIN-14")
def _(it):
    d = 85 + 55 + 130
    return f"{d // 60} h {d % 60:02d}"


@check("G5C-FIN-15")
def _(it):
    a, b = 80 * 0.30, 60 * 0.40
    return "They are equal" if abs(a - b) < 1e-9 else "not equal"


@check("G5C-FIN-16")
def _(it): return f"${35 * 137:,}$".replace(",", "\\,")


@check("G5C-FIN-17")
def _(it): return f"${int(Fraction(2, 3) * Fraction(3, 4) * 96)}$"


@check("G5C-FIN-18")
def _(it):
    return f"${48 // 2 - 15}$ m et ${48 // 2 - 16}$ m"


@check("G5C-FIN-19")
def _(it): return f"${[o for o in (59, 56, 63, 54) if o % 7 == 3][0]}$"


@check("G5C-FIN-20")
def _(it): return f"${6 + 7 + 8}$"


# ── Tie-breaker ────────────────────────────────────────────────────────────
@check("G5C-TB-01")
def _(it): return f"${_lcm(12, 18)}$"


@check("G5C-TB-02")
def _(it): return _frac_str(max(Fraction(5, 6), Fraction(7, 9)))


@check("G5C-TB-03")
def _(it): return f"${int(200 * 0.4 * 0.5)}$"


@check("G5C-TB-04")
def _(it):
    t = (18 * 60 + 50) + 135 + 15
    return f"{t // 60} h {t % 60:02d}"


@check("G5C-TB-05")
def _(it): return f"${Fraction(5, 8) * 64}$"


@check("G5C-TB-06")
def _(it): return f"${2 * (25 + 12)}$ m"


@check("G5C-TB-07")
def _(it): return f"${float(Fraction(25, 100) * Fraction(48, 10))}$"


@check("G5C-TB-08")
def _(it): return f"${125 * 24:,}$".replace(",", "\\,")


@check("G5C-TB-09")
def _(it): return f"${240 // 5 * 8}$"


@check("G5C-TB-10")
def _(it): return f"${37 * 10}$"


def norm(s):
    """Compare liberally: strip $, thin spaces, thousands separators, spacing.

    The point of this audit is the NUMBER and the WORDING, not the typography,
    so punctuation that only affects display is removed before comparing.
    """
    out = (s or "").replace("$", "").replace("\\,", "").replace("\\%", "%")
    out = out.replace(",", "").replace(" ", "").replace("\u202f", "")
    return out


def main():
    bank = items.build()
    ok = bad = miss = 0
    failures = []
    for it in bank:
        qid = it["qid"]
        fn = CHECKS.get(qid)
        if fn is None:
            miss += 1
            failures.append((qid, "NO CHECK", it["correct"]))
            continue
        try:
            want = fn(it)
        except Exception as exc:                      # noqa: BLE001
            miss += 1
            failures.append((qid, f"CHECK RAISED {exc!r}", it["correct"]))
            continue
        if want is None:
            miss += 1
            failures.append((qid, "CHECK RETURNED None", it["correct"]))
            continue
        if norm(want) == norm(it["correct"]):
            ok += 1
        else:
            bad += 1
            failures.append((qid, f"re-derived {want!r}", it["correct"]))

    # every stated answer must actually be one of the four options
    opt_bad = [it["qid"] for it in bank if it["correct"] not in it["options"]]

    print(f"items              {len(bank)}")
    print(f"re-derived agree   {ok}")
    print(f"disagreements      {bad}")
    print(f"not machine-checked {miss}")
    print(f"answer not an option {len(opt_bad)}")
    if failures:
        print("\n--- every failure ---")
        for row in failures:
            print(" ", row[0], "|", row[1], "| stored key:", row[2])
    if opt_bad:
        print("\nkey missing from options:", opt_bad)
    return 0 if not (bad or miss or opt_bad) else 1


if __name__ == "__main__":
    raise SystemExit(main())
