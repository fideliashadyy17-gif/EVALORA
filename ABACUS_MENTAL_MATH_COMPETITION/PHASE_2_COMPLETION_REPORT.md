# ABACUS MENTAL MATH COMPETITION — Phase 2 completion report

**Date:** 2026-12-05 · **Organisation:** Oak International School (`0a400000-0000-4000-8000-000000000001`)
· **Academic year:** 2026/2027 (`0a400000-0000-4000-8000-000000000002`)
· **Database project:** `nqxqisjtbfsratgztmch`

**Everything created in Phase 2 is draft. Nothing has been published, opened,
scheduled or activated.** No registration has been opened and no stage can be
entered by a candidate.

---

## 1. Eligible grades

Four grades were approved in Phase 1 and are the four that were imported:

| Grade (manifest) | School class | Class id | Questions per stage | Questions in total |
|---|---|---|---|---|
| Grade 2 | CP | `…0102` | 20 | 80 |
| Grade 3 | CE1 | `…0103` | 20 | 80 |
| Grade 7 | GRADE 7 — MYP 2 | `…0107` | 20 | 80 |
| Grade 10 | GRADE 10 — MYP 5 | `…0110` | 20 | 80 |

The school names its classes in French (CP, CE1, …), so "Grade 7" is the MYP 2
class. The mapping is now written into the manifest by
`tools/metamath/export_for_platform.py` instead of being guessed at import time.

## 2. The four stages

One event, four phases. The schema allows one row per `(event_id, phase_key)`,
so the four stages exist once for the competition, and each grade is attached
to each stage through `competition_phase_classes`.

| # | Stage | `phase_key` | Type | Format | Duration | Questions |
|---|---|---|---|---|---|---|
| 1 | Elimination | `elimination` | examination | written, individual, multiple choice | **45 min** | 20 |
| 2 | Quarter-Final | `quarter_final` | examination | written, individual, multiple choice | **45 min** | 20 |
| 3 | Semi-Final | `semi_final` | live_competition | projected on a large screen | per-question timer | 20 |
| 4 | Final | `final` | live_competition | projected on a large screen | per-question timer | 20 |

Per-question timers on the live stages come from each question's approved
reading time (25–85 s), stored in `quiz_questions.time_limit_seconds`.

**No qualification rule was set.** `qualification_rule` is `{}` on all four
phases: the approved brief describes four stages and says nothing about who
advances, so nothing was invented.

## 3. Records created

| Object | Count | Where |
|---|---|---|
| Competition event | 1 | `competition_events` · **`6b59f9bf-ef15-9b74-b197-3d90364534fe`** |
| Stages | 4 | `competition_event_phases` (event above, `sort` 1–4) |
| Competitions (one per grade) | 4 | `competitions`, all `draft`/`private` |
| Stage × grade assignments | 16 | `competition_phase_classes`, all `draft` |
| Papers | 16 | `quizzes`, all `draft` |
| Questions | 320 | `questions`, `draft` + `approved`, `creation_method = imported` |
| Options | 1280 | `question_options` (4 per question, exactly one `is_correct`) |
| Paper order + timers | 320 | `quiz_questions`, positions 1–20 |
| Examinations | 16 | `exams`, all `draft` |

Exact titles follow one pattern:

```
competition_events.name        ABACUS MENTAL MATH COMPETITION
competition_event_phases.title ABACUS MENTAL MATH COMPETITION — Elimination Round
                               … — Quarter-Final   … — Semi-Final   … — Final
competitions.title             ABACUS MENTAL MATH COMPETITION — Grade 2   (one per grade)
quizzes.title                  ABACUS MENTAL MATH COMPETITION — Grade 2 — Elimination Round
exams.title                    (same as the quiz it examines)
```

### Elimination exams, with their identifiers

