"""Composing a paper: questions, options, figures, and the page breaks.

DESIGN RULES ENFORCED HERE (not delegated to the source files)
--------------------------------------------------------------
* A question is never split across a page. The composer measures the whole
  block — stem, figure, four options — before it starts to draw it.
* A stem may be split into numbered paragraphs (separated by ``\\n``), which is
  how a multi-step problem is set on a competition paper.
* Options are set in a two-column grid where they fit, and in one column when
  an option is too long to read at half measure. A four-option row never
  overflows: the grid is measured, not guessed.
* Figures carry their own caption and occupy the full measure, centred.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional, Sequence

from reportlab.pdfgen.canvas import Canvas

from . import style as S
from .blocks import Frame, Paragraph, Rule, Spacer, break_lines
from .figures import Figure
from .inline import draw_text, measure
from .page import Document, PaperMeta


class QuestionBlock:
    """A question rendered as a measured block of prose, figure and options."""

    def __init__(self, q, width: float, live: bool = False, show_figure: bool = True):
        self.q = q
        self.width = width
        self.live = live
        self.figures = self._figures(q) if show_figure else []
        self.show_figure = bool(self.figures)
        self.figure = self.figures[0] if self.figures else None
        self.body_size = S.LIVE_Q_SIZE if live else S.BODY_SIZE
        self.body_leading = S.LIVE_LEADING if live else S.BODY_LEADING
        self.opt_size = S.LIVE_OPTION_SIZE if live else S.OPTION_SIZE
        self.paras = self._stem_paragraphs()

    # ── measurement ──────────────────────────────────────────────────────
    @staticmethod
    def _figures(q):
        """A question may carry one figure or a list of them."""
        fig = getattr(q, "figure", None)
        if fig is None:
            return []
        if isinstance(fig, (list, tuple)):
            return [f for f in fig if f is not None]
        return [fig]

    def _stem_paragraphs(self) -> List[Paragraph]:
        chunks = [c for c in self.q.stem.split("\n") if c.strip()]
        return [
            Paragraph(
                (f"{self.q.n}.  " if i == 0 else "") + chunk,
                size=self.body_size,
                leading=self.body_leading,
                color=S.INK,
                space_before=0.0 if i == 0 else 2.0,
            )
            for i, chunk in enumerate(chunks)
        ]

    def _option_layout(self) -> tuple[str, float, List[float]]:
        """Choose one or two columns and return (mode, col width, heights)."""
        gap = 20.0
        sizes = [measure(f"({L}) {o}", self.opt_size) for L, o in zip("ABCD", self.q.options)]
        two_w = (self.width - gap) / 2
        # Two columns only when every option also fits one line at that width.
        # A wrapped option inside a narrow column used to be clipped at the
        # column edge, which silently truncated long French alternatives.
        def one_line(text: str) -> bool:
            p = Paragraph(text, size=self.opt_size)
            p.wrap(two_w)
            return len(p._lines) <= 1

        if max(sizes) <= two_w - 4 and all(
            one_line(f"({L}) {o}") for L, o in zip("ABCD", self.q.options)
        ):
            # Row 1 holds A and B; row 2 holds C and D. Pair the heights the
            # way they are actually drawn, or a tall fraction in D reserves no
            # room and prints over B.
            rows = [max(sizes[0], sizes[1]), max(sizes[2], sizes[3])]
            return "two", two_w, rows
        return "one", self.width, sizes

    FIG_CAP = 176.0   # a single figure may be tall when it carries the question

    def _figure_box(self, fig):
        """The size a figure is drawn at: never stretched, never enlarged.

        Width and height are scaled by one common factor, so a wide row of
        panels keeps its proportions instead of being squeezed flat. A figure
        is never drawn larger than its natural size, because these drawings
        size their own labels.
        """
        nat_w, nat_h = fig.natural
        avail = max(self.width - 20.0, 40.0)
        # One common factor for both axes. A figure is never blown up beyond
        # the size its own code lays out for, because every drawing in this
        # engine sizes its labels in point units.
        scale = min(avail / max(nat_w, 1e-6), 1.0)
        return nat_w * scale, nat_h * scale

    def _figure_height(self) -> float:
        if not self.show_figure:
            return 0.0
        total = 0.0
        for f in self.figures:
            _, dh = self._figure_box(f)
            cap = S.SMALL_SIZE * 1.7 if getattr(f, "caption", None) else 0.0
            total += dh + cap + 8.0
        return total

    def measure(self) -> float:
        h = 0.0
        for p in self.paras:
            _, ph = p.wrap(self.width)
            h += ph + p.space_before
        if self.show_figure:
            h += self._figure_height()
        mode, colw, heights = self._option_layout()
        if mode == "two":
            # Both rows, each as the taller of its two cells — exactly what
            # draw() below lays out.
            row1 = max(Paragraph(f"({L}) {self.q.options[i]}", size=self.opt_size,
                                 color=S.INK).wrap(colw)[1]
                       for i, L in enumerate("AB"))
            row2 = max(Paragraph(f"({L}) {self.q.options[2 + i]}", size=self.opt_size,
                                 color=S.INK).wrap(colw)[1]
                       for i, L in enumerate("CD"))
            h += row1 + 4.0 + row2
        else:
            for L, o in zip("ABCD", self.q.options):
                h += Paragraph(f"({L}) {o}", size=self.opt_size, color=S.INK).wrap(self.width)[1]
        return h + 12.0  # breathing space below the block

    # ── drawing ──────────────────────────────────────────────────────────
    def draw(self, c: Canvas, x: float, y_top: float) -> float:
        y = y_top
        for p in self.paras:
            y -= p.space_before
            y = p.draw(c, x, y)
        if self.show_figure:
            for fig in self.figures:
                draw_w, draw_h = self._figure_box(fig)
                cap = S.SMALL_SIZE * 1.7 if getattr(fig, "caption", None) else 0.0
                fig_x = x + (self.width - draw_w) / 2
                fig.render(c, fig_x, y - 4, draw_w, draw_h)
                y -= draw_h + cap + 8.0
        mode, colw, _ = self._option_layout()
        if mode == "two":
            gap = 20.0
            row1 = max(
                Paragraph(f"(A) {self.q.options[0]}", size=self.opt_size).wrap(colw)[1],
                Paragraph(f"(B) {self.q.options[1]}", size=self.opt_size).wrap(colw)[1],
            )
            for i, L in enumerate("AB"):
                p = Paragraph(f"({L}) {self.q.options[i]}", size=self.opt_size, color=S.INK)
                p.wrap(colw)
                p.draw(c, x + i * (colw + gap), y - 1)
            y -= row1 + 4
            row2 = max(
                Paragraph(f"(C) {self.q.options[2]}", size=self.opt_size).wrap(colw)[1],
                Paragraph(f"(D) {self.q.options[3]}", size=self.opt_size).wrap(colw)[1],
            )
            for i, L in enumerate("CD"):
                p = Paragraph(f"({L}) {self.q.options[2 + i]}", size=self.opt_size, color=S.INK)
                p.wrap(colw)
                p.draw(c, x + i * (colw + gap), y - 1)
            y -= row2
        else:
            for L, o in zip("ABCD", self.q.options):
                p = Paragraph(f"({L}) {o}", size=self.opt_size, color=S.INK)
                p.wrap(self.width)
                y = p.draw(c, x, y)
        return y - 12.0


class PaperComposer:
    """Flows question blocks down pages, starting new pages as needed."""

    def __init__(self, doc: Document, live: bool = False, answer_grid: int | None = None):
        self.doc = doc
        self.live = live
        self.frame: Optional[Frame] = None
        self.section = ""
        self.answer_grid = answer_grid

    def _new(self, section: str = "") -> None:
        if section:
            self.section = section
        if self.doc.page == 0:
            self.frame = self.doc.begin_body(self.section)
        else:
            self.frame = self.doc.body_page(self.section)
        if self.live:
            self.frame.y_bottom = S.MARGIN_BOTTOM + 6

    def add_question(self, q, section: str = "") -> None:
        if self.frame is None:
            self._new(section)
        blk = QuestionBlock(q, self.frame.width, live=self.live)
        h = blk.measure()
        if not self.frame.fits(h):
            self._new(section)
            if blk.measure() > self.frame.remaining():
                # taller than a page even alone: draw it anyway, never drop it
                pass
        top = self.frame.y
        bottom = blk.draw(self.doc.c, self.frame.x, top)
        # Trust what was actually drawn over what was estimated: a figure whose
        # caption wraps, or an option that wraps to a second line, used to leave
        # the frame pointing inside the block, so the next heading printed on
        # top of it.
        drawn = max(top - bottom, 0.0)
        self.frame.y = top - max(drawn, h - 12.0)

    def add_section_heading(self, title: str, subtitle: str = "", note: str = "") -> None:
        label = title.split("\u00b7")[0].strip()
        if self.frame is None:
            self._new(label)
        self.section = label
        # keep the heading together with the first question under it, so a
        # heading is never orphaned at the foot of a page
        need = 62 + (18 if note else 0) + 96
        if not self.frame.fits(need):
            self._new(label)
            # a heading that started a page must say so in that page's head
            self.doc.rehead(label)
        c = self.doc.c
        # The heading is drawn upward from its baseline, so the frame must
        # first step down by the height of the title, subtitle and rule.
        # Without this the heading prints on top of the preceding question.
        self.frame.y -= 26
        y = self.frame.y
        c.setFillColor(S.EVERGREEN_800)
        c.rect(self.frame.x, y - 2, 3.0, 20, fill=1, stroke=0)
        draw_text(c, title, 11.6, self.frame.x + 10, y + 2, S.EVERGREEN_900, bold=True)
        if subtitle:
            draw_text(c, subtitle, 8.8, self.frame.x + 10, y - 11, S.INK_FAINT, italic=True)
        self.frame.y = y - 30
        if note:
            p = Paragraph(note, size=8.6, leading=12.6, color=S.INK_SOFT, italic=False)
            p.wrap(self.frame.width)
            self.frame.y = p.draw(c, self.frame.x, self.frame.y) - 6
        c.setStrokeColor(S.RULE)
        c.setLineWidth(0.7)
        c.line(self.frame.x, self.frame.y, self.frame.x + self.frame.width, self.frame.y)
        self.frame.y -= 16


class AnswerGrid:
    """The candidate's answer grid: boxes to write A, B, C or D in.

    It is part of the paper, not decoration — a competition answer sheet must
    be collectable and machine-checkable, and a candidate who writes the answer
    beside the question rather than in the grid loses their marks.
    """

    def __init__(self, count: int, columns: int = 10):
        self.count = count
        self.columns = columns

    def draw(self, composer: "PaperComposer") -> None:
        c = composer.doc.c
        f = composer.frame
        rows = (self.count + self.columns - 1) // self.columns
        row_h = 26.0
        need = 40 + rows * row_h
        if not f.fits(need):
            composer._new()
            f = composer.frame
            c = composer.doc.c
        # claim the whole block up front: every element below is drawn from
        # this top line, and the frame must never be left pointing into it
        f.y = f.y - need + 10
        y = f.y + rows * row_h + 20
        draw_text(c, "ANSWER GRID", 9.4, f.x, y, S.EVERGREEN_900, bold=True)
        draw_text(c, "Write the letter of the option you choose in each box.",
                  8.4, f.x + 78, y, S.INK_FAINT, italic=True)
        y -= 10
        c.setStrokeColor(S.RULE)
        c.setLineWidth(0.7)
        c.line(f.x, y, f.x + f.width, y)
        y -= 10

        cell_w = f.width / self.columns
        for k in range(self.count):
            col = k % self.columns
            row = k // self.columns
            bx = f.x + col * cell_w
            by = y - (row + 1) * row_h
            c.setFillColor(S.EVERGREEN_50 if row % 2 == 0 else S.PAPER)
            c.setStrokeColor(S.EVERGREEN_200)
            c.setLineWidth(0.6)
            c.rect(bx, by, cell_w, row_h, fill=1, stroke=1)
            draw_text(c, str(k + 1), 7.0, bx + 4, by + row_h - 9, S.INK_FAINT, bold=False)
            draw_text(c, "\u00b7", 7.0, bx + 4, by + row_h - 9, S.INK_FAINT)
            c.setStrokeColor(S.RULE)
            c.setLineWidth(0.5)
            c.line(bx + 12, by + 6, bx + cell_w - 6, by + 6)
        f.y = min(f.y, y - rows * row_h)
