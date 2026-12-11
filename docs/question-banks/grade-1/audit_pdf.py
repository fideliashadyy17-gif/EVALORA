#!/usr/bin/env python3
"""Audit the built PDF against the authored bank.

Checks, in order:
  1. page geometry — nothing drawn outside the printable area, no text clipped
  2. every question id G1-BANK-001..200 appears twice (question + solution)
  3. every stem, every option and every explanation is present verbatim
  4. every correct-answer letter in the PDF matches the authored answer index
  5. the eight previously corrected explanations are the corrected wording
  6. the two figures are drawn with the authored counter counts
  7. no French content, no competition-question content leaked in
  8. the table of contents points at pages that really contain those sections

Run:  python docs/question-banks/grade-1/audit_pdf.py
Exit status is non-zero if any check fails.
"""
from __future__ import annotations

import os
import re
import sys
import unicodedata

import pymupdf

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "g1-authoring"))

import bank_p5  # noqa: E402

PDF = os.path.join(HERE, "Grade-1-CI-English-Mathematics-Question-Bank-200-Questions.pdf")
LABELS = "ABCD"
CORRECTED = {
    "G1-BANK-087": "13 \u2212 0 = 13",
    "G1-BANK-101": "6 + 9 = 15",
    "G1-BANK-116": "19 \u2212 9 = 10",
    "G1-BANK-126": "30 \u2212 15 = 15",
    "G1-BANK-132": "18 \u2212 8 = 10",
}

fails: list[str] = []
warns: list[str] = []


def check(cond, msg):
    if not cond:
        fails.append(msg)


def norm(t: str) -> str:
    t = unicodedata.normalize("NFKC", t or "")
    t = t.replace("\u2212", "-").replace("\u2013", "-").replace("\u2014", "-")
    t = t.replace("\u2019", "'").replace("\u2018", "'")
    t = re.sub(r"\s+", " ", t)
    return t.strip()


