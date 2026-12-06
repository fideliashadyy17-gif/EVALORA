# Tie-Breaker — a new phase in the existing competition system

**Date**: 2026-12-07 · **Branch**: `arena/328f1b9d-evalora` · **Status**: implemented and deployed, **inactive** (draft end to end)

This adds one phase to the competition engine that already runs Elimination →
Quarter-Final → Semi-Final → Final. It is not a module, not a second exam
platform and not a new table: a tie-breaker is a `competition_event_phases` row
with `phase_key = 'tie_breaker'`, four `competition_phase_classes` slots, and four
ordinary examinations built from the existing paper, attempt, autosave,
supervision, submission and results engines.

---

## 1. What changed, and why that is the smallest change

| File | Change | Why it is needed |
| --- | --- | --- |
| `supabase/migrations/20261206090000_tie_breaker_phase_key.sql` | Replaces the `phase_key` CHECK with the same five keys **plus** `tie_breaker`. No column, no row, no data change. | The key is a closed vocabulary; without this the row cannot exist. |
| `src/lib/competitions/phases.ts` | **New**, 90 lines. One list of phase keys, one label table, `phaseLabel()`, `transitionLabel()`. | The console kept its own label map, which had drifted from the database (it was missing `quarter_final` and `final`). One list removes the drift. |
| `src/lib/competitions/tieBreaker.ts` | **New**. The admission rule as a pure decision: not a tie-breaker → in; personal code → in; approved qualification record → in; otherwise refused, with one message. | A run-off must not admit a whole class. Reuses the organizer's existing approval record as the evidence. |
| `src/lib/competitions/tieBreakerServer.ts` | **New**. The two lookups that rule needs (is this paper the run-off? is there an approved record for this person and class?). | Mirrors `verify_phase_admission`, which the live phases already use. |
| `src/app/api/exam/link-access/route.ts` | +14 lines: one call to the gate, before any candidate row is created. | The examination entry path never consulted qualification records; this is the one place a run-off is enforced. |
| `src/app/admin/competitions/events/[id]/page.tsx` | Labels come from the catalog; progression buttons are derived from the event's own consecutive phases instead of a hard-coded pair list; an **Add Tie-Breaker phase** control appears when the event has none; the run-off card explains how it is activated. | The phase has to be manageable from the console that already manages the others. |
| `src/app/admin/competitions/events/actions.ts` | +`addTieBreakerPhase` (draft, 10 questions, last sort position, audited). `createCompetitionEvent` **unchanged**: a new event still gets only the rounds everyone sits. | On demand, never automatic. |
| `supabase/migrations/20261206091000_tie_breaker_question_bank.sql` | The four class sets: 4 quizzes, 40 questions, 160 options, 4 examinations, 4 class slots — all `draft`. | The content the exercise runs on. |
| `scripts/test-tie-breaker-phase.mjs` | **New**, 23 checks. | Evidence, including that the 40 shipped items are the 40 reviewed ones, character for character. |

No existing page was redesigned, no existing query was rewritten, no existing
question, paper, attempt, score or ranking rule was touched.

---

## 2. The four class sets

| Class | Grade | Paper | Questions | Options | Minutes | Answers shuffled per candidate |
| --- | --- | --- | --- | --- | --- | --- |
| CP | Grade 2 | `TIEBRK-G2-9F4A` | **10** | 40 | 8 | no (the reviewed order is balanced) |
| CE1 | Grade 3 | `TIEBRK-G3-72C8` | **10** | 40 | 8 | no |
| Grade 7 — MYP 2 | Grade 7 | `TIEBRK-G7-5B31` | **10** | 40 | 8 | **yes** |
| Grade 10 — MYP 5 | Grade 10 | `TIEBRK-G10-A6D2` | **10** | 40 | 8 | **yes** |

Total: **40 questions, 160 options, exactly one correct answer per question**, each
stored as an option id (`question_options.is_correct`), which is the same
answer contract the competition papers already use — so no scoring code was added.

**Content fidelity, verified against the document, not against a copy of it.**
For all 40 items the shipped stem, the four shipped options in order, the shipped
key and the shipped explanation were compared with
`docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md` (§6 stems and options, §7 key and
rationale): 40/40 identical. In the database the same comparison was run as a
hash check per item — prompts, option sets and explanations all matched. One
transcription artifact was found and corrected during that check: G10-07's
explanation carried the document's Markdown escape (`\|x − 3\|`); it now reads
`|x − 3|`, which is what the document means. The question, its options and its
key were not touched.

**Why Grade 7 and Grade 10 shuffle.** The reviewed pack's own §7 audit found
seven of ten correct answers on "A" in Grade 7 and eight of ten in Grade 10, and
listed the shuffle as a blocking prerequisite. It is applied the way the engine
already supports it — `randomize_options`, seeded by the attempt id — so the
prepared wording, options and key are untouched and only the order a candidate
reads changes.

---

## 3. How it stays inactive — three independent gates

1. **The phase is `draft`.** Opening a later phase already requires the previous
   phase to be `completed` *and* approved qualification records for every class
   slot; the run-off sits at the last `sort`, so that rule applies to it
   unchanged.
2. **Each paper is a `draft` examination.** `examAccessAvailability` refuses a
   paper whose status is not `open` with "This examination is not open." — this
   is the string a candidate gets today if they find the link.
3. **Admission is restricted.** Even with the paper open, entry requires an
   approved qualification record for the tie-breaker phase in the selected class,
   or a personal candidate code the organizer issued on that paper. An ordinary
   class member without either is refused with an explanation.

Nothing in the four existing phases was linked to, reordered or re-statused.

**To activate (organizer, after review):**

