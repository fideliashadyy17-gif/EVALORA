"""Grade 10 — MYP 5 bank, with diagrams and the defective items repaired.

The authored stems live in ``grade10_base.py``; ``grade10_figures.py`` adds the
visual layer by position in the arranged paper. Importing this module returns the
bank with five repaired items; ``attach_figures`` (called by ``build.py`` after
``arrange``) attaches the diagrams to the published positions.
"""

from __future__ import annotations

from dataclasses import replace

import schema
from grade10_base import GRADE10 as BASE
from grade10_figures import FIGURES, attach_figures


def _item(aoc: str, difficulty: str, topic: str, stem: str, answer: str,
          distractors: list[str], explanation: str, lang: str) -> schema.Item:
    return schema.Item(aoc=aoc, difficulty=difficulty, topic=topic, stem=stem,
                       answer=answer, distractors=distractors,
                       explanation=explanation, figure=None, lang=lang)


# ── quarter-final, position 4 (1-based 4): linear vs exponential ────────────
# The authored item compared 100 F growing linearly with 10 F doubling and then
# printed an explanation that noticed its own options were wrong. The replacement
# keeps the same AOC and difficulty but asks for the first day on which the
# exponential option overtakes the linear one, which has an unambiguous answer.
_QF_COMPARE = _item(
    "compare_change", "medium", "Comparing linear and exponential",
    "Option A pays 100 F on day 1 and adds 50 F each day. Option B pays 10 F on day 1 "
    "and doubles each day. On which day does Option B first pay more than Option A?",
    "Day 7",
    ["Day 5", "Day 6", "Day 8"],
    "Option A on day $n$ pays $100+50(n-1)$ F; Option B pays $10\\times2^{n-1}$ F. "
    "On day 5 the two are $300$ F and $160$ F; on day 6, $350$ F and $320$ F; on day 7, "
    "$400$ F and $640$ F. Option B therefore overtakes Option A for the first time on "
    "day 7, and the gap only widens after that because doubling eventually beats any "
    "fixed daily increase.",
    "en")


# ── quarter-final, position 14 (1-based 14): a genuine Thalès unknown ────────
# The authored item put $AM=2x$ and $MB=x$, so the Thalès ratio reduced to $2/3$
# for every non-zero $x$ and the equation could not determine $x$. The replacement
# keeps one symbolic segment but anchors the other three, so the ratio determines it.
_QF_THALES = _item(
    "thales", "hard", "Thalès with one unknown",
    "In the Thales configuration, $AM=4$ cm, $MB=x$ cm, $AN=6$ cm and $NC=9$ cm, "
    "with $MN\\parallel BC$. What is $x$?",
    "$6$",
    ["$3$", "$9$", "$15$"],
    "Thalès gives $\\frac{AM}{AB}=\\frac{AN}{AC}$. Here $AB=AM+MB=4+x$ cm and "
    "$AC=AN+NC=15$ cm, so $\\frac{4}{4+x}=\\frac{6}{15}=\\frac{2}{5}$. "
    "Cross-multiplying gives $20=8+2x$, hence $2x=12$ and $x=6$ cm. Check: "
    "$\\frac{4}{10}=0{,}4$ and $\\frac{6}{15}=0{,}4$, so the two ratios agree.",
    "en")


# ── final, position 5 (1-based 5): a usable distractor ──────────────────────
# The authored distractor mixed a claim and an arithmetic slip into one option.
_FINAL_REALS_FIX = {
    "distractors": ["$\\frac{25}{3}$", "$15$", "$\\sqrt{72}$"],
}


# ── final, position 9 (1-based 9): explanation without a self-correction ────
_FINAL_THALES_EXPL = (
    "Le rapport de réduction est $\\frac{AM}{AB}=\\frac{3}{9}=\\frac{1}{3}$. "
    "D'après Thalès, les longueurs correspondantes du petit triangle valent "
    "$\\frac{1}{3}$ de celles du grand : $MN=\\frac{1}{3}\\times BC=\\frac{1}{3}\\times15=5$ cm. "
    "Le segment $AN$ vaut donc $\\frac{1}{3}\\times AC=\\frac{1}{3}\\times12=4$ cm, "
    "ce qui confirme que $N$ est bien le point qui découpe $AC$ au tiers. "
    "Les autres valeurs proposées proviennent d'un mauvais rapport : $9$ cm "
    "correspond à $\\frac{3}{4}$ de $12$, $4$ cm à $\\frac{1}{3}$ de $12$ pris sur $AC$ "
    "au lieu du segment $MN$, et $6$ cm à la moitié de $12$."
)


# ── final, position 24 (1-based 24): replaces a duplicate ────────────────────
# The authored final already asked for $\\sqrt{75}/\\sqrt{3}$ at position 5; this
# position repeated the same simplification. A different hard radical item takes
# its place, with the same topic and difficulty.
_FINAL_ROOTS = _item(
    "irrational", "competition", "Somme de radicaux",
    "What is the value of $\\sqrt{12}+\\sqrt{27}$?",
    "$5\\sqrt{3}$",
    ["$\\sqrt{39}$", "$3\\sqrt{3}$", "$7\\sqrt{3}$"],
    "On simplifie chaque racine : $\\sqrt{12}=\\sqrt{4\\times3}=2\\sqrt{3}$ et "
    "$\\sqrt{27}=\\sqrt{9\\times3}=3\\sqrt{3}$. La somme vaut donc "
    "$2\\sqrt{3}+3\\sqrt{3}=5\\sqrt{3}$. On ne peut pas additionner les radicandes "
    "sous une seule racine : $\\sqrt{12+27}=\\sqrt{39}$, qui n'est pas $5\\sqrt{3}$. "
    "De même $3\\sqrt{3}$ ne retient que le second terme et $7\\sqrt{3}$ additionne "
    "les coefficients $2$ et $3$ puis ajoute encore $2$.",
    "en")


def _replace(phase: schema.Phase, index: int, item: schema.Item) -> None:
    items = list(phase.items)
    if index >= len(items):
        raise SystemExit(f"{phase.phase}: position {index} does not exist")
    items[index] = item
    phase.items = items


def build_bank() -> dict[str, schema.Phase]:
    out = {key: schema.Phase(phase.cls, phase.phase, list(phase.items))
           for key, phase in BASE.items()}
    _replace(out["quarter_final"], 2, _QF_COMPARE)
    _replace(out["quarter_final"], 12, _QF_THALES)
    _replace(out["final"], 23, _FINAL_ROOTS)
    # In-place repairs keep the same position, language and difficulty.
    final_items = list(out["final"].items)
    final_items[4] = replace(final_items[4], distractors=_FINAL_REALS_FIX["distractors"])
    final_items[8] = replace(final_items[8], explanation=_FINAL_THALES_EXPL)
    out["final"].items = final_items
    return out


GRADE10 = build_bank()
