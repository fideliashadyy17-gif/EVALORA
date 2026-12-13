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
_put("elimination", 2, graph("Croissance régulière", [("f", "100+20x", "Valeur", INK, "solid", 2.6)],
    [("p0", 0, 100, "100", INK, False), ("p5", 5, 200, "200", INK, False)],
    annotations=[("a", 3.2, 130, "5 ans", GREY)],
    domain=_graph_domain(0, 6, 0, 230, 20)))
_put("elimination", 3, number_line("Notation des intervalles", -3, 6,
    ticks=[(v, str(v)) for v in range(-3, 7)],
    interval=(-2, 5, False, True)))
_put("elimination", 4, tape("Contenu du sac", [
    ("Sac", [("Rouges : 4", 4, False), ("Bleues : 6", 6, True)]),
]))
_put("elimination", 5, number_line("Valeur absolue = distance à zéro", -8, 4,
    ticks=[(v, str(v)) for v in range(-8, 5)],
    points=[(-7, "-7", False), (3, "3", False)], unit="unités"))
_put("elimination", 6, term_graph("Suite géométrique", [(1, 3), (2, 6), (3, 12), (4, 24)],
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
_put("elimination", 10, tape("Complément d'un événement", [
    ("Jour", [("Pluie : 0,35", 35, False), ("Sans pluie : ?", 65, True)]),
]))
_put("elimination", 12, term_graph("Termes de la suite", [(1, 5), (2, 15), (3, 45)], 0, 4, 0, 150))
_put("elimination", 14, geom("Appliquer Thalès", [
    ("A", 0, 0, "A"), ("B", 10, 0, "B"), ("C", 0, 15, "C"),
    ("M", 4, 0, "M"), ("N", 0, 6, "N"),
], lines=[("ab", "A", "B", "AB = 10 cm", "solid"), ("ac", "A", "C", "AC = 15 cm", "solid"),
          ("am", "A", "M", "AM = 4 cm", "solid"), ("an", "A", "N", "AN = 6 cm", "solid"),
          ("mn", "M", "N", "", "solid"), ("bc", "B", "C", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 6, 5, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 11, 0, 16)))
_put("elimination", 16, graph("Population double chaque heure", [("f", "200*2^x", "Population", INK, "solid", 2.4)],
    [("p0", 0, 200, "200", INK, False), ("p1", 1, 400, "400", INK, False),
     ("p2", 2, 800, "800", INK, False), ("p4", 4, 3200, "3 200", INK, False)],
    annotations=[("a", 3.1, 2500, "4 h", GREY)],
    domain=_graph_domain(0, 5, 0, 3600, 500)))
_put("elimination", 17, number_line("Distance entre -5 et 9", -6, 10,
    ticks=[(v, str(v)) for v in range(-6, 11)],
    points=[(-5, "-5", False), (9, "9", False)], unit="unités"))
_put("elimination", 18, table("Deux pièces", ["Pièce 1", "Pièce 2"],
    [["Pile", "Pile"], ["Pile", "Face"], ["Face", "Pile"], ["Face", "Face"]]))
_put("elimination", 19, table("Suite récurrente", ["n", "u_n"],
    [["1", "2"], ["2", "5"], ["3", "?"]]))


# ── quarter-final ──────────────────────────────────────────────────────────

_put("quarter_final", 0, geom("Angles d'un triangle", [
    ("A", 0, 0, "A"), ("B", 12, 0, "B"), ("C", 3, 9, "C"),
], polygons=[("abc", ["A", "B", "C"], "")],
    angles=[("a", "B", "A", "C", "3x"), ("b", "A", "B", "C", "4x"), ("c", "B", "C", "A", "5x")],
    domain=_geometry_domain(-1, 13, -1, 11)))
_put("quarter_final", 1, term_graph("Suite arithmétique", [(1, 3), (2, 7), (3, 11), (4, 15)],
                                  0, 6, 0, 20))
_put("quarter_final", 2, graph("Distance entre A et B", [],
    [("a", 1, 2, "A(1 ; 2)", INK, False), ("b", 4, 6, "B(4 ; 6)", INK, False)],
    segments=[("s", 1, 2, 4, 6, "AB", GOLD, "solid")],
    annotations=[("h", 2.5, 3.4, "3", GREY), ("v", 4.6, 4, "4", GREY)],
    domain=_graph_domain(0, 6, 0, 7, 1)))
_put("quarter_final", 3, graph("Croissance linéaire contre croissance exponentielle", [
    ("a", "100+50x", "Option A", INK, "solid", 2.4),
    ("b", "10*2^x", "Option B", GOLD, "dashed", 2.2)],
    points=[("pa6", 6, 350, "A(6) = 350", INK, False), ("pb6", 6, 320, "B(6) = 320", GOLD, False),
            ("pb7", 7, 640, "B(7) = 640", GOLD, False), ("pa7", 7, 400, "A(7) = 400", INK, False)],
    domain=_graph_domain(0, 8, 0, 700, 100)))
_put("quarter_final", 4, table("Nombre et écriture décimale", ["Nombre", "Écriture décimale"],
    [["$\\frac{3}{7}$", "$0{,}\\overline{428571}$"], ["$\\frac{1}{2}$", "$0{,}5$"]]))
_put("quarter_final", 5, table("Composition de la classe", ["Groupe", "Effectif"],
    [["Garçons", "10"], ["Filles", "15"], ["Total", "25"]]))
_put("quarter_final", 6, geom("Thalès avec un rapport décimal", [
    ("A", 0, 0, "A"), ("B", 12, 0, "B"), ("C", 0, 12, "C"),
    ("M", 4, 0, "M"), ("N", 0, 5, "N"),
], lines=[("ab", "A", "B", "AB = 7,5 cm", "solid"), ("ac", "A", "C", "AC = 10 cm", "solid"),
          ("am", "A", "M", "AM = 3 cm", "solid"), ("an", "A", "N", "AN = ?", "solid"),
          ("mn", "M", "N", "", "solid"), ("bc", "B", "C", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 6, 5, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 13, 0, 13)))
_put("quarter_final", 9, term_graph("Moyenne de deux termes", [(3, 11), (5, 19), (7, 27)], 0, 8, 0, 32))
_put("quarter_final", 12, geom("Polygone régulier", [
    ("O", 5, 5, "O"), ("A", 5, 1, "A"), ("B", 9.46, 7.31, "B"), ("C", 8.31, 9.46, "C"),
    ("D", 5, 9, "D"), ("E", 1.69, 9.46, "E"), ("F", 0.54, 7.31, "F"),
    ("G", 1.69, 2.69, "G"),
], lines=[("oa", "O", "A", "", "solid"), ("ob", "O", "B", "", "solid"),
          ("oc", "O", "C", "", "solid"), ("od", "O", "D", "", "solid"),
          ("oe", "O", "E", "", "solid"), ("of", "O", "F", "", "solid"),
          ("og", "O", "G", "", "solid")],
    polygons=[("octo", ["A", "B", "C", "D", "E", "F", "G"], "")],
    angles=[("ang", "A", "O", "B", "45°")],
    annotations=[("p", 8.2, 6.4, "rayon", GOLD)],
    domain=_geometry_domain(0, 10, 0, 10)))
_put("quarter_final", 13, geom("Deux segments proportionnels", [
    ("A", 0, 0, "A"), ("B", 12, 0, "B"), ("C", 0, 12, "C"),
    ("M", 4, 0, "M"), ("N", 0, 6, "N"),
], lines=[("ab", "A", "B", "", "solid"), ("ac", "A", "C", "", "solid"),
          ("am", "A", "M", "AM = 4 cm", "solid"), ("an", "A", "N", "AN = 6 cm", "solid"),
          ("mb", "M", "B", "MB = x cm", "solid"), ("nc", "N", "C", "NC = 9 cm", "solid"),
          ("mn", "M", "N", "", "solid"), ("bc", "B", "C", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 6, 5, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 13, 0, 13)))
_put("quarter_final", 14, geom("Milieux de deux côtés", [
    ("A", 0, 0, "A"), ("B", 12, 0, "B"), ("C", 0, 12, "C"),
    ("M", 6, 0, "M"), ("N", 0, 6, "N"),
], lines=[("ab", "A", "B", "", "solid"), ("ac", "A", "C", "", "solid"),
          ("am", "A", "M", "", "solid"), ("an", "A", "N", "", "solid"),
          ("mn", "M", "N", "", "solid"), ("bc", "B", "C", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 6, 5, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 13, 0, 13)))
_put("quarter_final", 15, table("Contenu du sac", ["Couleur", "Nombre"],
    [["Rouge", "3"], ["Vert", "5"], ["Total", "8"]]))
_put("quarter_final", 17, graph("Somme des 20 premiers termes", [("f", "3x-1", "u_n = 3n - 1", INK, "solid", 2.4)],
    [("p1", 1, 2, "2", INK, False), ("p20", 20, 59, "59", INK, False)],
    annotations=[("a", 10, 8, "u_10 = 29", GREY)],
    domain={"xMin": 0, "xMax": 22, "yMin": 0, "yMax": 66, "gridStep": 3}))
_put("quarter_final", 18, venn("Pair", "Multiple de 3", "2, 4", "6", "3", ""))


# ── semi-final ─────────────────────────────────────────────────────────────

_put("semi_final", 0, term_graph("Suite géométrique", [(1, 4), (2, 2), (3, 1), (4, 0.5),
                                                          (5, 0.25), (6, 0.125)], 0, 7, 0, 5))
_put("semi_final", 3, geom("Angle au centre d'un cercle", [
    ("O", 5, 5, "O"), ("A", 1, 5, "A"), ("B", 5, 9, "B"), ("C", 5, 1, "C"),
], lines=[("oa", "O", "A", "", "solid"), ("ob", "O", "B", "", "solid"),
          ("oc", "O", "C", "", "solid")],
    circles=[("c", "O", "A", "")],
    angles=[("ang", "A", "O", "B", "130°")],
    annotations=[("p", 3.2, 7.6, "angle inscrit", GOLD)],
    domain=_geometry_domain(0, 10, 0, 10)))
_put("semi_final", 4, geom("Thalès : longueur manquante", [
    ("A", 0, 0, "A"), ("B", 15, 0, "B"), ("C", 0, 15, "C"),
    ("M", 6, 0, "M"), ("N", 0, 9, "N"),
], lines=[("ab", "A", "B", "AB = 15 cm", "solid"), ("ac", "A", "C", "", "solid"),
          ("am", "A", "M", "AM = 6 cm", "solid"), ("an", "A", "N", "AN = 9 cm", "solid"),
          ("mn", "M", "N", "", "solid"), ("bc", "B", "C", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 6, 5, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 17, 0, 17)))
_put("semi_final", 5, geom("Triangle réduit par moitié", [
    ("A", 0, 0, "A"), ("B", 12, 0, "B"), ("C", 0, 15, "C"),
    ("M", 6, 0, "M"), ("N", 0, 7.5, "N"),
], lines=[("ab", "A", "B", "AB = 12 cm", "solid"), ("ac", "A", "C", "AC = 15 cm", "solid"),
          ("bc", "B", "C", "BC = 18 cm", "solid"), ("mn", "M", "N", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 7.2, 5.4, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 13, 0, 16)))
_put("semi_final", 6, venn("Étudie l'espagnol", "Étudie le français", "35 %", "25 %", "20 %", "",
                            shaded="both"))
_put("semi_final", 8, shape_pattern("Matchstick figures", [
    ("Figure 1", 1, 4), ("Figure 2", 2, 7), ("Figure 3", 3, 10),
]))
_put("semi_final", 11, geom("Nombre de côtés d'un polygone régulier", [
    ("O", 5, 5, "O"), ("A", 5, 1, "A"), ("B", 9.46, 7.31, "B"), ("C", 8.31, 9.46, "C"),
], lines=[("oa", "O", "A", "", "solid"), ("ob", "O", "B", "", "solid"),
          ("oc", "O", "C", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    angles=[("ang", "A", "O", "B", "24°")],
    domain=_geometry_domain(0, 10, 0, 10)))
_put("semi_final", 12, graph("Croissance annuelle de 10 %", [("f", "1000*1.1^x", "Valeur", INK, "solid", 2.4)],
    [("p0", 0, 1000, "1 000", INK, False), ("p1", 1, 1100, "1 100", INK, False),
     ("p2", 2, 1210, "1 210", INK, False), ("p3", 3, 1331, "1 331", INK, False)],
    annotations=[("a", 1.5, 1080, "1 an", GREY)],
    domain=_graph_domain(0, 4, 0, 1500, 100)))
_put("semi_final", 13, number_line("Comparaison de trois nombres", 3.05, 3.25,
    ticks=[(3.05, "3,05"), (3.10, "3,10"), (3.142, "π"), (3.143, "22/7"), (3.162, "√10"), (3.20, "3,20")],
    points=[(3.142, "π", False), (3.143, "22/7", False), (3.162, "√10", False)]))
_put("semi_final", 14, geom("Thalès : côté manquant", [
    ("A", 0, 0, "A"), ("B", 10, 0, "B"), ("C", 0, 12.5, "C"),
    ("M", 4, 0, "M"), ("N", 0, 5, "N"),
], lines=[("ab", "A", "B", "AB = 10 cm", "solid"), ("ac", "A", "C", "AC = ?", "solid"),
          ("am", "A", "M", "AM = 4 cm", "solid"), ("an", "A", "N", "AN = 5 cm", "solid"),
          ("mn", "M", "N", "", "solid"), ("bc", "B", "C", "", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 6, 5, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 12, 0, 15)))
_put("semi_final", 16, venn("Gaucher", "Porte des lunettes", "2", "10", "15", "",
                            shaded="left"))
_put("semi_final", 17, graph("Position des trois points", [],
    [("a", 2, 1, "A(2 ; 1)", INK, False), ("b", 2, 7, "B(2 ; 7)", INK, False),
     ("c", 6, 1, "C(6 ; 1)", INK, False)],
    segments=[("ab", 2, 1, 2, 7, "", INK, "solid"), ("ac", 2, 1, 6, 1, "", INK, "solid"),
              ("bc", 2, 7, 6, 1, "", GOLD, "dashed")],
    annotations=[("r", 3.4, 4.2, "angle droit en A", GOLD)],
    domain=_graph_domain(0, 8, 0, 9, 1)))
_put("semi_final", 18, term_graph("Suite arithmétique", [(1, 7), (2, 11), (3, 15), (4, 19), (5, 23)],
                                  0, 6, 0, 30))
_put("semi_final", 19, graph("Puissances de 2 autour de 1 000", [("f", "2^x", "2^x", INK, "solid", 2.2)],
    [("p9", 9, 512, "2^9 = 512", INK, False), ("p10", 10, 1024, "2^10 = 1 024", INK, False)],
    annotations=[("a", 9.5, 880, "1 000", GREY)],
    domain={"xMin": 7, "xMax": 12, "yMin": 0, "yMax": 1400, "gridStep": 200}))


# ── final ───────────────────────────────────────────────────────────────────

_put("final", 0, term_graph("Suite géométrique", [(1, 2), (2, 6), (3, 18), (4, 54), (5, 162)], 0, 6, 0, 180))
_put("final", 1, geom("Thalès croisé", [
    ("A", 0, 0, "A"), ("B", 5, 0, "B"), ("D", 8, 0, "D"),
    ("C", 0, 7.5, "C"), ("E", 0, 12, "E"),
], lines=[("ab", "A", "B", "AB = 5 cm", "solid"), ("ad", "A", "D", "AD = 8 cm", "solid"),
          ("ac", "A", "C", "AC = 7,5 cm", "solid"), ("ae", "A", "E", "", "solid"),
          ("bc", "B", "C", "", "dashed"), ("de", "D", "E", "", "dashed")],
    annotations=[("p", 6.4, 1.6, "(BC) ∥ (DE)", GOLD)],
    domain=_geometry_domain(-1, 9, -1, 13)))
_put("final", 2, table("Contenu de la boîte", ["Couleur", "Nombre"],
    [["Blanc", "4"], ["Noir", "6"], ["Total", "10"]]))
_put("final", 3, graph("Quantité qui halve", [("f", "800*0.5^(x/6)", "Quantité", INK, "solid", 2.4)],
    [("p0", 0, 800, "800", INK, False), ("p6", 6, 400, "400", INK, False),
     ("p12", 12, 200, "200", INK, False), ("p18", 18, 100, "100", INK, False)],
    annotations=[("a", 3, 560, "6 h", GREY)],
    domain=_graph_domain(0, 20, 0, 900, 100)))
_put("final", 6, term_graph("Somme géométrique", [(1, 3), (2, 6), (3, 12), (4, 24), (5, 48)],
                            0, 6, 0, 55))
_put("final", 7, number_line("Position de √2", 0, 2,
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
_put("final", 9, tape("Les deux tirages", [
    ("1er tirage", [("Blanc : 4", 4, False), ("Noir : 6", 6, True)]),
    ("2e tirage (sans remise)", [("Blanc : 3", 3, False), ("Noir : 6", 6, True)]),
]))
_put("final", 10, term_graph("Règle alternée", [(1, 1), (2, 6), (3, 16), (4, 36)], 0, 5, 0, 44))
_put("final", 11, geom("Octogone inscrit dans un cercle", [
    ("O", 5, 5, "O"), ("A", 5, 1, "A"), ("B", 9.46, 7.31, "B"), ("C", 8.31, 9.46, "C"),
    ("D", 5, 9, "D"), ("E", 1.69, 9.46, "E"), ("F", 0.54, 7.31, "F"),
    ("G", 1.69, 2.69, "G"),
], lines=[("oa", "O", "A", "", "solid"), ("ob", "O", "B", "", "solid"),
          ("oc", "O", "C", "", "solid"), ("od", "O", "D", "", "solid"),
          ("oe", "O", "E", "", "solid"), ("of", "O", "F", "", "solid"),
          ("og", "O", "G", "", "solid")],
    polygons=[("octo", ["A", "B", "C", "D", "E", "F", "G"], "")],
    angles=[("ang", "A", "O", "B", "?")],
    domain=_geometry_domain(0, 10, 0, 10)))
_put("final", 14, venn("Événement A", "Événement B", "0,3", "?", "0,2", "0,3", ""))


# ── tie-breaker ─────────────────────────────────────────────────────────────

_put("tie_breaker", 0, term_graph("Sommes partielles", [(1, 3), (2, 8), (3, 15), (4, 24)], 0, 5, 0, 30))
_put("tie_breaker", 1, table("Cartes restantes", ["Première carte", "Cartes restantes"],
    [["1 (impair)", "2, 3, 4"], ["3 (impair)", "1, 2, 4"]]))
_put("tie_breaker", 2, geom("Thalès : côté BC", [
    ("A", 0, 0, "A"), ("B", 15, 0, "B"), ("C", 0, 15, "C"),
    ("M", 6, 0, "M"), ("N", 0, 6, "N"),
], lines=[("ab", "A", "B", "AB = 15 cm", "solid"), ("ac", "A", "C", "", "solid"),
          ("am", "A", "M", "AM = 6 cm", "solid"), ("an", "A", "N", "", "solid"),
          ("mn", "M", "N", "MN = 8 cm", "solid"), ("bc", "B", "C", "BC = ?", "solid")],
    polygons=[("abc", ["A", "B", "C"], "")],
    annotations=[("p", 6, 5, "MN ∥ BC", GOLD)],
    domain=_geometry_domain(0, 17, 0, 17)))
_put("tie_breaker", 4, graph("Culture bactérienne", [("f", "5*3^(x/20)", "Population", INK, "solid", 2.4)],
    [("p0", 0, 5, "5", INK, False), ("p20", 20, 15, "15", INK, False),
     ("p40", 40, 45, "45", INK, False), ("p60", 60, 135, "135", INK, False)],
    annotations=[("a", 10, 22, "20 min", GREY)],
    domain=_graph_domain(0, 62, 0, 160, 20)))
_put("tie_breaker", 6, term_graph("Suite arithmétique", [(1, 7), (2, 11), (3, 15), (4, 19), (5, 23),
                                                          (6, 27), (7, 31), (8, 35), (9, 39), (10, 43)],
                                  0, 11, 0, 48))
_put("tie_breaker", 7, tape("Contenu de la boîte", [
    ("Boîte", [("Rouges : 5", 5, False), ("Vertes : 3", 3, False), ("Bleues : 2", 2, False)]),
]))
_put("tie_breaker", 8, term_graph("Suite géométrique", [(1, 3), (2, 6), (3, 12), (4, 24), (5, 48), (6, 96)],
                                  0, 7, 0, 110))
_put("tie_breaker", 9, table("Contenu du sac", ["Couleur", "Nombre"],
    [["Blanc", "3"], ["Noir", "2"], ["Total", "5"]]))


def attach_figures(phase: Phase) -> Phase:
    """Attach the figure authored for this position in the arranged paper."""
    from dataclasses import replace

    items = []
    for index, item in enumerate(phase.items):
        figure = FIGURES.get(phase.phase, {}).get(index)
        items.append(replace(item, figure=figure) if figure else item)
    return Phase(phase.cls, phase.phase, items)
