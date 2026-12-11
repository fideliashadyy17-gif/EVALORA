"""Diagram library for the EVALORA Abacus question banks.

Every figure is drawn from the *question* state: it shows what the candidate
needs in order to reason, never the finished answer.  Nothing here prints a
worked solution, highlights a correct option, or marks the landing point of a
"count on" question.  Each generator returns an SVG string; the PDF builder
rasterises it so the same drawing is used consistently everywhere.

The library is pure (no I/O), deterministic, and covers the figure families the
banks need:

    number_line, place_value_chart, bar_model, base_ten_blocks, abacus_frame,
    clock, pattern_grid, venn2, fraction_bars, bar_chart, pictogram,
    coordinate_grid, triangle, right_triangle, cone, cuboid, polygon, angle,
    circle_angles, histogram, boxplot, flow_diagram, tree_diagram, dice_grid,
    interval_line, tangent_line, exponential_curve, parabola, real_number_tree

Every function takes a single ``spec`` dict so the generator modules can declare
a figure declaratively and the renderer stays stable.
"""
from __future__ import annotations

from math import cos, pi, sin, sqrt
from typing import Dict, List, Sequence, Tuple

FONT = "DejaVu Sans, Arial, Helvetica, sans-serif"

INK = "#16241c"
LINE = "#0a5c36"
ACCENT = "#c9a227"
GREY = "#6b7d72"
FILL = "#e9f0ea"
FILL2 = "#f5f3ec"

SVG_HEAD = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
    'width="{w}" height="{h}" font-family="{font}">'
)


def _svg(w: int, h: int, body: List[str]) -> str:
    head = SVG_HEAD.format(w=w, h=h, font=FONT)
    return head + "".join(body) + "</svg>"


def _text(x, y, s, size=14, anchor="middle", fill=INK, weight="normal", style=""):
    s = (
        str(s)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )
    return (
        f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="{anchor}" '
        f'fill="{fill}" font-weight="{weight}" {style}>{s}</text>'
    )


def _line(x1, y1, x2, y2, stroke=INK, width=2, dash=None, cap="round"):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    return (
        f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
        f'stroke="{stroke}" stroke-width="{width}" stroke-linecap="{cap}"{d}/>'
    )


