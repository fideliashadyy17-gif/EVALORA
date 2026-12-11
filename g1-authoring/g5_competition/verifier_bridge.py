"""Expose verify.py's independent re-derivations to other modules.

`emit.py` refuses to write unless every stored key survives the re-derivation
audit, so the audit has to be importable rather than a script that only prints.
"""
from __future__ import annotations

import sys

import verify

CHECKS = verify.CHECKS
norm = verify.norm


def audit(bank):
    """Return a list of disagreements between the stored keys and re-derivation."""
    problems = []
    for it in bank:
        fn = CHECKS.get(it["qid"])
        if fn is None:
            problems.append(f"{it['qid']}: no independent check")
            continue
        want = fn(it)
        if want is None or norm(want) != norm(it["correct"]):
            problems.append(f"{it['qid']}: re-derived {want!r}, "
                            f"stored {it['correct']!r}")
    return problems
