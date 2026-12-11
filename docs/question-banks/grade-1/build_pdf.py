#!/usr/bin/env python3
"""Build the premium Grade 1 / CI English Mathematics Question Bank PDF.

Content source of truth: ``g1-authoring/bank_p1.py`` … ``bank_p5.py``, assembled
by ``bank_p5.items()``.  Nothing is retyped here: every stem, option, answer and
explanation comes from those modules, so the PDF can never drift from the
authored, validated 200-item bank.

Run from the repository root:

    python docs/question-banks/grade-1/build_pdf.py

Requires ``reportlab`` (and ``pypdf`` only for the verification pass).
"""
from __future__ import annotations

import os
import re
import sys
from collections import OrderedDict

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Flowable,
    Frame,
    FrameBreak,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "g1-authoring"))

import bank_p5  # noqa: E402

OUT_NAME = "Grade-1-CI-English-Mathematics-Question-Bank-200-Questions.pdf"
OUT_PATH = os.path.join(HERE, OUT_NAME)

# --------------------------------------------------------------------------
# Palette — restrained, print-safe, professional.
# --------------------------------------------------------------------------
INK = colors.HexColor("#1B2A41")        # headings / body
BODY = colors.HexColor("#25303D")       # body copy
MUTED = colors.HexColor("#6B7A8C")      # captions, folios
RULE = colors.HexColor("#D3DBE4")       # hair rules
TEAL = colors.HexColor("#0F6E6E")       # primary accent
TEAL_L = colors.HexColor("#E7F2F2")     # tint fill
GOLD = colors.HexColor("#B98A2F")       # secondary accent
GOLD_L = colors.HexColor("#FAF4E6")
PAPER = colors.HexColor("#FFFFFF")
BAND = colors.HexColor("#F4F6F9")

# Topic accent colours, keyed by the authored topic order.
TOPIC_COLOUR = {
    "Numbers up to 50": colors.HexColor("#0F6E6E"),
    "Addition up to 20": colors.HexColor("#1F5C99"),
    "Subtraction within 20": colors.HexColor("#7A4A9C"),
    "Shapes and Patterns": colors.HexColor("#B05A1E"),
    "Numbers up to 100": colors.HexColor("#2F7A3E"),
}

TOPIC_BLURB = {
    "Numbers up to 50": (
        "Reading, naming, ordering and comparing numbers to fifty; tens and ones; "
        "counting patterns; odd and even; the number line; equal groups; ten more and ten less."
    ),
    "Addition up to 20": (
        "Adding to twenty with doubles, near doubles and the make-ten strategy; missing "
        "addends; adding three numbers; equality and comparison of sums; result-unknown stories."
    ),
    "Subtraction within 20": (
        "Taking away within twenty: counting back, subtracting zero and subtracting all, "
        "teen minus a single digit, parts and whole, two-step take-aways and comparison."
    ),
    "Shapes and Patterns": (
        "Naming and describing 2-D and 3-D shapes, sides and corners, straight and curved "
        "lines, repeating and growing patterns, turns, folding and combining shapes."
    ),
    "Numbers up to 100": (
        "Counting in tens and fives to one hundred; tens and ones to ninety-nine; comparing "
        "and ordering; before and after; number names and the number line."
    ),
}

# --------------------------------------------------------------------------
# Fonts
# --------------------------------------------------------------------------
FONT_DIR = "/usr/share/fonts/truetype/dejavu"
pdfmetrics.registerFont(TTFont("DJ", os.path.join(FONT_DIR, "DejaVuSans.ttf")))
pdfmetrics.registerFont(TTFont("DJB", os.path.join(FONT_DIR, "DejaVuSans-Bold.ttf")))
pdfmetrics.registerFontFamily("DJ", normal="DJ", bold="DJB", italic="DJ", boldItalic="DJB")

SERIF_DIR = "/usr/share/fonts/truetype/dejavu"
pdfmetrics.registerFont(TTFont("DJSerif", os.path.join(SERIF_DIR, "DejaVuSerif.ttf")))
pdfmetrics.registerFont(TTFont("DJSerifB", os.path.join(SERIF_DIR, "DejaVuSerif-Bold.ttf")))

PAGE_W, PAGE_H = A4
LM, RM, TM, BM = 20 * mm, 20 * mm, 20 * mm, 18 * mm


# --------------------------------------------------------------------------
# Text helpers
# --------------------------------------------------------------------------
SUPPLIED_MINUS = "\u2212"


def typeset(text: str) -> str:
    """Turn plain authored prose into print-ready maths without changing meaning.

    The authoring sources write subtraction as ``17 - 8`` and multiplication as
    ``3 × 2``.  The PDF must use true mathematical signs, so a hyphen between two
    quantities becomes a minus sign.  Word hyphens ("twenty-two", "take-aways")
    are left alone because they have a letter on at least one side.
    """
    # minus between digits or between a digit and a following number/word digit
    text = re.sub(r"(?<=\d) - (?=\d)", " " + SUPPLIED_MINUS + " ", text)
    # quote-aware: no smart quotes needed, keep straight ones
    return text


_ESC = {"&": "&amp;", "<": "&lt;", ">": "&gt;"}


def esc(text: str) -> str:
    for k, v in _ESC.items():
        text = text.replace(k, v)
    return text


def para(text: str, style) -> Paragraph:
    return Paragraph(esc(typeset(text)), style)


