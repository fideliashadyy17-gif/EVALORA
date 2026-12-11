"""Premium PDF engine for the EVALORA Abacus preparation banks.

A document is assembled from self-contained blocks.  Rendering happens in three
passes so that cross-references are real rather than guessed:

    pass 1  every block is measured and laid out, recording on which page each
            question, answer-key table and solution heading landed;
    pass 2  Table-of-contents, footers and section markers are filled from the
            page map produced by pass 1 (stabilised by up to three passes);
    pass 3  the file is written.

Design rules encoded here (from the programme's presentation standard):

* A4, generous margins, 10.5pt body — never a tiny face to make content fit;
* serif mathematics (`DejaVu Serif`) inside a sans body, so formulas read like
  equations and not like body text;
* figures are vector-derived rasters at 220 dpi, captioned *only* with neutral
  text, never with a worked result;
* an answer key and a full worked solution for every question;
* bilingual documents put each language in its own clearly marked part, with
  its own cover block, contents and page numbering.
"""
from __future__ import annotations

import io
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    CondPageBreak,
    Flowable,
    Frame,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

import figures
import mathfmt
from model import LETTERS

# ── brand palette (mirrors src/lib/brand.ts) ────────────────────────────────
PRIMARY = colors.HexColor("#0a5c36")
DEEP = colors.HexColor("#06351f")
ACCENT = colors.HexColor("#c9a227")
INK = colors.HexColor("#16241c")
CREAM = colors.HexColor("#f5f3ec")
MUTED = colors.HexColor("#6b7d72")
RULE = colors.HexColor("#cfd8d2")
PALE = colors.HexColor("#eaf2ec")

FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")
BODY = "DV-Sans"
BODY_B = "DV-Sans-Bold"
SERIF = "DV-Serif"
SERIF_B = "DV-Serif-Bold"


def register_fonts() -> None:
    pairs = [
        (BODY, "DejaVuSans.ttf"),
        (BODY_B, "DejaVuSans-Bold.ttf"),
        (SERIF, "DejaVuSerif.ttf"),
        (SERIF_B, "DejaVuSerif-Bold.ttf"),
    ]
    if BODY in pdfmetrics.getRegisteredFontNames():
        return
    for name, filename in pairs:
        pdfmetrics.registerFont(TTFont(name, str(FONT_DIR / filename)))
    pdfmetrics.registerFontFamily(BODY, normal=BODY, bold=BODY_B, italic=BODY, boldItalic=BODY_B)
    pdfmetrics.registerFontFamily(SERIF, normal=SERIF, bold=SERIF_B, italic=SERIF, boldItalic=SERIF_B)


def styles() -> Dict[str, ParagraphStyle]:
    base = getSampleStyleSheet()["BodyText"]
    s: Dict[str, ParagraphStyle] = {}
    s["body"] = ParagraphStyle(
        "body", parent=base, fontName=BODY, fontSize=10.5, leading=16.2,
        textColor=INK, alignment=TA_LEFT, spaceAfter=0,
    )
    s["stem"] = ParagraphStyle(
        "stem", parent=s["body"], fontSize=11, leading=16.6, spaceAfter=2,
    )
    s["option"] = ParagraphStyle(
        "option", parent=s["body"], fontSize=10.5, leading=15.4,
    )
    s["small"] = ParagraphStyle("small", parent=s["body"], fontSize=8.6, leading=12.2, textColor=MUTED)
    s["caption"] = ParagraphStyle(
        "caption", parent=s["body"], fontSize=8.8, leading=12, textColor=MUTED, alignment=TA_CENTER,
    )
    s["h1"] = ParagraphStyle(
        "h1", parent=s["body"], fontName=BODY_B, fontSize=20, leading=25, textColor=PRIMARY,
        spaceBefore=6, spaceAfter=10,
    )
    s["h2"] = ParagraphStyle(
        "h2", parent=s["body"], fontName=BODY_B, fontSize=13.4, leading=18, textColor=DEEP,
        spaceBefore=10, spaceAfter=6,
    )
    s["h3"] = ParagraphStyle(
        "h3", parent=s["body"], fontName=BODY_B, fontSize=11, leading=15, textColor=PRIMARY,
        spaceBefore=6, spaceAfter=3,
    )
    s["solution"] = ParagraphStyle(
        "solution", parent=s["body"], fontSize=10, leading=15.4,
    )
    s["cover_kicker"] = ParagraphStyle(
        "cover_kicker", parent=s["body"], fontName=BODY_B, fontSize=9.6, leading=13,
        textColor=ACCENT, alignment=TA_LEFT,
    )
    s["cover_title"] = ParagraphStyle(
        "cover_title", parent=s["body"], fontName=BODY_B, fontSize=30, leading=35,
        textColor=DEEP, alignment=TA_LEFT,
    )
    s["cover_sub"] = ParagraphStyle(
        "cover_sub", parent=s["body"], fontSize=12.4, leading=18, textColor=INK,
        alignment=TA_LEFT,
    )
    s["cover_meta"] = ParagraphStyle(
        "cover_meta", parent=s["body"], fontSize=9.4, leading=13.6, textColor=MUTED,
    )
    s["toc"] = ParagraphStyle("toc", parent=s["body"], fontSize=10.2, leading=15.6)
    return s


