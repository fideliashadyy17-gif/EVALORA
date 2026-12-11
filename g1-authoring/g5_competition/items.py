"""Grade 5 bilingual abacus competition — 90 items, English/French alternating.

Two approved areas of concentration feed this competition, and they are NOT the
same curriculum:

  english_maths  962bd971-80fc-4e00-ac52-a538c7df09d1
      "Number systems, factors and multiples, addition and subtraction of
       numbers, decimals, word problems on multiplication and division,
       fractions, percentages"

  french_maths   01b27879-a0b9-44af-ba54-58db4b27edda
      1. L'addition, la soustraction, la multiplication et la division des nombres
      2. Les fractions, la comparaison des fractions, addition et soustraction
         des fractions, prendre la dixième d'un nombre
      3. Les périmètres du carré, du rectangle. Les droites parallèles et
         perpendiculaires
      4. Les nombres complexes. Le calcul de la durée, l'heure d'arrivée,
         l'heure du départ, addition et soustraction des nombres complexes

So the English items are written against the English AOC and the French items
against the French AOC. Nothing is a translation of the other language, and
each strand below cites the objective it assesses. A shared concept (fractions,
perimeters) is treated as the two AOCs state it, which is why the French items
include perimeter and duration work that the English AOC never mentions.

Every paper alternates starting with English: odd positions are English, even
positions are French. Difficulty climbs Elimination → Final; the Tie-Breaker is
short and discriminating.
"""
from __future__ import annotations

from fractions import Fraction
from math import gcd
from typing import Dict, List

import lib

EN_AOC = "962bd971-80fc-4e00-ac52-a538c7df09d1"
FR_AOC = "01b27879-a0b9-44af-ba54-58db4b27edda"

# ── English AOC strands ───────────────────────────────────────────────────
EN_NUM = "Number systems — factors and multiples"
EN_ADD = "Addition and subtraction of numbers"
EN_DEC = "Decimals"
EN_WP = "Word problems on multiplication and division"
EN_FRA = "Fractions"
EN_PCT = "Percentages"

# ── French AOC strands ────────────────────────────────────────────────────
FR_OPS = "L'addition, la soustraction, la multiplication et la division des nombres"
FR_FRA = ("Les fractions, la comparaison des fractions, addition et soustraction "
          "des fractions, prendre la dixième d'un nombre")
FR_GEO = ("Les périmètres du carré, du rectangle. Les droites parallèles et "
          "perpendiculaires")
FR_TPS = ("Les nombres complexes. Le calcul de la durée, l'heure d'arrivée, "
          "l'heure du départ, addition et soustraction des nombres complexes")

LETTERS = "ABCD"


def _frac(x: Fraction) -> str:
    if x.denominator == 1:
        return f"${x.numerator}$"
    return f"$\\frac{{{x.numerator}}}{{{x.denominator}}}$"


def _hm(total_minutes: int) -> str:
    h, m = divmod(total_minutes, 60)
    if h and m:
        return f"{h} h {m:02d}"
    if h:
        return f"{h} h"
    return f"{m} min"


def _answer_slot(qid: str) -> int:
    """Deterministic 0–3 slot for the correct option.

    The author writes the right answer first because that is how you think about
    a question, but a paper where every key is option A is broken: a child could
    score 100% by always picking the first choice. The slot is derived from the
    question id, so the layout is fixed and reproducible but not guessable from
    any visible pattern.
    """
    h = 0
    for ch in qid:
        h = (h * 131 + ord(ch)) % 1000003
    return h % 4


def _item(qid, phase, pos, lang, aoc_id, topic, objective, difficulty,
          prompt, correct, wrongs, solution, visual=None, option_art=None):
    """One item; the four options are authored with reasoned distractors."""
    assert lang in ("en", "fr"), lang
    assert len(wrongs) >= 3, qid
    opts = [correct]
    for w in wrongs:
        if len(opts) == 4:
            break
        if w not in opts:
            opts.append(w)
    assert len(opts) == 4, f"{qid}: only {len(opts)} distinct options: {opts}"
    slot = _answer_slot(qid)
    opts.insert(slot, opts.pop(0))
    # Quarter-final, semi-final and final get a worked figure each: the audit in
    # visuals.py refuses any figure that shows a number the stem does not give,
    # or any figure that could be read straight off as the answer.
    if visual is None and phase in ("quarter_final", "semi_final", "final"):
        visual = _planned_visual(qid)
    return {
        "qid": qid, "phase": phase, "position": pos, "language": lang,
        "curriculum": "english" if lang == "en" else "beninese",
        "aoc_submission_id": aoc_id,
        "aoc_topic": topic, "objective": objective, "difficulty": difficulty,
        "prompt": prompt, "correct": correct, "options": opts,
        "solution": solution, "visual": visual, "option_art": option_art or {},
    }


_PLANNED = None


def _planned_visual(qid):
    """The figure planned for this question, or None if none is planned."""
    global _PLANNED
    if _PLANNED is None:
        import visuals
        _PLANNED = visuals.build()
    return _PLANNED.get(qid)


def _ref_table(columns, rows, title=""):
    """A table of FACTS the paper is allowed to give — never of the answer.

    Used for benchmark conversions a candidate is expected to know cold but
    which a Grade 5 paper may legitimately print: percent/fraction
    equivalences, and the relations between hours and minutes.
    """
    return {"kind": "assess", "node": "assessDiagramBlock",
            "spec": lib.table(columns, rows, title)}


def _labelled_rect(w, h, caption="", unit="m"):
    """A rectangle drawn to true proportions with its two sides labelled.

    ``w`` and ``h`` are the real lengths in ``unit``; the drawing is scaled to
    fit the app's geometry viewport, so the shape is honest rather than
    decorative. Only the lengths GIVEN in the question are written on it — the
    figure never carries a length the candidate is asked to work out.
    """
    span_x, span_y = 22.0, 5.4
    scale = min(span_x / w, span_y / h)
    W, H = w * scale, h * scale
    x0, y0 = 1.0, 0.8
    corners = [(x0, y0), (x0 + W, y0), (x0 + W, y0 + H), (x0, y0 + H)]
    pts = [{"id": f"r{i}", "x": round(x, 3), "y": round(y, 3),
            "kind": "free", "label": "", "showLabel": False}
           for i, (x, y) in enumerate(corners)]
    spec = {
        "version": 1,
        "kind": "geometry",
        "domain": {"xMin": -0.6, "xMax": 26, "yMin": -0.6, "yMax": 7.4,
                   "gridStep": 1, "showGrid": False, "showAxes": False,
                   "snap": False},
        "points": pts,
        "lines": [],
        "circles": [],
        "polygons": [{"id": "rect", "points": [p["id"] for p in pts],
                      "label": "", "width": 2, "fill": "none"}],
        "angles": [],
        "annotations": [
            {"id": "a_top", "x": round(x0 + W / 2 - 1.2, 3), "y": round(y0 + H + 0.55, 3),
             "text": f"{w} {unit}", "color": "#2f6f4f"},
            {"id": "a_left", "x": round(x0 - 0.45, 3), "y": round(y0 + H / 2, 3),
             "text": f"{h} {unit}", "color": "#2f6f4f"},
        ],
    }
    return {"kind": "geometry", "node": "geometryBlock", "spec": spec,
            "caption": caption}


def _num_line(ticks, max_v, label=""):
    return lib.number_line(ticks, max_v, label)


def _table(cols, rows, title=""):
    return lib.table(cols, rows, title)


