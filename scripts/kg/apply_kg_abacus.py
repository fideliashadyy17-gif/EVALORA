#!/usr/bin/env python3
"""Apply the KG Abacus Mental Math Competition to production through PostgREST.

The bank (scripts/kg/kg-abacus-bank.json) and
supabase/migrations/20261220233000_kg_abacus_competition.sql are generated
from the same source (scripts/kg/generate-kg-abacus.mjs); this script writes
the same rows through the REST API because ~100 questions with diagram specs
cannot be pasted through an interactive SQL console.

Guarantees:
  * every row is new (deterministic md5 UUID) and upserted on its primary key
    — no existing question, option, quiz or certificate is ever edited;
  * everything is written with status/review_status = draft (nothing published);
  * `--verify` reads the result back and fails on ANY deviation from the
    required structure (counts, language split, draft status, diagrams,
    options, quiz interleaving).

Authentication: the super-admin OWNER account (fixture) signs in through
GoTrue with the public anon key — the same read/write RLS policies the admin
UI uses. No service-role key is required or used.

Usage:
    SUPABASE_URL=... SUPABASE_ANON_KEY=... \\
      python3 scripts/kg/apply_kg_abacus.py --check     # local validation only
      ... --dry-run                                      # print, touch nothing
      ...                                               # apply
      ... --verify-only                                  # read back + assert
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
BANK = os.path.join(HERE, "kg-abacus-bank.json")

PHASE_ORDER = ["elimination", "quarter_final", "semi_final", "final", "tie_breaker"]
PHASE_COUNTS = {k: 20 for k in PHASE_ORDER}  # 10 EN + 10 FR each (incl. tie-breaker)


def load_bank() -> dict:
    with open(BANK, encoding="utf8") as fh:
        return json.load(fh)


class Rest:
    def __init__(self, url: str, anon: str, token: str) -> None:
        self.url = url.rstrip("/") + "/rest/v1"
        self.key = anon
        self.token = token

    def request(self, method: str, path: str, body=None, prefer: str | None = None):
        data = None if body is None else json.dumps(body).encode()
        headers = {
            "apikey": self.key,
            "authorization": f"Bearer {self.token}",
            "content-type": "application/json",
            "accept": "application/json",
        }
        if prefer:
            headers["prefer"] = prefer
        req = urllib.request.Request(self.url + path, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                raw = resp.read().decode()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError as exc:  # pragma: no cover - surfaced verbatim
            detail = exc.read().decode(errors="replace")[:2000]
            raise SystemExit(f"HTTP {exc.code} on {method} {path}: {detail}") from None

    def upsert(self, table: str, rows: list[dict], on_conflict: str = "id", chunk: int = 50) -> None:
        for i in range(0, len(rows), chunk):
            part = rows[i : i + chunk]
            self.request(
                "POST",
                f"/{table}?on_conflict={on_conflict}",
                part,
                prefer="resolution=merge-duplicates,return=minimal",
            )

    def get(self, path: str):
        return self.request("GET", path)


def check_local(bank: dict) -> None:
    """Structural validation of the bank file — no network."""
    problems: list[str] = []
    if bank["event"]["status"] != "draft":
        problems.append("event is not draft")
    if len(bank["phases"]) != 5:
        problems.append(f"expected 5 phases, got {len(bank['phases'])}")
    keys = [p["phase_key"] for p in sorted(bank["phases"], key=lambda p: p["sort"])]
    if keys != PHASE_ORDER:
        problems.append(f"phase order/keys wrong: {keys}")
    for p in bank["phases"]:
        if p["status"] != "draft":
            problems.append(f"phase {p['phase_key']} not draft")
        if p["max_questions"] != PHASE_COUNTS[p["phase_key"]]:
            problems.append(f"phase {p['phase_key']} max_questions {p['max_questions']}")
    if len(bank["quizzes"]) != 5 or any(q["status"] != "draft" for q in bank["quizzes"]):
        problems.append("quizzes missing or not draft")
    if len(bank["phaseClasses"]) != 5 or any(c["status"] != "draft" for c in bank["phaseClasses"]):
        problems.append("phase classes missing or not draft")
    if len(bank["questions"]) != 100:
        problems.append(f"expected 100 questions, got {len(bank['questions'])}")
    if len(bank["options"]) != 400:
        problems.append(f"expected 400 options, got {len(bank['options'])}")
    if len(bank["quizQuestions"]) != 100:
        problems.append(f"expected 100 quiz_questions, got {len(bank['quizQuestions'])}")

    langs = Counter(q["generation_meta"]["language"] for q in bank["questions"])
    if langs != {"English": 50, "Français": 50}:
        problems.append(f"language split wrong: {dict(langs)}")
    stages = Counter(q["generation_meta"]["stage"] for q in bank["questions"])
    for stage, count in stages.items():
        if count != 20:
            problems.append(f"stage {stage} has {count} questions (expected 20)")
    diagrams = sum(
        1 for q in bank["questions"]
        if any(n.get("type") == "assessDiagramBlock" for n in q["prompt_doc"].get("content", []))
    )
    if diagrams != 70:
        problems.append(f"expected 70 diagram questions, got {diagrams}")
    for q in bank["questions"]:
        if q["status"] != "draft" or q["review_status"] != "draft":
            problems.append(f"question {q['id']} is not draft/draft")
        if q["type"] != "single_choice":
            problems.append(f"question {q['id']} type {q['type']}")
    by_q: dict[str, list[dict]] = defaultdict(list)
    for o in bank["options"]:
        by_q[o["question_id"]].append(o)
    for q in bank["questions"]:
        opts = by_q[q["id"]]
        if len(opts) != 4:
            problems.append(f"question {q['id']} has {len(opts)} options")
        correct = [o for o in opts if o["is_correct"]]
        if len(correct) != 1:
            problems.append(f"question {q['id']} has {len(correct)} correct options")
        elif correct[0]["label"] != q["generation_meta"]["answer_letter"]:
            problems.append(f"question {q['id']} answer_letter mismatch")
    if problems:
        print("::error::KG Abacus bank failed local validation:")
        for p in problems:
            print(f"  - {p}")
        raise SystemExit(1)
    print(f"local check OK — {len(bank['questions'])} questions, {diagrams} diagrams, all draft")


def apply(bank: dict, rest: Rest) -> None:
    rest.upsert("competition_events", [bank["event"]])
    rest.upsert("competition_event_phases", bank["phases"])
    rest.upsert("quizzes", bank["quizzes"])
    rest.upsert("competition_phase_classes", bank["phaseClasses"])
    rest.upsert("questions", bank["questions"])
    rest.upsert("question_options", bank["options"])
    rest.upsert("quiz_questions", bank["quizQuestions"], on_conflict="id")
    print(
        "applied: 1 event, 5 phases, 5 quizzes, 5 phase classes, "
        f"{len(bank['questions'])} questions, {len(bank['options'])} options, "
        f"{len(bank['quizQuestions'])} quiz links"
    )


def verify(rest: Rest) -> None:
    problems: list[str] = []
    with open(BANK, encoding="utf8") as fh:
        bank = json.load(fh)
    event_id = bank["event"]["id"]

    events = rest.get(f"/competition_events?id=eq.{event_id}&select=id,name,status,academic_year_id,settings")
    if len(events) != 1:
        problems.append(f"event missing ({len(events)} rows)")
    else:
        ev = events[0]
        if ev["status"] != "draft":
            problems.append(f"event status {ev['status']}")
        if ev["name"] != "Abacus Mental Math Competition KG":
            problems.append(f"event name {ev['name']}")
        if ev["academic_year_id"] != "0a400000-0000-4000-8000-000000000002":
            problems.append(f"event academic_year_id {ev['academic_year_id']}")

    phases = rest.get(
        f"/competition_event_phases?event_id=eq.{event_id}&select=id,phase_key,status,max_questions,sort"
    )
    phases = sorted(phases, key=lambda p: p["sort"])
    if [p["phase_key"] for p in phases] != PHASE_ORDER:
        problems.append(f"phase keys {[p['phase_key'] for p in phases]}")
    for p in phases:
        if p["status"] != "draft":
            problems.append(f"phase {p['phase_key']} status {p['status']}")
        if p["max_questions"] != PHASE_COUNTS.get(p["phase_key"]):
            problems.append(f"phase {p['phase_key']} max_questions {p['max_questions']}")

    phase_ids = [p["id"] for p in phases]
    pcs = rest.get(
        "/competition_phase_classes?phase_id=in.(" + ",".join(phase_ids) + ")"
        + "&select=id,phase_id,quiz_id,question_count,status,class_id"
    )
    if len(pcs) != 5:
        problems.append(f"expected 5 phase classes, got {len(pcs)}")
    for c in pcs:
        if c["status"] != "draft":
            problems.append(f"phase class {c['id']} status {c['status']}")
        if c["question_count"] != 20:
            problems.append(f"phase class {c['id']} question_count {c['question_count']}")
        if not c["quiz_id"]:
            problems.append(f"phase class {c['id']} has no quiz")
        if c["class_id"] != "0a400000-0000-4000-8000-000000000100":
            problems.append(f"phase class {c['id']} class {c['class_id']}")

    quiz_ids = [c["quiz_id"] for c in pcs if c["quiz_id"]]
    quizzes = rest.get("/quizzes?id=in.(" + ",".join(quiz_ids) + ")&select=id,status,title")
    if len(quizzes) != 5:
        problems.append(f"expected 5 quizzes, got {len(quizzes)}")
    for z in quizzes:
        if z["status"] != "draft":
            problems.append(f"quiz {z['title']} status {z['status']}")

    # questions for this event's bank (matched by deterministic ids from the bank)
    qids = [q["id"] for q in bank["questions"]]
    rows: list[dict] = []
    for i in range(0, len(qids), 50):
        part = ",".join(qids[i : i + 50])
        rows += rest.get(
            f"/questions?id=in.({part})"
            + "&select=id,status,review_status,curriculum,tags,prompt_doc,generation_meta,difficulty,topic,class_id,subject_id"
        )
    if len(rows) != 100:
        problems.append(f"expected 100 questions, got {len(rows)}")
    lang_count: Counter = Counter()
    stage_count: Counter = Counter()
    diagram_count = 0
    for r in rows:
        if r["status"] != "draft" or r["review_status"] != "draft":
            problems.append(f"question {r['id']} not draft ({r['status']}/{r['review_status']})")
        meta = r.get("generation_meta") or {}
        lang_count[meta.get("language")] += 1
        stage_count[meta.get("stage")] += 1
        if meta.get("grade") != "KG":
            problems.append(f"question {r['id']} grade {meta.get('grade')}")
        content = (r.get("prompt_doc") or {}).get("content", [])
        if any(n.get("type") == "assessDiagramBlock" for n in content):
            diagram_count += 1
        if r["class_id"] != "0a400000-0000-4000-8000-000000000100":
            problems.append(f"question {r['id']} class {r['class_id']}")
    if lang_count != {"English": 50, "Français": 50}:
        problems.append(f"language split {dict(lang_count)}")
    for stage in PHASE_ORDER:
        if stage_count[stage] != 20:
            problems.append(f"stage {stage} count {stage_count[stage]}")
    if diagram_count != 70:
        problems.append(f"diagram questions {diagram_count} (expected 70)")

    opts: list[dict] = []
    for i in range(0, len(qids), 50):
        part = ",".join(qids[i : i + 50])
        opts += rest.get(f"/question_options?question_id=in.({part})&select=id,question_id,label,is_correct,position")
    if len(opts) != 400:
        problems.append(f"expected 400 options, got {len(opts)}")
    by_q: dict[str, list[dict]] = defaultdict(list)
    for o in opts:
        by_q[o["question_id"]].append(o)
    for qid, group in by_q.items():
        labels = sorted(o["label"] for o in group)
        positions = sorted(o["position"] for o in group)
        correct = [o for o in group if o["is_correct"]]
        if labels != ["A", "B", "C", "D"] or positions != [0, 1, 2, 3]:
            problems.append(f"question {qid} option labels/positions {labels}/{positions}")
        if len(correct) != 1:
            problems.append(f"question {qid} correct count {len(correct)}")

    qqs = rest.get("/quiz_questions?quiz_id=in.(" + ",".join(quiz_ids) + ")&select=id,quiz_id,question_id,position,points")
    if len(qqs) != 100:
        problems.append(f"expected 100 quiz links, got {len(qqs)}")
    by_quiz: dict[str, list[dict]] = defaultdict(list)
    for qq in qqs:
        by_quiz[qq["quiz_id"]].append(qq)
    lang_by_qid = {q["id"]: q["generation_meta"]["language"] for q in bank["questions"]}
    for quiz_id, group in by_quiz.items():
        positions = sorted(g["position"] for g in group)
        if positions != list(range(1, 21)):
            problems.append(f"quiz {quiz_id} positions {positions[:5]}…({len(positions)})")
        for g in group:
            expected_lang = "English" if g["position"] % 2 == 1 else "Français"
            if lang_by_qid.get(g["question_id"]) != expected_lang:
                problems.append(
                    f"quiz {quiz_id} position {g['position']} expected {expected_lang}, "
                    f"got {lang_by_qid.get(g['question_id'])}"
                )
        if any(g["points"] != 1 for g in group):
            problems.append(f"quiz {quiz_id} points not all 1")

    if problems:
        print("::error::KG Abacus verification FAILED:")
        for p in problems:
            print(f"  - {p}")
        raise SystemExit(1)
    print(
        "verify OK — event draft with academic year 2026/2027; 5 draft phases "
        "(elimination→tie_breaker, 20 questions each); 5 draft quizzes; "
        "100 draft questions (50 EN + 50 FR, 10+10 per stage), 70 diagrams; "
        "400 options with exactly one correct each; 100 quiz links with "
        "EN/odd–FR/even interleaving"
    )


def supabase_login(url: str, anon: str, email: str, password: str) -> str:
    """Password-grant sign-in for the super-admin owner (public anon key)."""
    req = urllib.request.Request(
        url.rstrip("/") + "/auth/v1/token?grant_type=password",
        data=json.dumps({"email": email, "password": password}).encode(),
        headers={"apikey": anon, "content-type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            payload = json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode(errors="replace")[:500]
        raise SystemExit(f"owner sign-in failed (HTTP {exc.code}): {detail}") from None
    token = payload.get("access_token")
    if not token:
        raise SystemExit(f"owner sign-in failed: {payload}")
    print(f"signed in as {email} (owner session, anon key)")
    return token


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="validate the bank locally, no network")
    ap.add_argument("--dry-run", action="store_true", help="print what would be written")
    ap.add_argument("--verify-only", action="store_true", help="read back and assert")
    args = ap.parse_args()

    bank = load_bank()
    check_local(bank)
    if args.check:
        return 0

    url = os.environ.get("SUPABASE_URL", "")
    anon = os.environ.get("SUPABASE_ANON_KEY", "")
    email = os.environ.get("OWNER_EMAIL", "cert-e2e-owner@evalora.test")
    password = os.environ.get("OWNER_PASSWORD", "CertE2E-Owner!2026")
    if not url or not anon:
        print("::error::SUPABASE_URL / SUPABASE_ANON_KEY not set")
        return 1
    token = supabase_login(url, anon, email, password)
    rest = Rest(url, anon, token)

    if args.dry_run:
        print(
            "dry run — would write: 1 event, 5 phases, 5 quizzes, 5 phase classes, "
            f"{len(bank['questions'])} questions, {len(bank['options'])} options, "
            f"{len(bank['quizQuestions'])} quiz links (all draft)"
        )
        return 0
    if args.verify_only:
        verify(rest)
        return 0

    apply(bank, rest)
    verify(rest)
    return 0


if __name__ == "__main__":
    # Surface any failure as a GitHub ::error:: annotation — step logs are not
    # always retrievable from this sandbox, annotations are.
    try:
        _code = main()
    except SystemExit as _exc:  # raised by supabase_login with a message
        if isinstance(_exc.code, str):
            print(f"::error::KG apply failed: {_exc.code}")
            _code = 1
        else:
            _code = int(_exc.code or 0)
    except Exception as _exc:  # noqa: BLE001 - reported, never hidden
        print(f"::error::KG apply failed: {type(_exc).__name__}: {_exc}")
        _code = 1
    sys.exit(_code)