# ── rich text: `$...$` becomes serif mathematics ────────────────────────────
def rich(text: str, style_base: str = "body", math_scale: float = 1.04) -> str:
    """Render one line of mixed prose/maths as reportlab mini-markup."""
    out: List[str] = []
    for chunk, is_math in mathfmt.segments(text):
        escaped = (
            chunk.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        )
        if is_math:
            escaped = escaped.replace(" ", "&nbsp;")
            out.append(f'<font name="{SERIF}" size="{(10.5 * math_scale):.2f}">{escaped}</font>')
        else:
            out.append(escaped)
    return "".join(out)


def rich_para(text: str, style: ParagraphStyle, math_scale: float = 1.04) -> Paragraph:
    return Paragraph(rich(text, math_scale=math_scale), style)


# ── figure flowable ────────────────────────────────────────────────────────
_SVG_CACHE: Dict[int, Tuple[bytes, int, int]] = {}


def _svg_width(kind: str, spec: Dict) -> float:
    import pymupdf

    svg = figures.render(kind, spec)
    doc = pymupdf.open(stream=svg.encode(), filetype="svg")
    return doc[0].rect.width


def figure_raster(kind: str, spec: Dict, target_width_mm: float = 168, dpi: int = 220) -> Tuple[bytes, float, float]:
    """Rasterise a figure at 220 dpi for its widest possible placement."""
    import pymupdf

    svg = figures.render(kind, spec)
    doc = pymupdf.open(stream=svg.encode(), filetype="svg")
    page = doc[0]
    rect = page.rect
    zoom = (target_width_mm * mm) * (dpi / 72.0) / rect.width
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
    return pix.tobytes("png"), pix.width, pix.height


#: One SVG design unit is treated as this many PDF points, so a 13-unit label
#: prints at roughly 9.3 pt — readable, never microscopic. Diagrams that are
#: wider than the text column are clamped to it and simply scale down.
UNIT_SCALE = 0.72


class Figure(Flowable):
    """A captioned diagram, drawn at its natural size (capped to the column)."""

    def __init__(self, kind: str, spec: Dict, caption: str = "", max_mm: float = 168):
        super().__init__()
        self.kind = kind
        self.spec = spec
        self.caption = caption
        self.max_mm = max_mm
        data, w, h = figure_raster(kind, spec, max_mm)
        from reportlab.lib.utils import ImageReader

        self._img = ImageReader(io.BytesIO(data))
        self.aspect = h / w
        # natural width in points, from the SVG design units
        self.natural_w = _svg_width(kind, spec) * UNIT_SCALE

    def wrap(self, availWidth, availHeight):
        self.w = min(self.natural_w, self.max_mm * mm, availWidth)
        self.h = self.w * self.aspect + (14 if self.caption else 0)
        return self.w, self.h

    def draw(self):
        self.canv.drawImage(
            self._img, 0, 14 if self.caption else 0, width=self.w,
            height=self.w * self.aspect, mask="auto",
        )
        if self.caption:
            self.canv.setFillColor(MUTED)
            self.canv.setFont(BODY, 8.6)
            self.canv.drawCentredString(self.w / 2, 0, self.caption)


