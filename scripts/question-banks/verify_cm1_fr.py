#!/usr/bin/env python3
"""Independent re-derivation of the Grade 5 French bank's answer keys.

This deliberately does *not* reuse the generator's arithmetic helpers. It reads
the printed stem the way a candidate would, recomputes the mathematics from the
text alone, and compares the result with the key. A bank that passes only
because it agrees with itself would prove nothing.

Coverage is reported honestly: every stem shape that can be re-derived
automatically is checked, and anything left over is listed by shape so it can be
read by hand rather than quietly assumed correct.

Usage:  python3 verify_cm1_fr.py
Exit code 0 means no disagreement was found.
"""
from __future__ import annotations

import re
import sys
from fractions import Fraction
from math import gcd
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import bank_cm1_fr as bank

PASS: list = []
FAIL: list = []
SKIP: list = []

FRAC = r"\\frac\{(\d+)\}\{(\d+)\}"


def frac_of(text: str) -> Fraction:
    """Read '(3)/(4)', '12', '7.5', '12,5' or a LaTeX fraction as a Fraction."""
    t = text.strip().replace(" ", "").replace(",", ".").replace("$", "")
    m = re.fullmatch(FRAC, t)
    if m:
        return Fraction(int(m.group(1)), int(m.group(2)))
    m = re.fullmatch(r"\(?(-?\d+)\)?/\(?(\d+)\)?", t)
    if m:
        return Fraction(int(m.group(1)), int(m.group(2)))
    if re.fullmatch(r"-?\d+\.\d+", t):
        whole, dec = t.split(".")
        return Fraction(int(whole + dec), 10 ** len(dec))
    return Fraction(int(t))


def hhmm(total_minutes: int) -> str:
    h, m = divmod(total_minutes, 60)
    return f"{h}{m:02d}" if h else f"0{m:02d}" if m else "0"


def digits_of(text: str) -> str:
    """All digits, for single-value answers (e.g. '18 m' -> '18')."""
    return re.sub(r"[^\d]", "", text)


def pair_of(text: str) -> str:
    """Two values separated by 'et', keeping the separator ('9 m et 8 m')."""
    nums = re.findall(r"\d+", text)
    return "et".join(nums)


def record(it, ok: bool, why: str) -> None:
    (PASS if ok else FAIL).append((it["id"], why))


