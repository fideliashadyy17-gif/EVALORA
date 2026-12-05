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
    """An axis with labelled points and curved jumps between them.

    A jump is drawn from its first value to its second, so `(40, 35, "-5")`
    curves right-to-left and reads as a count down, while `(63, 43, "back 20")`
    does the same. Getting the direction right matters: an arrow pointing the
    wrong way turns a subtraction into an addition in a child's mind.
    """

    def __init__(self, lo: int, hi: int, step: int = 1, points=(), jumps=(),
                 caption=None, width=280, label_every: int = 1, height=58.0):
        self.lo, self.hi, self.step = lo, hi, step
        self.points = list(points)
        self.jumps = list(jumps)
        self.caption = caption
        self.label_every = label_every
        self.width = width
        self.natural = (width, height)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        pad = 14.0
        axis_y = y_top - h * 0.52
        span = max(self.hi - self.lo, 1e-9)

        def px(v):
            return x + pad + (v - self.lo) / span * (w - 2 * pad)

        c.setStrokeColor(Stroke)
        c.setLineWidth(1.0)
        c.line(px(self.lo) - 5, axis_y, px(self.hi) + 5, axis_y)
        # arrow head
        c.setFillColor(Stroke)
        p = c.beginPath()
        p.moveTo(px(self.hi) + 11, axis_y)
        p.lineTo(px(self.hi) + 4.5, axis_y + 2.6)
        p.lineTo(px(self.hi) + 4.5, axis_y - 2.6)
        p.close()
        c.drawPath(p, fill=1, stroke=0)

        # How many ticks actually fit. A 0–180 axis at 280 pt cannot carry 19
        # numbers: at a point size of 8.6 they overlap into an unreadable smear.
        # The author's `label_every` is kept as the *minimum* spacing, and the
        # engine widens it as far as legibility requires, so the printed axis is
        # always readable no matter how long the range is.
        n_labels = max(2, int((self.hi - self.lo) / self.step) // max(1, self.label_every) + 1)
        label_px = (w - 2 * pad) / max(n_labels - 1, 1)
        min_label_px = 20.0
        stride = max(1, int(math.ceil(min_label_px / max(label_px, 0.1)))) * max(1, self.label_every)

        v = self.lo
        i = 0
        while v <= self.hi + 1e-9:
            tall = (i % stride) == 0
            c.setLineWidth(0.9)
            c.line(px(v), axis_y - (4.0 if tall else 2.3), px(v), axis_y + (4.0 if tall else 2.3))
            if tall:
                _centered_label(c, str(int(v)) if abs(v - round(v)) < 1e-9 else f"{v:g}",
                                px(v), axis_y - 13, 8.6, S.INK_SOFT)
            v += self.step
            i += 1

        # jumps, drawn from the first value to the second. The arc springs from
        # above the tick labels, so the two never share the same band of paper.
        for a, b, text in self.jumps:
            x1, x2 = px(a), px(b)
            lift = min(24.0, max(13.0, abs(x2 - x1) * 0.30))
            base = axis_y + 8.0
            c.setStrokeColor(Accent)
            c.setLineWidth(1.2)
            path = c.beginPath()
            path.moveTo(x1, base)
            path.curveTo(x1 + (x2 - x1) * 0.25, base + lift,
                         x1 + (x2 - x1) * 0.75, base + lift, x2, base)
            c.drawPath(path, fill=0, stroke=1)
            # the arrowhead sits at the destination, pointing the way travelled
            ah = 4.2
            c.setFillColor(Accent)
            hp = c.beginPath()
            hp.moveTo(x2, base)
            hp.lineTo(x2 - ah if x2 > x1 else x2 + ah, base + ah * 0.75)
            hp.lineTo(x2 - ah if x2 > x1 else x2 + ah, base - ah * 0.15)
            hp.close()
            c.drawPath(hp, fill=1, stroke=0)
            _centered_label(c, text, (x1 + x2) / 2, base + lift * 0.72, 8.4, Accent, bold=True)

        for value, label, color in self.points:
            c.setFillColor(color)
            c.circle(px(value), axis_y, 3.0, fill=1, stroke=0)
            _centered_label(c, label, px(value), axis_y + 6, 8.8, color, bold=True)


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


class LinearPairFigure(Figure):
    """Two angles that meet on a straight line — the picture of supplementary.

    The single arm is drawn at the stated angle to the base ray, so the two
    angles on the page really do add to 180 and the labels sit in their own
    wedges. A text list of three numbers is not a figure; this is.
    """

    def __init__(self, degrees: float, left_label: str = "", right_label: str = "",
                 caption=None, width=250, height=150, base_labels=("A", "B", "C"),
                 vertex_label: str = "O"):
        self.degrees = degrees
        self.left_label = left_label
        self.right_label = right_label
        self.caption = caption
        self.natural = (width, height)
        self.base_labels = base_labels
        self.vertex_label = vertex_label

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        pad = 34
        # The vertex sits low enough that the upper arm never reaches the stem
        # printed immediately above the figure. y_top is the top of the box;
        # placing the vertex at 0.62 h leaves room for the arm plus its label.
        vx, vy = x + w * 0.42, y_top - h * 0.74
        r = min(w * 0.46, h * 0.40)
        # the straight line through O
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.3)
        c.line(vx - r, vy, vx + r * 0.98, vy)
        # the oblique ray that splits it
        ang = math.radians(self.degrees)
        rx, ry = vx + r * math.cos(ang), vy + r * math.sin(ang)
        c.line(vx, vy, rx, ry)
        # an arc in each wedge, drawn just inside the arms
        c.setLineWidth(0.85)
        c.setStrokeColor(S.GOLD_600)
        a0 = 16.0
        c.arc(vx - a0, vy - a0, vx + a0, vy + a0, 0, self.degrees)
        c.setStrokeColor(S.EVERGREEN_600)
        c.arc(vx - a0, vy - a0, vx + a0, vy + a0, self.degrees, 180 - self.degrees)
        # labels on the bisector of each wedge, clear of both arms
        if self.left_label:
            mid = math.radians(self.degrees / 2)
            _centered_label(c, self.left_label, vx + math.cos(mid) * 33,
                            vy + math.sin(mid) * 33 - 3.2, 9.6, S.GOLD_700, bold=True)
        if self.right_label:
            # The second wedge runs from `degrees` round to 180. Its bisector is
            # (degrees + 180) / 2, not `degrees + half the remainder` — the old
            # expression put the label back inside the first wedge.
            mid = math.radians((self.degrees + 180) / 2)
            _centered_label(c, self.right_label, vx + math.cos(mid) * 33,
                            vy + math.sin(mid) * 33 - 3.2, 9.6, S.EVERGREEN_700, bold=True)
        for pt, lab in ((vx - r, self.base_labels[0]), (vx, self.vertex_label),
                        (vx + r * 0.98, self.base_labels[1])):
            c.setFillColor(S.EVERGREEN_600)
            c.circle(pt, vy, 2.4, fill=1, stroke=0)
            _centered_label(c, lab, pt, vy - 13, 9.6, Stroke, bold=True)
        c.setFillColor(S.EVERGREEN_600)
        c.circle(rx, ry, 2.4, fill=1, stroke=0)
        # The upper-arm label sits to the RIGHT of its tip: drawn above the tip
        # it runs into the question stem printed directly over the figure.
        _centered_label(c, self.base_labels[2], rx + 12, ry - 1, 9.6, Stroke,
                        bold=True)


