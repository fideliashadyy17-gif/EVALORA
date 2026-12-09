#!/usr/bin/env python3
"""Apply the rebuilt Abacus papers to the database through the REST API.

`supabase/migrations/20261210101000_abacus_comp_rebuild.sql` is the record of
what this writes; both are generated from the same item bank. The script exists
because 460 questions with 1 840 options cannot be pasted through an interactive
SQL console, while PostgREST accepts them as idempotent upserts.

Same guarantees as the SQL:
  * every row is new (deterministic id, `on conflict do update`), so no existing
    question, option, attempt or answer is ever edited;
  * the paper a phase slot now points at is `md5('evalora:abacus:rebuild:paper:'
    || slot_id)`, computed here with the same MD5 the migration uses, so both
    paths address the same rows;
  * a link on a new paper that this rebuild does not own is removed, leaving
    every other paper untouched.

Usage:
    SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python3 scripts/abacus-rebuild/apply.py
    ... --dry-run     # print what would be written, touch nothing
"""

from __future__ import annotations

import argparse
import hashlib
import importlib
import json
import os
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from schema import (  # noqa: E402
    AOC, CLASS_IDS, PHASES, SLOT_PLAN, arrange, doc, item_id, item_language,
    label, option_id, options_for, para, prompt_doc,
)

ORG_ID = "0a400000-0000-4000-8000-000000000001"
SUBJECT_ID = "0a400000-0000-4000-8000-000000000030"
EVENTS = (
    "ABACUS MENTAL MATH COMPETITION",
    "ABACUS MENTAL MATH COMPETITION — GRADE 9",
)
BANK_MODULES = (
    ("grade2", "GRADE2", "CP"),
    ("grade3", "GRADE3", "CE1"),
    ("grade7", "GRADE7", "Grade 7 — MYP 2"),
    ("grade9", "GRADE9", "Grade 9 — MYP 4"),
    ("grade10", "GRADE10", "Grade 10 — MYP 5"),
)


def as_uuid(digest_hex: str) -> str:
    """Format a 32-hex MD5 digest the way `::uuid` does in Postgres."""
    h = digest_hex
    return f"{h[0:8]}-{h[8:12]}-{h[12:16]}-{h[16:20]}-{h[20:32]}"


def md5_uuid(text: str) -> str:
    return as_uuid(hashlib.md5(text.encode()).hexdigest())


def load_bank() -> dict:
    out: dict[str, dict] = {}
    for module_name, attr, cls in BANK_MODULES:
        try:
            module = importlib.import_module(module_name)
        except ModuleNotFoundError:
            continue
        out[cls] = getattr(module, attr)
    return out


class Rest:
    def __init__(self, url: str, key: str) -> None:
        self.url = url.rstrip("/") + "/rest/v1"
        self.key = key

    def request(self, method: str, path: str, body=None, prefer: str | None = None):
        data = None if body is None else json.dumps(body).encode()
        headers = {
            "apikey": self.key,
            "authorization": f"Bearer {self.key}",
            "content-type": "application/json",
        }
        if prefer:
            headers["prefer"] = prefer
        req = urllib.request.Request(self.url + path, data=data, headers=headers, method=method)
        delay = 1.0
        for attempt in range(6):
            try:
                with urllib.request.urlopen(req, timeout=180) as response:
                    raw = response.read().decode()
                    return json.loads(raw) if raw else None
            except urllib.error.HTTPError as error:
                detail = error.read().decode()[:1200]
                if error.code in (429, 500, 502, 503, 504) and attempt < 5:
                    time.sleep(delay)
                    delay *= 2
                    continue
                raise RuntimeError(f"{method} {path} -> {error.code}: {detail}") from None
            except urllib.error.URLError:
                if attempt < 5:
                    time.sleep(delay)
                    delay *= 2
                    continue
                raise
        raise RuntimeError(f"{method} {path}: out of retries")

    def select(self, table: str, query: str):
        return self.request("GET", f"/{table}?{query}") or []

    def upsert(self, table: str, rows: list[dict], on_conflict: str = "id") -> None:
        if not rows:
            return
        # merge-duplicates is `on conflict ... do update`; only the columns in
        # the payload are written.
        self.request(
            "POST",
            f"/{table}?on_conflict={on_conflict}",
            rows,
            prefer="resolution=merge-duplicates,return=minimal",
        )

    def delete(self, table: str, query: str) -> None:
        self.request("DELETE", f"/{table}?{query}", prefer="return=minimal")


