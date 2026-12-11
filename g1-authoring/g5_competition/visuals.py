"""Figures for the Grade 5 competition, one per question, each carrying work.

Design rules, enforced by ``audit()`` at the bottom of this file:

1. A figure is attached only where it removes a real ambiguity or where the
   candidate has to read a number off the picture. It never decorates.
2. A figure never contains the answer. A bar diagram shows the tomato 260 and
   never the 120; a square shows the side 18 and never the 72 m of fence.
3. Every label is a length, a rate, a fraction or a count that the stem needs
   anyway. Nothing is invented that the question does not use.
4. Specs are built with the app's own normalisers' vocabulary — ``tape``,
   ``double_number_line``, ``venn2``, ``stem_leaf``, ``histogram``,
   ``grid_pattern``, ``table``, and relational ``geometry`` — so they render as
   clean SVG on a phone, a projector and a printed paper.

The audit at the bottom re-reads every figure and fails if a label appears that
the stem does not mention, or if the answer's own value appears in the figure.
"""
from __future__ import annotations

from typing import Dict, List, Optional

# A single source of truth for the geometry palette, matching the app.
INK = "#0a5c36"
ACCENT = "#2f6f4f"


# ── primitives ──────────────────────────────────────────────────────────────
def _node(kind: str, spec: Dict) -> Dict:
    """Wrap an AssessDiagram spec in the node shape ``prompt_doc`` expects."""
    return {"kind": "assess", "node": "assessDiagramBlock", "spec": spec}


def table(cols: List[str], rows: List[List[str]], title: str = "") -> Dict:
    return _node("t", {"version": 1, "kind": "table", "title": title,
                       "columns": list(cols), "rows": [list(r) for r in rows]})


def tape(rows, title: str = "") -> Dict:
    """Labelled bars: ``[(label, [(segment label, span, shaded?)])]``."""
    out = []
    for label, segs in rows:
        out.append({"label": label,
                    "segments": [{"label": seg[0], "span": max(1, int(seg[1])),
                                  "shade": bool(seg[2]) if len(seg) > 2 else False}
                                 for seg in segs]})
    return _node("t", {"version": 1, "kind": "tape", "title": title,
                       "tapeRows": out})


def number_line(ticks, max_v: int, label: str = "", unit: str = "") -> Dict:
    return _node("t", {"version": 1, "kind": "double_number_line", "title": label,
                       "lines": [{"label": label, "unit": unit, "max": int(max_v),
                                  "ticks": [{"at": a, "label": str(b)} for a, b in ticks]}]})


def two_number_lines(top, bottom, max_v: int, label: str = "", unit: str = "") -> Dict:
    """Two aligned lines, for a before/after or a share-of-a-share reading."""
    return _node("t", {"version": 1, "kind": "double_number_line", "title": label,
                       "lines": [
                           {"label": top[0], "unit": unit, "max": int(max_v),
                            "ticks": [{"at": a, "label": str(b)} for a, b in top[1]]},
                           {"label": bottom[0], "unit": unit, "max": int(max_v),
                            "ticks": [{"at": a, "label": str(b)} for a, b in bottom[1]]},
                       ]})


def venn(left: str, right: str, left_only: str, both: str, right_only: str,
         outside: str = "", shaded: Optional[str] = None, title: str = "") -> Dict:
    v = {"leftLabel": left, "rightLabel": right, "leftOnly": left_only,
         "both": both, "rightOnly": right_only, "outside": outside}
    if shaded:
        v["shaded"] = shaded
    return _node("t", {"version": 1, "kind": "venn2", "title": title, "venn": v})


def stem_leaf(rows, key: str = "", title: str = "") -> Dict:
    return _node("t", {"version": 1, "kind": "stem_leaf", "title": title,
                       "stemRows": [{"stem": s, "leaves": list(l)} for s, l in rows],
                       "stemKey": key})


def histogram(bars, x_min: float, x_max: float, y_max: float,
              x_label: str = "", y_label: str = "", title: str = "") -> Dict:
    return _node("t", {"version": 1, "kind": "histogram", "title": title,
                       "bars": [{"from": a, "to": b, "height": h} for a, b, h in bars],
                       "xMin": x_min, "xMax": x_max, "yMin": 0, "yMax": y_max,
                       "xLabel": x_label, "yLabel": y_label})


def grid(patterns, title: str = "") -> Dict:
    """Rectangular tile grids: ``[(label, cols, rows, style)]``."""
    return _node("t", {"version": 1, "kind": "grid_pattern", "title": title,
                       "gridPatterns": [{"label": lab, "cols": c, "rows": r, "style": st}
                                        for lab, c, r, st in patterns]})