class AngleBisectorFigure(Figure):
    """An angle split into two equal halves by its bisector.

    An angle is a turn, not a length: drawing it on a number line (as the
    previous figure did) tells a pupil nothing about what "bisect" means.
    Here both halves are drawn at half the stated angle, so the picture
    itself shows the two equal parts.
    """

    def __init__(self, degrees: float, label: str | None = None,
                 half_label: str | None = None, caption=None,
                 width=230, height=132, vertex_label="O",
                 arm_labels=("A", "B"), bisector_label="d"):
        self.degrees = degrees
        self.label = label
        self.half_label = half_label
        self.caption = caption
        self.natural = (width, height)
        self.vertex_label = vertex_label
        self.arm_labels = arm_labels
        self.bisector_label = bisector_label

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        vx, vy = x + 30, y_top - h * 0.80
        r = min(w - 66, h * 0.70)
        lo, hi = 0.0, self.degrees
        mid = self.degrees / 2
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.3)
        for ang in (lo, hi):
            a = math.radians(ang)
            c.line(vx, vy, vx + r * math.cos(a), vy + r * math.sin(a))
        # the bisector, dashed so it reads as a construction line
        a = math.radians(mid)
        bx, by = vx + r * 1.02 * math.cos(a), vy + r * 1.02 * math.sin(a)
        c.setStrokeColor(S.GOLD_600)
        c.setLineWidth(1.1)
        c.setDash(3.2, 2.2)
        c.line(vx, vy, bx, by)
        c.setDash()
        # an arc across each half, so "equal" is visible and not asserted
        for ang, colour in ((lo, S.EVERGREEN_600), (mid, S.GOLD_600)):
            c.setStrokeColor(colour)
            c.setLineWidth(0.9)
            c.arc(vx - 20, vy - 20, vx + 20, vy + 20, ang, mid)
        if self.half_label:
            for ang in (mid / 2, mid + mid / 2):
                aa = math.radians(ang)
                _centered_label(c, self.half_label, vx + 31 * math.cos(aa),
                                vy + 31 * math.sin(aa) - 3.2, 9.2, S.GOLD_700, bold=True)
        if self.label:
            aa = math.radians(mid)
            _centered_label(c, self.label, vx + r * 0.62 * math.cos(aa),
                            vy + r * 0.62 * math.sin(aa) + 9, 9.2, S.EVERGREEN_700)
        c.setFillColor(S.EVERGREEN_600)
        # the upper arm's label goes to the right of its tip so it cannot
        # collide with the stem printed immediately above the figure
        for ang, lab, ox, oy in ((lo, self.arm_labels[0], 2, -13),
                                 (hi, self.arm_labels[1], 11, 3)):
            aa = math.radians(ang)
            px, py = vx + r * math.cos(aa), vy + r * math.sin(aa)
            c.circle(px, py, 2.4, fill=1, stroke=0)
            _centered_label(c, lab, px + ox, py + oy, 9.4, Stroke, bold=True)
        c.circle(vx, vy, 2.6, fill=1, stroke=0)
        _centered_label(c, self.vertex_label, vx - 11, vy - 11, 9.4, Stroke, bold=True)
        _centered_label(c, self.bisector_label, bx + 9, by - 1, 9.0, S.GOLD_700,
                        bold=True)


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
    """Two overlapping sets inside a universal set, with every region named.

    Two mistakes made the earlier version unreliable: the circles were filled
    one over the other, so the intersection was hidden under the second fill,
    and the label positions were guessed as fractions of the radius, so a
    label could fall outside its region.

    This version lays the three regions out explicitly: the lens between the
    circles is the only area where numbers from both sets can sit, and each
    set label is placed in the part of its circle that no other circle covers.
    """

    def __init__(self, left_label="A", right_label="B", only_a="", both="",
                 only_b="", outside="", caption=None, width=260, height=150,
                 u_label="U"):
        self.left_label, self.right_label = left_label, right_label
        self.only_a, self.both, self.only_b = only_a, both, only_b
        self.outside = outside
        self.caption = caption
        self.u_label = u_label
        self.natural = (width, height)

    def _geometry(self, x, y_top, w, h):
        r = min(w * 0.215, h * 0.33)
        cx = x + w / 2
        cy = y_top - h * 0.55
        d = r * 0.62                      # half the distance between centres
        ax, bx = cx - d, cx + d
        return ax, bx, cy, r, d

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        ax, bx, cy, r, d = self._geometry(x, y_top, w, h)
        # the universal set: drawn first, and big enough to hold both circles
        frame_x = ax - r - 10
        frame_w = (bx + r + 10) - frame_x
        frame_y = cy - r - 12
        frame_h = 2 * r + 24
        c.setFillColor(S.PAPER)
        c.setStrokeColor(S.INK_FAINT)
        c.setLineWidth(1.0)
        c.roundRect(frame_x, frame_y, frame_w, frame_h, 3, fill=1, stroke=1)
        _label(c, self.u_label, frame_x + 3, frame_y + frame_h - 8, 8.0, S.INK_FAINT, italic=True)

        # Circles: stroked, with a light wash only where nothing else overlaps.
        # Fill A, then re-fill the lens with a distinct colour so that the
        # intersection reads as its own region.
        # Each set gets its own very light wash. The wash is laid first and the
        # lens is painted over both, so every one of the three regions has a
        # different tone and none of them reads as empty.
        c.setLineWidth(1.1)
        c.setFillColor(S.tint(FillA, 0.28))
        c.circle(ax, cy, r, fill=1, stroke=0)
        c.setFillColor(S.tint(FillB, 0.26))
        c.circle(bx, cy, r, fill=1, stroke=0)
        # the lens: bounded by the two arcs, drawn as a filled path
        import math
        hx = math.sqrt(max(r * r - d * d, 1e-6))
        c.setFillColor(S.tint(FillB, 0.55))
        p = c.beginPath()
        p.moveTo((ax + bx) / 2, cy + hx)
        p.curveTo(ax + d * 0.2, cy + hx * 0.9, ax + d * 0.2, cy - hx * 0.9,
                  (ax + bx) / 2, cy - hx)
        p.curveTo(bx - d * 0.2, cy - hx * 0.9, bx - d * 0.2, cy + hx * 0.9,
                  (ax + bx) / 2, cy + hx)
        p.close()
        c.drawPath(p, fill=1, stroke=0)
        c.setStrokeColor(S.EVERGREEN_700)
        c.setLineWidth(1.1)
        c.circle(ax, cy, r, fill=0, stroke=1)
        c.circle(bx, cy, r, fill=0, stroke=1)

        # Region labels, each placed at the centre of its own region. At the
        # height of the centres the crescent "A only" runs from ax - r to
        # bx - r, so its midpoint is (ax + bx - 2r) / 2; placing the number
        # there keeps it clear of both strokes however wide the label is.
        if self.only_a:
            _centered_label(c, str(self.only_a), (ax + bx) / 2 - r, cy - 3.6, 10.0, S.EVERGREEN_800, bold=True)
        if self.both:
            _centered_label(c, str(self.both), (ax + bx) / 2, cy - 3.6, 10.0, S.GOLD_700, bold=True)
        if self.only_b:
            _centered_label(c, str(self.only_b), (ax + bx) / 2 + r, cy - 3.6, 10.0, S.GOLD_700, bold=True)
        if self.outside:
            _centered_label(c, str(self.outside), frame_x + frame_w - 14, frame_y + 8, 9.0, S.INK_SOFT)

        # set names, above their circles but inside the frame
        _centered_label(c, self.left_label, ax - r * 0.34, cy + r + 6, 10.0, S.EVERGREEN_800, bold=True)
        _centered_label(c, self.right_label, bx + r * 0.34, cy + r + 6, 10.0, S.GOLD_700, bold=True)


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
    """A straight line with labelled points, and optional arrows at the ends.

    The three objects of this chapter must look different on paper:
      * a segment has no arrow and stops at its two endpoints;
      * a half-line has an arrow at exactly one end (and a filled origin
        marker at the other);
      * a straight line has arrows at both ends.
    An earlier version ignored the arrow flags, so all three looked alike and
    the question could be answered only by reading the caption.
    """

    def __init__(self, points: Sequence[Tuple[str, float]], caption=None,
                 width=250, height=62, arrow_left=False, arrow_right=False,
                 marks=(), stop_left=False, stop_right=False):
        self.points = list(points)      # (label, position 0..1)
        self.caption = caption
        self.natural = (width, height)
        self.arrow_left, self.arrow_right = arrow_left, arrow_right
        self.stop_left, self.stop_right = stop_left, stop_right
        self.marks = list(marks)        # (pos, text below)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        y = y_top - h * 0.58
        # leave room for the arrowheads
        pad = 26.0 if (self.arrow_left or self.arrow_right) else 16.0
        x1, x2 = x + pad, x + w - pad
        c.setStrokeColor(Stroke)
        c.setLineWidth(1.3)
        c.line(x1, y, x2, y)

        def arrow(tip_x, direction):
            c.setFillColor(Stroke)
            p = c.beginPath()
            p.moveTo(tip_x, y)
            p.lineTo(tip_x - direction * 7.4, y + 3.0)
            p.lineTo(tip_x - direction * 7.4, y - 3.0)
            p.close()
            c.drawPath(p, fill=1, stroke=0)

        # an arrowhead sits clear of the endpoint marker, so the two never
        # print on top of one another
        if self.arrow_right:
            arrow(x2 + 9.0, 1)
        if self.arrow_left:
            arrow(x1 - 9.0, -1)
        if self.stop_right:
            c.setLineWidth(1.6)
            c.line(x2, y - 6, x2, y + 6)
        if self.stop_left:
            c.setLineWidth(1.6)
            c.line(x1, y - 6, x1, y + 6)

        for pos, text in self.marks:
            px = x1 + (x2 - x1) * pos
            c.setStrokeColor(S.EVERGREEN_700)
            c.setLineWidth(0.9)
            c.line(px, y - 4.5, px, y + 4.5)
            if text:
                _centered_label(c, text, px, y - 14, 8.6, S.INK_SOFT)

        for label, pos in self.points:
            px = x1 + (x2 - x1) * pos
            c.setFillColor(S.PAPER)
            c.setStrokeColor(S.EVERGREEN_800)
            c.setLineWidth(1.2)
            c.circle(px, y, 3.1, fill=1, stroke=1)
            _centered_label(c, label, px, y + 11, 10.0, Stroke, bold=True)