def build_payloads(classes: dict) -> list[dict]:
    out = []
    for cls, phases in classes.items():
        for phase_key in PHASES:
            phase = phases.get(phase_key)
            if phase is None:
                continue
            phase = arrange(phase)
            questions, options, links = [], [], []
            for index, item in enumerate(phase.items):
                lang = item_language(item)
                slot_index = SLOT_PLAN[index % len(SLOT_PLAN)]
                seed = item_id(cls, phase_key, index)
                qid = as_uuid(seed)
                questions.append({
                    "id": qid,
                    "organization_id": ORG_ID,
                    "type": "single_choice",
                    "prompt": item.stem,
                    "explanation": item.explanation,
                    "points": 1,
                    "difficulty": item.difficulty,
                    "topic": AOC[(cls, lang)][item.aoc],
                    "subtopic": item.topic,
                    "tags": ["abacus", cls, phase_key],
                    "status": "draft",
                    "config": {},
                    "prompt_doc": prompt_doc(item),
                    "explanation_doc": doc([para(item.explanation)]),
                    "class_id": CLASS_IDS[cls],
                    "subject_id": SUBJECT_ID,
                    "creation_method": "imported",
                    "source_reference": f"ABACUS REBUILD · {cls} · {phase_key} · {str(index + 1).zfill(2)}",
                    "review_status": "approved",
                    "generation_meta": {
                        "rebuild": True,
                        "aoc": {
                            "title": AOC[(cls, lang)][item.aoc],
                            "discipline": lang.upper() if lang == "fr" else "EN",
                            "key": item.aoc,
                        },
                        "grade": cls,
                        "stage": phase_key,
                        "language": lang,
                        "difficulty_label": item.difficulty,
                        "answer_letter": label(slot_index),
                    },
                })
                for position, (text, correct) in enumerate(options_for(item, slot_index)):
                    options.append({
                        "id": as_uuid(option_id(seed, position)),
                        "question_id": qid,
                        "label": label(position),
                        "is_correct": correct,
                        "position": position,
                        "content_doc": doc([para(text)]),
                    })
                links.append({
                    "id": md5_uuid(f"evalora:abacus:rebuild:qq:{cls}:{phase_key}:{index + 1}"),
                    "question_id": qid,
                    "position": index,
                    "points": 1,
                })
            out.append({
                "cls": cls,
                "phase": phase_key,
                "class_id": CLASS_IDS[cls],
                "questions": questions,
                "options": options,
                "links": links,
            })
    return out


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    classes = load_bank()
    if len(classes) != len(BANK_MODULES):
        raise SystemExit(f"expected {len(BANK_MODULES)} item banks, found {len(classes)}")
    payloads = build_payloads(classes)
    total_q = sum(len(p["questions"]) for p in payloads)
    total_o = sum(len(p["options"]) for p in payloads)
    print(f"{len(payloads)} phases, {total_q} questions, {total_o} options")
    if args.dry_run:
        print(json.dumps(payloads[0]["questions"][0], ensure_ascii=False)[:900])
        return 0

    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise SystemExit("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required")
    rest = Rest(url, key)

    # ── Resolve each phase slot to the fresh paper the SQL created ───────────
    slot_rows = rest.select(
        "competition_phase_classes",
        "select=id,class_id,quiz_id,phase_id",
    )
    phases = rest.select("competition_event_phases", "select=id,phase_key,event_id")
    events = rest.select("competition_events", "select=id,name")
    phase_of = {row["id"]: row["phase_key"] for row in phases}
    event_of = {row["id"]: row["name"] for row in events}

    paper_of: dict[tuple[str, str], str] = {}
    for row in slot_rows:
        event_name = event_of.get(next(
            (p["event_id"] for p in phases if p["id"] == row["phase_id"]), None
        ))
        if event_name not in EVENTS:
            continue
        key_ = (row["class_id"], phase_of.get(row["phase_id"]))
        paper_of[key_] = md5_uuid(f"evalora:abacus:rebuild:paper:{row['id']}")
    print(f"phase slots resolved: {len(paper_of)}")
    if len(paper_of) != 25:
        raise SystemExit(f"expected 25 abacus slots, resolved {len(paper_of)}")

    class_by_id = {v: k for k, v in CLASS_IDS.items()}
    written = 0
    for payload in payloads:
        paper = paper_of[(payload["class_id"], payload["phase"])]
        rest.upsert("questions", payload["questions"])
        rest.upsert("question_options", payload["options"])
        rows = [dict(link, quiz_id=paper) for link in payload["links"]]
        rest.upsert("quiz_questions", rows, on_conflict="quiz_id,question_id")
        keep = [q["id"] for q in payload["questions"]]
        rest.delete(
            "quiz_questions",
            "quiz_id=eq." + paper + "&question_id=not.in.(" + ",".join(keep) + ")",
        )
        written += len(rows)
        print(f"  {class_by_id[payload['class_id']]} / {payload['phase']}: "
              f"{len(payload['questions'])} items -> {paper}")

    print(f"attached {written} items across {len(payloads)} papers")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