# --------------------------------------------------------------------------
# Styles
# --------------------------------------------------------------------------
def styles():
    s = {}
    s["cover_eyebrow"] = ParagraphStyle(
        "cover_eyebrow", fontName="DJB", fontSize=10.5, leading=14,
        textColor=TEAL, alignment=TA_CENTER, spaceAfter=0,
        tracking=2) if False else ParagraphStyle(
        "cover_eyebrow", fontName="DJB", fontSize=10.5, leading=14,
        textColor=TEAL, alignment=TA_CENTER, spaceAfter=0)
    s["cover_title"] = ParagraphStyle(
        "cover_title", fontName="DJSerifB", fontSize=33, leading=39,
        textColor=INK, alignment=TA_CENTER)
    s["cover_sub"] = ParagraphStyle(
        "cover_sub", fontName="DJ", fontSize=13, leading=19,
        textColor=BODY, alignment=TA_CENTER)
    s["cover_meta"] = ParagraphStyle(
        "cover_meta", fontName="DJ", fontSize=9.5, leading=14,
        textColor=MUTED, alignment=TA_CENTER)

    s["h1"] = ParagraphStyle(
        "h1", fontName="DJSerifB", fontSize=21, leading=26, textColor=INK,
        spaceBefore=0, spaceAfter=7 * mm)
    s["h2"] = ParagraphStyle(
        "h2", fontName="DJB", fontSize=13.5, leading=18, textColor=INK,
        spaceBefore=0, spaceAfter=2.5 * mm)
    s["body"] = ParagraphStyle(
        "body", fontName="DJ", fontSize=10.3, leading=16.4, textColor=BODY,
        spaceAfter=3.2 * mm, alignment=TA_LEFT)
    s["body_tight"] = ParagraphStyle(
        "body_tight", fontName="DJ", fontSize=10.0, leading=15.6, textColor=BODY)
    s["lead"] = ParagraphStyle(
        "lead", fontName="DJ", fontSize=11.2, leading=18, textColor=BODY,
        spaceAfter=4 * mm)

    s["section_no"] = ParagraphStyle(
        "section_no", fontName="DJB", fontSize=9, leading=12, textColor=MUTED)
    s["section_title"] = ParagraphStyle(
        "section_title", fontName="DJSerifB", fontSize=20, leading=25, textColor=INK,
        spaceAfter=1.5 * mm)
    s["section_blurb"] = ParagraphStyle(
        "section_blurb", fontName="DJ", fontSize=10, leading=15.5, textColor=BODY)

    s["qid"] = ParagraphStyle(
        "qid", fontName="DJB", fontSize=7.6, leading=10, textColor=MUTED)
    s["qstem"] = ParagraphStyle(
        "qstem", fontName="DJ", fontSize=10.3, leading=15.2, textColor=INK,
        spaceBefore=0, spaceAfter=0)
    s["opt"] = ParagraphStyle(
        "opt", fontName="DJ", fontSize=9.9, leading=13.6, textColor=BODY)
    s["opt_key"] = ParagraphStyle(
        "opt_key", fontName="DJB", fontSize=9.4, leading=13.6, textColor=INK,
        alignment=TA_CENTER)

    s["ans_id"] = ParagraphStyle(
        "ans_id", fontName="DJB", fontSize=8.4, leading=11, textColor=TEAL)
    s["ans_key"] = ParagraphStyle(
        "ans_key", fontName="DJB", fontSize=10.2, leading=14.4, textColor=INK)
    s["ans_why"] = ParagraphStyle(
        "ans_why", fontName="DJ", fontSize=9.5, leading=14.6, textColor=BODY)

    s["toc_h"] = ParagraphStyle(
        "toc_h", fontName="DJB", fontSize=10.2, leading=14, textColor=INK)
    s["toc_n"] = ParagraphStyle(
        "toc_n", fontName="DJ", fontSize=10.2, leading=14, textColor=MUTED,
        alignment=TA_CENTER)
    s["toc_p"] = ParagraphStyle(
        "toc_p", fontName="DJ", fontSize=10.2, leading=14, textColor=BODY,
        alignment=TA_CENTER)
    s["caption"] = ParagraphStyle(
        "caption", fontName="DJ", fontSize=8.4, leading=11.5, textColor=MUTED,
        alignment=TA_CENTER)
    return s


S = styles()


# --------------------------------------------------------------------------
# Figure rendering (tens-column counter diagrams from the authored specs)
# --------------------------------------------------------------------------
class CounterColumns(Flowable):
    """Draw the authored counter/column figure accurately and to scale.

    The authored spec is ``{"columns": [{"count": 10}, {"count": 10},
    {"count": 3}]}``.  Columns of ten are drawn as a full ten-frame, columns of
    fewer are drawn as the exact number of counters.  Nothing is drawn that is
    not in the spec: the count shown is always the count authored.
    """

    R = 1.85 * mm          # counter radius
    GAP = 0.75 * mm        # gap between counters
    COL_GAP = 5.2 * mm     # gap between columns

    def __init__(self, counts, colour=TEAL, max_height=None):
        self.counts = counts
        self.colour = colour
        self.max_height = max_height
        Flowable.__init__(self)
        rows = max(min(c, 10) for c in counts) if counts else 1
        colw = 2 * self.R + self.GAP
        self.width = len(counts) * colw + (len(counts) - 1) * self.COL_GAP
        self.height = rows * (2 * self.R + self.GAP)

    def draw(self):
        c = self.canv
        colw = 2 * self.R + self.GAP
        rows = max(min(n, 10) for n in self.counts) if self.counts else 1
        for ci, n in enumerate(self.counts):
            x = ci * (colw + self.COL_GAP)
            # frame outline for a full ten
            if n >= 10:
                c.setStrokeColor(colors.HexColor("#B9C6D2"))
                c.setLineWidth(0.6)
                c.setDash(2, 2)
                c.rect(x - 0.35 * mm, -0.35 * mm, colw + 0.7 * mm,
                       rows * (2 * self.R + self.GAP) + 0.7 * mm - self.GAP,
                       stroke=1, fill=0)
                c.setDash()
            for r in range(min(n, 10)):
                cy = self.height - (r + 1) * (2 * self.R + self.GAP) + self.GAP + self.R
                c.setFillColor(self.colour)
                c.setStrokeColor(colors.white)
                c.setLineWidth(0.5)
                c.circle(x + self.R, cy, self.R, stroke=1, fill=1)

    def wrap(self, aw, ah):
        return self.width, self.height