# ── decorative flowables ───────────────────────────────────────────────────
class Rule(Flowable):
    def __init__(self, width_frac=1.0, thickness=0.7, color=RULE, space=4):
        super().__init__()
        self.frac = width_frac
        self.thickness = thickness
        self.color = color
        self.space = space

    def wrap(self, aw, ah):
        self.w = aw * self.frac
        return aw, self.thickness + self.space

    def draw(self):
        self.canv.setStrokeColor(self.color)
        self.canv.setLineWidth(self.thickness)
        self.canv.line(0, self.space, self.w, self.space)


class SectionBanner(Flowable):
    """A full-width tinted band announcing a part (ENGLISH / FRANÇAIS)."""

    def __init__(self, kicker: str, title: str, subtitle: str = ""):
        super().__init__()
        self.kicker = kicker
        self.title = title
        self.subtitle = subtitle

    def wrap(self, aw, ah):
        self.w = aw
        self.h = 62 if self.subtitle else 50
        return aw, self.h

    def draw(self):
        c = self.canv
        c.setFillColor(PALE)
        c.roundRect(0, 0, self.w, self.h, 6, stroke=0, fill=1)
        c.setFillColor(ACCENT)
        c.rect(0, 0, 4.5, self.h, stroke=0, fill=1)
        c.setFillColor(ACCENT)
        c.setFont(BODY_B, 8.4)
        c.drawString(16, self.h - 17, self.kicker.upper())
        c.setFillColor(DEEP)
        c.setFont(BODY_B, 17)
        c.drawString(15, self.h - 38, self.title)
        if self.subtitle:
            c.setFillColor(MUTED)
            c.setFont(BODY, 8.8)
            c.drawString(16, 9, self.subtitle)


class PartDivider(Flowable):
    """A tall divider page-piece that starts a bilingual part."""

    def __init__(self, number: str, title: str, blurb: str):
        super().__init__()
        self.number = number
        self.title = title
        self.blurb = blurb

    def wrap(self, aw, ah):
        self.w = aw
        self.h = ah
        return aw, ah

    def draw(self):
        c = self.canv
        c.setFillColor(CREAM)
        c.rect(0, 0, self.w, self.h, stroke=0, fill=1)
        c.setFillColor(PRIMARY)
        c.rect(0, self.h - 26, self.w, 26, stroke=0, fill=1)
        c.setFillColor(ACCENT)
        c.setFont(BODY_B, 52)
        c.drawString(0, self.h - 150, self.number)
        c.setFillColor(DEEP)
        c.setFont(BODY_B, 24)
        c.drawString(0, self.h - 195, self.title)
        c.setStrokeColor(ACCENT)
        c.setLineWidth(2)
        c.line(0, self.h - 214, 90, self.h - 214)
        c.setFillColor(INK)
        c.setFont(BODY, 11)
        y = self.h - 250
        for line in _wrap(self.blurb, 88):
            c.drawString(0, y, line)
            y -= 16


def _wrap(text: str, width_chars: int) -> List[str]:
    words = text.split()
    lines, cur = [], ""
    for w in words:
        if len(cur) + len(w) + 1 > width_chars:
            lines.append(cur)
            cur = w
        else:
            cur = (cur + " " + w).strip()
    if cur:
        lines.append(cur)
    return lines


# ── document template with footers ─────────────────────────────────────────
@dataclass
class DocMeta:
    class_grade: str
    class_label: str
    title: str
    subtitle: str
    languages: List[str]
    aoc_source: str
    version: str = "1.0"
    prepared: str = "December 2026"
    # language of the document furniture (cover labels, running footer). The
    # default keeps every already-published bank byte-identical.
    chrome: str = "en"


