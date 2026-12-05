#!/usr/bin/env python3
"""Turn the approved corpus into what the platform stores.

Phase 1 produced the papers. Phase 2 has to put the same 320 questions into
EVALORA's Question Bank and build four stages per grade, and the one thing that
must not happen is the platform receiving a *second, hand-typed* copy of a
question. So this exporter reads the same Python content modules the PDFs are
built from and emits:

    ABACUS_MENTAL_MATH_COMPETITION/PLATFORM_IMPORT/manifest.json
        every question, option, key, solution, figure, AOC trace and figure
        image path, in a shape the SQL builder can consume;

    ABACUS_MENTAL_MATH_COMPETITION/PLATFORM_IMPORT/figures/*.png
        one image per question, rendered from the very same figure object the
        approved PDF draws. Rendering the figure rather than cropping the page
        means the import cannot pick up a neighbouring question's text, and
        the image is the figure the committee already approved.

The manifest also carries a fingerprint per question (sha256 over the parts a
candidate would recognise). The builder compares it against the fingerprint of
any row that already exists, which is what makes a second run a no-op instead
of a duplicate.

    python3 tools/metamath/export_for_platform.py
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from reportlab.pdfgen.canvas import Canvas  # noqa: E402
import pymupdf  # noqa: E402

from content import grade2, grade3, grade7, grade10, registry, topic_map  # noqa: E402
from content.common import (  # noqa: E402
    DISCIPLINES,
    STAGE_MINUTES,
    STAGE_TITLE,
    WRITTEN_STAGES,
)

ROOT = HERE.parent.parent
OUT = ROOT / "ABACUS_MENTAL_MATH_COMPETITION" / "PLATFORM_IMPORT"
FIGURES = OUT / "figures"

MODULES = {
    "Grade 2": grade2,
    "Grade 3": grade3,
    "Grade 7": grade7,
    "Grade 10": grade10,
}

# Which subject a discipline is mapped to in the organization's own subject
# list. Both are Mathematics; the language is what distinguishes them, and the
# platform records it as the examination's language and the question's tag.
SUBJECT = {"EN": "Mathematics", "FR": "Mathématiques"}

# The platform's own difficulty vocabulary, and the competition tier that
# `questions.difficulty` gained for exactly this purpose.
DIFFICULTY = {
    "Accessible": "easy",
    "Intermediate": "medium",
    "Advanced": "hard",
    "Olympiad-style": "competition",
}

# The platform's stage keys are its own. `quarter_final` does not exist in the
# original CHECK constraint, which is why the migration widens it explicitly.
CLASS_IDS = {
    "Grade 2": "0a400000-0000-4000-8000-000000000102",   # CP
    "Grade 3": "0a400000-0000-4000-8000-000000000103",   # CE1
    "Grade 7": "0a400000-0000-4000-8000-000000000107",   # GRADE 7 - MYP 2
    "Grade 10": "0a400000-0000-4000-8000-000000000110",  # GRADE 10 - MYP 5
}

STAGE_KEY = {"elim": "elimination", "qf": "quarter_final", "semi": "semi_final", "final": "final"}

# Live stages are timed per question on the large screen, so the second a
# question was authored with is the timer the host uses.
LIVE_STAGES = ("semi", "final")


def sha(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def fingerprint(q) -> str:
    """What a duplicate would repeat: the stem, its options and its key.

    Deliberately not the whole row: a corrected solution or a reworded
    rationale must be allowed to update an existing question, while a second
    copy of the same item is refused.
    """
    return sha("\u0000".join([q.stem.strip(), *[o.strip() for o in q.options], q.answer]))


def figure_png(q, target: Path) -> None:
    """Render one figure, alone, on its own blank page, then rasterise it.

    The caption is NOT drawn into the image. It travels separately as
    `figure_caption` in the manifest and is typeset once by the interface, so
    the candidate reads each caption exactly one time and a caption can never
    go stale inside a bitmap. (Drawing it here as well printed it twice on
    every question with a captioned figure.)
    """
    fig = q.figure
    if fig is None:
        raise SystemExit(f"{q.grade if hasattr(q, 'grade') else ''} Q{q.n} has no figure")
    width, height = fig.natural
    pad = 10.0
    page_w = width + 2 * pad
    page_h = height + 2 * pad
    tmp = target.with_suffix(".pdf")
    canvas = Canvas(str(tmp), pagesize=(page_w, page_h))
    fig.render(canvas, pad, page_h - pad, width, height, caption=False)
    canvas.showPage()
    canvas.save()
    doc = pymupdf.open(tmp)
    pix = doc[0].get_pixmap(dpi=200)
    pix.save(str(target))
    doc.close()
    tmp.unlink()


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    FIGURES.mkdir(parents=True, exist_ok=True)

    audit = registry.load_audit()
    grades_out = []

    for grade, module in MODULES.items():
        record = next(g for g in audit["grades"] if g["grade"] == grade)
        mapping = topic_map.TOPIC_MAP[grade]
        papers = module.build()

        aoc = {}
        for side, key in (("EN", "english"), ("FR", "french")):
            submission = record[key]
            if submission["status"] != "approved":
                raise SystemExit(f"{grade} {side}: submission is {submission['status']}, not approved")
            aoc[side] = {
                "submission_id": submission["submission_id"],
                "teacher": submission["teacher"],
                "approved_at": submission["approved_at"],
                "revision": submission.get("revision"),
                "topics": submission["topics"],
            }

        stages = []
        for stage_key in ("elim", "qf", "semi", "final"):
            questions = papers[stage_key]
            items = []
            for q in questions:
                figure_name = f"{grade.replace(' ', '_')}_{stage_key}_q{q.n:02d}.png"
                target = FIGURES / figure_name
                figure_png(q, target)
                topic = q.topic
                source_topic = mapping.get(topic)
                if source_topic is None:
                    raise SystemExit(f"{grade} {stage_key} Q{q.n}: topic {topic!r} unmapped")
                side, position = source_topic
                title = next(t["title"] for t in aoc[side]["topics"] if t["position"] == position)
                items.append(
                    {
                        "n": q.n,
                        "discipline": side,
                        "language": "en" if side == "EN" else "fr",
                        "subject": SUBJECT[side],
                        "stem": q.stem,
                        "options": list(q.options),
                        "answer": q.answer,
                        "answer_text": q.answer_text,
                        "solution": q.solution,
                        "rationale": q.rationale,
                        "topic": topic,
                        "subtopic": q.subtopic,
                        "difficulty_label": q.difficulty,
                        "difficulty": DIFFICULTY[q.difficulty],
                        "seconds": q.seconds,
                        "figure": f"figures/{figure_name}",
                        "figure_caption": getattr(q.figure, "caption", None),
                        "aoc": {
                            "discipline": side,
                            "position": position,
                            "title": title,
                            "submission_id": aoc[side]["submission_id"],
                        },
                        "fingerprint": fingerprint(q),
                    }
                )
            stages.append(
                {
                    "key": STAGE_KEY[stage_key],
                    "source_key": stage_key,
                    "title": STAGE_TITLE[stage_key],
                    "minutes": STAGE_MINUTES[stage_key],
                    "written": stage_key in WRITTEN_STAGES,
                    "per_question_timer": stage_key in LIVE_STAGES,
                    "questions": items,
                }
            )

        grades_out.append(
            {
                "grade": grade,
                "grade_label": registry.GRADE_LABELS[grade],
                # The school's classes are named in French (CP, CE1, ...), so a
                # teacher asking for "Grade 7" means the MYP 2 class. These ids
                # are the seeded ones, verified against the live database; the
                # manifest carries them so the importer never has to guess.
                "class_id": CLASS_IDS[grade],
                "aoc": aoc,
                "stages": stages,
            }
        )

    manifest = {
        "generated_by": "tools/metamath/export_for_platform.py",
        "source": "ABACUS_MENTAL_MATH_COMPETITION approved PDFs (Phase 1)",
        "organization_slug": "ois",
        "event_name": "ABACUS MENTAL MATH COMPETITION",
        "academic_year": registry.load_audit()["source"]["academic_year"],
        "grades": grades_out,
    }
    (OUT / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )

    total = sum(len(s["questions"]) for g in grades_out for s in g["stages"])
    figures = len(list(FIGURES.glob("*.png")))
    print(f"manifest: {OUT / 'manifest.json'}")
    print(f"grades:   {', '.join(g['grade'] for g in grades_out)}")
    print(f"stages:   {sum(len(g['stages']) for g in grades_out)} · questions: {total} · figures: {figures}")
    if total != 320 or figures != 320:
        print("REFUSING: the corpus must be exactly 320 questions and 320 figures")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