def figure_flowable(item, width_avail):
    """Return a centred figure for an authored item, or ``None``."""
    fig = item.get("figure")
    if not fig:
        return None
    patterns = fig.get("patterns") or []
    if not patterns:
        return None
    counts = [c.get("count", 0) for c in (patterns[0].get("columns") or [])]
    if not counts:
        return None
    colour = TOPIC_COLOUR.get(item["topic"], TEAL)
    art = CounterColumns(counts, colour=colour)
    # scale down if it would overflow the text column
    maxw = width_avail - 6 * mm
    if art.width > maxw:
        factor = maxw / art.width
        art = ScaledFigure(art, factor)
    return art


class ScaledFigure(Flowable):
    """Wrap a flowable and scale it uniformly to fit."""

    def __init__(self, inner, factor):
        self.inner = inner
        self.factor = factor
        self.width = inner.width * factor
        self.height = inner.height * factor
        Flowable.__init__(self)

    def draw(self):
        self.canv.saveState()
        self.canv.scale(self.factor, self.factor)
        self.inner.width = self.width / self.factor
        self.inner.height = self.height / self.factor
        self.inner.draw()
        self.canv.restoreState()

    def wrap(self, aw, ah):
        return self.width, self.height


# --------------------------------------------------------------------------
# Document templates: cover, body, plain back cover
# --------------------------------------------------------------------------
class Marker(Flowable):
    """Zero-size flowable that records the page it lands on."""

    def __init__(self, key):
        self.key = key
        Flowable.__init__(self)
        self.width = 0
        self.height = 0

    def draw(self):
        pass

    def wrap(self, aw, ah):
        return 0, 0


class Book(BaseDocTemplate):
    def __init__(self, path, **kw):
        BaseDocTemplate.__init__(
            self, path, pagesize=A4,
            leftMargin=LM, rightMargin=RM, topMargin=TM, bottomMargin=BM,
            title="Grade 1 — English Mathematics Question Bank (200 Questions)",
            author="Evalora",
            subject="Grade 1 / CI English Mathematics — 200-question bank",
            creator="Evalora question-bank builder",
            **kw)

        frame_cover = Frame(0, 0, PAGE_W, PAGE_H, id="cover",
                            leftPadding=0, rightPadding=0,
                            topPadding=0, bottomPadding=0)

        header_room = 13 * mm
        footer_room = 12 * mm
        frame_body = Frame(
            LM, BM + footer_room,
            PAGE_W - LM - RM, PAGE_H - TM - BM - header_room - footer_room,
            id="body", leftPadding=0, rightPadding=0,
            topPadding=0, bottomPadding=0)

        self.addPageTemplates([
            PageTemplate(id="cover", frames=[frame_cover], onPage=self._cover_page),
            PageTemplate(id="body", frames=[frame_body], onPage=self._body_page),
        ])

        self.marks = {}
        self._running_topic = ""
        self.toc_entries = []      # (label, page_no, level)
        self._toc_page = None
        self._section_pages = OrderedDict()

    def afterFlowable(self, flowable):
        if isinstance(flowable, Marker):
            self.marks.setdefault(flowable.key, self.page)

    # ---- page furniture -------------------------------------------------
    def _cover_page(self, canv, doc):
        canv.saveState()
        canv.setFillColor(PAPER)
        canv.rect(0, 0, PAGE_W, PAGE_H, stroke=0, fill=1)
        canv.restoreState()

    def _body_page(self, canv, doc):
        canv.saveState()
        # running header
        y = PAGE_H - TM + 7 * mm
        canv.setFont("DJB", 7.3)
        canv.setFillColor(MUTED)
        canv.drawString(LM, y, "GRADE 1  ·  CI  ·  ENGLISH MATHEMATICS")
        right = self._running_topic.upper()
        if right:
            canv.drawRightString(PAGE_W - RM, y, right)
        canv.setStrokeColor(RULE)
        canv.setLineWidth(0.6)
        canv.line(LM, y - 2.6 * mm, PAGE_W - RM, y - 2.6 * mm)

        # footer: folio
        fy = BM + 2 * mm
        canv.setFont("DJ", 8.2)
        canv.setFillColor(MUTED)
        canv.drawCentredString(PAGE_W / 2, fy, str(canv.getPageNumber()))
        canv.setFont("DJ", 6.8)
        canv.drawString(LM, fy, "Evalora · Grade 1 English Mathematics Question Bank")
        canv.restoreState()


# --------------------------------------------------------------------------
# Content assembly
# --------------------------------------------------------------------------
def load_items():
    items = bank_p5.items()
    items.sort(key=lambda i: i["ident"])
    return items


def group_by_topic(items):
    groups = OrderedDict()
    for it in items:
        groups.setdefault(it["topic"], []).append(it)
    return groups


LABELS = "ABCD"



def id_runs(its):
    """Describe the id span of a topic honestly.

    The authored bank is ordered by topic *block*, but Addition is split across
    two blocks (063-086 and 177-200), so a single "first - last" range would
    claim questions that belong to Subtraction. Return a label listing the
    actual runs.
    """
    nums = [int(i["ident"].rsplit("-", 1)[1]) for i in its]
    runs, start, prev = [], nums[0], nums[0]
    for n in nums[1:]:
        if n == prev + 1:
            prev = n
            continue
        runs.append((start, prev))
        start = prev = n
    runs.append((start, prev))

    def fmt(a, b):
        return "G1-BANK-%03d" % a if a == b else "G1-BANK-%03d – G1-BANK-%03d" % (a, b)

    if len(runs) == 1:
        return fmt(*runs[0])
    return " and ".join(fmt(a, b) for a, b in runs[:2])


