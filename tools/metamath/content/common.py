"""The question record, and the rules a question must satisfy to be issued.

A question is data, not prose in a template: the composer renders whatever it
is given, and the verifier can therefore check every attribute structurally
rather than by eye. The two things this buys are the ones the brief is hardest
about — exactly one correct option, and every question traceable to a topic
that a teacher actually submitted.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable, Optional, Sequence

STAGES = ("elim", "qf", "semi", "final")


def num(text: str) -> float:
    """The first numeric value in an answer string.

    Used by `check` so a question is verified against a number worked out
    independently of the option it was written next to — never against itself.
    Handles `$\frac{3}{4}$`, `1{,}5`, `-7` and plain integers.
    """
    import re

    t = text.replace("{,}", ",").replace("\\,", "")
    frac = re.search(r"\\frac\{(-?\d+(?:\.\d+)?)\}\{(-?\d+(?:\.\d+)?)\}", t)
    if frac:
        return float(frac.group(1)) / float(frac.group(2))
    plain = re.search(r"-?\d+(?:[.,]\d+)?", t)
    if not plain:
        raise ValueError(f"no number in {text!r}")
    return float(plain.group(0).replace(",", "."))

# How many questions each stage issues, from the competition regulations.
STAGE_COUNT = {"elim": 15, "qf": 15, "semi": 15, "final": 20}

STAGE_TITLE = {
    "elim": "Elimination",
    "qf": "Quarter-Final",
    "semi": "Semi-Final",
    "final": "Final",
}

STAGE_SUBTITLE = {
    "elim": ("Elimination Round", "Tour \u00e9liminatoire"),
    "qf": ("Quarter-Final Round", "Quart de finale"),
    "semi": ("Semi-Final \u00b7 Live Quiz", "Demi-finale \u00b7 Quiz en direct"),
    "final": ("Grand Final \u00b7 Live Quiz", "Grande finale \u00b7 Quiz en direct"),
}

# Elimination and Quarter-final are individual written papers: 45 minutes each.
# The Semi-final and Final are live quizzes with no paper duration - each question
# carries its own recommended response time instead.
STAGE_MINUTES = {"elim": 45, "qf": 45, "semi": 0, "final": 0}
WRITTEN_STAGES = ("elim", "qf")
LIVE_STAGES = ("semi", "final")

STAGE_CODE = {"elim": "ELM", "qf": "QTF", "semi": "SMF", "final": "FIN"}

DISCIPLINES = {
    "EN": "Mathematics \u2014 English",
    "FR": "Math\u00e9matiques \u2014 Fran\u00e7ais",
}


def value(q) -> float:
    """The numeric value of the option q.answer names.

    Checks should be written against the keyed option's *value*, never its
    position: once option order is rebalanced for answer-key security, any
    check that hard-codes `q.options[1]` starts testing the wrong option.
    """
    return num(q.options["ABCD".index(q.answer)])


def round_half_up(value: float, digits: int = 0) -> float:
    """Round to `digits` decimal places with the convention the papers state.

    Python's built-in `round` is banker's rounding: round(65, -1) is 60 and
    round(250, -2) is 200, because a halfway value goes to the even neighbour.
    A competition paper that tells candidates "a halfway value rounds up" must
    be checked against that same rule, or its answer key quietly disagrees with
    its own instructions.
    """
    import math

    factor = 10.0 ** digits
    scaled = value * factor
    # add a hair to defeat binary representation error before flooring
    return math.floor(scaled + 0.5 + 1e-9) / factor


@dataclass
class Question:
    """One competition question, with everything the key must publish."""

    n: int
    stage: str
    disc: str  # "EN" | "FR"
    topic: str  # the AOC topic this question is drawn from
    subtopic: str
    stem: str  # the question, in the discipline's language, with $math$
    options: Sequence[str]  # exactly four
    answer: str  # "A" | "B" | "C" | "D"
    solution: str  # full worked solution, in the discipline's language
    difficulty: str  # Accessible | Intermediate | Advanced | Olympiad-style
    seconds: int  # suggested response time
    figure: Optional[object] = None  # a figures.Figure, or None
    rationale: str = ""  # why the distractors are plausible (for the key)
    check: Optional[Callable[["Question"], bool]] = field(default=None, repr=False)

    def __post_init__(self) -> None:
        if len(self.options) != 4:
            raise ValueError(f"Q{self.n}: {len(self.options)} options, need exactly 4")
        if self.answer not in "ABCD":
            raise ValueError(f"Q{self.n}: answer must be A-D, got {self.answer!r}")
        if self.disc not in DISCIPLINES:
            raise ValueError(f"Q{self.n}: discipline must be EN or FR")
        if self.stage not in STAGES:
            raise ValueError(f"Q{self.n}: unknown stage {self.stage!r}")

    @property
    def answer_index(self) -> int:
        return "ABCD".index(self.answer)

    @property
    def answer_text(self) -> str:
        return self.options[self.answer_index]

    @property
    def discipline(self) -> str:
        return DISCIPLINES[self.disc]


@dataclass
class GradePaper:
    grade: str  # "Grade 2"
    grade_label: str  # "Grade 2 \u2014 CP"
    stages: dict  # stage -> List[Question]
    english_aoc: dict  # submission record
    french_aoc: dict
    aoc_coverage: str = ""

    def all_questions(self):
        out = []
        for stage in STAGES:
            out.extend(self.stages.get(stage, []))
        return out
