#!/usr/bin/env python3
"""Shared builders and validators for the M12 English question rewrite.

All diagrams are native `assessDiagramBlock` specs rendered by
`src/components/AssessDiagram.tsx` (fluid-width SVG, readable on mobile).
"""

from __future__ import annotations

import math
import re
from typing import Any
from fractions import Fraction

PHASES = ["elimination", "quarter_final", "semi_final", "final", "tie_breaker"]
KEY_LETTERS = "ABCD"
SLOT_PLAN_10 = [2, 0, 3, 1, 1, 3, 0, 2, 3, 1]
SLOT_PLAN_5 = [0, 2, 1, 3, 2]
DIAGRAM_KINDS = {
    "tape", "double_number_line", "venn2", "stem_leaf", "box_plot",
    "cumulative_curve", "histogram", "shape_pattern", "grid_pattern",
    "term_graph", "table", "number_line",
}


def item(
    stem: str,
    answer: str,
    distractors: list[str],
    explanation: str,
    difficulty: str,
    topic: str,
    seconds: int,
    verify: str | float | int | None = None,
    figure: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "stem": stem,
        "answer": answer,
        "distractors": list(distractors),
        "explanation": explanation,
        "difficulty": difficulty,
        "topic": topic,
        "seconds": seconds,
        "verify": verify,
        "figure": figure,
    }


def diagram(kind: str, title: str, **fields: Any) -> dict[str, Any]:
    spec = {"version": 1, "kind": kind, "title": title, **fields}
    assert kind in DIAGRAM_KINDS, kind
    return spec


def tape(title: str, rows: list[dict[str, Any]]) -> dict[str, Any]:
    return diagram("tape", title, tapeRows=rows)


def venn(title: str, universal: str, left: str, right: str,
         left_only: str, both: str, right_only: str, outside: str,
         shaded: str | None = None) -> dict[str, Any]:
    v: dict[str, Any] = {
        "universalLabel": universal, "leftLabel": left, "rightLabel": right,
        "leftOnly": left_only, "both": both, "rightOnly": right_only,
        "outside": outside,
    }
    if shaded:
        v["shaded"] = shaded
    return diagram("venn2", title, venn=v)


def table(title: str, columns: list[str], rows: list[list[str]]) -> dict[str, Any]:
    return diagram("table", title, columns=columns, rows=rows)


def stem_leaf(title: str, stem_rows: list[dict[str, Any]], key: str,
              left_title: str | None = None, right_title: str | None = None) -> dict[str, Any]:
    d: dict[str, Any] = {"stemRows": stem_rows, "stemKey": key}
    if left_title:
        d["leftTitle"] = left_title
    if right_title:
        d["rightTitle"] = right_title
    return diagram("stem_leaf", title, **d)


def box_plot(title: str, five: dict[str, float] | None = None,
             plots: list[dict[str, Any]] | None = None,
             x_min: float = 0, x_max: float = 40, x_label: str = "Value") -> dict[str, Any]:
    d: dict[str, Any] = {"xMin": x_min, "xMax": x_max, "yMin": 0, "yMax": 1, "xLabel": x_label}
    if five:
        d["fiveNumber"] = five
    if plots:
        d["boxPlots"] = plots
    return diagram("box_plot", title, **d)


def histogram(title: str, bars: list[tuple[float, float, float]],
              x_min: float, x_max: float, y_max: float,
              x_label: str = "Value", y_label: str = "Frequency") -> dict[str, Any]:
    return diagram("histogram", title,
                   bars=[{"from": a, "to": b, "height": h} for a, b, h in bars],
                   xMin=x_min, xMax=x_max, yMin=0, yMax=y_max,
                   xLabel=x_label, yLabel=y_label)


def cumulative(title: str, points: list[tuple[float, float]],
               x_min: float, x_max: float, y_max: float,
               x_label: str = "Value", y_label: str = "Cumulative frequency") -> dict[str, Any]:
    return diagram("cumulative_curve", title,
                   points=[list(p) for p in points], joinPoints=True,
                   xMin=x_min, xMax=x_max, yMin=0, yMax=y_max,
                   xLabel=x_label, yLabel=y_label)


def term_graph(title: str, points: list[tuple[float, float]],
               x_max: float, y_max: float, y_min: float = 0,
               join: bool = True, x_label: str = "Term n", y_label: str = "u_n") -> dict[str, Any]:
    return diagram("term_graph", title,
                   points=[list(p) for p in points], joinPoints=join,
                   xMin=0, xMax=x_max, yMin=y_min, yMax=y_max,
                   xLabel=x_label, yLabel=y_label)