# ══════════════════════════════════════════════════════════════════════════
# PHASE 1 — ELIMINATION (accessible but genuinely competitive)
# ══════════════════════════════════════════════════════════════════════════
def elimination() -> List[Dict]:
    P = "elimination"
    out = []

    # 1 EN — factors
    out.append(_item("G5C-ELI-01", P, 1, "en", EN_AOC, EN_NUM, "Recognise factors",
        "easy",
        "Which of these numbers is a factor of 48?",
        "$6$", ["$5$", "$7$", "$9$"],
        "A factor divides the number exactly, leaving no remainder. "
        "$48 \\div 6 = 8$, with nothing left over, so 6 is a factor. "
        "$48 \\div 5 = 9.6$, $48 \\div 7$ leaves 6, and $48 \\div 9$ leaves 3, "
        "so none of the other options divides 48 exactly.",
        visual=None))

    # 2 FR — addition posée
    out.append(_item("G5C-ELI-02", P, 2, "fr", FR_AOC, FR_OPS, "Additionner en colonnes",
        "medium",
        "Calcule $3\\,486 + 2\\,757$.",
        "$6\\,243$", ["$6\\,133$", "$6\\,343$", "$729$"],
        "On aligne les unités sous les unités et on additionne de droite à gauche. "
        "Les unités donnent $6 + 7 = 13$ : on écrit 3 et on retient 1. "
        "Les dizaines : $8 + 5 + 1 = 14$ : on écrit 4 et on retient 1. "
        "Les centaines : $4 + 7 + 1 = 12$ : on écrit 2 et on retient 1. "
        "Les unités de mille : $3 + 2 + 1 = 6$. On obtient $6\\,243$. "
        "L'écart $729 = 3\\,486 - 2\\,757$ correspond à une soustraction au lieu "
        "d'une addition.",
        visual=None))

    # 3 EN — multiples / LCM
    out.append(_item("G5C-ELI-03", P, 3, "en", EN_AOC, EN_NUM, "Find a common multiple",
        "medium",
        "What is the lowest common multiple of 6 and 8?",
        "$24$", ["$48$", "$14$", "$2$"],
        "List the multiples of 6: 6, 12, 18, 24, 30, … and of 8: 8, 16, 24, 32, … "
        "The first number in both lists is 24, so the LCM is 24. "
        "48 is a common multiple but not the lowest. "
        "14 is the sum $6 + 8$, and 2 is the highest common factor — the opposite "
        "question.",
        visual=None))

    # 4 FR — soustraction
    out.append(_item("G5C-ELI-04", P, 4, "fr", FR_AOC, FR_OPS, "Soustraire en colonnes",
        "medium",
        "Calcule $8\\,642 - 3\\,795$.",
        "$4\\,847$", ["$4\\,947$", "$4\\,853$", "$12\\,437$"],
        "On pose la soustraction et on procède de droite à gauche, en empruntant "
        "quand le chiffre du haut est trop petit. "
        "Unités : $2 - 5$ est impossible, on emprunte une dizaine : $12 - 5 = 7$. "
        "Dizaines : il ne reste que 3, donc $3 - 9$ est impossible : on emprunte, "
        "$13 - 9 = 4$. "
        "Centaines : il reste 5, $5 - 7$ impossible : on emprunte, $15 - 7 = 8$. "
        "Mille : il reste 7, $7 - 3 = 4$. On obtient $4\\,847$. "
        "Contrôle : $4\\,847 + 3\\,795 = 8\\,642$.",
        visual=None))

    # 5 EN — decimals
    out.append(_item("G5C-ELI-05", P, 5, "en", EN_AOC, EN_DEC, "Add decimals with different lengths",
        "easy",
        "What is $3.7 + 0.45$?",
        "$4.15$", ["$4.2$", "$3.115$", "$4.12$"],
        "Line up the decimal points and pad with a zero so both numbers have the "
        "same number of places: $3.70 + 0.45$. "
        "Hundredths: $0 + 5 = 5$. Tenths: $7 + 4 = 11$, so write 1 and carry 1. "
        "Ones: $3 + 0 + 1 = 4$. The answer is $4.15$. "
        "The trap is adding the whole numbers and the digits separately without "
        "aligning the place values, which gives 4.2 or 3.115.",
        visual=None))

    # 6 FR — fractions, même dénominateur
    out.append(_item("G5C-ELI-06", P, 6, "fr", FR_AOC, FR_FRA, "Additionner des fractions",
        "easy",
        "Calcule $\\frac{2}{7} + \\frac{3}{7}$.",
        "$\\frac{5}{7}$", ["$\\frac{5}{14}$", "$\\frac{6}{7}$", "$\\frac{6}{14}$"],
        "Les deux fractions ont le même dénominateur : elles partagent la même "
        "unité de partage, le septième. On additionne donc seulement les "
        "numérateurs : $2 + 3 = 5$, et le résultat est $\\frac{5}{7}$. "
        "Additionner aussi les dénominateurs donnerait $\\frac{5}{14}$, qui est "
        "faux : le dénominateur indique la taille des parts, il ne s'additionne pas. "
        "$\\frac{6}{7}$ viendrait de $3 \\times 2$ au numérateur, et "
        "$\\frac{6}{14}$ d'une addition des numérateurs comme des dénominateurs "
        "($2 + 3 = 5$ pour l'un, $7 + 7 = 14$ pour l'autre) : là encore, on a "
        "additionné le dénominateur.",
        visual=None))

    # 7 EN — percentage
    out.append(_item("G5C-ELI-07", P, 7, "en", EN_AOC, EN_PCT, "Find a simple percentage",
        "easy",
        "What is $25\\%$ of 80?",
        "$20$", ["$25$", "$40$", "$2\\,000$"],
        "$25\\%$ is the same as one quarter, because $\\frac{25}{100} = \\frac{1}{4}$. "
        "One quarter of 80 is $80 \\div 4 = 20$. "
        "As a check: $80 \\times \\frac{25}{100} = 2\\,000 \\div 100 = 20$. "
        "Answering 25 ignores the word \"of\", and 40 is one half, not one quarter.",
        visual=_ref_table(["Percentage", "Fraction", "In words"],
                          [["10 %", "1/10", "one tenth"],
                           ["20 %", "1/5", "one fifth"],
                           ["25 %", "1/4", "one quarter"],
                           ["50 %", "1/2", "one half"]],
                          "Useful equivalents")))

    # 8 FR — périmètre du rectangle
    out.append(_item("G5C-ELI-08", P, 8, "fr", FR_AOC, FR_GEO, "Périmètre d'un rectangle",
        "easy",
        "Un rectangle mesure 12 m de longueur et 7 m de largeur. Quel est son "
        "périmètre ?",
        "$38$ m", ["$84$ m", "$19$ m", "$24$ m"],
        "Un rectangle a deux longueurs et deux largeurs. Le périmètre est le "
        "tour complet : $12 + 7 + 12 + 7 = 38$ m. "
        "On peut aussi écrire $2 \\times (12 + 7) = 2 \\times 19 = 38$ m. "
        "$84 = 12 \\times 7$ est l'aire, une surface en m², et non un périmètre.",
        visual=_labelled_rect(12, 7, "Le rectangle et ses dimensions")))

    # 9 EN — word problem, multiplication then subtraction
    out.append(_item("G5C-ELI-09", P, 9, "en", EN_AOC, EN_WP, "Two-step word problem",
        "medium",
        "A box holds 24 packs and each pack holds 8 pens. 60 pens are taken out. "
        "How many pens are left?",
        "$132$", ["$192$", "$76$", "$252$"],
        "First find the total: $24 \\times 8 = 192$ pens. "
        "Then remove the ones taken out: $192 - 60 = 132$ pens. "
        "192 stops after the first step. 76 comes from $192 - 116$ or from "
        "subtracting the wrong number, and 252 adds 60 instead of removing it.",
        visual=None))

    # 10 FR — durée
    out.append(_item("G5C-ELI-10", P, 10, "fr", FR_AOC, FR_TPS, "Additionner des durées",
        "easy",
        "Une séance dure 2 h 45 et une autre 1 h 30. Quelle est la durée totale ?",
        "4 h 15", ["3 h 75", "3 h 15", "4 h 75"],
        "On additionne les minutes ensemble puis les heures ensemble. "
        "Minutes : $45 + 30 = 75$ min. Or 60 minutes font une heure, donc "
        "75 min = 1 h 15. Heures : $2 + 1 = 3$ h, plus la retenue d'une heure, "
        "soit 4 h. La durée totale est 4 h 15. "
        "« 3 h 75 » est impossible à écrire : les minutes ne dépassent jamais 59.",
        visual=_ref_table(["Relation", "Égalité"],
                          [["1 heure", "60 minutes"],
                           ["1 demi-heure", "30 minutes"],
                           ["1 quart d'heure", "15 minutes"],
                           ["1 minute", "60 secondes"]],
                          "Repères de temps")))

    # 11 EN — place value / number systems
    out.append(_item("G5C-ELI-11", P, 11, "en", EN_AOC, EN_NUM, "Read place value",
        "easy",
        "In the number 4,708, what is the digit 7 worth?",
        "$700$", ["$7$", "$70$", "$7\\,000$"],
        "Read the place values from the right: 8 ones, 0 tens, 7 hundreds, "
        "4 thousands. The 7 sits in the hundreds place, so it is worth "
        "$7 \\times 100 = 700$. "
        "70 would be tens, 7 would be ones, and 7,000 would be thousands.",
        visual=None))

    # 12 FR — comparaison de fractions
    out.append(_item("G5C-ELI-12", P, 12, "fr", FR_AOC, FR_FRA, "Comparer des fractions",
        "medium",
        "Quelle fraction est la plus grande : $\\frac{3}{4}$ ou $\\frac{2}{3}$ ?",
        "$\\frac{3}{4}$", ["$\\frac{2}{3}$", "Elles sont égales", "On ne peut pas comparer"],
        "On met les deux fractions au même dénominateur 12 : "
        "$\\frac{3}{4} = \\frac{9}{12}$ et $\\frac{2}{3} = \\frac{8}{12}$. "
        "Comme $9 > 8$, c'est $\\frac{3}{4}$ qui est la plus grande. "
        "Méthode du produit en croix : $3 \\times 3 = 9$ et $2 \\times 4 = 8$ ; "
        "le côté du $\\frac{3}{4}$ donne le plus grand produit.",
        visual=None))

    # 13 EN — division with remainder
    out.append(_item("G5C-ELI-13", P, 13, "en", EN_AOC, EN_WP, "Interpret a remainder",
        "hard",
        "247 children are put into teams of 8. A team needs 8 children. "
        "How many complete teams can be made?",
        "$30$", ["$31$", "$39$", "$20$"],
        "$247 \\div 8 = 30$ remainder 7, because $30 \\times 8 = 240$ and "
        "$247 - 240 = 7$. "
        "That is 30 complete teams, and 7 children left over who do not make "
        "another complete team. "
        "31 would need 248 children, so there are not enough. "
        "In a question that asks how many complete teams, the remainder is "
        "discarded, not rounded up.",
        visual=None))

    # 14 FR — division euclidienne
    out.append(_item("G5C-ELI-14", P, 14, "fr", FR_AOC, FR_OPS, "Division euclidienne",
        "hard",
        "Quel est le reste de la division de 2 475 par 8 ?",
        "$3$", ["$4$", "$309$", "$5$"],
        "On cherche combien de fois 8 tient dans 2 475. "
        "$8 \\times 309 = 2\\,472$, et $2\\,475 - 2\\,472 = 3$. "
        "Le reste est 3, et il doit toujours être plus petit que le diviseur 8 : "
        "c'est bien le cas. "
        "309 est le quotient, pas le reste.",
        visual=None))

    # 15 EN — fractions of a quantity
    out.append(_item("G5C-ELI-15", P, 15, "en", EN_AOC, EN_FRA, "Fraction of a quantity",
        "easy",
        "What is $\\frac{3}{5}$ of 65?",
        "$39$", ["$13$", "$15$", "$195$"],
        "Take the fraction in two steps. First find one fifth: $65 \\div 5 = 13$. "
        "Then take three of those parts: $13 \\times 3 = 39$. "
        "13 is only one fifth, so it is just a part of the answer. "
        "15 is $\\frac{3}{13}$ of 65, not $\\frac{3}{5}$.",
        visual=None))

    # 16 FR — périmètre du carré, raisonnement inverse
    out.append(_item("G5C-ELI-16", P, 16, "fr", FR_AOC, FR_GEO, "Retrouver le côté d'un carré",
        "hard",
        "Le périmètre d'un carré est de 64 cm. Quelle est la longueur d'un côté ?",
        "$16$ cm", ["$32$ cm", "$60$ cm", "$256$ cm"],
        "Le périmètre d'un carré vaut quatre fois le côté. Pour retrouver le côté, "
        "on fait l'opération inverse : on divise le périmètre par 4. "
        "$64 \\div 4 = 16$ cm. Vérification : $4 \\times 16 = 64$ cm. "
        "32 est le résultat d'une division par 2, et $64 \\times 4 = 256$ "
        "revient à multiplier alors qu'il faut diviser.",
        visual=None))

    # 17 EN — LCM in context
    out.append(_item("G5C-ELI-17", P, 17, "en", EN_AOC, EN_NUM, "Apply the LCM",
        "hard",
        "Bus A leaves every 4 minutes and bus B every 6 minutes. They leave "
        "together at 9:00. When do they next leave together?",
        "9:12", ["9:10", "9:24", "9:06"],
        "Bus A leaves after 4, 8, 12, 16, … minutes. Bus B leaves after "
        "6, 12, 18, … minutes. The first time that appears in both lists is "
        "12 minutes, the lowest common multiple of 4 and 6. "
        "So they leave together again at 9:12. "
        "9:10 comes from adding the two intervals, which is not when they meet.",
        visual=None))

    # 18 FR — heure d'arrivée
    out.append(_item("G5C-ELI-18", P, 18, "fr", FR_AOC, FR_TPS, "Calculer une heure d'arrivée",
        "hard",
        "Un car part à 8 h 45 et roule pendant 1 h 35. À quelle heure arrive-t-il ?",
        "10 h 20", ["10 h 80", "9 h 80", "10 h 10"],
        "On ajoute la durée à l'heure de départ. Les minutes : $45 + 35 = 80$ min. "
        "Or 80 min = 1 h 20. Les heures : $8 + 1 = 9$ h, plus la retenue d'une "
        "heure, soit 10 h. Le car arrive donc à 10 h 20. "
        "« 10 h 80 » ne peut pas s'écrire : les minutes ne dépassent jamais 59.",
        visual=None))

    # 19 EN — decimals, subtraction
    out.append(_item("G5C-ELI-19", P, 19, "en", EN_AOC, EN_DEC, "Subtract decimals",
        "hard",
        "What is $10 - 3.6$?",
        "$6.4$", ["$7.4$", "$6.6$", "$13.6$"],
        "Write 10 as $10.0$ so the place values line up with $3.6$. "
        "Tenths: $0 - 6$ is not possible, so borrow one whole, which is 10 "
        "tenths: $10 - 6 = 4$. Ones: $9 - 3 = 6$. The answer is $6.4$. "
        "Check: $6.4 + 3.6 = 10$, which confirms it.",
        visual=None))

    # 20 FR — droite parallèles
    out.append(_item("G5C-ELI-20", P, 20, "fr", FR_AOC, FR_GEO, "Droites parallèles",
        "hard",
        "Deux droites sont parallèles. Une troisième droite est perpendiculaire "
        "à la première. Que peut-on dire de la troisième droite et de la seconde ?",
        "Elle est aussi perpendiculaire", ["Elle est parallèle",
         "Elle est oblique", "On ne peut rien affirmer"],
        "Deux droites parallèles ont la même direction. Une droite "
        "perpendiculaire à l'une forme donc un angle droit avec l'autre aussi. "
        "Propriété à retenir : si deux droites sont parallèles, toute droite "
        "perpendiculaire à l'une est perpendiculaire à l'autre.",
        visual=None))

    return out


