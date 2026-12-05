"""Full-corpus quality gate for the Abacus Mental Math papers.

Run:  python qa_audit.py [--json out.json]

Checks, across every eligible grade and all four stages:
  1. counts ......... 20 / 20 / 20 / 20 and 80 per grade
  2. keys ........... answer letter names one of exactly four options
  3. uniqueness ..... no question repeated (normalised stem) inside a grade
  4. collisions ..... no two options in a question are the same value
  5. coverage ....... every question names an AOC topic, and every topic the
                      AOC submitted is exercised at least once
  6. language ....... both disciplines appear in every stage; no run of more
                      than four consecutive questions in one language
  7. maths .......... every $...$ run is balanced and every command is known
  8. key spread ..... no answer letter is used more than half the time
  9. numbers ........ every numeric check passes (the per-question check())
Exit status is 1 if any check fails, so it can gate a build.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from content.registry import eligible_grades, load_audit  # noqa: E402
from content.topic_map import TOPIC_MAP, audit_topics  # noqa: E402
from engine.inline import SYMBOLS, SPACES  # noqa: E402

STAGE_ORDER = ("elim", "qf", "semi", "final")
STAGE_COUNT = {"elim": 20, "qf": 20, "semi": 20, "final": 20}

KNOWN = set(SYMBOLS) | set(SPACES) | {
    "frac", "sqrt", "abs", "text", "overline", "textbf", "mathbf", "mathrm",
    "mathit", "mathbb", "square", "left", "right",
}

REPORT: list[str] = []
FAILURES: list[str] = []


def ok(msg: str) -> None:
    REPORT.append("  PASS  " + msg)


def bad(msg: str) -> None:
    REPORT.append("  FAIL  " + msg)
    FAILURES.append(msg)


def normalise(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("$", "")).strip().lower()


def option_key(opt: str) -> str:
    """A coarse value key, so 30/56 and 15/28 collide as the same number."""
    raw = opt.replace("$", "").strip()
    m = re.fullmatch(r"\\frac\{([^{}]*)\}\{([^{}]*)\}", raw)
    if m:
        try:
            return "%.10g" % (float(m.group(1)) / float(m.group(2)))
        except ValueError:
            return raw
    nums = re.findall(r"-?\d+(?:[.,]\d+)?", raw)
    if len(nums) == 1 and raw.replace(nums[0], "").strip(". ,") == "":
        try:
            return "%.10g" % float(nums[0].replace(",", "."))
        except ValueError:
            pass
    return raw


def _unbalanced(text: str) -> bool:
    """True when a $ delimiter is left without a partner, ignoring \\$ signs."""
    i, open_at = 0, None
    while i < len(text):
        if text[i] == "\\":
            i += 2
            continue
        if text[i] == "$":
            open_at = None if open_at is not None else i
        i += 1
    return open_at is not None


def math_runs(text: str) -> list[str]:
    out, i = [], 0
    while i < len(text):
        if text[i] == "$":
            j = i + 1
            while j < len(text):
                if text[j] == "\\":
                    j += 2
                    continue
                if text[j] == "$":
                    break
                j += 1
            if j >= len(text):
                return out + [text[i:]]  # unbalanced: surfaced by the caller
            out.append(text[i + 1 : j])
            i = j + 1
            continue
        i += 1
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", default="")
    args = ap.parse_args()

    audit = load_audit()
    grades = eligible_grades()
    eligible_names = {r["grade"] for r in audit["grades"] if r.get("eligible")}
    got_names = {g.grade for g in grades}
    REPORT.append("ELIGIBLE GRADES IN AUDIT: " + ", ".join(sorted(eligible_names)))
    REPORT.append("GRADES IN BUILD:          " + ", ".join(sorted(got_names)))
    if eligible_names != got_names:
        bad("registry does not match the audit: missing %s" % (eligible_names - got_names))

    grand_total = 0
    summary = {}

    for g in grades:
        REPORT.append("")
        REPORT.append("=" * 70)
        REPORT.append("%s   (%s)" % (g.grade, g.folder))
        REPORT.append("=" * 70)

        # ---- 1. counts -------------------------------------------------------
        for stage in STAGE_ORDER:
            n = len(g.stages.get(stage, []))
            if n == STAGE_COUNT[stage]:
                ok("%-5s %2d questions" % (stage, n))
            else:
                bad("%-5s has %d questions, expected %d" % (stage, n, STAGE_COUNT[stage]))
        per_grade = sum(len(g.stages.get(s, [])) for s in STAGE_ORDER)
        grand_total += per_grade
        if per_grade == 80:
            ok("80 questions in the grade")
        else:
            bad("%d questions in the grade, expected 80" % per_grade)
        summary[g.grade] = {"total": per_grade, "stages": {}, "topics": Counter()}

        # ---- stage-level checks ---------------------------------------------
        stem_seen: dict[str, str] = {}
        for stage in STAGE_ORDER:
            qs = g.stages.get(stage, [])
            letters = Counter()
            discs = Counter()
            langs: list[str] = []
            numbers = [q.n for q in qs]
            if numbers != list(range(1, len(qs) + 1)):
                bad("%s: question numbers are not 1..n" % stage)

            for q in qs:
                tag = "%s Q%d" % (stage, q.n)
                letters[q.answer] += 1
                discs[q.disc] += 1
                langs.append(q.disc)
                summary[g.grade]["topics"][q.topic] += 1

                # 2. key
                if len(q.options) != 4:
                    bad("%s: %d options" % (tag, len(q.options)))
                idx = "ABCD".index(q.answer) if q.answer in "ABCD" else -1
                if idx < 0 or idx >= len(q.options):
                    bad("%s: answer letter %r out of range" % (tag, q.answer))
                if not (q.solution or "").strip():
                    bad("%s: no solution" % tag)
                if not (q.topic or "").strip():
                    bad("%s: no AOC topic" % tag)
                if q.seconds <= 0:
                    bad("%s: no suggested time" % tag)

                # 3. uniqueness
                key = normalise(q.stem)
                if key in stem_seen:
                    bad("%s duplicates %s" % (tag, stem_seen[key]))
                stem_seen[key] = tag

                # 4. collisions
                keys = [option_key(o) for o in q.options]
                dupes = [k for k, c in Counter(keys).items() if c > 1]
                if dupes:
                    bad("%s: options %s share the value %s" % (tag, q.options, dupes))

                # 7. maths
                for field in (q.stem, q.solution, getattr(q, "rationale", "") or ""):
                    if _unbalanced(field):
                        bad("%s: odd number of $ in %r" % (tag, field[:48]))
                    for run in math_runs(field):
                        for cmd in re.findall(r"\\([A-Za-z]+)", run):
                            if cmd not in KNOWN:
                                bad("%s: unknown command \\%s" % (tag, cmd))
                        if run.count("{") != run.count("}"):
                            bad("%s: unbalanced braces in $%s$" % (tag, run[:40]))

                # 9. numbers
                if q.check is not None and not q.check(q):
                    bad("%s: numeric check failed" % tag)

            # 6. language
            if not discs.get("EN") or not discs.get("FR"):
                bad("%s: one discipline is missing (%s)" % (stage, dict(discs)))
            else:
                ok("%-5s language split EN %d / FR %d" % (stage, discs["EN"], discs["FR"]))
            run, worst = 0, 0
            for i, d in enumerate(langs):
                run = run + 1 if i and d == langs[i - 1] else 1
                worst = max(worst, run)
            if worst > 4:
                bad("%s: %d consecutive questions in one language" % (stage, worst))
            else:
                ok("%-5s longest single-language run %d" % (stage, worst))

            # 8. spread
            top_letter, top_count = letters.most_common(1)[0]
            if top_count > len(qs) // 2:
                bad("%s: option %s is the key %d times out of %d" % (stage, top_letter, top_count, len(qs)))
            else:
                ok("%-5s key spread %s" % (stage, dict(sorted(letters.items()))))

            summary[g.grade]["stages"][stage] = {
                "count": len(qs),
                "en": discs.get("EN", 0),
                "fr": discs.get("FR", 0),
                "keys": dict(sorted(letters.items())),
            }

        # ---- 5. AOC coverage -------------------------------------------------
        # Two independent tests: every question topic must be declared in the
        # map, and every submitted AOC topic must reach at least one question.
        unmapped = sorted({q.topic for q in (q for st in STAGE_ORDER for q in g.stages[st])
                           if q.topic not in TOPIC_MAP.get(g.grade, {})})
        if unmapped:
            bad("%s: question topics with no AOC source: %s" % (g.grade, ", ".join(unmapped)))
        problems, table = audit_topics(g.grade, g.english_aoc, g.french_aoc)
        for prob in problems:
            bad(prob)
        if not problems and not unmapped:
            ok("all %d submitted AOC topics trace to questions, and every question topic "
               "names its source" % len(table))
        summary[g.grade]["aoc_reach"] = [
            {
                "discipline": k[0],
                "position": k[1],
                "title": v["title"],
                "question_topics": v["question_topics"],
            }
            for k, v in sorted(table.items(), key=lambda kv: (kv[0][0], kv[0][1]))
        ]

    REPORT.append("")
    REPORT.append("=" * 70)
    REPORT.append("TOTAL QUESTIONS: %d across %d grades" % (grand_total, len(grades)))
    REPORT.append("=" * 70)
    if grand_total != 80 * len(grades):
        bad("corpus total %d, expected %d" % (grand_total, 80 * len(grades)))

    text = "\n".join(REPORT)
    print(text)
    print()
    if FAILURES:
        print("RESULT: %d CHECK(S) FAILED" % len(FAILURES))
        for f in FAILURES:
            print("  - " + f)
    else:
        print("RESULT: ALL CHECKS PASSED")

    if args.json:
        with open(args.json, "w", encoding="utf-8") as fh:
            json.dump(
                {
                    "grades": summary,
                    "total_questions": grand_total,
                    "failures": FAILURES,
                    "checks": REPORT,
                },
                fh,
                indent=2,
                ensure_ascii=False,
            )
    return 1 if FAILURES else 0


if __name__ == "__main__":
    raise SystemExit(main())
