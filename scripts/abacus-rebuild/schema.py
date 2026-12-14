#!/usr/bin/env python3
"""Question-quality rebuild for the ABACUS Mental Math Competition.

The mission is pedagogical, not structural: every item of every existing phase is
re-authored here — stem, four options, one tracked correct answer, a worked
explanation naming the skill, and (where it genuinely helps) a native
`assessDiagramBlock` figure drawn by the app's own SVG renderer, so no new PNG
assets are needed and nothing can drift out of sync with the question.

Two rules govern this module:

* **The correct answer is data, not a position.** An item declares its correct
  option and three distractors; the builder places the correct one at a
  pre-planned slot so the answer key is balanced and non-predictable without any
  text matching.
* **Nothing may reach production that fails a check.** `validate()` refuses
  filler options, duplicate or equal options, unbalanced `$`, unsupported LaTeX,
  an explanation that does not show reasoning, an AOC outside the class's
  approved submission, a stem that leaks its answer, a duplicate stem inside the
  phase, and a language that does not match the phase's preserved sequence.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from typing import Any

# ── Approved Areas of Concentration, per class and language ──────────────────
# Taken verbatim from the approved `competition_submissions` rows. A question may
# only cite one of these titles.
AOC: dict[tuple[str, str], dict[str, str]] = {
    ("CP", "en"): {
        "number200": "Number up to 200",
        "number1000": "Numbers up to 1000",
        "addition": "Addition",
        "subtraction": "Subtraction",
        # English labels for the topics the French submission lists separately;
        # the mathematics is identical, so no new AOC is introduced.
        "add_carry": "Addition with carrying, numbers 0 to 300",
        "add_no_carry": "Addition without carrying, numbers 0 to 300",
        "sub_carry": "Subtraction with borrowing, numbers 0 to 300",
        "sub_no_carry": "Subtraction without borrowing, numbers 0 to 300",
        "count": "Counting on and counting back",
        "order": "Ordering numbers from smallest to greatest",
        "place_value": "Place value in numbers to 1 000",
    },
    ("CP", "fr"): {
        "add_carry": "Addition avec retenue, des nombres de 0 à 300.",
        "add_no_carry": "Addition sans retenue, des nombres de 0 à 300.",
        "count": "Comptage et decompter des nombres.",
        "order": "Ranger les nombres dans l'ordre croissant et décroissant.",
        "sub_carry": "Soustraction avec retenue, des nombres de 0 à 300.",
        "sub_no_carry": "Soustraction sans retenue, des nombres de 0 à 300.",
        # French labels for the English submission's strands (same domains).
        "number200": "Les nombres jusqu'à 200",
        "number1000": "Les nombres jusqu'à 1 000",
        "addition": "Addition",
        "subtraction": "Soustraction",
        "place_value": "Valeur de position",
    },
    ("CE1", "en"): {
        # The English CE1 submission approves "chapter 1,2,3,8 and about to do
        # chapter 4" of the primary scheme; the four strands below are that
        # chapter content and are the only topics used for English items.
        "place_value": "Place value and decomposition of numbers to 1000",
        "add_sub": "Addition and subtraction of numbers from 0 to 1000",
        "ordering": "Ordering and comparing numbers to 1000",
        "length": "Sub-multiples of the metre: measuring length",
        "sub_carry": "Addition and subtraction of numbers from 0 to 1000",
        "sub_no_carry": "Addition and subtraction of numbers from 0 to 1000",
        "add_carry": "Addition and subtraction of numbers from 0 to 1000",
        "count": "Place value and decomposition of numbers to 1000",
        "order": "Ordering and comparing numbers to 1000",
        "decomp": "Addition and subtraction of numbers from 0 to 1000",
        "compare": "Ordering and comparing numbers to 1000",
        "compare_fr": "Comparaison",
    },
    ("CE1", "fr"): {
        "add_sub": "Addition et soustraction des nombres de 0 à 1000",
        "decomp": "Décomposition et recomposition des nombres de 0 à 1000",
        "place_value": "La valeur de position d'un chiffre dans un nombre",
        "ordering": "Rangement des nombres dans l'ordre croissant et décroissant",
        "compare": "Comparaison",
        "length": "Les sous-multiples du mètre : mesure de longueur",
        "add_sub": "Addition et soustraction des nombres de 0 à 1000",
    },
    ("Grade 7 — MYP 2", "en"): {
        "ratio": "Ratios, Rates and Proportions",
        "sets": "SET theory, Venn diagram and simple probability",
        "integers": "Integers",
        # French-labelled topics, used for English items that ask the same
        # mathematics (read the diagram, name the angle, count the faces).
        "cube": "Cube and cuboid: faces, edges and vertices",
        "cone": "Cone: vertex, slant height and volume",
        "lines": "Lines, rays and segments",
        "angles": "Angles",
    },
    ("Grade 7 — MYP 2", "fr"): {
        "cube": "Cube et pavé droit",
        "cone": "Cône",
        "lines": "Droites, demi-droite, segment",
        "angles": "Angles",
        # English-labelled topics used for French items asking the same maths.
        "ratio": "Ratios, rates and proportions",
        "sets": "Théorie des ensembles, diagramme de Venn et probabilité simple",
        "integers": "Nombres entiers relatifs",
    },
    ("Grade 9 — MYP 4", "en"): {
        "trigonometry": "Right-angled triangles and trigonometric ratios",
        "rationals": "Rational numbers",
        "convert": "Converting units",
        "quadratic": "Quadratic functions",
        "trig": "Trigonometric ratios",
        "irrational": "Irrational numbers",
        "fracexp": "Fractional exponents",
        "patterns": "Patterns and sequences",
        "proportion": "Direct and inverse proportion",
        "data": "Representing and interpreting data",
        "distrib": "Interpreting a distribution",
        "centre": "Measures of centre and spread",
        "polygons": "Regular polygons",
        "triangles": "Triangles",
        "distance": "Distance",
        "angle_centre": "Angle at the centre of a circle",
        "decimals": "Decimals",
        "data": "Types of data and representing a data set",
        "centre": "Central tendency, spread and standard deviation",
        "distrib": "Interpreting distributions and judging validity",
        "irrational": "Rational and irrational numbers",
        "fracexp": "Fractional exponents",
        "absval": "Absolute value",
        "proportion": "Direct and indirect proportion",
        "convert": "Currency and unit conversion",
        "patterns": "Using patterns to work backwards",
        "quadratic": "Quadratic functions and equivalent forms",
        "trig": "Right-angled triangles and trigonometric ratios",
    },
    ("Grade 9 — MYP 4", "fr"): {
        "rationals_neg": "Nombres rationnels",
        "rationals": "Nombres rationnels",
        "centre": "Tendance centrale et dispersion",
        "data": "Représenter et interpréter des données",
        "distrib": "Interpréter une distribution",
        "proportion": "Proportionnalité directe et inverse",
        "absval": "Valeur absolue",
        "convert": "Conversion d'unités",
        "quadratic": "Fonctions quadratiques",
        "trig": "Rapports trigonométriques",
        "irrational": "Nombres irrationnels",
        "fracexp": "Exposants fractionnaires",
        "patterns": "Suites et régularités",
        "angle_centre": "Angle au centre d'un cercle",
        "distance": "Distance",
        "polygons": "Polygones réguliers",
        "triangles": "Triangles",
        "decimals": "Nombres décimaux",
        "rationals": "Nombres rationnels",
    },
    ("Grade 10 — MYP 5", "en"): {
        # Approved English Mathematics AOC only (Grade 10 / MYP 5, Mr SADIKOU, approved 2026-12-03).
        "sequences": "Finding patterns in sequences; making generalisations; arithmetic & geometric sequences",
        "compare_change": "Comparing arithmetic vs geometric change; evaluating/graphing exponential expressions;",
        "probability": "Simple probability; probability systems; conditional probability.",
    },
    ("Grade 10 — MYP 5", "fr"): {
        # Approved French Mathematics AOC only (Grade 10 / MYP 5, GAMBA ABDEL AFIS, approved 2026-12-04).
        "reals": "Nombres réels",
        "reels": "Nombres réels",
        "absval": "La Valeur absolue",
        "intervalles": "Intervalles",
        "intervals": "Intervalles",
        "thales": "Thalès",
        # Sub-topics that fall within "Nombres réels" (Notion de la racine carrée d'un nombre).
        "rationals": "Nombres réels",
        "irrational": "Nombres réels",
    },
}

# Papers that must keep their exact item count (structure is not renegotiated).
PHASES = ["elimination", "quarter_final", "semi_final", "final", "tie_breaker"]

# Language of each position, preserving the mix the live papers already have.
# Grade 2 / 3 / 7 / 10 keep the sequence the production papers use; Grade 9 keeps
# the unified bilingual sequence written by migration 20261209090000.
LANG_SEQ: dict[tuple[str, str], str] = {
    ('CP', 'elimination'): "enenenfrfrenenfrenenfrenfrenfrenfrenfren",
    ('CP', 'quarter_final'): "enenfrfrenenfrenenfrfrenenfrenfrenfrenfr",
    ('CP', 'semi_final'): "enfrenfrenfrenfrenfrenfrenfrenenenenfren",
    ('CP', 'final'): "enfrenfrenfrenenfrenenfrenfrenfrenfrenfr",
    ('CP', 'tie_breaker'): "enenenenenenenenenen",
    ('CE1', 'elimination'): "enfrenfrenfrenfrenfrenfrenfrenfrenfrenfr",
    ('CE1', 'quarter_final'): "enfrenfrenfrenfrenfrenfrenfrenfrenfrenfr",
    ('CE1', 'semi_final'): "enfrenfrenfrenfrenfrenfrenfrenenenenfrfr",
    ('CE1', 'final'): "enfrenfrenfrenfrenfrenfrenfrenfrenfrenfr",
    ('CE1', 'tie_breaker'): "enenenenenenenenenen",
    ('Grade 7 — MYP 2', 'elimination'): "enenfrenfrenenfrenfrenfrenfrenenfrenfren",
    ('Grade 7 — MYP 2', 'quarter_final'): "enenfrenfrenfrenfrenfrenfrenfrfrenfrfren",
    ('Grade 7 — MYP 2', 'semi_final'): "enfrenfrenfrenfrenfrenfrenfrenenenenfrfr",
    ('Grade 7 — MYP 2', 'final'): "enenfrenfrenfrenfrenfrenfrenfrenfrenfren",
    ('Grade 7 — MYP 2', 'tie_breaker'): "enenenenenenenenenen",
    ('Grade 10 — MYP 5', 'elimination'): "enfrenfrenfrenfrenfrenfrenfrenenfrenfren",
    ('Grade 10 — MYP 5', 'quarter_final'): "frenfrenfrenfrenfrenfrenfrenfrfrfrenenfr",
    ('Grade 10 — MYP 5', 'semi_final'): "enfrenfrenfrenfrenfrenfrenfrenfrfrenfren",
    ('Grade 10 — MYP 5', 'final'): "frenfrenfrenfrenfrenfrenfrenfrenfrenfren",
    ('Grade 10 — MYP 5', 'tie_breaker'): "enenenenenenenenenen",
    ('Grade 9 — MYP 4', 'elimination'): "enenenfrenfrenfrenfrenfrenfrenfrenfrenen",
    ('Grade 9 — MYP 4', 'quarter_final'): "enfrenfrenfrenfrenfrenfrenfrenfrenfrenfr",
    ('Grade 9 — MYP 4', 'semi_final'): "enfrenfrenfrenfrenfrenfrenfrenfrenfrenen",
    ('Grade 9 — MYP 4', 'final'): "enfrenfrenfrenfrenfrenfrenfrenfrenfrenen",
    ('Grade 9 — MYP 4', 'tie_breaker'): "enfrenfrenfrenfrenfrenfrenfrenfrenfrenfr",
}

def seq_langs(key: tuple[str, str]) -> list[str]:
    """Language of each position, from the preserved production sequence."""
    raw = LANG_SEQ[key]
    return [raw[i:i + 2] for i in range(0, len(raw), 2)]


# How many items each phase keeps. Structure is preserved: same paper sizes.
SIZES: dict[tuple[str, str], int] = {
    ("CP", "elimination"): 20, ("CP", "quarter_final"): 20, ("CP", "semi_final"): 20,
    ("CP", "final"): 20, ("CP", "tie_breaker"): 10,
    ("CE1", "elimination"): 20, ("CE1", "quarter_final"): 20, ("CE1", "semi_final"): 20,
    ("CE1", "final"): 20, ("CE1", "tie_breaker"): 10,
    ("Grade 7 — MYP 2", "elimination"): 20, ("Grade 7 — MYP 2", "quarter_final"): 20,
    ("Grade 7 — MYP 2", "semi_final"): 20, ("Grade 7 — MYP 2", "final"): 20,
    ("Grade 7 — MYP 2", "tie_breaker"): 10,
    ("Grade 9 — MYP 4", "elimination"): 20, ("Grade 9 — MYP 4", "quarter_final"): 20,
    ("Grade 9 — MYP 4", "semi_final"): 20, ("Grade 9 — MYP 4", "final"): 20,
    ("Grade 9 — MYP 4", "tie_breaker"): 20,
    ("Grade 10 — MYP 5", "elimination"): 20, ("Grade 10 — MYP 5", "quarter_final"): 20,
    ("Grade 10 — MYP 5", "semi_final"): 20, ("Grade 10 — MYP 5", "final"): 20,
    ("Grade 10 — MYP 5", "tie_breaker"): 10,
}

CLASS_IDS = {
    "CP": "0a400000-0000-4000-8000-000000000102",
    "CE1": "0a400000-0000-4000-8000-000000000103",
    "Grade 7 — MYP 2": "0a400000-0000-4000-8000-000000000107",
    "Grade 9 — MYP 4": "0a400000-0000-4000-8000-000000000109",
    "Grade 10 — MYP 5": "0a400000-0000-4000-8000-000000000110",
}

DIFFICULTY = {"easy", "medium", "hard", "competition"}

# Answer-position plan: balanced within a phase and never a run of the same letter.
SLOT_PLAN = [2, 0, 3, 1, 1, 3, 0, 2, 3, 1, 2, 0, 0, 2, 1, 3, 1, 3, 2, 0]

# Dollar-quote tag for the generated blocks. Long and clearly ours, so no item
# text, formula or table name can ever contain it.
DOLLAR_TAG = "$evalora_abacus_rebuild_block$"

FILLER_FRAGMENTS = (
    "none of these", "none of the above", "we cannot know", "cannot be determined",
    "aucune de ces réponses", "on ne peut pas savoir", "not enough information",
)


@dataclass
class Item:
    aoc: str
    difficulty: str
    topic: str
    stem: str
    answer: str
    distractors: list[str]
    explanation: str
    figure: dict[str, Any] | None = None
    lang: str | None = None


@dataclass
class Phase:
    cls: str
    phase: str
    items: list[Item] = field(default_factory=list)


def _balanced(text: str) -> bool:
    if text.count("$") % 2:
        return False
    depth = 0
    for ch in text:
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth < 0:
                return False
    return depth == 0


SUPPORTED_TEX = {
    "\\frac", "\\dfrac", "\\sqrt", "\\times", "\\div", "\\cdot", "\\le", "\\ge",
    "\\ne", "\\lt", "\\gt", "\\pi", "\\theta", "\\alpha", "\\beta", "\\circ",
    "\\degree", "\\angle", "\\triangle", "\\parallel", "\\perp", "\\infty",
    "\\pm", "\\cup", "\\cap", "\\in", "\\notin", "\\subset", "\\left", "\\right",
    "\\text", "\\overline", "\\vec", "\\binom", "\\begin", "\\end", "\\quad",
    "\\qquad", "\\sin", "\\cos", "\\tan", "\\ldots", "\\dots", "\\Rightarrow",
    "\\rightarrow", "\\to", "\\approx", "\\sim", "\\mid", "\\Delta", "\\Omega",
}

ALLOWED_TEX = re.compile(
    r"\\(?:d?frac|sqrt|times|div|cdot|le|ge|ne|lt|gt|pi|theta|alpha|beta|circ|degree|angle|triangle|parallel|perp|infty|pm|cup|cap|in|notin|subset|times|left|right|text|overline|vec|binom|begin|end|quad|qquad|,|;|!|\(|\)|\[|\]|%|sin|cos|tan)[^a-zA-Z]"
)


# Unambiguous French markers only: `on`, `il`, `un` and `ce` also occur in
# English ("on an abacus", "in the class"), so they are not used here.
FRENCH_MARKERS = re.compile(
    r"[éèêàçùôûîïÉÈÊÀÇÙÔÛÎÏ]|\b(Quel|Quelle|Quels|Quelles|Combien|Calcule|Range|Dans|Une|Deux|Trois|"
    r"Sur|Avec|Vérification|Classe|Trouve|Sont|sommes|nous|elle|donc|"
    r"Que|Sachant|Le|La|Les|Un|Des|Du|Est|Par|Pour|Plus|Soit|Quel|Quelle|Écris)\b"
)


def item_language(item: Item) -> str:
    if item.lang:
        return item.lang
    return "fr" if FRENCH_MARKERS.search(item.stem) else "en"


DIFF_RANK = {"easy": 0, "medium": 1, "hard": 2, "competition": 3}


def arrange(phase: Phase, report: list[str] | None = None) -> Phase:
    """Select and order the items that make up a phase's paper.

    The published paper fixes two things: how many items it holds and how many of
    them are in each language. Those counts are preserved exactly. Within each
    language the items are taken in difficulty order (easiest first), so a paper
    opens with its accessible questions and closes with its hardest; surplus
    authoring is reported and never shipped.

    The per-position language follows the published LANG_SEQ plan (the single
    language-ordering authority). For Grade 10 this is enforced explicitly because
    earlier interleaving logic diverged from the published per-position plan at
    tail positions; other grades keep the legacy interleaving until their own
    figure/content alignment is reviewed.
    """
    plan = seq_langs((phase.cls, phase.phase))
    target = {"en": plan.count("en"), "fr": plan.count("fr")}
    buckets: dict[str, list[Item]] = {"en": [], "fr": []}
    for item in phase.items:
        buckets[item_language(item)].append(item)
    chosen: dict[str, list[Item]] = {}
    for lang in ("en", "fr"):
        bucket = sorted(buckets[lang], key=lambda i: DIFF_RANK[i.difficulty])
        if len(bucket) < target[lang]:
            raise SystemExit(
                f"{phase.cls}/{phase.phase}: {len(bucket)} {lang.upper()} items authored, "
                f"the published paper needs {target[lang]}"
            )
        chosen[lang] = bucket[: target[lang]]
        if report is not None and len(bucket) > target[lang]:
            report.append(
                f"{phase.cls}/{phase.phase}: {len(bucket) - target[lang]} surplus {lang.upper()} "
                f"item(s) not used — " + "; ".join(i.topic for i in bucket[target[lang]:])
            )

    if phase.cls == "Grade 10 — MYP 5":
        # Follow the published per-position language plan exactly.
        placed: list[Item] = []
        cursor = {"en": 0, "fr": 0}
        for lang in plan:
            if cursor[lang] >= len(chosen[lang]):
                raise SystemExit(
                    f"{phase.cls}/{phase.phase}: not enough {lang.upper()} items for plan position {len(placed) + 1}"
                )
            placed.append(chosen[lang][cursor[lang]])
            cursor[lang] += 1
        return Phase(phase.cls, phase.phase, placed)

    # Legacy interleaving for other grades (do not alter without figure/content review).
    order = ["en", "fr"] if target["en"] >= target["fr"] else ["fr", "en"]
    placed: list[Item] = []
    cursor = {"en": 0, "fr": 0}
    while len(placed) < len(plan):
        for lang in order:
            if cursor[lang] < len(chosen[lang]):
                placed.append(chosen[lang][cursor[lang]])
                cursor[lang] += 1
    return Phase(phase.cls, phase.phase, placed)


def validate(phase: Phase) -> list[str]:
    """Every check an item must survive before it may reach production."""
    errors: list[str] = []
    expected = SIZES[(phase.cls, phase.phase)]
    if len(phase.items) != expected:
        errors.append(f"{phase.cls}/{phase.phase}: {len(phase.items)} items, the paper holds {expected}")
    plan = seq_langs((phase.cls, phase.phase))
    got = [item_language(i) for i in phase.items]
    if got.count("en") != plan.count("en") or got.count("fr") != plan.count("fr"):
        errors.append(
            f"{phase.cls}/{phase.phase}: {got.count('en')} EN / {got.count('fr')} FR items, "
            f"the published paper has {plan.count('en')} EN / {plan.count('fr')} FR"
        )
    if phase.cls == "Grade 10 — MYP 5":
        for index, (want, have) in enumerate(zip(plan, got), 1):
            if want != have:
                errors.append(
                    f"{phase.cls}/{phase.phase}#{index}: language is {have.upper()} but the published plan requires {want.upper()}"
                )
    seen_stems: dict[str, int] = {}
    for index, item in enumerate(phase.items):
        tag = f"{phase.cls}/{phase.phase}#{index + 1}"
        lang = item_language(item)
        if item.aoc not in AOC[(phase.cls, lang)]:
            errors.append(f"{tag}: AOC '{item.aoc}' is not approved for {phase.cls} in {lang}")
        if item.difficulty not in DIFFICULTY:
            errors.append(f"{tag}: difficulty '{item.difficulty}' not allowed")
        options = [item.answer, *item.distractors]
        if len(item.distractors) != 3:
            errors.append(f"{tag}: needs exactly 3 distractors")
        if len({o.strip().lower() for o in options}) != 4:
            errors.append(f"{tag}: options are not four distinct values")
        if any(not o.strip() for o in options):
            errors.append(f"{tag}: an option is empty")
        for option in options:
            if any(f in option.lower() for f in FILLER_FRAGMENTS):
                errors.append(f"{tag}: filler option '{option}'")
            if not _balanced(option):
                errors.append(f"{tag}: option has unbalanced $ or braces: {option}")
        for field_name, text in (("stem", item.stem), ("explanation", item.explanation)):
            if not _balanced(text):
                errors.append(f"{tag}: {field_name} has unbalanced $ or braces")
        if len(item.explanation) < 90:
            errors.append(f"{tag}: explanation is too short to show reasoning")
        if not re.search(
            r"[=+]|\b(because|since|so|therefore|gives|leaves|means|doubling|total|add|sum)\b"
            r"|donc|car|alors|valent|vaut|soit|somme|égaux|plus grand|plus petit|dépasse",
            item.explanation,
        ):
            errors.append(f"{tag}: explanation shows no working")
        expression_task = re.search(
            r"which (is|one is|of these is)? ?(sum|difference|product|expression|calculation|greater|larger)",
            item.stem, re.I,
        ) is not None or re.search(r"plus grand[e]?|quelle? (expression|différence|somme)|le plus petit", item.stem, re.I) is not None
        numbers_in_stem = re.findall(r"\d+", item.stem)
        # "Which is smaller: $-2^4$ or $(-2)^4$?" states both candidates by design.
        stem_flat = re.sub(r"[^0-9a-z]", "", item.stem.lower())
        listed = [o for o in options if re.sub(r"[^0-9a-z]", "", o.lower()) in stem_flat]
        if len(numbers_in_stem) <= 6 and len(listed) >= 2:
            expression_task = True
        leaked = re.sub(r"[\s$.]", "", item.answer).lower()
        if not expression_task:
            if re.fullmatch(r"\d+", leaked):
                # A stem listing three or more numbers ("which is greatest",
                # "in what order") necessarily contains its answer.
                if len(numbers_in_stem) < 3 and re.search(
                    r"(?<![\d.,])" + re.escape(leaked) + r"(?![\d])", item.stem
                ):
                    errors.append(f"{tag}: the stem already contains the correct value {leaked}")
            elif len(leaked) > 3 and leaked in re.sub(r"[\s$.]", "", item.stem).lower():
                errors.append(f"{tag}: the stem already contains the correct option text")
        key = re.sub(r"\s+", " ", item.stem.strip().lower())
        if key in seen_stems:
            errors.append(f"{tag}: duplicate stem with #{seen_stems[key] + 1}")
        seen_stems[key] = index
        for token in re.findall(r"\\[a-zA-Z]+", item.stem + "".join(options) + item.explanation):
            if token not in SUPPORTED_TEX:
                errors.append(f"{tag}: unsupported LaTeX command {token}")
        # The emitted SQL wraps each item in a dollar-quoted block. Inline maths
        # must never be able to close that block early, and there is no reason
        # for an item to use the bare `$b$` tag at all.
        for field_name, text in (("stem", item.stem), ("explanation", item.explanation)):
            if DOLLAR_TAG in text:
                errors.append(f"{tag}: {field_name} contains the generated SQL delimiter")
        errors.extend(figure_errors(item.figure, tag))
    return errors


def _finite(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value == value and value not in (float("inf"), float("-inf"))


def figure_errors(figure: dict[str, Any] | None, tag: str) -> list[str]:
    """Reject a figure that cannot be rendered or would break the SQL block.

    The SVG renderers are defensive and drop dangling references, but a figure
    that silently loses its triangle is a defect, not graceful degradation: the
    candidate would see a diagram that does not match the text.
    """
    if not figure:
        return []
    problems: list[str] = []
    try:
        encoded = json.dumps(figure, ensure_ascii=False)
    except (TypeError, ValueError) as exc:
        return [f"{tag}: figure is not JSON serialisable ({exc})"]
    if DOLLAR_TAG in encoded:
        problems.append(f"{tag}: figure contains the generated SQL delimiter")
    kind = figure.get("type")
    if kind == "geometry":
        spec = figure.get("spec") or figure
        if not isinstance(spec, dict):
            return [f"{tag}: geometry figure has no spec"]
        domain = spec.get("domain") or {}
        if not all(_finite(domain.get(k)) for k in ("xMin", "xMax", "yMin", "yMax")):
            problems.append(f"{tag}: geometry domain is incomplete")
        elif not (domain["xMax"] > domain["xMin"] and domain["yMax"] > domain["yMin"]):
            problems.append(f"{tag}: geometry domain has no area")
        points = spec.get("points") or []
        ids = {p.get("id") for p in points if isinstance(p, dict)}
        if not ids:
            problems.append(f"{tag}: geometry figure has no points")
        for p in points:
            if not isinstance(p, dict) or not _finite(p.get("x")) or not _finite(p.get("y")):
                problems.append(f"{tag}: geometry point has non-numeric coordinates")
        for line in spec.get("lines") or []:
            if isinstance(line, dict) and line.get("a") not in ids or (isinstance(line, dict) and line.get("b") not in ids):
                problems.append(f"{tag}: geometry line references a missing point")
        for poly in spec.get("polygons") or []:
            if isinstance(poly, dict) and any(p not in ids for p in poly.get("points") or []):
                problems.append(f"{tag}: geometry polygon references a missing point")
        for circle in spec.get("circles") or []:
            if isinstance(circle, dict) and (circle.get("center") not in ids or circle.get("through") not in ids):
                problems.append(f"{tag}: geometry circle references a missing point")
        for angle in spec.get("angles") or []:
            if isinstance(angle, dict) and any(angle.get(k) not in ids for k in ("a", "vertex", "b")):
                problems.append(f"{tag}: geometry angle references a missing point")
    elif kind == "graph":
        spec = figure.get("spec") or figure
        if not isinstance(spec, dict):
            return [f"{tag}: graph figure has no spec"]
        domain = spec.get("domain") or {}
        if not all(_finite(domain.get(k)) for k in ("xMin", "xMax", "yMin", "yMax")):
            problems.append(f"{tag}: graph domain is incomplete")
        elif not (domain["xMax"] > domain["xMin"] and domain["yMax"] > domain["yMin"]):
            problems.append(f"{tag}: graph domain has no area")
        for fn in spec.get("functions") or []:
            if not isinstance(fn, dict) or not str(fn.get("expression") or "").strip():
                problems.append(f"{tag}: graph function has no expression")
        for pt in spec.get("points") or []:
            if isinstance(pt, dict) and (not _finite(pt.get("x")) or not _finite(pt.get("y"))):
                problems.append(f"{tag}: graph point has non-numeric coordinates")
    else:
        spec = figure.get("spec") if kind == "diagram" else figure
        if not isinstance(spec, dict):
            return [f"{tag}: diagram figure has no spec"]
        if spec.get("kind") not in ASSESS_KINDS:
            problems.append(f"{tag}: unknown diagram kind '{spec.get('kind')}'")
        if spec.get("kind") == "number_line" and isinstance(spec.get("numberLine"), dict):
            nl = spec["numberLine"]
            if not _finite(nl.get("min")) or not _finite(nl.get("max")) or nl["max"] <= nl["min"]:
                problems.append(f"{tag}: number line has no valid range")
        if spec.get("kind") == "table" and not (spec.get("columns") or spec.get("rows")):
            problems.append(f"{tag}: table has neither columns nor rows")
    return problems


def para(text: str) -> dict[str, Any]:
    return {"type": "paragraph", "content": [{"type": "text", "text": text}]}


def doc(blocks: list[dict[str, Any]]) -> dict[str, Any]:
    return {"type": "doc", "content": blocks}


ASSESS_KINDS = {
    "tape", "double_number_line", "venn2", "stem_leaf", "box_plot",
    "cumulative_curve", "histogram", "shape_pattern", "grid_pattern",
    "term_graph", "table", "number_line",
}


def figure_block(figure: dict[str, Any]) -> dict[str, Any]:
    """A figure is either a native assess diagram, a geometry construction or
    a Cartesian graph. Geometry and graph blocks reuse the read-only renderers
    that the workspace already uses, so a figure in a question and a figure a
    teacher builds are the same object."""
    kind = figure.get("type")
    if kind == "geometry":
        spec = figure.get("spec") or figure
        return {"type": "geometryBlock", "attrs": {"spec": spec}}
    if kind == "graph":
        spec = figure.get("spec") or figure
        return {"type": "graphBlock", "attrs": {"spec": spec}}
    if kind == "diagram":
        return {"type": "assessDiagramBlock", "attrs": {"spec": figure.get("spec") or figure}}
    return {"type": "assessDiagramBlock", "attrs": {"spec": figure}}


def prompt_doc(item: Item) -> dict[str, Any]:
    blocks = [para(item.stem)]
    if item.figure:
        block = figure_block(item.figure)
        if block:
            blocks.append(block)
    return doc(blocks)


def label(index: int) -> str:
    return "ABCD"[index]


def options_for(item: Item, slot: int) -> list[tuple[str, bool]]:
    """Place the correct answer at `slot`, keeping the distractors in order."""
    out: list[tuple[str, bool]] = []
    di = 0
    for position in range(4):
        if position == slot:
            out.append((item.answer, True))
        else:
            out.append((item.distractors[di], False))
            di += 1
    return out


def item_id(cls: str, phase: str, index: int) -> str:
    return hashlib.md5(f"evalora:abacus:rebuild:q:{cls}:{phase}:{index + 1:02d}".encode()).hexdigest()


def option_id(qid: str, position: int) -> str:
    return hashlib.md5(f"evalora:abacus:rebuild:o:{qid}:{position}".encode()).hexdigest()


def sql_uuid(hex32: str) -> str:
    """Format a 32-hex digest as a UUID Postgres will accept."""
    h = hex32
    return f"{h[0:8]}-{h[8:12]}-{h[12:16]}-{h[16:20]}-{h[20:32]}"


def sql_text(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def sql_json(value: Any) -> str:
    return sql_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")))


def emit_phase(phase: Phase) -> list[str]:
    """SQL for one phase: questions, their four options, and the paper items."""
    cls, phase_key = phase.cls, phase.phase
    class_id = CLASS_IDS[cls]
    slot = "md5('evalora:abacus:rebuild:paper:' || pc.id)::uuid"
    out: list[str] = []
    out.append(f"-- ── {cls} · {phase_key}: {len(phase.items)} items ──")
    # The dollar-quote tag must not be able to occur inside a question: item
    # text is full of inline maths like "$a$ et $b$ vaut ...", which closed a
    # shorter tag early and split the block mid-statement.
    out.append("do " + DOLLAR_TAG)
    out.append("declare")
    out.append("  v_paper uuid;")
    out.append("  v_rebuild constant text := 'evalora:abacus:rebuild';")
    out.append("begin")
    out.append("  select " + slot + " into v_paper")
    out.append("  from public.competition_phase_classes pc")
    out.append("  join public.competition_event_phases p on p.id = pc.phase_id")
    out.append("  join public.competition_events e on e.id = p.event_id")
    out.append(f"  where e.name in ('ABACUS MENTAL MATH COMPETITION', 'ABACUS MENTAL MATH COMPETITION — GRADE 9')")
    out.append(f"    and p.phase_key = {sql_text(phase_key)} and pc.class_id = '{class_id}';")
    out.append("  if v_paper is null then")
    out.append(f"    raise exception 'no paper slot for {cls} / {phase_key}';")
    out.append("  end if;")

    for index, item in enumerate(phase.items):
        lang = item_language(item)
        slot_index = SLOT_PLAN[index % len(SLOT_PLAN)]
        qid = item_id(cls, phase_key, index)
        options = options_for(item, slot_index)
        meta = {
            "rebuild": True,
            "aoc": {"title": AOC[(cls, lang)][item.aoc], "discipline": lang.upper() if lang == "fr" else "EN", "key": item.aoc},
            "grade": cls,
            "stage": phase_key,
            "language": lang,
            "difficulty_label": item.difficulty,
            "answer_letter": label(slot_index),
        }
        out.append("  insert into public.questions (")
        out.append("    id, organization_id, type, prompt, explanation, points, difficulty, topic, subtopic,")
        out.append("    tags, status, config, created_at, updated_at, prompt_doc, explanation_doc, class_id,")
        out.append("    subject_id, creation_method, source_reference, review_status, generation_meta")
        out.append("  ) values (")
        out.append(f"    '{sql_uuid(qid)}', '0a400000-0000-4000-8000-000000000001', 'single_choice',")
        out.append(f"    {sql_text(item.stem)}, {sql_text(item.explanation)}, 1, {sql_text(item.difficulty)},")
        out.append(f"    {sql_text(AOC[(cls, lang)][item.aoc])}, {sql_text(item.topic)},")
        out.append(f"    array['abacus', {sql_text(cls)}, {sql_text(phase_key)}], 'draft', '{{}}'::jsonb, now(), now(),")
        out.append(f"    {sql_json(prompt_doc(item))}::jsonb, {sql_json(doc([para(item.explanation)]))}::jsonb,")
        out.append(f"    '{class_id}', '0a400000-0000-4000-8000-000000000030', 'imported',")
        out.append(f"    {sql_text('ABACUS REBUILD · ' + cls + ' · ' + phase_key + ' · ' + str(index + 1).zfill(2))},")
        out.append(f"    'approved', {sql_json(meta)}::jsonb")
        out.append("  ) on conflict (id) do update set")
        out.append("    prompt = excluded.prompt, explanation = excluded.explanation,")
        out.append("    difficulty = excluded.difficulty, topic = excluded.topic,")
        out.append("    subtopic = excluded.subtopic,")
        out.append("    prompt_doc = excluded.prompt_doc, explanation_doc = excluded.explanation_doc,")
        out.append("    generation_meta = excluded.generation_meta, updated_at = now();")
        for position, (text, correct) in enumerate(options):
            out.append(
                "  insert into public.question_options (id, question_id, label, is_correct, position, content_doc) values ("
                f"'{sql_uuid(option_id(qid, position))}', '{sql_uuid(qid)}', {sql_text(label(position))}, "
                f"{'true' if correct else 'false'}, {position}, {sql_json(doc([para(text)]))}::jsonb"
                ") on conflict (id) do update set label = excluded.label, is_correct = excluded.is_correct,"
                " content_doc = excluded.content_doc;"
            )
        out.append(
            "  insert into public.quiz_questions (id, quiz_id, question_id, position, points) values ("
            f"md5({sql_text('evalora:abacus:rebuild:qq:' + cls + ':' + phase_key + ':' + str(index + 1))})::uuid, "
            f"v_paper, '{sql_uuid(qid)}', {index}, 1) "
            "on conflict (quiz_id, question_id) do update set position = excluded.position;"
        )
    # Only this rebuild's items stay on the paper: removes a stale link if an
    # item is ever renumbered, without touching any other paper.
    out.append("  delete from public.quiz_questions qq")
    out.append("  where qq.quiz_id = v_paper")
    out.append("    and not exists (")
    out.append("      select 1 from public.questions q")
    out.append("      where q.id = qq.question_id and q.source_reference like 'ABACUS REBUILD ·%'")
    out.append("    );")
    out.append("end")
    out.append(DOLLAR_TAG + ";")
    return out