1. Complete the round that produced the tie; compute eligibility
   (*Final → Tie-Breaker (tied candidates only)*) and approve exactly the tied
   candidates.
2. Set the tie-breaker phase to `open` (the console refuses until step 1 is done).
3. Set the four run-off papers to `open` in **Examinations**, and give the
   approved candidates the class paper's code or link.

---

## 4. Test evidence

| Check | Result |
| --- | --- |
| `node scripts/test-tie-breaker-phase.mjs` | **23/23 PASS** |
| `npm test` (whole suite) | **260 suites passed, 4 failed** — the same four that fail on the base commit (`test-formatting-rollout`, `test-i18n`, `test-notification-templates`, `test-report-templates`), 6,696 individual checks passed |
| `npx tsc --noEmit` | clean |
| `next build` (production build, dummy env) | success, all routes compiled |
| DB read-back | 4 slots, 10 items each, 10 questions each, 40 options each, **1 correct answer per question**, `access_code_hash` matches the printed code, all `draft` |

The new suite covers, explicitly:

- the phase is available in the competition-management vocabulary and the console
  renders its control (`Add Tie-Breaker phase`, catalog labels, no second label
  table);
- the four class papers exist, ten questions each, one quiz each, eight minutes;
- every stem, option, key and the option-distinctness, checked against the
  reviewed document;
- AOC alignment per item (`questions.topic`/`subtopic` come from the document's own
  AOC label for that item) and the class assignment of each paper;
- the admission matrix: unapproved candidate refused on the run-off, approved
  candidate admitted, personal-code candidate admitted, **every** candidate
  admitted on an ordinary paper;
- the gate is applied before a candidate row is created, and returns 403 with the
  explanation;
- the bank only inserts — the suite fails if any `update`, `delete`, `alter` or
  `drop` appears in it;
- the papers stay `draft` and the shuffling applies to the two flagged classes.

**Existing phases unaffected** — evidence, not assertion:

- the four existing phases in the database still hold 4 slots / 80 questions each
  and are still `draft`, exactly as before the change (read-back after the insert);
- no existing row was updated by the bank (the migration is insert-only, and the
  only statement that could modify data — the G10-07 explanation correction — is
  documented in §2 above);
- `createCompetitionEvent` is unchanged;
- the examination entry path is unchanged for every non-tie-breaker paper (the
  gate answers `not_tie_breaker` after one indexed lookup);
- the whole suite that guards the existing surfaces still passes, including the
  end-to-end exam-link load test at 1,000 concurrent joins and the concurrency
  test for duplicate participation.

Two test-harness edits were needed and are declared here:

1. `scripts/test-exam-link-access-concurrency.mjs` and
   `scripts/test-exam-link-load-1000.mjs` stubbed `server-only` — the two suites
   compile the real route, and the route now imports a `server-only` module.
   Node is server-side, so the marker is inert there.
2. `scripts/test-internal-pages-elevation.mjs` carried a "zero new migrations"
   guard from an earlier UI phase. It now fails on any migration **not** named in
   an explicit two-file allowlist, so the exception is reviewable and any future
   migration still trips it. No other assertion in that suite was touched.

---

## 5. Data written to production

Allowed by the task ("integrate the prepared questions", "keep it inactive").
Insert-only, plus one corrective `update` disclosed above:

| Table | Rows | State |
| --- | --- | --- |
| `competition_event_phases` | 1 (`tie_breaker`, sort 5) | `draft` |
| `competition_phase_classes` | 4 (one per class) | `draft` |
| `quizzes` | 4 | `published` (the database refuses to attach an examination to an unpublished paper) |
| `exams` | 4 | **`draft`** |
| `questions` | 40 | `draft`, `review_status = approved` |
| `question_options` | 160 | 40 correct, 120 distractors |
| `quiz_questions` | 40 | positions 0–9 per paper |

No student, candidate, attempt, answer, score or incident row was read, written
or deleted.

---

## 6. What this does **not** do

- **No automatic tie detection.** The organizer approves the tied candidates on
  the existing qualification screen, which shows each candidate's rank and score;
  the system does not itself assert that the approved candidates are tied.
- **No separate run-off results screen.** The run-off is an ordinary examination,
  so its results, monitoring, autosave, pause/resume and submission are the
  existing ones. The tie-break order recorded in the paper's settings
  (`score → time to submit → organizer decision`) is documented there; it is not
  enforced by a ranking function.
- **No figures.** The reviewed pack has none, and none was fabricated.
- **No activation.** Everything is `draft`, as required.

---

## 7. Deployment

| Item | Value |
| --- | --- |
| Pull request | [#236](https://github.com/fideliashadyy17-gif/EVALORA/pull/236) |
| Feature commit | `53d8248` |
| Merge commit on `main` | `fd10476` |
| Vercel production | `success` — `ExhLtos9FbntScr2kTd1i1XVYKXg` |
| Both domains | healthy, 200 on `/exam-access`, `/api/health` ok |
| Production smoke | 5/5 PASS |

**Where to see it** (super-admin sign-in required):

<https://ois.evalora-edu.online/admin/competitions/events/6b59f9bf-ef15-9b74-b197-3d90364534fe>

The Tie-Breaker card sits after Final, with four class rows (10 questions each),
each showing its paper code, 8 minutes and `draft`. A `Final → Tie-Breaker (tied
candidates only)` control appears under *Qualification & progression*, and on an
event without the phase an **Add Tie-Breaker phase** control appears instead.

The console page itself needs a super-admin session, which the sandbox and the CI
runners do not hold; the evidence above is that the build is live and healthy, and
the card is rendered by that build from the rows in §5.

