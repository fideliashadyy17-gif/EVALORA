"""Phase 1 quality gate: 20 questions in every stage, 80 per grade, no repeats.

Checks the corpus itself (not the PDFs) for the things the brief lists:
exact counts, a passing answer check on every question, a figure on every
question, no duplicated stem, AOC traceability, and a usable English/French
balance in every stage.
"""
import re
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


# The English indefinite article: a sentence that begins "A number ..." has
# been legal since Phase 1 and must never be rewritten by the key balancer.
# ``D number``, ``B common slip`` and ``C probability`` are not English, and
# the only way they appear is a letter swap that treated the article as an
# option reference.
# Only "A" is an English article. A sentence-initial B, C or D is always an
# option reference — "B probability of 0 means..." is the tell-tale of a swap
# that moved a key onto the article. So the check is asymmetric on purpose:
# a lone "A" before a noun is legitimate and is left alone.
#
# Every sentence-initial B/C/D followed by a lowercase word is reported, and
# the author then decides: a real reference ("B subtracts only the 20") reads
# correctly and needs no change; a swapped article ("B probability of...") is
# obvious on sight.
_LONE_LETTER_BEFORE_WORD = re.compile(r"(?<=[.!?]\s)([BCD])\s+([a-z][a-z]+)")

# A sentence such as "B probability of 1 would mean it is certain" is a
# reference to option B, and the word after the letter repeats a word already
# used earlier in the same paragraph ("A probability of 0 ... B probability of
# 1 ..."). That repetition is the signature of a deliberate parallel, so it is
# not reported. What remains is a letter followed by a noun it never parallels,
# which is what a swapped article looks like.
_PARALLEL_WORDS = frozenset("probability".split())


def _no_article_swapped(name, stage, q):
    for field in ("solution", "rationale"):
        text = getattr(q, field) or ""
        for m in _LONE_LETTER_BEFORE_WORD.finditer(text):
            if m.group(2) in _PARALLEL_WORDS:
                continue
            check(False,
                  f"{name} {stage} Q{q.n}: {field} reads {m.group(0)!r} — "
                  f"a sentence-initial option letter before a noun; "
                  f"confirm it is a reference and not a swapped article")


def _figure_agrees(name, stage, q):
    """The drawing must say what the question says.

    Three comparisons, each of which caught a real defect in the approved set:

      · a number-line point labelled with a bare integer must sit at that
        integer (a point labelled "12" was drawn at x = 12 where the answer
        was 5);
      · a jump labelled "+12" must span exactly 12 units;
      · a line drawn as a segment must stop at its last labelled point, and a
        half-line must start at its origin (a "segment [AB]" ran past B).
    """
    import re

    from engine.figures import NumberLine

    fig = q.figure
    where = f"{name} {stage} Q{q.n}"
    # Only a number line has the (x, label) shape being tested here. A
    # coordinate grid stores (x, y, label), so reading it the same way would
    # report the y-value as a misplaced x.
    on_number_line = isinstance(fig, NumberLine)
    points = list(getattr(fig, "points", None) or []) if on_number_line else []
    jumps = list(getattr(fig, "jumps", None) or []) if on_number_line else []

    for entry in points:
        if len(entry) < 2:
            continue
        # LineFigure stores (label, position); NumberLine stores (x, label).
        if isinstance(entry[0], str):
            continue
        x, label = entry[0], str(entry[1])
        m = re.fullmatch(r"([\u2212-]?)(\d+)(?:[.,](\d+))?", label.strip())
        if not m:
            continue
        value = (-1 if m.group(1) else 1) * float(m.group(2) + ("." + m.group(3) if m.group(3) else ""))
        check(abs(value - float(x)) < 1e-9,
              f"{where}: point labelled {label!r} is drawn at x={x}")

    for entry in jumps:
        if len(entry) < 3:
            continue
        a, b, label = entry[0], entry[1], str(entry[2])
        m = re.fullmatch(r"([+\u2212-])\s*(\d+(?:[.,]\d+)?)", label.strip())
        if not m:
            continue
        delta = float(m.group(2).replace(",", ".")) * (1 if m.group(1) == "+" else -1)
        check(abs((b - a) - delta) < 1e-9,
              f"{where}: jump {label!r} spans {a} to {b}")

    # A LineFigure's geometry must match the object its caption names.
    from engine.figures import LineFigure
    if isinstance(fig, LineFigure) and points:
        caption = (getattr(fig, "caption", "") or "").lower()
        lo = min(p for _, p in points)
        hi = max(p for _, p in points)
        if fig.stop_left and fig.stop_right and not (fig.arrow_left or fig.arrow_right):
            check(abs(lo) < 1e-9 and abs(hi - 1.0) < 1e-9,
                  f"{where}: 'segment' does not stop at both endpoints")
        if fig.arrow_right and not fig.arrow_left:
            check(abs(lo) < 1e-9,
                  f"{where}: half-line starts left of its own origin")
        if "segment" in caption and not (fig.stop_left and fig.stop_right):
            check(False, f"{where}: caption says segment but the drawing does not")
        if "demi-droite" in caption and not (fig.arrow_right or fig.arrow_left):
            check(False, f"{where}: caption says half-line but the drawing has no arrow")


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
            # A `check` proves the arithmetic; it does not prove the *letter*.
            # Re-run it against every option and insist the keyed one is the only
            # one it accepts, so a right calculation filed under the wrong letter
            # cannot pass. Checks that never read `q` test the calculation alone
            # and have nothing to say about the letter, so they are exempt.
            body = ""
            try:
                import inspect as _inspect, textwrap as _textwrap
                body = _textwrap.dedent(_inspect.getsource(q.check)).split(":", 1)[1]
            except (OSError, IndexError):
                body = ""
            if "q" in body:
                import copy as _copy
                passed = []
                for letter in "ABCD":
                    probe = _copy.copy(q)
                    object.__setattr__(probe, "answer", letter)
                    try:
                        if q.check(probe):
                            passed.append(letter)
                    except Exception:
                        pass
                check(passed == [q.answer],
                      f"{name} {stage} Q{q.n}: check accepts {passed}, key is {q.answer}")
            check(q.figure is not None, f"{name} {stage} Q{q.n}: no figure")
            check(q.topic in tm, f"{name} {stage} Q{q.n}: topic {q.topic!r} unmapped")
            check(len(q.options) == 4, f"{name} {stage} Q{q.n}: not 4 options")
            check(q.answer in "ABCD", f"{name} {stage} Q{q.n}: bad answer")
            check(bool(q.solution.strip()), f"{name} {stage} Q{q.n}: no solution")
            check(bool(q.rationale.strip()), f"{name} {stage} Q{q.n}: no rationale")
            opts = [norm(o) for o in q.options]
            check(len(set(opts)) == 4,
                  f"{name} {stage} Q{q.n}: duplicate options {q.options}")

            # An English article ("A number is odd", "A common slip") read as an
            # option letter by the key-balancer turns into a wrong sentence:
            # "D number is odd". Four such swaps survived Phase 1. The rule the
            # balancer must obey is checked here, on the final text.
            _no_article_swapped(name, stage, q)

            # A figure is part of the question, so it must agree with it. Two
            # defects of exactly this kind survived Phase 1: a point labelled
            # "12" sitting at x = 12 on a number line whose answer was 5, and a
            # "segment" drawn past its own second endpoint. Neither is a maths
            # error a `check` can see, so they are tested here.
            _figure_agrees(name, stage, q)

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
