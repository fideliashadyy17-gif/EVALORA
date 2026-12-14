"""Dump the arranged Grade 10 paper to the JSON shape the render harnesses expect."""
"""Project the arranged Grade 10 paper into the JSON shape the JS suites consume.

The suites must build this themselves so they are hermetic: nothing is read from
/tmp, and the paper comes from the same schema the migration was generated from.

Usage: python3 scripts/abacus-rebuild/dump_bank.py <output.json>
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import build
import schema
from schema import arrange, item_language, options_for
from grade10_figures import attach_figures

CLS = "Grade 10 — MYP 5"
ph = build.load()[CLS]

LETTERS = "ABCD"
out = []
for phase in schema.PHASES:
    p = attach_figures(arrange(ph[phase]))
    plan = schema.seq_langs((CLS, phase))
    for idx, it in enumerate(p.items, 1):
        slot = schema.SLOT_PLAN[idx - 1]
        opts = [
            {"label": LETTERS[pos], "text": text, "correct": correct}
            for pos, (text, correct) in enumerate(options_for(it, slot))
        ]
        assert [o for o in opts if o["correct"]] == [
            {"label": LETTERS[slot], "text": it.answer, "correct": True}
        ]
        out.append({
            "phase": phase,
            "position": idx,
            "lang": item_language(it),
            "plan_lang": plan[idx - 1],
            "aoc": it.aoc,
            "difficulty": it.difficulty,
            "topic": it.topic,
            "stem": it.stem,
            "prompt_doc": schema.prompt_doc(it),
            "options": opts,
            "answer_letter": LETTERS[slot],
            "figure": it.figure,
            "explanation": it.explanation,
        })

out_path = sys.argv[1] if len(sys.argv) > 1 else '/tmp/g10_bank.json'
with open(out_path, 'w', encoding='utf-8') as fh:
    json.dump(out, fh, ensure_ascii=False, indent=1)
print(f"wrote {len(out)} items, {sum(1 for o in out if o['figure'])} with figures")
print("letters:", "".join(o["answer_letter"] for o in out))