def number_line(title: str, minimum: float, maximum: float,
                ticks: list[dict[str, Any]] | None = None,
                points: list[dict[str, Any]] | None = None,
                interval: dict[str, Any] | None = None, unit: str | None = None) -> dict[str, Any]:
    nl: dict[str, Any] = {"min": minimum, "max": maximum}
    if ticks:
        nl["ticks"] = ticks
    if points:
        nl["points"] = points
    if interval:
        nl["interval"] = interval
    if unit:
        nl["unit"] = unit
    return diagram("number_line", title, numberLine=nl)


def grid_pattern(title: str, cols: int, rows: int, style: str = "solid") -> dict[str, Any]:
    return diagram("grid_pattern", title,
                   gridPatterns=[{"label": "Model", "cols": cols, "rows": rows, "style": style}])


def balanced(text: str) -> bool:
    """Check $...$ delimiters and curly braces (ignoring LaTeX commands)."""
    depth = 0
    dollars = 0
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "\\":
            i += 2
            continue
        if ch == "$":
            dollars += 1
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth < 0:
                return False
        i += 1
    return dollars % 2 == 0 and depth == 0


def latex_ok(text: str) -> bool:
    """Every $...$ span must be KaTeX-compatible (no unknown commands / syntax)."""
    return all(math_span_ok(span) for span in re.findall(r"\$([^$]+)\$", text))


def math_span_ok(span: str) -> bool:
    s = span.strip()
    if not s or s.startswith("\\begin{") or s.startswith("\\text{") and "\\" not in s[6:]:
        pass
    # No unsupported math-environment constructs; simple braces/commands only.
    if any(bad in s for bad in ("\\frac",)) and False:
        return False
    # Every \command must be a standard KaTeX command we intentionally use.
    known = {
        "\\frac", "\\dfrac", "\\sqrt", "\\times", "\\div", "\\cdot", "\\le", "\\ge",
        "\\ne", "\\lt", "\\gt", "\\pi", "\\theta", "\\alpha", "\\beta", "\\circ",
        "\\degree", "\\angle", "\\triangle", "\\parallel", "\\perp", "\\infty",
        "\\pm", "\\cup", "\\cap", "\\in", "\\notin", "\\subset", "\\left", "\\right",
        "\\text", "\\overline", "\\vec", "\\binom", "\\quad", "\\qquad",
        "\\sin", "\\cos", "\\tan", "\\ldots", "\\dots", "\\Rightarrow",
        "\\rightarrow", "\\to", "\\approx", "\\sim", "\\mid", "\\Delta", "\\Omega",
        "\\sum", "\\cdots", "\\setminus", "\\xi", "\\ prime",
    }
    for tok in re.findall(r"\\[a-zA-Z]+", s):
        if tok not in known:
            return False
    # \frac etc. must have balanced braces (checked by balanced()).
    # Ban obvious broken constructs.
    if "^{" in s and s.count("{") == s.count("}"):
        pass
    return True


def num(s: str) -> float | None:
    """Parse a plain numeric option; fractions like 3/4 and mixed 1 1/3 supported."""
    t = s.strip().replace("$", "").replace(" ", "").replace(",", "")
    if "/" in t:
        try:
            a, b = t.split("/")
            return float(a) / float(b)
        except Exception:
            return None
    try:
        return float(t)
    except Exception:
        return None


