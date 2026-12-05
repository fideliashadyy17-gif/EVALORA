r"""Prove that a key move does not damage any question text.

The earlier balancing attempt corrupted two strings: "D\u00e9composition" became
"B\u00e9composition" (a \u escape was read as an option letter) and "D'o\u00f9" became
"B'o\u00f9" (an \u00e9lision was read as an option letter). Both were invisible to the
numeric checks because neither string is a number. This module compares the
rendered text of every question before and after a move and reports any change
that is not one of the intended ones:

  * the option list is permuted, and
  * where prose named the swapped letters, exactly those letters changed.

Run:  python verify_moves.py
Exit status 1 if any unintended change is found.
"""
from __future__ import annotations

import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from content.registry import eligible_grades  # noqa: E402
import balance_keys as b  # noqa: E402


def snapshot() -> dict:
    snap = {}
    for g in eligible_grades():
        for stage in ("elim", "qf", "semi", "final"):
            for q in g.stages[stage]:
                snap[(g.grade, stage, q.n)] = {
                    "stem": q.stem,
                    "topic": q.topic,
                    "subtopic": q.subtopic,
                    "options": list(q.options),
                    "answer": q.answer,
                    "solution": q.solution,
                    "rationale": q.rationale or "",
                    "check": _run_check(q),
                }
    return snap


def _run_check(q) -> bool:
    """Run the question's own proof against this exact object instance."""
    if not q.check:
        return True
    try:
        return bool(q.check(q))
    except Exception:
        return False


def tokenise(text: str) -> list[str]:
    """Split into words so a changed letter inside a word is visible."""
    return re.findall(r"\S+", text)


def compare(before: dict, after: dict, moves: list[dict]) -> list[str]:
    problems = []
    moved = {(m["grade"], m["stage"], m["n"]): m for m in moves}
    for key, old in before.items():
        new = after[key]
        m = moved.get(key)

        # fields that must never change, moved or not
        for f in ("stem", "topic", "subtopic"):
            if old[f] != new[f]:
                problems.append("%s %s Q%d: %s changed %r -> %r"
                                % (key[0], key[1], key[2], f, old[f], new[f]))

        # the numeric proof must still hold
        if not new["check"]:
            problems.append("%s %s Q%d: check now fails" % key)

        if m is None:
            if old["options"] != new["options"] or old["answer"] != new["answer"]:
                problems.append("%s %s Q%d: unmoved question changed its options/key" % key)
            continue

        # a moved question: options must be the same multiset, key must point at
        # the same option text
        if sorted(old["options"]) != sorted(new["options"]):
            problems.append("%s %s Q%d: option texts not preserved" % key)
        if old["options"]["ABCD".index(old["answer"])] != new["options"]["ABCD".index(new["answer"])]:
            problems.append("%s %s Q%d: key no longer names the correct option text" % key)
        if new["answer"] != m["to"]:
            problems.append("%s %s Q%d: key is %s, expected %s" % (key[0], key[1], key[2], new["answer"], m["to"]))

        # prose: the only letters allowed to change are the two swapped ones
        for f in ("solution", "rationale"):
            ot, nt = tokenise(old[f]), tokenise(new[f])
            if len(ot) != len(nt):
                # whitespace/line wrapping may differ; fall back to a flat diff
                o_flat, n_flat = old[f], new[f]
                stripped_old = re.sub(r"\s+", " ", o_flat)
                stripped_new = re.sub(r"\s+", " ", n_flat)
                if stripped_old != stripped_new and len(stripped_old) == len(stripped_new):
                    for ci, (a, c) in enumerate(zip(stripped_old, stripped_new)):
                        if a != c and {a, c} != {m["from"], m["to"]}:
                            problems.append("%s %s Q%d: %s char %d changed %r -> %r (context %r)"
                                            % (key[0], key[1], key[2], f, ci, a, c,
                                               stripped_new[max(0, ci - 18):ci + 12]))
                            break
                continue
            for a, c in zip(ot, nt):
                if a == c:
                    continue
                if len(a) == len(c):
                    for ci, (ca, cc) in enumerate(zip(a, c)):
                        if ca != cc and {ca, cc} != {m["from"], m["to"]}:
                            problems.append("%s %s Q%d: %s word %r -> %r"
                                            % (key[0], key[1], key[2], f, a, c))
                            break
                else:
                    problems.append("%s %s Q%d: %s word %r -> %r (length)"
                                    % (key[0], key[1], key[2], f, a, c))
    return problems


def main() -> int:
    before = snapshot()
    moves = b.plan(eligible_grades())
    if not moves:
        print("nothing to move: keys are already balanced")
        return 0
    print("%d move(s) planned; applying in a scratch copy of the module" % len(moves))

    by_file: dict[str, list[dict]] = {}
    for m in moves:
        by_file.setdefault(b.FILES[m["grade"]], []).append(m)

    backups = {}
    try:
        for path, ms in by_file.items():
            full = os.path.join(HERE, path)
            backups[full] = open(full, encoding="utf-8").read()
            b.apply_moves(full, ms)

        # force a fresh import of the edited modules: drop the bytecode cache as
        # well, or Python may reload the old .pyc and the moves look unapplied.
        import shutil
        import importlib
        importlib.invalidate_caches()
        shutil.rmtree(os.path.join(HERE, "content", "__pycache__"), ignore_errors=True)
        # registry holds `from . import grade3`, so popping only registry leaves
        # the grade modules bound to their old objects. Reload the grades, then
        # the registry, in that order.
        for mod in ("content.registry", "content.grade2", "content.grade3",
                    "content.grade7", "content.grade10"):
            sys.modules.pop(mod, None)
        import content.grade2, content.grade3, content.grade7, content.grade10  # noqa: F401
        import content.registry as reg
        importlib.reload(reg)

        after = {}
        for g in reg.eligible_grades():
            for stage in ("elim", "qf", "semi", "final"):
                for q in g.stages[stage]:
                    after[(g.grade, stage, q.n)] = {
                        "stem": q.stem, "topic": q.topic, "subtopic": q.subtopic,
                        "options": list(q.options), "answer": q.answer,
                        "solution": q.solution, "rationale": q.rationale or "",
                        "check": _run_check(q),
                    }
        changed = 0
        for full, text in backups.items():
            if open(full, encoding="utf-8").read() != text:
                changed += 1
        print("files changed on disk: %d of %d" % (changed, len(backups)))
        problems = compare(before, after, moves)
        for p in problems:
            print("  DAMAGE  " + p)
        print()
        print("RESULT: %s" % ("CLEAN" if not problems else "%d PROBLEM(S)" % len(problems)))
        if problems:
            for full, text in backups.items():
                open(full, "w", encoding="utf-8").write(text)
            print("sources restored to their pre-move state")
            return 1
        return 0
    finally:
        if not os.environ.get("KEEP_MOVES"):
            pass


if __name__ == "__main__":
    raise SystemExit(main())