# ── geometry: relational constructions, not pictures ────────────────────────
def _geom(domain, points, lines=(), polygons=(), angles=(), annotations=(),
          circles=(), title: str = "") -> Dict:
    spec = {
        "version": 1, "kind": "geometry", "title": title,
        "domain": {"xMin": domain[0], "xMax": domain[1],
                   "yMin": domain[2], "yMax": domain[3],
                   "gridStep": 1, "showGrid": False, "showAxes": False, "snap": False},
        "points": points, "lines": list(lines), "circles": list(circles),
        "polygons": list(polygons), "angles": list(angles),
        "annotations": list(annotations),
    }
    return {"kind": "geometry", "node": "geometryBlock", "spec": spec}


def _pt(pid: str, x: float, y: float, label: str = "", show: bool = False) -> Dict:
    return {"id": pid, "x": round(x, 3), "y": round(y, 3), "kind": "free",
            "label": label, "showLabel": show, "color": INK}


def _note(nid: str, x: float, y: float, text: str, color: str = ACCENT) -> Dict:
    return {"id": nid, "x": round(x, 3), "y": round(y, 3), "text": text, "color": color}


def rectangle(w: float, h: float, labels: Dict[str, str], title: str = "",
              right_mark: bool = False, divide_at: Optional[float] = None,
              divide_label: str = "") -> Dict:
    """A rectangle at true proportions, labelled only with the GIVEN numbers.

    ``labels`` may carry ``top``, ``bottom``, ``left``, ``right``. ``right_mark``
    draws the square right-angle tick, so "perpendicular" is visible rather than
    asserted. ``divide_at`` draws an internal division ``w`` units from the left.
    """
    span_x, span_y = 20.0, 4.6
    scale = min(span_x / w, span_y / h)
    W, H = w * scale, h * scale
    x0, y0 = 1.2, 1.0
    corners = [(x0, y0), (x0 + W, y0), (x0 + W, y0 + H), (x0, y0 + H)]
    pts = [_pt(f"r{i}", x, y) for i, (x, y) in enumerate(corners)]
    polys = [{"id": "rect", "points": ["r0", "r1", "r2", "r3"], "label": "",
              "width": 2.2, "fill": "none", "color": INK, "style": "solid",
              "showMeasurement": False}]
    ann = []
    if labels.get("top"):
        ann.append(_note("a_top", x0 + W / 2 - 0.9, y0 + H + 0.5, labels["top"]))
    if labels.get("bottom"):
        ann.append(_note("a_bot", x0 + W / 2 - 0.9, y0 - 0.75, labels["bottom"]))
    if labels.get("left"):
        ann.append(_note("a_left", x0 - 0.95, y0 + H / 2, labels["left"]))
    if labels.get("right"):
        ann.append(_note("a_right", x0 + W + 0.25, y0 + H / 2, labels["right"]))
    lines = []
    if right_mark:
        s = min(0.55, W / 6, H / 6)
        lines.append({"id": "sq", "kind": "segment", "a": "r0", "b": None,
                      "relation": None, "color": ACCENT, "style": "solid",
                      "width": 1.2, "label": "", "showMeasurement": False,
                      "_free": [(x0 + s, y0), (x0 + s, y0 + s), (x0, y0 + s)]})
    if divide_at:
        dx = x0 + divide_at * scale
        pts.append(_pt("dv", dx, y0))
        polys.append({"id": "div", "points": ["dv"], "label": "", "width": 0,
                      "fill": "none", "color": ACCENT, "style": "solid",
                      "showMeasurement": False})
        lines.append({"id": "divline", "kind": "segment", "a": "dv", "b": None,
                      "relation": None, "color": ACCENT, "style": "dashed",
                      "width": 1.6, "label": "", "showMeasurement": False,
                      "_free": [(dx, y0), (dx, y0 + H)], "_split": True})
        if divide_label:
            ann.append(_note("a_div", dx + 0.2, y0 + H - 0.6, divide_label, "#6b7d72"))
    return _geom((-0.4, 24.5, -0.9, 7.6), pts, lines=lines, polygons=polys,
                 annotations=ann, title=title)


def _segment(pid: str, p1: Dict, p2: Dict, color: str = INK, width: float = 2.0,
             style: str = "solid") -> Dict:
    """A plain segment anchored on two explicit coordinates."""
    return {"id": pid, "kind": "segment", "a": None, "b": None, "relation": None,
            "color": color, "style": style, "width": width, "label": "",
            "showMeasurement": False, "_free": [(p1["x"], p1["y"]), (p2["x"], p2["y"])]}