class BankDocTemplate(BaseDocTemplate):
    def __init__(self, filename: str, meta: DocMeta, parts: Sequence[Tuple[str, str]] = ()):
        super().__init__(
            filename,
            pagesize=A4,
            leftMargin=20 * mm, rightMargin=20 * mm,
            topMargin=22 * mm, bottomMargin=20 * mm,
            title=meta.title,
            author="EVALORA",
            subject=meta.subtitle,
            creator="EVALORA Abacus Question Bank Builder",
        )
        self.meta = meta
        self.part_labels = dict(parts)  # page-part key -> label
        self.current_part_label = ""
        self.page_map: Dict[str, int] = {}
        self.page_owner: List[str] = [""]   # page index 1.. -> part key
        self.cover_pages: set[int] = set()

        frame = Frame(self.leftMargin, self.bottomMargin, self.width, self.height, id="body")
        self.addPageTemplates([
            PageTemplate(id="cover", frames=[Frame(0, 0, A4[0], A4[1], id="c")], onPage=self._cover_page),
            PageTemplate(id="body", frames=[frame], onPageEnd=self._body_page),
        ])

    # footers -------------------------------------------------------------
    def _record(self, doc):
        while len(self.page_owner) <= doc.page:
            self.page_owner.append("")
        self.page_owner[doc.page] = getattr(self, "current_part", "")

    def _cover_page(self, canv, doc):
        while len(self.page_owner) <= doc.page:
            self.page_owner.append("cover")
        self.page_owner[doc.page] = "cover"
        canv.saveState()
        canv.setFillColor(PRIMARY)
        canv.rect(0, A4[1] - 18 * mm, A4[0], 18 * mm, stroke=0, fill=1)
        canv.setFillColor(ACCENT)
        canv.rect(0, A4[1] - 18 * mm, A4[0], 2.2 * mm, stroke=0, fill=1)
        canv.setFillColor(colors.white)
        canv.setFont(BODY_B, 10.5)
        canv.drawString(20 * mm, A4[1] - 11.5 * mm, "EVALORA")
        canv.setFont(BODY, 8.6)
        canv.drawRightString(A4[0] - 20 * mm, A4[1] - 11.5 * mm,
                             self.meta.title.replace("\n", " — "))
        canv.setFillColor(RULE)
        canv.rect(20 * mm, 16 * mm, A4[0] - 40 * mm, 0.5, stroke=0, fill=1)
        canv.setFillColor(MUTED)
        canv.setFont(BODY, 8)
        canv.drawString(
            20 * mm, 11 * mm,
            "Abacus Mental Math Competition — Preparation Question Bank"
            if self.meta.chrome == "en" else
            "Compétition de calcul mental Abacus — Banque de questions de préparation")
        canv.drawRightString(A4[0] - 20 * mm, 11 * mm, self.meta.version)
        canv.restoreState()

    def _body_page(self, canv, doc):
        while len(self.page_owner) <= doc.page:
            self.page_owner.append("")
        self.page_owner[doc.page] = getattr(self, "current_part", "")
        canv.saveState()
        canv.setStrokeColor(RULE)
        canv.setLineWidth(0.5)
        canv.line(20 * mm, 15.5 * mm, A4[0] - 20 * mm, 15.5 * mm)
        canv.setFillColor(MUTED)
        canv.setFont(BODY, 7.8)
        left = (self.meta.class_grade if self.meta.class_grade == self.meta.class_label
                else f"{self.meta.class_grade} · {self.meta.class_label}")
        canv.drawString(20 * mm, 10.5 * mm, left)
        key = self.page_owner[doc.page] if doc.page < len(self.page_owner) else ""
        centre = getattr(doc, "footer_by_part", {}).get(key, "")
        if centre and len(getattr(doc, "footer_by_part", {})) > 1:
            canv.drawCentredString(A4[0] / 2, 10.5 * mm, centre)
        canv.drawRightString(A4[0] - 20 * mm, 10.5 * mm,
                             f"{'Page' if self.meta.chrome == 'fr' else 'Page'} {doc.page}")
        canv.restoreState()


# ── block model ────────────────────────────────────────────────────────────
@dataclass
class Block:
    """One addressable unit of the document."""

    kind: str                      # question | key_table | solutions_header | text | figure
    flowables: List[Flowable] = field(default_factory=list)
    anchor: Optional[str] = None   # recorded in the page map
    meta: Dict = field(default_factory=dict)


class Anchor(Flowable):
    """Zero-height marker that records the page on which a section begins."""

    def __init__(self, key: str):
        super().__init__()
        self.key = key

    def wrap(self, aw, ah):
        return 0, 0

    def draw(self):
        doc = self.canv._doctemplate
        doc.page_map.setdefault(self.key, doc.page)


class Bookmark(Flowable):
    """Zero-height marker that writes a PDF outline (bookmark) entry.

    The entry is keyed to the page the marker lands on, so the viewer's
    navigation panel matches the printed contents page exactly.
    """

    def __init__(self, title: str, level: int = 0, key: str = ""):
        super().__init__()
        self.title = title
        self.level = level
        self.key = key

    def wrap(self, aw, ah):
        return 0, 0

    _seq = 0

    def draw(self):
        doc = self.canv._doctemplate
        if self.key:
            doc.page_map.setdefault(self.key, doc.page)
        if not self.key:
            Bookmark._seq += 1
            self.key = f"bm{Bookmark._seq}"
        self.canv.bookmarkPage(self.key)
        self.canv.addOutlineEntry(self.title, self.key, level=self.level, closed=False)