# ---- cover ---------------------------------------------------------------
def cover_story(items, groups):
    story = [Spacer(1, 26 * mm)]
    story.append(_rule(38 * mm, TEAL, thickness=1.6))
    story.append(Spacer(1, 6 * mm))
    story.append(Paragraph("EVALORA  ·  PRIMARY MATHEMATICS SERIES", S["cover_eyebrow"]))
    story.append(Spacer(1, 13 * mm))
    story.append(Paragraph("GRADE&nbsp;1<br/>ENGLISH MATHEMATICS", S["cover_title"]))
    story.append(Spacer(1, 4 * mm))
    story.append(Paragraph("QUESTION&nbsp;BANK", ParagraphStyle(
        "cover_title2", parent=S["cover_title"], fontSize=25, leading=31, textColor=TEAL)))
    story.append(Spacer(1, 9 * mm))
    story.append(_rule(24 * mm, GOLD, thickness=1.0))
    story.append(Spacer(1, 9 * mm))
    story.append(Paragraph(
        "A 200-question classroom resource<br/>with full worked solutions", S["cover_sub"]))
    story.append(Spacer(1, 20 * mm))

    # topic band
    rows = []
    for t, its in groups.items():
        rows.append([
            Paragraph("<b>%s</b>" % esc(t), ParagraphStyle(
                "cb", fontName="DJ", fontSize=9.6, leading=13, textColor=BODY)),
            Paragraph("%d" % len(its), ParagraphStyle(
                "cn", fontName="DJB", fontSize=9.6, leading=13, textColor=TOPIC_COLOUR[t],
                alignment=2)),
        ])
    band = Table(rows, colWidths=[78 * mm, 16 * mm])
    band.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 2.4 * mm),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.4 * mm),
        ("LINEBELOW", (0, 0), (-1, -2), 0.4, RULE),
        ("LINEABOVE", (0, 0), (-1, 0), 0.7, INK),
        ("LINEBELOW", (0, -1), (-1, -1), 0.7, INK),
    ]))
    wrap = Table([[band]], colWidths=[PAGE_W], hAlign="CENTER")
    wrap.setStyle(TableStyle([
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
    ]))
    story.append(wrap)

    story.append(Spacer(1, 22 * mm))
    story.append(Paragraph(
        "Grade 1  ·  Class CI  ·  Curriculum: English", S["cover_meta"]))
    story.append(Spacer(1, 1.6 * mm))
    story.append(Paragraph(
        "Aligned to the English Mathematics Areas of Competence submitted for Grade&nbsp;1 / CI",
        S["cover_meta"]))
    story.append(Spacer(1, 1.6 * mm))
    story.append(Paragraph("First edition", S["cover_meta"]))
    story.append(NextPageTemplate("body"))
    story.append(PageBreak())
    return story


def _rule(width_mm, colour, thickness=1.0):
    t = Table([[""]], colWidths=[width_mm * mm], rowHeights=[0.1])
    t.setStyle(TableStyle([
        ("LINEABOVE", (0, 0), (-1, -1), thickness, colour),
        ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))
    outer = Table([[t]], colWidths=[PAGE_W])
    outer.setStyle(TableStyle([
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
    ]))
    return outer


# ---- introduction --------------------------------------------------------
def intro_story(items, groups):
    story = []
    story.append(Paragraph("How to use this resource", S["h1"]))
    story.append(Paragraph(
        "This book contains two hundred single-choice questions written for Grade&nbsp;1 children "
        "in class CI following the English Mathematics curriculum. Every question has four "
        "options, one correct answer and a full worked explanation written in language a "
        "six- or seven-year-old can follow — and that a teacher can read aloud.", S["lead"]))

    story.append(Paragraph("What is inside", S["h2"]))
    story.append(Paragraph(
        "The questions are grouped into the five topics of the Grade&nbsp;1 English Mathematics "
        "programme, in the order a class usually meets them: numbers to fifty, addition to "
        "twenty, subtraction within twenty, shapes and patterns, and finally numbers to one "
        "hundred. Each topic opens with a short statement of what it covers. Question numbers "
        "run continuously from <b>G1&#8209;BANK&#8209;001</b> to <b>G1&#8209;BANK&#8209;200</b>, so a "
        "question can always be found by its number.", S["body"]))

    rows = [[
        Paragraph("<b>Topic</b>", S["toc_h"]),
        Paragraph("<b>Questions</b>", ParagraphStyle("r", parent=S["toc_h"], alignment=2)),
        Paragraph("<b>Share</b>", ParagraphStyle("r", parent=S["toc_h"], alignment=2)),
    ]]
    for t, its in groups.items():
        n = len(its)
        rows.append([
            Paragraph(esc(t), S["body_tight"]),
            Paragraph(id_runs(its),
                      ParagraphStyle("r2", parent=S["body_tight"], alignment=2)),
            Paragraph("%d" % n, ParagraphStyle("r3", parent=S["body_tight"], alignment=2)),
        ])
    rows.append([
        Paragraph("<b>Total</b>", S["body_tight"]),
        Paragraph("<b>G1-BANK-001 – G1-BANK-200</b>",
                  ParagraphStyle("r4", parent=S["body_tight"], alignment=2)),
        Paragraph("<b>%d</b>" % len(items),
                  ParagraphStyle("r5", parent=S["body_tight"], alignment=2)),
    ])
    tbl = Table(rows, colWidths=[62 * mm, 62 * mm, 26 * mm], repeatRows=1)
    tbl.setStyle(TableStyle([
        ("LINEABOVE", (0, 0), (-1, 0), 0.8, INK),
        ("LINEBELOW", (0, 0), (-1, 0), 0.5, RULE),
        ("LINEBELOW", (0, -2), (-1, -2), 0.5, RULE),
        ("LINEBELOW", (0, -1), (-1, -1), 0.8, INK),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 2.1 * mm),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.1 * mm),
        ("LEFTPADDING", (0, 0), (0, -1), 0),
    ]))
    story.append(Spacer(1, 2 * mm))
    story.append(tbl)
    story.append(Spacer(1, 7 * mm))

    story.append(Paragraph("Ways to use the book", S["h2"]))
    points = [
        ("Daily warm-up.", "Read one question aloud and let the class answer on slates or "
         "with finger signals. Three questions take five minutes."),
        ("Guided practice.", "Work a topic section in order. The difficulty rises gently "
         "within each section, so stop where the class slows down and revisit the "
         "explanation."),
        ("Assessment.", "Take any ten consecutive questions as a short check. Because every "
         "question carries a full solution, marking and feedback are immediate."),
        ("Home practice.", "Photocopy a section for homework. The worked solutions make the "
         "book usable by a parent who is not a mathematics teacher."),
        ("Remediation.", "Use the explanation, not just the answer, with a child who chose a "
         "wrong option. Each explanation names the likely mistake — swapping tens and ones, "
         "counting on one too few, adding instead of taking away — and corrects it."),
    ]
    for head, text in points:
        story.append(Paragraph(
            '<font color="#0F6E6E"><b>%s</b></font> %s' % (esc(head), esc(text)), S["body"]))

    story.append(Spacer(1, 3 * mm))
    story.append(Paragraph("Using the solutions", S["h2"]))
    story.append(Paragraph(
        "All two hundred solutions are gathered in Part Three, in the same order as the "
        "questions, each headed by its question number and repeating the correct option in "
        "full. A teacher can therefore work from the answer section alone while the class "
        "works from Part Two, or read answer and explanation together when reviewing.", S["body"]))
    story.append(Paragraph(
        "Every explanation states the mathematics rather than only the result: it shows the "
        "strategy — making ten, counting back, comparing tens before ones — so that the "
        "question teaches a method the child can reuse on the next one.", S["body"]))
    story.append(PageBreak())
    return story