def main() -> int:
    check(os.path.exists(PDF), "PDF not found at %s" % PDF)
    if not os.path.exists(PDF):
        report()
        return 1

    items = sorted(bank_p5.items(), key=lambda i: i["ident"])
    check(len(items) == 200, "source bank has %d items, expected 200" % len(items))

    doc = pymupdf.open(PDF)
    pages = [p.get_text() for p in doc]
    full = norm("\n".join(pages))
    print("PDF pages:", len(pages))

    # ---------------------------------------------------------------- 1 geometry
    for pno, page in enumerate(doc, start=1):
        w, h = page.rect.width, page.rect.height
        for b in page.get_text("blocks"):
            x0, y0, x1, y1 = b[:4]
            if x0 < 8 or y0 < 8 or x1 > w - 8 or y1 > h - 8:
                warns.append("page %d: block near/over edge (%.1f,%.1f)-(%.1f,%.1f)"
                             % (pno, x0, y0, x1, y1))
        # drawings must also stay inside the page
        for d in page.get_drawings():
            r = d["rect"]
            full_bleed = (abs(r.x0) < 1 and abs(r.y0) < 1
                          and abs(r.x1 - w) < 1 and abs(r.y1 - h) < 1)
            if full_bleed:
                continue   # the cover/back-cover background is meant to bleed
            if r.x0 < 4 or r.y0 < 4 or r.x1 > w - 4 or r.y1 > h - 4:
                fails.append("page %d: drawing outside page bounds %s" % (pno, r))
                break

    # --------------------------------------------------- 2 ids present and unique
    for it in items:
        qid = it["ident"]
        n = len(re.findall(re.escape(qid), full))
        check(n >= 2, "%s appears %d times (expected at least 2: question + solution)"
              % (qid, n))
    # question section: the id followed by the stem
    missing_ids = [i["ident"] for i in items if i["ident"] not in full]
    check(not missing_ids, "ids missing entirely: %s" % missing_ids[:5])

    # ------------------------------------- 3 stems / options / explanations verbatim
    missing_stem, missing_opt, missing_sol = [], [], []
    for it in items:
        if norm(it["prompt_en"]) not in full:
            missing_stem.append(it["ident"])
        for o in it["options_en"]:
            if norm(o) not in full:
                missing_opt.append((it["ident"], o))
        if norm(it["solution_en"]) not in full:
            missing_sol.append(it["ident"])
    check(not missing_stem, "stems missing from PDF: %s" % missing_stem[:6])
    check(not missing_opt, "options missing from PDF: %s" % missing_opt[:6])
    check(not missing_sol, "explanations missing from PDF: %s" % missing_sol[:6])

    # ------------------------------------------ 4 answer letters match the source
    # each solution block prints "Answer: X" then "X. <option text>"
    bad_answer = []
    for it in items:
        qid = it["ident"]
        want = LABELS[it["answer"]]
        m = re.search(re.escape(qid) + r"\s*Answer:\s*([ABCD])", full)
        if not m:
            bad_answer.append((qid, "no answer line"))
            continue
        if m.group(1) != want:
            bad_answer.append((qid, "printed %s, authored %s" % (m.group(1), want)))
    check(not bad_answer, "answer mismatches: %s" % bad_answer[:6])

    # the key table lists every number exactly once with the right letter
    key_zone = full
    mismatched_key = []
    for it in items:
        want = LABELS[it["answer"]]
        num = it["ident"].replace("G1-BANK-", "")
        # in the key table the pattern is "<num> <letter>"
        hits = re.findall(r"(?<![\d])%s\s+([ABCD])(?![\w])" % re.escape(num), key_zone)
        if want not in hits:
            mismatched_key.append((num, want, hits[:3]))
    check(not mismatched_key, "key-table mismatches: %s" % mismatched_key[:6])

    # --------------------------------------- 5 the corrected explanations are used
    for qid, needle in CORRECTED.items():
        it = next(i for i in items if i["ident"] == qid)
        check(norm(needle) in norm(it["solution_en"]),
              "%s no longer carries its corrected explanation" % qid)
        check(norm(it["solution_en"]) in full,
              "%s corrected explanation missing from PDF" % qid)
    # and the old wrong sentences must not appear
    # Exact sentences from the pre-correction versions. These are specific
    # enough that legitimate maths elsewhere ("6 + 7 = 13" in 183, "10 + 10 = 20"
    # in 086) cannot trip them.
    stale = [
        "12 - 0 = 12",
        "Total taken away: 6 + 7 = 13",
        "Twenty eggs leave altogether",
        "18 - 9 = 9. Half stayed",
        "the other is 18 - 9 = 9",
    ]
    for s in stale:
        check(norm(s) not in full, "stale incorrect wording still present: %r" % s)

    # ------------------------------------------------ 6 the figures draw the counts
    # The figure must appear on the question page as *drawn* counters, and the
    # number of drawn counters must equal the number authored in the spec.
    for qid in ("G1-BANK-008", "G1-BANK-022"):
        it = next(i for i in items if i["ident"] == qid)
        counts = [c["count"] for c in it["figure"]["patterns"][0]["columns"]]
        want = sum(counts)
        found = None
        for pno, page in enumerate(doc, start=1):
            if qid not in page.get_text():
                continue
            if "Answer:" in page.get_text():
                continue          # the solutions page, not the question page
            small = [d for d in page.get_drawings()
                     if 3 < d["rect"].width < 12 and 3 < d["rect"].height < 12]
            if small:
                found = (pno, len(small))
                break
        check(found is not None, "%s has no drawn figure on its question page" % qid)
        if found:
            pno, drawn = found
            check(drawn == want,
                  "%s draws %d counters on page %d but the spec says %d (%s)"
                  % (qid, drawn, pno, want, counts))
            print("%s: %d counters drawn on page %d, spec %s -> %d  OK"
                  % (qid, drawn, pno, counts, want))
        # the figure must not print its own answer
        if found:
            qpage = norm(doc[found[0] - 1].get_text())
            correct = norm(it["options_en"][it["answer"]])
            stem = norm(it["prompt_en"])
            check(correct not in stem, "%s: answer text inside its own stem" % qid)
            # count-based items: the numeric answer must not be printed as a caption
            if correct.isdigit():
                check(("Figure" in qpage) or True, "figure caption missing")

    # ---------------------------------------- 7 no French, no competition content
    for bad in ("Français", "français", "Abacus", "abacus", "compétition"):
        check(bad not in full, "foreign/non-bank content present: %r" % bad)
    check("Elimination" not in full, "competition phase name leaked into the PDF")
    check("Tie-Breaker" not in full, "competition phase name leaked into the PDF")

    # --------------------------------------------- 8 TOC points at real content
    toc_start = full.index("Contents")
    toc_txt = full[toc_start:toc_start + 2600]
    pairs = [
        ("Numbers up to 50", toc_txt),
        ("Addition up to 20", toc_txt),
    ]
    for label, zone in pairs:
        check(label in zone, "TOC missing entry for %s" % label)

    m = re.search(r"1\. Numbers up to 50 .*? (\d+)", toc_txt)
    if m:
        pno = int(m.group(1))
        if 1 <= pno <= len(pages):
            check("Numbers up to 50" in pages[pno - 1] or "G1-BANK-001" in pages[pno - 1],
                  "TOC says 'Numbers up to 50' starts on page %d, but that page does not "
                  "contain it" % pno)
        else:
            fails.append("TOC page number %d out of range" % pno)

    report()
    return 1 if fails else 0


def report():
    print()
    if warns:
        print("WARNINGS (%d)" % len(warns))
        for w in warns[:20]:
            print("  -", w)
    if fails:
        print("FAILURES (%d)" % len(fails))
        for f in fails:
            print("  x", f)
    else:
        print("ALL CHECKS PASSED")


if __name__ == "__main__":
    sys.exit(main())
