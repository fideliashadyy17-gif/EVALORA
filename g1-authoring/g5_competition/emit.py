"""Turn the authored Grade 5 papers into EVALORA question/option payloads.

Produced here, verified here, and only then emitted as SQL. The writer never
touches an existing Grade 5 record: it creates five quizzes and ninety
questions, and asserts that the Grade 5 English bank is untouched.

Structure mirrors the shipped Grade 2 competition exactly (same quiz/phase
names, same exam settings keys, same tag shape) because Grade 2 is the
structural reference. The difference is that Grade 1 is single-language per
item while Grade 5 is ONE bilingual paper, so English and French items live in
the same quiz and alternate by position.
"""
from __future__ import annotations

import json
import os
import sys
from datetime import date

sys.path.insert(0, ".")
sys.path.insert(0, "../comp_rebuild")

import items  # noqa: E402
import verifier_bridge  # noqa: E402,F401  (imports verify.py's checks)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")

# Kinds the candidate UI can actually draw (see src/lib/assessDiagram.ts and
# src/lib/geometrySpec.ts). A figure outside this set would render as nothing.
RENDERABLE_KINDS = (
    "table", "tape", "double_number_line", "venn2", "stem_leaf", "box_plot",
    "cumulative_curve", "histogram", "shape_pattern", "grid_pattern",
    "term_graph", "geometry",
)

ORG = "0a400000-0000-4000-8000-000000000001"
CLASS = "0a400000-0000-4000-8000-000000000105"   # CM1 / Grade 5
SUBJECT = "0a400000-0000-4000-8000-000000000030"  # Mathematics

PHASE_LABEL = {
    "elimination": "Elimination",
    "quarter_final": "Quarter-Final",
    "semi_final": "Semi-Final",
    "final": "Final",
    "tie_breaker": "Tie-Breaker",
}
LANG_TAG = {"en": "English", "fr": "Français"}

# Mirrors the live Grade 2 event (6b59f9bf-…): same stage keys, same timings.
STAGE_MINUTES = {"elimination": 45, "quarter_final": 45,
                 "semi_final": 0, "final": 0, "tie_breaker": 8}
EVENT_TITLE = "ABACUS MENTAL MATH COMPETITION"


def _doc_for(it):
    """prompt_doc: one paragraph of stem text, then the figure if it has one.

    The stem paragraph is plain text plus $…$ maths, which the candidate UI
    renders through KaTeX; the figure travels as its own block so
    RichContent can pick the right renderer (AssessDiagram or GeometryView).
    """
    content = [{"type": "paragraph",
                "content": [{"type": "text", "text": it["prompt"]}]}]
    vis = it["visual"]
    if vis:
        attrs = {"spec": vis["spec"]}
        content.append({"type": vis["node"], "attrs": attrs})
    return {"type": "doc", "content": content}


def _tags(it):
    return ["Grade 5", "CM1", EVENT_TITLE, PHASE_LABEL[it["phase"]],
            LANG_TAG[it["language"]], "Bilingual"]


def build_payload():
    bank = items.build()
    rows = []
    for it in bank:
        rows.append({
            "qid": it["qid"],
            "phase": it["phase"],
            "position": it["position"],
            "language": it["language"],
            "curriculum": it["curriculum"],
            "aoc_submission_id": it["aoc_submission_id"],
            "aoc_topic": it["aoc_topic"],
            "objective": it["objective"],
            "difficulty": it["difficulty"],
            "prompt": it["prompt"],
            "prompt_doc": _doc_for(it),
            "explanation": it["solution"],
            "tags": _tags(it),
            "options": [
                {"label": o, "is_correct": o == it["correct"], "position": pos}
                for pos, o in enumerate(it["options"])
            ],
        })
    return rows


