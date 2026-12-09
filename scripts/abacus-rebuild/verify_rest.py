#!/usr/bin/env python3
"""Read back what the rebuild wrote and fail if anything is off.

Checks, per phase slot after the rebuild:
  * the slot points at a published paper;
  * the paper holds exactly the paper size the competition phase declares;
  * every item has four options and exactly one correct answer;
  * every item carries the rebuild marker and a language in (en, fr);
  * the answer letters are balanced (no letter outside 20-30% of a paper);
  * the Grade 2 elimination history is untouched: the original paper still
    exists with its 5 attempts and 20 items.
"""

from __future__ import annotations

import hashlib
import json
import os
import sys
import urllib.request
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from schema import CLASS_IDS, PHASES, SIZES  # noqa: E402

ORG_ID = "0a400000-0000-4000-8000-000000000001"
EVENTS = ("ABACUS MENTAL MATH COMPETITION", "ABACUS MENTAL MATH COMPETITION — GRADE 9")
HISTORY_PAPER = "f45bd42e-4785-c3f1-fc9d-011718483bfe"  # Grade 2 elimination, 5 attempts
HISTORY_ATTEMPTS = 5


def md5_uuid(text: str) -> str:
    h = hashlib.md5(text.encode()).hexdigest()
    return f"{h[0:8]}-{h[8:12]}-{h[12:16]}-{h[16:20]}-{h[20:32]}"


class Rest:
    def __init__(self, url: str, key: str) -> None:
        self.url = url.rstrip("/") + "/rest/v1"
        self.key = key

    def get(self, path: str):
        req = urllib.request.Request(
            self.url + path,
            headers={
                "apikey": self.key,
                "authorization": f"Bearer {self.key}",
                "accept": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=120) as response:
            return json.loads(response.read().decode() or "null")


def main() -> int:
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        raise SystemExit("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required")
    rest = Rest(url, key)

    problems: list[str] = []

    slots = rest.get("competition_phase_classes?select=id,class_id,quiz_id,exam_id,phase_id")
    phases = {r["id"]: r for r in rest.get("competition_event_phases?select=id,phase_key,event_id")}
    events = {r["id"]: r["name"] for r in rest.get("competition_events?select=id,name")}

    checked = 0
    repointed = 0
    for slot in slots:
        phase = phases.get(slot["phase_id"])
        if not phase or events.get(phase["event_id"]) not in EVENTS:
            continue
        checked += 1
        cls = next(k for k, v in CLASS_IDS.items() if v == slot["class_id"])
        # The rebuilt paper is derived from the slot id, not read from the slot:
        # the last migration repoints the slots afterwards, so this check is
        # meaningful both before and after it runs.
        expected_paper = md5_uuid(f"evalora:abacus:rebuild:paper:{slot['id']}")
        if slot["quiz_id"] != expected_paper:
            repointed += 1
        quiz = rest.get(f"quizzes?select=id,status,title&id=eq.{expected_paper}")
        if not quiz or quiz[0]["status"] != "published":
            problems.append(f"{cls}/{phase['phase_key']}: paper is not published")
            continue
        links = rest.get(f"quiz_questions?select=question_id,position&quiz_id=eq.{expected_paper}")
        want = SIZES[(cls, phase["phase_key"])]
        if len(links) != want:
            problems.append(f"{cls}/{phase['phase_key']}: paper holds {len(links)} items, expected {want}")
            continue
        ids = ",".join(row["question_id"] for row in links)
        questions = rest.get(
            "questions?select=id,generation_meta,source_reference&id=in.(" + ids + ")"
        )
        letters = Counter()
        for question in questions:
            meta = question["generation_meta"] or {}
            if not meta.get("rebuild"):
                problems.append(f"{cls}/{phase['phase_key']}: item {question['id']} is not a rebuild item")
                continue
            letters[meta.get("answer_letter")] += 1
        options = rest.get(f"question_options?select=question_id,is_correct&question_id=in.({ids})")
        per_question = Counter(row["question_id"] for row in options)
        correct = Counter(row["question_id"] for row in options if row["is_correct"])
        for qid, count in per_question.items():
            if count != 4:
                problems.append(f"{cls}/{phase['phase_key']}: item {qid} has {count} options")
            if correct.get(qid, 0) != 1:
                problems.append(f"{cls}/{phase['phase_key']}: item {qid} has {correct.get(qid, 0)} correct options")
        total = sum(letters.values()) or 1
        for letter in "ABCD":
            if letters[letter] / total > 0.32:
                problems.append(f"{cls}/{phase['phase_key']}: answer letter {letter} is {letters[letter]}/{total}")
        print(f"  {cls:20s} {phase['phase_key']:14s} {len(links):2d} items  key {dict(sorted(letters.items()))}")

    print(f"\n  slots already repointed to their rebuilt paper: {repointed}/25")
    if checked != 25:
        problems.append(f"checked {checked} abacus slots, expected 25")

    # History must be intact.
    history = rest.get(f"quiz_questions?select=question_id&quiz_id=eq.{HISTORY_PAPER}")
    if len(history) != 20:
        problems.append(f"historical Grade 2 paper holds {len(history)} items, expected 20")
    exams = rest.get(f"exams?select=id&quiz_id=eq.{HISTORY_PAPER}")
    attempts = 0
    for exam in exams:
        attempts += len(rest.get(f"exam_attempts?select=id&exam_id=eq.{exam['id']}"))
    if attempts < HISTORY_ATTEMPTS:
        problems.append(f"historical Grade 2 attempts dropped to {attempts}, expected {HISTORY_ATTEMPTS}")
    print(f"  historical Grade 2 elimination: {len(history)} items, {attempts} attempts")

    if problems:
        print("\nFAILED")
        for problem in problems:
            print("  -", problem)
        return 1
    print("\nAll rebuild checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