# ══════════════════════════════════════════════════════════════════════════
# PHASE 2 — QUARTER-FINAL (more reasoning, multi-step)
# ══════════════════════════════════════════════════════════════════════════
def quarter_final() -> List[Dict]:
    P = "quarter_final"
    out = []

    out.append(_item("G5C-QF-01", P, 1, "en", EN_AOC, EN_NUM, "Highest common factor",
        "medium",
        "What is the highest common factor of 36 and 60?",
        "$12$", ["$6$", "$180$", "$4$"],
        "List the factors of 36: 1, 2, 3, 4, 6, 9, 12, 18, 36. "
        "List the factors of 60: 1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 30, 60. "
        "The largest number in both lists is 12. "
        "6 is a common factor but not the highest. "
        "180 is the lowest common multiple, which is the opposite question.",
        visual=None))

    out.append(_item("G5C-QF-02", P, 2, "fr", FR_AOC, FR_FRA, "Prendre la dixième",
        "medium",
        "Prends la dixième de 1 460.",
        "$146$", ["$14.6$", "$1\\,450$", "$14\\,600$"],
        "Prendre la dixième d'un nombre, c'est le partager en 10 parts égales : "
        "$1\\,460 \\div 10 = 146$. Comme le nombre se termine par un zéro, "
        "il suffit de supprimer ce zéro, et les chiffres se décalent d'un rang "
        "vers la droite. "
        "14.6 est la centième, et 14 600 est dix fois le nombre de départ.",
        visual=None))

    out.append(_item("G5C-QF-03", P, 3, "en", EN_AOC, EN_PCT, "Percentage of a quantity",
        "medium",
        "What is $15\\%$ of 60?",
        "$9$", ["$4.5$", "$45$", "$15$"],
        "Break $15\\%$ into $10\\%$ plus $5\\%$. "
        "$10\\%$ of 60 is $60 \\div 10 = 6$. "
        "$5\\%$ is half of $10\\%$, so $6 \\div 2 = 3$. "
        "Together, $6 + 3 = 9$. "
        "Check: $60 \\times \\frac{15}{100} = \\frac{900}{100} = 9$. "
        "4.5 is $7.5\\%$ of 60, and 45 is $75\\%$.",
        visual=None))

    out.append(_item("G5C-QF-04", P, 4, "fr", FR_AOC, FR_FRA, "Soustraire des fractions",
        "medium",
        "Calcule $\\frac{3}{4} - \\frac{1}{3}$.",
        "$\\frac{5}{12}$", ["$\\frac{2}{1}$", "$\\frac{1}{12}$", "$\\frac{7}{12}$"],
        "On réduit d'abord au même dénominateur, le plus petit commun multiple de "
        "4 et 3, qui est 12. "
        "$\\frac{3}{4} = \\frac{9}{12}$ et $\\frac{1}{3} = \\frac{4}{12}$. "
        "On soustrait les numérateurs : $9 - 4 = 5$, donc $\\frac{5}{12}$. "
        "$\\frac{2}{1}$ vient de soustraire aussi les dénominateurs, ce qui est faux.",
        visual=None))

    out.append(_item("G5C-QF-05", P, 5, "en", EN_AOC, EN_ADD, "Column subtraction with zeros",
        "hard",
        "What is $50\\,004 - 26\\,847$?",
        "$23\\,157$", ["$23\\,257$", "$24\\,157$", "$76\\,851$"],
        "Take it one column at a time from the right, borrowing across the zeros. "
        "Units: $4 - 7$ is not possible, borrow: $14 - 7 = 7$. "
        "Tens: the tens digit is now 9, so $9 - 4 = 5$. "
        "Hundreds: $9 - 8 = 1$. Thousands: $9 - 6 = 3$. "
        "Ten-thousands: $4 - 2 = 2$. The answer is $23\\,157$. "
        "Check: $23\\,157 + 26\\,847 = 50\\,004$.",
        visual=None))

    out.append(_item("G5C-QF-06", P, 6, "fr", FR_AOC, FR_GEO, "Périmètre composé",
        "hard",
        "Une cour carrée de 18 m de côté est entourée d'une clôture, sauf sur une "
        "ouverture de 4 m qui sert de portail. Quelle longueur de clôture faut-il ?",
        "$68$ m", ["$72$ m", "$76$ m", "$324$ m"],
        "Le périmètre complet du carré vaut $4 \\times 18 = 72$ m. "
        "Le portail de 4 m n'est pas clôturé, cette longueur est donc retirée : "
        "$72 - 4 = 68$ m. "
        "$324 = 18 \\times 18$ est l'aire en m², pas une longueur.",
        visual=None))

    out.append(_item("G5C-QF-07", P, 7, "en", EN_AOC, EN_WP, "Division in context",
        "hard",
        "A school has 1,872 books to pack equally into 24 boxes. "
        "How many books go in each box?",
        "$78$", ["$87$", "$1\\,848$", "$156$"],
        "Sharing equally means dividing: $1\\,872 \\div 24$. "
        "Since $78 \\times 24 = 1\\,872$, each box holds 78 books. "
        "Check by doubling: $78 \\times 24 = 78 \\times 20 + 78 \\times 4 = "
        "1\\,560 + 312 = 1\\,872$. "
        "87 is the pair of digits reversed, and $1\\,848 = 1\\,872 - 24$ comes from "
        "subtracting the number of boxes instead of dividing.",
        visual=None))

    out.append(_item("G5C-QF-08", P, 8, "fr", FR_AOC, FR_TPS, "Heure de départ",
        "hard",
        "Un train arrive à 15 h 40 après un trajet de 2 h 50. "
        "À quelle heure est-il parti ?",
        "12 h 50", ["13 h 50", "12 h 40", "12 h 30"],
        "L'heure de départ est l'heure d'arrivée diminuée de la durée du trajet. "
        "On retire les heures : $15 - 2 = 13$ h. "
        "Il reste à retirer 50 minutes à 40 minutes, ce qui est impossible : on "
        "emprunte une heure, ce qui donne $40 + 60 = 100$ min, puis "
        "$100 - 50 = 50$ min, et les heures deviennent $13 - 1 = 12$. "
        "Le train est parti à 12 h 50. "
        "Contrôle : 12 h 50 + 2 h 50 = 15 h 40.",
        visual=None))

    out.append(_item("G5C-QF-09", P, 9, "en", EN_AOC, EN_FRA, "Compare fractions",
        "hard",
        "Which fraction is greater, $\\frac{5}{8}$ or $\\frac{2}{3}$?",
        "$\\frac{2}{3}$", ["$\\frac{5}{8}$", "They are equal", "It cannot be decided"],
        "Put both over a common denominator, 24: "
        "$\\frac{5}{8} = \\frac{15}{24}$ and $\\frac{2}{3} = \\frac{16}{24}$. "
        "Since $16 > 15$, $\\frac{2}{3}$ is greater. "
        "The cross product check gives $5 \\times 3 = 15$ against "
        "$2 \\times 8 = 16$ — the larger product sits with $\\frac{2}{3}$. "
        "Never compare by the size of the numbers on the bottom.",
        visual=None))

    out.append(_item("G5C-QF-10", P, 10, "fr", FR_AOC, FR_FRA, "Fractions équivalentes",
        "hard",
        "Écris $\\frac{18}{24}$ sous forme irréductible.",
        "$\\frac{3}{4}$", ["$\\frac{9}{12}$", "$\\frac{2}{3}$", "$\\frac{6}{8}$"],
        "On cherche le plus grand diviseur commun de 18 et 24, qui est 6. "
        "On divise le numérateur et le dénominateur par 6 : "
        "$\\frac{18 \\div 6}{24 \\div 6} = \\frac{3}{4}$. "
        "$\\frac{9}{12}$ et $\\frac{6}{8}$ sont bien des fractions égales, mais "
        "elles ne sont pas irréductibles : on peut encore les simplifier. "
        "Une fraction irréductible ne peut plus être réduite.",
        visual=None))

    out.append(_item("G5C-QF-11", P, 11, "en", EN_AOC, EN_DEC, "Multiply decimals",
        "hard",
        "What is $0.6 \\times 0.4$?",
        "$0.24$", ["$2.4$", "$0.10$", "$24$"],
        "Multiply as if the points were not there: $6 \\times 4 = 24$. "
        "Then count the decimal places in the question: 0.6 has one and 0.4 has "
        "one, so the answer needs two. That gives $0.24$. "
        "A useful check: $0.6 \\times 0.4$ is a bit more than half of 0.4, "
        "so the answer must be smaller than 0.4 — 2.4 and 24 are far too big.",
        visual=None))

    out.append(_item("G5C-QF-12", P, 12, "fr", FR_AOC, FR_OPS, "Multiplication posée",
        "hard",
        "Calcule $347 \\times 26$.",
        "$9\\,022$", ["$8\\,022$", "$9\\,122$", "$3\\,730$"],
        "On décompose le multiplicateur : $26 = 20 + 6$. "
        "$347 \\times 20 = 6\\,940$ et $347 \\times 6 = 2\\,082$. "
        "On additionne : $6\\,940 + 2\\,082 = 9\\,022$. "
        "$3\\,730$ vient de $347 \\times 10 + 347 \\times 2$ : c'est une erreur "
        "de position des zéros, très fréquente.",
        visual=None))

    out.append(_item("G5C-QF-13", P, 13, "en", EN_AOC, EN_NUM, "Prime numbers",
        "hard",
        "Which of these numbers is prime?",
        "$31$", ["$21$", "$27$", "$51$"],
        "A prime number has exactly two factors: 1 and itself. "
        "Check each option by testing small divisors. "
        "$21 = 3 \\times 7$, $27 = 3 \\times 9$ and $51 = 3 \\times 17$, so all "
        "three are multiples of 3 and therefore not prime. "
        "31 is not divisible by 2, 3 or 5, and $5 \\times 5 = 25$, "
        "$7 \\times 7 = 49 > 31$, so no smaller factor exists. "
        "A quick test for 3: the digit sum $3 + 1 = 4$, which is not a multiple of 3.",
        visual=None))

    out.append(_item("G5C-QF-14", P, 14, "fr", FR_AOC, FR_TPS, "Calculer une durée",
        "hard",
        "Un atelier commence à 9 h 40 et se termine à 14 h 25. "
        "Combien de temps dure-t-il ?",
        "4 h 45", ["3 h 45", "5 h 15", "4 h 15"],
        "On calcule la durée qui sépare les deux horaires. "
        "Des minutes : $25 - 40$ est impossible, on emprunte une heure, "
        "$25 + 60 - 40 = 45$ min. "
        "Des heures : $14 - 1 = 13$, puis $13 - 9 = 4$ h. "
        "La durée est donc de 4 h 45. "
        "Contrôle : 9 h 40 + 4 h 45 = 14 h 25.",
        visual=None))

    out.append(_item("G5C-QF-15", P, 15, "en", EN_AOC, EN_WP, "Multi-step reasoning",
        "hard",
        "A trader buys 15 boxes at 12,500 F each and sells them all for "
        "210,000 F. What is the profit?",
        "22,500 F", ["197,500 F", "187,500 F", "30,000 F"],
        "First find what the trader paid: $15 \\times 12\\,500 = 187\\,500$ F. "
        "Profit is the selling price minus the cost: "
        "$210\\,000 - 187\\,500 = 22\\,500$ F. "
        "187,500 F is the cost, not the profit, and 197,500 F comes from "
        "subtracting the wrong quantity.",
        visual=None))

    out.append(_item("G5C-QF-16", P, 16, "fr", FR_AOC, FR_GEO, "Propriétés du rectangle",
        "hard",
        "Le périmètre d'un rectangle est de 60 m et sa longueur de 18 m. "
        "Quelle est sa largeur ?",
        "12 m", ["42 m", "30 m", "36 m"],
        "Le périmètre vaut $2 \\times (L + l)$, donc $L + l = 60 \\div 2 = 30$ m. "
        "La largeur est alors $30 - 18 = 12$ m. "
        "Vérification : $2 \\times (18 + 12) = 2 \\times 30 = 60$ m. "
        "42 m vient de $60 - 18$ : on a oublié de partager le périmètre en deux "
        "avant de retirer la longueur.",
        visual=None))

    out.append(_item("G5C-QF-17", P, 17, "en", EN_AOC, EN_PCT, "Increase by a percentage",
        "hard",
        "A 200 F item rises in price by 20%. What is the new price?",
        "240 F", ["220 F", "180 F", "400 F"],
        "First find the increase: $20\\%$ of 200 is $200 \\times \\frac{20}{100} = "
        "200 \\div 5 = 40$ F. "
        "The new price is the old price plus the increase: $200 + 40 = 240$ F. "
        "220 F would be a 10% rise, and 180 F is a fall, not a rise. "
        "A quicker route: $120\\%$ of $200 = 240$ F in one step.",
        visual=None))

    out.append(_item("G5C-QF-18", P, 18, "fr", FR_AOC, FR_FRA, "Fraction d'une quantité",
        "hard",
        "Calcule $\\frac{3}{10}$ de 450.",
        "$135$", ["$45$", "$150$", "$1\\,350$"],
        "On partage 450 en 10 parts égales : $450 \\div 10 = 45$. "
        "C'est le dixième de 450. On en prend trois : $45 \\times 3 = 135$. "
        "45 est un seul dixième, et 1 350 est le résultat d'une multiplication "
        "par 3 sans avoir divisé par 10 au préalable.",
        visual=None))

    out.append(_item("G5C-QF-19", P, 19, "en", EN_AOC, EN_ADD, "Efficient mental addition",
        "hard",
        "What is $298 + 407$?",
        "$705$", ["$695$", "$605$", "$715$"],
        "A quick route is to round and adjust: $298$ is $300 - 2$, so "
        "$298 + 407 = 300 + 407 - 2 = 707 - 2 = 705$. "
        "Check with the usual column method: $8 + 7 = 15$, write 5 carry 1; "
        "$9 + 0 + 1 = 10$, write 0 carry 1; $2 + 4 + 1 = 7$. That is 705. "
        "695 comes from rounding 298 up to 300 and then forgetting to take the 2 "
        "back: $300 + 407 = 707$, and $707 - 2 = 705$, not 695.",
        visual=None))

    out.append(_item("G5C-QF-20", P, 20, "fr", FR_AOC, FR_TPS, "Nombres complexes : conversion",
        "hard",
        "Combien d'heures et de minutes font 200 minutes ?",
        "3 h 20", ["2 h 00", "3 h 40", "20 h 00"],
        "On cherche combien de fois 60 minutes tiennent dans 200 minutes. "
        "$3 \\times 60 = 180$, et $200 - 180 = 20$. "
        "Donc 200 min = 3 h 20. "
        "Le quotient 3 donne les heures, le reste 20 donne les minutes : c'est "
        "exactement une division euclidienne par 60.",
        visual=None))

    return out


