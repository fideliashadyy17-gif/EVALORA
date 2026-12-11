# Grade 1 (CI) content pack — authoring sources

Source-of-truth scripts for the Grade 1 English Mathematics content loaded into the
Evalora production database (project `nqxqisjtbfsratgztmch`).

## Competition — "Abacus Mental Math Competition" (event `8912ac87-2004-9297-8ef7-3d6f790c7b6b`)
90 single-choice items across 5 phases, 4 options each (360 options).

| Phase | Key | Items |
|---|---|---|
| Elimination | `elimination` | 20 |
| Quarter-Final | `quarter_final` | 20 |
| Semi-Final | `semi_final` | 20 (bilingual EN + FR inline) |
| Final | `final` | 20 (bilingual EN + FR inline) |
| Tie-Breaker | `tie_breaker` | 10 (bilingual EN + FR inline) |

Builders: `comp_elimination.py`, `comp_quarter.py`, `comp_semi.py`, `comp_final.py`,
`comp_tiebreak.py`; emitted by `pack.py` into `p/`.

## Question bank — 200 items, 800 options
`G1-BANK-001` … `G1-BANK-200`, all `approved`, class CI, curriculum `english`.

| Topic | Items |
|---|---|
| Numbers up to 50 | 62 |
| Addition up to 20 | 48 |
| Subtraction within 20 | 46 |
| Shapes and Patterns | 24 |
| Numbers up to 100 | 20 |

Written out item by item (no procedural generation) in `bank_p1.py` … `bank_p5.py`,
assembled by `bank_p5.items()`. Two items carry an `assessDiagramBlock` figure
(`G1-BANK-008` tens-columns = 34, `G1-BANK-022` three rows of three = Odd).
Emitted by `pack_bank.py` into `b/bk_00.sql` … `bk_05.sql`.

## Pool
`Grade 1 (CI) English Mathematics Question Bank` — `target_count` 100 (DB check
constraint clamps 1–100), 200 items attached. Items emitted to `d/pi_0.sql`, `pi_1.sql`.

## Shared helpers
- `common.py` — item model plus validators (`norm`, `leaks`, `answer_in_prompt`, `validate`, `cross_check`).
- `figures.py` — figure builders (`dots`, `dot_groups`, `number_lines`, `table`) and `audit_figures()`.
- `bank2.py` — bank helper: topic names, topic quotas, and `Q()` which rotates the correct option position A–D.
- `emit.py` — org/class ids and the deterministic `did()` id helper.
