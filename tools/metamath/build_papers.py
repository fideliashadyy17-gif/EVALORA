#!/usr/bin/env python3
"""Build the MetaMath competition papers.

    python3 build_papers.py            # every eligible grade, every stage
    python3 build_papers.py --grade 2  # one grade

The build writes only into METAMATH_COMPETITION/. It never touches the
application database, the question bank or any EVALORA record.
"""
from __future__ import annotations

import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from engine import style as S  # noqa: E402
from engine.compose import PaperComposer  # noqa: E402
from engine.page import Document, PaperMeta  # noqa: E402
from content import registry  # noqa: E402

OUT_ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "METAMATH_COMPETITION"))

STAGE_FILE = {
    "elim": "Elimination_Competition",
    "qf": "Quarter-Final_Competition",
    "semi": "Semi-Final_Live-Quiz",
    "final": "Final_Live-Quiz",
}


def slug(grade: str) -> str:
    return grade.replace(" ", "")


def build_student_paper(grade: str, grade_label: str, stage: str, questions, out_dir: str) -> str:
    from content.common import STAGE_CODE, STAGE_MINUTES, STAGE_SUBTITLE, STAGE_TITLE

    title_en, title_fr = STAGE_SUBTITLE[stage]
    live = stage in ("semi", "final")
    code = f"MM-{slug(grade).replace('Grade','G')}-{STAGE_CODE[stage]}"
    meta = PaperMeta(
        grade=grade,
        grade_label=grade_label,
        stage=STAGE_TITLE[stage],
        stage_label=title_en,
        stage_label_fr=title_fr,
        language="English & Fran\u00e7ais",
        count=len(questions),
        minutes=STAGE_MINUTES[stage],
        paper_code=code,
        is_live=live,
    )
    os.makedirs(out_dir, exist_ok=True)
    fname = f"{grade}_{STAGE_FILE[stage]}.pdf"
    path = os.path.join(out_dir, fname)
    doc = Document(path, meta)
    doc.cover()
    composer = PaperComposer(doc, live=live)

    if stage == "elim":
        composer.add_section_heading(
            "Section A  \u00b7  Questions 1 \u2013 15",
            "Multiple choice  \u00b7  four options, exactly one correct",
            "Each question is printed in the language of the mathematics discipline it is drawn from.",
        )
    elif stage == "qf":
        composer.add_section_heading(
            "Section A  \u00b7  Questions 1 \u2013 15",
            "Multiple choice  \u00b7  four options, exactly one correct",
            "This paper assumes everything in the Elimination round and asks for a further step of reasoning.",
        )
    elif stage == "semi":
        composer.add_section_heading(
            "Live round  \u00b7  Questions 1 \u2013 15",
            "Projected on screen  \u00b7  answered in real time",
            "The host reads each question once. The clock starts when the reading ends.",
        )
    else:
        composer.add_section_heading(
            "Grand final  \u00b7  Questions 1 \u2013 20",
            "Projected on screen  \u00b7  answered in real time",
            "Questions 1\u201310 are open. Questions 11\u201320 carry the full difficulty of the competition.",
        )

    for q in questions:
        composer.add_question(q)

    # The answer grid closes every written paper; a live quiz is answered
    # verbally and needs none.
    if stage in ("elim", "qf"):
        from engine.compose import AnswerGrid

        composer.add_section_heading(
            "Answer grid",
            "Write the letter of the option you choose in each numbered box",
        )
        AnswerGrid(len(questions)).draw(composer)

    doc.finish()
    return path


def build_answer_key(paper, out_dir: str) -> str:
    from engine.key import build_key

    return build_key(paper.grade, paper.grade_label, paper.stages, out_dir)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--grade", action="append", default=None)
    ap.add_argument("--stage", action="append", default=None)
    args = ap.parse_args()

    grades = registry.eligible_grades()
    if args.grade:
        wanted = {f"Grade {g}" if g.isdigit() else g for g in args.grade}
        grades = [g for g in grades if g.grade in wanted]

    built = []
    for paper in grades:
        out_dir = os.path.join(OUT_ROOT, paper.folder)
        for stage in ("elim", "qf", "semi", "final"):
            if args.stage and stage not in args.stage:
                continue
            qs = paper.stages[stage]
            path = build_student_paper(paper.grade, paper.grade_label, stage, qs, out_dir)
            built.append(path)
            print(f"  {os.path.relpath(path, OUT_ROOT)}  ({len(qs)} questions)")
        key = build_answer_key(paper, out_dir)
        built.append(key)
        print(f"  {os.path.relpath(key, OUT_ROOT)}  ({sum(len(v) for v in paper.stages.values())} answers)")
    print(f"\n{len(built)} papers built")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
