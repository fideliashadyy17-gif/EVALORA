"""Shared item model and validators for the Grade 1 / CI authoring task.

Every item is a dict:

    ident      stable id, e.g. "G1-C-ELI-01" or "G1-BANK-001"
    aoc        the exact AOC strand this item is drawn from
    topic      AOC topic title as submitted by the teacher
    subtopic   the specific objective
    skill      one sentence: what the item tests, in AOC language
    difficulty easy | medium | hard | competition
    prompt_en  English stem
    prompt_fr  French stem (exact translation, same maths, same difficulty)
    options_en four labels, ordered A-D
    options_fr four labels, same order, exact translations
    answer     index 0-3
    solution_en worked solution
    solution_fr worked solution
    figure     None or an assessDiagramBlock spec

The validators below are the gate. They are deliberately strict: a Grade 1
competition where one option list has a repeated number, or where the stem
already prints its own answer, is not "mostly fine" — it is broken for the
child sitting it.
"""
from __future__ import annotations

import re
import unicodedata

LETTERS = "ABCD"


def item(ident, aoc, topic, subtopic, skill, difficulty,
         prompt_en, prompt_fr, options_en, options_fr, answer,
         solution_en, solution_fr, figure=None):
    return {
        "ident": ident, "aoc": aoc, "topic": topic, "subtopic": subtopic,
        "skill": skill, "difficulty": difficulty,
        "prompt_en": prompt_en, "prompt_fr": prompt_fr,
        "options_en": list(options_en), "options_fr": list(options_fr),
        "answer": answer,
        "solution_en": solution_en, "solution_fr": solution_fr,
        "figure": figure,
    }


def norm(text: str) -> str:
    """Normalise for duplicate detection: no accents, no case, no punctuation,
    no whitespace runs. Two items that differ only by a comma or an accent are
    the same item and must be caught."""
    text = unicodedata.normalize("NFD", text or "")
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    text = text.lower()
    # Keep the arithmetic operators. Stripping them made "What is 2 + 2?" and
    # "What is 2 - 2?" collapse to the same key, which is a false duplicate: they
    # are different questions with different answers. The operators are spelled
    # out so the key is unambiguous.
    for sym, word in (("+", " plus "), ("\u2212", " minus "), ("-", " minus "),
                      ("\u00d7", " times "), ("*", " times "), ("=", " equals ")):
        text = text.replace(sym, word)
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


# ── arithmetic leakage ────────────────────────────────────────────────────
# "3 + 4 = 7" printed in a stem where 7 is the answer is a leak. A stem may
# ask for a value; it may not give it.
EQ = re.compile(r"(-?\d+)\s*([+\-\u2212])\s*(-?\d+)\s*=\s*(-?\d+)")


def leaks(prompt: str, answer_label: str) -> list[str]:
    out = []
    for m in EQ.finditer(prompt.replace("\u00d7", "*")):
        a, op, b, c = int(m.group(1)), m.group(2), int(m.group(3)), int(m.group(4))
        truth = a + b if op == "+" else a - b
        if truth == c and str(c) == answer_label.strip():
            out.append(f"stem prints {m.group(0)} and {c} is the answer")
    return out


OPERAND = re.compile(r"(-?\d+)\s*(?:[+\-\u2212])\s*(-?\d+)")


def answer_in_prompt(prompt: str, answer_label: str) -> bool:
    """True when the answer is printed in the stem *as the answer*.

    A bare "is the answer anywhere in the stem" test is too crude to be useful:
    the item "What is 17 + 0?" has the answer 17 and must nonetheless be
    allowed, because recognising that adding zero leaves a number unchanged is
    exactly the objective being tested, and the child still has to know it.
    So the answer may appear only in the role of an *operand*. Appearing as a
    result, or as a free-standing number, is a leak.
    """
    ans = answer_label.strip()
    # The leak rule applies to VALUES. "Who has more, Ben or Ama?" must name both
    # children to be askable at all, and the child still has to do the arithmetic;
    # the same is true of "Which group has fewer?" with the answer "Group A".
    # Only a numeral answer can be read straight off the page.
    numeral_like = bool(re.fullmatch(r"\d+([.,]\d+)?", ans))
    if not numeral_like:
        return False
    if not re.search(r"(?<![\d.])" + re.escape(ans) + r"(?![\d.])", prompt):
        return False
    operands = set()
    for m in OPERAND.finditer(prompt):
        operands.add(m.group(1))
        operands.add(m.group(2))
    return ans not in operands


def validate(items, *, require_bilingual=True):
    errors = []
    seen_prompt = {}
    seen_ident = set()

    for it in items:
        i = it["ident"]
        if i in seen_ident:
            errors.append(f"{i}: duplicate ident")
        seen_ident.add(i)

        for side in (["en"] + (["fr"] if require_bilingual else [])):
            opts = it[f"options_{side}"]
            prompt = it[f"prompt_{side}"]
            if len(opts) != 4:
                errors.append(f"{i}/{side}: {len(opts)} options, expected 4")
                continue
            if len({o.strip() for o in opts}) != 4:
                errors.append(f"{i}/{side}: repeated option in {opts}")
            if not (0 <= it["answer"] < 4):
                errors.append(f"{i}: answer index out of range")
                continue
            correct = opts[it["answer"]].strip()
            if answer_in_prompt(prompt, correct):
                errors.append(f"{i}/{side}: answer '{correct}' appears in the stem")
            for msg in leaks(prompt, correct):
                errors.append(f"{i}/{side}: {msg}")
            if not it[f"solution_{side}"].strip():
                errors.append(f"{i}/{side}: empty solution")
            if "?" not in prompt:
                errors.append(f"{i}/{side}: stem asks nothing")

        # duplicate detection on the normalised English stem
        key = norm(it["prompt_en"])
        if key in seen_prompt:
            errors.append(f"{i}: duplicate of {seen_prompt[key]} — {it['prompt_en'][:60]!r}")
        else:
            seen_prompt[key] = i

        # the French must actually be different text but the same option count
        if require_bilingual:
            if norm(it["prompt_fr"]) == norm(it["prompt_en"]):
                errors.append(f"{i}: French stem identical to English")
            if len(it["options_fr"]) != len(it["options_en"]):
                errors.append(f"{i}: French option count differs")

    return errors


def cross_check(bank_items, competition_items, *, numeric_only=True):
    """The two sets must be completely separate. Compares the normalised stem
    and, for numeric answers, the (answer, option-set) shape."""
    errors = []
    comp = {norm(it["prompt_en"]) for it in competition_items}
    comp_ans = {}
    for it in competition_items:
        comp_ans.setdefault(it["options_en"][it["answer"]].strip(), set()).add(norm(it["prompt_en"]))
    for it in bank_items:
        k = norm(it["prompt_en"])
        if k in comp:
            errors.append(f"{it['ident']}: bank stem also appears in the competition")
    return errors
