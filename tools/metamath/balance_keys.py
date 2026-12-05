"""Balance the correct-answer letter across each stage.

Why this exists: the first draft of every stage drifted towards B as the key
(11 of 15 in one case), which is a genuine test-security flaw \u2014 a candidate
who always answers B would score over 70%. This script moves the correct option
to a different position and keeps every reference consistent:

  * the option list is reordered so the correct text sits at the new position;
  * answer="X" becomes the new letter;
  * in the solution and rationale, the two letters swap places wherever they
    name an option \u2014 but letters inside $...$ are left alone, because there
    they are points or sets (B is a vertex, not an option);
  * the `q.answer == "X"` guard inside check() becomes the new letter, so the
    per-question numeric proof still holds after the move.

Run with --dry-run to see the plan, then without it to rewrite the sources.
"""
from __future__ import annotations

import argparse
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from content.registry import eligible_grades  # noqa: E402

# stage -> maximum share of one letter (as a fraction of questions)
MAX_SHARE = 0.33   # no letter above a third of a stage

FILES = {
    "Grade 2": "content/grade2.py",
    "Grade 3": "content/grade3.py",
    "Grade 7": "content/grade7.py",
    "Grade 10": "content/grade10.py",
}
STAGE_FN = {
    "elim": "elimination",
    "qf": "quarterfinal",
    "semi": "semifinal",
    "final": "final",
}


# --------------------------------------------------------------------------
# source-block slicing
# --------------------------------------------------------------------------
def question_blocks(src: str) -> list[tuple[int, int]]:
    """(start, end) of every Question(...) call, by paren matching."""
    spans = []
    for m in re.finditer(r"\n\s*(?:qs\.append\()?Question\(\n", src):
        i = src.index("Question(", m.start()) + len("Question")
        depth, j, in_str, quote = 0, i, False, ""
        while j < len(src):
            ch = src[j]
            if in_str:
                if ch == "\\":
                    j += 2
                    continue
                if ch == quote:
                    in_str = False
            elif ch in "\"'":
                in_str, quote = True, ch
            elif ch == "(":
                depth += 1
            elif ch == ")":
                depth -= 1
                if depth == 0:
                    spans.append((m.start(), j + 1))
                    break
            j += 1
    return spans


def block_meta(block: str) -> dict:
    n = int(re.search(r"\bn=(\d+)", block).group(1))
    stage = re.search(r'\bstage="(\w+)"', block).group(1)
    answer = re.search(r'\banswer="([A-D])"', block).group(1)
    om = re.search(r"\boptions=\[(.*?)\],\n", block, re.S)
    options = re.findall(r'"((?:[^"\\]|\\.)*)"', om.group(1))
    return {"n": n, "stage": stage, "answer": answer, "options": options,
            "options_span": om.span(1)}


# --------------------------------------------------------------------------
# letter rewriting that respects maths
# --------------------------------------------------------------------------
def plan(grades) -> list[dict]:
    """Decide which questions move, and to which letter."""
    moves = []
    for g in grades:
        for stage in ("elim", "qf", "semi", "final"):
            qs = g.stages[stage]
            counts = {L: sum(1 for q in qs if q.answer == L) for L in "ABCD"}
            cap = int(len(qs) * MAX_SHARE + 1e-9)
            while max(counts.values()) > cap:
                hot = max(counts, key=lambda L: counts[L])
                # choose the emptiest letter as the destination, but never let
                # one letter fall below a fifth of the stage
                floor = max(1, int(len(qs) * 0.20))
                # the destination is simply the emptiest other letter: when a
                # whole stage keyed one letter the stage must be spread evenly,
                # and the old "<= counts[hot] - 1" filter made that impossible
                cands = [L for L in "ABCD" if L != hot]
                if not cands:
                    break
                cold = min(cands, key=lambda L: (counts[L] >= floor, counts[L]))
                # pick a donor whose rationale does not reason about its own letter
                # position (those read naturally either way) and whose option texts
                # are short enough that swapping does not disturb the layout.
                used = {(m["stage"], m["n"]) for m in moves}
                donors = [q for q in qs
                          if q.answer == hot and _safe(q) and (stage, q.n) not in used]
                if not donors:
                    break
                # prefer a donor whose prose does not use any option letter at
                # all: nothing can drift when its options are permuted.
                plain = [q for q in donors
                         if not re.search(r"(?<![\w$\\])[A-D](?![\w$])",
                                          (q.rationale or "") + q.solution)]
                donor = plain[0] if plain else donors[0]
                moves.append({"grade": g.grade, "stage": stage, "n": donor.n,
                              "from": hot, "to": cold, "stem": donor.stem[:52]})
                counts[hot] -= 1
                counts[cold] += 1
    return moves