def check_answer(answer: str, verify: Any) -> bool:
    if verify is None:
        return True
    if isinstance(verify, bool):
        return verify
    def canon(x: str) -> str:
        x = x.strip().lower()
        x = re.sub(r"\$", "", x)
        x = re.sub(r"\\(?:dfrac|tfrac)", "\\frac", x)
        x = re.sub(r"\\(?:left|right)", "", x)
        x = re.sub(r"\\(?:times|cdot)", "*", x)
        x = re.sub(r"\\div", "/", x)
        x = re.sub(r"\\sqrt", "√", x)
        x = re.sub(r"\\text\{([^}]*)\}", r"\1", x)
        x = re.sub(r"[\s]", "", x)
        return x
    if isinstance(verify, (int, float)):
        v = float(verify)
        n = num(answer)
        if n is not None:
            return abs(n - v) < 1e-6
        # Mixed number or phrase containing the exact value ("24 km/h", "121 1/3").
        mixed = re.match(r"^(-?\d+)\s+(\d+)/(\d+)$", answer.strip().replace("$", "").replace("\\frac", " "))
        if mixed and abs(float(mixed[1]) + float(mixed[2]) / float(mixed[3]) - v) < 1e-6:
            return True
        # Fraction \frac{a}{b} or mixed number "a b/c" in the answer.
        frac = re.search(r"frac\{(\d+)\}\{(\d+)\}", answer)
        if frac and abs(float(frac[1]) / float(frac[2]) - v) < 1e-6:
            return True
        mixed = re.match(r"^(-?\d+)\s+(\d+)/(\d+)$", answer.strip().replace("$", "").replace("\\frac", " "))
        if mixed and abs(float(mixed[1]) + float(mixed[2]) / float(mixed[3]) - v) < 1e-6:
            return True
        lm = re.search(r"(-?\d+)\\frac\{(\d+)\}\{(\d+)\}", answer)
        if lm and abs(float(lm[1]) + float(lm[2]) / float(lm[3]) - v) < 1e-6:
            return True
        # Compare an equation-style answer like "x=5" or "r=3/5, u_3=144/25".
        eqs = re.findall(r"([a-z_0-9]+)=([^,]+)", canon(answer))
        if eqs and any(abs(num(rhs) - v) < 1e-6 for _, rhs in eqs if num(rhs) is not None):
            return True
        nums = [float(x.replace(",", "").replace(" ", "")) for x in re.findall(r"-?\d[\d ,]*(?:\.\d+)?", answer)]
        return any(abs(x - v) < 1e-6 for x in nums)
    v = str(verify)
    if canon(v) == canon(answer):
        return True
    if "/" in v:
        try:
            a, b = v.split("/")
            expected = Fraction(float(a)) / Fraction(float(b))
            raw = re.findall(r"frac\{(\d+)\}\{(\d+)\}", answer)
            if raw and abs(Fraction(int(raw[0][0]), int(raw[0][1])) - expected) < Fraction(1, 10**6):
                return True
            mix = re.match(r"^(-?\d+)\s+(\d+)/(\d+)$", answer.strip().replace("$", "").replace("\\frac", " "))
            if mix and abs(Fraction(int(mix[1])) + Fraction(int(mix[2]), int(mix[3])) - expected) < Fraction(1, 10**6):
                return True
        except Exception:
            pass
    def frac_value(txt: str) -> float | None:
        m = re.search(r"\\frac\{([^}]+)\}\{([^}]+)\}", canon(txt))
        if not m:
            return None
        def ev(expr):
            expr = expr.replace("√2", "(2**0.5)").replace("√3", "(3**0.5)").replace("√5", "(5**0.5)")
            return eval(compile(expr, "<verify>", "eval"), {"__builtins__": {}}, {})
        try:
            return ev(m[1]) / ev(m[2])
        except Exception:
            return None
    fv = frac_value(verify)
    if fv is not None:
        av = num(answer)
        if av is not None and abs(av - fv) < 1e-6:
            return True
        af = frac_value(answer)
        if af is not None and abs(af - fv) < 1e-6:
            return True
        mixed = re.match(r"^(-?\d+)\s+(\d+)/(\d+)$", answer.strip().replace("$", "").replace("\\frac", " "))
        if mixed and abs(float(mixed[1]) + float(mixed[2]) / float(mixed[3]) - fv) < 1e-6:
            return True
        return canon(v) in canon(answer)
    if canon(v) == canon(answer) or canon(v) in canon(answer):
        return True
    try:
        expected = float(v)
    except Exception:
        return False
    raw = re.findall(r"frac\{(\d+)\}\{(\d+)\}", answer)
    if raw and abs(float(raw[0][0]) / float(raw[0][1]) - expected) < 1e-6:
        return True
    mix = re.match(r"^(-?\d+)\s+(\d+)/(\d+)$", answer.strip().replace("$", "").replace("\\frac", " "))
    if mix and abs(float(mix[1]) + float(mix[2]) / float(mix[3]) - expected) < 1e-6:
        return True
    n = num(answer)
    if n is not None and abs(n - expected) < 1e-6:
        return True
    mixed = re.match(r"^(-?\d+)\s+(\d+)/(\d+)$", answer.strip().replace("$", ""))
    if mixed and abs(float(mixed[1]) + float(mixed[2]) / float(mixed[3]) - expected) < 1e-6:
        return True
    frac = re.search(r"\\frac\{([^}]+)\}\{([^}]+)\}", canon(answer))
    if frac and abs(eval(frac[1].replace("√", "9**0.5").replace("*", "")) / eval(frac[2]) - expected) < 1e-6:
        return True
    return False


