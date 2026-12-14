"""Diagrams and item fixes layered on top of the Grade 10 bank.

The stems, options and explanations live in ``grade10_base.py``. This module
adds the visual layer by position in the arranged paper, so the published order,
the EN/FR alternation and the answer-key plan are untouched. A handful of
defective items are replaced in place (same position, difficulty and language).
"""

from __future__ import annotations

import math
from typing import Any

import schema
from schema import Phase

INK = "#0a5c36"
GOLD = "#b45309"
RED = "#b91c1c"
BLUE = "#1d4ed8"
GREY = "#4b5a52"


# ── builders ────────────────────────────────────────────────────────────────

def _graph_domain(xmin: float, xmax: float, ymin: float, ymax: float,
                  step: float | None = None) -> dict[str, Any]:
    return {"xMin": xmin, "xMax": xmax, "yMin": ymin, "yMax": ymax, "gridStep": step,
            "showGrid": True, "showAxes": True, "showCoordinates": False,
            "showLegend": True, "showIntersections": False, "equalScale": False}


def _geometry_domain(xmin: float, xmax: float, ymin: float, ymax: float) -> dict[str, Any]:
    return {"xMin": xmin, "xMax": xmax, "yMin": ymin, "yMax": ymax, "gridStep": None,
            "showGrid": False, "showAxes": False, "snap": False}


def geom(title: str, points: list[tuple], lines: list[tuple] = (),
         polygons: list[tuple] = (), circles: list[tuple] = (),
         angles: list[tuple] = (), annotations: list[tuple] = (),
         domain: dict[str, Any] | None = None) -> dict[str, Any]:
    """Read-only geometry. Points (id, x, y, label); lines (id, from, to, label,
    style); polygons (id, [point ids], label); circles (id, centre, through,
    label); angles (id, a, vertex, b, label); annotations
    (id, x, y, text, colour)."""
    dom = domain or _geometry_domain(0, 10, 0, 10)
    return {"type": "geometry", "spec": {
        "version": 1, "title": title, "domain": dom,
        "points": [{"id": i, "x": x, "y": y, "kind": "free", "dependsOn": [],
                    "label": label, "color": INK, "showLabel": bool(label)}
                   for (i, x, y, label) in points],
        "lines": [{"id": i, "kind": "segment", "a": a, "b": b, "relation": None,
                   "color": GOLD if style == "dashed" else INK, "style": style,
                   "width": 1.6 if style == "dashed" else 2.2, "label": label,
                   "showMeasurement": False}
                  for (i, a, b, label, style) in lines],
        "circles": [{"id": i, "center": c, "through": t, "color": BLUE,
                     "style": "solid", "width": 1.8, "label": label,
                     "showMeasurement": False}
                    for (i, c, t, label) in circles],
        "polygons": [{"id": i, "points": ids, "color": INK, "fill": "#dcebe1",
                      "style": "solid", "width": 2.2, "label": label,
                      "showMeasurement": False}
                     for (i, ids, label) in polygons],
        "angles": [{"id": i, "a": a, "vertex": v, "b": b, "color": RED,
                    "label": label, "showMeasurement": False}
                   for (i, a, v, b, label) in angles],
        "annotations": [{"id": i, "x": x, "y": y, "text": text, "color": colour}
                        for (i, x, y, text, colour) in annotations],
    }}


