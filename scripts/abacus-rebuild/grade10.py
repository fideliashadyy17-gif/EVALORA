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


# ── quarter-final, position 14 (1-based 14): arithmetic sequence sum ─────────
# Replaced to align with the approved English AOC (sequences / compare_change /
# probability). The original Thalès item belonged to the French AOC.
_QF_THALES = _item(
    "sequences", "hard", "Sum of an arithmetic sequence",
    "An arithmetic sequence has $u_3 = 10$ and $u_7 = 26$. What is the sum "
    "$u_1 + u_2 + u_3 + u_4 + u_5 + u_6 + u_7 + u_8$?",
    "$128$",
    ["$120$", "$112$", "$144$"],
    "The common difference is $d=\\frac{u_7-u_3}{7-3}=\\frac{16}{4}=4$. Then "
    "$u_1=u_3-2d=10-8=2$ and $u_8=u_1+7d=2+28=30$. The sum of 8 terms is "
    "$\\frac{8}{2}(u_1+u_8)=4\\times(2+30)=4\\times32=128$. The distractor $120$ comes "
    "from using $u_8=28$, $112$ from stopping at $u_7$ instead of $u_8$, and $144$ "
    "from starting at $u_2$ instead of $u_1$.",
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
# The authored final already asked for $\sqrt{75}/\sqrt{3}$ at position 5; the
# previous patch replaced the duplicate with a radical-sum item. That item is
# real-number content (not in the approved English AOC), so it is replaced here
# with an English sequences question (approved English AOC), same position and
# difficulty.
_FINAL_ROOTS = _item(
    "sequences", "competition", "Recursive sequence",
    "A sequence is defined by $u_1 = 1$ and $u_{n+1} = 2u_n + n$. What is the value of $u_4$?",
    "$19$",
    ["$18$", "$16$", "$42$"],
    "Apply the rule step by step. $u_2 = 2u_1 + 1 = 2\\times1 + 1 = 3$. "
    "$u_3 = 2u_2 + 2 = 2\\times3 + 2 = 8$. "
    "$u_4 = 2u_3 + 3 = 2\\times8 + 3 = 19$. "
    "The distractor $18$ comes from using $n=2$ instead of $n=3$ in the last step "
    "($2\\times8+2$), $16$ forgets to add $n$, and $42$ computes one more term "
    "($u_5 = 2\\times19+4$).",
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