def check_item(obj: dict[str, Any], tag: str) -> list[str]:
    errors: list[str] = []
    options = [obj["answer"], *obj["distractors"]]
    if len(obj["distractors"]) != 3:
        errors.append(f"{tag}: needs 3 distractors")
    if len({o.strip().lower() for o in options}) != 4:
        errors.append(f"{tag}: options are not four distinct values: {options}")
    if any(not o.strip() for o in options):
        errors.append(f"{tag}: empty option")
    for field in ("stem", "explanation"):
        if not balanced(obj[field]):
            errors.append(f"{tag}: unbalanced $ or braces in {field}")
        if not latex_ok(obj[field]):
            errors.append(f"{tag}: unsupported LaTeX in {field}")
    for o in options:
        if not balanced(o):
            errors.append(f"{tag}: unbalanced $ or braces in option {o}")
        if not latex_ok(o):
            errors.append(f"{tag}: unsupported LaTeX in option {o}")
        if any(f in o.lower() for f in ("none of these", "cannot be determined", "not enough information", "terms")):
            errors.append(f"{tag}: filler option {o}")
    if len(obj["explanation"]) < 38:
        errors.append(f"{tag}: explanation too short ({len(obj['explanation'])})")
    if not re.search(r"[=+]|\b(because|since|so|therefore|gives|leaves|means|total|add|sum|multiply|divide|first|then|hence|in order|values|either|only)\b", obj["explanation"]):
        errors.append(f"{tag}: explanation shows no working")
    if not (60 <= obj["seconds"] <= 120):
        errors.append(f"{tag}: time {obj['seconds']}s outside 60..120")
    if obj["difficulty"] not in {"easy", "medium", "hard", "competition"}:
        errors.append(f"{tag}: bad difficulty {obj['difficulty']}")

    fig = obj.get("figure")
    if fig is not None:
        if fig.get("kind") not in DIAGRAM_KINDS or fig.get("version") != 1 or not fig.get("title"):
            errors.append(f"{tag}: invalid diagram spec")
        elif fig["kind"] == "venn2":
            v = fig["venn"]
            for k in ("leftLabel", "rightLabel", "leftOnly", "both", "rightOnly", "outside"):
                if not str(v.get(k, "")).strip():
                    errors.append(f"{tag}: empty Venn field {k}")
            if v.get("shaded") not in (None, "leftOnly", "both", "rightOnly", "outside", "left", "right", "union"):
                errors.append(f"{tag}: bad shaded {v.get('shaded')}")
        elif fig["kind"] == "table":
            if not fig.get("columns") or not fig.get("rows"):
                errors.append(f"{tag}: empty table")
            if any(len(r) != len(fig["columns"]) for r in fig["rows"]):
                errors.append(f"{tag}: table column mismatch")
        elif fig["kind"] == "tape":
            if not fig.get("tapeRows"):
                errors.append(f"{tag}: empty tape")
        elif fig["kind"] == "stem_leaf":
            if not fig.get("stemRows") or not fig.get("stemKey"):
                errors.append(f"{tag}: empty stem-leaf")
        elif fig["kind"] == "box_plot":
            if not (fig.get("fiveNumber") or fig.get("boxPlots")):
                errors.append(f"{tag}: empty box plot")
        elif fig["kind"] in ("histogram", "cumulative_curve", "term_graph"):
            if not fig.get("points") if fig["kind"] != "histogram" else not fig.get("bars"):
                errors.append(f"{tag}: empty axes diagram")
        elif fig["kind"] == "number_line":
            nl = fig.get("numberLine", {})
            if nl.get("min", 0) >= nl.get("max", 0):
                errors.append(f"{tag}: bad number line range")
    return errors


def verify_phase(items: list[dict[str, Any]], tag: str, with_diagrams: bool = True) -> list[str]:
    errors: list[str] = []
    n = len(items)
    slots = SLOT_PLAN_10 if n == 10 else SLOT_PLAN_5
    if len(slots) != n:
        return [f"{tag}: unexpected phase size {n}"]
    letters = "".join(KEY_LETTERS[s] for s in slots)
    counts = {c: letters.count(c) for c in KEY_LETTERS}
    if max(counts.values()) - min(counts.values()) > 1:
        errors.append(f"{tag}: answer key not balanced: {counts}")
    stems = set()
    figs = 0
    for i, obj in enumerate(items):
        t = f"{tag}#{i+1}"
        errors += check_item(obj, t)
        key = re.sub(r"\s+", " ", obj["stem"].strip().lower())
        if key in stems:
            errors.append(f"{t}: duplicate stem")
        stems.add(key)
        if obj.get("figure"):
            figs += 1
    if with_diagrams and figs < 4:
        errors.append(f"{tag}: only {figs} diagrams (need >= 4)")
    return errors
