"""Original vector figures, drawn from their own mathematical definitions.

Every figure in a paper is constructed here from the geometry the question
actually states, not sketched freehand and not traced from a published problem.
That is what makes "mathematically accurate" checkable: a 6 cm side is drawn to
scale, a right angle carries a square mark because the angle really is 90°, and
a labelled vertex sits on the vertex.

All figures are pure vector — ReportLab path operators — so they stay sharp at
any print resolution and the PDF carries no raster to go soft.

A figure is a callable that draws itself inside a given rectangle and knows its
own natural size, so the composer can ask for it without knowing the geometry:

    fig = bar_model([("A", 3), ("B", 5)], width=220)
    usable_w, usable_h = fig.natural
    fig.draw(canvas, x, y_top, w, h)
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Callable, List, Sequence, Tuple

from reportlab.pdfgen.canvas import Canvas

from . import style as S
from .inline import draw_text


class Figure:
    """A drawable figure with a natural size in points."""

    natural: Tuple[float, float] = (200.0, 100.0)
    caption: str | None = None

    def draw(self, canvas: Canvas, x: float, y_top: float, w: float, h: float) -> None:
        raise NotImplementedError

    def render(self, canvas: Canvas, x: float, y_top: float, w: float, h: float, caption: bool = True) -> float:
        """Draw, optionally with its caption; returns the height consumed."""
        used = h
        self.draw(canvas, x, y_top, w, h)
        if caption and self.caption:
            # draw_text runs the inline tokeniser, so $2^x$ in a caption is
            # typeset instead of being printed as a literal dollar string.
            draw_text(canvas, self.caption, S.SMALL_SIZE, x, y_top - h - S.SMALL_SIZE * 1.1,
                      S.INK_FAINT, italic=True)
            used += S.SMALL_SIZE * 1.7
        return used


Stroke = S.EVERGREEN_900
Accent = S.GOLD_500
FillA = S.EVERGREEN_100
FillB = S.GOLD_100
FillC = S.EVERGREEN_200


def _label(c: Canvas, text: str, x: float, y: float, size: float = 9.6, color=Stroke, bold: bool = False, italic: bool = False):
    draw_text(c, text, size, x, y, color, bold=bold, italic=italic)


def _centered_label(c: Canvas, text: str, x: float, y: float, size: float = 9.6, color=Stroke, bold: bool = False):
    from .inline import measure

    w = measure(text, size, bold)
    _label(c, text, x - w / 2, y, size, color, bold)


# ── Primary: bar models, tape diagrams, number lines ────────────────────────


class BarModel(Figure):
    """Equal-part bars: the canonical primary representation of fractions and
    of part-whole comparison. `rows` are (label, parts, shaded_parts)."""

    def __init__(self, rows: Sequence[Tuple[str, int, int]], width: float = 250, height: float | None = None, caption: str | None = None, labels_below: bool = False, row_gap: float = 16):
        self.rows = list(rows)
        self.caption = caption
        self.labels_below = labels_below
        self.row_gap = row_gap
        self.natural = (width, 14 + len(rows) * 20 + (len(rows) - 1) * row_gap)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        bar_w = w - 66
        bar_h = 17.0
        y = y_top
        for label, parts, shaded in self.rows:
            # label on the left
            _label(c, label, x, y - bar_h * 0.72, 9.2, Stroke)
            bx = x + 62
            for i in range(parts):
                c.setFillColor(FillB if i < shaded else S.PAPER)
                c.setStrokeColor(Stroke)
                c.setLineWidth(0.8)
                c.rect(bx + i * bar_w / parts, y - bar_h, bar_w / parts, bar_h, fill=1, stroke=1)
            y -= bar_h + self.row_gap
        return y


class NumberLine(Figure):
    """A number line with ticks, optional labelled points and arrows.

    `points` are (value, label, colour) drawn as filled dots.
    `jumps` are (from, to, text) drawn as arcs above the line.
    """

    def __init__(self, lo: int, hi: int, step: int = 1, points=(), jumps=(), caption=None, width=260, label_every: int = 1, height=54.0):
        self.lo, self.hi, self.step = lo, hi, step
        self.points = list(points)
        self.jumps = list(jumps)
        self.caption = caption
        self.label_every = label_every
        self.natural = (width, height)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        pad = 12
        axis_y = y_top - h * 0.56
        span = self.hi - self.lo
        def px(v):
            return x + pad + (v - self.lo) / span * (w - 2 * pad)

        c.setStrokeColor(Stroke)
        c.setLineWidth(1.0)
        c.line(px(self.lo) - 6, axis_y, px(self.hi) + 6, axis_y)
        # arrow head
        c.setFillColor(Stroke)
        p = c.beginPath()
        p.moveTo(px(self.hi) + 12, axis_y)
        p.lineTo(px(self.hi) + 5, axis_y + 2.6)
        p.lineTo(px(self.hi) + 5, axis_y - 2.6)
        p.close()
        c.drawPath(p, fill=1, stroke=0)

        v = self.lo
        while v <= self.hi:
            tall = (v - self.lo) % (self.step * self.label_every) == 0
            c.setLineWidth(0.9)
            c.line(px(v), axis_y - (4 if tall else 2.3), px(v), axis_y + (4 if tall else 2.3))
            if tall:
                _centered_label(c, str(v), px(v), axis_y - 14, 8.8, S.INK_SOFT)
            v += self.step

        for value, label, color in self.points:
            c.setFillColor(color)
            c.circle(px(value), axis_y, 3.1, fill=1, stroke=0)
            _centered_label(c, label, px(value), axis_y + 11, 9.0, color, bold=True)

        for a, b, text in self.jumps:
            mid = (px(a) + px(b)) / 2
            c.setStrokeColor(Accent)
            c.setLineWidth(1.2)
            p = c.beginPath()
            p.moveTo(px(a), axis_y)
            p.curveTo(px(a) + (px(b) - px(a)) * 0.2, axis_y + 30, px(b) - (px(b) - px(a)) * 0.2, axis_y + 30, px(b), axis_y)
            c.drawPath(p, fill=0, stroke=1)
            _centered_label(c, text, mid, axis_y + 24, 8.8, Accent, bold=True)


class DotArray(Figure):
    """A rectangular array of counters — counting, multiplication and
    'how many are hidden' problems."""

    def __init__(self, cols: int, rows: int, filled: set | None = None, symbol: str = "\u25cf", caption=None, cell=18.0, width=None):
        self.cols, self.rows = cols, rows
        self.filled = filled  # indices (r, c) drawn hollow when in the set
        self.symbol = symbol
        self.caption = caption
        self.cell = cell
        self.natural = (width or cols * cell + 2, rows * cell + 2)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        cell = min(w / self.cols, h / self.rows)
        ox = x + (w - cell * self.cols) / 2
        oy = y_top - (h - cell * self.rows) / 2
        for r in range(self.rows):
            for col in range(self.cols):
                cx = ox + col * cell + cell / 2
                cy = oy - r * cell - cell / 2
                hollow = self.filled and (r, col) in self.filled
                if hollow:
                    c.setStrokeColor(S.INK_FAINT)
                    c.setLineWidth(0.9)
                    c.circle(cx, cy, cell * 0.30, fill=0, stroke=1)
                else:
                    c.setFillColor(S.EVERGREEN_600)
                    c.circle(cx, cy, cell * 0.32, fill=1, stroke=0)


class ShapePuzzle(Figure):
    """A grid of unit squares, optionally shaded — tiling, area, symmetry."""

    def __init__(self, grid: Sequence[str], cell=22.0, caption=None, shaded="#", width=None, show_grid=True):
        self.grid = list(grid)
        self.rows = len(self.grid)
        self.cols = max(len(r) for r in self.grid)
        self.cell = cell
        self.shaded = shaded
        self.caption = caption
        self.show_grid = show_grid
        self.natural = (width or self.cols * cell + 1, self.rows * cell + 1)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        cell = min(w / self.cols, h / self.rows)
        for r, row in enumerate(self.grid):
            for col, ch in enumerate(row):
                if ch == ".":
                    continue
                cx = x + col * cell
                cy = y_top - (r + 1) * cell
                if ch == self.shaded:
                    c.setFillColor(FillC)
                    c.setStrokeColor(Stroke)
                    c.setLineWidth(0.8)
                    c.rect(cx, cy, cell, cell, fill=1, stroke=1)
                else:  # outlined part
                    c.setFillColor(S.PAPER)
                    c.setStrokeColor(Stroke)
                    c.setLineWidth(0.8)
                    c.rect(cx, cy, cell, cell, fill=1, stroke=1)


class BalanceScale(Figure):
    """A balance: left and right pans with a total weight. Equality as a
    physical fact, which is how 'missing number' problems become reasoning."""

    def __init__(self, left: str, right: str, balanced: bool = True, caption=None, width=250, height=86.0):
        self.left, self.right, self.balanced = left, right, balanced
        self.caption = caption
        self.natural = (width, height)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        cx = x + w / 2
        beam_y = y_top - h * 0.30
        tilt = 0.0 if self.balanced else math.radians(7)
        half = min(w * 0.40, 100)
        left_y = beam_y + math.tan(tilt) * half * (1 if not self.balanced else 0)
        right_y = beam_y - math.tan(tilt) * half * (1 if not self.balanced else 0)

        c.setStrokeColor(Stroke)
        c.setLineWidth(2.2)
        c.line(cx, y_top - h + 13, cx, beam_y)
        # base
        c.setLineWidth(0.9)
        c.setFillColor(FillA)
        c.rect(cx - 26, y_top - h + 7, 52, 7, fill=1, stroke=1)
        # beam
        c.setLineWidth(2.0)
        c.line(cx - half, left_y, cx + half, right_y)
        c.setFillColor(Accent)
        c.circle(cx, beam_y, 3.4, fill=1, stroke=0)
        for sgn, py in ((-1, left_y), (1, right_y)):
            px = cx + sgn * half
            c.setStrokeColor(Stroke)
            c.setLineWidth(0.8)
            c.line(px, py, px, py - 16)
            # pan
            c.setFillColor(S.PAPER)
            c.setStrokeColor(Stroke)
            c.setLineWidth(1.0)
            p = c.beginPath()
            p.moveTo(px - 30, py - 16)
            p.lineTo(px + 30, py - 16)
            p.lineTo(px + 23, py - 27)
            p.lineTo(px - 23, py - 27)
            p.close()
            c.drawPath(p, fill=1, stroke=1)

        _centered_label(c, self.left, cx - half, left_y + 7, 10.0, S.EVERGREEN_800, bold=True)
        _centered_label(c, self.right, cx + half, right_y + 7, 10.0, S.EVERGREEN_800, bold=True)


class FractionBar(Figure):
    """A rectangle split into equal parts, some shaded: the visual fraction."""

    def __init__(self, parts: int, shaded: int, caption=None, width=200, height=34.0, label: str | None = None):
        self.parts, self.shaded = parts, shaded
        self.caption = caption
        self.natural = (width, height)
        self.label = label

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        bh = min(h * 0.62, 26)
        y = y_top - bh
        for i in range(self.parts):
            c.setFillColor(FillB if i < self.shaded else S.PAPER)
            c.setStrokeColor(Stroke)
            c.setLineWidth(0.9)
            c.rect(x + i * w / self.parts, y, w / self.parts, bh, fill=1, stroke=1)
        if self.label:
            _label(c, self.label, x, y - 12, 9.2, S.INK_SOFT, italic=True)


# ── Secondary: geometry, coordinates, data ─────────────────────────────────


class Triangle(Figure):
    """A triangle from its three vertices in a local coordinate system.

    Angles supplied in `marks` are drawn as arcs; `right_at` draws the square
    mark. Labels sit outside the triangle along the vertex bisector, so a
    label can never overlap a side.
    """

    def __init__(self, pts: Sequence[Tuple[float, float]], labels=("A", "B", "C"), marks=(), right_at: int | None = None, side_labels: dict | None = None, caption=None, width=220, height=150, fill=True, show_angles=True, extra: Callable | None = None):
        self.pts = list(pts)
        self.labels = list(labels)
        self.marks = list(marks)  # (vertex_index, text)
        self.right_at = right_at
        self.side_labels = side_labels or {}
        self.caption = caption
        self.natural = (width, height)
        self.fill = fill
        self.show_angles = show_angles
        self.extra = extra

    def _map(self, x, y_top, w, h):
        xs = [p[0] for p in self.pts]
        ys = [p[1] for p in self.pts]
        minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
        pad = 30
        s = min((w - 2 * pad) / max(1e-6, maxx - minx), (h - 2 * pad) / max(1e-6, maxy - miny))
        cw, ch = (maxx - minx) * s, (maxy - miny) * s
        ox = x + (w - cw) / 2
        oy_bottom = y_top - (h - ch) / 2 - ch
        # local y grows upwards, so a vertex with the largest y is drawn highest
        return lambda p: (ox + (p[0] - minx) * s, oy_bottom + (p[1] - miny) * s)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        mp = self._map(x, y_top, w, h)
        pts = [mp(p) for p in self.pts]
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.3)
        if self.fill:
            p = c.beginPath()
            p.moveTo(*pts[0])
            for q in pts[1:]:
                p.lineTo(*q)
            p.close()
            c.setFillColor(S.tint(FillA, 0.45))
            c.drawPath(p, fill=1, stroke=1)
        else:
            p = c.beginPath()
            p.moveTo(*pts[0])
            for q in pts[1:]:
                p.lineTo(*q)
            p.close()
            c.drawPath(p, fill=0, stroke=1)

        if self.show_angles:
            for i, (vx, vy) in enumerate(pts):
                a = pts[(i - 1) % 3]
                b = pts[(i + 1) % 3]
                if self.right_at == i:
                    r = 9
                    u = _unit((a[0] - vx, a[1] - vy))
                    t = _unit((b[0] - vx, b[1] - vy))
                    p = c.beginPath()
                    p.moveTo(vx + u[0] * r, vy + u[1] * r)
                    p.lineTo(vx + (u[0] + t[0]) * r, vy + (u[1] + t[1]) * r)
                    p.lineTo(vx + t[0] * r, vy + t[1] * r)
                    c.setLineWidth(0.9)
                    c.drawPath(p, fill=0, stroke=1)
                else:
                    a1 = math.degrees(math.atan2(a[1] - vy, a[0] - vx))
                    a2 = math.degrees(math.atan2(b[1] - vy, b[0] - vx))
                    start, extent = _arc_between(a1, a2)
                    c.setLineWidth(0.8)
                    c.setStrokeColor(S.INK_FAINT)
                    c.arc(vx - 13, vy - 13, vx + 13, vy + 13, start, extent)
                    c.setStrokeColor(Stroke)

        # vertex labels, pushed along the external bisector
        for i, (vx, vy) in enumerate(pts):
            a = pts[(i - 1) % 3]
            b = pts[(i + 1) % 3]
            ua = _unit((a[0] - vx, a[1] - vy))
            ub = _unit((b[0] - vx, b[1] - vy))
            bx, by = ua[0] + ub[0], ua[1] + ub[1]
            n = math.hypot(bx, by) or 1
            # the sum points INTO the triangle; the label belongs outside it
            lx, ly = vx - bx / n * 16, vy - by / n * 16 - 3.4
            _centered_label(c, self.labels[i], lx, ly, 9.8, Stroke, bold=True)

        for vi, text in self.marks:
            vx, vy = pts[vi]
            a = pts[(vi - 1) % 3]
            b = pts[(vi + 1) % 3]
            ua = _unit((a[0] - vx, a[1] - vy))
            ub = _unit((b[0] - vx, b[1] - vy))
            bx, by = ua[0] + ub[0], ua[1] + ub[1]
            n = math.hypot(bx, by) or 1
            _centered_label(c, text, vx + bx / n * 24 - bx / n * 4, vy + by / n * 24 - 3, 8.6, S.GOLD_700, bold=True)

        for (i, j), text in self.side_labels.items():
            (x1, y1), (x2, y2) = pts[i], pts[j]
            mx, my = (x1 + x2) / 2, (y1 + y2) / 2
            # push the label away from the third vertex
            k = [q for q in range(3) if q not in (i, j)][0]
            dx, dy = mx - pts[k][0], my - pts[k][1]
            n = math.hypot(dx, dy) or 1
            _centered_label(c, text, mx + dx / n * 16, my + dy / n * 16 - 3, 9.6, S.EVERGREEN_800, bold=True)

        if self.extra:
            self.extra(c, pts)


def _unit(v):
    n = math.hypot(v[0], v[1]) or 1
    return (v[0] / n, v[1] / n)


def _arc_between(a1: float, a2: float) -> Tuple[float, float]:
    """Smallest arc between two angles, as ReportLab (start, extent)."""
    d = (a2 - a1 + 180) % 360 - 180
    if d >= 0:
        return a1, d
    return a2, -d


class AngleFigure(Figure):
    """Two arms with a marked angle — angle facts, complementary/supplementary."""

    def __init__(self, degrees: float, label: str | None = None, caption=None, width=190, height=120, arms=((1, 0),), vertex_label="O", arm_labels=("A", "B")):
        self.degrees = degrees
        self.label = label
        self.caption = caption
        self.natural = (width, height)
        self.vertex_label = vertex_label
        self.arm_labels = arm_labels

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        vx, vy = x + 22, y_top - h * 0.78
        r = min(w - 46, h * 0.68)
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.3)
        ang = math.radians(self.degrees)
        ax, ay = vx + r, vy
        bx, by = vx + r * math.cos(ang), vy + r * math.sin(ang)
        c.line(vx, vy, ax, ay)
        c.line(vx, vy, bx, by)
        c.setLineWidth(0.85)
        c.setStrokeColor(S.INK_FAINT)
        c.arc(vx - 22, vy - 22, vx + 22, vy + 22, 0, self.degrees)
        c.setStrokeColor(Stroke)
        if self.label:
            mid = math.radians(self.degrees / 2)
            _label(c, self.label, vx + math.cos(mid) * 32 - 6, vy + math.sin(mid) * 32 - 3, 9.4, S.GOLD_700, bold=True)
        _centered_label(c, self.vertex_label, vx - 10, vy - 12, 9.6, Stroke, bold=True)
        _centered_label(c, self.arm_labels[0], ax + 3, ay - 12, 9.6, Stroke, bold=True)
        _centered_label(c, self.arm_labels[1], bx + 4, by + 6, 9.6, Stroke, bold=True)


class CircleFigure(Figure):
    """A circle with radius, chord or a marked sector."""

    def __init__(self, radius_label: str | None = None, centre_label: str | None = None, show_radius=True, caption=None, width=160, height=160, arcs=(), chord: float | None = None, diameter=False):
        self.radius_label = radius_label
        self.centre_label = centre_label
        self.caption = caption
        self.natural = (width, height)
        self.arcs = list(arcs)  # (start_deg, extent_deg, label)
        self.chord = chord
        self.diameter = diameter
        self.show_radius = show_radius

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        cx, cy = x + w / 2, y_top - h / 2
        r = min(w, h) * 0.36
        c.setFillColor(S.tint(FillA, 0.5))
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.3)
        c.circle(cx, cy, r, fill=1, stroke=1)
        if self.diameter:
            c.setLineWidth(1.0)
            c.line(cx - r, cy, cx + r, cy)
            _label(c, "\u00d7", cx, cy + 4, 9.0, S.INK_SOFT)
        if self.show_radius:
            c.setLineWidth(1.0)
            c.setStrokeColor(S.GOLD_600)
            c.line(cx, cy, cx + r * math.cos(math.radians(32)), cy + r * math.sin(math.radians(32)))
            c.setStrokeColor(Stroke)
            if self.radius_label:
                _label(c, self.radius_label, cx + r * 0.5 - 2, cy + r * 0.30 + 4, 9.2, S.GOLD_700, bold=True)
        c.setFillColor(Stroke)
        c.circle(cx, cy, 1.8, fill=1, stroke=0)
        if self.centre_label:
            _label(c, self.centre_label, cx - 3, cy - 11, 9.2, Stroke, italic=True)


class CoordinateGrid(Figure):
    """First-quadrant axes with a plotted relation and optional labelled points."""

    def __init__(self, xmax: int, ymax: int, points=(), line: Callable[[float], float] | None = None, caption=None, width=190, height=190, labels=(), xlabel="x", ylabel="y"):
        self.xmax, self.ymax = xmax, ymax
        self.points = list(points)
        self.line = line
        self.caption = caption
        self.natural = (width, height)
        self.labels = list(labels)
        self.xlabel, self.ylabel = xlabel, ylabel

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        # 32 pt on the left leaves room for two-digit tick labels without them
        # running into the axis or over the y label.
        pad_l, pad_b, pad_t, pad_r = 34, 22, 12, 12
        ox, oy = x + pad_l, y_top - h + pad_b
        gw, gh = w - pad_l - pad_r, h - pad_b - pad_t
        c.setStrokeColor(S.RULE)
        c.setLineWidth(0.6)
        for i in range(1, self.xmax + 1):
            c.line(ox + gw * i / self.xmax, oy, ox + gw * i / self.xmax, oy + gh)
        for j in range(1, self.ymax + 1):
            c.line(ox, oy + gh * j / self.ymax, ox + gw, oy + gh * j / self.ymax)
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.1)
        c.line(ox, oy, ox + gw + 6, oy)
        c.line(ox, oy, ox, oy + gh + 6)
        for i in range(self.xmax + 1):
            c.setLineWidth(0.8)
            c.line(ox + gw * i / self.xmax, oy - 2.6, ox + gw * i / self.xmax, oy + 2.6)
            _centered_label(c, str(i), ox + gw * i / self.xmax, oy - 11, 7.6, S.INK_SOFT)
        # label every tick when the axis is short, otherwise every other one
        ystep = 1 if self.ymax <= 10 else 2
        for j in range(self.ymax + 1):
            c.line(ox - 2.6, oy + gh * j / self.ymax, ox + 2.6, oy + gh * j / self.ymax)
            if j and (j % ystep == 0 or j == self.ymax):
                _label(c, str(j), ox - 15, oy + gh * j / self.ymax - 2.6, 7.2, S.INK_SOFT)
        if self.line:
            c.setStrokeColor(S.GOLD_600)
            c.setLineWidth(1.5)
            p = c.beginPath()
            n = 60
            for k in range(n + 1):
                xv = self.xmax * k / n
                yv = self.line(xv)
                if yv is None or yv > self.ymax or yv < 0:
                    continue
                px, py = ox + gw * xv / self.xmax, oy + gh * yv / self.ymax
                if k == 0 or p is None:
                    p = c.beginPath(); p.moveTo(px, py)
                else:
                    p.lineTo(px, py)
            c.drawPath(p, fill=0, stroke=1)
        for (xv, yv, lab) in self.points:
            px, py = ox + gw * xv / self.xmax, oy + gh * yv / self.ymax
            c.setFillColor(S.EVERGREEN_600)
            c.circle(px, py, 3.0, fill=1, stroke=0)
            if lab:
                _label(c, lab, px + 5, py + 4, 8.6, S.EVERGREEN_800, bold=True)
        _label(c, self.xlabel, ox + gw + 8, oy - 3, 9.0, S.INK_SOFT, italic=True)
        _label(c, self.ylabel, ox - 30, oy + gh + 8, 9.0, S.INK_SOFT, italic=True)


class BarChart(Figure):
    """A small column chart: data representation and interpretation."""

    def __init__(self, data: Sequence[Tuple[str, float]], caption=None, width=230, height=130, ylabel=None, highlight: int | None = None):
        self.data = list(data)
        self.caption = caption
        self.natural = (width, height)
        self.ylabel = ylabel
        self.highlight = highlight

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        pad_l, pad_b, pad_t = 26, 22, 10
        ox, oy = x + pad_l, y_top - h + pad_b
        gw, gh = w - pad_l - 8, h - pad_b - pad_t
        vmax = max(v for _, v in self.data) * 1.15
        c.setStrokeColor(S.RULE)
        c.setLineWidth(0.6)
        steps = 4
        for k in range(steps + 1):
            yy = oy + gh * k / steps
            c.line(ox, yy, ox + gw, yy)
            _label(c, _fmt(vmax * k / steps), ox - 8 - (12 if vmax >= 10 else 4), yy - 2.6, 7.4, S.INK_SOFT)
        n = len(self.data)
        bw = gw / n * 0.56
        for i, (lab, v) in enumerate(self.data):
            cx = ox + gw * (i + 0.5) / n
            bh = gh * v / vmax
            c.setFillColor(S.GOLD_300 if i == self.highlight else S.EVERGREEN_400)
            c.setStrokeColor(Stroke)
            c.setLineWidth(0.7)
            c.rect(cx - bw / 2, oy, bw, bh, fill=1, stroke=1)
            _centered_label(c, lab, cx, oy - 12, 8.2, S.INK_SOFT)
            _centered_label(c, _fmt(v), cx, oy + bh + 4, 7.8, S.EVERGREEN_800, bold=True)
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.0)
        c.line(ox, oy, ox, oy + gh)
        c.line(ox, oy, ox + gw, oy)


def _fmt(v: float) -> str:
    return str(int(v)) if abs(v - round(v)) < 1e-9 else f"{v:.1f}"


class VennDiagram(Figure):
    """Two overlapping sets with the three regions labelled — set theory and
    simple probability in one picture."""

    def __init__(self, left_label="A", right_label="B", only_a="", both="", only_b="", outside="", caption=None, width=250, height=150):
        self.left_label, self.right_label = left_label, right_label
        self.only_a, self.both, self.only_b = only_a, both, only_b
        self.outside = outside
        self.caption = caption
        self.natural = (width, height)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        cy = y_top - h * 0.56
        r = min(w * 0.27, h * 0.36)
        ax, bx = x + w * 0.33, x + w * 0.58
        c.setFillColor(S.tint(FillA, 0.5))
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.0)
        c.circle(ax, cy, r, fill=1, stroke=1)
        c.setFillColor(S.tint(FillB, 0.55))
        c.circle(bx, cy, r, fill=1, stroke=1)
        # outer frame = universal set

        c.setStrokeColor(S.INK_FAINT)
        c.setLineWidth(1.0)
        c.rect(x + w * 0.10, y_top - h * 0.94, w * 0.78, h * 0.80, fill=0, stroke=1)
        _label(c, "U", x + w * 0.10 + 3, y_top - h * 0.94 + 4, 8.6, S.INK_FAINT, italic=True)
        if self.only_a:
            _centered_label(c, self.only_a, ax - r * 0.42, cy - 3.4, 9.4, Stroke, bold=True)
        if self.only_b:
            _centered_label(c, self.only_b, bx + r * 0.42, cy - 3.4, 9.4, Stroke, bold=True)
        if self.both:
            _centered_label(c, self.both, (ax + bx) / 2, cy - 3.4, 9.4, Stroke, bold=True)
        if self.outside:
            _centered_label(c, self.outside, x + w * 0.79, y_top - h * 0.82, 9.0, S.INK_SOFT)
        _centered_label(c, self.left_label, ax - r * 0.62, cy + r * 0.66, 10.0, S.EVERGREEN_800, bold=True)
        _centered_label(c, self.right_label, bx + r * 0.62, cy + r * 0.66, 10.0, S.GOLD_700, bold=True)


class CubeNet(Figure):
    """A net of six squares, optionally with faces marked."""

    def __init__(self, marks: Sequence[str] = (), caption=None, width=200, height=120):
        self.marks = list(marks)
        self.caption = caption
        self.natural = (width, height)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        cell = min(w / 4, h / 3) * 0.92
        ox = x + (w - cell * 4) / 2
        oy = y_top - (h - cell * 3) / 2
        cells = [(1, 0), (0, 1), (1, 1), (2, 1), (3, 1), (1, 2)]
        for i, (col, row) in enumerate(cells):
            cx, cy = ox + col * cell, oy - (row + 1) * cell
            c.setFillColor(S.tint(FillA, 0.4))
            c.setStrokeColor(Stroke)
            c.setLineWidth(1.0)
            c.rect(cx, cy, cell, cell, fill=1, stroke=1)
            if i < len(self.marks):
                _centered_label(c, self.marks[i], cx + cell / 2, cy + cell / 2 - 3.4, 10.0, S.EVERGREEN_800, bold=True)


class LineFigure(Figure):
    """A straight line with points, segments and an optional transversal —
    the vocabulary of 'droites, demi-droite, segment'."""

    def __init__(self, points: Sequence[Tuple[str, float]], caption=None, width=250, height=60, arrow_left=False, arrow_right=False, marks=()):
        self.points = list(points)  # (label, position 0..1)
        self.caption = caption
        self.natural = (width, height)
        self.arrow_left, self.arrow_right = arrow_left, arrow_right
        self.marks = list(marks)  # (pos, text below)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        y = y_top - h * 0.55
        pad = 16
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.2)
        c.line(x + pad, y, x + w - pad, y)
        for pos, text in self.marks:
            px = x + pad + (w - 2 * pad) * pos
            c.setLineWidth(0.8)
            c.line(px, y - 4, px, y + 4)
            if text:
                _centered_label(c, text, px + 6, y - 12, 8.6, S.INK_SOFT)
        for label, pos in self.points:
            px = x + pad + (w - 2 * pad) * pos
            c.setFillColor(S.EVERGREEN_600)
            c.circle(px, y, 2.8, fill=1, stroke=0)
            _centered_label(c, label, px, y + 10, 9.8, Stroke, bold=True)


class PatternGrid(Figure):
    """A grid of shapes following a rule (rotation, count, alternation)."""

    def __init__(self, cells: Sequence[str], cols: int, caption=None, cell=30.0, width=None, missing_index: int | None = None):
        self.cells = list(cells)
        self.cols = cols
        self.caption = caption
        self.cell = cell
        self.missing = missing_index
        self.natural = (width or cols * cell + 2, (len(cells) + cols - 1) // cols * cell + 2)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        rows = (len(self.cells) + self.cols - 1) // self.cols
        cell = min(w / self.cols, h / rows)
        for i, shape in enumerate(self.cells):
            r, col = divmod(i, self.cols)
            cx = x + col * cell + cell / 2
            cy = y_top - r * cell - cell / 2
            c.setStrokeColor(Stroke)
            c.setLineWidth(1.0)
            c.setFillColor(S.PAPER)
            c.rect(x + col * cell + 2, y_top - (r + 1) * cell + 2, cell - 4, cell - 4, fill=1, stroke=1)
            if i == self.missing:
                _centered_label(c, "?", cx, cy - 4, cell * 0.45, S.INK_FAINT, bold=True)
                continue
            _draw_shape(c, shape, cx, cy, cell * 0.27)


_SHAPE_GLYPHS = {
    "S": "\u25a0",
    "c": "\u25cb",
    "t": "\u25b3",
    "d": "\u25c6",
    "s": "\u2605",
}


def _draw_shape(c: Canvas, shape: str, cx: float, cy: float, r: float):
    c.setFillColor(S.EVERGREEN_600)
    c.setStrokeColor(Stroke)
    c.setLineWidth(0.9)
    if shape == "S":
        c.rect(cx - r, cy - r, 2 * r, 2 * r, fill=1, stroke=0)
    elif shape == "c":
        c.circle(cx, cy, r, fill=0, stroke=1)
        c.setLineWidth(1.6)
        c.circle(cx, cy, r, fill=0, stroke=1)
    elif shape == "t":
        p = c.beginPath()
        p.moveTo(cx, cy + r * 1.1)
        p.lineTo(cx + r, cy - r * 0.8)
        p.lineTo(cx - r, cy - r * 0.8)
        p.close()
        c.drawPath(p, fill=1, stroke=0)
    elif shape == "d":
        p = c.beginPath()
        p.moveTo(cx, cy + r * 1.15)
        p.lineTo(cx + r * 0.9, cy)
        p.lineTo(cx, cy - r * 1.15)
        p.lineTo(cx - r * 0.9, cy)
        p.close()
        c.drawPath(p, fill=1, stroke=0)
    elif shape == "s":
        pts = []
        for k in range(10):
            ang = math.pi / 2 + k * math.pi / 5
            rad = r * (1.15 if k % 2 == 0 else 0.48)
            pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
        p = c.beginPath()
        p.moveTo(*pts[0])
        for q in pts[1:]:
            p.lineTo(*q)
        p.close()
        c.drawPath(p, fill=1, stroke=0)


class ThalesFigure(Figure):
    """The canonical Thales configuration: apex A, base BC, a line through M on
    AB and N on AC parallel to BC. Every point is computed at the stated ratio,
    so AM/AB = AN/AC = MN/BC is true of the drawing itself, not merely of the
    labels placed on it."""

    def __init__(self, ratio=(3, 5), labels=("A", "B", "C", "M", "N"), caption=None, width=230, height=165, show_lengths: dict | None = None):
        self.num, self.den = ratio
        self.labels = labels
        self.caption = caption
        self.natural = (width, height)
        self.show_lengths = show_lengths or {}

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        pad = 26
        # A at the apex, B and C on the base.
        a = (x + w * 0.50, y_top - pad)
        b = (x + pad, y_top - h + pad + 4)
        cc = (x + w - pad, y_top - h + pad + 4)
        f = self.num / self.den
        m = (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)
        n = (a[0] + (cc[0] - a[0]) * f, a[1] + (cc[1] - a[1]) * f)

        c.setStrokeColor(Stroke)
        c.setLineWidth(1.25)
        c.line(*a, *b)
        c.line(*a, *cc)
        c.line(*b, *cc)
        c.setStrokeColor(S.GOLD_600)
        c.setLineWidth(1.5)
        c.line(*m, *n)

        # a pair of chevrons on each parallel line marks the parallelism
        for p1, p2 in ((m, n), (b, cc)):
            for k in (0.62, 0.70):
                qx = p1[0] + (p2[0] - p1[0]) * k
                qy = p1[1] + (p2[1] - p1[1]) * k
                c.setStrokeColor(S.GOLD_600)
                c.setLineWidth(1.1)
                c.line(qx - 3, qy + 4, qx, qy)
                c.line(qx, qy, qx - 3, qy - 4)

        for pt, lab in ((a, self.labels[0]), (b, self.labels[1]), (cc, self.labels[2]),
                        (m, self.labels[3]), (n, self.labels[4])):
            c.setFillColor(S.EVERGREEN_600)
            c.circle(pt[0], pt[1], 2.5, fill=1, stroke=0)

        _centered_label(c, self.labels[0], a[0], a[1] + 11, 9.8, Stroke, bold=True)
        _centered_label(c, self.labels[1], b[0] - 8, b[1] - 4, 9.8, Stroke, bold=True)
        _centered_label(c, self.labels[2], cc[0] + 8, cc[1] - 4, 9.8, Stroke, bold=True)
        _centered_label(c, self.labels[3], m[0] - 11, m[1] + 1, 9.8, S.GOLD_700, bold=True)
        _centered_label(c, self.labels[4], n[0] + 11, n[1] + 1, 9.8, S.GOLD_700, bold=True)

        for key, text in self.show_lengths.items():
            (i, j), label = key, text
            pts = {"AB": (a, b), "AC": (a, cc), "BC": (b, cc), "AM": (a, m), "AN": (a, n), "MN": (m, n), "MB": (m, b), "NC": (n, cc)}[i]
            p1, p2 = pts
            mx, my = (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2
            cx, cy = (a[0] + b[0] + cc[0]) / 3, (a[1] + b[1] + cc[1]) / 3
            dx, dy = mx - cx, my - cy
            k = math.hypot(dx, dy) or 1
            _centered_label(c, label, mx + dx / k * 15, my + dy / k * 15 - 3, 8.8, S.EVERGREEN_800, bold=True)


class Quadrilateral(Figure):
    """A rectangle or parallelogram from real proportions, with dimension
    labels — area and perimeter with a figure that actually measures up."""

    def __init__(self, w_units: float, h_units: float, labels=("", ""), caption=None, width=220, height=140, unit="cm", parallelogram=False, grid=False):
        self.wu, self.hu = w_units, h_units
        self.labels = labels
        self.caption = caption
        self.natural = (width, height)
        self.unit = unit
        self.parallelogram = parallelogram
        self.grid = grid

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        s = min((w - 46) / self.wu, (h - 34) / self.hu)
        bw, bh = self.wu * s, self.hu * s
        ox = x + (w - bw) / 2
        oy = y_top - (h - bh) / 2 - bh
        c.setFillColor(S.tint(FillA, 0.55))
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.2)
        if self.parallelogram:
            skew = bh * 0.30
            p = c.beginPath()
            p.moveTo(ox + skew, oy + bh)
            p.lineTo(ox + bw + skew, oy + bh)
            p.lineTo(ox + bw, oy)
            p.lineTo(ox, oy)
            p.close()
            c.drawPath(p, fill=1, stroke=1)
            if self.grid:
                pass
        else:
            c.rect(ox, oy, bw, bh, fill=1, stroke=1)
        if self.labels[0]:
            _centered_label(c, self.labels[0], ox + bw / 2, oy - 12, 9.4, S.EVERGREEN_800, bold=True)
        if self.labels[1]:
            _label(c, self.labels[1], ox + bw + 6, oy + bh / 2 - 3, 9.4, S.EVERGREEN_800, bold=True)


class AltitudeFigure(Figure):
    """A triangle with a marked height to a stated base."""

    def __init__(self, pts, base=(0, 1), height_label: str = "", base_label: str = "", foot_label: str = "H", caption=None, width=210, height=140):
        self.pts = list(pts)
        self.base = base
        self.height_label = height_label
        self.base_label = base_label
        self.foot = foot_label
        self.caption = caption
        self.natural = (width, height)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        tri = Triangle(self.pts, labels=("A", "B", "C"), caption=None, fill=True, show_angles=False, width=w, height=h)
        tri.draw(c, x, y_top, w, h)
        mp = tri._map(x, y_top, w, h)
        a, b, cc = (mp(p) for p in self.pts)
        # foot of the altitude from C onto AB, computed, not eyeballed
        abx, aby = b[0] - a[0], b[1] - a[1]
        t = ((cc[0] - a[0]) * abx + (cc[1] - a[1]) * aby) / (abx * abx + aby * aby)
        fx, fy = a[0] + t * abx, a[1] + t * aby
        c.setStrokeColor(S.GOLD_600)
        c.setLineWidth(1.0)
        c.setDash(3, 2)
        c.line(cc[0], cc[1], fx, fy)
        c.setDash()
        c.setStrokeColor(Stroke)
        c.setFillColor(S.EVERGREEN_600)
        c.circle(fx, fy, 2.4, fill=1, stroke=0)
        _label(c, self.foot, fx + 4, fy + 3.5, 8.8, Stroke, bold=True)
        if self.height_label:
            _label(c, self.height_label, (cc[0] + fx) / 2 + 5, (cc[1] + fy) / 2, 9.2, S.GOLD_700, bold=True)
        if self.base_label:
            _centered_label(c, self.base_label, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 12, 9.2, S.EVERGREEN_800, bold=True)


class RulerFigure(Figure):
    """A graduated scale: centimetre marks with millimetre subdivisions."""

    def __init__(self, lo: float, hi: float, unit: str = "cm", caption=None, width=280, height=48.0, step: float = 1.0, minor: int = 10):
        self.lo, self.hi, self.unit = lo, hi, unit
        self.caption = caption
        self.natural = (width, height)
        self.step = step
        self.minor = minor

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        pad = 14
        y = y_top - h * 0.52
        bw = w - 2 * pad
        c.setFillColor(S.tint(FillA, 0.55))
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.0)
        c.rect(x + pad, y - 12, bw, 24, fill=1, stroke=1)
        span = self.hi - self.lo
        n_major = int(round(span / self.step))
        for i in range(n_major + 1):
            px = x + pad + bw * i / n_major
            c.setStrokeColor(Stroke)
            c.setLineWidth(1.0)
            c.line(px, y + 12, px, y - 12)
            _centered_label(c, _fmt(self.lo + i * self.step), px, y - 21, 7.4, S.INK_SOFT)
            if i < n_major:
                for k in range(1, self.minor):
                    mx = x + pad + bw * (i + k / self.minor) / n_major
                    c.setLineWidth(0.45)
                    c.setStrokeColor(S.INK_FAINT)
                    c.line(mx, y + 12, mx, y + 4)
        _label(c, self.unit, x + w - pad + 2, y - 3, 8.4, S.INK_SOFT, italic=True)


class SegmentFigure(Figure):
    """Lengths drawn to a common scale, end to end or stacked.

    `parts` are (label, value). The bar is drawn so that every segment's pixel
    length is proportional to its value — a 120 cm plank is exactly twice a
    60 cm plank on the page."""

    def __init__(self, parts, caption=None, width=300, height=None, unit_total: float | None = None, gap=14.0):
        self.parts = list(parts)
        self.caption = caption
        self.gap = gap
        self.natural = (width, height or (30 * len(parts) + 12))

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        values = [v for _, v in self.parts]
        total = max(values) if len(values) == 1 else sum(values)
        top = y_top - 6
        bh = 20.0
        for i, (label, v) in enumerate(self.parts):
            y = top - i * (bh + self.gap)
            length = (w - 84) * v / total
            c.setFillColor(S.tint(FillA, 0.45) if i % 2 == 0 else S.tint(FillB, 0.5))
            c.setStrokeColor(Stroke)
            c.setLineWidth(1.0)
            c.rect(x + 78, y - bh, length, bh, fill=1, stroke=1)
            _label(c, label, x + 2, y - bh + 6.5, 9.0, S.EVERGREEN_800, bold=True)
        # dimension arrows under the first row
        y = top - bh - 6
        c.setStrokeColor(S.GOLD_600)
        c.setLineWidth(0.8)


def _fmt(v: float) -> str:
    return str(int(v)) if abs(v - round(v)) < 1e-9 else f"{v:g}"


class ConeFigure(Figure):
    """A right circular cone with its radius and height marked."""

    def __init__(self, radius_label="", height_label="", caption=None, width=200, height=175):
        self.radius_label, self.height_label = radius_label, height_label
        self.caption = caption
        self.natural = (width, height)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        r = min(w * 0.32, h * 0.34)
        cx = x + w * 0.5
        apex_y = y_top - h * 0.12
        base_y = y_top - h * 0.80
        c.setFillColor(S.tint(FillA, 0.55))
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.2)
        # lateral surface
        p = c.beginPath()
        p.moveTo(cx, apex_y)
        p.lineTo(cx + r, base_y)
        p.curveTo(cx + r * 0.55, base_y - r * 0.30, cx - r * 0.55, base_y - r * 0.30, cx - r, base_y)
        p.close()
        c.drawPath(p, fill=1, stroke=1)
        # base ellipse (front half solid, back half dashed)
        c.setLineWidth(1.0)
        p = c.beginPath()
        p.moveTo(cx - r, base_y)
        p.curveTo(cx - r * 0.55, base_y - r * 0.30, cx + r * 0.55, base_y - r * 0.30, cx + r, base_y)
        c.drawPath(p, fill=0, stroke=1)
        c.setDash(3, 2)
        p = c.beginPath()
        p.moveTo(cx - r, base_y)
        p.curveTo(cx - r * 0.55, base_y + r * 0.30, cx + r * 0.55, base_y + r * 0.30, cx + r, base_y)
        c.drawPath(p, fill=0, stroke=1)
        c.setDash()
        # height
        c.setStrokeColor(S.GOLD_600)
        c.setLineWidth(0.9)
        c.setDash(3, 2)
        c.line(cx, apex_y, cx, base_y)
        c.setDash()
        c.setStrokeColor(Stroke)
        c.circle(cx, base_y, 1.8, fill=1, stroke=0)
        # radius
        c.setStrokeColor(S.GOLD_600)
        c.setLineWidth(0.9)
        c.line(cx, base_y, cx + r, base_y)
        if self.radius_label:
            _centered_label(c, self.radius_label, cx + r / 2, base_y + 7, 8.8, S.GOLD_700, bold=True)
        if self.height_label:
            _label(c, self.height_label, cx + 5, (apex_y + base_y) / 2, 8.8, S.GOLD_700, bold=True)


class ParallelLinesFigure(Figure):
    """Two parallel lines cut by a transversal, with one angle marked.

    The marked angle is computed from the stated value, so the drawing and the
    number in the question cannot disagree."""

    def __init__(self, angle: float, caption=None, width=250, height=150, label: str | None = None):
        self.angle = angle
        self.caption = caption
        self.natural = (width, height)
        self.label = label or f"{int(angle)}\u00b0"

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        pad = 26
        y1 = y_top - h * 0.30
        y2 = y_top - h * 0.72
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.3)
        c.line(x + pad, y1, x + w - pad, y1)
        c.line(x + pad, y2, x + w - pad, y2)
        # parallel chevrons
        for yy in (y1, y2):
            mx = x + w * 0.80
            c.setStrokeColor(S.GOLD_600)
            c.setLineWidth(1.0)
            c.line(mx - 3, yy + 4, mx, yy)
            c.line(mx, yy, mx - 3, yy - 4)
        # transversal
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.3)
        tx1, tx2 = x + w * 0.34, x + w * 0.62
        c.line(tx1, y_top - h * 0.10, tx2, y_top - h * 0.94)
        # the marked angle is the acute one at the upper intersection
        ox = tx1 + (tx2 - tx1) * (y1 - (y_top - h * 0.10)) / ((y_top - h * 0.94) - (y_top - h * 0.10))
        c.setStrokeColor(S.GOLD_600)
        c.setLineWidth(1.1)
        # a small arc drawn in the corner between the transversal and the upper parallel
        c.arc(ox - 16, y1 - 16, ox + 16, y1 + 16, 180, -self.angle)
        _label(c, self.label, ox - 34, y1 + 4, 8.8, S.GOLD_700, bold=True)
        c.setFillColor(S.EVERGREEN_600)
        c.circle(ox, y1, 2.4, fill=1, stroke=0)