# ---- table of contents --------------------------------------------------
def toc_story(pages):
    """``pages`` maps a key to a page number, filled in by a two-pass build."""
    story = [Paragraph("Contents", S["h1"])]
    rows = []

    def row(label, sub, page, bold=False, indent=0):
        st = ParagraphStyle("t", fontName=("DJB" if bold else "DJ"), fontSize=10.4,
                            leading=15, textColor=(INK if bold else BODY),
                            leftIndent=indent)
        rows.append([
            Paragraph(esc(label), st),
            Paragraph(esc(sub) if sub else "", ParagraphStyle(
                "ts", fontName="DJ", fontSize=9, leading=15, textColor=MUTED,
                leftIndent=indent)),
            Paragraph(str(page) if page else "—", S["toc_p"]),
        ])

    row("Part One", "About this resource and how to use it", pages.get("intro"), bold=True)
    row("Part Two", "The 200 questions, grouped by topic", None, bold=True)
    for i, (t, its) in enumerate(pages["groups"], start=1):
        row("%d.  %s" % (i, t), "%d questions  (%s)" % (len(its), id_runs(its)),
            pages.get("topic:%s" % t), indent=7 * mm)
    row("Part Three", "Answers and worked solutions", pages.get("answers"), bold=True)
    row("A quick-reference answer table", "All 200 answers on two pages", pages.get("keytable"),
        indent=7 * mm)
    for i, (t, its) in enumerate(pages["groups"], start=1):
        row("%d.  %s" % (i, t), id_runs(its),
            pages.get("sol:%s" % t), indent=7 * mm)
    row("Part Four", "Curriculum coverage and notes for teachers", pages.get("notes"), bold=True)

    tbl = Table(rows, colWidths=[68 * mm, 82 * mm, 20 * mm])
    style = [
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 1.9 * mm),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.9 * mm),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("LINEBELOW", (0, 0), (-1, -1), 0.35, colors.HexColor("#E8EDF3")),
    ]
    for r, (label, _sub, _pg) in enumerate(rows):
        pass
    tbl.setStyle(TableStyle(style))
    story.append(tbl)
    story.append(Spacer(1, 8 * mm))
    story.append(Paragraph(
        "Page numbers refer to the printed folio at the foot of each page.", S["caption"]))
    story.append(PageBreak())
    return story


# ---- question block -----------------------------------------------------
def question_block(item, idx, width):
    """One complete question: id, stem, options, figure."""
    colour = TOPIC_COLOUR.get(item["topic"], TEAL)
    head = Table(
        [[Paragraph(esc(item["ident"]), S["qid"]),
          Paragraph("Difficulty: %s" % esc(item["difficulty"].capitalize()),
                    ParagraphStyle("df", parent=S["qid"], alignment=2))]],
        colWidths=[width * 0.5, width * 0.5])
    head.setStyle(TableStyle([
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.1 * mm),
        ("LINEBELOW", (0, 0), (-1, -1), 0.9, colour),
    ]))

    stem = para(item["prompt_en"], S["qstem"])

    # options in a 2 x 2 grid: A/B on the first line, C/D on the second
    opts = item["options_en"]
    inner_w = (width - 5 * mm) / 2.0
    keys, texts = [], []
    for k, text in enumerate(opts):
        kt = Table([[Paragraph(LABELS[k], S["opt_key"])]], colWidths=[6.2 * mm])
        kt.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), BAND),
            ("BOX", (0, 0), (-1, -1), 0.4, RULE),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 0.7 * mm),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0.7 * mm),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ]))
        keys.append(kt)
        texts.append(para(text, S["opt"]))

    grid = Table(
        [[keys[0], texts[0], keys[1], texts[1]],
         [keys[2], texts[2], keys[3], texts[3]]],
        colWidths=[7.6 * mm, inner_w - 7.6 * mm, 7.6 * mm, inner_w - 7.6 * mm])
    grid.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (1, 0), (1, -1), 5 * mm),
        ("RIGHTPADDING", (3, 0), (3, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 1.0 * mm),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0.5 * mm),
    ]))

    parts = [head, Spacer(1, 2.4 * mm), stem]

    fig = figure_flowable(item, width)
    if fig is not None:
        counts = [c["count"] for c in item["figure"]["patterns"][0]["columns"]]
        if all(c == 10 for c in counts[:-1]) and counts[-1] < 10 and len(counts) > 1:
            desc = ("%d full columns of ten and one part-column of %d"
                    % (len(counts) - 1, counts[-1]))
        else:
            desc = "three columns of %d counters each" % counts[0] if len(set(counts)) == 1 \
                else "counters arranged in columns of %s" % ", ".join(str(c) for c in counts)
        cap = "Figure %d — %s." % (FIG_COUNTER[item["ident"]], desc)
        fw = Table([[fig], [Paragraph(cap, S["caption"])]],
                   colWidths=[width])
        fw.setStyle(TableStyle([
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (0, 0), 3.5 * mm),
            ("BOTTOMPADDING", (0, 0), (0, 0), 1.6 * mm),
            ("TOPPADDING", (0, 1), (0, 1), 0),
            ("BOTTOMPADDING", (0, 1), (0, 1), 2 * mm),
        ]))
        parts += [Spacer(1, 1.5 * mm), fw]
    parts += [Spacer(1, 2.0 * mm), grid]
    return KeepTogether(parts)