# ══════════════════════════════════════════════════════════════════════════
# PHASE 3 — SEMI-FINAL (unfamiliar contexts, accuracy under time)
# ══════════════════════════════════════════════════════════════════════════
def semi_final() -> List[Dict]:
    P = "semi_final"
    out = []

    out.append(_item("G5C-SF-01", P, 1, "en", EN_AOC, EN_NUM, "Reason about factors",
        "hard",
        "A number has exactly three factors. Which of these could it be?",
        "$9$", ["$8$", "$12$", "$16$"],
        "The number must be the square of a prime: its factors are 1, the prime "
        "itself, and the square. For 9 the factors are 1, 3 and 9 — exactly "
        "three. "
        "8 has 1, 2, 4, 8 (four factors). 12 has 1, 2, 3, 4, 6, 12 (six). "
        "16 has 1, 2, 4, 8, 16 (five). "
        "So 9 is the only one of the options with exactly three.",
        visual=None))

    out.append(_item("G5C-SF-02", P, 2, "fr", FR_AOC, FR_FRA, "Comparer une fraction à l'unité",
        "hard",
        "La fraction $\\frac{11}{8}$ est-elle inférieure ou supérieure à 1 ?",
        "Plus grande que 1", ["Plus petite que 1", "Exactement égale à 1",
         "Cela dépend du nombre"],
        "Une fraction vaut 1 quand son numérateur est égal à son dénominateur. "
        "Ici $11 > 8$, donc la fraction est plus grande que 1 : "
        "$\\frac{11}{8} = 1 + \\frac{3}{8}$. "
        "Elle représente plus d'un tout, soit une unité complète et "
        "trois huitièmes en plus.",
        visual=None))

    out.append(_item("G5C-SF-03", P, 3, "en", EN_AOC, EN_FRA, "Add fractions with different denominators",
        "hard",
        "What is $\\frac{3}{8} + \\frac{1}{4}$?",
        "$\\frac{5}{8}$", ["$\\frac{4}{12}$", "$\\frac{4}{8}$", "$\\frac{7}{8}$"],
        "Write both fractions with the same denominator, 8. "
        "$\\frac{1}{4} = \\frac{2}{8}$, so the sum is "
        "$\\frac{3}{8} + \\frac{2}{8} = \\frac{5}{8}$. "
        "$\\frac{4}{12}$ comes from adding the tops and the bottoms separately, "
        "which is the most common mistake with fractions. "
        "$\\frac{7}{8}$ would be right if the second fraction were $\\frac{4}{8}$.",
        visual=None))

    out.append(_item("G5C-SF-04", P, 4, "fr", FR_AOC, FR_TPS, "Addition de durées en plusieurs étapes",
        "hard",
        "Une émission commence à 20 h 45 et dure 1 h 35. Elle est suivie d'un "
        "journal de 25 minutes. À quelle heure le journal se termine-t-il ?",
        "22 h 45", ["22 h 05", "23 h 45", "21 h 45"],
        "On additionne d'abord les durées : 1 h 35 + 25 min. "
        "Les minutes donnent $35 + 25 = 60$ min, soit exactement 1 h. "
        "La durée totale est donc 1 h + 1 h = 2 h. "
        "Partir de 20 h 45 et ajouter 2 h donne 22 h 45.",
        visual=None))

    out.append(_item("G5C-SF-05", P, 5, "en", EN_AOC, EN_DEC, "Decimals in context",
        "hard",
        "A bottle holds 1.5 litres. How many 0.25-litre glasses can be filled?",
        "$6$", ["$3$", "$10$", "$1.25$"],
        "This asks how many times 0.25 fits into 1.5: $1.5 \\div 0.25$. "
        "Multiply both by 4 to work with whole numbers: "
        "$1.5 \\times 4 = 6$ and $0.25 \\times 4 = 1$, so the answer is 6. "
        "Notice too that four glasses of 0.25 make one litre, so the extra half "
        "litre is two more glasses — six in total.",
        visual=None))

    out.append(_item("G5C-SF-06", P, 6, "fr", FR_AOC, FR_OPS, "Calcul astucieux",
        "hard",
        "Calcule $25 \\times 16$.",
        "$400$", ["$320$", "$4\\,000$", "$410$"],
        "On peut choisir un chemin plus simple que la multiplication posée. "
        "Remarquons que $25 \\times 4 = 100$, et que $16 = 4 \\times 4$. "
        "Alors $25 \\times 16 = 25 \\times 4 \\times 4 = 100 \\times 4 = 400$. "
        "Autre méthode : $25 \\times 16 = 25 \\times 8 \\times 2 = 200 \\times 2 "
        "= 400$.",
        visual=None))

    out.append(_item("G5C-SF-07", P, 7, "en", EN_AOC, EN_WP, "Reason backwards",
        "hard",
        "After spending $\\frac{1}{4}$ of her money, Awa has 450 F left. "
        "How much did she start with?",
        "600 F", ["1\\,800 F", "450 F", "675 F"],
        "If she spent one quarter, she has three quarters left. "
        "So three quarters of her money is 450 F. "
        "One quarter is $450 \\div 3 = 150$ F, and four quarters are "
        "$150 \\times 4 = 600$ F. "
        "Check: one quarter of 600 is 150, and $600 - 150 = 450$. "
        "Multiplying 450 by 4 by mistake gives 1,800 F.",
        visual=None))

    out.append(_item("G5C-SF-08", P, 8, "fr", FR_AOC, FR_GEO, "Périmètre et agrandissement",
        "hard",
        "Le périmètre d'un rectangle est de $2 \\times (L + l)$. Si on double la "
        "longueur et la largeur, que devient le périmètre ?",
        "Il double", ["Il reste le même", "Il est multiplié par 4", "Il augmente de 2"],
        "Appelons P le périmètre initial : $P = 2 \\times (L + l)$. "
        "Avec les nouvelles dimensions on obtient "
        "$P' = 2 \\times (2L + 2l) = 2 \\times 2 \\times (L + l) = 2P$. "
        "Le périmètre double. "
        "Attention : c'est l'aire qui est multipliée par 4, pas le périmètre.",
        visual=None))

    out.append(_item("G5C-SF-09", P, 9, "en", EN_AOC, EN_NUM, "Square and cube roots",
        "hard",
        "Which number multiplied by itself gives 169?",
        "$13$", ["$12$", "$14$", "$84.5$"],
        "We need the square root of 169. "
        "Test around the answer: $12 \\times 12 = 144$, which is too small, and "
        "$14 \\times 14 = 196$, which is too large. "
        "Then $13 \\times 13 = 169$, so the answer is 13. "
        "169 is also the square of a number ending in 3: a square ending in 9 "
        "comes from a digit 3 or 7, so 13 is worth testing first.",
        visual=None))

    out.append(_item("G5C-SF-10", P, 10, "fr", FR_AOC, FR_FRA, "Fraction d'une quantité, raisonnement inverse",
        "hard",
        "Les $\\frac{2}{5}$ d'un nombre valent 60. Quel est ce nombre ?",
        "$150$", ["$24$", "$120$", "$300$"],
        "Si deux cinquièmes valent 60, alors un cinquième vaut $60 \\div 2 = 30$. "
        "Le nombre entier vaut cinq cinquièmes, donc $30 \\times 5 = 150$. "
        "Vérification : $\\frac{2}{5}$ de 150 vaut $150 \\div 5 \\times 2 = "
        "30 \\times 2 = 60$, on retrouve bien la donnée.",
        visual=None))

    out.append(_item("G5C-SF-11", P, 11, "en", EN_AOC, EN_PCT, "Percentage change",
        "hard",
        "A price falls from 80 F to 60 F. What is the percentage decrease?",
        "$25\\%$", ["$20\\%$", "$33\\%$", "$75\\%$"],
        "First find the actual decrease: $80 - 60 = 20$ F. "
        "The percentage is the decrease compared with the original price, "
        "not the new one: $\\frac{20}{80} = \\frac{1}{4} = 25\\%$. "
        "20 out of 80 is one quarter, so the fall is 25%. "
        "The trap is dividing by the new price, 60, which gives about 33% — "
        "a percentage change is always measured against the starting value.",
        visual=None))

    out.append(_item("G5C-SF-12", P, 12, "fr", FR_AOC, FR_TPS, "Horloge : avance et retard",
        "hard",
        "Une montre indique 9 h 50. Elle avance de 12 minutes. "
        "Quelle heure est-il réellement ?",
        "9 h 38", ["10 h 02", "9 h 62", "8 h 38"],
        "Si la montre avance, elle affiche une heure plus avancée que l'heure "
        "réelle. Pour retrouver l'heure vraie, il faut donc retirer les "
        "12 minutes : 9 h 50 − 12 min = 9 h 38. "
        "10 h 02 est le piège de l'addition : avancer signifie afficher trop, "
        "donc l'heure réelle est en arrière, pas en avant.",
        visual=None))

    out.append(_item("G5C-SF-13", P, 13, "en", EN_AOC, EN_ADD, "Mental subtraction strategy",
        "hard",
        "What is $1\\,000 - 468$?",
        "$532$", ["$542$", "$632$", "$1\\,468$"],
        "A good mental route is to subtract 500 and add back the difference: "
        "$1\\,000 - 500 = 500$, and since 468 is 32 less than 500, we have "
        "taken away 32 too many. So add 32 back: $500 + 32 = 532$. "
        "Check by adding: $532 + 468 = 1\\,000$.",
        visual=None))

    out.append(_item("G5C-SF-14", P, 14, "fr", FR_AOC, FR_GEO, "Droites perpendiculaires",
        "hard",
        "Une droite (d) est perpendiculaire à (d₁) et à (d₂). "
        "Que peut-on dire de (d₁) et (d₂) ?",
        "Elles sont parallèles", ["Elles sont perpendiculaires",
         "Elles sont sécantes", "On ne peut rien affirmer"],
        "Si deux droites sont perpendiculaires à une même troisième, elles forment "
        "avec elle le même angle droit : elles ont donc la même direction et sont "
        "parallèles. "
        "C'est la réciproque de la propriété : si deux droites sont parallèles, "
        "toute perpendiculaire à l'une est perpendiculaire à l'autre.",
        visual=None))

    out.append(_item("G5C-SF-15", P, 15, "en", EN_AOC, EN_WP, "Multi-step with fractions",
        "hard",
        "A tank is $\\frac{3}{4}$ full. 60 litres are drawn out, leaving it "
        "$\\frac{1}{2}$ full. What is the capacity of the tank?",
        "240 litres", ["120 litres", "180 litres", "480 litres"],
        "The amount drawn out is the difference between the two fractions: "
        "$\\frac{3}{4} - \\frac{1}{2} = \\frac{3}{4} - \\frac{2}{4} = "
        "\\frac{1}{4}$ of the tank. "
        "So one quarter of the capacity is 60 litres. "
        "The whole capacity is $60 \\times 4 = 240$ litres. "
        "Check: $\\frac{3}{4}$ of 240 is 180, and $\\frac{1}{2}$ of 240 is 120; "
        "$180 - 120 = 60$, which matches what was drawn out.",
        visual=None))

    out.append(_item("G5C-SF-16", P, 16, "fr", FR_AOC, FR_OPS, "Division avec reste, interprétation",
        "hard",
        "3 150 stylos sont conditionnés par boîtes de 18. "
        "Combien de boîtes pleines remplit-on ?",
        "175", ["176", "174", "57"],
        "On divise : $3\\,150 \\div 18$. Comme $175 \\times 18 = 3\\,150$, "
        "on remplit exactement 175 boîtes, sans reste. "
        "Vérification : $175 \\times 18 = 175 \\times 20 - 175 \\times 2 = "
        "3\\,500 - 350 = 3\\,150$. "
        "176 boîtes demanderaient $176 \\times 18 = 3\\,168$ stylos, "
        "il n'y en a pas assez.",
        visual=None))

    out.append(_item("G5C-SF-17", P, 17, "en", EN_AOC, EN_NUM, "Number patterns",
        "hard",
        "The numbers 2, 5, 11, 23, … follow a rule. What comes next?",
        "$47$", ["$35$", "$46$", "$29$"],
        "Look at the gaps: $5 - 2 = 3$, $11 - 5 = 6$, $23 - 11 = 12$. "
        "Each gap is double the one before: 3, 6, 12, so the next gap is 24. "
        "Then $23 + 24 = 47$. "
        "The rule can also be written as \"double and add one\": "
        "$2 \\times 2 + 1 = 5$, $5 \\times 2 + 1 = 11$, $11 \\times 2 + 1 = 23$, "
        "and $23 \\times 2 + 1 = 47$.",
        visual=None))

    out.append(_item("G5C-SF-18", P, 18, "fr", FR_AOC, FR_FRA, "Somme de fractions et unité",
        "hard",
        "Un réservoir contient $\\frac{3}{4}$ d'eau. On en retire $\\frac{1}{3}$ "
        "du réservoir. Quelle fraction du réservoir reste-t-il ?",
        "$\\frac{5}{12}$", ["$\\frac{2}{1}$", "$\\frac{1}{12}$", "$\\frac{7}{12}$"],
        "On réduit au dénominateur commun 12 : "
        "$\\frac{3}{4} = \\frac{9}{12}$ et $\\frac{1}{3} = \\frac{4}{12}$. "
        "Alors $\\frac{9}{12} - \\frac{4}{12} = \\frac{5}{12}$. "
        "Contrôle : $\\frac{5}{12} + \\frac{4}{12} = \\frac{9}{12} = "
        "\\frac{3}{4}$, on retrouve la quantité de départ.",
        visual=None))

    out.append(_item("G5C-SF-19", P, 19, "en", EN_AOC, EN_DEC, "Ordering decimals",
        "hard",
        "Which list is in order from smallest to largest?",
        "0.305, 0.35, 0.5", ["0.305, 0.5, 0.35", "0.35, 0.305, 0.5",
         "0.5, 0.35, 0.305"],
        "Compare the tenths digit first: all three have 3 or 5 tenths. "
        "0.305 has 3 tenths and 0 hundredths; 0.35 has 3 tenths and 5 "
        "hundredths; 0.5 has 5 tenths. "
        "So the order is 0.305 < 0.35 < 0.5. "
        "Writing 0.5 as 0.500 makes the comparison easier: 0.305, 0.350, 0.500. "
        "A longer decimal is not automatically a bigger number.",
        visual=None))

    out.append(_item("G5C-SF-20", P, 20, "fr", FR_AOC, FR_TPS, "Durée et heure de départ",
        "hard",
        "Une bibliothèque ouvre à 13 h 30 et ferme à 18 h 15. Elle est fermée "
        "15 minutes dans l'après-midi pour le nettoyage. "
        "Combien de temps est-elle réellement ouverte ?",
        "4 h 30", ["5 h 15", "4 h 45", "4 h 15"],
        "La durée d'ouverture affichée se calcule ainsi : "
        "18 h 15 − 13 h 30. Des minutes : $15 - 30$ est impossible, on emprunte "
        "une heure, $15 + 60 - 30 = 45$ min. Des heures : $17 - 13 = 4$ h. "
        "Soit 4 h 45 au total. On retire ensuite les 15 minutes de nettoyage : "
        "4 h 45 − 15 min = 4 h 30. "
        "Répondre 4 h 45 reviendrait à ignorer la fermeture.",
        visual=None))

    return out