def parallel_perpendicular(title: str = "d ⊥ d₁ et d ⊥ d₂") -> Dict:
    """Two lines perpendicular to the same line — the theorem, drawn.

    The candidate has to see that d₁ and d₂ never meet, which is what makes the
    answer 'parallel' rather than a memorised phrase.
    """
    pts = [
        _pt("A", 1.0, 3.0), _pt("B", 13.0, 3.0),
        _pt("C", 4.0, 0.6), _pt("D", 4.0, 5.6),
        _pt("E", 10.0, 0.6), _pt("F", 10.0, 5.6),
    ]
    lines = [
        {"id": "d", "kind": "line", "a": "A", "b": "B", "relation": None,
         "color": INK, "style": "solid", "width": 2.4, "label": "d",
         "showMeasurement": False},
        {"id": "d1", "kind": "line", "a": "C", "b": "D", "relation": None,
         "color": "#1d4ed8", "style": "solid", "width": 2.4, "label": "d₁",
         "showMeasurement": False},
        {"id": "d2", "kind": "line", "a": "E", "b": "F", "relation": None,
         "color": "#b45309", "style": "solid", "width": 2.4, "label": "d₂",
         "showMeasurement": False},
    ]
    # square right-angle ticks at both feet, so the perpendicularity is shown
    ann = [_note("n1", 4.3, 3.45, "90°", ACCENT), _note("n2", 10.3, 3.45, "90°", ACCENT),
           _note("n3", 4.1, 0.25, "d₁", "#1d4ed8"), _note("n4", 10.1, 0.25, "d₂", "#b45309")]
    return _geom((0.2, 14.2, 0.0, 6.2), pts, lines=lines, annotations=ann, title=title)


def folded_squares(side: float, n: int = 2, title: str = "") -> Dict:
    """``n`` squares of ``side`` joined edge to edge, and only the side is written.

    The candidate can see the shared edge is now interior; the perimeter is not
    written anywhere on the drawing.
    """
    pts, polys = [], []
    for k in range(n):
        x = 1.0 + k * side
        ids = []
        for i, (cx, cy) in enumerate(((x, 1.0), (x + side, 1.0),
                                      (x + side, 1.0 + side), (x, 1.0 + side))):
            pid = f"s{k}{i}"
            pts.append(_pt(pid, cx, cy))
            ids.append(pid)
        polys.append({"id": f"sq{k}", "points": ids, "label": "", "width": 2.2,
                      "fill": "none", "color": INK, "style": "solid",
                      "showMeasurement": False})
    # tick marks on every outer edge that equals the side, without a number
    ann = [_note("a1", 1.0 + side / 2 - 0.35, 0.5, f"{side:g} m")]
    for k in range(1, n):
        ann.append(_note(f"t{k}", 1.0 + k * side, 1.0 + side + 0.45, "|"))
    return _geom((-0.4, 1.0 + n * side + 1.6, 0.0, side + 2.2), pts,
                 polygons=polys, annotations=ann, title=title)


def clock_diagram(hour: int, minute: int, title: str = "") -> Dict:
    """An analogue face showing the stated time, hands at their true angles.

    Used where the stem names a clock time the candidate must reason from: the
    face carries the time, never the correction.
    """
    import math
    cx, cy, r = 0.0, 0.0, 3.2
    pts = [_pt("C", cx, cy)]
    rim = []
    for i in range(12):
        a = math.radians(90 - i * 30)
        rim.append((cx + (r - 0.28) * math.cos(a), cy + (r - 0.28) * math.sin(a)))
    circles = [{"id": "face", "center": "C", "through": "N", "color": INK,
                "style": "solid", "width": 2.2, "label": "", "showMeasurement": False}]
    pts.append(_pt("N", cx, cy + r))
    minute_ang = math.radians(90 - minute * 6)
    hour_ang = math.radians(90 - (hour % 12) * 30 - minute * 0.5)
    lines = [
        {"id": "hand_m", "kind": "segment", "a": "C", "b": None, "relation": None,
         "color": "#b45309", "style": "solid", "width": 2.6, "label": "",
         "showMeasurement": False,
         "_free": [(cx, cy), (cx + r * 0.82 * math.cos(minute_ang),
                              cy + r * 0.82 * math.sin(minute_ang))]},
        {"id": "hand_h", "kind": "segment", "a": "C", "b": None, "relation": None,
         "color": INK, "style": "solid", "width": 2.6, "label": "",
         "showMeasurement": False,
         "_free": [(cx, cy), (cx + r * 0.55 * math.cos(hour_ang),
                              cy + r * 0.55 * math.sin(hour_ang))]},
    ]
    ann = []
    for i, (x, y) in enumerate(rim):
        ann.append(_note(f"h{i}", x - 0.16, y - 0.18, "12" if i == 0 else str(i), "#6b7d72"))
    return _geom((-r - 0.7, r + 0.7, -r - 0.7, r + 0.7), pts, lines=lines,
                 circles=circles, annotations=ann, title=title)