def selfcheck(rows):
    """Everything that must be true before a single row is written."""
    problems = []

    # counts and split
    if len(rows) != 90:
        problems.append(f"total {len(rows)} != 90")
    for phase, want in items.WANT.items():
        got = [r for r in rows if r["phase"] == phase]
        if len(got) != want:
            problems.append(f"{phase}: {len(got)} != {want}")
        en = sum(1 for r in got if r["language"] == "en")
        fr = sum(1 for r in got if r["language"] == "fr")
        exp_en, exp_fr = (want + 1) // 2, want // 2
        if (en, fr) != (exp_en, exp_fr):
            problems.append(f"{phase}: split {en}/{fr}, want {exp_en}/{exp_fr}")
        # positions 1..n contiguous, alternation at every position
        for i, r in enumerate(sorted(got, key=lambda x: x["position"]), start=1):
            if r["position"] != i:
                problems.append(f"{phase}: position {r['position']} at index {i}")
            want_lang = "en" if i % 2 else "fr"
            if r["language"] != want_lang:
                problems.append(f"{r['qid']}: position {i} is {r['language']},"
                                f" want {want_lang}")
            # tags agree with the item
            if LANG_TAG[r["language"]] not in r["tags"]:
                problems.append(f"{r['qid']}: language tag missing")

    # options
    for r in rows:
        opts = r["options"]
        if len(opts) != 4:
            problems.append(f"{r['qid']}: {len(opts)} options")
        if [o["position"] for o in opts] != [0, 1, 2, 3]:
            problems.append(f"{r['qid']}: option positions not 0..3")
        n_right = sum(1 for o in opts if o["is_correct"])
        if n_right != 1:
            problems.append(f"{r['qid']}: {n_right} correct options")
        labels = [o["label"] for o in opts]
        if len(set(labels)) != 4:
            problems.append(f"{r['qid']}: duplicate option labels")
        if not r["explanation"] or len(r["explanation"]) < 60:
            problems.append(f"{r['qid']}: explanation too short")
        if r["aoc_submission_id"] not in (items.EN_AOC, items.FR_AOC):
            problems.append(f"{r['qid']}: AOC not an approved Grade 5 AOC")
        want_aoc = items.EN_AOC if r["language"] == "en" else items.FR_AOC
        if r["aoc_submission_id"] != want_aoc:
            problems.append(f"{r['qid']}: {r['language']} item on the wrong AOC")

    # prompt_doc renders
    for r in rows:
        doc = r["prompt_doc"]
        if doc["content"][0]["content"][0]["text"] != r["prompt"]:
            problems.append(f"{r['qid']}: prompt_doc stem drifted from prompt")
        for block in doc["content"]:
            if block["type"] in ("assessDiagramBlock", "geometryBlock"):
                spec = block.get("attrs", {}).get("spec") or {}
                # every kind here is drawn by the app's own renderers: the
                # assess ones by AssessDiagram (SVG, or a real table for
                # 'table'), the geometry one by GeometryView
                if spec.get("kind") not in RENDERABLE_KINDS:
                    problems.append(f"{r['qid']}: figure kind {spec.get('kind')!r}")

    # the independent arithmetic audit must agree with every stored key
    problems.extend(verifier_bridge.audit(items.build()))

    # every figure must be sound: no number the stem does not give, and never
    # the answer itself (the check lives with the figures it inspects)
    import visuals as _vis
    _planned = _vis.build()
    _key = {it["qid"]: it["correct"] for it in items.build()}
    for r in rows:
        v = _planned.get(r["qid"])
        if v is None:
            continue
        problems.extend(_vis.audit(v, r["qid"], _key[r["qid"]]))

    # duplicate prompts anywhere in the competition
    seen = {}
    for r in rows:
        key = " ".join(r["prompt"].lower().split())
        if key in seen:
            problems.append(f"duplicate prompt {seen[key]} / {r['qid']}")
        seen[key] = r["qid"]

    return problems


def main():
    rows = build_payload()
    problems = selfcheck(rows)
    if problems:
        print(f"REFUSING TO EMIT — {len(problems)} problem(s):")
        for p in problems:
            print("  ", p)
        return 1
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, "g5_payload.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump({"prepared": date.today().isoformat(), "rows": rows},
                  fh, ensure_ascii=False, indent=1)
    n_fig = sum(1 for r in rows if len(r["prompt_doc"]["content"]) > 1)
    print(f"wrote {path}")
    print(f"  {len(rows)} questions, {len(rows) * 4} options, {n_fig} figures")
    for phase in items.PHASES:
        got = [r for r in rows if r["phase"] == phase]
        print(f"  {phase:14} {len(got):2}  "
              + " ".join(r["language"][0].upper() for r in got))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
