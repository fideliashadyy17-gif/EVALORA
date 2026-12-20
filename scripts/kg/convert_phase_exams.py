#!/usr/bin/env python3
"""Convert three KG competition phases from Quiz activities to genuine Evalora
Examinations — the platform's exam engine — without touching the questions.

Architecture (identical to the Abacus Grade 1/2/3 and Grade 9 competitions):

  competition_phase_classes (one row per phase x class)
    quiz_id -> the PAPER: the existing quiz row holding the ordered
               quiz_questions set (all 100 questions stay where they are)
    exam_id -> the EXAMINATION: a row in `exams` (the engine behind
               /dashboard/examinations and /admin/examinations: access code,
               duration, window, candidates, attempts, grading, monitoring)
    exams.quiz_id must equal competition_phase_classes.quiz_id — the
    immutable-paper invariant enforced by the platform.

The database refuses an examination whose paper is unpublished or empty
(documented in supabase/migrations/20261206091000_tie_breaker_question_bank.sql:
"the order here is quiz -> questions -> examination -> class slot"). So each
paper is transiently published for the INSERT and immediately reverted to
draft; every row's FINAL state is draft. Nothing is published, launched, or
registered to students.

Phases converted:  elimination, quarter_final, tie_breaker  (phase_type =
`examination` already in competition_event_phases — the gap was the slot's
exam_id).
Never touched:     semi_final, final (live_competition phases, quiz-only
slots, exactly as the Abacus competitions configure them).

Modes
  --inspect   read-only: print the production baseline + the reference
              examination whose settings are mirrored (writes nothing)
  --convert   idempotent conversion (skips phases already converted)
  --verify    read-back assertions: engine linkage, preservation, no
              duplicates, all draft, Semi-Final/Final untouched
  --all       inspect + convert + verify in one process (the CI path)

Requires: SUPABASE_URL, SUPABASE_ANON_KEY (owner-session fixture sign-in,
the same RLS the admin UI enforces). Reuses scripts/kg/apply_kg_abacus.py.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import sys
import urllib.parse
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import apply_kg_abacus as base  # noqa: E402  (Rest, supabase_login, load_bank, verify)

EVENT = "0a66d754-7cb5-1d9b-ac70-9ddf2c1c3a21"
ORG = "0a400000-0000-4000-8000-000000000001"
KG_CLASS = "0a400000-0000-4000-8000-000000000100"

CONVERT_KEYS = ["elimination", "quarter_final", "tie_breaker"]
KEEP_QUIZ_ONLY = ["semi_final", "final"]
ABBREVS = {"elimination": "KGELIM", "quarter_final": "KGQFIN", "tie_breaker": "KGTIEB"}
STAGE_MINUTES = 60  # 20 questions x 180 s — matches the quizzes' time_per_question_seconds
INSTRUCTIONS = (
    "Answer all 20 questions within the time limit. This paper contains "
    "Mathematics (English) and Math\u00e9matiques (Fran\u00e7ais) questions."
)


def md5_uuid(text: str) -> str:
    """Postgres md5(text)::uuid — the id derivation used by the Abacus seeds."""
    return str(uuid.UUID(hex=hashlib.md5(text.encode("utf-8")).hexdigest()))


def exam_id_for(slot_id: str) -> str:
    return md5_uuid(f"evalora:kg:exam:{slot_id}")


def session_sub(token: str) -> str:
    payload = token.split(".")[1]
    payload += "=" * (-len(payload) % 4)
    return json.loads(base64.urlsafe_b64decode(payload))["sub"]


class Client(base.Rest):
    """apply_kg_abacus.Rest plus PATCH."""

    def patch(self, table: str, row_id: str, body: dict):
        return self.request(
            "PATCH",
            f"/{table}?id=eq.{urllib.parse.quote(row_id)}",
            body,
            prefer="return=representation",
        )


def die(msg: str) -> None:
    raise SystemExit(f"::error::KG phase exam conversion failed: {msg}")


# ── reads ──────────────────────────────────────────────────────────────────

def get_phases(rest: Client) -> dict[str, dict]:
    rows = rest.get(
        f"/competition_event_phases?event_id=eq.{EVENT}&select=*&order=sort.asc"
    ) or []
    if len(rows) != 5:
        die(f"expected 5 phases on the KG event, got {len(rows)}")
    by_key = {r["phase_key"]: r for r in rows}
    expected = set(CONVERT_KEYS + KEEP_QUIZ_ONLY)
    if set(by_key) != expected:
        die(f"phase keys mismatch: {sorted(by_key)} != {sorted(expected)}")
    return by_key


def get_slots(rest: Client, phases: dict[str, dict]) -> dict[str, dict]:
    ids = ",".join(p["id"] for p in phases.values())
    rows = rest.get(
        f"/competition_phase_classes?phase_id=in.({ids})&select=*,classes(name)"
    ) or []
    by_phase: dict[str, dict] = {}
    for r in rows:
        if r["phase_id"] in by_phase:
            die(f"more than one class slot for phase {r['phase_id']}")
        by_phase[r["phase_id"]] = r
    if len(by_phase) != 5:
        die(f"expected 5 phase class slots, got {len(by_phase)}")
    return by_phase


def get_quizzes(rest: Client, slots: dict[str, dict]) -> dict[str, dict]:
    ids = ",".join(s["quiz_id"] for s in slots.values())
    rows = rest.get(f"/quizzes?id=in.({ids})&select=*") or []
    by_id = {r["id"]: r for r in rows}
    if len(by_id) != 5:
        die(f"expected 5 quizzes, got {len(by_id)}")
    return by_id


def reference_exam(rest: Client) -> dict:
    """The Grade 2 tie-breaker examination — same event family, same class,
    created by the platform's own competition-exam seed; its settings shape
    is the configuration the engine expects for a competition phase."""
    ref_id = md5_uuid("evalora:tb:exam:Grade 2")
    rows = rest.get(f"/exams?id=eq.{ref_id}&select=*") or []
    if rows:
        return rows[0]
    rows = rest.get(
        f"/exams?event_id=not.is.null&select=*&order=created_at.desc&limit=1"
    ) or []
    if rows:
        print(f"note: tie-breaker reference not found, mirroring {rows[0]['id']}")
        return rows[0]
    rows = rest.get("/exams?select=*&order=created_at.desc&limit=1") or []
    if rows:
        print(f"note: mirroring most recent examination {rows[0]['id']}")
        return rows[0]
    die("no reference examination found in the org to mirror settings from")


def unique_access_code(rest: Client, key: str, slot_id: str, own_id: str) -> str:
    abbr = ABBREVS[key]
    for salt in ("", "a", "b", "c", "d"):
        code = f"{abbr}-{hashlib.md5((slot_id + salt).encode()).hexdigest()[:6].upper()}"
        clash = rest.get(f"/exams?access_code=eq.{code}&select=id") or []
        if not clash or all(r["id"] == own_id for r in clash):
            return code
    die(f"could not derive a free access code for {key}")


def exam_settings(ref: dict, key: str) -> dict:
    settings = json.loads(json.dumps(ref.get("settings") or {}))
    abacus = dict(settings.get("abacus") or {})
    abacus.update({"grade": "KG", "stage": key, "minutes": STAGE_MINUTES, "questions": 20})
    settings["abacus"] = abacus
    settings.update(
        {
            "stage": key,
            "randomize_questions": False,
            "randomize_options": False,
            "per_question_timer": False,
            "results_published": False,
            "live_quiz": False,
            "pass_mark_percent": 0,
        }
    )
    return settings


# ── modes ──────────────────────────────────────────────────────────────────

def inspect(rest: Client, ref_holder: dict | None = None) -> None:
    phases = get_phases(rest)
    slots = get_slots(rest, phases)
    quizzes = get_quizzes(rest, slots)
    exams = rest.get(f"/exams?event_id=eq.{EVENT}&select=id,title,status") or []
    org_exams = rest.get(f"/exams?organization_id=eq.{ORG}&select=id") or []
    print("── production baseline (KG event) ─────────────────────────────────")
    for key in base.PHASE_ORDER:
        p = phases[key]
        s = slots[p["id"]]
        q = quizzes[s["quiz_id"]]
        exam = s.get("exam_id") or "—"
        print(
            f"  [{p['sort']}] {key:14} type={p['phase_type']:16} status={p['status']:6} "
            f"max_q={p['max_questions']:2} slot.status={s['status']:6} "
            f"quiz={q['title'][:44]!r} quiz.status={q['status']:9} exam_id={exam}"
        )
    print(f"  exams rows on event: {len(exams)}  |  org exams total: {len(org_exams)}")
    print(f"  quizzes statuses: {[quizzes[s['quiz_id']]['status'] for s in slots.values()]}")
    ref = reference_exam(rest)
    if ref_holder is not None:
        ref_holder["ref"] = ref
    print(f"  reference exam for settings: {ref['id']} ({ref.get('status')}) "
          f"duration={ref.get('duration_minutes')} stage={(ref.get('settings') or {}).get('stage')}")
    print("  (inspect only — nothing written)")


def convert(rest: Client, sub: str) -> None:
    phases = get_phases(rest)
    slots = get_slots(rest, phases)
    quizzes = get_quizzes(rest, slots)
    ref = reference_exam(rest)

    for key in CONVERT_KEYS:
        phase = phases[key]
        slot = slots[phase["id"]]
        want_id = exam_id_for(slot["id"])

        if slot.get("exam_id"):
            if slot["exam_id"] != want_id:
                die(
                    f"{key}: slot already carries unexpected exam {slot['exam_id']} "
                    f"(expected {want_id}) — refusing to touch it"
                )
            # Already converted: make sure the paper ended up draft again.
            quiz = quizzes[slot["quiz_id"]]
            if quiz["status"] != "draft":
                rest.patch("quizzes", quiz["id"], {"status": "draft"})
                print(f"  {key}: already converted; paper reverted to draft")
            else:
                print(f"  {key}: already converted — skipping")
            continue

        quiz = quizzes[slot["quiz_id"]]
        existing = rest.get(f"/exams?id=eq.{want_id}&select=*") or []
        code = unique_access_code(rest, key, slot["id"], want_id)

        if existing:
            exam = existing[0]
            print(f"  {key}: examination row {want_id} already present — attaching slot")
        else:
            published_here = False
            if quiz["status"] != "published":
                rest.patch("quizzes", quiz["id"], {"status": "published"})
                published_here = True
            try:
                body = {
                    "id": want_id,
                    "organization_id": ORG,
                    "class_id": KG_CLASS,
                    "event_id": EVENT,
                    "quiz_id": slot["quiz_id"],
                    "title": phase["title"],
                    "instructions": INSTRUCTIONS,
                    "duration_minutes": STAGE_MINUTES,
                    "status": "draft",
                    "access_code": code,
                    "shared_link_enabled": True,
                    "invite_expires_at": "2027-07-31T00:00:00+00:00",
                    "invite_expiry_policy": "custom",
                    "settings": exam_settings(ref, key),
                    "result_publication_mode": "manual",
                    "created_by": sub,
                }
                created = rest.request(
                    "POST", "/exams", body, prefer="return=representation"
                )
                exam = (created or [{}])[0]
                if exam.get("id") != want_id:
                    die(f"{key}: INSERT returned unexpected id {exam.get('id')}")
            finally:
                if published_here:
                    rest.patch("quizzes", quiz["id"], {"status": "draft"})
            print(
                f"  {key}: created examination {want_id} "
                f"(code={exam.get('access_code')}, status={exam.get('status')}, "
                f"paper={slot['quiz_id']}, duration={exam.get('duration_minutes')}min)"
            )

        rest.patch("competition_phase_classes", slot["id"], {"exam_id": want_id})
        print(f"  {key}: phase class slot {slot['id']} -> exam_id {want_id}")

    # Every paper must be draft again — nothing stays published.
    for key in CONVERT_KEYS + KEEP_QUIZ_ONLY:
        qid = slots[phases[key]["id"]]["quiz_id"]
        status = (rest.get(f"/quizzes?id=eq.{qid}&select=status") or [{}])[0].get("status")
        if status != "draft":
            die(f"quiz {qid} ({key}) ended as {status!r}, expected draft")
    print("  all five papers are draft — conversion complete")


def verify(rest: Client) -> None:
    problems: list[str] = []

    def check(cond: bool, msg: str) -> None:
        if cond:
            print(f"PASS  {msg}")
        else:
            problems.append(msg)
            print(f"FAIL  {msg}")

    phases = get_phases(rest)
    slots = get_slots(rest, phases)
    quizzes = get_quizzes(rest, slots)

    expected_types = {
        "elimination": "examination",
        "quarter_final": "examination",
        "tie_breaker": "examination",
        "semi_final": "live_competition",
        "final": "live_competition",
    }

    for key in base.PHASE_ORDER:
        p = phases[key]
        check(
            p["phase_type"] == expected_types[key],
            f"{key}: phase_type = {p['phase_type']} (expected {expected_types[key]})",
        )
        check(p["status"] == "draft", f"{key}: phase status draft")
        check(p["max_questions"] == 20, f"{key}: max_questions = 20")

    exams = rest.get(f"/exams?event_id=eq.{EVENT}&select=*") or []
    check(len(exams) == 3, f"event carries exactly 3 examinations (got {len(exams)})")
    exam_by_id = {e["id"]: e for e in exams}

    for key in CONVERT_KEYS:
        p, s = phases[key], slots[phases[key]["id"]]
        want = exam_id_for(s["id"])
        check(bool(s.get("exam_id")), f"{key}: slot has an exam_id")
        check(s.get("exam_id") == want, f"{key}: slot exam_id = {s.get('exam_id')} (want {want})")
        check(want in exam_by_id, f"{key}: examination row exists on the event")
        exam = exam_by_id.get(want)
        if exam:
            check(exam["quiz_id"] == s["quiz_id"],
                  f"{key}: exams.quiz_id == slot.quiz_id (paper invariant)")
            check(exam["status"] == "draft", f"{key}: examination status draft")
            check(exam["class_id"] == KG_CLASS, f"{key}: examination on the KG class")
            check(exam["organization_id"] == ORG, f"{key}: examination in Oak org")
            check((exam.get("access_code") or "").startswith(ABBREVS[key]),
                  f"{key}: access code {exam.get('access_code')}")
            check(exam.get("duration_minutes") == STAGE_MINUTES,
                  f"{key}: duration {exam.get('duration_minutes')} min")
            settings = exam.get("settings") or {}
            check(settings.get("stage") == key, f"{key}: settings.stage = {settings.get('stage')}")
            abacus = settings.get("abacus") or {}
            check(
                abacus.get("grade") == "KG" and abacus.get("stage") == key
                and abacus.get("questions") == 20 and abacus.get("minutes") == STAGE_MINUTES,
                f"{key}: abacus block grade/stage/questions/minutes",
            )
            check(settings.get("randomize_questions") is False
                  and settings.get("randomize_options") is False,
                  f"{key}: randomize_questions/options disabled")
        check(quizzes[s["quiz_id"]]["status"] == "draft",
              f"{key}: paper quiz still draft")
        check(quizzes[s["quiz_id"]]["title"] == p["title"],
              f"{key}: paper title matches phase title")

    for key in KEEP_QUIZ_ONLY:
        s = slots[phases[key]["id"]]
        check(s.get("exam_id") is None, f"{key}: slot stays quiz-only (exam_id null)")
        check(s.get("session_id") is None, f"{key}: no competition session attached")
        check(quizzes[s["quiz_id"]]["status"] == "draft",
              f"{key}: quiz status draft (untouched)")

    # No duplicate engines, no duplicate papers across phases.
    check(len({s["quiz_id"] for s in slots.values()}) == 5,
          "five distinct paper quizzes across the five phases")
    check(len({s["id"] for s in slots.values()}) == 5,
          "five distinct phase class slots (no duplicated phase rows)")
    check(len({e["quiz_id"] for e in exams}) == 3,
          "three examinations, three distinct papers")

    # Everything else stayed draft.
    event = (rest.get(f"/competition_events?id=eq.{EVENT}&select=status") or [{}])[0]
    check(event.get("status") == "draft", "competition event unpublished (draft)")
    for qid in {s["quiz_id"] for s in slots.values()}:
        st = (rest.get(f"/quizzes?id=eq.{qid}&select=status") or [{}])[0].get("status")
        check(st == "draft", f"quiz {qid} draft")

    # Preservation: the 100 questions / 400 options / 70 diagrams are untouched.
    questions = rest.get(f"/questions?class_id=eq.{KG_CLASS}&select=id,prompt_doc") or []
    diagram_count = sum(
        1
        for q in questions
        for n in (q.get("prompt_doc") or {}).get("content", [])
        if n.get("type") == "assessDiagramBlock"
    )
    check(diagram_count == 70, f"70 diagram questions intact (got {diagram_count})")

    base.verify(rest)  # event/phases/quizzes/100 questions positions, 400 options A–D

    if problems:
        die(f"{len(problems)} verification failure(s): " + " | ".join(problems))
    print("ALL VERIFICATION CHECKS PASSED — 3 genuine examinations, 2 quizzes untouched")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--inspect", action="store_true")
    ap.add_argument("--convert", action="store_true")
    ap.add_argument("--verify", action="store_true")
    ap.add_argument("--all", action="store_true", help="inspect + convert + verify")
    args = ap.parse_args()
    if not (args.inspect or args.convert or args.verify or args.all):
        ap.error("choose --inspect / --convert / --verify / --all")

    url = os.environ.get("SUPABASE_URL", "")
    anon = os.environ.get("SUPABASE_ANON_KEY", "")
    email = os.environ.get("OWNER_EMAIL", "cert-e2e-owner@evalora.test")
    password = os.environ.get("OWNER_PASSWORD", "CertE2E-Owner!2026")
    if not url or not anon:
        die("SUPABASE_URL / SUPABASE_ANON_KEY not set")
    token = base.supabase_login(url, anon, email, password)
    rest = Client(url, anon, token)

    if args.inspect or args.all:
        inspect(rest)
    if args.convert or args.all:
        convert(rest, session_sub(token))
    if args.verify or args.all:
        verify(rest)
    return 0


if __name__ == "__main__":
    try:
        code = main()
    except SystemExit as exc:  # surface failures as GitHub annotations
        if isinstance(exc.code, str):
            print(exc.code if exc.code.startswith("::error::") else f"::error::{exc.code}")
            code = 1
        else:
            code = exc.code or 0
    sys.exit(code)