def question_flowables(number: int, it: Dict, st: Dict, show_solution: bool = False,
                       show_answer: bool = False, figure_mm: float = 104,
                       gap_mm: Optional[float] = 6.2,
                       aoc_label: str = "") -> List[Flowable]:
    """One question: number + stem, optional figure, four options, optional key."""
    block: List[Flowable] = []
    head = Table(
        [[Paragraph(f'<font name="{BODY_B}" color="#0a5c36">{number:03d}</font>', st["stem"]),
          Paragraph(rich(it["stem"]), st["stem"])]],
        colWidths=[13 * mm, None],
    )
    head.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
    ]))
    block.append(head)
    fig = it.get("figure")
    if fig:
        kind, spec = fig
        caption = spec.get("caption_text", "") if isinstance(spec, dict) else ""
        holder = Table([[Figure(kind, spec, caption, max_mm=168)]], colWidths=[None])
        holder.setStyle(TableStyle([
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ]))
        block.append(holder)
    rows = []
    for j, opt in enumerate(it["options"]):
        letter = LETTERS[j]
        rows.append([
            Paragraph(f'<font name="{BODY_B}" color="#6b7d72">{letter}</font>', st["option"]),
            Paragraph(rich(opt, math_scale=1.02), st["option"]),
        ])
    grid = Table(rows, colWidths=[16 * mm, None])
    grid.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (1, 0), (1, -1), 1.5 * mm),
        ("LEFTPADDING", (0, 0), (0, -1), 9 * mm),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 1),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
    ]))
    block.append(grid)
    if show_answer:
        block.append(Paragraph(
            f'<font name="{BODY_B}" color="#0a5c36">Answer: {it["answer"]}</font>',
            st["small"]))
    if show_solution and aoc_label:
        block.append(Paragraph(
            f'<font color="#6b7d72" size="8.4">{aoc_label}</font>', st["solution"]))
    if show_solution:
        block.append(Spacer(1, 2.5 * mm))
        block.append(Paragraph(
            f'<font name="{BODY_B}" color="#0a5c36">Answer {it["answer"]}.</font>',
            st["solution"]))
        block.append(rich_para(it["solution"], st["solution"]))
        block.append(Paragraph(
            f'<font color="#6b7d72" size="8.4">Skill assessed — {it["skill"]}</font>',
            st["solution"]))
    if gap_mm:
        block.append(Spacer(1, gap_mm * mm))
    return block


def key_table(items: Sequence[Dict], st: Dict, columns: int = 8,
              key_label: str = "Key", answer_ratio: float = 0.40) -> List[Flowable]:
    """Compact answer key: number → letter, chunked across the width."""
    chunks = [items[i:i + columns] for i in range(0, len(items), columns)]
    rows = []
    header = []
    for c in range(columns):
        header.append(Paragraph(f'<font name="{BODY_B}" color="#0a5c36" size="7.4">Nº</font>', st["small"]))
        header.append(Paragraph(f'<font name="{BODY_B}" color="#0a5c36" size="7.4">{key_label}</font>', st["small"]))
    rows.append(header)
    for chunk in chunks:
        row = []
        for k in range(columns):
            if k < len(chunk):
                it = chunk[k]
                row.append(Paragraph(f'{it["_number"]}', st["small"]))
                row.append(Paragraph(f'<font name="{BODY_B}">{it["answer"]}</font>', st["small"]))
            else:
                row.append("")
                row.append("")
        rows.append(row)
    pair = 170 / columns * mm
    col_widths = []
    for _ in range(columns):
        col_widths += [pair * (1 - answer_ratio), pair * answer_ratio]
    t = Table(rows, colWidths=col_widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.35, RULE),
        ("BACKGROUND", (0, 0), (-1, 0), PALE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("TOPPADDING", (0, 0), (-1, -1), 2.2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2.2),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#fbfaf6")]),
    ]))
    return [t]


