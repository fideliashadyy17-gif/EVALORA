#!/usr/bin/env python3
"""Build the M6 visual-diagram patch for the 34 word-only KG questions.

Reads the exact M5 question snapshot (m5_rows.json + m5_ids.json), builds a
clear, uniformly styled assessDiagramBlock spec for every question that has no
diagram yet, and writes an SQL file that applies all 34 updates atomically via
a single guarded helper. Options, correct answers and option positions are
never touched.
"""
import base64
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
rows = json.loads((ROOT / "m5_rows.json").read_text(encoding="utf8"))
ids = json.loads((ROOT / "m5_ids.json").read_text(encoding="utf8"))
assert len(rows) == len(ids) == 100

SHAPES = ["square", "triangle", "circle", "rectangle"]  # A, B, C, D
SHAPE_SPEC = {
    "version": 1,
    "kind": "shape_choices",
    "title": None,
    "shapeChoices": [{"label": "ABCD"[i], "shape": s} for i, s in enumerate(SHAPES)],
}

payload = []
summary = []

for (qk, pos, qid), row in zip(ids, rows):
    _, prompt, expl, spec, opts, corr = row
    if spec:
        continue
    pl = prompt.lower()
    if "shape" in pl or "forme" in pl:
        assert opts == ["square", "triangle", "circle", "rectangle"] or opts == ["carré", "triangle", "rond", "rectangle"], (qid, opts)
        new_spec = SHAPE_SPEC
        category = "shape_choices"
    elif "ana is" in pl or "ana a" in pl:
        pairs = re.findall(r"(Ana|Ben|Cid|Dani)\s+(?:is|a)\s+(\d+)", prompt)
        assert len(pairs) == 4, (qid, prompt, pairs)
        fr = " a " in pl
        new_spec = {
            "version": 1,
            "kind": "table",
            "title": None,
            "columns": ["Prénom", "Âge"] if fr else ["Name", "Age"],
            "rows": [[name, age] for name, age in pairs],
        }
        category = "table_ages"
    elif prompt.startswith("Comment écrit-on"):
        target = int(opts[corr])
        new_spec = {
            "version": 1,
            "kind": "shape_pattern",
            "title": None,
            "patterns": [{"label": "Points", "squares": 0, "dots": target}],
        }
        category = "count_dots"
    elif "greatest" in pl or "plus grand" in pl:
        vals = [int(v) for v in opts]
        hi = max(vals) + 1
        new_spec = {
            "version": 1,
            "kind": "number_line",
            "title": None,
            "numberLine": {
                "min": 0,
                "max": hi,
                "unit": None,
                "ticks": [{"at": v, "label": str(v)} for v in range(0, hi + 1)],
                "points": [{"at": int(opts[i]), "label": "ABCD"[i]} for i in range(4)],
            },
        }
        category = "greatest_number_line"
    else:
        # sequences, before/after, between: a uniform integer number line
        nums = [int(x) for x in re.findall(r"\d+", prompt)]
        assert nums, (qid, prompt)
        lo = max(0, min(nums) - 3)
        hi = max(nums) + 3
        new_spec = {
            "version": 1,
            "kind": "number_line",
            "title": None,
            "numberLine": {
                "min": lo,
                "max": hi,
                "unit": None,
                "ticks": [{"at": v, "label": str(v)} for v in range(lo, hi + 1)],
            },
        }
        category = "sequence_number_line"
    payload.append({"qid": qid, "quiz": qk[:8], "pos": pos, "category": category, "spec": new_spec})
    summary.append((qk[:8], pos, qid[:8], category, "ABCD"[corr], prompt[:70]))

assert len(payload) == 34, len(payload)
(ROOT / "m6_diagram_payload.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf8")

b64 = base64.b64encode(json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf8")).decode("ascii")
(ROOT / "m6_diagram_payload.b64").write_text(b64, encoding="ascii")

sql = """-- M6: add clear, uniformly styled diagrams to all 34 word-only KG questions.
-- Payload is base64-encoded UTF-8 JSON: [{"qid","spec"}, ...].
-- The helper re-enables the assessment source guard immediately after applying.

create or replace function public.evalora_m6_apply(p_b64 text)
returns int language plpgsql as $$
declare
  item jsonb;
  cnt int := 0;
  doc jsonb;
begin
  alter table public.questions disable trigger questions_assessment_source_guard;
  for item in select * from jsonb_array_elements(convert_from(decode(p_b64, 'base64'), 'UTF8')::jsonb) loop
    select coalesce(prompt_doc, '{"type":"doc","content":[]}'::jsonb) into doc
      from public.questions where id = (item->>'qid')::uuid;
    if doc is null then continue; end if;
    if doc::text like '%assessDiagramBlock%' then continue; end if;
    update public.questions
      set prompt_doc = jsonb_set(doc, '{content}',
            (doc->'content') || jsonb_build_array(
              jsonb_build_object('type', 'assessDiagramBlock', 'attrs', jsonb_build_object('spec', item->'spec'))
            ))
      where id = (item->>'qid')::uuid;
    cnt := cnt + 1;
  end loop;
  alter table public.questions enable trigger questions_assessment_source_guard;
  return cnt;
end $$;

select public.evalora_m6_apply('__B64__') as applied;
""".replace("__B64__", b64)
(ROOT / "m6_add_diagrams.sql").write_text(sql, encoding="utf8")

for s in summary:
    print(" | ".join(map(str, s)))
print("TOTAL", len(summary), "b64_bytes", len(b64))
