"""Item model and shared validation for the Abacus question banks.

An item is a plain dict with a fixed shape:

    {
      "id":        "CI-EN-001",          # stable, unique inside its bank
      "aoc":       "Nombres de 0 à 10",  # exact AOC topic from the submission
      "difficulty":"easy" | "medium" | "hard" | "competition",
      "stem":      "... $3 + 4 = ?$ ...",
      "options":   ["7", "6", "8", "5"],  # exactly four, ordered A-D
      "answer":    "A",
      "solution":  "step-by-step working ...",
      "figure":    ("number_line", {...}) or None,
      "skill":     "one sentence tying the item to the AOC objective",
    }

Validators below are the gate every bank passes before a PDF is produced:
four distinct options, one correct answer that is never revealed by the stem,
balanced maths, a non-empty worked solution, and an AOC that belongs to the
class's approved submission.
"""
from __future__ import annotations

import hashlib
import json
from typing import Dict, List, Sequence

import mathfmt
import re

LETTERS = "ABCD"


class ItemError(ValueError):
    pass


def item(
    ident: str,
    aoc: str,
    difficulty: str,
    stem: str,
    options: Sequence[str],
    answer: str,
    solution: str,
    skill: str,
    figure=None,
) -> Dict:
    return {
        "id": ident,
        "aoc": aoc,
        "difficulty": difficulty,
        "stem": stem,
        "options": list(options),
        "answer": answer,
        "solution": solution,
        "skill": skill,
        "figure": figure,
    }


EQ = re.compile(r"(-?\d+)\s*([+×x*\-−÷/])\s*(-?\d+)\s*=\s*(-?\d+)")


def computed_leak(stem: str) -> List[str]:
    """Raise a flag when the stem already prints the result of its own sum.

    A stem may ask for a value; it may not give it.  Any ``a op b = c`` inside
    the candidate-visible text where ``c`` is the true result is a leak.
    """
    found: List[str] = []
    text = mathfmt.plain(stem)
    for m in EQ.finditer(text):
        a, op, b, c = int(m.group(1)), m.group(2), int(m.group(3)), int(m.group(4))
        try:
            if op in "+":
                truth = a + b
            elif op in "×x*":
                truth = a * b
            elif op in "-−":
                truth = a - b
            elif op == "÷/" and b:
                truth = a // b
            else:
                continue
        except ZeroDivisionError:
            continue
        if truth == c:
            found.append(m.group(0))
    return found


def option_is_owned(stem: str, option: str) -> bool:
    """True when a *long* answer is verbatim in the stem (a real leak)."""
    o = mathfmt.plain(option).strip().lower()
    s = mathfmt.plain(stem).strip().lower()
    if len(o) < 12:
        return False
    return o in s


def validate_bank(bank: Dict, aoc_whitelist: Sequence[str] | None = None) -> List[str]:
    """Return a list of problems; an empty list means the bank is releasable."""
    errors: List[str] = []
    items = bank["items"]
    if len(items) < 200:
        errors.append(f"{bank['class_grade']}/{bank['language']}: only {len(items)} items (need 200)")
    seen_ids: Dict[str, int] = {}
    seen_stems: Dict[str, int] = {}
    allowed = set(aoc_whitelist or [])
    for it in items:
        wid = it["id"]
        seen_ids[wid] = seen_ids.get(wid, 0) + 1
        stem_key = mathfmt.plain(it["stem"]).strip().lower()[:90]
        seen_stems[stem_key] = seen_stems.get(stem_key, 0) + 1
        where = f"{bank['class_grade']}/{it['id']}"
        if len(it["options"]) != 4:
            errors.append(f"{where}: {len(it['options'])} options")
            continue
        if it["answer"] not in LETTERS:
            errors.append(f"{where}: answer must be A-D, got {it['answer']!r}")
        norm = [mathfmt.plain(o).strip().lower() for o in it["options"]]
        if len(set(norm)) != 4:
            errors.append(f"{where}: duplicate option text {it['options']}")
        for j, opt in enumerate(it["options"]):
            if mathfmt.answer_leak(it["stem"], opt):
                errors.append(f"{where}: option {LETTERS[j]} leaks into the stem")
        low = mathfmt.plain(it["stem"]).lower()
        for phrase in mathfmt.PHRASES:
            if phrase in low:
                errors.append(f"{where}: stem contains answer-revealing phrase {phrase!r}")
        for leak in computed_leak(it["stem"]):
            errors.append(f"{where}: stem prints its own result ({leak})")
        for j, opt in enumerate(it["options"]):
            if option_is_owned(it["stem"], opt):
                errors.append(f"{where}: option {LETTERS[j]} repeats a phrase from the stem")
        errors += mathfmt.validate_math(it["stem"], f"{where} stem")
        errors += mathfmt.validate_math(it["solution"], f"{where} solution")
        if len(it["solution"].strip()) < 12:
            errors.append(f"{where}: solution too short to teach")
        if not it["skill"]:
            errors.append(f"{where}: missing skill statement")
        if allowed and it["aoc"] not in allowed:
            errors.append(f"{where}: AOC {it['aoc']!r} is outside the approved submission")
    for wid, count in seen_ids.items():
        if count > 1:
            errors.append(f"{bank['class_grade']}: duplicate item id {wid} x{count}")
    for stem, count in seen_stems.items():
        if count > 1:
            errors.append(f"{bank['class_grade']}: duplicate stem '{stem[:60]}...' x{count}")
    return errors


def bank_checksum(bank: Dict) -> str:
    payload = json.dumps(
        {
            "class": bank["class_grade"],
            "language": bank["language"],
            "items": [
                [it["id"], it["stem"], it["options"], it["answer"]] for it in bank["items"]
            ],
        },
        ensure_ascii=False,
        sort_keys=True,
    )
    return hashlib.sha256(payload.encode()).hexdigest()


def difficulty_counts(items: Sequence[Dict]) -> Dict[str, int]:
    out: Dict[str, int] = {}
    for it in items:
        out[it["difficulty"]] = out.get(it["difficulty"], 0) + 1
    return out


def answer_distribution(items: Sequence[Dict]) -> Dict[str, int]:
    out = {letter: 0 for letter in LETTERS}
    for it in items:
        out[it["answer"]] += 1
    return out