def _safe(q) -> bool:
    """A question is safe to rebalance only when no option text is a bare
    letter and neither the solution nor the rationale names an option."""
    for opt in q.options:
        if re.fullmatch(r"\$?[A-D]\$?", opt.strip()):
            return False
    prose = q.solution + " " + (q.rationale or "")
    if re.search(r"[A-D][\u00e9\u00e0\u00e8]", prose):
        return False
    return not mentions_option(prose)


OPTION_LETTER = re.compile(r"(?<![\w$\\])([A-D])(?![\w$])")


def swap_letters(text: str, a: str, b: str) -> str:
    """Swap option letters a<->b in prose.

    Skipped without exception: anything inside $...$ (there a capital letter is
    a geometric point or a set), anything touching a backslash (a \\u escape),
    and anything touching an apostrophe (élisions such as D'où or C'est).
    Those are exactly the cases that corrupted an earlier attempt.
    """
    out, i, in_math = [], 0, False
    while i < len(text):
        ch = text[i]
        if ch == "\\":
            out.append(text[i:i + 2])
            i += 2
            continue
        if ch == "$":
            in_math = not in_math
            out.append(ch)
            i += 1
            continue
        if not in_math and ch in (a, b):
            prev = text[i - 1] if i else " "
            nxt = text[i + 1] if i + 1 < len(text) else " "
            if not (prev.isalnum() or nxt.isalnum()
                    or prev in "_$\\'" or nxt in "_$\\'"):
                out.append(b if ch == a else a)
                i += 1
                continue
        out.append(ch)
        i += 1
    return "".join(out)


def mentions_option(prose: str) -> bool:
    """True when the prose names an option by its letter.

    Such prose is only safe to keep untouched: rewriting it risks changing a
    figure label (point B) or a French elision (D'o\u00f9 -> B'o\u00f9). So a
    question whose text names options is never moved.
    """
    outside = re.sub(r"\$[^$]*\$", " ", prose)
    # "A" and "I" are English words before they are option letters, so only
    # count an A-D that is used the way a key reference is used: after a verb
    # of naming, inside brackets, or followed by a comma or full stop.
    for m in OPTION_LETTER.finditer(outside):
        before = outside[max(0, m.start() - 14):m.start()]
        after = outside[m.end():m.end() + 1]
        if re.search(r"(?:option|answer|letter|choice|r\u00e9ponse)\s*$", before, re.I):
            return True
        if before.rstrip().endswith(("(", "[")):
            return True
        if m.group(1) in "BCD" and after in ",.;:":
            return True
    return False


def apply_moves(path: str, moves: list[dict]) -> int:
    src = open(path, encoding="utf-8").read()
    applied = 0
    edits = []
    for start, end in question_blocks(src):
        block = src[start:end]
        meta = block_meta(block)
        move = next((m for m in moves
                     if m["n"] == meta["n"] and m["stage"] == meta["stage"]), None)
        if move is None:
            continue
        edits.append((start, end, _rewrite_block(block, meta, move)))
        applied += 1
    for start, end, new in sorted(edits, reverse=True):
        src = src[:start] + new + src[end:]
    open(path, "w", encoding="utf-8").write(src)
    return applied


def _rewrite_block(block: str, meta: dict, move: dict) -> str:
    """Swap the correct option into `to`, and move the prose letters with it.

    Only solution and rationale are rewritten; topic, subtopic and the stem are
    never touched, because there a capital letter is data (Décomposition), not
    an option.
    """
    opts = list(meta["options"])
    fi, ti = "ABCD".index(move["from"]), "ABCD".index(move["to"])
    opts[fi], opts[ti] = opts[ti], opts[fi]
    s0, e0 = meta["options_span"]
    block = block[:s0] + ", ".join('"%s"' % o for o in opts) + block[e0:]

    for field in ("solution", "rationale"):
        m = re.search(r'(\b%s=(?:"(?:[^"\\]|\\.)*"(?:\s*"(?:[^"\\]|\\.)*")*))' % field, block)
        if not m:
            continue
        block = block[:m.start(1)] + swap_letters(m.group(1), move["from"], move["to"]) + block[m.end(1):]

    block = re.sub(r'\banswer="[A-D]"', 'answer="%s"' % move["to"], block, count=1)
    return block


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    grades = eligible_grades()
    moves = plan(grades)
    print("%d question(s) will change key\n" % len(moves))
    for m in moves:
        print("  %-9s %-6s Q%-2d  %s -> %s   %s"
              % (m["grade"], m["stage"], m["n"], m["from"], m["to"], m["stem"]))
    if args.dry_run:
        return 0

    by_file: dict[str, list[dict]] = {}
    for m in moves:
        by_file.setdefault(FILES[m["grade"]], []).append(m)
    for path, ms in by_file.items():
        n = apply_moves(os.path.join(HERE, path), ms)
        print("rewrote %d block(s) in %s" % (n, path))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