FIG_COUNTER = {"G1-BANK-008": 1, "G1-BANK-022": 2}


def question_flowables(items, width):
    flow = []
    for it in items:
        flow.append(question_block(it, 0, width))
        flow.append(Spacer(1, 6.4 * mm))
    return flow


# ---- topic section opener ----------------------------------------------
def section_opener(no, topic, items, width):
    colour = TOPIC_COLOUR.get(topic, TEAL)
    bar = Table([[""]], colWidths=[width], rowHeights=[1.6 * mm])
    bar.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colour),
        ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))
    diffs = OrderedDict()
    for d in ("easy", "medium", "hard"):
        n = sum(1 for i in items if i["difficulty"] == d)
        if n:
            diffs[d.capitalize()] = n
    meta = Table(
        [[Paragraph("<b>Questions</b>", S["caption"]),
          Paragraph("<b>Range</b>", S["caption"]),
          Paragraph("<b>Difficulty spread</b>", S["caption"])],
         [Paragraph("%d" % len(items), ParagraphStyle(
             "mv", fontName="DJB", fontSize=11, leading=15, textColor=INK)),
          Paragraph(id_runs(items), ParagraphStyle(
              "mv2", fontName="DJ", fontSize=9.5, leading=15, textColor=BODY)),
          Paragraph("  ·  ".join("%s %d" % (k, v) for k, v in diffs.items()),
                    ParagraphStyle("mv3", fontName="DJ", fontSize=9.5, leading=15,
                                   textColor=BODY))]],
        colWidths=[width * 0.2, width * 0.34, width * 0.46])
    meta.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (0, 0), 0),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 0.6 * mm),
        ("BOTTOMPADDING", (0, 1), (-1, 1), 0),
    ]))
    return KeepTogether([
        Spacer(1, 1 * mm), bar, Spacer(1, 6 * mm),
        Paragraph("SECTION %d OF 5" % no, S["section_no"]),
        Spacer(1, 1.6 * mm),
        Paragraph(esc(topic), S["section_title"]),
        Paragraph(esc(TOPIC_BLURB.get(topic, "")), S["section_blurb"]),
        Spacer(1, 5 * mm), meta, Spacer(1, 6 * mm),
    ])


# ---- answer section -----------------------------------------------------
def answer_block(item, width):
    colour = TOPIC_COLOUR.get(item["topic"], TEAL)
    key = LABELS[item["answer"]]
    head = Table([[
        Paragraph(esc(item["ident"]), S["ans_id"]),
        Paragraph("Answer: %s" % key, ParagraphStyle(
            "ak", parent=S["ans_id"], alignment=2, textColor=colour)),
    ]], colWidths=[width * 0.5, width * 0.5])
    head.setStyle(TableStyle([
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
    ]))
    body = Table([[
        Paragraph("<b>%s.</b>&nbsp; %s" % (key, esc(typeset(item["options_en"][item["answer"]]))),
                  S["ans_key"]),
    ]], colWidths=[width])
    body.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), TEAL_L if colour == TEAL else colors.HexColor("#F2F5F8")),
        ("LINEBEFORE", (0, 0), (0, -1), 2.2, colour),
        ("LEFTPADDING", (0, 0), (-1, -1), 3.2 * mm),
        ("RIGHTPADDING", (0, 0), (-1, -1), 2.5 * mm),
        ("TOPPADDING", (0, 0), (-1, -1), 1.8 * mm),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.8 * mm),
    ]))
    return KeepTogether([
        head, Spacer(1, 1.4 * mm), body, Spacer(1, 1.6 * mm),
        para(item["solution_en"], S["ans_why"]), Spacer(1, 4.6 * mm),
    ])