def _circle(cx, cy, r, fill="none", stroke=INK, width=2, dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    return (
        f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="{fill}" '
        f'stroke="{stroke}" stroke-width="{width}"{d}/>'
    )


def _rect(x, y, w, h, fill="none", stroke=INK, width=1.6, rx=3):
    return (
        f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" '
        f'fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'
    )


def _poly(points: Sequence[Tuple[float, float]], fill=FILL, stroke=INK, width=2, close=True):
    d = " ".join(f"{x:.1f},{y:.1f}" for x, y in points)
    tag = "polygon" if close else "polyline"
    return f'<{tag} points="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'


def _path(d, fill="none", stroke=INK, width=2, dash=None):
    da = f' stroke-dasharray="{dash}"' if dash else ""
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"{da}/>'


def _arrow_defs(color=LINE):
    return (
        '<defs>'
        f'<marker id="arw" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" '
        f'markerHeight="7" orient="auto-start-reverse">'
        f'<path d="M 0 0 L 10 5 L 0 10 z" fill="{color}"/></marker>'
        "</defs>"
    )


# ── number line ────────────────────────────────────────────────────────────
def number_line(spec: Dict) -> str:
    """A graduated line with labelled ticks.

    spec: ticks=[(value,label|None)], span=(lo,hi), marks=[values], ask=[]
    ``ask`` renders an empty (unfilled) caret at a value – the question state –
    while ``marks`` renders a flag.  Nothing on a candidate paper uses ``answer``.
    """
    lo, hi = spec.get("span", (0, 10))
    w, h = spec.get("size", (640, 150))
    pad = 48
    ticks = spec["ticks"]
    y = 88

    def px(v):
        return pad + (v - lo) / (hi - lo) * (w - 2 * pad)

    body = [_arrow_defs(), _line(pad - 12, y, w - pad + 12, y, INK, 2.2)]
    for v, label in ticks:
        x = px(v)
        body.append(_line(x, y - 7, x, y + 7, INK, 2))
        if label is not None:
            body.append(_text(x, y + 26, label, 13))
    for v in spec.get("marks", []):
        x = px(v)
        body.append(_line(x, y, x, y - 26, ACCENT, 2.4))
        body.append(f'<polygon points="{x-6},{y-26} {x+6},{y-26} {x},{y-34}" fill="{ACCENT}"/>')
    for v in spec.get("ask", []):
        x = px(v)
        body.append(_path(f"M {x-17} {y-13} L {x} {y} L {x+17} {y-13}", "none", ACCENT, 2.4))
    if spec.get("axis_label"):
        body.append(_text(w - pad + 4, y - 12, spec["axis_label"], 12, "end", GREY))
    return _svg(w, h, body)


def interval_line(spec: Dict) -> str:
    """Real-line representation of an interval (union / intersection items)."""
    lo, hi = spec.get("span", (-6, 8))
    w, h = spec.get("size", (640, 160))
    pad = 50
    rows = spec.get("rows", [])  # {label, start, end, open_start, open_end}
    y0 = 60
    gap = 44

    def px(v):
        return pad + (v - lo) / (hi - lo) * (w - 2 * pad)

    body = [_arrow_defs()]
    body.append(_line(pad - 12, y0, w - pad + 12, y0, INK, 2))
    for v in range(int(lo), int(hi) + 1):
        x = px(v)
        body.append(_line(x, y0 - 5, x, y0 + 5, GREY, 1.4))
        body.append(_text(x, y0 + 22, v, 12, fill=GREY))
    for i, row in enumerate(rows):
        y = y0 + 44 + i * gap
        x1, x2 = px(row["start"]), px(row["end"])
        body.append(_line(x1, y, x2, y, row.get("color", LINE), 6, cap="butt"))
        for edge, x in (("open_start", x1), ("open_end", x2)):
            if row.get(edge):
                body.append(_circle(x, y, 6, "#ffffff", row.get("color", LINE), 2.4))
            else:
                body.append(_circle(x, y, 4.6, row.get("color", LINE), row.get("color", LINE), 1.5))
        body.append(_text(pad - 8, y + 5, row["label"], 13, "end", INK, "600"))
    return _svg(w, h + max(0, (len(rows) - 1) * 8), body)


# ── place value / base ten ─────────────────────────────────────────────────
def place_value_chart(spec: Dict) -> str:
    """A table of digit columns with an emphasis row (never the answer)."""
    cols: List[str] = spec["columns"]
    rows: List[List[str]] = spec["rows"]
    emph = set(spec.get("emphasise", []))
    w = spec.get("width", 30 + 92 * len(cols))
    h = 40 + 42 * (len(rows) + 1)
    body = []
    cw = (w - 24) / len(cols)
    # header
    body.append(_rect(12, 10, w - 24, 36, FILL))
    for j, c in enumerate(cols):
        body.append(_text(12 + cw * (j + 0.5), 34, c, 13.5, weight="600", fill=LINE))
    for i, row in enumerate(rows):
        y = 46 + i * 40
        if i in emph:
            body.append(_rect(12, y, w - 24, 40, "#fbf5df"))
        body.append(_line(12, y + 40, w - 12, y + 40, "#cfd8d2", 1))
        for j, cell in enumerate(row):
            body.append(_text(12 + cw * (j + 0.5), y + 27, cell, 16, weight="600" if j else "normal"))
    body.append(_rect(12, 10, w - 24, h - 20, "none", INK, 1.4, rx=6))
    return _svg(int(w), int(h), body)


def base_ten_blocks(spec: Dict) -> str:
    """Hundreds flats, ten-rods and ones for a place-value model."""
    hundreds = spec.get("hundreds", 0)
    tens = spec.get("tens", 0)
    ones = spec.get("ones", 0)
    w, h = 660, 210
    body = []
    x = 30
    for _ in range(hundreds):
        body.append(_rect(x, 46, 100, 100, FILL))
        for k in range(1, 10):
            body.append(_line(x + k * 10, 46, x + k * 10, 146, "#9db8a7", 1))
            body.append(_line(x, 46 + k * 10, x + 100, 46 + k * 10, "#9db8a7", 1))
        x += 118
    x += 8
    for _ in range(tens):
        body.append(_rect(x, 46, 14, 100, FILL))
        for k in range(1, 10):
            body.append(_line(x, 46 + k * 10, x + 14, 46 + k * 10, "#9db8a7", 1))
        x += 24
    x += 14
    for _ in range(ones):
        body.append(_rect(x, 128, 16, 18, FILL))
        x += 22
    body.append(_text(30, 34, "Hundreds", 13, "start", GREY, "600"))
    body.append(_text(660 - 30, 34, "Tens then ones", 13, "end", GREY, "600"))
    return _svg(w, h, body)


def abacus_frame(spec: Dict) -> str:
    """A small abacus row diagram: rods with beads, no value printed."""
    rods = spec.get("rods", 5)
    beads = spec.get("beads", [0] * rods)  # beads moved to the bar, per rod
    w = 80 + rods * 74
    h = 230
    body = [_rect(30, 34, w - 60, 168, FILL2, INK, 2, rx=8), _line(30, 96, w - 30, 96, INK, 3)]
    for i in range(rods):
        cx = 66 + i * 74
        body.append(_line(cx, 40, cx, 196, "#8a9a90", 2.4))
        for b in range(5):
            on_bar = b < beads[i]
            cy = 88 - b * 15 if on_bar else 118 + b * 15
            body.append(_circle(cx, cy, 11, ACCENT if on_bar else "#dfe7e1", INK, 1.6))
    return _svg(w, h, body)


def clock(spec: Dict) -> str:
    """Analogue clock at a given hour/minute (hand positions only)."""
    hh, mm = spec["hour"], spec.get("minute", 0)
    r = 78
    cx, cy = 100, 100
    body = [_circle(cx, cy, r, "#ffffff", INK, 2.4)]
    for i in range(12):
        a = pi / 2 - i * pi / 6
        x1, y1 = cx + 0.86 * r * cos(a), cy - 0.86 * r * sin(a)
        x2, y2 = cx + 0.96 * r * cos(a), cy - 0.96 * r * sin(a)
        body.append(_line(x1, y1, x2, y2, LINE, 2 if i % 3 == 0 else 1.2))
        body.append(_text(cx + 0.72 * r * cos(a), cy - 0.72 * r * sin(a) + 4, 12 if i == 0 else (i if i else 12), 13, fill=INK, weight="600"))
    am = pi / 2 - (hh % 12 + mm / 60) * pi / 6
    body.append(_line(cx, cy, cx + 0.46 * r * cos(am), cy - 0.46 * r * sin(am), INK, 5))
    amm = pi / 2 - mm * pi / 30
    body.append(_line(cx, cy, cx + 0.72 * r * cos(amm), cy - 0.72 * r * sin(amm), ACCENT, 3))
    body.append(_circle(cx, cy, 4, INK, INK, 1))
    return _svg(200, 200, body)


# ── patterns, grids, charts ────────────────────────────────────────────────
def pattern_grid(spec: Dict) -> str:
    """A dot / counter arrangement with a growing rule (no next term drawn)."""
    terms = spec.get("terms", [1, 3, 6, 10])
    w, h = 660, 190
    cell = 18
    body = []
    x = 34
    for i, n in enumerate(terms):
        # draw n dots in a triangle-ish lattice
        pts = []
        k = 0
        row = 1
        while len(pts) < n:
            for j in range(min(row, n - len(pts))):
                pts.append((j, row - 1))
            row += 1
        bw = max(row, 1) * cell
        for (dx, dy) in pts:
            body.append(_circle(x + dx * cell + bw / 2 - row * cell / 2 + 40, 150 - dy * cell, 6.4, ACCENT, INK, 1.3))
        body.append(_text(x + 40, 176, f"Term {i + 1}", 13, fill=GREY, weight="600"))
        if i < len(terms) - 1:
            body.append(_text(x + 84, 106, "…", 22, fill=GREY))
        x += 152
    body.append(_text(w - 24, 30, spec.get("caption", ""), 13, "end", GREY, "600"))
    return _svg(w, h, body)


def venn2(spec: Dict) -> str:
    """Two-set Venn diagram with region labels (cardinalities only)."""
    w, h = 560, 300
    cx1, cx2, cy, r = 205, 355, 150, 110
    body = [
        _circle(cx1, cy, r, "#eaf2ec80", LINE, 2.2),
        _circle(cx2, cy, r, "#fbf3d980", ACCENT, 2.2),
        _text(cx1 - 52, 46, spec.get("left", "A"), 16, weight="700", fill=LINE),
        _text(cx2 + 52, 46, spec.get("right", "B"), 16, weight="700", fill="#8a6d10"),
    ]
    labels = spec.get("regions", {})
    body.append(_text(148, cy + 6, labels.get("a", ""), 17, weight="600"))
    body.append(_text(cx1 + (cx2 - cx1) / 2, cy + 6, labels.get("both", ""), 17, weight="600"))
    body.append(_text(410, cy + 6, labels.get("b", ""), 17, weight="600"))
    body.append(_text(280, cy + r + 34, labels.get("outside", ""), 14, fill=GREY))
    if spec.get("universe"):
        body.append(_rect(40, 24, w - 80, h - 48, "none", GREY, 1.4, rx=10))
        body.append(_text(52, 44, "U", 14, "start", GREY, "700"))
    return _svg(w, h, body)


def fraction_bars(spec: Dict) -> str:
    """Stacked fraction bars, parts shaded, no equality stated."""
    bars: List[Dict] = spec["bars"]  # {parts, shaded, label}
    w = 640
    bh = 30
    gap = 34
    h = 30 + len(bars) * (bh + gap)
    body = []
    for i, bar in enumerate(bars):
        y = 20 + i * (bh + gap)
        body.append(_text(24, y + bh / 2 + 5, bar.get("label", ""), 13, "start", INK, "600"))
        x0 = 150
        bw = w - x0 - 46
        step = bw / bar["parts"]
        for j in range(bar["parts"]):
            fill = "#dff0e4" if j < bar["shaded"] else "#ffffff"
            body.append(_rect(x0 + j * step, y, step, bh, fill, LINE, 1.4, rx=0))
    return _svg(w, h, body)


def bar_chart(spec: Dict) -> str:
    """Vertical bar chart with axis labels; values may be hidden."""
    data: List[Tuple[str, float]] = spec["data"]
    w, h = spec.get("size", (640, 300))
    pad_l, pad_b, pad_t, pad_r = 62, 54, 28, 24
    top = spec.get("top") or max(v for _, v in data) * 1.15
    body = [_line(pad_l, pad_t, pad_l, h - pad_b, INK, 2), _line(pad_l, h - pad_b, w - pad_r, h - pad_b, INK, 2)]
    # gridlines
    for k in range(1, 6):
        y = h - pad_b - (h - pad_b - pad_t) * k / 5
        body.append(_line(pad_l, y, w - pad_r, y, "#dde4df", 1))
        body.append(_text(pad_l - 10, y + 4, f"{top * k / 5:.0f}", 11, "end", GREY))
    n = len(data)
    slot = (w - pad_l - pad_r) / n
    bw = slot * 0.56
    for i, (label, v) in enumerate(data):
        x = pad_l + slot * i + (slot - bw) / 2
        bh_px = (h - pad_b - pad_t) * v / top
        y = h - pad_b - bh_px
        body.append(_rect(x, y, bw, bh_px, FILL, LINE, 1.6, rx=2))
        body.append(_text(x + bw / 2, h - pad_b + 20, label, 12))
        if spec.get("show_values"):
            body.append(_text(x + bw / 2, y - 8, f"{v:g}", 12, weight="600"))
    if spec.get("y_label"):
        body.append(_text(18, pad_t + 8, spec["y_label"], 12, "start", GREY, "600",
                          'transform="rotate(-90 18 %d)"' % (pad_t + 8)))
    return _svg(w, h, body)


def pictogram(spec: Dict) -> str:
    """Pictogram with key; counts are read from the symbols, not printed."""
    rows: List[Tuple[str, int]] = spec["rows"]
    w = 620
    rh = 46
    h = 40 + rh * len(rows)
    body = [_text(620 - 20, 32, spec.get("key", "● = 2 children"), 13, "end", GREY, "600")]
    for i, (label, n) in enumerate(rows):
        y = 58 + i * rh
        body.append(_text(24, y + 6, label, 14, "start"))
        for k in range(n):
            body.append(_circle(190 + k * 34, y, 11, ACCENT, "#8a6d10", 1.2))
    return _svg(w, h, body)


def coordinate_grid(spec: Dict) -> str:
    """Cartesian grid with points/lines; optional shaded region."""
    lo, hi = spec.get("span", (-5, 5))
    size = spec.get("size", (420, 420))
    w, h = size
    pad = 40
    body = [_rect(pad, pad, w - 2 * pad, h - 2 * pad, "#fcfcfa", GREY, 1.2, rx=0)]

    def px(v):
        return pad + (v - lo) / (hi - lo) * (w - 2 * pad)

    def py(v):
        return h - pad - (v - lo) / (hi - lo) * (h - 2 * pad)

    for v in range(int(lo), int(hi) + 1):
        body.append(_line(px(v), pad, px(v), h - pad, "#e3e8e4", 1))
        body.append(_line(pad, py(v), w - pad, py(v), "#e3e8e4", 1))
    body.append(_line(pad, py(0), w - pad, py(0), INK, 1.8))
    body.append(_line(px(0), pad, px(0), h - pad, INK, 1.8))
    for v in range(int(lo), int(hi) + 1):
        if v:
            body.append(_text(px(v), py(0) + 17, v, 11, fill=GREY))
            body.append(_text(px(0) - 9, py(v) + 4, v, 11, "end", GREY))
    for poly in spec.get("polygons", []):
        pts = [(px(x), py(y)) for x, y in poly["points"]]
        body.append(_poly(pts, poly.get("fill", "#eaf2ec"), poly.get("stroke", LINE), 2))
    for seg in spec.get("segments", []):
        body.append(_line(px(seg["a"][0]), py(seg["a"][1]), px(seg["b"][0]), py(seg["b"][1]),
                          seg.get("color", LINE), seg.get("width", 2.4), seg.get("dash")))
    for pt in spec.get("points", []):
        x, y = px(pt["x"]), py(pt["y"])
        body.append(_circle(x, y, 4.6, INK, INK, 1))
        body.append(_text(x + pt.get("dx", 9), y + pt.get("dy", -9), pt["label"], 13, "start", INK, "700"))
    return _svg(w, h, body)


# ── geometry ───────────────────────────────────────────────────────────────
def triangle(spec: Dict) -> str:
    """Labelled triangle with optional cevian, parallel line and angles."""
    pts = spec["points"]  # {A:(x,y), ...} in SVG pixel space
    w, h = spec.get("size", (520, 340))
    order = spec.get("order", list(pts.keys())[:3])
    body = [_poly([pts[k] for k in order], spec.get("fill", FILL), INK, 2.2)]
    for k, (x, y) in pts.items():
        body.append(_circle(x, y, 4.2, INK, INK, 1))
        body.append(_text(x + spec.get("label_dx", {}).get(k, 0), y + spec.get("label_dy", {}).get(k, -10),
                          k, 15, weight="700"))
    for seg in spec.get("segments", []):
        (x1, y1), (x2, y2) = seg["a"], seg["b"]
        body.append(_line(x1, y1, x2, y2, seg.get("color", LINE), seg.get("width", 2), seg.get("dash")))
    for lbl in spec.get("lengths", []):
        body.append(_text(lbl["x"], lbl["y"], lbl["t"], 13, lbl.get("anchor", "middle"), INK, "600"))
    for ang in spec.get("angle_marks", []):
        body.append(_text(ang["x"], ang["y"], ang["t"], 12.5, ang.get("anchor", "middle"), "#8a6d10", "700"))
    for right in spec.get("right_angles", []):
        x, y, sx, sy = right  # vertex and direction of the two legs
        s = 14
        body.append(_path(f"M {x+sx*s} {y} L {x+sx*s} {y+sy*s} L {x} {y+sy*s}", "none", INK, 1.6))
    for arc in spec.get("angle_arcs", []):
        x, y, r, a1, a2 = arc
        x1, y1 = x + r * cos(a1), y - r * sin(a1)
        x2, y2 = x + r * cos(a2), y - r * sin(a2)
        body.append(_path(f"M {x1:.1f} {y1:.1f} A {r} {r} 0 0 0 {x2:.1f} {y2:.1f}", "none", ACCENT, 2))
    return _svg(w, h, body)


def right_triangle(spec: Dict) -> str:
    """Right triangle for Pythagoras / trigonometry, with side labels."""
    w, h = spec.get("size", (460, 320))
    a, b = spec.get("legs", (5, 3))  # horizontal, vertical (proportional)
    scale = spec.get("scale", 60)
    ox, oy = spec.get("origin", (90, 250))
    bx, by = ox + a * scale, oy
    tx, ty = ox, oy - b * scale
    body = [_poly([(ox, oy), (bx, by), (tx, ty)], spec.get("fill", FILL), INK, 2.2)]
    body.append(_path(f"M {ox+16} {oy} L {ox+16} {oy-16} L {ox} {oy-16}", "none", INK, 1.5))
    body.append(_text(bx + 12, by + 6, spec.get("labels", {}).get("b", ""), 14, "start", INK, "700"))
    body.append(_text(ox - 12, ty - 6, spec.get("labels", {}).get("a", ""), 14, "end", INK, "700"))
    body.append(_text((ox + bx) / 2 + 10, (oy + ty) / 2 - 6, spec.get("labels", {}).get("c", ""), 14, "start", INK, "700"))
    for ang in spec.get("angles", []):
        body.append(_text(ang["x"], ang["y"], ang["t"], 13, "middle", "#8a6d10", "700"))
    return _svg(w, h, body)


def cone(spec: Dict) -> str:
    """Cone with radius/height markers, apex angle optional."""
    w, h = spec.get("size", (360, 300))
    cx, apex_y, base_y = w / 2, 46, 240
    r = spec.get("r", 86)
    body = [
        f'<ellipse cx="{cx}" cy="{base_y}" rx="{r}" ry="26" fill="{FILL}" stroke="{INK}" stroke-width="2"/>',
        _line(cx, apex_y, cx - r, base_y, INK, 2),
        _line(cx, apex_y, cx + r, base_y, INK, 2),
        _line(cx, apex_y, cx, base_y, GREY, 1.6, "6 5"),
        _line(cx, base_y, cx + r, base_y, ACCENT, 2),
        _text(cx + r / 2, base_y + 20, spec.get("labels", {}).get("r", "r"), 13, "middle", "#8a6d10", "700"),
        _text(cx + 8, (apex_y + base_y) / 2, spec.get("labels", {}).get("h", "h"), 13, "start", GREY, "700"),
    ]
    if spec.get("slant"):
        body.append(_line(cx, apex_y - 22, cx, apex_y, INK, 2))
        body.append(_text(cx + 12, apex_y - 26, spec["slant"], 12, "start", GREY, "600"))
    return _svg(w, h, body)


def cuboid(spec: Dict) -> str:
    """Cuboid / cube with three labelled dimensions and a hidden-edge ghost."""
    w, h = spec.get("size", (460, 320))
    dx, dy = spec.get("dxdy", (70, 52))
    a, b, c = spec.get("dims", (180, 110, 120))
    ox, oy = spec.get("origin", (96, 236))
    # front face
    f = [(ox, oy), (ox + a, oy), (ox + a, oy - b), (ox, oy - b)]
    t = [(x + dx, y - dy) for x, y in f]
    body = [_poly(f, FILL, INK, 2), _poly(t, FILL2, INK, 2)]
    body.append(_poly([f[1], t[1], t[2], f[2]], "#eef4ef", INK, 2))
    body.append(_poly([f[3], t[3], t[2], f[2]], "#f7f5ea", INK, 2))
    # ghost hidden edges
    body.append(_line(f[0][0], f[0][1], t[0][0], t[0][1], GREY, 1.4, "5 5"))
    body.append(_line(t[0][0], t[0][1], t[1][0], t[1][1], GREY, 1.4, "5 5"))
    body.append(_line(t[0][0], t[0][1], t[3][0], t[3][1], GREY, 1.4, "5 5"))
    lab = spec.get("labels", {})
    body.append(_text((f[0][0] + f[1][0]) / 2, f[0][1] + 20, lab.get("a", ""), 13, "middle", INK, "700"))
    body.append(_text(f[1][0] + 22, (f[1][1] + f[2][1]) / 2 + 4, lab.get("b", ""), 13, "start", INK, "700"))
    body.append(_text(t[3][0] + 6, t[3][1] - 12, lab.get("c", ""), 13, "start", INK, "700"))
    return _svg(w, h, body)


def plan_figure(spec: Dict) -> str:
    """A labelled plan: one or more rectangles, optionally nested.

    Built for the primary-geometry strands — the perimeter of a square or a
    rectangle, and the perimeter of a rectangular plot with a building inside.
    Only lengths that the question actually states are drawn; a side whose
    length the candidate must deduce stays unlabelled, so the figure can never
    hand over the answer.
    """
    shapes: List[Dict] = spec.get("shapes", [])
    w, h = spec.get("size", (600, 300))
    pad = 46
    if not shapes:
        return _svg(w, h, [])
    xs = [sh["x"] for sh in shapes] + [sh["x"] + sh["w"] for sh in shapes]
    ys = [sh["y"] for sh in shapes] + [sh["y"] + sh["h"] for sh in shapes]
    minx, maxx = min(xs), max(xs)
    miny, maxy = min(ys), max(ys)
    spanx = max(maxx - minx, 1)
    spany = max(maxy - miny, 1)
    scale = min((w - 2 * pad) / spanx, (h - 2 * pad) / spany)

    def X(v):
        return pad + (v - minx) * scale

    def Y(v):
        return h - pad - (v - miny) * scale

    body: List[str] = []
    for sh in shapes:
        x0, y0 = X(sh["x"]), Y(sh["y"] + sh["h"])
        bw, bh = sh["w"] * scale, sh["h"] * scale
        body.append(_rect(x0, y0, bw, bh, sh.get("fill", "#ffffff"), sh.get("stroke", INK),
                          sh.get("width", 2.0), rx=0))
        unit = sh.get("unit", "m")
        if sh.get("label_top"):
            body.append(_text(x0 + bw / 2, y0 - 9, sh["label_top"], 14, fill=INK, weight="700"))
        if sh.get("label_bottom"):
            body.append(_text(x0 + bw / 2, y0 + bh + 20, sh["label_bottom"], 14, fill=INK, weight="700"))
        if sh.get("label_left"):
            body.append(_text(x0 - 10, y0 + bh / 2 + 5, sh["label_left"], 14, anchor="end",
                              fill=INK, weight="700"))
        if sh.get("label_right"):
            body.append(_text(x0 + bw + 10, y0 + bh / 2 + 5, sh["label_right"], 14, anchor="start",
                              fill=INK, weight="700"))
        if sh.get("inner"):
            body.append(_text(x0 + bw / 2, y0 + bh / 2 + 5, sh["inner"], 13, fill=GREY, weight="600"))
        if sh.get("label_inner_bottom"):
            body.append(_text(x0 + bw / 2, y0 + bh + 17, sh["label_inner_bottom"], 13,
                              fill=GREY, weight="700"))
        if sh.get("tick_marks") and sh.get("label_right") is None:
            # right-angle ticks make "rectangle" explicit without stating a length
            body.append(_path(f"M {x0 + bw} {y0} l -10 0 l 0 10", stroke=GREY, width=1.4))
    if spec.get("caption"):
        body.append(_text(w / 2, h - 12, spec["caption"], 13, "middle", GREY, "600"))
    return _svg(w, h, body)


def polygon(spec: Dict) -> str:
    """Regular polygon, with radius/apothem/centre markers."""
    n = spec.get("n", 6)
    r = spec.get("r", 110)
    w, h = spec.get("size", (340, 340))
    cx, cy = w / 2, h / 2 + 6
    start = spec.get("rotate", pi / 2)
    pts = [(cx + r * cos(start + 2 * pi * k / n), cy - r * sin(start + 2 * pi * k / n)) for k in range(n)]
    body = [_poly(pts, spec.get("fill", FILL), INK, 2.2), _circle(cx, cy, 3.4, INK, INK, 1)]
    if spec.get("radius"):
        body.append(_line(cx, cy, pts[0][0], pts[0][1], ACCENT, 2))
        body.append(_text((cx + pts[0][0]) / 2 + 8, (cy + pts[0][1]) / 2, spec.get("radius_label", "R"), 13, "start", "#8a6d10", "700"))
    if spec.get("apothem"):
        mx, my = (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2
        body.append(_line(cx, cy, mx, my, GREY, 1.6, "6 5"))
        body.append(_text((cx + mx) / 2 - 10, (cy + my) / 2 + 14, spec.get("apothem_label", "a"), 13, "end", GREY, "700"))
    if spec.get("label_vertices"):
        for k, (x, y) in enumerate(pts):
            body.append(_text(x, y - 12, "ABCDEFGH"[k], 13, weight="700"))
    return _svg(w, h, body)


def angle(spec: Dict) -> str:
    """An angle with a protractor arcing mark and one label."""
    w, h = spec.get("size", (360, 260))
    vx, vy = 90, 200
    deg = spec.get("degrees", 60)
    ln = spec.get("length", 220)
    a = deg * pi / 180
    p2 = (vx + ln, vy)
    p3 = (vx + ln * cos(a), vy - ln * sin(a))
    body = [
        _line(vx, vy, *p2, INK, 2.2),
        _line(vx, vy, *p3, INK, 2.2),
        _path(f"M {vx+58} {vy} A 58 58 0 0 0 {vx+58*cos(a):.1f} {vy-58*sin(a):.1f}", "none", ACCENT, 2),
        _text(vx + 74 * cos(a / 2), vy - 74 * sin(a / 2) + 5, spec.get("label", ""), 14, "middle", "#8a6d10", "700"),
        _text(vx - 12, vy + 6, spec.get("vertex", "O"), 14, "middle", INK, "700"),
        _text(p2[0] + 10, p2[1] + 6, spec.get("arm1", "A"), 14, "start", INK, "700"),
        _text(p3[0] - 6, p3[1] - 8, spec.get("arm2", "B"), 14, "middle", INK, "700"),
    ]
    return _svg(w, h, body)


def circle_angles(spec: Dict) -> str:
    """Central angle and inscribed angle on one circle."""
    w, h = spec.get("size", (380, 360))
    cx, cy, r = w / 2, h / 2 + 6, spec.get("r", 118)
    a1 = spec.get("central_start", 2.6)
    a2 = spec.get("central_end", 0.6)
    p1 = (cx + r * cos(a1), cy - r * sin(a1))
    p2 = (cx + r * cos(a2), cy - r * sin(a2))
    body = [_circle(cx, cy, r, "#ffffff", INK, 2),
            _line(cx, cy, *p1, LINE, 2), _line(cx, cy, *p2, LINE, 2),
            _path(f"M {cx+42*cos(a1):.1f} {cy-42*sin(a1):.1f} A 42 42 0 0 0 {cx+42*cos(a2):.1f} {cy-42*sin(a2):.1f}", "none", ACCENT, 2),
            _text(cx + 60 * cos((a1 + a2) / 2), cy - 60 * sin((a1 + a2) / 2) + 5, spec.get("central_label", ""), 13, "middle", "#8a6d10", "700"),
            _circle(*p1, 4.4, INK, INK, 1), _circle(*p2, 4.4, INK, INK, 1),
            _text(p1[0] + 12, p1[1] - 8, "A", 14, weight="700"),
            _text(p2[0] + 12, p2[1] - 8, "B", 14, weight="700"),
            _text(cx + 6, cy + 6, "O", 14, "middle", INK, "700")]
    if spec.get("inscribed"):
        ang = spec["inscribed"]
        p3 = (cx + r * cos(ang), cy - r * sin(ang))
        body.append(_line(*p3, *p1, LINE, 2))
        body.append(_line(*p3, *p2, LINE, 2))
        body.append(_circle(*p3, 4.4, INK, INK, 1))
        body.append(_text(p3[0] + 12, p3[1] + 14, "C", 14, weight="700"))
        body.append(_text(p3[0] - 34, p3[1] + 10, spec.get("inscribed_label", ""), 13, "middle", "#8a6d10", "700"))
    return _svg(w, h, body)


def histogram(spec: Dict) -> str:
    """Equal-width histogram with hidden frequencies (read from the bars)."""
    values: List[int] = spec["values"]
    w, h = spec.get("size", (620, 300))
    pad_l, pad_b, pad_t = 60, 48, 24
    top = max(values) * 1.2
    body = [_line(pad_l, pad_t, pad_l, h - pad_b, INK, 2), _line(pad_l, h - pad_b, w - 24, h - pad_b, INK, 2)]
    slot = (w - pad_l - 24) / len(values)
    for i, v in enumerate(values):
        bh = (h - pad_b - pad_t) * v / top
        body.append(_rect(pad_l + i * slot + 4, h - pad_b - bh, slot - 8, bh, FILL, LINE, 1.5, rx=1))
        body.append(_text(pad_l + i * slot + slot / 2, h - pad_b + 20, f"{spec.get('labels', [])[i]}", 12))
        if spec.get("show_values"):
            body.append(_text(pad_l + i * slot + slot / 2, h - pad_b - bh - 7, v, 12, weight="600"))
    if spec.get("x_title"):
        body.append(_text(w - 24, h - 8, spec["x_title"], 12, "end", GREY, "600"))
    if spec.get("y_title"):
        body.append(_text(20, pad_t + 6, spec["y_title"], 12, "start", GREY, "600",
                          'transform="rotate(-90 20 %d)"' % (pad_t + 6)))
    return _svg(w, h, body)


def boxplot(spec: Dict) -> str:
    """Comparative box plots on a shared axis (shape only, no key values)."""
    w, h = spec.get("size", (620, 260))
    lo, hi = spec["span"]
    pad = 56
    rows = spec["rows"]  # {label, min, q1, med, q3, max}

    def px(v):
        return pad + (v - lo) / (hi - lo) * (w - 2 * pad)

    body = [_line(pad - 16, 196, w - pad + 16, 196, INK, 1.6)]
    step = (hi - lo) / 10
    v = lo
    while v <= hi + 1e-9:
        body.append(_line(px(v), 191, px(v), 201, GREY, 1.2))
        body.append(_text(px(v), 218, f"{v:g}", 11, fill=GREY))
        v += step
    for i, row in enumerate(rows):
        y = 60 + i * 76
        body.append(_line(px(row["min"]), y, px(row["max"]), y, INK, 1.8))
        body.append(_line(px(row["min"]), y - 10, px(row["min"]), y + 10, INK, 1.8))
        body.append(_line(px(row["max"]), y - 10, px(row["max"]), y + 10, INK, 1.8))
        body.append(_rect(px(row["q1"]), y - 18, px(row["q3"]) - px(row["q1"]), 36, FILL, LINE, 1.8, rx=2))
        body.append(_line(px(row["med"]), y - 18, px(row["med"]), y + 18, ACCENT, 2.6))
        body.append(_text(pad - 10, y + 5, row["label"], 13, "end", INK, "600"))
    return _svg(w, h, body)


# ── logical / probability figures ──────────────────────────────────────────
def flow_diagram(spec: Dict) -> str:
    """An input–rule–output machine (rule visible, output asked)."""
    w, h = spec.get("size", (620, 220))
    body = [
        _rect(36, 74, 120, 74, FILL2, INK, 2, rx=10),
        _text(96, 104, spec.get("input_label", "Input"), 13, fill=GREY, weight="600"),
        _text(96, 132, spec.get("input", "n"), 20, weight="700"),
        _line(156, 111, 238, 111, LINE, 2.4),
        _path("M 232 105 L 244 111 L 232 117", "none", LINE, 2.4),
        _rect(244, 58, 172, 106, "#eaf2ec", LINE, 2.2, rx=12),
        _text(330, 96, spec.get("rule", "× 3 + 1"), 20, weight="700", fill=LINE),
        _text(330, 126, spec.get("rule_title", "rule"), 12, fill=GREY, weight="600"),
        _line(416, 111, 496, 111, LINE, 2.4),
        _path("M 490 105 L 502 111 L 490 117", "none", LINE, 2.4),
        _rect(502, 74, 100, 74, FILL2, INK, 2, rx=10),
        _text(552, 104, spec.get("output_label", "Output"), 13, fill=GREY, weight="600"),
        _text(552, 132, spec.get("output", "?"), 20, weight="700"),
    ]
    return _svg(w, h, body)


def tree_diagram(spec: Dict) -> str:
    """Two-stage probability tree with branch labels only (no products)."""
    w, h = spec.get("size", (640, 340))
    x0, y0 = 58, h / 2
    x1, x2 = 268, 540
    branches = spec["branches"]  # first: [(label, p)], second: {stage1_label: [(label,p)]}
    first: List[Tuple[str, str]] = spec["first"]
    second: Dict[str, List[Tuple[str, str]]] = spec["second"]
    ys = [h * (i + 1) / (len(first) + 1) for i in range(len(first))]
    body = [_circle(x0, y0, 5, INK, INK, 1)]
    for i, (label, _p) in enumerate(first):
        y1 = ys[i]
        body.append(_line(x0, y0, x1, y1, LINE, 2))
        body.append(_text((x0 + x1) / 2, (y0 + y1) / 2 - 8 if y1 < y0 else (y0 + y1) / 2 + 18, label, 13, "middle", "#8a6d10", "700"))
        body.append(_circle(x1, y1, 5, INK, INK, 1))
    offset = 0
    for i, (label, _p) in enumerate(first):
        subs = second.get(label, [])
        base = ys[i]
        spread = 46
        centre = base + (len(subs) - 1) * spread / 2 * (1 if base < h / 2 else -1)
        for j, (slabel, _sp) in enumerate(subs):
            y2 = centre - j * spread * (1 if base < h / 2 else -1)
            body.append(_line(x1, base, x2, y2, GREY, 1.6))
            body.append(_text((x1 + x2) / 2 + 8, (base + y2) / 2 + 4, slabel, 12, "middle", GREY, "600"))
            body.append(_circle(x2, y2, 4, GREY, GREY, 1))
        offset += 1
    body.append(_text(24, 30, spec.get("stage1", "Stage 1"), 12, "start", GREY, "700"))
    body.append(_text(x1 - 10, 30, spec.get("stage2", "Stage 2"), 12, "start", GREY, "700"))
    return _svg(w, h, body)


def dice_grid(spec: Dict) -> str:
    """Sample space of two dice with selected cells shaded (subset only)."""
    w = spec.get("size", (420,))
    w = w[0] if isinstance(w, tuple) else 420
    cell = (w - 90) / 6
    h = 66 + cell * 6
    body = []
    ox, oy = 66, 54
    shade = set(map(tuple, spec.get("shade", [])))
    for i in range(6):
        for j in range(6):
            x, y = ox + j * cell, oy + i * cell
            fill = "#f6e7b6" if (i + 1, j + 1) in shade else "#ffffff"
            body.append(_rect(x, y, cell, cell, fill, "#b9c6bd", 1, rx=0))
            body.append(_text(x + cell / 2, y + cell / 2 + 5, f"{i+1},{j+1}", 11, fill=GREY))
    for j in range(6):
        body.append(_text(ox + j * cell + cell / 2, oy - 12, str(j + 1), 13, weight="700"))
    for i in range(6):
        body.append(_text(ox - 14, oy + i * cell + cell / 2 + 5, str(i + 1), 13, weight="700"))
    body.append(_text(ox - 34, oy + cell * 3, spec.get("axis_y", "Die 1"), 12, "middle", GREY, "700",
                      'transform="rotate(-90 %d %d)"' % (ox - 34, int(oy + cell * 3))))
    body.append(_text(ox + cell * 3, oy + cell * 6 + 28, spec.get("axis_x", "Die 2"), 12, "middle", GREY, "700"))
    return _svg(int(w), int(h), body)


def tangent_line(spec: Dict) -> str:
    """Curve with a tangent at a marked point (graph interpretation)."""
    w, h = spec.get("size", (460, 320))
    pad = 40
    lo, hi = spec.get("span", (-1, 4))
    f = spec.get("f", lambda x: x * x)
    pts = []
    steps = 90
    ymax = max(f(lo + (hi - lo) * k / steps) for k in range(steps + 1)) * 1.1 or 1

    def px(x):
        return pad + (x - lo) / (hi - lo) * (w - 2 * pad)

    def py(y):
        return h - pad - y / ymax * (h - 2 * pad)

    for k in range(steps + 1):
        x = lo + (hi - lo) * k / steps
        pts.append(f"{px(x):.1f},{py(f(x)):.1f}")
    body = [_line(pad, h - pad, w - pad, h - pad, INK, 1.6), _line(px(0), pad, px(0), h - pad, INK, 1.6)]
    body.append(f'<polyline points="{" ".join(pts)}" fill="none" stroke="{LINE}" stroke-width="2.6"/>')
    for seg in spec.get("tangents", []):
        x1, y1, x2, y2 = seg
        body.append(_line(px(x1), py(y1), px(x2), py(y2), ACCENT, 2.2, "7 5"))
    for pt in spec.get("points", []):
        body.append(_circle(px(pt["x"]), py(pt["y"]), 4.6, INK, INK, 1))
        body.append(_text(px(pt["x"]) + 10, py(pt["y"]) - 9, pt.get("label", ""), 13, "start", INK, "700"))
    body.append(_text(w - pad, h - pad - 6, spec.get("x_label", "x"), 12, "end", GREY, "600"))
    return _svg(w, h, body)


def parabola(spec: Dict) -> str:
    """Parabola from its factorised or vertex form with marked features."""
    w, h = spec.get("size", (460, 330))
    f = spec["f"]
    span = spec.get("span", (-2, 5))
    pad = 42
    lo, hi = span
    ys = [f(lo + (hi - lo) * k / 80) for k in range(81)]
    ymin, ymax = min(min(ys), 0), max(max(ys), 1)
    ymin = min(ymin, spec.get("ymin", ymin))

    def px(x):
        return pad + (x - lo) / (hi - lo) * (w - 2 * pad)

    def py(y):
        return h - pad - (y - ymin) / (ymax - ymin) * (h - 2 * pad)

    pts = [f"{px(lo + (hi-lo)*k/120):.1f},{py(f(lo+(hi-lo)*k/120)):.1f}" for k in range(121)]
    body = [_line(pad, py(0), w - pad, py(0), INK, 1.6), _line(px(0), pad, px(0), h - pad, INK, 1.6)]
    body.append(f'<polyline points="{" ".join(pts)}" fill="none" stroke="{LINE}" stroke-width="2.6"/>')
    for pt in spec.get("points", []):
        body.append(_circle(px(pt["x"]), py(pt["y"]), 4.6, ACCENT, INK, 1))
        body.append(_text(px(pt["x"]) + 10, py(pt["y"]) - 10, pt.get("label", ""), 13, "start", INK, "700"))
    if spec.get("axis_dashed") is not None:
        ax = spec["axis_dashed"]
        body.append(_line(px(ax), pad, px(ax), h - pad, ACCENT, 1.6, "6 5"))
    return _svg(w, h, body)


def exponential_curve(spec: Dict) -> str:
    """Growth / decay curve with the y-intercept marked but unlabelled."""
    w, h = spec.get("size", (460, 300))
    base = spec.get("base", 1.5)
    span = spec.get("span", (-3, 3))
    pad = 42
    lo, hi = span
    vals = [base ** x for x in [lo + (hi - lo) * k / 100 for k in range(101)]]
    ymax = max(vals) * 1.05

    def px(x):
        return pad + (x - lo) / (hi - lo) * (w - 2 * pad)

    def py(y):
        return h - pad - y / ymax * (h - 2 * pad)

    pts = [f"{px(lo + (hi-lo)*k/120):.1f},{py(base**(lo+(hi-lo)*k/120)):.1f}" for k in range(121)]
    body = [_line(pad, py(0), w - pad, py(0), INK, 1.6), _line(px(0), pad, px(0), h - pad, INK, 1.6)]
    body.append(f'<polyline points="{" ".join(pts)}" fill="none" stroke="{LINE}" stroke-width="2.6"/>')
    body.append(_circle(px(0), py(1), 4.4, ACCENT, INK, 1))
    body.append(_text(px(0) + 10, py(1) - 10, spec.get("intercept_label", ""), 13, "start", INK, "700"))
    for seg in spec.get("segments", []):
        body.append(_line(px(seg[0]), py(seg[1]), px(seg[2]), py(seg[3]), ACCENT, 1.6, "6 5"))
    return _svg(w, h, body)


def real_number_tree(spec: Dict) -> str:
    """Nested sets R ⊃ Q ⊃ Z ⊃ N with irrational numbers placed outside Q."""
    w, h = spec.get("size", (560, 330))
    body = [
        _rect(20, 20, 380, 290, "#fbfaf5", GREY, 1.8, rx=14),
        _text(36, 44, "ℝ  Real numbers", 14, "start", INK, "700"),
        _rect(42, 62, 290, 214, "#eef4ee", LINE, 1.8, rx=12),
        _text(56, 84, "ℚ  Rational", 13, "start", LINE, "700"),
        _rect(62, 100, 228, 106, "#f7f2dc", ACCENT, 1.8, rx=10),
        _text(74, 120, "ℤ  Integers", 13, "start", "#8a6d10", "700"),
        _rect(84, 136, 150, 52, "#ffffff", LINE, 1.6, rx=8),
        _text(96, 158, "ℕ  Natural", 12.5, "start", LINE, "700"),
        _text(96, 176, "1, 2, 3, …", 11.5, "start", GREY),
        _text(74, 202, "… −2, −1, 0", 11.5, "start", GREY),
        _text(150, 266, "½, 0.75, −3/7, …", 11.5, "middle", LINE),
        _text(410, 96, "Irrational", 13, "start", INK, "700"),
        _text(410, 118, spec.get("irrational_examples", "√2, π, √3"), 12, "start", GREY),
        _text(410, 140, "…not in ℚ", 12, "start", GREY),
    ]
    return _svg(w, h, body)


def dot_pair(spec: Dict) -> str:
    """Two small dot groups separated by a “+” — the addition-as-union model."""
    a = spec.get("left", 1)
    b = spec.get("right", 1)
    w, h = 520, 190
    body = []
    # first group: up to 5 in a row, otherwise two rows
    def group(ox: int, n: int, colour: str):
        items = []
        per_row = 5
        for k in range(n):
            row, col = divmod(k, per_row)
            items.append(_circle(ox + col * 40, 122 - row * 40, 14, colour, INK, 2))
        return items
    size = 40 * 5
    body += group(40, a, ACCENT)
    if b > 0:
        body.append(_text(40 + size + 34, 118, "+", 40, weight="700", fill=LINE))
        body += group(40 + size + 92, b, "#8fc7a6")
    body.append(_text(w / 2, 40, spec.get("caption", ""), 14, fill=GREY, weight="600"))
    return _svg(w, h, body)


REGISTRY = {
    "plan_figure": plan_figure,
    "dot_pair": dot_pair,
    "number_line": number_line,
    "interval_line": interval_line,
    "place_value_chart": place_value_chart,
    "base_ten_blocks": base_ten_blocks,
    "abacus_frame": abacus_frame,
    "clock": clock,
    "pattern_grid": pattern_grid,
    "venn2": venn2,
    "fraction_bars": fraction_bars,
    "bar_chart": bar_chart,
    "pictogram": pictogram,
    "coordinate_grid": coordinate_grid,
    "triangle": triangle,
    "right_triangle": right_triangle,
    "cone": cone,
    "cuboid": cuboid,
    "polygon": polygon,
    "angle": angle,
    "circle_angles": circle_angles,
    "histogram": histogram,
    "boxplot": boxplot,
    "flow_diagram": flow_diagram,
    "tree_diagram": tree_diagram,
    "dice_grid": dice_grid,
    "tangent_line": tangent_line,
    "parabola": parabola,
    "exponential_curve": exponential_curve,
    "real_number_tree": real_number_tree,
}


def render(kind: str, spec: Dict) -> str:
    if kind not in REGISTRY:
        raise KeyError(f"unknown figure kind: {kind}")
    return REGISTRY[kind](spec)
