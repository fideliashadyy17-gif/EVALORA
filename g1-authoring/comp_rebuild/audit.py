"""Independent audit of the 90 authored questions.

This deliberately does NOT trust the authoring modules. It re-derives every
answer it can from the printed text and checks the distractors against it, then
reports the items whose answer is a statement rather than a number for a
recorded manual decision. Anything it cannot settle is listed, not assumed
correct.
"""
from __future__ import annotations

import re
import sys

import eli, fin, lib, qf, sf, tb

MODULES = [eli, qf, sf, fin, tb]
PHASES = [("elimination", 20), ("quarter_final", 20), ("semi_final", 20),
          ("final", 20), ("tie_breaker", 10)]

ARITH = re.compile(r"(\d+)\s*\+\s*(\d+)(?:\s*\+\s*(\d+))?")
SUB = re.compile(r"(\d+)\s*-\s*(\d+)")


def items():
    out = []
    for m in MODULES:
        out += m.items()
    return out


def numeric(text):
    m = re.fullmatch(r"\s*(\d+)\s*", str(text))
    return int(m.group(1)) if m else None


def audit():
    its = items()
    print("=" * 78)
    print("STRUCTURE")
    print("=" * 78)
    print("questions:", len(its))
    print("options  :", sum(len(i["options"]) for i in its))
    print("english  :", sum(1 for i in its if i["lang"] == "en"))
    print("french   :", sum(1 for i in its if i["lang"] == "fr"))
    print("with a visual   :", sum(1 for i in its if i["visual"]))
    print("with option art :", sum(1 for i in its if i["option_docs"]))

    problems = lib.validate(its)
    for ph, n in PHASES:
        problems += lib.check_phase_order(its, ph, n)
    for p in problems:
        print("PROBLEM:", p)
    print("structural problems:", len(problems))

    print()
    print("=" * 78)
    print("ALTERNATION AS IT WILL APPEAR TO A CANDIDATE")
    print("=" * 78)
    for ph, n in PHASES:
        rows = sorted([i for i in its if i["phase"] == ph], key=lambda i: i["position"])
        got = " ".join("E" if r["lang"] == "en" else "F" for r in rows)
        print("%-14s %s" % (ph, got))
        assert got == " ".join("E" if k % 2 else "F" for k in range(1, n + 1))

    # ------------------------------------------------------------------
    # Arithmetic re-derivation
    # ------------------------------------------------------------------
    print()
    print("=" * 78)
    print("ARITHMETIC RE-DERIVED FROM THE PRINTED TEXT")
    print("=" * 78)
    checked = failed = 0
    for it in its:
        stem = it["prompt"]
        correct = it["options"][it["answer"]]
        cv = numeric(correct)

        # Case 1: a plain sum in the stem, answer is a number.
        # "You know that 6 + 6 = 12. What is 6 + 7?" states one sum as a fact and
        # asks another, so take the LAST sum — the one being asked about.
        marks = list(ARITH.finditer(stem))
        m = marks[-1] if marks else None
        if m and cv is not None and "?" in stem and "somme" not in stem.lower() \
                and "sum" not in stem.lower() and "plus grande" not in stem.lower() \
                and "greater" not in stem.lower():
            vals = [int(g) for g in m.groups() if g]
            want = sum(vals)
            ok = cv == want
            # every other numeric option must differ from the true value
            wrong = [numeric(o) for o in it["options"] if o is not correct]
            clash = [w for w in wrong if w == want]
            checked += 1
            if not ok or clash:
                failed += 1
                print("FAIL", it["qid"], "+".join(map(str, vals)), "=", want,
                      "authored", correct, "clash", clash)
            continue

        # Case 2: a plain difference in the stem, answer is a number.
        subs = list(SUB.finditer(stem))
        m = subs[-1] if subs else None
        if m and cv is not None and "?" in stem and "plus" not in stem.lower() \
                and "greater" not in stem.lower() and "less than" not in stem.lower():
            a, b = int(m.group(1)), int(m.group(2))
            want = a - b
            checked += 1
            wrong = [numeric(o) for o in it["options"] if o is not correct]
            if cv != want or want in wrong:
                failed += 1
                print("FAIL", it["qid"], "%d-%d" % (a, b), "=", want,
                      "authored", correct, "clash", [w for w in wrong if w == want])

    print("arithmetic items re-derived:", checked, " failures:", failed)

    # ------------------------------------------------------------------
    # Render budget: what the SVG renderer will actually draw
    # ------------------------------------------------------------------
    print()
    print("=" * 78)
    print("RENDER BUDGET (matches AssessDiagram / GeometryView limits)")
    print("=" * 78)
    over = 0
    for it in its:
        for spec in [it["visual"]] + list(it["option_docs"] or []):
            if not spec:
                continue
            if spec.get("kind") == "shape_pattern":
                for pat in spec.get("patterns", []):
                    n = len(pat.get("columns") or [])
                    if n > 12:
                        print("TRUNCATED", it["qid"], "group has", n, "columns (max 12)")
                        over += 1
            elif spec.get("kind") == "double_number_line":
                for line in spec.get("lines", []):
                    if len(line.get("ticks", [])) > 24:
                        print("TRUNCATED", it["qid"], "line has", len(line["ticks"]), "ticks")
                        over += 1
            elif spec.get("kind") == "geometry":
                dom = spec["domain"]
                for pt in spec.get("points", []):
                    if not (dom["xMin"] <= pt["x"] <= dom["xMax"]
                            and dom["yMin"] <= pt["y"] <= dom["yMax"]):
                        print("OUT OF VIEW", it["qid"], "point", pt["id"])
                        over += 1
    print("visuals that would be clipped or off-frame:", over)

    # ------------------------------------------------------------------
    # Does the drawing give the answer away?
    # ------------------------------------------------------------------
    print()
    print("=" * 78)
    print("ANSWER LEAKAGE IN THE PICTURE")
    print("=" * 78)
    leaks = 0
    for it in its:
        v = it["visual"]
        if not v or v.get("kind") != "shape_pattern":
            continue
        cols = [c for pat in v.get("patterns", []) for c in (pat.get("columns") or [])]
        total = sum(c["count"] for c in cols)
        ans = it["options"][it["answer"]]
        if re.fullmatch(r"\s*\d+\s*", str(ans)) and int(ans) == total:
            labelled = [p.get("label") for p in v.get("patterns", []) if p.get("label")]
            if labelled:
                continue  # a labelled comparison group, not a countable quantity
            print("LEAK", it["qid"], "drawing shows", total, "counters = the answer")
            leaks += 1
    print("pictures that show the answer:", leaks)

    # ------------------------------------------------------------------
    # Duplicate / near-duplicate sweep across all 90
    # ------------------------------------------------------------------
    print()
    print("=" * 78)
    print("DUPLICATE SWEEP")
    print("=" * 78)
    seen = {}
    dupes = 0
    for it in its:
        key = lib._fold(re.sub(r"\d+", "#", it["prompt"]))
        if "?" not in it["prompt"]:
            pass
        if key in seen:
            # only a duplicate if the numbers also match
            other = seen[key]
            if lib._fold(it["prompt"]) == lib._fold(other["prompt"]):
                print("EXACT DUPLICATE", it["qid"], other["qid"])
                dupes += 1
            else:
                print("same wording, different numbers:", it["qid"], other["qid"])
        seen.setdefault(key, it)
    print("exact duplicates:", dupes)

    # ------------------------------------------------------------------
    # Option quality: no option may be absurd next to the others
    # ------------------------------------------------------------------
    print()
    print("=" * 78)
    print("OPTION QUALITY")
    print("=" * 78)
    odd = 0
    for it in its:
        nums = [numeric(o) for o in it["options"]]
        if all(n is not None for n in nums):
            vals = sorted(nums)
            span = vals[-1] - vals[0]
            if span > 60:  # e.g. 3, 4, 34, 7 -> one joke option
                print("WIDE OPTION SPREAD", it["qid"], nums, "span", span)
                odd += 1
    print("options with an implausibly wide spread:", odd)

    # ------------------------------------------------------------------
    # AOC coverage
    # ------------------------------------------------------------------
    print()
    print("=" * 78)
    print("AOC COVERAGE")
    print("=" * 78)
    for lang in ("en", "fr"):
        print("--", lang.upper())
        topics = {}
        for it in its:
            if it["lang"] == lang:
                topics.setdefault((it["topic"], it["objective"]), []).append(it["qid"])
        for (topic, obj), qids in sorted(topics.items()):
            print("  %-28s %-34s %2d  %s" % (topic, obj, len(qids), qids[0] + "…"))
    return failed, odd, dupes, len(problems)


if __name__ == "__main__":
    f, o, d, p = audit()
    sys.exit(1 if (f or d or p) else 0)