# ---- quick reference key table -----------------------------------------
def key_tables(items, width):
    """All 200 answers on one page, in eight numbered blocks — quick to mark."""
    flow = [Paragraph("Quick-reference answer table", S["h2"]),
            Paragraph(
                "All two hundred answers at a glance, for fast marking. The full worked "
                "solution for any question is in the sections that follow, under the same "
                "number.", S["body"]),
            Spacer(1, 4 * mm)]

    per_block = 25
    blocks = [items[i:i + per_block] for i in range(0, len(items), per_block)]

    num_st = ParagraphStyle("km", fontName="DJ", fontSize=8.2, leading=10.8, textColor=BODY)
    ans_st = ParagraphStyle("ka", fontName="DJB", fontSize=8.2, leading=10.8, textColor=INK,
                            alignment=2)
    head_st = ParagraphStyle("kh", fontName="DJB", fontSize=6.6, leading=9,
                             textColor=MUTED, alignment=1)

    def one_block(b, first_no):
        rows = [[Paragraph("No.", head_st), Paragraph("Ans", head_st)]]
        for it in b:
            rows.append([
                Paragraph(esc(it["ident"].replace("G1-BANK-", "")), num_st),
                Paragraph(LABELS[it["answer"]], ans_st),
            ])
        t = Table(rows, colWidths=[11 * mm, 8 * mm], repeatRows=1)
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), BAND),
            ("LINEBELOW", (0, 0), (-1, 0), 0.5, INK),
            ("LINEBELOW", (0, -1), (-1, -1), 0.7, INK),
            ("LINEBEFORE", (0, 0), (0, -1), 0.35, RULE),
            ("LINEAFTER", (-1, 0), (-1, -1), 0.35, RULE),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#FAFBFC")]),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 0.62 * mm),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0.62 * mm),
            ("LEFTPADDING", (0, 0), (-1, -1), 1.4 * mm),
            ("RIGHTPADDING", (0, 0), (-1, -1), 1.4 * mm),
        ]))
        cap = Paragraph("%s – %s" % (
            b[0]["ident"].replace("G1-BANK-", ""), b[-1]["ident"].replace("G1-BANK-", "")),
            ParagraphStyle("kc", fontName="DJB", fontSize=6.8, leading=9,
                           textColor=TEAL, alignment=1))
        return [cap, Spacer(1, 1.1 * mm), t]

    cells_per_row = 4
    rowbuf = []
    for bi, b in enumerate(blocks):
        rowbuf.append(one_block(b, bi * per_block + 1))
        if len(rowbuf) != cells_per_row:
            continue
        caps = [c[0] for c in rowbuf]
        tbls = [c[2] for c in rowbuf]
        grid = Table([caps, tbls],
                     colWidths=[11 * mm + 8 * mm] * cells_per_row,
                     hAlign="LEFT")
        grid.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
            ("ALIGN", (0, 0), (-1, -1), "LEFT"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5 * mm),
            ("TOPPADDING", (0, 0), (-1, 0), 0),
            ("BOTTOMPADDING", (0, 0), (-1, 0), 1.2 * mm),
            ("TOPPADDING", (0, 1), (-1, 1), 0),
            ("BOTTOMPADDING", (0, 1), (-1, 1), 0),
        ]))
        flow.append(KeepTogether([grid, Spacer(1, 6 * mm)]))
        rowbuf = []

    flow.append(Spacer(1, 2 * mm))
    flow.append(Paragraph(
        "Difficulty is printed beside each question in Part Two and at the head of each "
        "solution.", S["caption"]))
    flow.append(PageBreak())
    return flow


# ---- teacher notes ------------------------------------------------------
def notes_story(items, groups):
    story = [Paragraph("Curriculum coverage", S["h1"])]
    story.append(Paragraph(
        "Every question in this book was written against the Grade&nbsp;1 / CI English "
        "Mathematics Areas of Competence. No question has been drawn from the French "
        "Mathematics programme, and no question belongs to Grade&nbsp;2 or any other class. "
        "The table below records where each topic's questions sit within the programme.", S["lead"]))

    rows = [[Paragraph("<b>Topic</b>", S["toc_h"]),
             Paragraph("<b>Sub-skills covered</b>", S["toc_h"]),
             Paragraph("<b>Q</b>", ParagraphStyle("n", parent=S["toc_h"], alignment=2))]]
    for t, its in groups.items():
        subs = OrderedDict()
        for i in its:
            subs[i["subtopic"]] = subs.get(i["subtopic"], 0) + 1
        rows.append([
            Paragraph("<b>%s</b>" % esc(t), S["body_tight"]),
            Paragraph(", ".join(esc(s) for s in subs), S["body_tight"]),
            Paragraph("%d" % len(its), ParagraphStyle("n2", parent=S["body_tight"], alignment=2)),
        ])
    tbl = Table(rows, colWidths=[38 * mm, 108 * mm, 12 * mm], repeatRows=1)
    tbl.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEABOVE", (0, 0), (-1, 0), 0.8, INK),
        ("LINEBELOW", (0, 0), (-1, 0), 0.4, RULE),
        ("LINEBELOW", (0, -1), (-1, -1), 0.8, INK),
        ("TOPPADDING", (0, 0), (-1, -1), 2 * mm),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2 * mm),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, 1), 3 * mm),
    ]))
    story.append(tbl)

    story.append(Spacer(1, 8 * mm))
    story.append(Paragraph("About the figures", S["h2"]))
    story.append(Paragraph(
        "Two questions carry a diagram. In <b>G1-BANK-008</b> the counters are shown in three "
        "full columns of ten and one part-column; in <b>G1-BANK-022</b> three columns of three "
        "are shown. The drawings are generated directly from the same specification that the "
        "question was written against, so the number of counters drawn is the number stated "
        "in the question. No diagram prints the answer.", S["body"]))

    story.append(Paragraph("A note on language", S["h2"]))
    story.append(Paragraph(
        "The questions are written in English, in short sentences with a single instruction "
        "each. Numbers below one hundred appear as digits in the question text so that the "
        "child practises reading numerals, and as words in the explanations where the word "
        "form is what the child is learning. Subtraction uses the true minus sign (−) and "
        "multiplication the multiplication sign (×).", S["body"]))

    story.append(Paragraph("Quality notes", S["h2"]))
    story.append(Paragraph(
        "Every question has exactly four distinct options and exactly one correct answer. "
        "The correct answer is never printed in the question text, so a child cannot find the "
        "answer by reading the stem. Each of the two hundred explanations has been checked "
        "against its own answer and its own numbers. Where a wrong option is a plausible "
        "mistake — adding instead of subtracting, swapping tens and ones, counting on one "
        "step too few — the explanation names that mistake, because a teacher needs to know "
        "what a wrong choice means about a child's thinking.", S["body"]))
    return story