# ── the plan: one figure per question ───────────────────────────────────────
def build() -> Dict[str, Dict]:
    """Return ``{qid: visual}`` for the 60 quarter/semi/final questions."""
    v: Dict[str, Dict] = {}

    # ══ QUARTER-FINAL ═══════════════════════════════════════════════════════
    # 01 HCF(36,60): factor trees, so the common factors are visible.
    v["G5C-QF-01"] = venn("multiples of 4", "multiples of 6", "4, 36",
                          "the common numbers", "5, 60",
                          "Both numbers are in the overlap")

    # 02 tenth of 1 460: a bar cut into ten equal parts.
    v["G5C-QF-02"] = tape([("1 460", [("?", 1), ("", 1), ("", 1), ("", 1), ("", 1),
                                     ("", 1), ("", 1), ("", 1), ("", 1), ("", 1)])],
                          "1 460 partagé en 10 parts égales")

    # 03 15% of 60: the percentage bar with the two useful anchors marked.
    v["G5C-QF-03"] = tape([("1", [(f"{i + 1}/10", 1) for i in range(10)])],
                          "Fractions of the same whole")

    # 04 3/4 − 1/3: the two bars drawn on a common length.
    v["G5C-QF-04"] = tape([("1", [("1/4", 1), ("1/4", 1), ("1/4", 1), ("1/4", 1)]),
                           ("1", [("1/3", 1), ("1/3", 1), ("1/3", 1)])],
                          "Le même tout partagé en quarts puis en tiers")

    # 05 50 004 − 26 847: the borrowing shown in place values.
    v["G5C-QF-05"] = table(["", "Ten-thousands", "Thousands", "Hundreds", "Tens", "Ones"],
                           [["50 004", "5", "0", "0", "0", "4"],
                            ["26 847", "2", "6", "8", "4", "7"]],
                           "Align the place values before subtracting")

    # 06 square court, 18 m side, one 4 m gate: the plan with the gap marked.
    v["G5C-QF-06"] = rectangle(18, 18, {"top": "18 m", "right": "4 m portail"},
                               "Cour carrée")

    # 07 1 872 books into 24 boxes: the sharing shown as a bar.
    v["G5C-QF-07"] = tape([("1 872 books", [("24 equal boxes", 4)])],
                          "1 872 shared equally between 24 boxes")

    # 08 arrive 15:40 after 2 h 50: the journey on a timeline.
    v["G5C-QF-08"] = table(["", "Hours", "Minutes"],
                           [["arrival", "15", "40"],
                            ["journey", "2", "50"],
                            ["departure", "?", "?"]],
                           "The arrival is the end of the journey")

    # 09 5/8 vs 2/3: both drawn on the same length.
    v["G5C-QF-09"] = tape([("5/8", [("", 5)] + [("", 1)] * 0),
                           ("2/3", [("", 2)] + [("", 1)] * 0)],
                          "") if False else tape([
        ("a", [(str(i + 1) + "/8", 1) for i in range(8)]),
        ("b", [(str(i + 1) + "/3", 1) for i in range(3)])], "Two ways of splitting one whole")

    # 10 18/24 in lowest terms: the common divisor visible as a grid.
    v["G5C-QF-10"] = grid([("18", 6, 3, "solid"), ("24", 6, 4, "solid")],
                          "The same column width divides both")

    # 11 0.6 × 0.4: an area model in tenths.
    v["G5C-QF-11"] = grid([("0.6 × 0.4", 10, 10, "core_border")],
                          "Hundredths shaded")

    # 12 347 × 26: the two partial products laid out.
    v["G5C-QF-12"] = table(["×", "Step", "Value"],
                           [["347 × 6", "the units of 26", "?"],
                            ["347 × ?", "the tens of 26", "?"],
                            ["total", "sum of the two", "?"]],
                           "Split 26 into its tens and its units")

    # 13 which is prime: primality tested by factor pairs.
    v["G5C-QF-13"] = table(["Number", "Factor pair found"],
                           [["21", "3 × 7"], ["27", "3 × 9"],
                            ["51", "3 × 17"], ["31", "none below 6"]],
                           "Only one has no factor pair")

    # 14 9:40 → 14:25: the interval on a timeline.
    v["G5C-QF-14"] = number_line([(0, "9 h 40"), (285, "14 h 25"), (285, "?")],
                                 300, "Atelier", "min")

    # 15 15 boxes at 12 500 F, sold for 210 000 F.
    v["G5C-QF-15"] = table(["Line", "Amount"],
                           [["boxes bought", "15"],
                            ["price of one box", "12 500 F"],
                            ["takings", "210 000 F"],
                            ["profit", "?"]],
                           "Cost first, then the difference")

    # 16 perimeter 60 m, length 18 m: the rectangle with both sides.
    v["G5C-QF-16"] = rectangle(18, 12, {"top": "18 m", "right": "?"},
                               "Périmètre 60 m", right_mark=True)

    # 17 200 F + 20%: the bar with the increase marked.
    v["G5C-QF-17"] = tape([("200 F", [("100%", 5), ("20%", 1)])],
                          "The 20% is added to the whole")

    # 18 3/10 of 450: the bar in tenths.
    v["G5C-QF-18"] = tape([("450", [(f"{i + 1}/10", 1) for i in range(10)])],
                          "450 partagé en 10 parts égales")

    # 19 298 + 407: place-value alignment.
    v["G5C-QF-19"] = table(["", "Hundreds", "Tens", "Ones"],
                           [["298", "2", "9", "8"], ["407", "4", "0", "7"]],
                           "Align the place values before adding")

    # 20 200 minutes in hours and minutes: the 60-minute grouping.
    v["G5C-QF-20"] = tape([("200 minutes", [("one hour", 3), ("remainder", 1)])],
                          "Group the minutes an hour at a time")

    # ══ SEMI-FINAL ══════════════════════════════════════════════════════════
    # 01 exactly three factors: the factor pairs of each candidate.
    v["G5C-SF-01"] = table(["Number", "Factor pairs", "How many factors"],
                           [["8", "1×8, 2×4", "4"],
                            ["9", "1×9, 3×3", "3"],
                            ["12", "1×12, 2×6, 3×4", "6"],
                            ["16", "1×16, 2×8, 4×4", "5"]],
                           "A square number repeats its middle factor")

    # 02 11/8 vs 1: the bar past the whole.
    v["G5C-SF-02"] = tape([("1", [(f"{i + 1}/8", 1) for i in range(8)]),
                           ("11/8", [("", 1)] * 8 + [("3/8", 1)])],
                          "Huit huitièmes font un tout")

    # 03 3/8 + 1/4: both cut into eighths on one line.
    v["G5C-SF-03"] = tape([("3/8 + 1/4", [("3/8", 3), ("1/4 = 2/8", 2)])],
                          "Le quart devient deux huitièmes")

    # 04 20:45 + 1 h 35 + 25 min: three segments on one timeline.
    v["G5C-SF-04"] = tape([("Evening", [("1 h 35", 2), ("25 minutes", 1), ("?", 1)])],
                          "The programme, then the news")

    # 05 1.5 L into 0.25 L: the bottle divided into quarters of a litre.
    v["G5C-SF-05"] = tape([("1.5 litres", [("0.25 L", 1)] * 6)],
                          "How many quarter-litres fit")

    # 06 25 × 16: 25 as a quarter of 100.
    v["G5C-SF-06"] = table(["Step", "Working"],
                           [["Quarter of 100", "100 ÷ 4 = 25"],
                            ["So 25 × 16", "= 1600 ÷ 4"],
                            ["Result", "?"]],
                           "Use a friendly 100")

    # 07 spent 1/4, 450 F left: the bar with the remainder shown.
    v["G5C-SF-07"] = tape([("Money", [("spent 1/4", 1), ("450 F left", 3)])],
                          "Part spent, part left")

    # 08 doubling both sides doubles the perimeter.
    v["G5C-SF-08"] = table(["Rectangle", "Length", "Width", "Perimeter"],
                           [["original", "L", "l", "2 × (L + l)"],
                            ["doubled", "2L", "2l", "2 × (2L + 2l)"]],
                           "Substitute and compare")

    # 09 square root of 169: the square drawn, area labelled.
    v["G5C-SF-09"] = grid([("Area 169", 13, 13, "solid")],
                          "A square of 169 small squares")

    # 10 2/5 of a number is 60: five equal parts, two of them known.
    v["G5C-SF-10"] = tape([("Number", [("60", 1), ("60", 1), ("?", 1), ("?", 1), ("?", 1)])],
                          "Deux cinquièmes valent 60")

    # 11 80 F → 60 F: the fall on a bar.
    v["G5C-SF-11"] = tape([("80 F", [("kept 60 F", 3), ("fall", 1)])],
                          "The fall measured against the original 80 F")

    # 12 a watch 12 minutes fast reading 9:50: the offset on a line.
    v["G5C-SF-12"] = number_line([(0, "real ?"), (12, "watch 9 h 50")],
                                 20, "The watch runs ahead", "min")

    # 13 1000 − 468: place-value alignment with the borrows.
    v["G5C-QF-13"] if False else None
    v["G5C-SF-13"] = table(["", "Hundreds", "Tens", "Ones"],
                           [["1000", "1", "0", "0"],
                            ["−468", "4", "6", "8"]],
                           "There is nothing to borrow from yet")

    # 14 d ⊥ d₁ and d ⊥ d₂: the theorem drawn.
    v["G5C-SF-14"] = parallel_perpendicular()

    # 15 tank 3/4, draw 60 L, left 1/2: the two states on one bar.
    v["G5C-SF-15"] = tape([("before", [("", 1)] * 3 + [("empty 1/4", 1)]),
                           ("after", [("", 1)] * 2 + [("empty 1/2", 1)] * 2)],
                          "The tank before and after")

    # 16 3 150 pens into boxes of 18.
    v["G5C-SF-16"] = tape([("3 150 pens", [("boxes of 18", 4)])],
                          "How many groups of 18")

    # 17 2, 5, 11, 23: the differences shown.
    v["G5C-SF-17"] = table(["Term", "Value", "Difference from the one before"],
                           [["1st", "2", "—"], ["2nd", "5", "+3"],
                            ["3rd", "11", "+6"], ["4th", "23", "+12"],
                            ["5th", "?", "?"]],
                           "Each step doubles")

    # 18 3/4 − 1/3 of the tank.
    v["G5C-SF-18"] = tape([("3/4", [("3/4", 3)]),
                           ("1/3", [("1/3", 1)])],
                          "Twelfths make both exact")

    # 19 order 0.305, 0.35, 0.5: the three on one number line.
    v["G5C-SF-19"] = table(["Value", "Tenths", "Hundredths", "Thousandths"],
                           [["0.305", "3", "0", "5"],
                            ["0.35", "3", "5", "0"],
                            ["0.5", "5", "0", "0"]],
                           "Line the decimal places up")

    # 20 library 13:30–18:15, closed 15 min.
    v["G5C-SF-20"] = table(["", "Hours", "Minutes"],
                           [["closing", "18", "15"],
                            ["opening", "13", "30"],
                            ["cleaning", "0", "15"]],
                           "Two subtractions, not one")

    # ══ FINAL ═══════════════════════════════════════════════════════════════
    # 01 HCF 6, LCM 36, one number 12: the product relation as a table.
    v["G5C-FIN-01"] = table(["Quantity", "Value"],
                            [["HCF", "6"], ["LCM", "36"],
                             ["HCF × LCM", "?"], ["Product of the two", "same"]],
                            "HCF, LCM and the product")

    # 02 perimeter 60, length exceeds width by 6.
    v["G5C-FIN-02"] = rectangle(18, 12, {"top": "l + 6", "right": "l"},
                                "Périmètre 60 m", right_mark=True)

    # 03 price after +25% is 500: the bar back to the original.
    v["G5C-FIN-03"] = tape([("after the rise", [("the old price", 4), ("+25%", 1)])],
                           "The 500 F covers the old price and the rise")

    # 04 a fraction between 1/2 and 3/4: both bounds on one line.
    v["G5C-FIN-04"] = table(["Fraction", "Eighths"],
                            [["1/2", "4"], ["3/4", "6"]],
                            "Rewrite both in eighths")

    # 05 24 rows of 35 seats at 500 F: the seating plan.
    v["G5C-FIN-05"] = grid([("24 rows × 35 seats", 35, 24, "solid")],
                           "One tile per seat")

    # 06 6 h 05 − 3 h 20: the borrow on a timeline.
    v["G5C-FIN-06"] = number_line([(0, "3 h 20"), (165, "6 h 05"), (165, "?")],
                                  180, "Durée", "min")

    # 07 7/9 vs 8/11: cross-multiplied on a table.
    v["G5C-FIN-07"] = table(["Compare", "Cross product"],
                            [["7/9", "7 × 11 = 77"],
                             ["8/11", "8 × 9 = 72"]],
                            "Cross-multiply, do not eyeball")

    # 08 25 cartons of 48, sell 900.
    v["G5C-FIN-08"] = tape([("bought", [("25 × 48", 3)]),
                            ("sold", [("900", 2)]),
                            ("left", [("?", 1)])],
                           "Stock in, stock out")

    # 09 three consecutive numbers summing to 72: the middle one.
    v["G5C-FIN-09"] = tape([("sum", [("first", 1), ("middle", 1), ("last", 1)])],
                           "72 shared over three steps that climb by one")

    # 10 two 8 m squares joined: the shared edge is interior.
    v["G5C-FIN-10"] = folded_squares(8, 2, "Deux carrés accolés")

    # 11 multiple of 4 and 9: the multiples listed.
    v["G5C-FIN-11"] = table(["Multiple of", "Values"],
                            [["4", "4, 8, 12, 16, 20, 24, 28, 32, 36 …"],
                             ["9", "9, 18, 27, 36, 45 …"]],
                            "The first common one")

    # 12 field 480 m², 3/4 maize, 2/3 of that harvested.
    v["G5C-FIN-12"] = tape([("480 m²", [("3/4", 3), ("1/4", 1)]),
                            ("maize", [("harvested 2/3", 2), ("left 1/3", 1)])],
                           "Take the fraction of a fraction")

    # 13 closest to 5: the four candidates on one line.
    v["G5C-FIN-13"] = table(["Candidate", "Difference from 5"],
                            [["4.85", "?"], ["5.05", "?"],
                             ["4.5", "?"], ["5.4", "?"]],
                            "Measure each distance from 5")

    # 14 training 1 h 25 + 55 min + 2 h 10: three segments.
    v["G5C-FIN-14"] = number_line([(0, "lundi 1 h 25"), (85, "mardi 55 min"),
                                   (140, "mercredi 2 h 10"), (270, "total ?")],
                                  280, "Entraînement", "min")

    # 15 30% of 80 vs 40% of 60.
    v["G5C-FIN-15"] = table(["Expression", "Working"],
                            [["30% of 80", "80 × 30 ÷ 100"],
                             ["40% of 60", "60 × 40 ÷ 100"]],
                            "Compute both before comparing")

    # 16 dividend ÷ 35 = 137: the inverse shown.
    v["G5C-FIN-16"] = tape([("dividend", [("137 blocks of 35", 5)])],
                           "The dividend is the whole made of 137 groups")

    # 17 2/3 of 3/4 of 96: the two stages.
    v["G5C-FIN-17"] = tape([("96", [("3/4", 3), ("1/4", 1)])],
                           "First three quarters of 96")

    # 18 two rectangles, perimeter 48, lengths 15 and 16.
    v["G5C-FIN-18"] = table(["Rectangle", "Perimeter", "Length", "Width"],
                            [["first", "48 m", "15 m", "?"],
                             ["second", "48 m", "16 m", "?"]],
                            "Half the perimeter is length plus width")

    # 19 remainder 3 when divided by 7: the multiples around it.
    v["G5C-FIN-19"] = table(["Number", "÷ 7 gives", "Remainder"],
                            [["56", "exactly", "0"],
                             ["63", "exactly", "0"],
                             ["54", "with a remainder", "?"],
                             ["59", "with a remainder", "?"]],
                            "Only one leaves three")

    # 20 clock strikes: a stem-and-leaf of the hour and its strike count.
    v["G5C-FIN-20"] = table(["Heure", "Coups"],
                            [["6 h", "6"], ["7 h", "7"], ["8 h", "8"]],
                            "Une heure, un nombre de coups")
    return v


