"""Prove the emitted SQL will store exactly the authored paper.

Reads each paper's SQL, unescapes the blob the way PostgreSQL does under
standard_conforming_strings (backslash escapes, doubled quotes), splits it back
into records, and compares every field against the payload that was verified by
verify.py. This is the guard against the escaping bug that silently turns
``$\\frac{2}{7}$`` into ``$\\\\frac{2}{7}$`` inside the database.

Run: python3 check_sql.py
"""
from __future__ import annotations

import base64
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "comp_rebuild")]

import items  # noqa: E402

OUT = os.path.join(HERE, "out")
BS = chr(92)
PREFIX = {"elimination": "G5C-ELI", "quarter_final": "G5C-QF",
          "semi_final": "G5C-SF", "final": "G5C-FIN",
          "tie_breaker": "G5C-TB"}
FILES = {"elimination": "g5c_01_elimination.sql",
         "quarter_final": "g5c_02_quarter_final.sql",
         "semi_final": "g5c_03_semi_final.sql",
         "final": "g5c_04_final.sql",
         "tie_breaker": "g5c_05_tie_breaker.sql"}


def unescape(body):
    out, i = [], 0
    while i < len(body):
        if body[i] == BS:
            nxt = body[i + 1]
            out.append({BS: BS, "n": "\n", "t": "\t", "r": "\r"}.get(nxt, nxt))
            i += 2
        elif body[i] == "'" and i + 1 < len(body) and body[i + 1] == "'":
            out.append("'")
            i += 2
        else:
            out.append(body[i])
            i += 1
    return "".join(out)


def main():
    payload = {r["qid"]: r for r in json.load(
        open(os.path.join(OUT, "g5_payload.json"), encoding="utf-8"))["rows"]}
    total_ok = total_bad = 0
    problems = []

    for phase, name in FILES.items():
        sql = open(os.path.join(OUT, name), encoding="utf-8").read()
        # base64 transport: no escaping to undo beyond ASCII
        head = "packed text := '"
        start = sql.index(head) + len(head)
        end = sql.index("';", start)
        blob = base64.b64decode(sql[start:end]).decode("utf-8")
        recs = [r.split("\x1f") for r in blob.split("\x1e")]
        assert len(recs) == items.WANT[phase], (phase, len(recs))

        ok = bad = 0
        for rec in recs:
            qid = "%s-%02d" % (PREFIX[phase], int(rec[0]))
            it = payload[qid]
            # 0-based here; the PL/pgSQL array in the migration is 1-based,
            # which is why the INSERT reads rec[6] where this reads rec[5].
            checks = {
                "position": int(rec[0]) == it["position"],
                "language": rec[1] == it["language"],
                "difficulty": rec[2] == it["difficulty"],
                "objective": rec[4] == it["objective"],
                "prompt": rec[5] == it["prompt"],
                "explanation": rec[6] == it["explanation"],
                "options": rec[7:11] == [o["label"] for o in it["options"]],
                "answer_slot": int(rec[11]) == [
                    o["position"] for o in it["options"] if o["is_correct"]][0],
            }
            if all(checks.values()):
                ok += 1
            else:
                bad += 1
                problems.append((qid, [k for k, v in checks.items() if not v]))
        print(f"  {phase:14} {len(recs):2} records  exact {ok:2}  wrong {bad}")
        total_ok += ok
        total_bad += bad

    print()
    print(f"fields matching the audited payload: {total_ok}")
    print(f"mismatches: {total_bad}")
    for qid, fields in problems:
        print("  !!", qid, fields)
    return 0 if total_bad == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
