"""Compile the 90 authored questions into the exact JSON the database stores.

Output: ``out/questions.json`` — one record per question, already shaped like
``public.questions`` / ``public.question_options`` rows so the importer does no
interpretation of its own.

The RichDoc shape matches what the live Grade 1 paper already uses:
``{type:"doc", content:[{type:"paragraph", …}, {type:"assessDiagramBlock",
attrs:{spec}}]}``.  Geometry option art uses ``geometryBlock`` the same way.
"""
from __future__ import annotations

import hashlib
import json
import os

import eli, fin, lib, qf, sf, tb

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")

PHASES = [
    ("elimination", "Elimination", eli),
    ("quarter_final", "Quarter-Final", qf),
    ("semi_final", "Semi-Final", sf),
    ("final", "Final", fin),
    ("tie_breaker", "Tie-Breaker", tb),
]

AOC = {
    "en": "17785358-6528-40ee-aab2-6245ae8508ea",
    "fr": "baacf696-883d-4042-b8f7-91f557ae778b",
}
CURRICULUM = {"en": "english", "fr": "beninese"}


def text_node(text, bold=False):
    node = {"type": "text", "text": text}
    if bold:
        node["marks"] = [{"type": "bold"}]
    return node


def prompt_doc(it):
    """Stem paragraph, then the question's visual (if it has one)."""
    content = [{"type": "paragraph", "content": [text_node(it["prompt"])]}]
    if it["visual"]:
        content.append({"type": "assessDiagramBlock",
                        "attrs": {"spec": it["visual"]}})
    return {"type": "doc", "content": content}


def option_doc(spec):
    return {"type": "doc", "content": [{"type": "geometryBlock", "attrs": {"spec": spec}}]}


def build():
    os.makedirs(OUT, exist_ok=True)
    records, all_items = [], []

    for key, label, module in PHASES:
        items = sorted(module.items(), key=lambda i: i["position"])
        for it in items:
            it["phase_label"] = label
            all_items.append(it)
            opts = []
            for idx, opt in enumerate(it["options"]):
                opts.append({
                    "label": opt,
                    "position": idx + 1,
                    "is_correct": idx == it["answer"],
                    "content_doc": (option_doc(it["option_docs"][idx])
                                    if it["option_docs"] else None),
                })
            records.append({
                "qid": it["qid"],
                "phase": key,
                "phase_label": label,
                "position": it["position"],
                "language": it["lang"],
                "curriculum": CURRICULUM[it["lang"]],
                "aoc_submission_id": AOC[it["lang"]],
                "aoc_topic": it["topic"],
                "objective": it["objective"],
                "difficulty": it["difficulty"],
                "prompt": it["prompt"],
                "prompt_doc": prompt_doc(it),
                "solution": it["solution"],
                "answer_index": it["answer"],
                "answer_label": it["options"][it["answer"]],
                "options": opts,
                "tags": ["Grade 1", "CI", "Abacus Mental Math Competition", label,
                         "English" if it["lang"] == "en" else "Français"],
            })

    problems = lib.validate(all_items)
    for key, _label, _m in PHASES:
        n = {"tie_breaker": 10}.get(key, 20)
        problems += lib.check_phase_order(all_items, key, n)
    if problems:
        raise SystemExit("refusing to build:\n  " + "\n  ".join(problems))

    path = os.path.join(OUT, "questions.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(records, fh, ensure_ascii=False, indent=1)
    digest = hashlib.sha256(open(path, "rb").read()).hexdigest()

    print("wrote %s" % path)
    print("questions %d  options %d  sha256 %s"
          % (len(records), sum(len(r["options"]) for r in records), digest[:16]))
    per = {}
    for r in records:
        per.setdefault(r["phase"], []).append(r["language"])
    for key, _l, _m in PHASES:
        got = " ".join("E" if x == "en" else "F" for x in per[key])
        print("%-14s %2d  %s" % (key, len(per[key]), got))
    return records


if __name__ == "__main__":
    build()
