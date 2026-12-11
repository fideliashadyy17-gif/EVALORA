# Grade 5 (CM1) bilingual abacus competition

Authoring toolchain for the Grade 5 abacus mental-maths competition: one paper
per stage, each paper a single bilingual sheet with English at the odd positions
and French at the even ones.

## Upstream of the database

| command | what it does |
| --- | --- |
| `python3 verify.py` | checks the 90 items: counts, positions, EN/FR alternation, four options with exactly one key, solution length, figures |
| `python3 emit.py` | writes `out/g5_payload.json` |
| `python3 emit_sql.py` | writes `out/g5_build.sql` (whole event, one transaction) and one file per paper |
| `python3 emit_compact.py` | writes `out/g5c_*.sql`, the compact one-block-per-paper variant |
| `python3 check_sql.py` | decodes every block back and diffs it against the items — expect `90 exact / 0 wrong` |
| `python3 emit_chunks.py` | writes `out/chunks/*.sql`, small digest-checked chunks for hand transport |

`items.py` is the source of truth; everything under `out/` is generated.

## Why chunks

The paper has to reach the database as SQL text. A 20-question statement is far
too much opaque base64 to move reliably, so `emit_chunks.py` splits each paper
into pieces of `CHUNK` questions. Every chunk carries the md5 of the exact text
it should decode to, so a corrupted transfer fails loudly instead of storing a
question whose stem no longer matches its key.

`DONE` lists the questions already loaded per stage when the chunks were
generated; the next run emits only what is left.

## Shape of a paper

Applied in order, the chunks of one paper do the following.

1. The first chunk creates the quiz (`published`) — its questions are written
   before any exam exists.
2. Every chunk inserts its questions and four options each, alternating English
   and French by position.
3. The last chunk creates the exam (`draft`, access code `G5BIL…`) and then runs
   the whole paper back from the database: exact question and option counts, four
   options with exactly one correct, positions `1..n` with no gap, EN/FR
   alternation, `published` + `approved` + a worked solution of at least 60
   characters, `prompt_doc` stem identical to `prompt`, figure nodes limited to
   `assessDiagramBlock` and `geometryBlock`, and exactly one exam on the quiz.

Because all of that sits inside a single `DO` block, any failure rolls the paper
back whole. An exam is created only in the final chunk because the database
refuses to attach an examination to an empty paper.

## Layout

```
items.py       the 90 items, plus build() which enforces counts, positions and alternation
verify.py      item-level checks
emit*.py       payload / SQL / chunk writers
check_sql.py   round-trip check of the emitted SQL against the items
out/           generated; safe to delete and regenerate
```
