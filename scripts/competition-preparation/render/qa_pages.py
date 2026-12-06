"""Render sample pages of every competition-preparation PDF to PNG for visual QA.

  .venv/bin/python scripts/competition-preparation/render/inspect.py

Chooses: cover, contents, first AOC head, first stage head, a mid-document
question page, and the last page of each PDF. PNGs land in render/png/.
"""

from __future__ import annotations

import json
from pathlib import Path

import fitz  # PyMuPDF

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
PDF_DIR = ROOT / "docs" / "competition-preparation"
OUT_DIR = HERE.parent / "out"
PNG_DIR = HERE / "png"

FILES = [
    "EVALORA_KG_COMPETITION_PREPARATION",
    "EVALORA_GRADE_1_COMPETITION_PREPARATION",
    "EVALORA_GRADE_2_COMPETITION_PREPARATION",
    "EVALORA_GRADE_3_COMPETITION_PREPARATION",
    "EVALORA_GRADE_5_COMPETITION_PREPARATION",
    "EVALORA_GRADE_6_COMPETITION_PREPARATION",
    "EVALORA_GRADE_7_COMPETITION_PREPARATION",
    "EVALORA_GRADE_9_COMPETITION_PREPARATION",
    "EVALORA_GRADE_10_COMPETITION_PREPARATION",
]

ZOOM = 1.15


def main() -> None:
    PNG_DIR.mkdir(parents=True, exist_ok=True)
    pages_map = json.loads((OUT_DIR / "pages.json").read_text(encoding="utf-8"))
    manifest = []
    for file in FILES:
        pdf = PDF_DIR / f"{file}.pdf"
        doc = fitz.open(pdf)
        data = json.loads((OUT_DIR / f"{file}.json").read_text(encoding="utf-8"))
        first_aoc = data["aocs"][0]["key"]
        picks = [
            ("cover", 1),
            ("contents", 2),
            ("aoc1", pages_map.get(f"aoc:{first_aoc}", 3)),
            ("stage1", pages_map.get(f"stage:{first_aoc}:1", 3)),
            ("mid", max(4, doc.page_count // 2)),
            ("last", doc.page_count),
        ]
        seen = set()
        for label, pno in picks:
            if pno in seen or not (1 <= pno <= doc.page_count):
                continue
            seen.add(pno)
            page = doc[pno - 1]
            pix = page.get_pixmap(matrix=fitz.Matrix(ZOOM, ZOOM))
            out = PNG_DIR / f"{file}_p{pno:04d}_{label}.png"
            pix.save(out)
            manifest.append(str(out.relative_to(ROOT)))
            print(f"{file} p{pno} [{label}] -> {out.name} ({pix.width}x{pix.height})")
        doc.close()
    (PNG_DIR / "manifest.txt").write_text("\n".join(manifest) + "\n", encoding="utf-8")
    print(f"{len(manifest)} PNGs in {PNG_DIR}")


if __name__ == "__main__":
    main()