# ══════════════════════════════════════════════════════════════════════════
# PHASE 4 — FINAL (highest difficulty, distinguishes excellent from exceptional)
# ══════════════════════════════════════════════════════════════════════════
def final() -> List[Dict]:
    P = "final"
    out = []

    out.append(_item("G5C-FIN-01", P, 1, "en", EN_AOC, EN_NUM, "HCF and LCM together",
        "competition",
        "Two numbers have a highest common factor of 6 and a lowest common "
        "multiple of 36. If one of the numbers is 12, what is the other?",
        "$18$", ["$6$", "$36$", "$24$"],
        "For two numbers, HCF × LCM equals the product of the numbers. "
        "So $6 \\times 36 = 216$ is the product, and $216 \\div 12 = 18$. "
        "Check: the factors of 12 and 18 share 6 as the largest, and their "
        "multiples meet first at 36. Both conditions hold, so 18 is right.",
        visual=None))

    out.append(_item("G5C-FIN-02", P, 2, "fr", FR_AOC, FR_GEO, "Périmètre avec contrainte",
        "competition",
        "Le périmètre d'un rectangle est de 60 m. Sa longueur dépasse sa largeur "
        "de 6 m. Quelles sont ses dimensions ?",
        "18 m et 12 m", ["30 m et 24 m", "21 m et 15 m", "15 m et 9 m"],
        "On sait que $L + l = 60 \\div 2 = 30$ m, et que $L - l = 6$ m. "
        "On retire l'écart du total pour égaliser les deux côtés : "
        "$30 - 6 = 24$, puis on partage en deux parts égales, "
        "$24 \\div 2 = 12$ m pour la largeur. "
        "La longueur vaut alors $12 + 6 = 18$ m. "
        "Vérification : $2 \\times (18 + 12) = 60$ m et $18 - 12 = 6$ m.",
        visual=None))

    out.append(_item("G5C-FIN-03", P, 3, "en", EN_AOC, EN_PCT, "Reverse a percentage",
        "competition",
        "After a 25% increase a price is 500 F. What was the price before?",
        "400 F", ["375 F", "475 F", "625 F"],
        "The new price is $100\\% + 25\\% = 125\\%$ of the old price. "
        "So $125\\%$ of the old price is 500 F. "
        "One percent is $500 \\div 125 = 4$ F, and the old price is "
        "$4 \\times 100 = 400$ F. "
        "Check: $25\\%$ of 400 is 100, and $400 + 100 = 500$. "
        "375 F comes from taking 25% off 500 instead of undoing the increase.",
        visual=None))

    out.append(_item("G5C-FIN-04", P, 4, "fr", FR_AOC, FR_FRA, "Fractions : comparaison fine",
        "competition",
        "Quelle fraction est comprise entre $\\frac{1}{2}$ et $\\frac{3}{4}$ ?",
        "$\\frac{5}{8}$", ["$\\frac{3}{8}$", "$\\frac{7}{8}$", "$\\frac{1}{4}$"],
        "On met toutes les fractions sur le même dénominateur 8 : "
        "$\\frac{1}{2} = \\frac{4}{8}$ et $\\frac{3}{4} = \\frac{6}{8}$. "
        "La fraction cherchée doit être strictement entre $\\frac{4}{8}$ et "
        "$\\frac{6}{8}$ : seule $\\frac{5}{8}$ convient. "
        "$\\frac{3}{8}$ est plus petite que $\\frac{1}{2}$, et $\\frac{7}{8}$ "
        "est plus grande que $\\frac{3}{4}$.",
        visual=None))

    out.append(_item("G5C-FIN-05", P, 5, "en", EN_AOC, EN_WP, "Two-step division reasoning",
        "competition",
        "A hall has 24 rows of 35 seats. Each ticket costs 500 F and every seat "
        "is sold. What is the total takings?",
        "420,000 F", ["42,000 F", "420,500 F", "4,200,000 F"],
        "First find the number of seats: $24 \\times 35 = 840$. "
        "Then multiply by the ticket price: $840 \\times 500$. "
        "Multiplying by 500 is the same as multiplying by 5 and then by 100: "
        "$840 \\times 5 = 4\\,200$, and $4\\,200 \\times 100 = 420\\,000$ F. "
        "The trap is losing a factor of ten when handling the zeros.",
        visual=None))

    out.append(_item("G5C-FIN-06", P, 6, "fr", FR_AOC, FR_TPS, "Nombres complexes : soustraction",
        "competition",
        "Calcule 6 h 05 moins 3 h 20.",
        "2 h 45", ["3 h 45", "2 h 35", "3 h 15"],
        "On ne peut pas retirer 20 minutes de 5 minutes directement. "
        "On emprunte une heure, soit 60 minutes : 6 h 05 devient 5 h 65. "
        "Minutes : $65 - 20 = 45$. Heures : $5 - 3 = 2$. "
        "La durée cherchée est donc 2 h 45. "
        "Contrôle : 2 h 45 + 3 h 20 = 5 h 65 = 6 h 05.",
        visual=None))

    out.append(_item("G5C-FIN-07", P, 7, "en", EN_AOC, EN_FRA, "Fraction comparison by reasoning",
        "competition",
        "Which is larger: $\\frac{7}{9}$ or $\\frac{8}{11}$?",
        "$\\frac{7}{9}$", ["$\\frac{8}{11}$", "They are equal", "It cannot be decided"],
        "Compare how far each fraction is from 1. "
        "$\\frac{7}{9}$ is $\\frac{2}{9}$ short of 1, and $\\frac{8}{11}$ is "
        "$\\frac{3}{11}$ short. "
        "$\\frac{2}{9} \\approx 0.222$ and $\\frac{3}{11} \\approx 0.273$, so "
        "$\\frac{7}{9}$ is closer to 1 and therefore larger. "
        "Cross products confirm it: $7 \\times 11 = 77$ against "
        "$8 \\times 9 = 72$.",
        visual=None))

    out.append(_item("G5C-FIN-08", P, 8, "fr", FR_AOC, FR_OPS, "Multiplication et soustraction enchaînées",
        "competition",
        "Un commerçant achète 25 cartons de 48 savons chacun. Il en vend 900. "
        "Combien lui en reste-t-il ?",
        "300", ["1\\,200", "852", "875"],
        "On calcule d'abord la quantité achetée : $25 \\times 48 = 1\\,200$ savons. "
        "On retire ensuite les ventes : $1\\,200 - 900 = 300$. "
        "L'opération $25 \\times 48$ se fait facilement en remarquant que "
        "$25 \\times 4 = 100$, donc $25 \\times 48 = 100 \\times 12 = 1\\,200$.",
        visual=None))

    out.append(_item("G5C-FIN-09", P, 9, "en", EN_AOC, EN_ADD, "Reasoning with a sum",
        "competition",
        "The sum of three consecutive whole numbers is 72. What is the largest "
        "of them?",
        "$25$", ["$24$", "$23$", "$26$"],
        "In three consecutive numbers the middle one is the average. "
        "The average here is $72 \\div 3 = 24$, so the numbers are 23, 24 and 25. "
        "The largest is 25. "
        "Check: $23 + 24 + 25 = 72$. "
        "24 is the middle number, not the largest.",
        visual=None))

    out.append(_item("G5C-FIN-10", P, 10, "fr", FR_AOC, FR_GEO, "Périmètre de figures accolées",
        "competition",
        "Deux carrés de 8 m de côté sont accolés. "
        "Quel est le périmètre de la figure obtenue ?",
        "48 m", ["64 m", "32 m", "128 m"],
        "Deux carrés accolés forment un rectangle de 16 m de longueur et 8 m de "
        "largeur. Son périmètre est $2 \\times (16 + 8) = 2 \\times 24 = 48$ m. "
        "La somme des deux périmètres, $32 + 32 = 64$ m, compte deux fois le côté "
        "commun : celui-ci est à l'intérieur de la figure et ne fait pas partie "
        "du contour extérieur.",
        visual=None))

    out.append(_item("G5C-FIN-11", P, 11, "en", EN_AOC, EN_NUM, "Divisibility reasoning",
        "competition",
        "A number is a multiple of both 4 and 9. Which of these could it be?",
        "$72$", ["$48$", "$54$", "$90$"],
        "A number divisible by both 4 and 9 must be a multiple of the lowest common "
        "multiple of 4 and 9, which is 36. So the answer must be a multiple of 36. "
        "Test each option: $72 = 36 \\times 2$, so it works. "
        "48 is a multiple of 4 but not of 9 ($4 + 8 = 12$ is not a multiple of 9). "
        "54 is a multiple of 9 but not of 4, and 90 is a multiple of 9 but not "
        "of 4 either. Only 72 satisfies both conditions.",
        visual=None))

    out.append(_item("G5C-FIN-12", P, 12, "fr", FR_AOC, FR_FRA, "Fraction d'une quantité en contexte",
        "competition",
        "Un champ de 480 m² est semé aux $\\frac{3}{4}$ en maïs. "
        "Les $\\frac{2}{3}$ de la partie en maïs sont récoltés. "
        "Quelle surface de maïs reste-t-il à récolter ?",
        "120 m²", ["360 m²", "240 m²", "80 m²"],
        "On cherche d'abord la surface en maïs : "
        "$\\frac{3}{4} \\times 480 = 480 \\div 4 \\times 3 = 120 \\times 3 = "
        "360$ m². "
        "On en récolte les deux tiers, donc il reste un tiers : "
        "$\\frac{1}{3} \\times 360 = 360 \\div 3 = 120$ m². "
        "Vérification : récolté $= \\frac{2}{3} \\times 360 = 240$ m², et "
        "$240 + 120 = 360$ m².",
        visual=None))

    out.append(_item("G5C-FIN-13", P, 13, "en", EN_AOC, EN_DEC, "Decimal reasoning",
        "competition",
        "Which of these is closest to 5?",
        "$5.05$", ["4.85", "4.5", "5.4"],
        "Measure how far each option sits from 5. "
        "$5.05 - 5 = 0.05$; $5 - 4.85 = 0.15$; $5.4 - 5 = 0.4$; "
        "$5 - 4.5 = 0.5$. "
        "The smallest gap is 0.05, which belongs to 5.05, so 5.05 is the closest. "
        "Being close to 5 is not the same as being just below 5: a number can sit "
        "just above 5 and be nearer to it than one that is below.",
        visual=None))

    out.append(_item("G5C-FIN-14", P, 14, "fr", FR_AOC, FR_TPS, "Durée totale sur plusieurs jours",
        "competition",
        "Un élève s'entraîne 1 h 25 le lundi, 55 minutes le mardi et "
        "2 h 10 le mercredi. Combien de temps s'est-il entraîné en tout ?",
        "4 h 30", ["4 h 90", "3 h 30", "5 h 30"],
        "On additionne les minutes ensemble puis les heures ensemble. "
        "Minutes : $25 + 55 + 10 = 90$ min, soit 1 h 30. "
        "Heures : $1 + 0 + 2 = 3$ h, plus la retenue d'une heure, soit 4 h. "
        "Le total est donc 4 h 30. "
        "« 4 h 90 » est impossible : les minutes ne dépassent jamais 59.",
        visual=None))

    out.append(_item("G5C-FIN-15", P, 15, "en", EN_AOC, EN_PCT, "Percentage comparison",
        "competition",
        "Which is larger: 30% of 80 or 40% of 60?",
        "They are equal", ["$30\\%$ of 80", "$40\\%$ of 60", "It cannot be decided"],
        "Work out both. "
        "$30\\%$ of 80 is $80 \\times 0.3 = 24$. "
        "$40\\%$ of 60 is $60 \\times 0.4 = 24$. "
        "Both equal 24, so they are equal — a good reminder that a bigger "
        "percentage does not mean a bigger amount when the whole is smaller.",
        visual=None))

    out.append(_item("G5C-FIN-16", P, 16, "fr", FR_AOC, FR_OPS, "Raisonnement inverse",
        "competition",
        "Un entier divisé par 35 donne 137. Quel était le dividende ?",
        "4\\,795", ["4\\,790", "4\\,820", "172"],
        "Le dividende est le produit du diviseur et du quotient : "
        "$35 \\times 137$. "
        "On décompose : $35 \\times 137 = 35 \\times 100 + 35 \\times 30 + "
        "35 \\times 7 = 3\\,500 + 1\\,050 + 245 = 4\\,795$. "
        "Vérification : $4\\,795 \\div 35 = 137$. "
        "172 est la somme $35 + 137$, qui ne correspond à aucune opération juste.",
        visual=None))

    out.append(_item("G5C-FIN-17", P, 17, "en", EN_AOC, EN_FRA, "Fraction of a fraction",
        "competition",
        "What is $\\frac{2}{3}$ of $\\frac{3}{4}$ of 96?",
        "$48$", ["$64$", "$72$", "$24$"],
        "Work from the inside out. "
        "$\\frac{3}{4}$ of 96 is $96 \\div 4 \\times 3 = 24 \\times 3 = 72$. "
        "Then $\\frac{2}{3}$ of 72 is $72 \\div 3 \\times 2 = 24 \\times 2 = 48$. "
        "A shortcut: $\\frac{2}{3} \\times \\frac{3}{4} = \\frac{2}{4} = "
        "\\frac{1}{2}$, and half of 96 is 48.",
        visual=None))

    out.append(_item("G5C-FIN-18", P, 18, "fr", FR_AOC, FR_GEO, "Périmètre et raisonnement",
        "competition",
        "Deux rectangles ont le même périmètre de 48 m. Le premier mesure 15 m de "
        "longueur, le second 16 m. Quelle est la largeur de chacun ?",
        "9 m et 8 m", ["33 m et 32 m", "24 m et 24 m", "9 m et 9 m"],
        "Pour un rectangle de périmètre P, on a $L + l = P \\div 2$. "
        "Ici $L + l = 48 \\div 2 = 24$ m. "
        "Premier rectangle : $l = 24 - 15 = 9$ m. "
        "Second rectangle : $l = 24 - 16 = 8$ m. "
        "Vérification : $2 \\times (15 + 9) = 48$ et $2 \\times (16 + 8) = 48$. "
        "Deux rectangles de même périmètre n'ont donc pas forcément les mêmes "
        "dimensions.",
        visual=None))

    out.append(_item("G5C-FIN-19", P, 19, "en", EN_AOC, EN_NUM, "Reason about a remainder",
        "competition",
        "A number leaves a remainder of 3 when divided by 7. Which of these "
        "could it be?",
        "$59$", ["56", "63", "54"],
        "A number that leaves remainder 3 on division by 7 has the form "
        "$7 \\times k + 3$. "
        "Check each option by removing 3 and asking whether what is left is a "
        "multiple of 7. "
        "For 59: $59 - 3 = 56$, and $56 = 7 \\times 8$, so 59 works. "
        "For 56: $56 - 3 = 53$, not a multiple of 7 — in fact 56 is an exact "
        "multiple of 7 and leaves no remainder. "
        "63 is also an exact multiple of 7. "
        "For 54: $54 - 3 = 51$, and 51 is not a multiple of 7.",
        visual=None))

    out.append(_item("G5C-FIN-20", P, 20, "fr", FR_AOC, FR_TPS, "Nombres complexes : raisonnement",
        "competition",
        "Une horloge sonne 6 coups à 6 h, 7 coups à 7 h, et ainsi de suite. "
        "Combien de coups sonne-t-elle entre 6 h et 8 h inclus, si elle sonne à "
        "chaque heure pleine ?",
        "21", ["15", "13", "6"],
        "Entre 6 h et 8 h inclus, l'horloge sonne à 6 h, à 7 h puis à 8 h. "
        "On additionne les coups : $6 + 7 + 8 = 21$. "
        "13 correspondrait à $6 + 7$ seulement, en oubliant que la borne de 8 h "
        "est incluse.",
        visual=None))

    return out


