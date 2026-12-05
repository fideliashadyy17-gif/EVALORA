"""Build the AOC coverage report \u2014 Step 1 of the brief.

Every status in the report is read from AOC_AUDIT/aoc_snapshot.json, taken from
the production database on 2026-12-05. Every grade in the round is listed,
including the ones that did not qualify, so no grade is silently omitted.

Output: METAMATH_COMPETITION/AOC_AUDIT_REPORT/AOC_Coverage_Report.pdf
"""
from __future__ import annotations

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)

from reportlab.pdfgen.canvas import Canvas

from engine import style as S
from engine.blocks import Paragraph, Frame
from engine.inline import draw_text, measure
from engine.page import Document, PaperMeta
from content.registry import load_audit, GRADE_LABELS
from content.topic_map import TOPIC_MAP

OUT_DIR = os.path.join(ROOT, "METAMATH_COMPETITION", "AOC_AUDIT_REPORT")
OUT = os.path.join(OUT_DIR, "AOC_Coverage_Report.pdf")

STATUS_WORD = {
    "approved": "Approved",
    "submitted": "Submitted, not approved",
    "draft": "Draft only",
    "rejected": "Rejected",
    "none": "Not submitted",
}
SHADE = S.EVERGREEN_50


def wrap(c: Canvas, text: str, size: float, x: float, y: float, width: float,
         color=S.INK, bold: bool = False, italic: bool = False,
         leading: float | None = None) -> float:
    p = Paragraph(text, size=size, leading=leading or size * 1.45, color=color,
                  bold=bold, italic=italic)
    p.wrap(width)
    return p.draw(c, x, y)


def cell(c: Canvas, text: str, size: float, x: float, y: float, color=S.INK,
         bold: bool = False, italic: bool = False, width: float = 400.0) -> None:
    p = Paragraph(text, size=size, leading=size * 1.38, color=color,
                  bold=bold, italic=italic)
    p.wrap(width)
    p.draw(c, x, y)


def heading(doc, c: Canvas, frame, text: str) -> float:
    """Draw a section heading with the paper's evergreen rule, return new y."""
    y = frame.y
    c.setFillColor(S.EVERGREEN_800)
    c.rect(frame.x, y - 2, 3.0, 20, fill=1, stroke=0)
    draw_text(c, text, 11.8, frame.x + 10, y + 2, S.EVERGREEN_900, bold=True)
    c.setStrokeColor(S.RULE)
    c.setLineWidth(0.7)
    c.line(frame.x, y - 12, frame.x + frame.width, y - 12)
    frame.y = y - 34
    return frame.y


def heights(text: str, size: float, width: float, leading: float | None = None) -> float:
    p = Paragraph(text, size=size, leading=leading or size * 1.45)
    _, h = p.wrap(width)
    return h