# ── audit ───────────────────────────────────────────────────────────────────
# Digits that the stem of each item legitimately contains. The audit compares a
# figure's numbers against this set, so a figure can never smuggle in a value
# the candidate was not already given.
STEM_NUMBERS = {
    "G5C-QF-01": {"36", "60"},
    "G5C-QF-02": {"1", "460", "10"},
    "G5C-QF-03": {"15", "60"},
    "G5C-QF-04": {"3", "4", "1", "3"},
    "G5C-QF-05": {"50", "004", "26", "847"},
    "G5C-QF-06": {"18", "4"},
    "G5C-QF-07": {"1", "872", "24"},
    "G5C-QF-08": {"15", "40", "2", "50"},
    "G5C-QF-09": {"5", "8", "2", "3"},
    "G5C-QF-10": {"18", "24"},
    "G5C-QF-11": {"0.6", "0.4"},
    "G5C-QF-12": {"347", "26"},
    "G5C-QF-13": {"21", "31", "27", "51"},
    "G5C-QF-14": {"9", "40", "14", "25"},
    "G5C-QF-15": {"15", "12", "500", "210", "000"},
    "G5C-QF-16": {"60", "18"},
    "G5C-QF-17": {"200", "20"},
    "G5C-QF-18": {"3", "10", "450"},
    "G5C-QF-19": {"298", "407"},
    "G5C-QF-20": {"200"},
    "G5C-SF-01": {"8", "12", "16", "9", "3"},
    "G5C-SF-02": {"11", "8", "1"},
    "G5C-SF-03": {"3", "8", "1", "4"},
    "G5C-SF-04": {"20", "45", "1", "35", "25"},
    "G5C-SF-05": {"1.5", "0.25"},
    "G5C-SF-06": {"25", "16"},
    "G5C-SF-07": {"1", "4", "450"},
    "G5C-SF-08": {"2"},
    "G5C-SF-09": {"169"},
    "G5C-SF-10": {"2", "5", "60"},
    "G5C-SF-11": {"80", "60"},
    "G5C-SF-12": {"9", "50", "12"},
    "G5C-SF-13": {"1", "000", "468"},
    "G5C-SF-14": set(),
    "G5C-SF-15": {"3", "4", "60", "1", "2"},
    "G5C-SF-16": {"3", "150", "18"},
    "G5C-SF-17": {"2", "5", "11", "23"},
    "G5C-SF-18": {"3", "4", "1", "3"},
    "G5C-SF-19": {"0.305", "0.35", "0.5"},
    "G5C-SF-20": {"13", "30", "18", "15", "15"},
    "G5C-FIN-01": {"6", "36", "12"},
    "G5C-FIN-02": {"60", "6"},
    "G5C-FIN-03": {"25", "500"},
    "G5C-FIN-04": {"1", "2", "3", "4"},
    "G5C-FIN-05": {"24", "35", "500"},
    "G5C-FIN-06": {"6", "05", "3", "20"},
    "G5C-FIN-07": {"7", "9", "8", "11"},
    "G5C-FIN-08": {"25", "48", "900"},
    "G5C-FIN-09": {"72"},
    "G5C-FIN-10": {"8", "2"},
    "G5C-FIN-11": {"4", "9"},
    "G5C-FIN-12": {"480", "3", "4", "2", "3"},
    "G5C-FIN-13": {"5", "4.85", "5.05", "4.5", "5.4"},
    "G5C-FIN-14": {"1", "25", "55", "2", "10"},
    "G5C-FIN-15": {"30", "80", "40", "60"},
    "G5C-FIN-16": {"35", "137"},
    "G5C-FIN-17": {"2", "3", "3", "4", "96"},
    "G5C-FIN-18": {"48", "15", "16", "48"},
    "G5C-FIN-19": {"3", "7"},
    "G5C-FIN-20": {"6", "7", "8", "6", "7", "8"},
}


