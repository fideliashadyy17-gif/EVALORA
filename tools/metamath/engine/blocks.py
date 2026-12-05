"""Block layout: paragraphs, lists, rules — measured, broken, drawn.

The page object here is deliberately small: a paragraph knows its own height
before it is drawn, so the composer can ask "does this fit?" and never start a
question it cannot finish on the page. That single property is what keeps
questions from splitting across a page break in a printed paper.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import List, Optional, Sequence, Tuple

from reportlab.pdfgen.canvas import Canvas

from .inline import Box, Unit, draw_box, tokenise
from . import style as S


@dataclass
class Line:
    units: List[Unit]
    width: float


def _line_width(units: Sequence[Unit]) -> float:
    return sum(u.box.width for u in units)


def break_lines(units: List[Unit], max_width: float) -> List[Line]:
    """Greedy line breaking — deterministic, which is what print wants."""
    lines: List[Line] = []
    cur: List[Unit] = []
    for u in units:
        trial = cur + [u]
        # a trailing space never decides a break
        width = _line_width(trial)
        if width <= max_width or not cur:
            cur = trial
            continue
        while cur and cur[-1].space:
            cur.pop()
        lines.append(Line(cur, _line_width(cur)))
        cur = [] if u.space else [u]
    while cur and cur[-1].space:
        cur.pop()
    if cur:
        lines.append(Line(cur, _line_width(cur)))
    return lines


def _align_ratio(line: Line, max_width: float, align: str) -> float:
    """Extra space per gap needed to fill the measure."""
    gaps = sum(1 for u in line.units if u.space)
    if align != "justify" or gaps == 0:
        return 0.0
    slack = max_width - line.width
    if slack <= 0:
        return 0.0
    # never stretch a line into absurdity: beyond 2.2pt per gap, set it ragged
    per_gap = slack / gaps
    return per_gap if per_gap <= 2.2 else 0.0


@dataclass
class Paragraph:
    text: str
    size: float = S.BODY_SIZE
    leading: float = S.BODY_LEADING
    color: object = field(default_factory=lambda: S.INK)
    bold: bool = False
    italic: bool = False
    align: str = "left"  # left | center | right | justify
    space_before: float = 0.0
    space_after: float = 0.0
    indent: float = 0.0
    indent_first: float = 0.0
    keep_with_next: bool = False

    _lines: Optional[List[Line]] = None
    _width: float = 0.0

    def wrap(self, width: float) -> Tuple[float, float]:
        units = tokenise(self.text, self.size, self.bold, self.italic)
        self._width = width
        self._lines = break_lines(units, width)
        return width, self._ink_height()

    def _ink_height(self) -> float:
        """Height the lines actually occupy, not merely `leading` per line.

        A stacked fraction climbs well above the baseline and drops well below
        it: at 10.2 pt the fraction box is 22.8 pt tall while `leading` is
        15.6. Returning the nominal leading under-measured every paragraph
        containing a fraction, so the block reserved too little paper and the
        next option printed over it.
        """
        lines = self._lines or []
        if not lines:
            return 0.0
        nominal = len(lines) * self.leading
        tallest = 0.0
        for line in lines:
            if not line.units:
                continue
            asc = max(u.box.ascent for u in line.units)
            desc = min(u.box.descent for u in line.units)
            # The first baseline sits at size * 0.86; a line extends this far
            # above and below its own baseline.
            tallest = max(tallest, (asc - self.size * 0.86) + (self.size * 0.86 - desc))
        return max(nominal, tallest)

    @property
    def height(self) -> float:
        return self._ink_height()

    def draw(self, canvas: Canvas, x: float, y_top: float) -> float:
        """Draw with the first baseline `y_top - ascent`; returns the new y_top."""
        if not self._lines:
            return y_top
        baseline = y_top - self.size * 0.86
        for idx, line in enumerate(self._lines):
            last = idx == len(self._lines) - 1
            ratio = _align_ratio(line, self._width, "left" if last else self.align)
            if self.align == "center":
                cursor = (self._width - line.width) / 2
            elif self.align == "right":
                cursor = self._width - line.width
            else:
                cursor = self.indent_first if (idx == 0 and self.indent_first) else 0.0
            for u in line.units:
                draw_box(canvas, u.box, x + cursor, baseline, self.color)
                cursor += u.box.width + (ratio if u.space else 0.0)
            baseline -= self.leading
        return y_top - self.leading * len(self._lines)


@dataclass
class Rule:
    """A horizontal hairline."""

    thickness: float = 0.6
    color: object = field(default_factory=lambda: S.RULE)
    space_before: float = 0.0
    space_after: float = 0.0
    inset: float = 0.0

    def wrap(self, width: float) -> Tuple[float, float]:
        self._width = width
        return width, self.thickness

    @property
    def height(self) -> float:
        return self.thickness

    def draw(self, canvas: Canvas, x: float, y_top: float) -> float:
        canvas.setStrokeColor(self.color)
        canvas.setLineWidth(self.thickness)
        y = y_top - self.thickness / 2
        canvas.line(x + self.inset, y, x + self._width - self.inset, y)
        return y_top - self.thickness

    _width: float = 0.0


@dataclass
class Spacer:
    height: float

    def wrap(self, width: float) -> Tuple[float, float]:
        return width, self.height

    @property
    def _h(self) -> float:
        return self.height

    def draw(self, canvas: Canvas, x: float, y_top: float) -> float:
        return y_top - self.height


class Frame:
    """A vertical writing area with a cursor and page-break support."""

    def __init__(self, canvas: Canvas, x: float, y_top: float, width: float, y_bottom: float):
        self.canvas = canvas
        self.x = x
        self.width = width
        self.y = y_top
        self.y_bottom = y_bottom
        self.y_top_start = y_top

    def restore(self, other: "Frame") -> None:
        """Continue in the frame another composer is writing to."""
        self.canvas = other.canvas
        self.x, self.width = other.x, other.width
        self.y, self.y_bottom = other.y, other.y_bottom

    @property
    def cursor(self) -> float:
        return self.y

    def remaining(self) -> float:
        return self.y - self.y_bottom

    def fits(self, height: float) -> bool:
        return self.y - height >= self.y_bottom

    def add(self, block) -> float:
        w, h = block.wrap(self.width)
        before = getattr(block, "space_before", 0.0)
        after = getattr(block, "space_after", 0.0)
        if before:
            self.y -= before
        self.y = block.draw(self.canvas, self.x, self.y)
        if after:
            self.y -= after
        return self.y

