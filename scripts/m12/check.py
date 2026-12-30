#!/usr/bin/env python3
"""Independent solver and linter for the 140 M12 English items."""

from __future__ import annotations

import re
import sys
from fractions import Fraction
from common import verify_phase, num, check_answer
from g7 import G7
from g9 import G9
from g10 import G10

ALL = {"Grade 7": G7, "Grade 9": G9, "Grade 10": G10}
PHASES = ["elimination", "quarter_final", "semi_final", "final", "tie_breaker"]


def verify_explanations() -> list[str]:
    """Check every simple arithmetic claim `<expr> = <value>` in explanations."""
    errors = []
    for grade, phases in ALL.items():
        for phase, items in phases.items():
            for i, obj in enumerate(items):
                tag = f"{grade}/{phase}#{i+1}"
                for lhs, rhs in re.findall(r"\$([^$]+?)=([^$]+?)\$", obj["explanation"]):
                    if any(ch in lhs + rhs for ch in ("\\", "{", "P(", "IQR", "S_", "u_", "Q_", "sum", "binom", "^")):
                        continue
                    lhs = lhs.replace("×", "*").replace("÷", "/").replace(" ", "").replace(",", "")
                    rhs = rhs.replace("×", "*").replace("÷", "/").replace(" ", "").replace(",", "")
                    try:
                        lv = eval(lhs, {"__builtins__": {}}, {})
                        rv = eval(rhs, {"__builtins__": {}}, {})
                    except Exception:
                        continue
                    if isinstance(lv, (int, float)) and isinstance(rv, (int, float)) and abs(lv - rv) > 1e-6:
                        errors.append(f"{tag}: explanation arithmetic {lhs} = {rhs} -> {lv} vs {rv}")
    return errors


def main() -> int:
    errors: list[str] = []
    total = 0
    diagrams = 0
    for grade, phases in ALL.items():
        for p in PHASES:
            items = phases[p]
            total += len(items)
            errors += verify_phase(items, f"{grade}/{p}")
            diagrams += sum(1 for o in items if o.get("figure"))
    errors += verify_explanations()
    from common import check_answer
    for grade, phases in ALL.items():
        for p, items in phases.items():
            for i, o in enumerate(items):
                if o.get("verify") is not None and not check_answer(o["answer"], o["verify"]):
                    errors.append(f"{grade}/{p}#{i+1}: verify mismatch {o['verify']} vs {o['answer']}")
    stems = {}
    for grade, phases in ALL.items():
        for p, items in phases.items():
            for o in items:
                k = re.sub(r"\s+", " ", o["stem"].strip().lower())
                if k in stems:
                    errors.append(f"duplicate stem with {stems[k]}: {k[:80]}")
                stems[k] = f"{grade}/{p}"
    print(f"items={total} diagrams={diagrams} errors={len(errors)}")
    for e in errors:
        print("  ", e)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
