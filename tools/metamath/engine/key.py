"""The confidential answer key: one PDF per grade covering all four stages.

WHAT THE KEY PUBLISHES FOR EVERY QUESTION
-----------------------------------------
    number  ·  answer letter and value  ·  difficulty  ·  source discipline
    source AOC topic and subtopic  ·  suggested response time
    the full worked solution
    the design note explaining what each distractor is testing

WHY THE QUESTION IS RESTATED
----------------------------
A key is read away from the paper it belongs to. Restating the stem in full
means a marker can check an answer without holding the two documents side by
side, and it makes the key independently auditable: someone with only this file
can re-solve every question from scratch.

SAFEGUARDS
----------
The cover is dark, carries a red confidentiality plate, and every page runs the
"CONFIDENTIAL — ANSWER KEY" head. Nothing in this file is designed to be
mistakable for a student paper.
"""
from __future__ import annotations

import os
from typing import List, Sequence

from . import style as S
from .blocks import Frame, Paragraph, Rule, Spacer
from .figures import Figure
from .inline import draw_text, measure
from .page import Document, PaperMeta

STAGE_ORDER = ("elim", "qf", "semi", "final")
from content.common import STAGE_MINUTES, WRITTEN_STAGES  # single source of truth
STAGE_CODE = {"elim": "ELM", "qf": "QTF", "semi": "SMF", "final": "FIN"}


class KeyComposer:
    def __init__(self, doc: Document):
        self.doc = doc
        self.frame: Frame | None = None
        self.section = "Answer key"

    def _new(self, section: str = "") -> None:
        if section:
            self.section = section
        if self.doc.page == 0:
            self.frame = self.doc.begin_body(self.section)
        else:
            self.frame = self.doc.body_page(self.section)

    def _ensure(self, height: float) -> None:
        if self.frame is None:
            self._new()
        if not self.frame.fits(height):
            self._new()

    # ── stage divider ────────────────────────────────────────────────────
    def stage_header(self, title: str, subtitle: str, count: int, minutes: int) -> None:
        self._ensure(96)
        c = self.doc.c
        f = self.frame
        y = f.y
        c.setFillColor(S.EVERGREEN_900)
        c.rect(f.x, y - 34, f.width, 40, fill=1, stroke=0)
        c.setFillColor(S.GOLD_500)
        c.rect(f.x, y - 34, 3.4, 40, fill=1, stroke=0)
        draw_text(c, title.upper(), 13.0, f.x + 14, y - 10, S.PAPER, bold=True)
        draw_text(c, subtitle, 8.8, f.x + 14, y - 25, S.EVERGREEN_200, italic=True)
        if minutes:
            meta = f"{count} questions  \u00b7  {minutes} minutes  \u00b7  confidential"
        else:
            meta = f"{count} questions  \u00b7  live  \u00b7  confidential"
        draw_text(c, meta, 8.4, f.x + f.width - measure(meta, 8.4) - 14, y - 10, S.GOLD_200)
        f.y = y - 50

    # ── one question ─────────────────────────────────────────────────────
    def question(self, q, stage: str) -> None:
        c = self.doc.c
        if self.frame is None:
            self._new()
        cw = self.frame.width - 46

        stem_p = Paragraph(q.stem.replace("\n", "  "), size=10.0, leading=14.6, color=S.INK)
        stem_p.wrap(cw)
        sol_p = Paragraph(q.solution, size=9.4, leading=14.0, color=S.INK_SOFT)
        sol_p.wrap(cw - 8)
        src_p = Paragraph(
            f"Source  \u00b7  {q.topic}  \u2014  {q.subtopic}",
            size=7.6, leading=11.0, color=S.EVERGREEN_700,
        )
        src_p.wrap(cw)
        design_p = None
        if q.rationale:
            design_p = Paragraph(q.rationale, size=8.4, leading=12.2, color=S.INK_FAINT, italic=True)
            design_p.wrap(cw - 8)
        fig_h = 0.0
        if q.figure is not None:
            _, nat_h = q.figure.natural
            fig_h = min(nat_h, 185) + (S.SMALL_SIZE * 1.7 if q.figure.caption else 0) + 8

        total = (30 + stem_p.height + src_p.height + 34 + sol_p.height
                 + (design_p.height + 4 if design_p else 0) + fig_h + 26)
        # Reserve the whole entry when it fits on a fresh page; otherwise start
        # it on a new page and let it run. The previous rule reserved only the
        # head plus 40 pt, so a long solution kept drawing past the page edge.
        frame_h = self.frame.y - self.frame.y_bottom
        if not self.frame.fits(total):
            # It does not fit here. Start a fresh page, whether or not the entry
            # would fit a whole page: a split entry is what put text past the
            # page edge before.
            self._new()
            c = self.doc.c
        _ = frame_h  # kept for the comment above; the fresh page handles both cases
        f = self.frame
        y = f.y

        # ── head line: number, discipline, difficulty, time ──────────────
        c.setFillColor(S.EVERGREEN_800)
        c.rect(f.x, y - 20, 26, 22, fill=1, stroke=0)
        draw_text(c, str(q.n), 11.0, f.x + 6, y - 15, S.PAPER, bold=True)
        right = f"{q.discipline}   \u00b7   {q.difficulty}   \u00b7   {q.seconds} seconds"
        draw_text(c, right, 7.4, f.x + f.width - measure(right, 7.4), y - 13, S.INK_FAINT)
        f.y = y - 26

        # ── stem ─────────────────────────────────────────────────────────
        cx = f.x + 34
        f.y = stem_p.draw(c, cx, f.y)

        if q.figure is not None:
            fig = q.figure
            nat_w, nat_h = fig.natural
            draw_w = min(cw - 10, nat_w)
            fig.render(c, cx + (cw - draw_w) / 2, f.y - 4, draw_w, min(nat_h, 185))
            f.y -= fig_h

        f.y = src_p.draw(c, cx + 2, f.y - 2) - 6

        # ── answer band ──────────────────────────────────────────────────
        band_h = 22
        c.setFillColor(S.EVERGREEN_50)
        c.rect(cx, f.y - band_h + 6, f.width - 34, band_h, fill=1, stroke=0)
        c.setFillColor(S.GOLD_500)
        c.rect(cx, f.y - band_h + 6, 2.6, band_h, fill=1, stroke=0)
        draw_text(c, "ANSWER", 6.6, cx + 10, f.y - 8, S.INK_FAINT, bold=False)
        draw_text(c, f"{q.answer}", 12.0, cx + 52, f.y - 9, S.EVERGREEN_900, bold=True)
        draw_text(c, f"=  {q.answer_text}", 10.0, cx + 68, f.y - 9, S.EVERGREEN_900, bold=True)
        f.y -= band_h + 12

        # ── solution ─────────────────────────────────────────────────────
        c.setStrokeColor(S.GOLD_400)
        c.setLineWidth(1.5)
        c.line(cx, f.y + 9, cx, f.y - sol_p.height + 4)
        f.y = sol_p.draw(c, cx + 9, f.y)

        if design_p is not None:
            f.y = design_p.draw(c, cx + 9, f.y - 3)

        c.setStrokeColor(S.RULE_FAINT)
        c.setLineWidth(0.5)
        c.line(f.x, f.y - 9, f.x + f.width, f.y - 9)
        f.y -= 20