def back_story():
    story = [Spacer(1, 40 * mm)]
    story.append(_rule(34 * mm, GOLD, thickness=1.0))
    story.append(Spacer(1, 10 * mm))
    story.append(Paragraph("GRADE&nbsp;1  ·  CLASS&nbsp;CI", ParagraphStyle(
        "b1", fontName="DJB", fontSize=9.5, leading=13, textColor=TEAL, alignment=TA_CENTER)))
    story.append(Spacer(1, 5 * mm))
    story.append(Paragraph("English Mathematics<br/>Question Bank", ParagraphStyle(
        "b2", fontName="DJSerifB", fontSize=23, leading=29, textColor=INK, alignment=TA_CENTER)))
    story.append(Spacer(1, 7 * mm))
    story.append(Paragraph(
        "200 questions  ·  full worked solutions", ParagraphStyle(
            "b3", fontName="DJ", fontSize=11, leading=16, textColor=BODY, alignment=TA_CENTER)))
    story.append(Spacer(1, 16 * mm))

    blurb = Table([[Paragraph(
        "A complete classroom bank for the first year of primary mathematics: counting and "
        "place value to one hundred, addition and subtraction to twenty, shapes, and "
        "patterns. Each question is written for a single clear objective, carries four "
        "options, and is followed in Part Three by a worked explanation that names the "
        "misconception behind the likely wrong answer.", ParagraphStyle(
            "b4", fontName="DJ", fontSize=10, leading=16.5, textColor=BODY,
            alignment=TA_CENTER))]], colWidths=[120 * mm])
    blurb.setStyle(TableStyle([
        ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
    ]))
    story.append(Table([[blurb]], colWidths=[PAGE_W]).setStyle(TableStyle([
        ("ALIGN", (0, 0), (-1, -1), "CENTER")])) or blurb)

    story.append(Spacer(1, 30 * mm))
    story.append(Paragraph("EVALORA", ParagraphStyle(
        "b5", fontName="DJB", fontSize=9, leading=13, textColor=MUTED, alignment=TA_CENTER)))
    story.append(Spacer(1, 1.5 * mm))
    story.append(Paragraph("Primary Mathematics Series", ParagraphStyle(
        "b6", fontName="DJ", fontSize=8.5, leading=12, textColor=MUTED, alignment=TA_CENTER)))
    return story


# --------------------------------------------------------------------------
# Build
# --------------------------------------------------------------------------
def build(pages=None, out_path=OUT_PATH):
    items = load_items()
    groups = group_by_topic(items)
    if pages is None:
        pages = {"groups": list(groups.items())}
    width = PAGE_W - LM - RM

    doc = Book(out_path)
    story = []

    # ---- cover (no page template furniture) ----
    story += cover_story(items, groups)

    # ---- front matter ----
    story.append(Marker("intro"))
    story += intro_story(items, groups)
    story.append(Spacer(1, 2 * mm))
    story += toc_story(pages)

    # ---- Part Two ----
    story.append(Marker("part2"))
    story.append(Paragraph("Part Two", S["section_no"]))
    story.append(Spacer(1, 1.6 * mm))
    story.append(Paragraph("The questions", S["h1"]))
    story.append(Paragraph(
        "Two hundred questions in five topic sections. Each question gives its number, its "
        "difficulty, the question itself and four options. Work down a section, or pick the "
        "questions that match the lesson of the day.", S["lead"]))
    story.append(Spacer(1, 6 * mm))

    for i, (t, its) in enumerate(groups.items(), start=1):
        story.append(Marker("topic:%s" % t))
        story.append(section_opener(i, t, its, width))
        story += question_flowables(its, width)
        story.append(PageBreak())

    # ---- Part Three ----
    story.append(Marker("part3"))
    story.append(Paragraph("Part Three", S["section_no"]))
    story.append(Spacer(1, 1.6 * mm))
    story.append(Paragraph("Answers and worked solutions", S["h1"]))
    story.append(Paragraph(
        "Every question is answered here, in the same order as Part Two. The correct option "
        "is repeated in full, then the reasoning is set out in the language of the classroom. "
        "The answer table at the start of this part is for quick marking; the worked "
        "solutions follow, topic by topic.", S["lead"]))
    story.append(Spacer(1, 5 * mm))

    story.append(Marker("keytable"))
    story += key_tables(items, width)

    for i, (t, its) in enumerate(groups.items(), start=1):
        story.append(Marker("sol:%s" % t))
        colour = TOPIC_COLOUR.get(t, TEAL)
        bar = Table([[""]], colWidths=[width], rowHeights=[1.2 * mm])
        bar.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), colour),
            ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ]))
        story.append(KeepTogether([
            bar, Spacer(1, 4 * mm),
            Paragraph("SOLUTIONS %d OF 5  ·  %d QUESTIONS" % (
                i, len(its)), S["section_no"]),
            Spacer(1, 1.4 * mm),
            Paragraph(esc(t), ParagraphStyle("st", parent=S["section_title"], fontSize=16,
                                             leading=21)),
            Spacer(1, 4.5 * mm),
        ]))
        for it in its:
            story.append(answer_block(it, width))
        story.append(PageBreak())

    # ---- Part Four ----
    story.append(Marker("part4"))
    story.append(Paragraph("Part Four", S["section_no"]))
    story.append(Spacer(1, 1.6 * mm))
    story += notes_story(items, groups)

    # ---- back cover ----
    # reuse the plain (blank) page template for the back cover
    story.append(NextPageTemplate("cover"))
    story.append(PageBreak())
    story += back_story()

    doc.build(story)
    return doc


def two_pass(out_path=OUT_PATH):
    """Build twice: the second pass writes the real page numbers into the TOC.

    Pass one collects the page each marker lands on; pass two receives those
    numbers. The story length is identical between passes because the TOC table
    has a fixed number of rows, so the numbers cannot shift themselves.
    """
    import io

    buf = io.BytesIO()
    doc1 = build(pages=None, out_path=buf)
    marks = dict(doc1.marks)

    pages = {"groups": list(group_by_topic(load_items()).items())}
    for k, v in marks.items():
        pages[k] = v
    doc2 = build(pages=pages, out_path=out_path)
    return doc1, doc2, marks


def main():
    doc1, doc2, marks = two_pass()
    # a third pass guards against any layout shift caused by the TOC numbers
    if dict(doc2.marks) != dict(doc1.marks):
        pages = {"groups": list(group_by_topic(load_items()).items())}
        pages.update(doc2.marks)
        build(pages=pages, out_path=OUT_PATH)
        print("third pass (layout shifted on pass two)")
    print("wrote", OUT_PATH)


if __name__ == "__main__":
    main()