def graph(title: str, functions: list[tuple], points: list[tuple] = (),
          segments: list[tuple] = (), annotations: list[tuple] = (),
          domain: dict[str, Any] | None = None) -> dict[str, Any]:
    """Read-only Cartesian graph. Functions (id, expression, label, colour, style,
    width); points (id, x, y, label, colour, open); segments
    (id, x1, y1, x2, y2, label, colour, style); annotations
    (id, x, y, text, colour)."""
    dom = domain or _graph_domain(0, 10, 0, 10, 1)
    return {"type": "graph", "spec": {
        "version": 1, "title": title, "domain": dom,
        "functions": [{"id": i, "expression": e, "color": c, "style": s, "width": w,
                       "label": label, "from": None, "to": None, "visible": True}
                      for (i, e, label, c, s, w) in functions],
        "points": [{"id": i, "x": x, "y": y, "label": label, "color": c,
                    "showCoordinates": False, "open": open, "visible": True}
                   for (i, x, y, label, c, open) in points],
        "segments": [{"id": i, "x1": x1, "y1": y1, "x2": x2, "y2": y2, "color": c,
                      "style": s, "width": 1.4, "label": label, "visible": True}
                     for (i, x1, y1, x2, y2, label, c, s) in segments],
        "annotations": [{"id": i, "x": x, "y": y, "text": text, "color": c}
                        for (i, x, y, text, c) in annotations],
        "strokes": [], "regions": [],
    }}


def number_line(title: str, min_v: float, max_v: float,
                ticks: list[tuple] | None = None,
                interval: tuple | None = None,
                points: list[tuple] | None = None,
                unit: str = "") -> dict[str, Any]:
    line: dict[str, Any] = {"min": min_v, "max": max_v}
    if unit:
        line["unit"] = unit
    if ticks is None:
        step = 1 if (max_v - min_v) <= 12 else 2
        count = int((max_v - min_v) / step)
        ticks = [(round(min_v + step * k, 3), None) for k in range(count + 1)]
    if ticks:
        line["ticks"] = [{"at": at, "label": label or str(at)} for at, label in ticks]
    if interval is not None:
        from_v, to_v, from_closed, to_closed = interval
        line["interval"] = {"from": from_v, "to": to_v,
                            "fromClosed": from_closed, "toClosed": to_closed,
                            "fromLabel": str(from_v), "toLabel": str(to_v)}
    if points:
        line["points"] = [{"at": at, "label": label, "open": open}
                          for (at, label, open) in points]
    return {"kind": "number_line", "version": 1, "title": title, "numberLine": line}


def table(title: str, columns: list[str], rows: list[list[str]]) -> dict[str, Any]:
    return {"kind": "table", "version": 1, "title": title,
            "columns": columns, "rows": rows}


def venn(title: str, left: str, right: str, left_only: str, both: str,
         right_only: str, outside: str = "", shaded: str | None = None) -> dict[str, Any]:
    spec: dict[str, Any] = {"kind": "venn2", "version": 1, "title": title,
        "venn": {"leftLabel": left, "rightLabel": right, "leftOnly": left_only,
                 "both": both, "rightOnly": right_only, "outside": outside}}
    if shaded:
        spec["venn"]["shaded"] = shaded
    return spec


def tape(title: str, rows: list[tuple]) -> dict[str, Any]:
    return {"kind": "tape", "version": 1, "title": title,
            "tapeRows": [{"label": label,
                          "segments": [{"label": seg, "span": span, "shade": shade}
                                       for (seg, span, shade) in segments]}
                         for (label, segments) in rows]}


def term_graph(title: str, points: list[tuple], xmin: float, xmax: float,
               ymin: float, ymax: float, x_label: str = "n",
               y_label: str = "u_n", join: bool = True) -> dict[str, Any]:
    return {"kind": "term_graph", "version": 1, "title": title,
            "xMin": xmin, "xMax": xmax, "yMin": ymin, "yMax": ymax,
            "xLabel": x_label, "yLabel": y_label, "points": points, "joinPoints": join}


def shape_pattern(title: str, patterns: list[tuple]) -> dict[str, Any]:
    return {"kind": "shape_pattern", "version": 1, "title": title,
            "patterns": [{"label": label, "squares": squares, "dots": dots}
                         for (label, squares, dots) in patterns]}


