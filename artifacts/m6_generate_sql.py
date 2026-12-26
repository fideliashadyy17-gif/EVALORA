#!/usr/bin/env python3
"""Generate short, copy-safe INSERT statements for the M6 diagram patch."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
payload = json.loads((ROOT / "m6_diagram_payload.json").read_text(encoding="utf8"))
create_stmt = "create table if not exists public.m6_patch_20261225 (qid uuid primary key, spec jsonb not null);"
values = [
    f"('{item['qid']}', '{json.dumps(item['spec'], ensure_ascii=False, separators=(',', ':'))}'::jsonb)"
    for item in payload
]
# One INSERT statement per group of 6 rows (execute_query applies one statement per call).
groups = [create_stmt] + [
    "insert into public.m6_patch_20261225 (qid, spec) values "
    + ", ".join(values[i:i + 6])
    + " on conflict (qid) do update set spec=excluded.spec;"
    for i in range(0, len(values), 6)
]
for gi, g in enumerate(groups):
    (ROOT / f"m6_insert_{gi}.sql").write_text(g + "\n", encoding="utf8")
print("calls", len(groups), "rows", len(values))
for gi, g in enumerate(groups):
    print(gi, len(g))
