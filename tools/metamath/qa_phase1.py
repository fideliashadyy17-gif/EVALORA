"""Phase 1 quality gate: 20 questions in every stage, 80 per grade, no repeats.

Checks the corpus itself (not the PDFs) for the things the brief lists:
exact counts, a passing answer check on every question, a figure on every
question, no duplicated stem, AOC traceability, and a usable English/French
balance in every stage.
"""
import sys
from collections import Counter

sys.path.insert(0, ".")

from content import grade2, grade3, grade7, grade10  # noqa: E402
from content import topic_map  # noqa: E402

GRADES = [("Grade 2", grade2), ("Grade 3", grade3),
          ("Grade 7", grade7), ("Grade 10", grade10)]
STAGES = ("elim", "qf", "semi", "final")
EXPECTED = 20

fails = []


def check(cond, msg):
    if not cond:
        fails.append(msg)
    return cond


def norm(text):
    """A string without its spacing or punctuation, so trivial edits collide.

    The minus sign matters: -19 and 19 are different answers, so it is kept.
    """
    # Brackets, signs, commas and superscripts all carry meaning in a maths
    # option ([2;5] and ]2;5[ are different answers), so strip only the
    # spacing and the markup that a reader never sees.
    text = (text.replace("$", "").replace("\\,", "").replace("\\;", "")
                .replace("{,}", ",").replace("\\degree", "deg"))
    keep = [c.lower() for c in text if not c.isspace()]
    return "".join(keep)


total = 0
for name, mod in GRADES:
    data = mod.build()
    tm = topic_map.TOPIC_MAP[name]

    for stage in STAGES:
        qs = data[stage]
        check(len(qs) == EXPECTED,
              f"{name} {stage}: {len(qs)} questions, expected {EXPECTED}")

        numbers = [q.n for q in qs]
        check(numbers == list(range(1, len(qs) + 1)),
              f"{name} {stage}: numbering is {numbers}")

        for q in qs:
            total += 1
            if not check(q.check is not None, f"{name} {stage} Q{q.n}: no check"):
                continue
            check(bool(q.check(q)), f"{name} {stage} Q{q.n}: check FAILS")
            check(q.figure is not None, f"{name} {stage} Q{q.n}: no figure")
            check(q.topic in tm, f"{name} {stage} Q{q.n}: topic {q.topic!r} unmapped")
            check(len(q.options) == 4, f"{name} {stage} Q{q.n}: not 4 options")
            check(q.answer in "ABCD", f"{name} {stage} Q{q.n}: bad answer")
            check(bool(q.solution.strip()), f"{name} {stage} Q{q.n}: no solution")
            check(bool(q.rationale.strip()), f"{name} {stage} Q{q.n}: no rationale")
            opts = [norm(o) for o in q.options]
            check(len(set(opts)) == 4,
                  f"{name} {stage} Q{q.n}: duplicate options {q.options}")

        # balance: neither language may vanish from a stage
        c = Counter(q.disc for q in qs)
        check(min(c["EN"], c["FR"]) >= 5,
              f"{name} {stage}: language split {dict(c)} is lopsided")

    # no stem may appear twice, in any stage of the grade
    seen = {}
    for stage in STAGES:
        for q in data[stage]:
            key = norm(q.stem)
            if key in seen:
                fails.append(f"{name}: duplicate stem {seen[key]} and "
                             f"{stage} Q{q.n}: {q.stem[:60]!r}")
            seen[key] = f"{stage} Q{q.n}"

    check(sum(len(data[s]) for s in STAGES) == 80,
          f"{name}: {sum(len(data[s]) for s in STAGES)} questions, expected 80")

print(f"{total} questions inspected across {len(GRADES)} grades")
print(f"per grade: " + ", ".join(
    f"{n}={sum(len(m.build()[s]) for s in STAGES)}" for n, m in GRADES))



# ── the rendered pages ──────────────────────────────────────────────────────
# The corpus can be perfect and the PDF still wrong: text can run off the page
# and a key can silently omit entries. These checks read the built files.

def check_pdfs():
    import glob
    import os
    import re

    import pymupdf

    root = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                        "..", "..", "ABACUS_MENTAL_MATH_COMPETITION")
    papers = sorted(glob.glob(os.path.join(root, "REVISED_QUESTION_PAPERS", "*", "*.pdf")))
    keys = sorted(glob.glob(os.path.join(root, "CONFIDENTIAL_ANSWER_KEYS", "*", "*.pdf")))

    check(len(papers) == 16, f"{len(papers)} student papers, expected 16")
    check(len(keys) == 4, f"{len(keys)} answer keys, expected 4")

    # every paper must contain all twenty numbered questions, and every key all
    # eighty entries: a truncated or half-written PDF has to fail here
    for path in papers:
        name = os.path.basename(path)
        doc = pymupdf.open(path)
        text = "".join(p.get_text() for p in doc)
        check(len(doc) > 0, f"{name}: empty")
        check("\\u" not in text, f"{name}: escaped unicode in the page")
        check("\\\\" not in text, f"{name}: doubled backslash in the page")
        found = [int(m) for m in re.findall(r"(?m)^\s*(\d{1,2})\.\s", text)]
        present = {n for n in found if 1 <= n <= 20}
        check(len(present) == 20,
              f"{name}: only {len(present)} of 20 questions present "
              f"(found {sorted(present)})")

    for path in keys:
        name = os.path.basename(path)
        doc = pymupdf.open(path)
        text = "".join(p.get_text() for p in doc)
        check(len(doc) > 0, f"{name}: empty")
        check("\\u" not in text, f"{name}: escaped unicode in the page")
        check("\\\\" not in text, f"{name}: doubled backslash in the page")

        for page in doc:
            height = page.rect.height
            for block in page.get_text("blocks"):
                body = block[4]
                if "Oak International School" in body or "ABACUS MENTAL MATH" in body:
                    continue
                if block[3] > height - 30:
                    fails.append(f"{name}: text past the footer margin "
                                 f"(y={block[3]:.0f} of {height:.0f})")
                    break

    for path in papers:
        name = os.path.basename(path)
        text = "".join(p.get_text() for p in pymupdf.open(path))
        sec = re.search(r"Questions 1\s*[\u2013-]\s*(\d+)", text)
        check(sec and sec.group(1) == "20",
              f"{name}: section heading is not 1-20")
        written = any(k in name for k in ("Elimination", "Quarter-Final"))
        if written:
            check("Duration: 45 minutes" in text,
                  f"{name}: 45-minute duration not printed")
        else:
            check("Duration:" not in text,
                  f"{name}: live round must not print a paper duration")

    for path in keys:
        name = os.path.basename(path)
        text = "".join(p.get_text() for p in pymupdf.open(path))
        entries = len(re.findall(r"\b\d+ seconds\b", text))
        check(entries == 80, f"{name}: {entries} entries, expected 80")
        check("20 multiple-choice" in text,
              f"{name}: contents table does not say 20 multiple-choice")


check_pdfs()

if fails:
    print(f"\n{len(fails)} PROBLEM(S):")
    for f in fails[:60]:
        print("  -", f)
    sys.exit(1)

print("\nPHASE 1 CHECKS PASSED")