def _ring(cx: float, cy: float, radius: float, sides: int) -> list[tuple]:
    return [(f"P{k + 1}",
             round(cx + radius * math.cos(math.radians(22.5 + 360 * k / sides)), 3),
             round(cy + radius * math.sin(math.radians(22.5 + 360 * k / sides)), 3), "")
            for k in range(sides)]


# ── figures, by position in the arranged paper ──────────────────────────────

FIGURES: dict[str, dict[int, dict[str, Any]]] = {}


def _put(phase: str, index: int, figure: dict[str, Any]) -> None:
    FIGURES.setdefault(phase, {})[index] = figure


# ── elimination ─────────────────────────────────────────────────────────────

_put("elimination", 0, term_graph("An arithmetic sequence", [(1, 7), (2, 11), (3, 15), (4, 19)],
                                 0, 12, 0, 48))
_put("elimination", 2, graph("Linear growth", [("f", "100+20x", "Value", INK, "solid", 2.6)],
    [("p0", 0, 100, "start: 100", INK, False)],
    domain=_graph_domain(0, 4.5, 0, 230, 20)))
_put("elimination", 3, number_line("Droite graduée", -3, 6,
    ticks=[(v, str(v)) for v in range(-3, 7)],
    points=[(-2, "-2", False), (5, "5", False)]))
_put("elimination", 4, tape("Bag contents", [
    ("Bag", [("Red: 4", 4, False), ("Blue: 6", 6, False)]),
]))
_put("elimination", 5, number_line("Valeur absolue = distance à zéro", -8, 4,
    ticks=[(v, str(v)) for v in range(-8, 5)],
    points=[(-7, "-7", False), (3, "3", False)], unit="unités"))
_put("elimination", 6, term_graph("Geometric sequence", [(1, 3), (2, 6), (3, 12), (4, 24)],
                                 0, 5, 0, 32))