# ── cover elements ─────────────────────────────────────────────────────────
COVER_COPY = {
    "en": {
        "kicker": "EVALORA · COMPETITION PROGRAMME",
        "class": "Class", "document": "Document",
        "contents": "Contents", "scope": "Scope", "version": "Version",
        "counts": "{n} questions · answer key · fully worked solutions",
        "aoc_count": "{n} Areas of Concentration, exactly as approved",
        "aocs_heading": "Areas of Concentration covered",
    },
    "fr": {
        "kicker": "EVALORA · PROGRAMME DE COMPÉTITION",
        "class": "Classe", "document": "Document",
        "contents": "Contenu", "scope": "Périmètre", "version": "Version",
        "counts": "{n} questions · corrigé · solutions entièrement rédigées",
        "aoc_count": "{n} domaines de concentration, exactement tels qu’approuvés",
        "aocs_heading": "Domaines de concentration couverts",
    },
}


def cover_block(meta: DocMeta, st: Dict, language_note: str, counts: Dict[str, int],
                aocs: Sequence[str], part_note: str = "",
                chrome: str = "en") -> List[Flowable]:
    out: List[Flowable] = []
    many_aocs = len(aocs) > 6
    cp = COVER_COPY[chrome]
    out.append(Spacer(1, 18 * mm))
    out.append(Paragraph(cp["kicker"], st["cover_kicker"]))
    out.append(Spacer(1, 4 * mm))
    out.append(Paragraph(meta.title.replace("\n", "<br/>"), st["cover_title"]))
    out.append(Spacer(1, 3.5 * mm))
    out.append(Paragraph(meta.subtitle, st["cover_sub"]))
    out.append(Spacer(1, 5 * mm))
    out.append(Rule(1.0, 1.4, ACCENT, 2))
    out.append(Spacer(1, 7 * mm))
    n_items = len(counts.get("items", [])) if "items" in counts else sum(counts.values())
    facts = [
        [cp["class"], (meta.class_grade if meta.class_grade == meta.class_label
                       else f"{meta.class_grade} — {meta.class_label}")],
        [cp["document"], language_note],
        [cp["contents"], cp["counts"].format(n=n_items)],
        [cp["scope"], cp["aoc_count"].format(n=len(aocs))],
        [cp["version"], f"{meta.version} · {meta.prepared}"],
    ]
    rows = [[Paragraph(f'<font name="{BODY_B}" color="#6b7d72">{k}</font>', st["cover_meta"]),
             Paragraph(rich(str(v)), st["cover_sub"])] for k, v in facts]
    t = Table(rows, colWidths=[38 * mm, 130 * mm])
    t.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LINEBELOW", (0, 0), (-1, -2), 0.35, RULE),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ]))
    out.append(t)
    if part_note:
        out.append(Spacer(1, 6 * mm))
        out.append(Paragraph(part_note, st["small"]))
    out.append(Spacer(1, 7 * mm))
    out.append(Paragraph(
        f'<font name="DV-Sans-Bold" color="#0a5c36">{cp["aocs_heading"]}</font>', st["body"]))
    out.append(Spacer(1, 2 * mm))
    if many_aocs:
        half = (len(aocs) + 1) // 2
        left, right = aocs[:half], aocs[half:]
        aoc_rows = []
        for i in range(half):
            row = [Paragraph(f'<font color="#0a5c36">{i + 1}.</font>', st["small"]),
                   Paragraph(rich(left[i]), st["small"])]
            if i < len(right):
                row += [Paragraph(f'<font color="#0a5c36">{half + i + 1}.</font>', st["small"]),
                        Paragraph(rich(right[i]), st["small"])]
            else:
                row += ["", ""]
            aoc_rows.append(row)
        at = Table(aoc_rows, colWidths=[10 * mm, 74 * mm, 10 * mm, 74 * mm])
        at.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("LEFTPADDING", (2, 0), (2, -1), 3),
            ("RIGHTPADDING", (0, 0), (-1, -1), 1),
        ]))
        out.append(at)
        return out
    aoc_rows = [[Paragraph(f'<font color="#0a5c36">{i + 1}.</font>',
                           st["small"]), Paragraph(rich(a), st["small"])] for i, a in enumerate(aocs)]
    at = Table(aoc_rows, colWidths=[8 * mm, 160 * mm])
    at.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING", (0, 0), (-1, -1), 1.6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.6),
    ]))
    out.append(at)
    return out