def main() -> int:
    os.makedirs(OUT_DIR, exist_ok=True)
    audit = load_audit()
    src = audit["source"]
    meta = PaperMeta(
        grade="All grades",
        grade_label="Kindergarten to Grade 12",
        stage="AOC Audit",
        stage_label="Coverage and eligibility of teacher submissions",
        stage_label_fr="Couverture et \u00e9ligibilit\u00e9 des soumissions",
        language="English",
        count=len(audit["grades"]),
        minutes=0,
        paper_code="MM-AOC-AUDIT",
    )
    doc = Document(OUT, meta)
    doc.cover()
    frame = doc.begin_body("\u00b7 Summary")
    c = doc.c

    # ------------------------------------------------------------- summary
    y = frame.y
    c.setFillColor(S.EVERGREEN_800)
    c.rect(frame.x, y - 2, 3.0, 20, fill=1, stroke=0)
    draw_text(c, "What the round actually contained", 11.8, frame.x + 10, y + 2,
              S.EVERGREEN_900, bold=True)
    y -= 34

    n_elig = sum(1 for r in audit["grades"] if r.get("eligible"))
    n_grades = len(audit["grades"])
    rows = [
        ("Round", src["round_title"]),
        ("Academic year", src["academic_year"]),
        ("Round status at audit", src["round_status"]),
        ("Teachers invited", str(audit["invites_total"])),
        ("Submissions received", str(audit["submissions_total"])),
        ("Topics recorded", str(audit["topics_total"])),
        ("Grades in the round", str(n_grades)),
        ("Grades eligible", "%d  \u2014  %s" % (
            n_elig, ", ".join(r["grade"] for r in audit["grades"] if r.get("eligible")))),
        ("Grades not eligible", str(n_grades - n_elig)),
        ("Snapshot taken", src["queried_at_utc"] + " UTC"),
        ("Source", "EVALORA production database, project %s" % src["supabase_project_ref"]),
    ]
    for label, value in rows:
        cell(c, label.upper(), 7.0, frame.x, y, S.INK_FAINT, width=110)
        cell(c, value, 9.0, frame.x + 118, y, S.INK, bold=True, width=frame.width - 118)
        y -= 14.5
    y -= 8

    y = wrap(c,
             "The rule applied throughout is deliberately strict: a grade earns papers only when "
             "the English and the French mathematics AOC are BOTH approved. One approved "
             "submission is not enough. A grade with a single discipline is reported here as "
             "INCOMPLETE and no paper was written for it. That is why the round yields papers for "
             "%d grades and not for the rest." % n_elig,
             9.2, frame.x, y, frame.width, S.INK, leading=13.6) - 22

    # -------------------------------------------------- eligibility by grade
    frame.y = y
    y = heading(doc, c, frame, "Eligibility by grade")
    y = wrap(c,
             "Every grade in the round, in school order. The two middle columns give the status "
             "recorded in the database for each mathematics discipline, and the number of topics "
             "that submission carried.",
             8.6, frame.x, y, frame.width, S.INK_SOFT, leading=12) - 8

    colx = [frame.x + 4, frame.x + 66, frame.x + 158, frame.x + 250, frame.x + 372]
    c.setFillColor(S.EVERGREEN_900)
    c.rect(frame.x, y - 15.5, frame.width, 19, fill=1, stroke=0)
    for label, cx in zip(("GRADE", "ENGLISH AOC", "FRENCH AOC", "VERDICT", "PAPERS"), colx):
        cell(c, label, 6.8, cx, y - 11, S.PAPER, bold=True)
    y -= 24

    for i, row in enumerate(audit["grades"]):
        if i % 2 == 0:
            c.setFillColor(SHADE)
            c.rect(frame.x, y - 15, frame.width, 20, fill=1, stroke=0)
        cell(c, row["grade"], 8.8, colx[0], y, S.INK, bold=True)
        for j, key in enumerate(("english", "french")):
            aoc = row[key]
            word = STATUS_WORD.get(aoc["status"], aoc["status"])
            n = len(aoc.get("topics") or [])
            ok = n > 0
            cell(c, "%s \u00b7 %d topic%s" % (word, n, "" if n == 1 else "s"),
                 8.0, colx[1 + j], y,
                 S.EVERGREEN_700 if ok else S.GOLD_700, bold=ok)
        if row.get("eligible"):
            cell(c, "ELIGIBLE", 8.2, colx[3], y, S.EVERGREEN_700, bold=True)
            cell(c, "5 PDFs", 8.2, colx[4], y, S.EVERGREEN_700, bold=True)
        else:
            cell(c, "INCOMPLETE", 8.0, colx[3], y, S.GOLD_700, bold=True)
            cell(c, "none", 8.2, colx[4], y, S.INK_FAINT)
        y -= 20
        frame.y = y
        if y < frame.y_bottom + 190:
            frame = doc.body_page("\u00b7 Eligibility by grade")
            y = frame.y

    frame.y = y
    y -= 14
    y = wrap(c,
             "An INCOMPLETE grade is not a judgement on the teacher who did submit. It records only "
             "that the round cannot be run fairly for that class without both disciplines: a paper "
             "built on one language would leave half the class's own syllabus untested, and the brief "
             "forbids importing topics from outside the AOCs.",
             8.6, frame.x, y, frame.width, S.INK_SOFT, leading=12.4) - 6

    # -------------------------------------------------- why grades fell out
    frame = doc.body_page("\u00b7 Why grades did not qualify")
    y = frame.y
    c.setFillColor(S.EVERGREEN_800)
    c.rect(frame.x, y - 2, 3.0, 20, fill=1, stroke=0)
    n_out = sum(1 for r in audit["grades"] if not r.get("eligible"))
    draw_text(c, "Why the other %d grades did not qualify" % n_out, 11.8, frame.x + 10, y + 2,
              S.EVERGREEN_900, bold=True)
    y -= 32
    y = wrap(c,
             "The reason is recorded for each grade below, using the database's own wording for the "
             "missing discipline. Nothing here was inferred.",
             8.6, frame.x, y, frame.width, S.INK_SOFT, leading=12) - 10

    for row in audit["grades"]:
        if row.get("eligible"):
            continue
        reason = row.get("reason") or "Not eligible."
        h = max(heights(reason, 8.4, frame.width - 96), 14)
        if y - h < frame.y_bottom + 30:
            frame = doc.body_page("\u00b7 Why grades did not qualify")
            y = frame.y
        c.setFillColor(S.GOLD_700)
        c.rect(frame.x, y - 9, 2.2, 11, fill=1, stroke=0)
        cell(c, row["grade"], 8.8, frame.x + 8, y, S.INK, bold=True, width=70)
        y = wrap(c, reason, 8.4, frame.x + 96, y, frame.width - 96, S.INK_SOFT, leading=11.8) - 7
        frame.y = y

    # --------------------------------------------- submitted topics mapping
    frame = doc.body_page("\u00b7 Topics and where they are examined")
    y = frame.y
    c.setFillColor(S.EVERGREEN_800)
    c.rect(frame.x, y - 2, 3.0, 20, fill=1, stroke=0)
    draw_text(c, "Submitted topics, and where each one is examined", 11.8, frame.x + 10, y + 2,
              S.EVERGREEN_900, bold=True)
    y -= 30
    y = wrap(c,
             "Each line is a topic a teacher actually submitted. The right-hand column names the "
             "question topics written for it, so every question in a class's papers can be traced "
             "back to that class's own submission.",
             8.6, frame.x, y, frame.width, S.INK_SOFT, leading=12) - 10

    for row in audit["grades"]:
        if not row.get("eligible"):
            continue
        c.setFillColor(S.EVERGREEN_900)
        c.rect(frame.x, y - 11, frame.width, 15, fill=1, stroke=0)
        # the label already starts with the grade, so print it alone
        draw_text(c, GRADE_LABELS.get(row["grade"], row["grade"]),
                  8.8, frame.x + 6, y - 7.5, S.PAPER, bold=True)
        y -= 20
        for side, key in (("English", "english"), ("Fran\u00e7ais", "french")):
            aoc = row[key]
            cell(c, side + "  \u00b7  " + (aoc.get("teacher") or "\u2014"),
                 7.8, frame.x + 6, y, S.INK_FAINT, italic=True)
            y -= 11.5
            for t in aoc.get("topics", []):
                src_key = ("EN" if key == "english" else "FR", t["position"])
                used = sorted(qt for qt, s in TOPIC_MAP.get(row["grade"], {}).items() if s == src_key)
                if y < frame.y_bottom + 60:
                    frame = doc.body_page("\u00b7 Topics and where they are examined")
                    y = frame.y
                cell(c, "%d." % t["position"], 7.6, frame.x + 12, y, S.INK_FAINT)
                th = wrap(c, t["title"], 7.9, frame.x + 28, y, 196, S.INK, leading=10.1)
                cell(c, "; ".join(used) if used else "\u2014", 7.4, frame.x + 240, y,
                     S.EVERGREEN_700, width=frame.width - 240)
                y = min(th, y - 9.5) - 3.5
        frame.y = y
        y -= 6

    doc.finish()
    print("wrote", OUT)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