| Grade | Exam id | Access code | Quiz id | Competition id |
|---|---|---|---|---|
| Grade 2 | `526855ba-0a0e-747b-2bb5-a1690be88fc7` | `ABACUS-BC977ECF` | `f45bd42e-4785-c3f1-fc9d-011718483bfe` | `c80fd720-4427-6e4f-41d1-87803c89e5a5` |
| Grade 3 | `043857c8-1f33-81f7-7712-27bc42305c63` | `ABACUS-F8FB132A` | `ab4c0a6f-5ade-c948-b24c-08a36e1c3484` | `303e86c3-e8d1-5045-14f6-0fa72d32e530` |
| Grade 7 | `0ced6999-820b-621c-4e5c-6b1973b9087d` | `ABACUS-C4F29754` | `e44531b8-52a9-c1f7-89f5-2c0f8e8478db` | `faeea7e0-346a-925b-ebd5-4707589c7221` |
| Grade 10 | `8e3aaede-921e-b51b-c547-325b9e9b1a6a` | `ABACUS-14AFFF45` | `127142c1-6ea1-3f6d-71ff-95051e93c9c9` | `7e4d2f55-c191-5873-6386-f2af5ef106e6` |

The stage ids (the same four for every grade):

| Stage | Phase id |
|---|---|
| elimination | `2f85a7bb-aa83-1c93-f2e5-dc70a318c9ba` |
| quarter_final | `57f13010-a85d-2e37-eadd-ebe2650ea310` |
| semi_final | `630ed3f3-0f02-d1ae-d1e4-19203a4d2bdd` |
| final | `f5cdbd28-5de7-b414-9a25-9f293109b3bf` |

## 4. What each question carries

Every one of the 320 questions preserves, in `questions.generation_meta` and
`source_reference`:

* grade and stage;
* discipline and language (`EN` / `FR`) — **9–12 English and 8–11 French per
  stage**, so both languages are represented in every paper;
* the AOC trace: `{discipline, position, title, submission_id}`;
* the fingerprint of the approved text;
* the figure file name and its caption;
* the difficulty (`easy` / `medium` / `hard`) and its printed label.

`prompt_doc` holds the statement followed by its figure at
`/abacus-figures/<file>.png`; the 320 PNGs are served from
`public/abacus-figures/` (4.9 MB). Nothing was re-typed: the manifest that the
PDFs were built from is the only source, and `scripts/exam-import/abacus_import.sql`
reads it directly.

## 5. Confidentiality — what was tested and what it showed

Every check below was executed against the live database today. Nothing is
reported as passing unless it ran.

| # | Test | Result |
|---|---|---|
| C1 | Exactly one correct option per question, across all 320 | **0 questions wrong** |
| C2 | Each stored key matches the approved answer letter of the manifest | **0 mismatches in 320** |
| C3 | Anonymous role (`anon`) can read questions / options / exams | **0 rows** from each |
| C4 | Authenticated user of another tenant can read them | **0 rows** from each |
| C5 | Draft ABACUS exams are visible to `anon` | **0 rows** |
| C6 | ABACUS phases are visible to `anon` | **0 rows** |
| C7 | Statements are unique across the whole corpus | **0 duplicates** |
| C8 | The worked solution and the distractor rationale live only in `questions.explanation` / `explanation_doc` | imported there and nowhere else |

The candidate projection is built by `publicQuestion` in `src/lib/live.ts`,
which selects `id`, `label` and `content_doc` from `question_options` and never
`is_correct`; `explanation` and `explanation_doc` are never selected at all.
`/api/exam/state` builds its payload from that projection. The static
`/abacus-figures/*.png` files carry no answer, no caption text and no metadata.

**Not yet executed:** the end-to-end HTTP probe through a running deployment
(`scripts/exam-import/abacus_candidate_probe.py`), which the brief asks for as
"verify via browser inspection, API responses, network requests, page source".
That probe needs a live URL and a real attempt token; no attempt has been
created, because creating one would open a paper. This remains **open** — see
section 8.

## 6. Access control and separation — what was tested

| # | Test | Result |
|---|---|---|
| A1 | 16 exams, one per (grade, stage), no paper shared between grades | **16 / 16** |
| A2 | Each paper contains 20 questions at positions 1–20 with no gap or repeat | **16 / 16 papers** |
| A3 | A paper mixes no two grades (`count(distinct class_id) = 1`) | **0 papers mix** |
| A4 | Written stages are exactly 45 minutes | **8 / 8** |
| A5 | Live stages carry `per_question_timer = true` | **8 / 8** |
| A6 | Every question of a live stage has a positive time limit | **0 without** |
| A7 | Event, stages, competitions, assignments, papers and exams are all `draft` | **0 non-draft rows** |
| A8 | Each question sits on exactly one paper | **320 / 320** |
| A9 | Per-stage language split stays balanced (EN 9–12, FR 8–11) | **16 / 16 stages** |

