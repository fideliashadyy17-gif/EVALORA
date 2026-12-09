#!/usr/bin/env python3
"""Build and check the rebuilt ABACUS papers.

    python3 scripts/abacus-rebuild/build.py            # validate + write migration
    python3 scripts/abacus-rebuild/build.py --check    # validate only
    python3 scripts/abacus-rebuild/build.py --grade 2  # one class

The output is a single SQL migration. Nothing here talks to production: the
migration is applied deliberately, after review, and only ever writes new rows
plus the 25 phase-slot pointers created by the infrastructure migration.
"""

from __future__ import annotations

import argparse
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import schema  # noqa: E402
from schema import Phase, arrange, emit_phase, validate, seq_langs, SIZES, AOC  # noqa: E402


def load() -> dict[str, dict[str, Phase]]:
    out: dict[str, dict[str, Phase]] = {}
    for module_name, cls in (
        ("grade2", "CP"),
        ("grade3", "CE1"),
        ("grade7", "Grade 7 — MYP 2"),
        ("grade9", "Grade 9 — MYP 4"),
        ("grade10", "Grade 10 — MYP 5"),
    ):
        try:
            module = __import__(module_name)
        except ModuleNotFoundError:
            continue
        out[cls] = getattr(module, {
            "grade2": "GRADE2", "grade3": "GRADE3", "grade7": "GRADE7",
            "grade9": "GRADE9", "grade10": "GRADE10",
        }[module_name])
    return out


def difficulty_report(phase: Phase) -> str:
    order = {"easy": 0, "medium": 1, "hard": 2, "competition": 3}
    counts = {k: 0 for k in order}
    for item in phase.items:
        counts[item.difficulty] += 1
    total = len(phase.items) or 1
    weight = sum(order[i.difficulty] for i in phase.items) / total
    letters = ["A", "B", "C", "D"]
    keys = [letters[schema.SLOT_PLAN[i % len(schema.SLOT_PLAN)]] for i in range(len(phase.items))]
    return (
        f"  easy={counts['easy']:2} medium={counts['medium']:2} "
        f"hard={counts['hard']:2} comp={counts['competition']:2} "
        f"| weight={weight:4.2f} | keys " + "".join(keys)
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="validate without writing")
    parser.add_argument("--grade", help="limit to one class prefix (2, 3, 7, 9, 10)")
    parser.add_argument("--out", default="supabase/migrations/20261210101000_abacus_comp_rebuild.sql")
    args = parser.parse_args()

    wanted = {"2": "CP", "3": "CE1", "7": "Grade 7 — MYP 2", "9": "Grade 9 — MYP 4", "10": "Grade 10 — MYP 5"}
    classes = load()
    if args.grade:
        classes = {k: v for k, v in classes.items() if k == wanted[args.grade]}

    problems: list[str] = []
    surplus: list[str] = []
    lines: list[str] = []
    print("ABACUS rebuild — content check")
    for cls, phases in classes.items():
        print(f"\n{cls}")
        for phase_key in schema.PHASES:
            phase = phases.get(phase_key)
            if phase is None:
                continue
            phase = arrange(phase, surplus)
            phases[phase_key] = phase
            problems += validate(phase)
            plan = seq_langs((cls, phase_key))
            got = [schema.item_language(i) for i in phase.items]
            if got.count("en") != plan.count("en") or got.count("fr") != plan.count("fr"):
                problems.append(
                    f"{cls}/{phase_key}: {got.count('en')} EN / {got.count('fr')} FR items, "
                    f"the published paper has {plan.count('en')} EN / {plan.count('fr')} FR"
                )
            figures = sum(1 for i in phase.items if i.figure)
            print(f"  {phase_key:14} n={len(phase.items):2} figs={figures:2}" + difficulty_report(phase))
            lines += emit_phase(phase)

    if problems:
        print("\nFAILED")
        for problem in problems:
            print("  -", problem)
        return 1

    if surplus:
        print("\nSurplus authoring (not shipped):")
        for line in surplus:
            print("  ·", line)
    print("\nAll content checks passed.")
    if args.check:
        return 0

    header = """-- ABACUS Mental Math Competition — rebuilt competition papers.
--
-- GENERATED FILE — produced by `python3 scripts/abacus-rebuild/build.py` from
-- the reviewed item bank in `scripts/abacus-rebuild/grade*.py`. Edit the item
-- bank, then regenerate; do not hand-edit this migration.
--
-- The papers themselves (their ids, titles, settings, class and organization)
-- are created by `20261210100000_abacus_rebuild_infra.sql`, which also repoints
-- the 25 phase slots. This file only fills them: one new `questions` row with
-- four `question_options` per item, attached through `quiz_questions`.
--
-- No existing question, option, attempt, answer or score is updated. Every row
-- written here is new, owned by its own paper, and keyed on a deterministic id,
-- so historical papers keep showing exactly what they showed before.

"""
    # The generator opens one `do $b$` block per phase; keep them as written.
    body = "\n".join(lines)
    target = pathlib.Path(__file__).resolve().parents[2] / args.out
    target.write_text(header + body + "\n")
    print(f"Wrote {target.relative_to(pathlib.Path.cwd()) if target.is_relative_to(pathlib.Path.cwd()) else target}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