class SegmentRayLine(Figure):
    """The three objects drawn one above another, so they can be compared.

    A question that asks a pupil to tell a segment from a half-line and from a
    straight line is only fair if the three are drawn unambiguously, each
    labelled underneath.
    """

    KINDS = {
        "segment": (False, False),
        "ray": (False, True),
        "line": (True, True),
        "ray_left": (True, False),
    }

    def __init__(self, kinds, labels=None, caption=None, width=260.0, row_h=34.0):
        self.kinds = list(kinds)
        self.labels = list(labels) if labels else []
        self.caption = caption
        self.width = width
        self.natural = (width, row_h * len(self.kinds) + 6)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        row_h = h / max(len(self.kinds), 1)
        for i, kind in enumerate(self.kinds):
            left, right = self.KINDS.get(kind, (False, False))
            cy = y_top - i * row_h - row_h * 0.42
            pad = 26.0
            x1, x2 = x + pad, x + w - pad - 46
            c.setStrokeColor(S.EVERGREEN_800)
            c.setLineWidth(1.4)
            c.line(x1, cy, x2, cy)

            def head(tip, d):
                c.setFillColor(S.EVERGREEN_800)
                p = c.beginPath()
                p.moveTo(tip, cy)
                p.lineTo(tip - d * 7.2, cy + 2.9)
                p.lineTo(tip - d * 7.2, cy - 2.9)
                p.close()
                c.drawPath(p, fill=1, stroke=0)

            if right:
                head(x2 + 0.5, 1)
            if left:
                head(x1 - 0.5, -1)
            if not right:
                c.setLineWidth(1.8)
                c.line(x2, cy - 6, x2, cy + 6)
            if not left:
                c.setLineWidth(1.8)
                c.line(x1, cy - 6, x1, cy + 6)
            if i < len(self.labels):
                _label(c, self.labels[i], x + w - 42, cy - 3.2, 9.4, S.INK_SOFT, italic=True)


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
    AB and N on AC. Every point is computed at the stated ratio, so the drawing
    never claims a proportionality its labels do not have. `ratio2` places N
    independently; when the two ratios differ the figure draws no parallelism
    chevrons and the crossing line is visibly not parallel to BC."""

    def __init__(self, ratio=(3, 5), ratio2=None, labels=("A", "B", "C", "M", "N"), caption=None, width=230, height=165, show_lengths: dict | None = None):
        self.num, self.den = ratio
        self.num2, self.den2 = ratio2 if ratio2 else ratio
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
        f2 = self.num2 / self.den2
        m = (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)
        n = (a[0] + (cc[0] - a[0]) * f2, a[1] + (cc[1] - a[1]) * f2)

        c.setStrokeColor(Stroke)
        c.setLineWidth(1.25)
        c.line(*a, *b)
        c.line(*a, *cc)
        c.line(*b, *cc)
        c.setStrokeColor(S.GOLD_600)
        c.setLineWidth(1.5)
        c.line(*m, *n)

        # chevrons only when the construction really is parallel
        is_parallel = abs(f - f2) < 1e-9
        for p1, p2 in (((m, n), (b, cc)) if is_parallel else ()):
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

        segments = {"AB": (a, b), "AC": (a, cc), "BC": (b, cc), "AM": (a, m),
                    "AN": (a, n), "MN": (m, n), "MB": (m, b), "NC": (n, cc)}
        cx, cy = (a[0] + b[0] + cc[0]) / 3, (a[1] + b[1] + cc[1]) / 3
        for name, label in self.show_lengths.items():
            p1, p2 = segments[name]
            mx, my = (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2
            dx, dy = mx - cx, my - cy
            k = math.hypot(dx, dy) or 1
            _centered_label(c, label, mx + dx / k * 16, my + dy / k * 16 - 3, 8.8, S.EVERGREEN_800, bold=True)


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
    """Lengths drawn to a common scale, as horizontal bars from one zero line.

    `parts` are (label, value). Every bar starts on the same vertical line and
    its length is proportional to its value, so the picture can be compared
    and read. Pass `unit_total` when the values are parts of a known whole:
    the bar is then measured against that whole rather than against the
    largest part, which is what makes a missing-part question visible.
    """

    def __init__(self, parts, caption=None, width=300, height=None,
                 unit_total: float | None = None, gap=14.0, bar_h=16.0):
        self.parts = list(parts)
        self.caption = caption
        self.gap = gap
        self.unit_total = unit_total
        self.bar_h = bar_h
        self.width = width
        self.natural = (width, len(self.parts) * (bar_h + gap) + 10)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        values = [v for _, v in self.parts]
        if not values:
            return
        # the scale: either the declared whole, or the largest single part
        scale_top = self.unit_total if self.unit_total else max(values)
        scale_top = max(scale_top, 1e-9)
        label_w = 30.0
        track = max(w - label_w - 34.0, 12.0)
        bh = min(self.bar_h, (h - 6) / max(len(self.parts), 1) - self.gap * 0.5)
        bh = max(bh, 4.0)
        axis_x = x + label_w
        c.setStrokeColor(S.INK_FAINT)
        c.setLineWidth(0.9)
        c.line(axis_x, y_top - 1,
               axis_x, y_top - len(self.parts) * (bh + self.gap))
        for i, (label, v) in enumerate(self.parts):
            y = y_top - 2 - i * (bh + self.gap)
            length = max(track * min(v / scale_top, 1.0), 2.0)
            c.setFillColor(S.tint(FillA, 0.45) if i % 2 == 0 else S.tint(FillB, 0.5))
            c.setStrokeColor(Stroke)
            c.setLineWidth(1.0)
            c.rect(axis_x, y - bh, length, bh, fill=1, stroke=1)
            _label(c, label, x + 2, y - bh + bh * 0.30, min(9.0, bh * 1.15),
                   S.EVERGREEN_800, bold=True)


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
        # The radius label sits just BELOW the base line, because the space
        # above it is where the height label lives and the two used to overlap.
        if self.radius_label:
            _centered_label(c, self.radius_label, cx + r / 2, base_y - r * 0.42, 8.8, S.GOLD_700, bold=True)
        if self.height_label:
            _label(c, self.height_label, cx + 6, (apex_y + base_y) / 2 - 3, 8.8, S.GOLD_700, bold=True)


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
        # The marked angle is the acute one at the upper intersection, between
        # the upper parallel (towards the left) and the transversal (upwards).
        ox = tx1 + (tx2 - tx1) * (y1 - (y_top - h * 0.10)) / ((y_top - h * 0.94) - (y_top - h * 0.10))
        c.setStrokeColor(S.GOLD_600)
        c.setLineWidth(1.1)
        c.arc(ox - 17, y1 - 17, ox + 17, y1 + 17, 180, -self.angle)
        # Put the number on the bisector of the marked wedge, far enough out
        # that it clears both strokes, rather than in a fixed corner where it
        # can land on the transversal.
        slope = (y_top - h * 0.94) - (y_top - h * 0.10)      # rise over the run
        run = tx2 - tx1
        tr_deg = math.degrees(math.atan2(slope, run))
        mid = 180 - (180 - tr_deg) / 2                       # halfway to the transversal
        rad = 21.0
        lx = ox + rad * math.cos(math.radians(mid))
        ly = y1 + rad * math.sin(math.radians(mid))
        _centered_label(c, self.label, lx, ly - 3.2, 8.8, S.GOLD_700, bold=True)
        c.setFillColor(S.EVERGREEN_600)
        c.circle(ox, y1, 2.4, fill=1, stroke=0)


# ═══════════════════════════════════════════════════════════════════════════
# Primary-grade visual figures
#
# Grade 2 and Grade 3 readers should be able to solve these from the picture.
# Each class draws one idea and nothing else, and every figure is sized so the
# question and its picture share a page.
# ═══════════════════════════════════════════════════════════════════════════

def draw_shape(c: Canvas, shape: str, cx: float, cy: float, r: float,
               colour=None, filled: bool = True) -> None:
    """Draw a named shape centred at (cx, cy) with radius r.

    Colours come from the primary palette so the same shape keeps the same
    identity across a sequence: a child can follow the pattern by colour as
    well as by form.
    """
    col = colour or S.primary(0)
    c.setStrokeColor(S.INK)
    c.setLineWidth(1.1)
    fill = col if filled else S.PAPER
    if shape == "square":
        c.setFillColor(fill)
        c.rect(cx - r * 0.86, cy - r * 0.86, r * 1.72, r * 1.72, fill=1, stroke=1)
    elif shape == "circle":
        c.setFillColor(fill)
        c.circle(cx, cy, r * 0.92, fill=1, stroke=1)
    elif shape == "triangle":
        p = c.beginPath()
        p.moveTo(cx, cy + r)
        p.lineTo(cx + r * 0.93, cy - r * 0.78)
        p.lineTo(cx - r * 0.93, cy - r * 0.78)
        p.close()
        c.setFillColor(fill)
        c.drawPath(p, fill=1, stroke=1)
    elif shape == "diamond":
        p = c.beginPath()
        p.moveTo(cx, cy + r)
        p.lineTo(cx + r * 0.82, cy)
        p.lineTo(cx, cy - r)
        p.lineTo(cx - r * 0.82, cy)
        p.close()
        c.setFillColor(fill)
        c.drawPath(p, fill=1, stroke=1)
    elif shape == "star":
        pts = []
        for k in range(10):
            ang = math.pi / 2 + k * math.pi / 5
            rad = r * (1.06 if k % 2 == 0 else 0.44)
            pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
        p = c.beginPath()
        p.moveTo(*pts[0])
        for q in pts[1:]:
            p.lineTo(*q)
        p.close()
        c.setFillColor(fill)
        c.drawPath(p, fill=1, stroke=1)
    elif shape == "heart":
        # two arcs and a point: enough for a young reader to recognise
        c.setFillColor(fill)
        p = c.beginPath()
        p.moveTo(cx, cy - r * 0.95)
        p.curveTo(cx - r * 1.35, cy + r * 0.05, cx - r * 0.52, cy + r * 1.15, cx, cy + r * 0.30)
        p.curveTo(cx + r * 0.52, cy + r * 1.15, cx + r * 1.35, cy + r * 0.05, cx, cy - r * 0.95)
        p.close()
        c.drawPath(p, fill=1, stroke=1)


class ShapeSequence(Figure):
    """A left-to-right picture sequence with an optional missing cell.

    `cells` is a list of (shape, colour_name) pairs. The rule the child must
    find is carried by both attributes, so a growing pattern can change count
    and a repeating pattern can change shape.
    """

    def __init__(self, cells, caption=None, cell=44.0, missing_at=None,
                 arrow_between=True, width=None):
        self.cells = list(cells)
        self.caption = caption
        self.cell = cell
        self.missing_at = missing_at
        self.arrow_between = arrow_between
        n = max(1, len(self.cells))
        self.natural = (width or n * cell + 10, cell + 6)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        n = len(self.cells)
        cell = min(w / n, h)
        r = cell * 0.27
        for i, item in enumerate(self.cells):
            cx = x + i * cell + cell / 2
            cy = y_top - h / 2
            if i == self.missing_at or item is None:
                c.setStrokeColor(S.GOLD_600)
                c.setLineWidth(1.3)
                c.setDash(3, 2.4)
                c.setFillColor(S.GOLD_50)
                c.rect(cx - cell * 0.34, cy - cell * 0.34, cell * 0.68, cell * 0.68,
                       fill=1, stroke=1)
                c.setDash()
                _centered_label(c, "?", cx, cy - r * 0.62, cell * 0.38, S.GOLD_700, bold=True)
            else:
                if isinstance(item, tuple):
                    shape, colour = item[0], (item[1] if len(item) > 1 else None)
                else:
                    shape, colour = item, None
                draw_shape(c, shape, cx, cy, r,
                           colour=S.primary(colour) if isinstance(colour, str) else (colour or S.primary(i)))
            if self.arrow_between and i < n - 1:
                ax = x + (i + 1) * cell - 2
                c.setStrokeColor(S.INK_FAINT)
                c.setLineWidth(0.8)
                c.line(ax - 5, cy, ax + 3, cy)
                c.line(ax + 3, cy, ax, cy + 2.2)
                c.line(ax + 3, cy, ax, cy - 2.2)


class BlockTower(Figure):
    """Cubes stacked in columns — counting, volume, and 'how many more'.

    The drawing is a true isometric projection of unit cubes, so a child can
    count the cubes and the count is the answer to the arithmetic.
    """

    def __init__(self, heights, caption=None, unit=17.0, baseline=None, width=None,
                 depth: int = 1):
        self.heights = list(heights)
        self.caption = caption
        self.unit = unit
        # `depth` cubes recede behind each column. A 4 x 3 x 2 box drawn flat
        # looks like a wall of twelve; with depth 2 it reads as the box.
        self.depth = max(1, int(depth))
        n = max(1, len(self.heights))
        top = max(self.heights or [1])
        self.natural = (width or n * (unit * 2.1) + 16 + (self.depth - 1) * unit * 0.62,
                        top * unit * 1.16 + 14 + (self.depth - 1) * unit * 0.34)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        top = max(self.heights) if self.heights else 1
        cols = len(self.heights) or 1
        d = self.depth
        # Reserve the extra room the receding faces need before solving for unit.
        span_x = cols * 2.1 + (d - 1) * 0.62 + 0.6
        span_y = top * 1.16 + (d - 1) * 0.34 + 0.6
        unit = min(h / span_y, w / span_x)
        dx, dy = unit * 0.62, unit * 0.34          # isometric offsets
        base_y = y_top - h + 3 + (d - 1) * dy
        # Painter's order: furthest cube first, so nearer faces cover it.
        for back in range(d - 1, -1, -1):
            for col, n in enumerate(self.heights):
                ox = x + 8 + col * unit * 2.05 + back * dx
                oy = base_y + back * dy
                for level in range(n):
                    by = oy + level * unit * 0.86
                    face = S.primary(col)
                    # front face
                    c.setFillColor(face)
                    c.setStrokeColor(S.INK)
                    c.setLineWidth(0.7)
                    c.rect(ox, by, unit, unit * 0.86, fill=1, stroke=1)
                    # top face, a parallelogram
                    p = c.beginPath()
                    p.moveTo(ox, by + unit * 0.86)
                    p.lineTo(ox + dx, by + unit * 0.86 + dy)
                    p.lineTo(ox + unit + dx, by + unit * 0.86 + dy)
                    p.lineTo(ox + unit, by + unit * 0.86)
                    p.close()
                    c.setFillColor(S.lighter(face, 0.30))
                    c.drawPath(p, fill=1, stroke=1)
                    # right face
                    p = c.beginPath()
                    p.moveTo(ox + unit, by)
                    p.lineTo(ox + unit + dx, by + dy)
                    p.lineTo(ox + unit + dx, by + unit * 0.86 + dy)
                    p.lineTo(ox + unit, by + unit * 0.86)
                    p.close()
                    c.setFillColor(S.lighter(face, 0.14))
                    c.drawPath(p, fill=1, stroke=1)


class SymmetryFigure(Figure):
    """A grid picture with a dashed mirror line.

    The child decides whether the picture is symmetric about the line, or
    completes it. The right half can be drawn mirrored automatically.
    """

    def __init__(self, grid, mirror="vertical", complete=False, caption=None,
                 cell=24.0, show_line=True, axis_offset=0.0):
        self.grid = list(grid)
        self.rows = len(self.grid)
        self.cols = max(len(r) for r in self.grid)
        self.mirror = mirror
        self.complete = complete
        self.caption = caption
        self.cell = cell
        self.show_line = show_line
        self.axis_offset = axis_offset
        self.natural = (self.cols * cell + 16, self.rows * cell + 16)

    def _cell(self, r: int, col: int):
        row = self.grid[r]
        return row[col] if col < len(row) else "."

    def _mirror_col(self, col: int) -> int:
        return self.cols - 1 - col

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        cell = min(w / self.cols, h / self.rows)
        ox = x + (w - self.cols * cell) / 2
        oy = y_top - (h - self.rows * cell) / 2
        palette = [S.primary(0), S.primary(3), S.primary(2), S.primary(1)]
        inset = cell * 0.10           # gutter so tiles never touch
        for r in range(self.rows):
            for col in range(self.cols):
                ch = self._cell(r, col)
                if ch == ".":
                    continue
                colour = palette[ord(ch) % len(palette)]
                cy = oy - r * cell - cell / 2
                targets = {col}
                if self.complete and col <= self._mirror_col(col):
                    targets = {col, self._mirror_col(col)}
                for cc in targets:
                    px = ox + cc * cell + cell / 2
                    c.setFillColor(colour)
                    c.setStrokeColor(S.INK)
                    c.setLineWidth(0.7)
                    c.rect(px - cell / 2 + inset, cy - cell / 2 + inset,
                           cell - 2 * inset, cell - 2 * inset, fill=1, stroke=1)
        if self.show_line:
            c.setStrokeColor(S.GOLD_600)
            c.setLineWidth(1.2)
            c.setDash(4, 3)
            if self.mirror == "vertical":
                mx = ox + (self.cols / 2) * cell + self.axis_offset
                c.line(mx, oy + 5, mx, oy - self.rows * cell - 5)
            else:
                my = oy - (self.rows / 2) * cell
                c.line(ox - 4, my, ox + self.cols * cell + 4, my)
            c.setDash()


class GroupCounting(Figure):
    """Objects arranged in groups, drawn as tally-like clusters."""

    def __init__(self, groups, caption=None, per_row=None, unit=15.0, gap=13.0):
        self.groups = list(groups)          # list of counts
        self.caption = caption
        self.per_row = per_row or len(self.groups)
        self.unit = unit
        self.gap = gap
        self.rows = (len(self.groups) + self.per_row - 1) // self.per_row
        widest = max(self.groups) if self.groups else 1
        gw = min(widest, 6) * (unit * 2.15) + gap
        self.natural = (self.per_row * gw + gap, self.rows * (unit * 2.3 + 6) + 10)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        gw = w / self.per_row
        rh = h / max(1, self.rows)
        for i, n in enumerate(self.groups):
            gr, gc = divmod(i, self.per_row)
            gx = x + gc * gw + self.gap / 2
            gy = y_top - gr * rh - 6
            # group frame
            c.setStrokeColor(S.RULE)
            c.setLineWidth(0.8)
            c.setFillColor(S.PAPER)
            c.rect(gx, gy - rh + 6, gw - self.gap, rh - 8, fill=1, stroke=1)
            per_line = min(n, 6) or 1
            r = self.unit * 0.42
            for k in range(n):
                rr, cc = divmod(k, per_line)
                cx = gx + 9 + cc * (self.unit * 1.55) + r
                cy = gy - 14 - rr * (self.unit * 1.5)
                if cy < gy - rh + 12:
                    break
                draw_shape(c, "circle", cx, cy, r * 0.9, colour=S.primary(i))


class GrowingCount(Figure):
    """Counts of objects in successive stages, drawn as real objects.

    The arithmetic the question asks about is visible: a child counting the
    circles in each panel is doing the same operation the rule describes.
    Objects are laid out in one row where they fit and wrap to a second row
    only when the count is large, so the size stays comfortable to look at.
    """

    def __init__(self, counts, shape="circle", caption=None, stage_labels=None,
                 cell=58.0, missing_at=None):
        self.counts = list(counts)
        self.shape = shape
        self.caption = caption
        self.stage_labels = list(stage_labels or [])
        self.missing_at = missing_at
        n = max(1, len(self.counts))
        self.natural = (n * cell + 8, cell + 14)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        n = len(self.counts)
        cell = min(w / n, h)
        label_h = 11.0 if self.stage_labels else 0.0
        body_h = h - label_h - 6
        for i, count in enumerate(self.counts):
            cx0 = x + i * cell + cell / 2
            if i == self.missing_at or count is None:
                c.setStrokeColor(S.GOLD_600)
                c.setLineWidth(1.3)
                c.setDash(3, 2.4)
                c.setFillColor(S.GOLD_50)
                c.rect(cx0 - cell * 0.42, y_top - body_h - 2,
                       cell * 0.84, body_h, fill=1, stroke=1)
                c.setDash()
                _centered_label(c, "?", cx0, y_top - body_h / 2 - 5,
                                cell * 0.34, S.GOLD_700, bold=True)
            else:
                rows = 1 if count <= 5 else 2
                per_row = count if rows == 1 else (count + 1) // 2
                r = min(cell * 0.145,
                        (body_h - 8) / (rows * 2.5),
                        (cell - 6) / (per_row * 2.35))
                r = max(r, 2.6)
                total_w = per_row * r * 2.35
                for k in range(count):
                    rr, cc = divmod(k, per_row)
                    px = cx0 - total_w / 2 + r * 1.18 + cc * r * 2.35
                    py = y_top - 8 - r - rr * r * 2.45
                    draw_shape(c, self.shape, px, py, r, colour=S.primary(i))
            if self.stage_labels and i < len(self.stage_labels):
                _centered_label(c, self.stage_labels[i], cx0,
                                y_top - h + 1, 7.6, S.INK_FAINT)


class Row(Figure):
    """Several figures drawn side by side as one unit.

    A question that compares two bar models, or that shows a sequence and the
    answer box beside it, needs the parts to keep their relative scale. Row
    draws each child at its natural proportions and spaces them evenly.
    """

    def __init__(self, figures, gap=18.0, caption=None, align="bottom"):
        self.figures = [f for f in figures if f is not None]
        self.gap = gap
        self.caption = caption
        self.align = align
        if not self.figures:
            self.natural = (120.0, 60.0)
            return
        widths = [f.natural[0] for f in self.figures]
        heights = [f.natural[1] for f in self.figures]
        self.natural = (sum(widths) + self.gap * (len(widths) - 1), max(heights))

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        if not self.figures:
            return
        widths = [f.natural[0] for f in self.figures]
        heights = [f.natural[1] for f in self.figures]
        total = sum(widths) + self.gap * (len(widths) - 1)
        scale = min(1.0, w / total)
        cx = x + (w - total * scale) / 2
        for f, fw, fh in zip(self.figures, widths, heights):
            dw, dh = fw * scale, fh * scale
            if self.align == "bottom":
                fy = y_top - h + dh
            elif self.align == "top":
                fy = y_top
            else:
                fy = y_top - (h - dh) / 2
            f.render(c, cx, fy, dw, dh, caption=False)
            cx += dw + self.gap * scale


class Stack(Figure):
    """Figures drawn one above another, used inside a Row cell."""

    def __init__(self, figures, gap=8.0, caption=None):
        self.figures = [f for f in figures if f is not None]
        self.gap = gap
        self.caption = caption
        if not self.figures:
            self.natural = (160.0, 60.0)
            return
        widths = [f.natural[0] for f in self.figures]
        heights = [f.natural[1] for f in self.figures]
        self.natural = (max(widths), sum(heights) + self.gap * (len(heights) - 1))

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        if not self.figures:
            return
        widths = [f.natural[0] for f in self.figures]
        heights = [f.natural[1] for f in self.figures]
        total = sum(heights) + self.gap * (len(heights) - 1)
        scale = min(1.0, h / total, w / max(widths))
        cy = y_top - (h - total * scale) / 2
        for f, fw, fh in zip(self.figures, widths, heights):
            dw, dh = fw * scale, fh * scale
            f.render(c, x + (w - dw) / 2, cy, dw, dh, caption=False)
            cy -= dh + self.gap * scale


class Panel(Figure):
    """A figure under a small caption plate — the unit for comparison figures.

    `title` sits above the drawing as a quiet label, so a Row of Panels reads
    as 'picture A, picture B' rather than as one undifferentiated image.
    """

    def __init__(self, figure, title="", caption=None, pad=6.0, title_h=13.0):
        self.figure = figure
        self.title = title
        self.caption = caption
        self.pad = pad
        self.title_h = title_h if title else 0.0
        fw, fh = figure.natural
        self.natural = (fw + 2 * pad, fh + 2 * pad + self.title_h)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        inner_h = h - 2 * self.pad - self.title_h
        inner_w = w - 2 * self.pad
        if self.title:
            _centered_label(c, self.title, x + w / 2, y_top - 10.0, 8.2, S.INK_SOFT, bold=True)
        self.figure.render(c, x + self.pad, y_top - self.title_h - self.pad,
                           inner_w, inner_h, caption=False)


class AbacusFigure(Figure):
    """A school abacus: one rod per place, beads counted from the bar.

    This is the competition's own instrument, so it is drawn the way a child
    meets it — a wooden frame, one colour per place, every bead countable.
    The number shown is exactly the number of beads on each rod, so a
    place-value question can be answered by looking.
    """

    PLACES = {3: ("H", "T", "O"), 4: ("Th", "H", "T", "O"), 2: ("T", "O")}

    BEAD_PITCH = 2.06      # centre-to-centre distance, in bead radii
    BEADS = 10             # every rod holds ten, whatever the digit

    def __init__(self, digits, caption=None, rod_names=None, bead=5.2, gap=26.0):
        self.digits = list(digits)
        self.caption = caption
        self.bead = bead
        self.gap = gap
        n = len(self.digits)
        self.rod_names = list(rod_names or self.PLACES.get(n, [])[:n])
        span = self.rod_span(self.BEAD_PITCH * bead, bead)
        self.natural = (n * gap + gap * 0.9, span + 52)

    @classmethod
    def rod_span(cls, pitch: float, bead_r: float) -> float:
        """Height needed so ten beads still fit on the longest rod."""
        return (cls.BEADS - 1) * pitch + 2 * bead_r

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        n = len(self.digits)
        gap = min(self.gap, (w - 24) / max(n, 1))
        # shrink the beads until ten of them fit the height we were given
        avail = h - 54.0
        bead_r = min(self.bead, gap * 0.40,
                     avail / ((self.BEADS - 1) * self.BEAD_PITCH + 2))
        pitch = self.BEAD_PITCH * bead_r
        span = (self.BEADS - 1) * pitch + 2 * bead_r
        left = x + (w - (n - 1) * gap) / 2
        rail_h = 5.0
        top = y_top - 12
        bottom = top - span - 2 * rail_h
        # frame: two rails and two stiles, drawn as a real abacus is built
        c.setStrokeColor(S.EVERGREEN_800)
        c.setFillColor(S.GOLD_100)
        c.setLineWidth(1.2)
        c.roundRect(left - gap * 0.52, bottom - 10, (n - 1) * gap + gap * 1.04,
                    top - bottom + 20, 3.5, fill=1, stroke=1)
        c.setFillColor(S.GOLD_300)
        c.setLineWidth(1.0)
        c.rect(left - gap * 0.52, top - rail_h,
               (n - 1) * gap + gap * 1.04, rail_h, fill=1, stroke=1)
        c.rect(left - gap * 0.52, bottom + rail_h,
               (n - 1) * gap + gap * 1.04, rail_h, fill=1, stroke=1)
        # rods and beads, resting against the upper rail
        for i in range(n):
            cx = left + i * gap
            c.setStrokeColor(S.EVERGREEN_700)
            c.setLineWidth(1.0)
            c.line(cx, bottom + rail_h, cx, top - rail_h)
            colour = S.primary(i)
            for k in range(self.digits[i]):
                cy = top - rail_h - bead_r - k * pitch
                c.setFillColor(colour)
                c.setStrokeColor(S.INK)
                c.setLineWidth(0.55)
                c.circle(cx, cy, bead_r, fill=1, stroke=1)
                # a bead is a torus: an inner highlight reads at any size
                if bead_r > 4.2:
                    c.setFillColor(S.lighter(colour, 0.45))
                    c.circle(cx, cy + bead_r * 0.26, bead_r * 0.34, fill=1, stroke=0)
            if self.rod_names and i < len(self.rod_names):
                _centered_label(c, self.rod_names[i], cx, bottom - 21, 8.4,
                                S.EVERGREEN_800, bold=True)


class PlaceValueBlocks(Figure):
    """Hundreds flats, tens rods and ones cubes, laid out as a class set.

    A flat is a ten-by-ten square, a rod is one column of ten, a cube is one
    unit \u2014 so the ratio between the three banks is the ratio between the
    place values. When a bank is drawn small the individual units merge, and
    the block then carries a printed label instead of pretending to be
    countable.
    """

    MIN_UNIT = 5.0        # below this, units merge and a label takes over
    STEP = 10.0           # spacing between flats, in units

    def __init__(self, hundreds=0, tens=0, ones=0, caption=None, unit=6.0,
                 show_labels=True, max_width=236.0):
        self.h = int(hundreds)
        self.t = int(tens)
        self.o = int(ones)
        self.caption = caption
        self.unit = unit
        self.show_labels = show_labels
        self.max_width = max_width
        # the unit actually used at this width decides the height that is used
        u = min(unit, (max_width - 16) / max(self._needed_units(), 1e-6))
        self.natural = (max_width, 10 * max(u, 1.2) + 22)

    # how many units wide the whole picture needs
    def _needed_units(self) -> float:
        w = 0.0
        if self.h:
            w += self.h * self.STEP + (self.h - 1) * 1.2
        if self.t:
            w += (4.0 if self.h else 0.0) + self.t * 1.30
        if self.o:
            w += (4.0 if (self.h or self.t) else 0.0) + min(self.o, 10) * 1.26
            if self.o > 10:
                w = max(w, 0.0)
        return max(w, 1.0)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        need = self._needed_units()
        unit = min(self.unit, (w - 16) / need, (h - 26) / 10.0)
        unit = max(unit, 1.2)
        tiny = unit < self.MIN_UNIT
        top = y_top - 6
        cy = top - 10 * unit        # bottom of the tallest bank
        cursor = x + 8

        def bank_label(text, bx, bw):
            if self.show_labels and not tiny:
                _centered_label(c, text, bx + bw / 2, top - 10 * unit - 13,
                                max(6.4, min(7.6, unit * 0.9)), S.INK_FAINT)

        # hundreds: ten-by-ten flats
        hb_x = cursor
        for k in range(self.h):
            fx = cursor + k * (self.STEP + 1.2) * unit
            c.setStrokeColor(S.EVERGREEN_700)
            c.setLineWidth(0.45 if not tiny else 0.8)
            c.setFillColor(S.lighter(S.primary(3), 0.30))
            c.rect(fx, cy, 10 * unit, 10 * unit, fill=1, stroke=1)
            if not tiny:
                c.setLineWidth(0.22)
                for i in range(1, 10):
                    c.line(fx + i * unit, cy, fx + i * unit, cy + 10 * unit)
                    c.line(fx, cy + i * unit, fx + 10 * unit, cy + i * unit)
        if self.h:
            cursor += (self.h * self.STEP + (self.h - 1) * 1.2) * unit + 3.5 * unit
            bank_label(f"{self.h} hundred{'s' if self.h != 1 else ''}" +
                       ("  \u00b7  10\u00d710" if not tiny else ""), hb_x, self.h * self.STEP * unit)

        # tens: one upright rod of ten units each
        tb_x = cursor if self.t else cursor
        for k in range(self.t):
            rx = cursor + k * 1.30 * unit
            c.setStrokeColor(S.EVERGREEN_700)
            c.setLineWidth(0.45 if not tiny else 0.8)
            c.setFillColor(S.lighter(S.primary(2), 0.30))
            c.rect(rx, cy, unit, 10 * unit, fill=1, stroke=1)
            if not tiny:
                c.setLineWidth(0.22)
                for i in range(1, 10):
                    c.line(rx, cy + i * unit, rx + unit, cy + i * unit)
        if self.t:
            cursor += self.t * 1.30 * unit + 3.0 * unit
            bank_label(f"{self.t} ten{'s' if self.t != 1 else ''}", tb_x, self.t * 1.30 * unit)

        # ones: unit cubes, wrapped at ten per row
        ob_x = cursor if self.o else cursor
        rows_used = 0
        for k in range(self.o):
            rr, cc = divmod(k, 10)
            rows_used = rr + 1
            bx = cursor + cc * 1.26 * unit
            by = cy + rr * 1.26 * unit
            c.setStrokeColor(S.EVERGREEN_700)
            c.setLineWidth(0.45 if not tiny else 0.8)
            c.setFillColor(S.lighter(S.primary(0), 0.30))
            c.rect(bx, by, unit, unit, fill=1, stroke=1)
            if not tiny:
                c.setLineWidth(0.2)

        if self.show_labels:
            if tiny and not self.caption:
                # at this size the units merge: state the number instead of
                # pretending the picture can be counted
                _centered_label(c, f"{self.h} H  \u00b7  {self.t} T  \u00b7  {self.o} O",
                                x + w / 2, y_top - h + 2, 7.4, S.INK_SOFT, bold=True)
            elif self.o:
                bank_label(f"{self.o} one{'s' if self.o != 1 else ''}", ob_x,
                           min(self.o, 10) * 1.26 * unit)


class HundredChart(Figure):
    """A 10x10 chart 1-100, with chosen numbers ringed.

    Moving one square right adds one; moving down adds ten. Ringing two
    squares makes the +10 / -10 relationship visible rather than asserted.
    """

    def __init__(self, ring=(), cell=15.0, caption=None, shade=()):
        self.ring = set(ring)
        self.shade = set(shade)
        self.cell = cell
        self.caption = caption
        self.natural = (10 * cell + 4, 10 * cell + 4)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        cell = min(w / 10, h / 10)
        ox = x + (w - 10 * cell) / 2
        oy = y_top - (h - 10 * cell) / 2
        for k in range(100):
            r, col = divmod(k, 10)
            n = k + 1
            bx = ox + col * cell
            by = oy - (r + 1) * cell
            c.setFillColor(S.lighter(S.primary(3), 0.74) if n in self.shade else S.PAPER)
            c.setStrokeColor(S.RULE)
            c.setLineWidth(0.4)
            c.rect(bx, by, cell, cell, fill=1, stroke=1)
            _centered_label(c, str(n), bx + cell / 2, by + cell * 0.30,
                            min(6.6, cell * 0.46), S.INK_SOFT)
            if n in self.ring:
                c.setStrokeColor(S.GOLD_700)
                c.setLineWidth(1.5)
                c.circle(bx + cell / 2, by + cell * 0.44, cell * 0.40, fill=0, stroke=1)


class BalancePicture(Figure):
    """A balance with counted objects on each pan.

    Left and right are counts drawn as shapes, not numerals, so a question
    such as 'what must be added to make it balance' is answered by looking.
    Geometry is laid out from a fixed vertical budget so that the pans, the
    hangers, the beam and the stand never collide.
    """

    H_BUDGET = 120.0          # total vertical space the drawing needs

    def __init__(self, left, right, caption=None, left_shape="circle",
                 right_shape="square", beam="level", unit=10.0):
        self.left = left
        self.right = right
        self.caption = caption
        self.left_shape = left_shape
        self.right_shape = right_shape
        self.beam = beam
        self.unit = unit
        whole = max(left, right, 1)
        per_row = min(whole, 5)
        pan_w = per_row * unit * 1.85 + 18
        self.natural = (2 * pan_w + 26, self.H_BUDGET)

    def _objects(self, c, items, cx, pan_top, shape, colour, u):
        per_row = max(1, min(items, 5))
        total_w = per_row * u * 1.85
        for k in range(items):
            rr, cc = divmod(k, per_row)
            px = cx - total_w / 2 + u * 0.93 + cc * u * 1.85
            py = pan_top + u * 0.88 + rr * u * 1.76
            draw_shape(c, shape, px, py, u * 0.70, colour=colour)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        whole = max(self.left, self.right, 1)
        per_row = max(1, min(whole, 5))
        rows = (whole + per_row - 1) // per_row
        u = min(self.unit,
                (w - 26) / (2 * (per_row * 1.85 + 4)),
                (h - 78) / (rows * 1.76 + 1.4))
        u = max(u, 2.0)

        base_y = y_top - h + 6              # the floor of the stand
        stand_h = u * 1.4
        pivot_y = base_y + stand_h + u * 2.3
        arm = (w - 26) / 2 - u * 1.4
        tilt = {"level": 0.0, "left": -0.075, "right": 0.075}.get(self.beam, 0.0)
        ly = pivot_y + tilt * arm * 2.0
        ry = pivot_y - tilt * arm * 2.0
        mid = x + w / 2

        c.setStrokeColor(S.EVERGREEN_800)
        c.setLineWidth(1.8)
        c.line(mid, base_y, mid, pivot_y)
        c.line(mid - u * 3.2, base_y, mid + u * 3.2, base_y)

        c.setLineWidth(2.0)
        c.line(mid - arm, ly, mid + arm, ry)

        hang = u * 1.6
        c.setLineWidth(0.9)
        c.setStrokeColor(S.INK_FAINT)
        c.line(mid - arm, ly, mid - arm, ly - hang)
        c.line(mid + arm, ry, mid + arm, ry - hang)

        for cx, cy, items, shape, colour in (
            (mid - arm, ly - hang, self.left, self.left_shape, S.primary(0)),
            (mid + arm, ry - hang, self.right, self.right_shape, S.primary(3)),
        ):
            pan_w = max(min(items or 1, per_row) * u * 1.85 + u * 1.4, u * 2.8)
            pan_bottom = cy - u * 1.0
            c.setStrokeColor(S.EVERGREEN_800)
            c.setLineWidth(1.1)
            c.setFillColor(S.GOLD_100)
            c.roundRect(cx - pan_w / 2, pan_bottom, pan_w, u * 0.62, 2.0, fill=1, stroke=1)
            self._objects(c, items, cx, pan_bottom + u * 0.62, shape, colour, u)

        c.setFillColor(S.EVERGREEN_900)
        c.circle(mid, pivot_y, max(2.2, u * 0.26), fill=1, stroke=0)


class NumberGrid(Figure):
    """A grid of numerals or short expressions, with optional empty cells.

    Used where the content is a list of sums or a family of numbers rather than
    a shape: the cells keep the columns aligned, which is what makes a pattern
    visible at a glance.
    """

    def __init__(self, cells, cols=2, caption=None, cell_w=112.0, cell_h=22.0,
                 align="center", missing=None, highlight=None):
        self.cells = [str(c) for c in cells]
        self.cols = cols
        self.caption = caption
        self.cell_w = cell_w
        self.cell_h = cell_h
        self.align = align
        self.missing = set(missing or [])
        self.highlight = set(highlight or [])
        rows = (len(self.cells) + cols - 1) // cols
        self.natural = (cols * cell_w + 8, rows * cell_h + 8)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        rows = (len(self.cells) + self.cols - 1) // self.cols
        cw = w / self.cols
        ch = h / max(rows, 1)
        for i, text in enumerate(self.cells):
            r, col = divmod(i, self.cols)
            bx = x + col * cw
            by = y_top - (r + 1) * ch
            if i in self.highlight:
                c.setFillColor(S.GOLD_50)
                c.setStrokeColor(S.GOLD_300)
                c.setLineWidth(0.7)
                c.roundRect(bx + 2, by + 2, cw - 4, ch - 4, 2.5, fill=1, stroke=1)
            if i in self.missing:
                c.setStrokeColor(S.GOLD_600)
                c.setLineWidth(1.1)
                c.setDash(3, 2.2)
                c.setFillColor(S.GOLD_50)
                c.roundRect(bx + cw * 0.30, by + ch * 0.14, cw * 0.40, ch * 0.72,
                            2.0, fill=1, stroke=1)
                c.setDash()
                _centered_label(c, "?", bx + cw / 2, by + ch * 0.34, min(11.0, ch * 0.46),
                                S.GOLD_700, bold=True)
                continue
            size = min(11.0, ch * 0.46)
            from .inline import measure
            tw = measure(text, size)
            tx = bx + (cw - tw) / 2 if self.align == "center" else bx + 8
            _label(c, text, tx, by + ch * 0.32, size, S.INK)


class NumberTrack(Figure):
    """A row of connected boxes holding numbers, with blanks left empty.

    Grade 2 sequences are usually shown this way rather than on an axis: the
    boxes make it obvious which positions are unknown, which is exactly what
    the question is asking the child to fill in.
    """

    def __init__(self, values, caption=None, cell=34.0, step=1, empty="?",
                 start=1, highlight=None):
        self.values = list(values)
        self.caption = caption
        self.cell = cell
        self.step = step
        self.empty = empty
        self.start = start
        self.highlight = set(highlight or [])
        self.natural = (len(self.values) * (cell + 5) + 6, cell + 16)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        n = len(self.values)
        gap = 5.0
        cell = min(self.cell, (w - 6) / max(n, 1) - gap, h - 16)
        cell = max(cell, 10.0)
        total = n * cell + (n - 1) * gap
        ox = x + (w - total) / 2
        by = y_top - 8 - cell
        for i, v in enumerate(self.values):
            bx = ox + i * (cell + gap)
            blank = v is None or v == "" or v == "?"
            c.setStrokeColor(S.GOLD_600 if blank else S.EVERGREEN_700)
            c.setLineWidth(1.3 if blank else 1.0)
            c.setFillColor(S.GOLD_50 if (blank or i in self.highlight) else S.PAPER)
            if blank:
                c.setDash(3, 2.2)
            c.roundRect(bx, by, cell, cell, 2.5, fill=1, stroke=1)
            if blank:
                c.setDash()
                _centered_label(c, self.empty, bx + cell / 2, by + cell * 0.34,
                                min(12.5, cell * 0.44), S.GOLD_700, bold=True)
            else:
                _centered_label(c, str(v), bx + cell / 2, by + cell * 0.34,
                                min(12.5, cell * 0.42), S.INK)
            # connecting arrow
            if i < n - 1:
                ax = bx + cell + 1
                c.setStrokeColor(S.INK_FAINT)
                c.setLineWidth(0.8)
                c.line(ax, by + cell / 2, ax + gap - 2, by + cell / 2)
        # the step is stated in the question or the caption; drawing it again
        # here collides with the caption line


class ValueBars(Figure):
    """One bar per number, all measured from a common zero line.

    This is the figure to use when a question asks a child to compare or order
    numbers: each bar's length is the number itself, so the ordering can be
    read off the picture. SegmentFigure is for whole-and-part questions and
    must not be used for this.
    """

    def __init__(self, values, labels=None, caption=None, width=300.0,
                 bar_h=16.0, gap=9.0, lo=0.0, highlight=None):
        self.values = [float(v) for v in values]
        self.labels = list(labels) if labels else [_fmt(v) for v in self.values]
        self.caption = caption
        self.width = width
        self.bar_h = bar_h
        self.gap = gap
        self.lo = lo
        self.highlight = set(highlight or [])
        self.natural = (width, len(self.values) * (bar_h + gap) + 10)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        hi = max(self.values + [self.lo + 1e-9])
        span = hi - self.lo
        label_w = 34.0
        track = w - label_w - 26.0
        # the baseline of every bar sits on one vertical line
        axis_x = x + label_w
        c.setStrokeColor(S.INK_FAINT)
        c.setLineWidth(0.8)
        c.line(axis_x, y_top - 2, axis_x, y_top - len(self.values) * (self.bar_h + self.gap))
        bh = min(self.bar_h, (h - 8) / max(len(self.values), 1) - self.gap * 0.55)
        bh = max(bh, 4.0)
        for i, (v, lab) in enumerate(zip(self.values, self.labels)):
            y = y_top - 3 - i * (bh + self.gap)
            length = max(track * (v - self.lo) / span, 2.0)
            c.setFillColor(S.primary(3) if i in self.highlight else S.lighter(S.primary(3), 0.55))
            c.setStrokeColor(S.EVERGREEN_700)
            c.setLineWidth(0.9)
            c.rect(axis_x, y - bh, length, bh, fill=1, stroke=1)
            # the value sits at the end of the bar, never inside it
            _label(c, lab, axis_x + length + 5, y - bh + bh * 0.30,
                   min(9.2, bh * 1.05), S.EVERGREEN_900, bold=True)


class OrdinalTrack(Figure):
    """A numbered queue of boxes with one position marked.

    Ordinal questions are about *position*, not value, so the position is what
    the picture highlights: the boxes are numbered 1..n above the queue and the
    chosen one is ringed.
    """

    def __init__(self, labels, marked=None, caption=None, cell=30.0, ordinal_words=None):
        self.labels = list(labels)
        self.marked = marked          # 1-based position
        self.caption = caption
        self.cell = cell
        self.ordinal_words = ordinal_words
        self.natural = (len(self.labels) * (cell + 4) + 8, cell + 34)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        n = len(self.labels)
        gap = 4.0
        cell = min(self.cell, (w - 8) / max(n, 1) - gap, h - 30)
        cell = max(cell, 8.0)
        total = n * cell + (n - 1) * gap
        ox = x + (w - total) / 2
        by = y_top - 20 - cell
        for i, label in enumerate(self.labels):
            pos = i + 1
            bx = ox + i * (cell + gap)
            chosen = pos == self.marked
            c.setFillColor(S.GOLD_50 if chosen else S.PAPER)
            c.setStrokeColor(S.GOLD_600 if chosen else S.RULE)
            c.setLineWidth(1.4 if chosen else 0.8)
            c.roundRect(bx, by, cell, cell, 2.5, fill=1, stroke=1)
            _centered_label(c, str(label), bx + cell / 2, by + cell * 0.32,
                            min(9.6, cell * 0.40), S.INK)
            # the position number sits above the box
            _centered_label(c, str(pos), bx + cell / 2, by + cell + 6,
                            min(8.0, cell * 0.32),
                            S.GOLD_700 if chosen else S.INK_FAINT, bold=chosen)
        if self.ordinal_words and self.marked:
            word = self.ordinal_words[self.marked - 1]
            _centered_label(c, word, x + w / 2, y_top - h + 2, 8.0, S.INK_SOFT)


class IntervalFigure(Figure):
    """One or more intervals drawn on a real axis.

    An interval is a set of points, so it must be drawn as one: a filled dot
    where the endpoint is included, an open ring where it is not, and a thick
    bar over the numbers that belong to the interval. Two intervals can be
    drawn on separate rows to compare them.
    """

    ROWS = {
        # name: (left_closed, right_closed)
        "closed": (True, True),
        "open": (False, False),
        "lc": (True, False),
        "rc": (False, True),
    }

    def __init__(self, intervals, lo=None, hi=None, step=1, caption=None,
                 width=300.0, row_h=34.0, labels=None):
        self.intervals = list(intervals)     # (a, b, kind)
        self.step = step
        self.caption = caption
        self.width = width
        self.row_h = row_h
        self.labels = list(labels or [])
        vals = [v for a, b, _ in self.intervals for v in (a, b)]
        pad = max(1.0, (max(vals) - min(vals)) * 0.18 if vals else 2.0)
        self.lo = lo if lo is not None else (min(vals) - pad if vals else 0)
        self.hi = hi if hi is not None else (max(vals) + pad if vals else 10)
        self.natural = (width, row_h * max(1, len(self.intervals)) + 16)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        from .inline import measure

        # An interval label ("[2 ; 7[") is drawn at the left of its row and
        # used to sit on top of the axis and its first tick labels. It gets its
        # own margin: the axis starts after the widest label, so nothing is
        # ever printed over anything else.
        label_w = max([measure(t, 8.4, italic=True) for t in self.labels] or [0.0])
        pad = 18.0 + (label_w + 10.0 if self.labels else 0.0)
        span = max(self.hi - self.lo, 1e-9)
        tick = self.step if self.step > 0.0001 else 1

        def px(v):
            return x + pad + (v - self.lo) / span * (w - 2 * pad)

        n_rows = max(1, len(self.intervals))
        rh = h / n_rows
        for i, (a, b, kind) in enumerate(self.intervals):
            axis_y = y_top - i * rh - rh * 0.62
            left_closed, right_closed = self.ROWS.get(kind, (True, True))
            # the axis
            c.setStrokeColor(S.INK_FAINT)
            c.setLineWidth(0.8)
            c.line(x + pad - 8, axis_y, x + w - pad + 8, axis_y)
            c.setFillColor(S.INK_FAINT)
            head = c.beginPath()
            head.moveTo(x + w - pad + 14, axis_y)
            head.lineTo(x + w - pad + 8, axis_y + 2.4)
            head.lineTo(x + w - pad + 8, axis_y - 2.4)
            head.close()
            c.drawPath(head, fill=1, stroke=0)
            # Ticks at the whole numbers the axis actually contains.
            #
            # These used to be produced by stepping from `lo`, which is very
            # rarely a whole number (0.02 on a probability axis, 0.7 on an
            # interval axis). With a fractional step the walk never landed on
            # an integer, so the axis printed no numbers at all and a reader
            # could not tell where 0, 0.5 and 1 were — the numbers are the
            # whole point of the drawing. Walking the integers instead makes
            # the labels independent of where the axis happens to begin.
            for whole in range(math.ceil(self.lo - 1e-9), math.floor(self.hi + 1e-9) + 1):
                c.setLineWidth(0.8)
                c.line(px(whole), axis_y - 3.2, px(whole), axis_y + 3.2)
                _centered_label(c, str(whole), px(whole), axis_y - 12, 8.0, S.INK_SOFT)
            # Minor ticks between the whole numbers, so a value such as 0.5 or
            # 0.75 can be read off the axis that carries it.
            if 0 < tick < 1:
                v = self.lo
                while v <= self.hi + 1e-9:
                    if abs(v - round(v)) > 1e-6:
                        c.setLineWidth(0.5)
                        c.setStrokeColor(S.INK_FAINT)
                        c.line(px(v), axis_y - 1.8, px(v), axis_y + 1.8)
                    v += tick
            # the interval itself: a thick bar with the right endpoint markers
            c.setStrokeColor(S.GOLD_600)
            c.setLineWidth(3.4)
            c.line(px(a), axis_y, px(b), axis_y)
            for value, closed in ((a, left_closed), (b, right_closed)):
                c.setLineWidth(1.2)
                if closed:
                    c.setFillColor(S.GOLD_700)
                    c.circle(px(value), axis_y, 3.4, fill=1, stroke=0)
                else:
                    c.setFillColor(S.PAPER)
                    c.setStrokeColor(S.GOLD_700)
                    c.circle(px(value), axis_y, 3.4, fill=1, stroke=1)
            if i < len(self.labels):
                _label(c, self.labels[i], x + 8.0, axis_y - 3, 8.4, S.INK_SOFT, italic=True)


class FrequencyGrid(Figure):
    """A table or a grid of equally likely outcomes, with cells optionally marked.

    Probability questions in this competition are about counting, so the
    sample space is shown as a grid whose cells are all the same size and
    whose count is the number the pupil must use.
    """

    def __init__(self, rows, cols, caption=None, cell=26.0, marked=(),
                 row_labels=None, col_labels=None, row_caption=None,
                 cells=None, marked2=()):
        self.rows, self.cols = rows, cols
        self.caption = caption
        self.cell = cell
        self.marked = set(marked)
        # A second, lighter highlight. A conditional-probability question needs
        # both the condition and the favourable part of it, and one tone cannot
        # show that the second set sits inside the first.
        self.marked2 = set(marked2)
        # Explicit cell text, row-major. Without it a grid can only say "these
        # are 36 things"; with it the grid can show the two dice sums that make
        # it readable.
        self.cells = list(cells or [])
        self.row_labels = list(row_labels or [])
        self.col_labels = list(col_labels or [])
        self.row_caption = row_caption
        lead = 26.0 if self.row_labels else 0.0
        head = 16.0 if self.col_labels else 0.0
        self.natural = (cols * cell + lead + 12, rows * cell + head + 12)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        lead = 26.0 if self.row_labels else 0.0
        head = 16.0 if self.col_labels else 0.0
        cell = min(self.cell, (w - lead - 12) / self.cols, (h - head - 12) / self.rows)
        ox = x + lead + (w - lead - 12 - self.cols * cell) / 2 + 2
        oy = y_top - head - 2
        for k, text in enumerate(self.col_labels):
            _centered_label(c, str(text), ox + k * cell + cell / 2, oy + 4,
                            min(8.2, cell * 0.34), S.INK_SOFT, bold=True)
        for r in range(self.rows):
            if self.row_labels and r < len(self.row_labels):
                _label(c, str(self.row_labels[r]), x + lead - 6 - 0, oy - r * cell - cell * 0.62,
                       min(8.2, cell * 0.34), S.INK_SOFT, bold=True)
            for col in range(self.cols):
                idx = r * self.cols + col
                bx = ox + col * cell
                by = oy - (r + 1) * cell
                hard = idx in self.marked
                soft = idx in self.marked2
                if hard:
                    c.setFillColor(S.GOLD_100)
                    c.setStrokeColor(S.GOLD_600)
                elif soft:
                    c.setFillColor(S.tint(FillA, 0.40))
                    c.setStrokeColor(S.EVERGREEN_600)
                else:
                    c.setFillColor(S.PAPER)
                    c.setStrokeColor(S.RULE)
                c.setLineWidth(0.9 if (hard or soft) else 0.5)
                c.rect(bx, by, cell, cell, fill=1, stroke=1)
                if cell >= 16:
                    text = self.cells[idx] if idx < len(self.cells) else str(idx + 1)
                    if text:
                        tone = S.INK_SOFT if (hard or soft) else S.INK_FAINT
                        _centered_label(c, text, bx + cell / 2, by + cell * 0.28,
                                        min(7.6, cell * 0.28), tone)


class SequencePlot(Figure):
    """A sequence drawn as points at their term numbers.

    The eye sees at once whether the points lie on a line (arithmetic) or rise
    by a constant factor (geometric), which is the distinction the question is
    about.
    """

    def __init__(self, terms, caption=None, width=280.0, height=140.0,
                 join=False, label_last=True, y_label=""):
        self.terms = list(terms)
        self.caption = caption
        self.width = width
        self.height = height
        self.join = join
        self.label_last = label_last
        self.y_label = y_label
        self.natural = (width, height)

    def draw(self, c: Canvas, x: float, y_top: float, w: float, h: float):
        left, right = 30.0, 12.0
        bottom, top = 22.0, 10.0
        n = max(len(self.terms), 1)
        hi = max(self.terms) if self.terms else 1
        hi = hi if hi > 0 else 1
        plot_w = w - left - right
        plot_h = h - bottom - top
        ox = x + left
        oy = y_top - h + bottom

        c.setStrokeColor(S.INK_FAINT)
        c.setLineWidth(0.8)
        c.line(ox, oy, ox + plot_w + 6, oy)
        c.line(ox, oy, ox, oy + plot_h + 6)
        if self.y_label:
            _label(c, self.y_label, ox - 24, oy + plot_h + 2, 8.0, S.INK_SOFT, italic=True)

        def pt(i, v):
            px = ox + (i / max(n, 1)) * plot_w * (0.92 if n > 1 else 0.5)
            py = oy + (v / hi) * plot_h
            return px, py

        if self.join:
            c.setStrokeColor(S.EVERGREEN_500)
            c.setLineWidth(1.1)
            for i in range(len(self.terms) - 1):
                a = pt(i, self.terms[i])
                b = pt(i + 1, self.terms[i + 1])
                c.line(a[0], a[1], b[0], b[1])

        for i, v in enumerate(self.terms):
            px, py = pt(i, v)
            c.setFillColor(S.GOLD_600)
            c.setStrokeColor(S.EVERGREEN_900)
            c.setLineWidth(0.9)
            c.circle(px, py, 3.2, fill=1, stroke=1)
            _centered_label(c, str(i + 1), px, oy - 9, 7.6, S.INK_FAINT)
            if i < len(self.terms) - 1 or self.label_last:
                if len(self.terms) <= 8:
                    _centered_label(c, _fmt(v), px, py + 7, 7.8, S.EVERGREEN_800, bold=True)