# ══════════════════════════════════════════════════════════════════════════
# PHASE 5 — TIE-BREAK (short, sharp, unambiguous)
# ══════════════════════════════════════════════════════════════════════════
def tie_breaker() -> List[Dict]:
    P = "tie_breaker"
    out = []

    out.append(_item("G5C-TB-01", P, 1, "en", EN_AOC, EN_NUM, "LCM reasoning",
        "competition",
        "What is the lowest common multiple of 12 and 18?",
        "$36$", ["$216$", "$6$", "$30$"],
        "Write each number as a product of primes. "
        "$12 = 2 \\times 2 \\times 3$ and $18 = 2 \\times 3 \\times 3$. "
        "The LCM takes the highest power of each prime: "
        "$2 \\times 2 \\times 3 \\times 3 = 36$. "
        "216 is the product of the two numbers, a common multiple but not the "
        "lowest. 6 is their highest common factor.",
        visual=None))

    out.append(_item("G5C-TB-02", P, 2, "fr", FR_AOC, FR_FRA, "Comparer des fractions",
        "competition",
        "Quelle fraction est la plus grande : $\\frac{5}{6}$ ou $\\frac{7}{9}$ ?",
        "$\\frac{5}{6}$", ["$\\frac{7}{9}$", "Elles sont égales", "On ne peut pas comparer"],
        "On met les deux fractions au même dénominateur 18 : "
        "$\\frac{5}{6} = \\frac{15}{18}$ et $\\frac{7}{9} = \\frac{14}{18}$. "
        "Comme $15 > 14$, c'est $\\frac{5}{6}$ qui est la plus grande. "
        "Produit en croix : $5 \\times 9 = 45$ contre $7 \\times 6 = 42$, "
        "le plus grand produit est du côté de $\\frac{5}{6}$.",
        visual=None))

    out.append(_item("G5C-TB-03", P, 3, "en", EN_AOC, EN_PCT, "Percentage of a percentage",
        "competition",
        "What is 50% of 40% of 200?",
        "$40$", ["$80$", "$20$", "$100$"],
        "Work outwards. "
        "$40\\%$ of 200 is $200 \\times 0.4 = 80$. "
        "Then $50\\%$ of 80 is half of 80, which is 40. "
        "A shortcut: $50\\% \\times 40\\% = 0.5 \\times 0.4 = 0.2$, and "
        "$20\\%$ of 200 is 40.",
        visual=None))

    out.append(_item("G5C-TB-04", P, 4, "fr", FR_AOC, FR_TPS, "Nombres complexes : heure d'arrivée",
        "competition",
        "Un film de 2 h 15 commence à 18 h 50. Il est interrompu par "
        "15 minutes de publicité. À quelle heure se termine-t-il ?",
        "21 h 20", ["21 h 05", "20 h 65", "21 h 50"],
        "La durée totale est 2 h 15 + 15 min = 2 h 30. "
        "On part de 18 h 50 : ajouter 10 minutes donne 19 h, puis ajouter les "
        "2 h 20 restantes donne 21 h 20. "
        "Autre méthode : 18 h 50 + 2 h = 20 h 50, puis "
        "20 h 50 + 30 min = 21 h 20.",
        visual=None))

    out.append(_item("G5C-TB-05", P, 5, "en", EN_AOC, EN_FRA, "Fraction of a quantity, reverse",
        "competition",
        "A number has $\\frac{5}{8}$ of 64 added to it, giving 104. "
        "What is $\\frac{5}{8}$ of 64?",
        "$40$", ["$64$", "$45$", "$24$"],
        "First find the value of the fraction: "
        "$\\frac{5}{8}$ of 64 is $64 \\div 8 \\times 5 = 8 \\times 5 = 40$. "
        "The check confirms it: $64 + 40 = 104$, which is the figure given in "
        "the question. "
        "24 is $\\frac{3}{8}$ of 64, the part that was not added.",
        visual=None))

    out.append(_item("G5C-TB-06", P, 6, "fr", FR_AOC, FR_GEO, "Périmètre : raisonnement",
        "competition",
        "Une piscine rectangulaire mesure 25 m de longueur et 12 m de largeur. "
        "Quelle longueur de bordure faut-il pour en faire le tour complet ?",
        "74 m", ["300 m", "37 m", "148 m"],
        "Le tour complet est le périmètre du rectangle : "
        "$2 \\times (L + l) = 2 \\times (25 + 12) = 2 \\times 37 = 74$ m. "
        "300 m correspond à $25 \\times 12$, c'est-à-dire l'aire en m². "
        "148 m est le double du résultat, obtenu en oubliant que la formule "
        "compte déjà les deux longueurs et les deux largeurs.",
        visual=None))

    out.append(_item("G5C-TB-07", P, 7, "en", EN_AOC, EN_DEC, "Decimal multiplication reasoning",
        "competition",
        "What is $0.25 \\times 4.8$?",
        "$1.2$", ["$12$", "$0.12$", "$2.4$"],
        "Think of 0.25 as one quarter. One quarter of 4.8 is $4.8 \\div 4 = 1.2$. "
        "Check by multiplying whole numbers: $25 \\times 48 = 1\\,200$, and there "
        "are three decimal places in total (two in 0.25, one in 4.8), so the "
        "answer is $1.200 = 1.2$. "
        "Recognising 0.25 as a quarter is much faster than long multiplication.",
        visual=None))

    out.append(_item("G5C-TB-08", P, 8, "fr", FR_AOC, FR_OPS, "Puissances de dix implicites",
        "competition",
        "Calcule $125 \\times 24$.",
        "3\\,000", ["2\\,000", "3\\,500", "30\\,000"],
        "On cherche un chemin astucieux : $125 \\times 8 = 1\\,000$. "
        "Or $24 = 8 \\times 3$. "
        "Alors $125 \\times 24 = 125 \\times 8 \\times 3 = 1\\,000 \\times 3 = "
        "3\\,000$. "
        "Vérification par décomposition : $125 \\times 24 = 125 \\times 20 + "
        "125 \\times 4 = 2\\,500 + 500 = 3\\,000$.",
        visual=None))

    out.append(_item("G5C-TB-09", P, 9, "en", EN_AOC, EN_WP, "Rate reasoning",
        "competition",
        "5 machines make 240 parts in an hour. How many parts do 8 machines make "
        "in an hour?",
        "$384$", ["$300$", "$1\\,920$", "$45$"],
        "First find what one machine makes: $240 \\div 5 = 48$ parts. "
        "Then multiply by 8: $48 \\times 8 = 384$ parts. "
        "Check: doubling the machines to 10 would give 480, and 8 is a little "
        "less, so 384 is sensible. "
        "300 comes from adding 60 for each extra machine, which is not a "
        "proportional increase.",
        visual=None))

    out.append(_item("G5C-TB-10", P, 10, "fr", FR_AOC, FR_FRA, "Dixième et fractions",
        "competition",
        "Le dixième d'un nombre vaut 37. Quel est ce nombre ?",
        "370", ["3.7", "47", "3\\,700"],
        "Le dixième d'un nombre, c'est ce nombre partagé par 10. "
        "Si $x \\div 10 = 37$, alors $x = 37 \\times 10 = 370$. "
        "Vérification : $370 \\div 10 = 37$. "
        "3.7 est la centième, et 47 vient de l'addition $37 + 10$, qui ne "
        "correspond pas à l'opération inverse.",
        visual=None))

    return out


PHASES = {
    "elimination": elimination,
    "quarter_final": quarter_final,
    "semi_final": semi_final,
    "final": final,
    "tie_breaker": tie_breaker,
}
WANT = {"elimination": 20, "quarter_final": 20, "semi_final": 20,
        "final": 20, "tie_breaker": 10}


def build() -> List[Dict]:
    """All five papers, validated; raises rather than returning a bad paper."""
    out: List[Dict] = []
    for phase, fn in PHASES.items():
        items = fn()
        assert len(items) == WANT[phase], f"{phase}: {len(items)} items, want {WANT[phase]}"
        for i, it in enumerate(items, start=1):
            assert it["position"] == i, f"{it['qid']}: position {it['position']} != {i}"
            want_lang = "en" if i % 2 else "fr"
            assert it["language"] == want_lang, \
                f"{it['qid']}: position {i} must be {want_lang}, is {it['language']}"
        out.extend(items)
    return out
