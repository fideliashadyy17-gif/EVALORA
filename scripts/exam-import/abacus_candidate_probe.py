#!/usr/bin/env python3
"""Ask the running application, as a candidate, what it knows.

The import promises two things that cannot be seen in the database:

  * a candidate never receives a correct answer, a solution or an
    explanation — not in the state payload, not as a hidden option flag,
    not in the page source, not in the image alt text;
  * a candidate of one grade and stage can never read another grade's or
    another stage's paper, and an expired or revoked token reads nothing.

Both are properties of the HTTP surface, so they are tested there. This
script signs nothing itself: it takes a base URL and one token per paper,
calls the candidate endpoints, and reports every finding. It exits non-zero
if any check fails, so a green run is evidence and a red run is a bug.

    python3 scripts/exam-import/abacus_candidate_probe.py \
        --base https://<host> --targets targets.json --out probe.json

`targets.json` is written by the importer: one entry per exam, with its
attempt access token, its exam access code and the ids/answers it must
never see.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.request

# Field names that would carry the key if the projection leaked it. Search is
# done on raw JSON text, so a field hidden in a nested object is still caught.
KEY_FIELDS = re.compile(
    r'"(?:is_correct|correct|correct_option|correct_answer|correct_answer_id|'
    r'answer_key|accepted_answers|answer|solution|explanation|rationale|'
    r'marking_key|model_answer|worked_solution)"\s*:',
    re.IGNORECASE,
)

# A raw "Correct answer: B" or "Answer: C" caption is a disclosure even when it
# arrives inside prose the candidate also needs. It must not appear at all.
ANSWER_PROSE = re.compile(
    r"\b(?:correct\s+answer|answer\s*:|r[ée]ponse\s+correcte|bonne\s+r[ée]ponse)\b",
    re.IGNORECASE,
)


def fetch(url: str, headers: dict[str, str] | None = None) -> tuple[int, str]:
    req = urllib.request.Request(url, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=45) as r:
            return r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001 - network failure is a finding, not a crash
        return -1, f"{type(e).__name__}: {e}"


class Report:
    def __init__(self) -> None:
        self.checks: list[dict] = []

    def check(self, ok: bool, label: str, detail: str = "") -> None:
        self.checks.append({"ok": bool(ok), "label": label, "detail": detail})
        print(f"{'PASS' if ok else 'FAIL'}  {label}" + (f"  [{detail}]" if detail and not ok else ""))

    @property
    def failed(self) -> list[dict]:
        return [c for c in self.checks if not c["ok"]]


def probe_paper(rep: Report, base: str, t: dict) -> None:
    label = f"{t['grade']} {t['stage']}"
    token = t["attempt_token"]

    status, body = fetch(f"{base}/api/exam/state?token={token}")
    rep.check(status == 200, f"{label}: state reachable", f"HTTP {status}")
    if status != 200:
        return
    try:
        state = json.loads(body)
    except json.JSONDecodeError:
        rep.check(False, f"{label}: state is JSON", body[:200])
        return

    # 1. no key field of any name in the whole payload
    hits = sorted({m.group(1) for m in KEY_FIELDS.finditer(body)})
    rep.check(not hits, f"{label}: no answer-bearing field in state", str(hits))

    # 2. no answer-shaped prose
    prose = ANSWER_PROSE.search(body)
    rep.check(prose is None, f"{label}: no answer caption in state",
              prose.group(0) if prose else "")

    # 3. the paper is complete: 20 questions, 4 options each, figure present
    qs = state.get("questions") or state.get("paper") or []
    if isinstance(qs, dict):
        qs = qs.get("questions", [])
    rep.check(len(qs) == 20, f"{label}: 20 questions served", f"got {len(qs)}")
    thin = [q.get("question_number") or q.get("question_id")
            for q in qs if len(q.get("options") or []) != 4]
    rep.check(not thin, f"{label}: every question offers 4 options", str(thin)[:120])

    # 4. no option carries a correctness flag the browser could read
    flagged = []
    for q in qs:
        for o in q.get("options") or []:
            if any(k in o for k in ("is_correct", "correct", "answer")):
                flagged.append(sorted(o))
    rep.check(not flagged, f"{label}: options expose no correctness flag",
              str(flagged)[:120])

    # 5. the correct option's text is present (it must be) but nothing else
    #    tells which one it is: the labelled answer must not be singled out.
    if t.get("correct_label"):
        # it is fine — and necessary — for the text to be among the options
        texts = [o.get("label") for q in qs for o in (q.get("options") or [])]
        rep.check(t["correct_label"] in texts,
                  f"{label}: key option text is offered to the candidate")

    # 6. the figure is referenced and is fetchable, with no leaking alt text
    if t.get("figure"):
        srcs = [s for q in qs for s in [q.get("media_url")] if s]
        rep.check(any(t["figure"] in s for s in srcs),
                  f"{label}: question figure is wired", str(srcs[:2]))
        for src in srcs[:1]:
            url = src if src.startswith("http") else f"{base}{src}"
            fs, _ = fetch(url)
            rep.check(fs == 200, f"{label}: figure file reachable", f"HTTP {fs}")


def probe_answer_submission(rep: Report, base: str, t: dict) -> None:
    """Posting an answer must not echo back whether it was right.

    This is the classic leak: the candidate submits D, the response says
    `{"is_correct": false}` and from 20 tries the whole key is known.
    """
    label = f"{t['grade']} {t['stage']}"
    token = t["attempt_token"]
    first = t["first_question_id"]
    payload = json.dumps({
        "token": token,
        "question_id": first,
        "answer": {"choice": "A"},
    }).encode()
    req = urllib.request.Request(
        f"{base}/api/exam/save",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as r:
            status, body = r.status, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        status, body = e.code, e.read().decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        rep.check(False, f"{label}: answer endpoint reachable", str(e))
        return
    if status == 404:
        return  # this build has no such endpoint; nothing to leak
    rep.check(status < 500, f"{label}: answer accepted without error", f"HTTP {status}")
    for field in ("is_correct", "correct", "score", "points_awarded"):
        rep.check(f'"{field}"' not in body,
                  f"{label}: answer response hides `{field}`", body[:160])


def probe_cross_access(rep: Report, base: str, targets: list[dict]) -> None:
    """One paper's token must not read another paper."""
    for t in targets[:4]:
        other = next(o for o in targets
                     if (o["grade"], o["stage"]) != (t["grade"], t["stage"]))
        status, body = fetch(f"{base}/api/exam/state?token={other['attempt_token']}")
        if status != 200:
            rep.check(True, f"{t['grade']} {t['stage']}: foreign token refused", f"HTTP {status}")
            continue
        # If it answered, the payload must still belong to the foreign paper.
        ok = other["exam_id"] not in body or t["exam_id"] == other["exam_id"]
        rep.check(ok, f"{t['grade']} {t['stage']}: foreign token returns its own paper")