def build_key(grade: str, grade_label: str, stages: dict, out_dir: str) -> str:
    code = f"MM-{grade.replace('Grade ', 'G').replace(' ', '')}-KEY"
    meta = PaperMeta(
        grade=grade,
        grade_label=grade_label,
        stage="Answer Key",
        stage_label="Confidential answer key \u00b7 all four stages",
        stage_label_fr="Corrig\u00e9 confidentiel \u00b7 les quatre tours",
        language="English & Fran\u00e7ais",
        count=sum(len(v) for v in stages.values()),
        minutes=sum(STAGE_MINUTES[s] for s in stages),  # live rounds contribute 0
        paper_code=code,
        is_live=False,
        confidential=True,
    )
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, f"{grade}_Competition_Confidential_Answer-Key.pdf")
    doc = Document(path, meta)
    doc.cover()
    comp = KeyComposer(doc)
    comp._new("Contents")

    # contents
    from content.common import STAGES, STAGE_TITLE

    comp._ensure(150)
    f = comp.frame
    c = doc.c
    y = f.y
    draw_text(c, "Contents", 12.6, f.x, y, S.EVERGREEN_900, bold=True)
    y -= 22
    # Counts come from the data, never from a literal: a fixed "15" survived
    # the extension to twenty questions and mis-described every key.
    rows = [
        ("Elimination", f"{len(stages['elim'])} multiple-choice",
         f"{STAGE_MINUTES['elim']} min  \u00b7  written"),
        ("Quarter-Final", f"{len(stages['qf'])} multiple-choice",
         f"{STAGE_MINUTES['qf']} min  \u00b7  written"),
        ("Semi-Final", f"{len(stages['semi'])} live-quiz questions",
         "live  \u00b7  per-question time"),
        ("Final", f"{len(stages['final'])} live-quiz questions",
         "live  \u00b7  per-question time"),
    ]
    for name, count, mins in rows:
        draw_text(c, name, 9.6, f.x, y, S.INK)
        draw_text(c, count, 9.6, f.x + 150, y, S.INK_SOFT)
        draw_text(c, mins, 9.6, f.x + 320, y, S.INK_SOFT)
        y -= 15
    y -= 10
    note = Paragraph(
        "Every question below was solved independently in the build that produced this key, "
        "and the answer recorded here is the value that build computed \u2014 not the letter that "
        "was written next to the option at authoring time. Where a question has a numerical "
        "answer, the recomputation is listed with the solution.",
        size=8.6, leading=13.0, color=S.INK_SOFT,
    )
    note.wrap(f.width)
    y = note.draw(c, f.x, y)
    f.y = y - 30

    # ── at-a-glance answer table ─────────────────────────────────────────
    from content.common import STAGE_TITLE

    for stage in STAGE_ORDER:
        qs = stages[stage]
        if not qs:
            continue
        comp._ensure(64)
        f = comp.frame
        c = doc.c
        y = f.y
        draw_text(c, f"{STAGE_TITLE[stage]} \u2014 answers at a glance", 9.0, f.x, y, S.EVERGREEN_800, bold=True)
        y -= 8
        c.setStrokeColor(S.RULE)
        c.setLineWidth(0.5)
        c.line(f.x, y, f.x + f.width, y)
        y -= 13
        per_row = 10
        for i in range(0, len(qs), per_row):
            chunk = qs[i:i + per_row]
            cell = f.width / per_row
            for j, qq in enumerate(chunk):
                bx = f.x + j * cell
                draw_text(c, str(qq.n), 7.0, bx, y, S.INK_FAINT)
                draw_text(c, qq.answer, 9.4, bx + 12, y, S.EVERGREEN_900, bold=True)
            y -= 15
        f.y = y - 10

    for stage in STAGE_ORDER:
        qs = stages[stage]
        if not qs:
            continue
        title = f"{STAGE_TITLE[stage]} round"
        comp._new(title)
        comp.stage_header(
            f"{STAGE_TITLE[stage]}",
            "Every question restated, answered, solved and traced to its submitted area of concentration",
            len(qs),
            STAGE_MINUTES[stage],
        )
        for q in qs:
            comp.question(q, stage)

    doc.finish()
    return path