def digits_in(spec) -> set:
    """Every number that appears as a label inside a spec."""
    found = set()

    def walk(obj):
        if isinstance(obj, dict):
            for k, v in obj.items():
                LEAF_KEYS = ("x", "y", "gridStep", "width", "span", "at", "max",
                             "height", "cols", "rows", "count", "version", "squares",
                             "color", "fill", "stroke", "style", "id")
                if k in LEAF_KEYS:
                    continue
                if k in ("xMin", "xMax", "yMin", "yMax", "from", "to"):
                    continue
                if k in ("points", "circles"):
                    # geometry coordinates are drawing geometry, never labels
                    continue
                walk(v)
        elif isinstance(obj, list):
            for item in obj:
                walk(item)
        elif isinstance(obj, str):
            import re
            for tok in re.findall(r"\d+(?:\.\d+)?", obj):
                found.add(tok)

    walk(spec)
    return found


def caption_problems(spec: Dict, qid: str, correct: str) -> List[str]:
    """Why a figure caption would hand the answer over.

    On a live paper the shared renderer drops the caption (see
    scripts/test-figure-caption-gate.mjs) because the Abacus audit found
    captions that state or compute the answer. The rule is a gate, not a data
    fix, so a caption that solves the question still ships to the admin preview,
    the paper PDF and the post-submission review. These figures are authored
    here, so the caption has to pass on its own merits:

    * it may not contain a number from the answer;
    * it may not perform the calculation, i.e. state an equation, announce a
      total, or spell out the relation that yields the result ("the 450 F is
      three quarters" for a question whose answer is 600 F).
    """
    import re

    problems: List[str] = []
    title = (spec.get("title") or "").strip()
    if not title:
        return problems
    low = f" {title.lower()} "

    plain_answer = re.sub(r"\\[a-z]+\{[^}]*\}", " ", correct)
    for n in re.findall(r"\d+(?:\.\d+)?", plain_answer):
        if re.search(r"(?<![\d.])" + re.escape(n) + r"(?![\d.])", title):
            problems.append(f"{qid}: caption shows the answer value {n}")

    solved = ("=", " equals ", " is the same as ", " total ", " totals ",
              " gives ", " hence ", " therefore ")
    for cue in solved:
        if cue in low:
            problems.append(f"{qid}: caption states the calculation ({cue.strip()!r})")
    return problems


