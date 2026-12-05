"""Page furniture: covers, running heads, footers, section rules.

A paper is a sequence of pages produced by one `Document`. The document owns
the page counter, the running head and the numbering style, so a question paper
looks like one publication from cover to last page even though the questions
themselves are laid out by the composer.

NUMBERING RULES
---------------
Student papers carry a footer and no answer information of any kind.
The confidential key uses a DARK running head and a red edition banner — so a
printed key cannot be mistaken for a student paper at a glance.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from typing import List, Optional

from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen.canvas import Canvas

from . import style as S
from .inline import draw_text, measure

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
OAK_LOGO = os.path.join(REPO, "public", "brand", "oak-international-school-logo.png")

BRAND_LINE = "EVALORA"
COMPETITION = "Abacus Mental Math Competition"
COMPETITION_FULL = "ABACUS MENTAL MATH COMPETITION"
PLATFORM = "EVALORA"
INSTITUTION = "Oak International School"
YEAR = "2026\u201327"


@dataclass
class PaperMeta:
    grade: str
    grade_label: str
    stage: str
    stage_label: str
    stage_label_fr: str
    language: str  # "Bilingual" | "English"
    count: int
    minutes: int
    paper_code: str
    is_live: bool = False
    confidential: bool = False
    edition_note: str = ""


class Document:
    """A paginated document with covers, running heads and footers."""

    def __init__(self, path: str, meta: PaperMeta):
        self.meta = meta
        self.c = Canvas(path, pagesize=S.A4)
        self.c.setTitle(
            f"{COMPETITION_FULL} \u00b7 {meta.grade} \u00b7 {meta.stage}"
        )
        self.c.setAuthor("EVALORA \u00b7 Oak International School")
        self.c.setSubject(
            "Abacus Mental Math Competition \u2014 "
            + ("Confidential answer key" if meta.confidential else "question paper")
        )
        self.c.setCreator("EVALORA \u00b7 Oak International School")
        self.page = 0
        # A fresh Canvas already has one sheet open: that sheet is the cover.
        self._open_page = True

    # ── page lifecycle ───────────────────────────────────────────────────
    def new_page(self) -> None:
        """Close the current sheet and open a numbered body page."""
        if self._open_page:
            self.c.showPage()
        self.page += 1
        self._open_page = True
        self.c.setFillColor(S.PAPER)
        self.c.rect(0, 0, S.PAGE_W, S.PAGE_H, fill=1, stroke=0)

    def finish(self) -> None:
        if self._open_page:
            self.c.showPage()
        self.c.save()

    def content_frame(self):
        from .blocks import Frame

        top = S.PAGE_H - S.MARGIN_TOP
        return Frame(self.c, S.MARGIN_OUTER, top, S.CONTENT_W, S.MARGIN_BOTTOM)

    # ── furniture ────────────────────────────────────────────────────────
    def running_head(self, section: str = "") -> float:
        """Silver rule + grade/stage line. Returns the y of the content top."""
        c = self.c
        top = S.PAGE_H - S.MARGIN_TOP + 12
        m = self.meta
        left = f"{m.grade}  \u00b7  {m.stage}"
        if section:
            left += f"  \u00b7  {section}"
        draw_text(c, left, 7.4, S.MARGIN_OUTER, top, S.INK_FAINT, bold=False)
        right = "CONFIDENTIAL \u2014 ANSWER KEY" if m.confidential else f"ABACUS MENTAL MATH \u00b7 {YEAR}"
        rw = measure(right, 7.4)
        draw_text(c, right, 7.4, S.PAGE_W - S.MARGIN_OUTER - rw, top, S.DANGER if m.confidential else S.INK_FAINT)
        c.setStrokeColor(S.RULE_FAINT)
        c.setLineWidth(0.6)
        c.line(S.MARGIN_OUTER, top - 6, S.PAGE_W - S.MARGIN_OUTER, top - 6)
        return top - 22

    def rehead(self, section: str) -> None:
        """Repaint the running head of the page currently open."""
        top = S.PAGE_H - S.MARGIN_TOP + 12
        c = self.c
        m = self.meta
        c.setFillColor(S.PAPER)
        c.rect(0, top - 8, S.PAGE_W, 22, fill=1, stroke=0)
        left = f"{m.grade}  \u00b7  {m.stage}" + (f"  \u00b7  {section}" if section else "")
        draw_text(c, left, 7.4, S.MARGIN_OUTER, top, S.INK_FAINT)
        right = "CONFIDENTIAL \u2014 ANSWER KEY" if m.confidential else f"ABACUS MENTAL MATH \u00b7 {YEAR}"
        rw = measure(right, 7.4)
        draw_text(c, right, 7.4, S.PAGE_W - S.MARGIN_OUTER - rw, top,
                  S.DANGER if m.confidential else S.INK_FAINT)
        c.setStrokeColor(S.RULE_FAINT)
        c.setLineWidth(0.6)
        c.line(S.MARGIN_OUTER, top - 6, S.PAGE_W - S.MARGIN_OUTER, top - 6)

    def footer(self) -> None:
        c = self.c
        m = self.meta
        if self.page == 0:
            return
        y = S.MARGIN_BOTTOM - 12
        c.setStrokeColor(S.RULE_FAINT)
        c.setLineWidth(0.6)
        c.line(S.MARGIN_OUTER, y + 13, S.PAGE_W - S.MARGIN_OUTER, y + 13)
        left = f"{m.paper_code}  \u00b7  {m.grade}  \u00b7  {m.stage}"
        draw_text(c, left, 7.0, S.MARGIN_OUTER, y, S.INK_FAINT)
        mid = "Confidential \u2014 not for distribution" if m.confidential else "Oak International School  \u00b7  EVALORA"
        mw = measure(mid, 7.0, italic=True)
        draw_text(c, mid, 7.0, (S.PAGE_W - mw) / 2, y, S.INK_FAINT, italic=True)
        num = f"{self.page}"
        nw = measure(num, 8.6, bold=True)
        c.setStrokeColor(S.EVERGREEN_300)
        c.setLineWidth(0.7)
        c.rect(S.PAGE_W - S.MARGIN_OUTER - nw - 7, y - 4.5, nw + 14, 15, fill=0, stroke=1)
        draw_text(c, num, 8.6, S.PAGE_W - S.MARGIN_OUTER - nw - 0.5, y, S.EVERGREEN_800, bold=True)

    # ── cover ────────────────────────────────────────────────────────────
    def begin_body(self, section: str = "") -> "Frame":
        """Open the first numbered page and stamp its head and foot."""
        self.new_page()
        top = self.running_head(section)
        self.footer()
        from .blocks import Frame

        return Frame(self.c, S.MARGIN_OUTER, top, S.CONTENT_W, S.MARGIN_BOTTOM)

    def body_page(self, section: str = "") -> "Frame":
        """Open a continuation page."""
        return self.begin_body(section)

    def cover(self) -> None:
        """The premium cover: brand band, stage plate, rubric strip."""
        c = self.c
        m = self.meta
        # The cover is page 0. It is drawn on the sheet already open, and it
        # arms `_open_page` so the first numbered page starts a NEW sheet —
        # without this the cover would be painted over by the next page.
        self.page = 0

        # full-bleed evergreen band
        band_h = 300
        c.setFillColor(S.EVERGREEN_950)
        c.rect(0, S.PAGE_H - band_h, S.PAGE_W, band_h, fill=1, stroke=0)
        # hairline gold rule under the band
        c.setFillColor(S.GOLD_500)
        c.rect(0, S.PAGE_H - band_h - 3.2, S.PAGE_W, 3.2, fill=1, stroke=0)

        # brand lockup: the competition owns the page, the school hosts it,
        # the platform is a quiet credit at the end of the line.
        draw_text(c, COMPETITION_FULL, 10.6, S.MARGIN_OUTER, S.PAGE_H - 46, S.PAPER, bold=True)
        tw = measure(COMPETITION_FULL, 10.6, bold=True)
        draw_text(c, "  \u00b7  " + INSTITUTION.upper(), 8.4, S.MARGIN_OUTER + tw + 2,
                  S.PAGE_H - 46, S.GOLD_300, bold=False)
        draw_text(c, "Academic Year " + YEAR + "  \u00b7  administered on " + PLATFORM,
                  8.4, S.MARGIN_OUTER, S.PAGE_H - 64, S.EVERGREEN_300)

        # stage plate
        plate_y = S.PAGE_H - 208
        draw_text(c, m.stage.upper(), 30, S.MARGIN_OUTER, plate_y, S.PAPER, bold=True)
        draw_text(c, m.stage_label, 12.2, S.MARGIN_OUTER, plate_y - 24, S.GOLD_300, italic=True)
        if m.stage_label_fr and m.stage_label_fr != m.stage_label:
            draw_text(c, m.stage_label_fr, 10.0, S.MARGIN_OUTER, plate_y - 40, S.EVERGREEN_200, italic=True)

        # grade + code on the right of the plate
        gtxt = m.grade
        gw = measure(gtxt, 22, bold=True)
        draw_text(c, gtxt, 22, S.PAGE_W - S.MARGIN_OUTER - gw, plate_y, S.PAPER, bold=True)
        ctxt = m.paper_code
        cw = measure(ctxt, 8.0)
        draw_text(c, ctxt, 8.0, S.PAGE_W - S.MARGIN_OUTER - cw, plate_y - 22, S.EVERGREEN_300)

        y = S.PAGE_H - band_h - 46

        # paper identity block
        c.setFillColor(S.EVERGREEN_50)
        c.rect(S.MARGIN_OUTER, y - 128, S.CONTENT_W, 128, fill=1, stroke=0)
        c.setFillColor(S.GOLD_500)
        c.rect(S.MARGIN_OUTER, y - 128, 3.2, 128, fill=1, stroke=0)

        # A written paper states its total duration. A live quiz has none: each
        # question carries its own recommended response time instead, so the
        # cover says so rather than inventing a paper duration.
        if m.is_live:
            timing = ("TIMING", "Live \u00b7 per-question response time")
        else:
            timing = ("DURATION", "%d Minutes" % m.minutes)
        rows = [
            ("CLASS / GRADE", m.grade_label),
            ("STAGE", m.stage_label),
            ("PAPER", "%d questions" % m.count),
            ("LANGUAGE", m.language),
            timing,
        ]
        ry = y - 24
        for label, value in rows:
            draw_text(c, label, 7.2, S.MARGIN_OUTER + 16, ry, S.INK_FAINT, bold=False)
            draw_text(c, value, 10.4, S.MARGIN_OUTER + 130, ry, S.EVERGREEN_900, bold=True)
            ry -= 21

        if m.confidential:
            c.setFillColor(S.DANGER_TINT)
            c.rect(S.MARGIN_OUTER, y - 172, S.CONTENT_W, 32, fill=1, stroke=0)
            c.setStrokeColor(S.DANGER)
            c.setLineWidth(0.9)
            c.rect(S.MARGIN_OUTER, y - 172, S.CONTENT_W, 32, fill=0, stroke=1)
            draw_text(c, "CONFIDENTIAL \u00b7 FOR THE ORGANISING COMMITTEE AND MARKERS ONLY", 8.2,
                      S.MARGIN_OUTER + 16, y - 156, S.DANGER, bold=True)

        # instructions
        inst_top = y - (206 if m.confidential else 172)
        draw_text(c, "INSTRUCTIONS TO CANDIDATES", 8.4, S.MARGIN_OUTER, inst_top, S.EVERGREEN_800, bold=True)
        c.setStrokeColor(S.EVERGREEN_300)
        c.setLineWidth(0.8)
        c.line(S.MARGIN_OUTER, inst_top - 6, S.MARGIN_OUTER + 120, inst_top - 6)

        from .blocks import Frame, Paragraph

        f = Frame(c, S.MARGIN_OUTER, inst_top - 18, S.CONTENT_W, 96)
        for line in m_rules(m, m.minutes):
            f.add(Paragraph(line, size=8.9, leading=13.0, color=S.INK_SOFT, space_before=5.0))

        # closing identity block
        base = 54
        c.setStrokeColor(S.RULE)
        c.setLineWidth(0.8)
        c.line(S.MARGIN_OUTER, base + 96, S.PAGE_W - S.MARGIN_OUTER, base + 96)
        if OAK_LOGO and os.path.exists(OAK_LOGO):
            lw, lh = 96, 46
            c.drawImage(OAK_LOGO, S.MARGIN_OUTER, base + 34, width=lw, height=lh, mask="auto")
        draw_text(c, "Issued by the Abacus Mental Math Organising Committee", 8.0, S.MARGIN_OUTER + 108, base + 58, S.INK_FAINT, italic=True)
        draw_text(c, f"{m.paper_code}  \u00b7  {m.grade}  \u00b7  {m.stage}", 8.0, S.MARGIN_OUTER + 108, base + 44, S.EVERGREEN_800, bold=True)
        r2 = YEAR + "  \u00b7  powered by " + PLATFORM
        draw_text(c, r2, 8.0, S.PAGE_W - S.MARGIN_OUTER - measure(r2, 8.0), base + 58, S.INK_FAINT)
        draw_text(c, "evalora-edu.online", 8.0, S.PAGE_W - S.MARGIN_OUTER - measure("evalora-edu.online", 8.0), base + 44, S.INK_FAINT, italic=True)
        self._open_page = True


def m_rules(m: PaperMeta, minutes: int = 45) -> List[str]:
    """The rubric, written for the paper that is actually being issued."""
    if m.confidential:
        return [
            "This key is confidential. It must not be issued to candidates, reproduced in "
            "any projection visible to competitors, or posted in any shared space.",
            "Every question is restated in full so each answer can be checked against an "
            "independently re-solved statement rather than against a bare letter.",
        ]
    if m.is_live:
        return [
            "Questions are projected on screen and answered live. Nothing is written on this paper.",
            "For each question the host reads the statement once, then starts the clock. "
            "No question is repeated after its time has elapsed.",
            "Answer in French or in English; your score does not depend on which language you choose.",
            "No calculators, no notes, and no communication between competitors.",
        ]
    return [
        "Duration: %d minutes. Answer every question. Each question has exactly one "
        "correct answer." % minutes,
        "Four options (A, B, C, D) are offered for each question; only one is correct.",
        "Marks are awarded for the answer selected; there is no penalty for a wrong answer.",
        "You may write in English or in French. The text of each question is given in the "
        "language of the discipline from which it is drawn, with a translation where it helps.",
        "Calculators, notes and communication between candidates are not permitted.",
        "Do not turn over until the invigilator instructs you to begin.",
    ]
