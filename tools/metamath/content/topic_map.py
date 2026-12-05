"""Explicit AOC \u2192 question-topic map.

Eligibility alone does not prove traceability. This module states, for every
eligible grade, exactly which AOC topic each question topic descends from, and
the auditor (qa_audit.py) fails the build if any submitted topic is left
unmapped or any question topic is unmapped. Nothing is inferred from string
similarity: a teacher reading the coverage report can follow each line back to
the submission it came from.

Key format: ("EN" | "FR", AOC position) as recorded in aoc_snapshot.json.
"""
from __future__ import annotations

# grade -> {question topic label: (discipline, AOC topic position)}
TOPIC_MAP: dict[str, dict[str, tuple[str, int]]] = {
    "Grade 2": {
        # English \u2014 Number up to 200 / Addition / Subtraction / Numbers up to 1000
        "Number up to 200": ("EN", 1),
        "Addition": ("EN", 2),
        "Subtraction": ("EN", 3),
        "Numbers up to 1000": ("EN", 4),
        # French \u2014 six submitted topics
        "Addition sans retenue, 0 \u00e0 300": ("FR", 1),
        "Addition sans retenue": ("FR", 1),
        "Addition avec retenue, 0 \u00e0 300": ("FR", 2),
        "Addition avec retenue": ("FR", 2),
        "Soustraction sans retenue, 0 \u00e0 300": ("FR", 3),
        "Soustraction sans retenue": ("FR", 3),
        "Soustraction avec retenue, 0 \u00e0 300": ("FR", 4),
        "Soustraction avec retenue": ("FR", 4),
        "Ranger les nombres (croissant)": ("FR", 5),
        "Ranger les nombres (d\u00e9croissant)": ("FR", 5),
        "Ranger les nombres": ("FR", 5),
        "Comptage et d\u00e9comptage": ("FR", 6),
    },
    "Grade 3": {
        # English \u2014 one chapter block whose description lists the substrands
        "Place value": ("EN", 1),
        "Numbers in words": ("EN", 1),
        "Expanded form": ("EN", 1),
        "Ordering": ("EN", 1),
        "Rounding numbers": ("EN", 1),
        "Odd and even": ("EN", 1),
        "Ordinals": ("EN", 1),
        # French \u2014 six topics
        "Addition et soustraction de 0 \u00e0 1000": ("FR", 1),
        "Soustraction de 0 \u00e0 1000": ("FR", 1),
        "D\u00e9composition et recomposition": ("FR", 2),
        "La valeur de position": ("FR", 3),
        "Rangement des nombres": ("FR", 4),
        "Comparaison": ("FR", 5),
        "Les sous-multiples du m\u00e8tre": ("FR", 6),
    },
    "Grade 7": {
        "Ratios, rates and proportions": ("EN", 1),
        "Set theory, Venn diagrams and simple probability": ("EN", 2),
        "Integers": ("EN", 3),
        "Cube et pav\u00e9 droit": ("FR", 1),
        "C\u00f4ne": ("FR", 2),
        "Droites, demi-droite, segment": ("FR", 3),
        "Droites, demi-roite, segment": ("FR", 3),  # older typo kept for its questions
        "Angles": ("FR", 4),
    },
    "Grade 10": {
        "Arithmetic and geometric sequences": ("EN", 1),
        "Comparing arithmetic and geometric change": ("EN", 2),
        "Evaluating exponential expressions": ("EN", 2),
        "Exponential graphs": ("EN", 2),
        "Simple probability": ("EN", 3),
        "Probability systems": ("EN", 3),
        "Conditional probability": ("EN", 3),
        "Nombres r\u00e9els": ("FR", 1),
        "La valeur absolue": ("FR", 2),
        "Intervalles": ("FR", 3),
        "Thal\u00e8s": ("FR", 4),
    },
}


def audit_topics(grade: str, english_aoc: dict, french_aoc: dict) -> tuple[list[str], dict]:
    """Return (problems, coverage table) for one grade."""
    problems: list[str] = []
    mapping = TOPIC_MAP.get(grade)
    if mapping is None:
        return ["no AOC topic map for %s" % grade], {}

    submitted = {}
    for side, aoc in (("EN", english_aoc), ("FR", french_aoc)):
        for t in aoc.get("topics", []):
            submitted[(side, t["position"])] = t["title"]

    reached: dict[tuple[str, int], set[str]] = {k: set() for k in submitted}
    for q_topic, src in mapping.items():
        if src not in submitted:
            problems.append("%s maps %r to %s #%d, which was never submitted"
                            % (grade, q_topic, src[0], src[1]))
            continue
        reached[src].add(q_topic)

    for key, title in submitted.items():
        if not reached[key]:
            problems.append("%s %s topic #%d (%s) has no question"
                            % (grade, key[0], key[1], title))

    table = {
        (key[0], key[1]): {"title": title, "question_topics": sorted(reached[key])}
        for key, title in submitted.items()
    }
    return problems, table
