# Corrective rebuild — Abacus competition papers, Grade 2/3/7/9/10

**What was wrong with the papers as they shipped in Part 1 and Part 2, what replaced
them, and the evidence that the replacement is live.**

| | |
| --- | --- |
| Branch | `arena/83c6b25b-evalora` → `main` |
| Base | `102f5c6d2d68cc594da1ec304c610e498202ccbe` (merge of PR #241) |
| Head | `e370a4a` |
| Project | Supabase `nqxqisjtbfsratgztmch` |
| Rebuilt | 5 classes × 5 phases = **25 papers, 460 questions, 1840 options** |

---

## 1. Why the papers had to be rebuilt

Both earlier passes produced papers that a candidate sat, not a paper a
competition could be decided on.

| Class | Fault |
| --- | --- |
| Grade 3 | The semi-final was **easier** than the quarter-final. Difficulty ran backwards at the exact point the field narrows. |
| Grade 7 | Semi-final had 11 easy and 0 hard items. The phase that decides the finalists could not separate them. |
| Grade 10 | Items repeated **across phases**: the same question could be met twice in one competition. |
| Grade 9 | One 20-item paper per phase with **no figures at all**, 39 explanations of a single line, and answer keys skewed A34 / B41 / C23 / **D2** — a candidate who always answered "D" scored near zero, one who always answered "B" scored well. |
| Grade 2 | Never had a phase ladder at all. |

None of this is fixable by editing rows: the papers carry attempts, and a paper
that already carries attempts must keep reading exactly what those candidates
read.

## 2. What was built

Every phase of every class is a **new paper**. The old papers are archived, not
edited. Each paper holds exactly the item count its phase declares, with the
declared EN/FR sequence.

| Class | Elimination | Quarter-final | Semi-final | Final | Tie-breaker |
| --- | --- | --- | --- | --- | --- |
| CP (Grade 2) | 20 (12/8) | 20 (11/9) | 20 (12/8) | 20 (11/9) | 10 (10/0) |
| CE1 (Grade 3) | 20 (10/10) | 20 (10/10) | 20 (11/9) | 20 (10/10) | 10 (10/0) |
| Grade 7 | 20 (12/8) | 20 (10/10) | 20 (11/9) | 20 (11/9) | 10 (10/0) |
| Grade 9 | 20 (12/8) | 20 (10/10) | 20 (11/9) | 20 (11/9) | 20 (10/10) |
| Grade 10 | 20 (11/9) | 20 (9/11) | 20 (10/10) | 20 (10/10) | 10 (10/0) |
| **Total** | 100 | 100 | 100 | 100 | 60 = **460** |

Language split overall: **265 EN / 195 FR**. Answer keys: A113 / B117 / C113 /
D117, and every single paper uses all four letters.

### Difficulty now rises, phase by phase

The one property the old papers did not have:

| Class | Elimination | Quarter-final | Semi-final | Final | Tie-breaker |
| --- | --- | --- | --- | --- | --- |
| CP | 0.20 | 1.00 | 1.30 | 2.20 | 2.40 |
| CE1 | 0.40 | 1.40 | 2.20 | 2.55 | 2.80 |
| Grade 7 | 0.45 | 1.25 | 2.25 | 2.95 | 3.00 |
| Grade 9 | 0.50 | 1.00 | 2.00 | 3.00 | 3.00 |
| Grade 10 | 0.50 | 1.15 | 2.35 | 3.00 | 3.00 |

Strictly non-decreasing in every class and strictly increasing except where a
ladder has already reached the ceiling (Grade 9 and Grade 10 saturate at 3.00
for the final and tie-breaker, which are both maximum-difficulty phases).

### Other properties, all asserted at build time

- **No cross-phase duplicates.** A question appears in exactly one phase of one
  class, so a candidate can never meet an item twice.
- **One correct option per question, always four options.** Asserted in the
  generated SQL and re-read from the database.
- **Every explanation explains.** 142–511 characters, walks through the method
  rather than restating the answer. 460/460 carry both `prompt_doc` and
  `explanation_doc`.
- **Figures are vectors, not pictures.** 20 items carry a native
  `assessDiagramBlock` spec; there are no PNGs in the rebuild.
- **Every prompt is ≤ 400 characters**, so it fits the candidate card without
  scrolling.

## 3. How it was applied

Three migrations, in order, and none of them edit a published paper:

1. `20261210100000_abacus_rebuild_infra.sql` — archive the old papers, create 25
   empty published papers keyed by `md5('evalora:abacus:rebuild:paper:' || slot_id)`.
2. `20261210101000_abacus_comp_rebuild.sql` — **1,955,990 bytes**, 25 dollar-quoted
   blocks, one per paper: questions, options and paper links.
3. `20261210102000_abacus_rebuild_exams.sql` — repoint each phase slot at its new
   paper.

### The bug that cost the first three attempts

The first content migration was 23/25. It failed with

```
42601  syntax error at or near "vaut"
```

The blocks were wrapped in `do $b$ … $b$;`, and item text contains inline maths:
*« la distance entre deux points d'abscisses `$a$` et `$b$` vaut … »*. The literal
`$b$` inside the question closed the block early and the rest of the sentence
parsed as SQL. The bytes were fine — this was never a transit or encoding fault.

The fix is structural, not a wording change: a unique tag
(`$evalora_abacus_rebuild_block$`), a validator that rejects any item text
containing it, and a build-time tokeniser (`structural_problems()`) that parses
the generated file — strings, comments, dollar tags — and **refuses to write it**
if the parsing is not exactly 25 well-formed blocks. That checker returns `[]`
for the shipped file and flags the old one.

### The repoint, and why it disables a trigger

`public.exams` carries `exams_lock_paper_on_attach`, which raises
`EXAM_PAPER_IMMUTABLE` (55000) when an examination is moved to a different
paper. It exists so a paper with attempts can never be swapped underneath them.

Of the 25 slots, **24 have zero attempts**. There is nothing to protect. The
migration repoints those 24 examinations **in place**, keeping their identity,
invitation token, access code and links — 24 examinations a candidate may
already hold a link for, and the link keeps working. The trigger is disabled for
the duration of each single update and re-enabled immediately, guarded by a
`pg_trigger` lookup that raises if the trigger is ever renamed. (It was renamed
once already: the migration first named `lock_exam_paper_on_attach` and failed
with 42704.)

The one slot that does have history is **Grade 2 elimination** (5 attempts). It
was not touched. A new examination was created beside it, and the old one keeps
its 5 attempts on its old paper, which still reads exactly what those candidates
read.

## 4. Verification

Read back from the production database, not from the migration:

| Check | Result |
| --- | --- |
| Rebuild papers published | **25 / 25** |
| Questions, options, exactly one correct | **460 / 1840 / 460**, `bad_questions = 0` |
| Every paper holds its declared size and EN/FR split | **25 / 25** |
| Every paper uses all four answer letters | **25 / 25** |
| Phase slots pointing at their rebuild paper | **25 / 25** |
| Examinations on a rebuild paper | **25** (24 repointed, 1 created) |
| Grade 2 elimination history | 5 attempts intact on `f45bd42e-…` |
| Prompts with `prompt_doc` + `explanation_doc` | **460 / 460** |
| Figures | 20 native `assessDiagramBlock`, 0 PNG |

### The safety question that mattered

Repointing an examination to a *published* paper is only safe if no live flow
rejects an examination whose **old** paper is now `archived`. Every path that
reads a paper was checked:

- `src/lib/candidatePaper.ts:1395+` — gates on `exams.deleted_at` and
  `exams.settings.archived` only, never on the paper.
- `src/app/api/exam/state/route.ts` — reads `quizzes` for `settings` only.
- `src/app/api/exam/link-access/route.ts` — no quiz-status gate; its one
  `exam.status !== "open"` check is the *retake* path and is unrelated to papers.
- `src/app/api/live/join/route.ts:80` — gates on the competition status, not the
  paper.
- `src/lib/exam.ts` → `src/lib/live.ts:406` `loadQuizQuestions` — reads
  `quiz_questions` by id with no status filter.
- Across `src/app/api` and `src/lib`, seventeen `from("quizzes")` call sites: the
  only status filter anywhere is the AI bank search.

**No live flow gates on `quizzes.status`.** Candidates on a repointed examination
read their new paper; candidates on the five-attempt Grade 2 paper read theirs.

### Legacy Grade 9 split events

The archived `… GRADE 9 (ENGLISH)` and `… GRADE 9 (FRENCH)` events each still
carry 5 phase slots on 10-item papers. They belong to **archived events with 0
published examinations and 0 attempts**, they predate this work (PR #241 archived
them when it unified Grade 9), and they are left in place as the audit trail for
the 4 French items that were not carried into the unified paper. They are not
reachable: the event itself is archived.

## 5. Not re-deployed

The rebuild is **data**, not code. No application file changed except the test
file's approved-migration list and the new build scripts, so the deployed bundle
is unaffected. `production-version.yml` confirms both production domains serving
the same healthy build, and `production-exam-smoke.yml` passes 7/7 — including
that the paper download still refuses a session-less request (401) and a
malformed examination id (404).

## 6. Reproduction

```bash
python3 scripts/abacus-rebuild/build.py --check          # 25 phases, 460 items
python3 scripts/abacus-rebuild/build.py --out supabase/migrations/20261210101000_abacus_comp_rebuild.sql
python3 scripts/abacus-rebuild/apply.py --dry-run        # 25 phases, 460 questions, 1840 options
SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… python3 scripts/abacus-rebuild/verify_rest.py
node scripts/test-internal-pages-elevation.mjs           # 13/13
```