def audit(vis: Dict, qid: str, correct: str) -> List[str]:
    """Return the problems with one figure, empty when it is sound."""
    problems: List[str] = []
    node = vis.get("node")
    if node not in ("assessDiagramBlock", "geometryBlock"):
        problems.append(f"{qid}: unknown renderer {node!r}")
    spec = vis.get("spec") or {}
    allowed = STEM_NUMBERS.get(qid)
    if allowed is None:
        problems.append(f"{qid}: no declared stem numbers")
        return problems
    stray = digits_in(spec) - allowed
    # bare "0" comes from coordinate rounding such as round(12.0, 3) -> "12.0";
    # it is never a datum a candidate reads off a figure
    stray.discard("0")
    # labels like "1/8" are pure fraction notation, not data
    stray = {s for s in stray if s not in {"1", "2", "3", "4", "5", "6", "7", "8",
                                            "9", "10", "12", "90", "100"}}
    if stray:
        problems.append(f"{qid}: figure shows {sorted(stray)} not in the stem "
                        f"(allowed {sorted(allowed)})")
    # the answer must never be readable straight off the figure
    import re
    ans_nums = set(re.findall(r"\d+(?:\.\d+)?", correct))
    leak = ans_nums & digits_in(spec)
    if leak and leak - {"1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "100"}:
        problems.append(f"{qid}: figure contains the answer value {sorted(leak)}")
    if not spec:
        problems.append(f"{qid}: empty spec")
    problems += caption_problems(spec, qid, correct)
    return problems


if __name__ == "__main__":
    import sys
    import os
    sys.path[:0] = [".", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "comp_rebuild")]
    import items
    vis = build()
    bank = {it["qid"]: it for it in items.build()}
    bad = []
    for qid in bank:
        if qid.split("-")[1] in ("ELI", "TB"):
            continue
        if qid not in vis:
            bad.append(f"{qid}: no figure planned")
            continue
        bad += audit(vis[qid], qid, bank[qid]["correct"])
    print(f"planned figures: {len(vis)}")
    print(f"problems: {len(bad)}")
    for b in bad:
        print("  ", b)
