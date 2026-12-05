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

if fails:
    print(f"\n{len(fails)} PROBLEM(S):")
    for f in fails[:60]:
        print("  -", f)
    sys.exit(1)

print("\nPHASE 1 CHECKS PASSED")