def check(it) -> bool:
    """Return True when this item was checked, False when it could not be."""
    stem = it["stem"]
    correct = it["options"]["ABCD".index(it["answer"])]
    s = stem.replace("\\,", "")

    # ── A. bare arithmetic: "Calcule a <op> b" ────────────────────────────
    m = re.match(r"^Calcule \$(\d+)\s*(\\times|\\div|\+|-)\s*\$?(\d+)\$\s*\.?$", s)
    if not m:
        m = re.match(r"^Calcule \$(\d+)\$?\s*(\\times|\\div|\+|-)\s*\$(\d+)\$", s)
    if m:
        a, op, bb = int(m.group(1)), m.group(2), int(m.group(3))
        truth = {"+": lambda: a + bb, "-": lambda: a - bb,
                 "\\times": lambda: a * bb,
                 "\\div": lambda: Fraction(a, bb)}[op]()
        got = frac_of(correct)
        record(it, got == truth, f"{a} {op} {bb} = {truth}, clé {got}")
        return True

    # ── B. "Calcule a \times b" written with the command inside ──────────
    m = re.match(r"^Calcule \$(\d+)\$? (\\times|\\div) \$?(\d+)\$", s)
    if m:
        a, op, bb = int(m.group(1)), m.group(2), int(m.group(3))
        truth = a * bb if op == "\\times" else Fraction(a, bb)
        got = frac_of(correct)
        record(it, got == truth, f"{a} {op} {bb} = {truth}, clé {got}")
        return True

    # ── B2. "de deux façons ... a \times b" ──────────────────────────────
    m = re.search(r"deux façons différentes \$?\$?(\d+)\\times(\d+)", s)
    if not m:
        m = re.search(r"deux façons différentes \$(\d+) \\times (\d+)\$", s)
    if m:
        a, bb = int(m.group(1)), int(m.group(2))
        truth = a * bb
        got = int(digits_of(correct))
        record(it, got == truth, f"{a}×{bb} = {truth}, clé {got}")
        return True

    # ── B3. rectangle "L m de longueur et l m de largeur. Quel est son périmètre"
    m = re.search(r"\$(\d+)\$ m de longueur et \$(\d+)\$ m de largeur\. Quel est son périmètre", s)
    if m:
        L, l = int(m.group(1)), int(m.group(2))
        truth = 2 * (L + l)
        got = int(digits_of(correct))
        record(it, got == truth, f"2×({L}+{l}) = {truth}, clé {got}")
        return True

    # ── B4. "Un terrain rectangulaire mesure L m sur l m" ─────────────────
    m = re.search(r"terrain rectangulaire mesure \$(\d+)\$ m sur \$(\d+)\$ m", s)
    if m:
        L, l = int(m.group(1)), int(m.group(2))
        truth = 2 * (L + l)
        got = int(digits_of(correct))
        record(it, got == truth, f"2×({L}+{l}) = {truth}, clé {got}")
        return True

    # ── B5. rows × seats ──────────────────────────────────────────────────
    m = re.search(r"\$(\d+)\$ rangées de \$(\d+)\$ sièges", s)
    if m:
        truth = int(m.group(1)) * int(m.group(2))
        got = int(digits_of(correct))
        record(it, got == truth, f"{m.group(1)}×{m.group(2)} = {truth}, clé {got}")
        return True

    # ── B6. two-lot subtraction ───────────────────────────────────────────
    m = re.search(r"produit \$(\d+)\$ kg de maïs\. La récolte est vendue en deux lots de \$(\d+)\$ kg et \$(\d+)\$", s)
    if m:
        truth = int(m.group(1)) - int(m.group(2)) - int(m.group(3))
        got = int(digits_of(correct))
        record(it, got == truth, f"{m.group(1)}−{m.group(2)}−{m.group(3)} = {truth}, clé {got}")
        return True

    # ── B7. fraction of a reservoir, same denominators ────────────────────
    m = re.search(r"rempli aux \$" + FRAC + r"\$ le matin et aux \$" + FRAC + r"\$ l'après-midi", s)
    if m:
        n1, d1, n2, d2 = int(m.group(1)), int(m.group(2)), int(m.group(3)), int(m.group(4))
        truth = Fraction(n1, d1) + Fraction(n2, d2)
        got = frac_of(re.findall(FRAC, correct)[0] if FRAC in correct else correct)
        record(it, got == truth, f"{n1}/{d1}+{n2}/{d2} = {truth}, clé {got}")
        return True

    # ── C. fraction ± fraction ────────────────────────────────────────────
    m = re.match(r"^Calcule \$" + FRAC + r" ([+-]) " + FRAC + r"\$\.?$", s)
    if m:
        n1, d1, sgn, n2, d2 = (int(m.group(1)), int(m.group(2)), m.group(3),
                               int(m.group(4)), int(m.group(5)))
        truth = Fraction(n1, d1) + (Fraction(n2, d2) if sgn == "+" else -Fraction(n2, d2))
        got = frac_of(correct)
        record(it, got == truth, f"{n1}/{d1} {sgn} {n2}/{d2} = {truth}, clé {got}")
        return True

    # ── D. fraction of a quantity ─────────────────────────────────────────
    m = re.match(r"^Calcule \$\\(\w+){?" if False else
                 r"^Calcule \$" + FRAC + r"\$ de \$(\d+)\$\.$", s)
    if m:
        n, d, total = int(m.group(1)), int(m.group(2)), int(m.group(3))
        truth = Fraction(n * total, d)
        got = frac_of(correct)
        record(it, got == truth, f"{n}/{d} de {total} = {truth}, clé {got}")
        return True

    # ── E. tenth of a number ──────────────────────────────────────────────
    m = re.match(r"^Prends la dixième de \$(\d+)\$\.$", s)
    if m:
        truth = Fraction(int(m.group(1)), 10)
        got = frac_of(correct)
        record(it, got == truth, f"{m.group(1)}/10 = {truth}, clé {got}")
        return True

    # ── F. reduce a fraction ──────────────────────────────────────────────
    m = re.match(r"^Écris \$" + FRAC + r"\$ sous forme irréductible\.$", s)
    if m:
        n, d = int(m.group(1)), int(m.group(2))
        truth = Fraction(n, d)
        got = frac_of(correct)
        record(it, got == truth, f"{n}/{d} = {truth}, clé {got}")
        return True

    # ── G. which fraction is bigger (options are positional labels) ───────
    if "plus grande" in stem:
        toks = re.findall(FRAC, stem)
        if len(toks) == 2:
            vals = [Fraction(int(a), int(b)) for a, b in toks]
            expect = 0 if vals[0] > vals[1] else 1
            got = 0 if "première" in correct else 1 if "deuxième" in correct else -1
            record(it, got == expect, f"{vals} plus grande = position {expect}, clé {got}")
            return True

    # ── H. compare a fraction to 1 ────────────────────────────────────────
    m = re.match(r"^La fraction \$" + FRAC + r"\$ est-elle inférieure ou supérieure à \$1\$", s)
    if m:
        n, d = int(m.group(1)), int(m.group(2))
        expect = "Plus grande que 1" if n > d else "Plus petite que 1" if n < d else "Exactement égale à 1"
        record(it, correct == expect, f"{n}/{d} vs 1 → {expect}, clé {correct}")
        return True

    # ── I. compare a fraction to one half ─────────────────────────────────
    m = re.match(r"^La fraction \$" + FRAC + r"\$ est-elle inférieure ou supérieure à \$\\frac\{1\}\{2\}\$", s)
    if m:
        n, d = int(m.group(1)), int(m.group(2))
        expect = ("Plus petite que la moitié" if Fraction(n, d) < Fraction(1, 2)
                  else "Plus grande que la moitié")
        record(it, correct == expect, f"{n}/{d} vs 1/2 → {expect}, clé {correct}")
        return True

    # ── J. square perimeter ───────────────────────────────────────────────
    m = re.search(r"côtés de \$(\d+)\$ cm\. Quel est son périmètre", s)
    if m:
        truth = 4 * int(m.group(1))
        got = int(digits_of(correct))
        record(it, got == truth, f"4×{m.group(1)} = {truth}, clé {got}")
        return True

    # ── K. rectangle perimeter ────────────────────────────────────────────
    m = re.search(r"(\d+) m de longueur et (\d+) m de largeur\. Quel est son périmètre", s)
    if m:
        L, l = int(m.group(1)), int(m.group(2))
        truth = 2 * (L + l)
        got = int(digits_of(correct))
        record(it, got == truth, f"2×({L}+{l}) = {truth}, clé {got}")
        return True

    # ── L. square side from perimeter ─────────────────────────────────────
    m = re.search(r"périmètre d'un carré est de \$(\d+)\$ cm\. Quelle est la longueur", s)
    if m:
        truth = int(m.group(1)) // 4
        got = int(digits_of(correct))
        record(it, got == truth, f"{m.group(1)}/4 = {truth}, clé {got}")
        return True

    # ── M. rectangle width from perimeter and length ──────────────────────
    m = re.search(r"périmètre d'un rectangle est de \$(\d+)\$ m et sa longueur de \$(\d+)\$ m", s)
    if m:
        per, L = int(m.group(1)), int(m.group(2))
        truth = per // 2 - L
        got = int(digits_of(correct))
        record(it, got == truth, f"{per}/2−{L} = {truth}, clé {got}")
        return True

    # ── N. two rectangles, same perimeter ─────────────────────────────────
    m = re.search(r"périmètre de \$(\d+)\$ m\. Le premier mesure \$(\d+)\$ m de longueur, le second \$(\d+)\$", s)
    if m:
        per, L1, L2 = int(m.group(1)), int(m.group(2)), int(m.group(3))
        half = per // 2
        truth = f"{half - L1}et{half - L2}"
        got = pair_of(correct)
        record(it, got == truth, f"{half}−{L1},{half}−{L2} → {truth}, clé {got}")
        return True

    # ── O. two squares joined ─────────────────────────────────────────────
    m = re.search(r"deux carrés de \$(\d+)\$ m de côté accolés", s)
    if m:
        a = int(m.group(1))
        truth = 3 * 2 * a  # a rectangle of 2a by a has perimeter 6a
        got = int(digits_of(correct))
        record(it, got == truth, f"6×{a} = {truth}, clé {got}")
        return True

    # ── P. perimeter with a difference between sides ──────────────────────
    m = re.search(r"périmètre d'un rectangle est de \$(\d+)\$ m\. Sa longueur dépasse sa largeur de \$(\d+)\$ m", s)
    if m:
        per, diff = int(m.group(1)), int(m.group(2))
        half = per // 2
        wide = (half - diff) // 2
        truth = f"{wide + diff}et{wide}"
        got = pair_of(correct)
        record(it, got == truth, f"{half},{diff} → {truth}, clé {got}")
        return True

    # ── Q. remainder of a division ────────────────────────────────────────
    m = re.search(r"reste de la division de \$(\d+)\$ par \$(\d+)\$", s)
    if m:
        truth = int(m.group(1)) % int(m.group(2))
        got = int(digits_of(correct))
        record(it, got == truth, f"{m.group(1)} mod {m.group(2)} = {truth}, clé {got}")
        return True

    # ── R. dividend from divisor and quotient ─────────────────────────────
    m = re.search(r"Un entier divisé par \$(\d+)\$ donne \$(\d+)\$", s)
    if m:
        truth = int(m.group(1)) * int(m.group(2))
        got = int(digits_of(correct))
        record(it, got == truth, f"{m.group(1)}×{m.group(2)} = {truth}, clé {got}")
        return True

    # ── S. duration added: "X h YY et une autre Z h WW" ───────────────────
    m = re.search(r"(\d+)\$? h \$?(\d+)\$? et une autre (\d+)\$? h \$?(\d+)\$?\. Quelle est la durée totale", s)
    if m:
        t = (int(m.group(1)) * 60 + int(m.group(2))) + (int(m.group(3)) * 60 + int(m.group(4)))
        got = digits_of(correct)
        record(it, got == hhmm(t), f"{t} min = {hhmm(t)}, clé {got}")
        return True

    # ── T. duration subtracted: "Calcule X h YY moins Z h WW" ─────────────
    m = re.search(r"Calcule \$(\d+)\$ h \$(\d+)\$ moins \$(\d+)\$ h \$(\d+)\$", s)
    if m:
        t = (int(m.group(1)) * 60 + int(m.group(2))) - (int(m.group(3)) * 60 + int(m.group(4)))
        got = digits_of(correct)
        record(it, got == hhmm(t), f"{t} min = {hhmm(t)}, clé {got}")
        return True

    # ── U. arrival time ───────────────────────────────────────────────────
    m = re.search(r"part à (\d+) h (\d+) et roule pendant (\d+) h (\d+)", s)
    if m:
        t = int(m.group(1)) * 60 + int(m.group(2)) + int(m.group(3)) * 60 + int(m.group(4))
        got = digits_of(correct)
        record(it, got == hhmm(t), f"arrivée {t} min = {hhmm(t)}, clé {got}")
        return True

    # ── V. departure time ─────────────────────────────────────────────────
    m = re.search(r"arrive à (\d+) h (\d+) après un trajet de (\d+) h (\d+)", s)
    if m:
        t = int(m.group(1)) * 60 + int(m.group(2)) - int(m.group(3)) * 60 - int(m.group(4))
        got = digits_of(correct)
        record(it, got == hhmm(t), f"départ {t} min = {hhmm(t)}, clé {got}")
        return True

    # ── W. duration between two times ─────────────────────────────────────
    m = re.search(r"commence à \$(\d+)\$ h \$(\d+)\$ et se termine à \$(\d+)\$ h \$(\d+)\$", s)
    if m:
        t = (int(m.group(3)) * 60 + int(m.group(4))) - (int(m.group(1)) * 60 + int(m.group(2)))
        got = digits_of(correct)
        record(it, got == hhmm(t), f"{t} min = {hhmm(t)}, clé {got}")
        return True

    # ── X. minutes → h/min ────────────────────────────────────────────────
    m = re.search(r"Combien d'heures et de minutes font \$(\d+)\$ minutes", s)
    if m:
        t = int(m.group(1))
        got = digits_of(correct)
        record(it, got == hhmm(t), f"{t} min = {hhmm(t)}, clé {got}")
        return True

    # ── Y. minutes inside h/min ───────────────────────────────────────────
    m = re.search(r"Combien de minutes y a-t-il dans \$(\d+)\$ h \$(\d+)\$", s)
    if m:
        truth = int(m.group(1)) * 60 + int(m.group(2))
        got = int(digits_of(correct))
        record(it, got == truth, f"{truth} min, clé {got}")
        return True

    # ── Z. sharing into equal groups ──────────────────────────────────────
    m = re.search(r"on répartit \$(\d+)\$ objets en \$(\d+)\$ groupes", s)
    if m:
        n, k = int(m.group(1)), int(m.group(2))
        truth = f"division{n // k}"
        got = "division" + digits_of(correct.split("=")[-1])
        record(it, got == truth, f"{n}/{k} = {n // k}, clé {got}")
        return True

    return False


def main() -> int:
    b = bank.build()
    items = b["items"]
    for it in items:
        if not check(it):
            SKIP.append(it)

    print("=" * 78)
    print("VÉRIFICATION INDÉPENDANTE DES RÉPONSES — CM1 / FRANÇAIS")
    print("=" * 78)
    print(f"items totaux              : {len(items)}")
    print(f"re-dérivés et concordants : {len(PASS)}")
    print(f"DÉSACCORDS                : {len(FAIL)}")
    print(f"à relire manuellement     : {len(SKIP)}")
    if FAIL:
        print("\nDÉSACCORDS :")
        for ident, why in FAIL:
            print(f"  {ident}: {why}")
    if SKIP:
        print("\nitems non couverts par le vérificateur :")
        for it in SKIP:
            print(f"  {it['id']}: {it['stem'][:96]}")
    return 1 if FAIL else 0


if __name__ == "__main__":
    raise SystemExit(main())