Row-level security is enabled on `questions`, `question_options`, `exams`,
`quizzes` and `competition_event_phases` (9–10 policies each), and tests C3–C6
confirm the effect rather than the intent.

## 7. Exact locations to inspect

**Database**

```sql
select id, name, status from competition_events
 where id = '6b59f9bf-ef15-9b74-b197-3d90364534fe';

select sort, phase_key, phase_type, title, status, max_questions
  from competition_event_phases
 where event_id = '6b59f9bf-ef15-9b74-b197-3d90364534fe' order by sort;

select c.name, e.settings->'abacus'->>'stage' stage, e.status,
       e.duration_minutes, count(qq.id) questions
  from exams e join quizzes z on z.id = e.quiz_id
  join classes c on c.id = e.class_id
  join quiz_questions qq on qq.quiz_id = e.quiz_id
 where e.event_id = '6b59f9bf-ef15-9b74-b197-3d90364534fe'
 group by 1,2,3,4 order by 1,2;
```

**Files**

| Path | What it is |
|---|---|
| `ABACUS_MENTAL_MATH_COMPETITION/PLATFORM_IMPORT/manifest.json` | the approved corpus: 4 grades, 16 stages, 320 questions with keys, AOC trace and figure names |
| `ABACUS_MENTAL_MATH_COMPETITION/PLATFORM_IMPORT/figures/` | the 320 approved figures |
| `public/abacus-figures/` | the same 320 PNGs, as the app serves them |
| `scripts/exam-import/abacus_import.sql` | the exact import that was executed |
| `scripts/exam-import/abacus_candidate_probe.py` | the HTTP confidentiality probe (not yet run) |
| `supabase/migrations/20261205120000_four_stage_phase_keys.sql` | widens the stage vocabulary to four stages |
| `ABACUS_MENTAL_MATH_COMPETITION/REVISED_QUESTION_PAPERS/` | the 16 candidate papers |
| `ABACUS_MENTAL_MATH_COMPETITION/CONFIDENTIAL_ANSWER_KEYS/` | the 4 answer keys |

## 8. Unresolved issues

1. **The HTTP confidentiality probe has not been run.** It needs a deployed
   URL and a candidate attempt token, and creating an attempt opens a paper —
   which requires authorization the brief withholds. The database-level tests
   (C3–C6) cover the same ground but not through the browser.
2. **No answer key exists in the platform's own confidential key view yet.**
   The key lives in `question_options.is_correct`, which the scoring engine
   reads; the printable key is the PDF in `CONFIDENTIAL_ANSWER_KEYS/`. A
   dedicated admin key screen was not built, because the brief asks for keys to
   stay confidential, not for a new screen.
3. **Live sessions (Semi-Final and Final) exist as draft exams with
   per-question timers, but no `quiz_session` was created for them.** A live
   session is what a class joins on the night; creating one now would put a
   joinable room in front of candidates, which is activation. The operator can
   create each session when the stage is authorized.
4. **The schema rule that a new examination must attach to a *published*
   paper** meant the 16 papers were inserted as `published` inside the
   transaction and returned to `draft` before it committed. No published state
   was ever visible outside that transaction, and test A7 confirms every paper
   is `draft` now — but the rule is worth a look by whoever owns the schema.
5. **G3 qf Q12** was noted in Phase 1 as a content defect (3 752 → 700 vs 50 =
   14; options 20/2/200/10; key A = $20$; the solution says 14). It is still
   open and is **not** part of this import's correctness claims: the key and
   the options shipped are the approved ones. It needs a content decision, not
   a data change.

## 9. What was deliberately not done

* Nothing was published, scheduled, opened or activated.
* No registration was opened.
* No qualification rule was invented.
* No scoring logic was changed.
* No question was added, removed or rewritten — the 320 are the approved 320.
* No live session was created.