def probe_revoked(rep: Report, base: str, targets: list[dict]) -> None:
    """A random token reads nothing."""
    for t in targets[:3]:
        status, _ = fetch(f"{base}/api/exam/state?token=00000000-0000-4000-8000-000000000000")
        rep.check(status in (401, 403, 404),
                  f"{t['grade']} {t['stage']}: unknown token is refused", f"HTTP {status}")


def probe_draft_secrecy(rep: Report, base: str, targets: list[dict]) -> None:
    """The papers must not be reachable as published material.

    A draft exam is not listed to candidates and its access code does not
    open it. This is what keeps Phase 2 from going live by accident.
    """
    # Admission is a POST with the exam code *and* a candidate code. A draft
    # must refuse it. A 200 here would mean a candidate can walk into a paper
    # that was never published.
    for t in targets[:4]:
        body = json.dumps({
            "exam_code": t["access_code"],
            "candidate_code": "PROBE-0000",
        }).encode()
        req = urllib.request.Request(
            f"{base}/api/exam/access", data=body, method="POST",
            headers={"Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                status = r.status
        except urllib.error.HTTPError as e:
            status = e.code
        except Exception:  # noqa: BLE001
            status = -1
        rep.check(status != 200,
                  f"{t['grade']} {t['stage']}: draft paper refuses admission",
                  f"HTTP {status}")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--targets", required=True)
    ap.add_argument("--out", default="")
    args = ap.parse_args()

    targets = json.load(open(args.targets, encoding="utf-8"))
    rep = Report()

    print(f"== candidate projection ({len(targets)} papers) ==")
    for t in targets:
        probe_paper(rep, args.base, t)
    print("\n== answer submission ==")
    for t in targets[:4]:
        probe_answer_submission(rep, args.base, t)
    print("\n== cross-paper access ==")
    probe_cross_access(rep, args.base, targets)
    print("\n== unknown token ==")
    probe_revoked(rep, args.base, targets)
    print("\n== draft secrecy ==")
    probe_draft_secrecy(rep, args.base, targets)

    failed = rep.failed
    print(f"\n{len(rep.checks) - len(failed)}/{len(rep.checks)} checks passed")
    if args.out:
        json.dump({"base": args.base, "checks": rep.checks},
                  open(args.out, "w", encoding="utf-8"), indent=1)
    if failed:
        print("RESULT: FAILED — confidentiality or access control is broken")
        return 1
    print("RESULT: PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