_put("elimination", 9, geom("Théorème de Thalès", [
    ("A", 0, 0, "A"), ("B", 10, 0, "B"), ("C", 0, 10, "C"),
    ("M", 4, 0, "M"), ("N", 0, 4, "N"),
], lines=[("ab", "A", "B", "", "solid"), ("ac", "A", "C", "", "solid"),
          ("am", "A", "M", "", "solid"), ("an", "A", "N", "", "solid"),
          ("mn", "M", "N", "", "solid"), ("bc", "B", "C", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 6, 5, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 11, 0, 11)))
_put("elimination", 10, table("Weather tomorrow", ["Outcome", "Probability"],
    [["Rain", "0.35"], ["No rain", "?"]]))
_put("elimination", 12, term_graph("Sequence terms", [(1, 5), (2, 15), (3, 45)], 0, 4, 0, 150))
_put("elimination", 14, term_graph("Arithmetic sequence", [(2, 9), (5, 21)], 0, 9, 0, 40))
_put("elimination", 15, graph("Population doubling every hour", [("f", "200*2^x", "Population", INK, "solid", 2.4)],
    [("p0", 0, 200, "200", INK, False), ("p1", 1, 400, "400", INK, False),
     ("p2", 2, 800, "800", INK, False)],
    domain=_graph_domain(0, 2.6, 0, 1000, 200)))
_put("elimination", 18, number_line("Distance entre -5 et 9", -6, 10,
    ticks=[(v, str(v)) for v in range(-6, 11)],
    points=[(-5, "-5", False), (9, "9", False)], unit="unités"))
_put("elimination", 17, table("Two coins", ["Coin 1", "Coin 2"],
    [["Heads", "Heads"], ["Heads", "Tails"], ["Tails", "Heads"], ["Tails", "Tails"]]))
_put("elimination", 19, table("Recursive sequence", ["n", "u_n"],
    [["1", "2"], ["2", "5"], ["3", "?"]]))


# ── quarter-final ──────────────────────────────────────────────────────────


_put("quarter_final", 1, term_graph("Arithmetic sequence", [(1, 3), (2, 7), (3, 11), (4, 15)],
                                  0, 6, 0, 20))

_put("quarter_final", 3, graph("Linear growth versus exponential growth", [
    ("a", "100+50x", "Option A", INK, "solid", 2.4),
    ("b", "10*2^x", "Option B", GOLD, "dashed", 2.2)],
    points=[("pa", 0, 100, "A day 1 = 100", INK, False), ("pb", 0, 10, "B day 1 = 10", GOLD, False)],
    domain=_graph_domain(0, 3.4, 0, 750, 100)))
_put("quarter_final", 4, table("Nombre et écriture décimale", ["Nombre", "Écriture décimale"],
    [["$\\frac{3}{7}$", "$0{,}\\overline{428571}$"], ["$\\frac{1}{2}$", "$0{,}5$"]]))
_put("quarter_final", 5, table("Class composition", ["Group", "Number"],
    [["Boys", "10"], ["Girls", "15"], ["Total", "25"]]))
_put("quarter_final", 6, geom("Thalès avec un rapport décimal", [
    ("A", 0, 0, "A"), ("B", 7.5, 0, "B"), ("C", 0, 10, "C"),
    ("M", 3, 0, "M"), ("N", 0, 4, "N"),
], lines=[("ab", "A", "B", "AB = 7,5 cm", "solid"), ("ac", "A", "C", "AC = 10 cm", "solid"),
          ("am", "A", "M", "AM = 3 cm", "solid"), ("an", "A", "N", "AN = ?", "solid"),
          ("mn", "M", "N", "", "solid"), ("bc", "B", "C", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 5, 3.5, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 8.5, 0, 11)))
_put("quarter_final", 9, term_graph("Mean of two terms", [(3, 11), (7, 27)], 0, 8, 0, 32))
_put("quarter_final", 12, geom("Configuration de Thalès", [
    ("A", 0, 0, "A"), ("B", 9, 0, "B"), ("C", 0, 12, "C"),
    ("M", 3, 0, "M"), ("N", 0, 4, "N"),
], lines=[("ab", "A", "B", "AB = 9 cm", "solid"), ("ac", "A", "C", "AC = 12 cm", "solid"),
          ("am", "A", "M", "AM = 3 cm", "solid"), ("an", "A", "N", "AN = ?", "solid"),
          ("mn", "M", "N", "", "solid"), ("bc", "B", "C", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 5, 5, "(MN) ∥ (BC)", GOLD)],
    domain=_geometry_domain(0, 10, 0, 13)))
_put("quarter_final", 13, term_graph("Arithmetic sequence", [(3, 10), (7, 26)], 0, 9, 0, 35))
_put("quarter_final", 14, geom("Milieux de deux côtés", [
    ("A", 0, 0, "A"), ("B", 12, 0, "B"), ("C", 0, 12, "C"),
    ("M", 6, 0, "M"), ("N", 0, 6, "N"),
], lines=[("ab", "A", "B", "", "solid"), ("ac", "A", "C", "", "solid"),
          ("am", "A", "M", "", "solid"), ("an", "A", "N", "", "solid"),
          ("mn", "M", "N", "", "solid"), ("bc", "B", "C", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 6, 5, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 13, 0, 13)))
_put("quarter_final", 17, table("Bag contents", ["Colour", "Number"],
    [["Red", "3"], ["Green", "5"], ["Total", "8"]]))
_put("quarter_final", 18, term_graph("Arithmetic sequence", [(1, 2), (2, 5), (3, 8), (4, 11)], 0, 5, 0, 14))


# ── semi-final ─────────────────────────────────────────────────────────────

_put("semi_final", 0, term_graph("Geometric sequence", [(1, 4), (2, 2), (3, 1), (4, 0.5)],
                                  0, 7, 0, 5))

_put("semi_final", 4, table("Investment value", ["Years", "Value (F)"],
    [["0", "800"], ["5", "1 600"], ["10", "3 200"], ["15", "6 400"], ["20", "?"]]))
_put("semi_final", 5, geom("Triangle réduit par moitié", [
    ("A", 0, 0, "A"), ("B", 12, 0, "B"), ("C", 1.875, 14.882, "C"),
    ("M", 6, 0, "M"), ("N", 0.938, 7.441, "N"),
], lines=[("ab", "A", "B", "AB = 12 cm", "solid"), ("ac", "A", "C", "AC = 15 cm", "solid"),
          ("bc", "B", "C", "BC = 18 cm", "solid"), ("mn", "M", "N", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 6.2, 6.4, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 13, 0, 16)))
_put("semi_final", 6, venn("Spanish and French", "Spanish", "French", "35 %", "25 %", "20 %", "",
                            shaded="both"))
_put("semi_final", 8, shape_pattern("Matchstick figures", [
    ("Figure 1", 1, 4), ("Figure 2", 2, 7), ("Figure 3", 3, 10),
]))

_put("semi_final", 12, graph("Annual growth of 10% (index: 100 = 1 000 F)", [("f", "10*1.1^x", "Value (index)", INK, "solid", 2.4)],
    [("p0", 0, 10, "start: 1 000 F", INK, False)],
    annotations=[("a", 0.6, 10.4, "1 year", GREY)],
    domain=_graph_domain(0, 2.2, 0, 12, 1)))
_put("semi_final", 13, number_line("Ordre de grandeur de trois nombres", 3.05, 3.25,
    ticks=[(3.05, "3,05"), (3.10, "3,10"), (3.15, "3,15"), (3.20, "3,20"), (3.25, "3,25")]))
_put("semi_final", 14, term_graph("Geometric sequence", [(2, 12), (5, 324)], 0, 6, 0, 360))
_put("semi_final", 17, venn("Glasses and left-handedness", "Glasses", "Left-handed", "15", "10", "2", "13",
                            shaded="left"))

_put("semi_final", 19, term_graph("Arithmetic sequence", [(5, 23)], 0, 6, 0, 30, join=False))
_put("semi_final", 18, graph("Puissances de 2 autour de 1 000", [("f", "2^x", "2 puissance n", INK, "solid", 2.2)],
    [("p9", 9, 512, "u9 = 512", INK, False)],
    annotations=[("a", 9.62, 940, "1 000", GREY)],
    domain={"xMin": 7, "xMax": 9.7, "yMin": 0, "yMax": 1000, "gridStep": 50}))


# ── final ───────────────────────────────────────────────────────────────────

_put("final", 1, term_graph("Geometric sequence", [(2, 6), (5, 162)], 0, 6, 0, 180, join=False))
_put("final", 0, geom("Thalès croisé", [
    ("A", 0, 0, "A"), ("B", 5, 0, "B"), ("D", 8, 0, "D"),
    ("C", 0, 7.5, "C"), ("E", 0, 12, "E"),
], lines=[("ab", "A", "B", "AB = 5 cm", "solid"), ("ad", "A", "D", "AD = 8 cm", "solid"),
          ("ac", "A", "C", "AC = 7,5 cm", "solid"), ("ae", "A", "E", "", "solid"),
          ("bc", "B", "C", "", "dashed"), ("de", "D", "E", "", "dashed")],
    annotations=[("p", 6.4, 1.6, "(BC) ∥ (DE)", GOLD)],
    domain=_geometry_domain(-1, 9, -1, 13)))
_put("final", 3, table("Box contents", ["Colour", "Number"],
    [["White", "4"], ["Black", "6"], ["Total", "10"]]))
_put("final", 5, graph("Quantity halving every 6 hours", [("f", "800*0.5^(x/6)", "Quantity", INK, "solid", 2.4)],
    [("p0", 0, 800, "800", INK, False), ("p6", 6, 400, "400", INK, False),
     ("p12", 12, 200, "200", INK, False)],
    annotations=[("a", 3, 560, "6 h", GREY)],
    domain=_graph_domain(0, 15, 0, 900, 100)))
_put("final", 7, term_graph("Geometric sum", [(1, 3), (2, 6), (3, 12), (4, 24), (5, 48)],
                            0, 6, 0, 55))
_put("final", 6, number_line("Position de √2", 0, 2,
    ticks=[(0, "0"), (0.5, "0,5"), (1, "1"), (1.4, "1,4"), (1.414, "√2 ≈ 1,414"), (1.42, "1,42"), (1.5, "1,5"), (2, "2")],
    points=[(1.414, "√2", False)]))
_put("final", 8, geom("Thalès : deux longueurs", [
    ("A", 0, 0, "A"), ("B", 9, 0, "B"), ("C", 0, 12, "C"),
    ("M", 3, 0, "M"), ("N", 0, 4, "N"),
], lines=[("ab", "A", "B", "AB = 9 cm", "solid"), ("ac", "A", "C", "AC = 12 cm", "solid"),
          ("am", "A", "M", "AM = 3 cm", "solid"), ("an", "A", "N", "", "solid"),
          ("mn", "M", "N", "MN = ?", "solid"), ("bc", "B", "C", "BC = 15 cm", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 6, 5, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 11, 0, 13)))
_put("final", 9, table("Die faces", ["Face", "Even?"],
    [["2", "Yes"], ["4", "Yes"], ["6", "Yes"]]))
_put("final", 11, term_graph("Two-step rule: add 2, then double", [(1, 1), (2, 6), (3, 16), (4, 36)], 0, 5, 0, 44))
_put("final", 10, number_line("Distance entre 1 et 5", -1, 7,
    ticks=[(v, str(v)) for v in range(-1, 8)],
    points=[(1, "1", False), (5, "5", False)]))
_put("final", 15, venn("Events A and B", "A", "B", "0.3", "?", "", "0.3"))


# ── tie-breaker ─────────────────────────────────────────────────────────────

_put("tie_breaker", 0, term_graph("Partial sums", [(2, 8), (3, 15), (4, 24)], 0, 5, 0, 30))
_put("tie_breaker", 1, table("Remaining cards", ["First card", "Cards left"],
    [["1 (odd)", "2, 3, 4"], ["3 (odd)", "1, 2, 4"]]))
_put("tie_breaker", 2, term_graph("Geometric sequence", [(2, 6), (4, 54)], 0, 5, 0, 60))
_put("tie_breaker", 4, graph("Bacterial culture", [("f", "5*3^(x/20)", "Population", INK, "solid", 2.4)],
    [("p0", 0, 5, "5", INK, False), ("p20", 20, 15, "15", INK, False),
     ("p40", 40, 45, "45", INK, False)],
    annotations=[("a", 10, 22, "20 min", GREY)],
    domain=_graph_domain(0, 49, 0, 160, 20)))
_put("tie_breaker", 6, term_graph("Arithmetic sequence", [(1, 7), (10, 43)], 0, 11, 0, 48, join=False))
_put("tie_breaker", 7, tape("Box contents", [
    ("Box", [("Red: 5", 5, False), ("Green: 3", 3, False), ("Blue: 2", 2, False)]),
]))
_put("tie_breaker", 8, term_graph("Geometric sequence", [(1, 3), (2, 6), (3, 12), (4, 24)], 0, 7, 0, 110))
_put("tie_breaker", 9, table("Bag contents", ["Colour", "Number"],
    [["White", "3"], ["Black", "2"], ["Total", "5"]]))


def attach_figures(phase: Phase) -> Phase:
    """Attach the figure authored for this position in the arranged paper."""
    from dataclasses import replace

    items = []
    for index, item in enumerate(phase.items):
        figure = FIGURES.get(phase.phase, {}).get(index)
        items.append(replace(item, figure=figure) if figure else item)
    return Phase(phase.cls, phase.phase, items)
