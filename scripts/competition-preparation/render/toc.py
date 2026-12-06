"""Two-pass TOC for the competition-preparation PDFs.

  pass 1: .venv/bin/python .../toc.py map      → out/pages.json (printed page
          numbers for every AOC/stage heading, found by sequential text search)
  pass 2: after rebuilding HTML with that map and re-rendering:
          .venv/bin/python .../toc.py finalize → sets the PDF outline +
          document metadata (title, author, subject).

Run from the repo root.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import fitz  # PyMuPDF

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
PDF_DIR = ROOT / "docs" / "competition-preparation"
OUT_DIR = HERE.parent / "out"

FILES = [
    ("EVALORA_KG_COMPETITION_PREPARATION", "KG"),
    ("EVALORA_GRADE_1_COMPETITION_PREPARATION", "Grade 1"),
    ("EVALORA_GRADE_2_COMPETITION_PREPARATION", "Grade 2"),
    ("EVALORA_GRADE_3_COMPETITION_PREPARATION", "Grade 3"),
    ("EVALORA_GRADE_5_COMPETITION_PREPARATION", "Grade 5"),
    ("EVALORA_GRADE_6_COMPETITION_PREPARATION", "Grade 6"),
    ("EVALORA_GRADE_7_COMPETITION_PREPARATION", "Grade 7"),
    ("EVALORA_GRADE_9_COMPETITION_PREPARATION", "Grade 9"),
    ("EVALORA_GRADE_10_COMPETITION_PREPARATION", "Grade 10"),
]


def load_questions(file: str) -> dict:
    return json.loads((OUT_DIR / f"{file}.json").read_text(encoding="utf-8"))


def expected_headings(data: dict) -> list[tuple[str, str, int]]:
    """Ordered (toc_id, search_text, level) for every heading in the document."""
    out: list[tuple[str, str, int]] = []
    for i, aoc in enumerate(data["aocs"]):
        aoc_id = f"aoc:{aoc['key']}"
        # the subject line is unique per AOC (position + subject label)
        text = f"Area of concentration {i + 1} of {len(data['aocs'])}"
        out.append((aoc_id, text, 1))
        for st in aoc["stages"]:
            out.append((f"stage:{aoc['key']}:{st['stage_index']}", st["title"], 2))
    return out


def first_section_page(doc: fitz.Document) -> int:
    """Page (0-based) where the first real section begins (after the TOC).

    The subject line is rendered with text-transform: uppercase, so the PDF
    text layer stores it uppercased — match that form.
    """
    needle = "AREA OF CONCENTRATION 1 OF"
    for p in range(doc.page_count):
        if needle in doc[p].get_text():
            return p
    # fall back to a case-insensitive scan
    for p in range(doc.page_count):
        if "area of concentration 1 of" in doc[p].get_text().lower():
            return p
    return 2


def map_pages() -> None:
    pages: dict[str, int] = {}
    for file, _label in FILES:
        pdf = PDF_DIR / f"{file}.pdf"
        if not pdf.exists():
            raise SystemExit(f"missing {pdf}")
        data = load_questions(file)
        doc = fitz.open(pdf)
        cursor = first_section_page(doc)
        for toc_id, text, _lvl in expected_headings(data):
            probe = text.upper() if text.startswith("Area of concentration") else text
            found = None
            for p in range(cursor, doc.page_count):
                if doc[p].search_for(probe):
                    found = p + 1  # 1-based = printed footer page
                    break
            if found is None:
                # fall back: search the whole document from the start
                for p in range(doc.page_count):
                    if doc[p].search_for(text):
                        found = p + 1
                        break
            if found is None:
                raise SystemExit(f"{file}: heading not found: {text!r}")
            pages[toc_id] = found
            cursor = found - 1  # next heading may sit on the same page
        doc.close()
        print(f"{file}: mapped {sum(1 for k in pages if k.startswith(('aoc:' + '',))) and len([k for k in pages])} entries so far, last page {max(v for k, v in pages.items())}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / "pages.json"
    out.write_text(json.dumps(pages, indent=1), encoding="utf-8")
    print(f"wrote {out} ({len(pages)} entries)")


def short_aoc_title(data: dict, idx: int, aoc: dict) -> str:
    title = aoc["title"]
    if len(title) > 70:
        title = title[:67] + "…"
    return f"{idx + 1}. {aoc['subject_label']} — {title}"


def finalize() -> None:
    for file, label in FILES:
        pdf = PDF_DIR / f"{file}.pdf"
        data = load_questions(file)
        doc = fitz.open(pdf)
        toc: list[list] = []
        # cover + contents are implicit; start at the first section
        start = first_section_page(doc) + 1  # 1-based page of first section
        toc.append([1, f"{label} — Cover & Contents", 1])
        for i, aoc in enumerate(data["aocs"]):
            # locate AOC page by its unique subject line (uppercased in the PDF)
            aoc_text = f"AREA OF CONCENTRATION {i + 1} OF {len(data['aocs'])}"
            aoc_page = None
            for p in range(start - 1, doc.page_count):
                if doc[p].search_for(aoc_text):
                    aoc_page = p + 1
                    break
            if aoc_page is None:
                aoc_page = start
            toc.append([1, short_aoc_title(data, i, aoc), aoc_page])
            cursor = aoc_page - 1
            for st in aoc["stages"]:
                st_page = None
                for p in range(cursor, doc.page_count):
                    if doc[p].search_for(st["title"]):
                        st_page = p + 1
                        break
                if st_page is None:
                    st_page = aoc_page
                phase = st["title"].split("—")[0].strip()
                toc.append([2, f"Stage {st['stage_index']}: {phase}", st_page])
                cursor = st_page - 1
        doc.set_toc(toc)
        doc.set_metadata({
            "title": f"EVALORA {label} Competition Preparation Workbook",
            "author": "EVALORA · Oak International School",
            "subject": ("Competition preparation: "
                        f"{len(data['aocs'])} Areas of Concentration, "
                        f"{data['questions_total']} questions with solutions"),
            "keywords": "EVALORA, competition, mathematics, abacus, workbook, "
                        f"{label}",
            "creator": "EVALORA competition-preparation pipeline",
        })
        tmp = pdf.with_suffix(".tmp.pdf")
        doc.save(tmp, garbage=3, deflate=True)
        doc.close()
        tmp.replace(pdf)
        kb = pdf.stat().st_size // 1024
        print(f"finalized {pdf.name}: {len(toc)} outline entries, {kb} KB")


def main() -> None:
    mode = sys.argv[1] if len(sys.argv) > 1 else "map"
    if mode == "map":
        map_pages()
    elif mode == "finalize":
        finalize()
    else:
        raise SystemExit(f"unknown mode {mode!r}")


if __name__ == "__main__":
    main()
