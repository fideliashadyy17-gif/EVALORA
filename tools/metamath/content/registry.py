"""The eligible grades, with the AOC record that makes each one eligible.

Eligibility is not a judgement made here: it is read from the production
database on 2026-12-05 and recorded in AOC_AUDIT/aoc_snapshot.json, which this
module loads. A grade appears in the registry only when BOTH mathematics
disciplines have an `approved` submission carrying at least one topic.
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass
from typing import Dict, List

from .common import GradePaper
from . import grade2, grade3, grade7, grade10

_AUDIT = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "AOC_AUDIT", "aoc_snapshot.json")
)

_BUILDERS = {
    "Grade 2": grade2.build,
    "Grade 3": grade3.build,
    "Grade 7": grade7.build,
    "Grade 10": grade10.build,
}

# The audit is the source of eligibility; this set records which of the
# eligible grades have a completed question set at the current build point.
# A grade in the audit but not here stops the build with an explicit error
# rather than being silently skipped.
_AUTHORED = {"Grade 2", "Grade 3", "Grade 7", "Grade 10"}

# How each grade's class is named in the AOC record (the school's own label).
GRADE_LABELS = {
    "KG": "KG \u2014 Maternelle",
    "Grade 1": "Grade 1 \u2014 CI",
    "Grade 2": "Grade 2 \u2014 CP",
    "Grade 3": "Grade 3 \u2014 CE1",
    "Grade 4": "Grade 4 \u2014 CE2",
    "Grade 5": "Grade 5 \u2014 CM1",
    "Grade 6": "Grade 6 \u2014 CM2 / MYP 1",
    "Grade 7": "Grade 7 \u2014 MYP 2",
    "Grade 8": "Grade 8 \u2014 MYP 3",
    "Grade 9": "Grade 9 \u2014 MYP 4",
    "Grade 10": "Grade 10 \u2014 MYP 5",
    "Grade 11": "Grade 11",
    "Grade 12": "Grade 12",
}

FOLDERS = {
    "Grade 2": "GRADE_2",
    "Grade 3": "GRADE_3",
    "Grade 10": "GRADE_10",
}


def load_audit() -> dict:
    with open(_AUDIT, "r", encoding="utf-8") as fh:
        return json.load(fh)


@dataclass
class EligibleGrade:
    grade: str
    grade_label: str
    folder: str
    stages: dict
    english_aoc: dict
    french_aoc: dict


def missing_authored() -> List[str]:
    """Grades that are eligible in the audit but have no authored question set."""
    audit = load_audit()
    return [
        row["grade"]
        for row in audit["grades"]
        if row.get("eligible") and row["grade"] not in _AUTHORED
    ]


def eligible_grades() -> List[EligibleGrade]:
    audit = load_audit()
    out: List[EligibleGrade] = []
    for row in audit["grades"]:
        if not row.get("eligible"):
            continue
        grade = row["grade"]
        if grade not in _AUTHORED or grade not in _BUILDERS:
            continue
        out.append(
            EligibleGrade(
                grade=grade,
                grade_label=GRADE_LABELS.get(grade, grade),
                folder=FOLDERS.get(grade, grade.upper().replace(" ", "_")),
                stages=_BUILDERS[grade](),
                english_aoc=row["english"],
                french_aoc=row["french"],
            )
        )
    return out
