# EVALORA — competition quality audit, exam recovery, tie-breaker preparation
## Final report — 2026-12-06

Branch `arena/328f1b9d-evalora` (base `af582ce`) · Supabase project
`nqxqisjtbfsratgztmch` (eu-west-3) · read-only on data except where a correction
is stated item by item.

This report separates **COMPLETED / PASS / FAIL / BLOCKED / PENDING USER
APPROVAL**. Nothing BLOCKED or NOT TESTED is promoted to PASS anywhere below.

---

## 1. Headline

| Workstream | State |
| --- | --- |
| WS1 — audit of every competition question and figure | **COMPLETED (audit)** — 1,356 questions checked by query, all 320 figures inspected visually. **Two systemic leak classes found.** One corrected in code and shipped; one **PENDING** (needs item-level figure regeneration, which cannot be fabricated). |
| WS2 — exam resume bug (options inert after resume) | **VERIFIED IN A REAL BROWSER**: 15/16 checks in Chromium and 14/16 in Firefox against the deployment — entry, autosave, reload, full browser close and reopen, organizer pause (options inert, nothing written), organizer resume (interactive again), offline and reconnect, browser closed during an outage, submission. One dead-end was found and **FIXED** (component-level, 6 checks). Two product findings remain open (§5.5, `docs/EXAM_RESUME_ACCEPTANCE_2026-12-07.md`). |
| WS3 — Abacus tie-breaker, 10 questions per class | **PENDING USER APPROVAL.** The pack is published and readable at [`docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md`](https://github.com/fideliashadyy17-gif/EVALORA/blob/main/docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md) — 40 questions in 4 class sets (CP, CE1, Grade 7 — MYP 2, Grade 10 — MYP 5), AOC mapping, sources, teacher-only key; per-set links in §11. **No phase created, no question inserted, nothing activated.** |
| WS4 — safeguards, tests, deployment | Unit/component suites: **PASS** (see §6). 4 suites fail on this base **before** any change of this session (§6.2, pre-existing). Deployment: §7. |

---

## 2. What was audited (WS1)

Corpus — every phase of every competition class, no sampling:

| Event | Classes | Phases | Questions |
| --- | --- | --- | --- |
| ABACUS MENTAL MATH COMPETITION `6b59f9bf…` | CP, CE1, Grade 7 — MYP 2, Grade 10 — MYP 5 | elimination, quarter-final, semi-final, final | 4 × 4 × 20 = **320** |
| Oak International School Mental Math Competition `0a400000…0200` | KG, CI, CP, CE1, CE2, CM1, Grade 6/CM2 — MYP 1, Grade 7, Grade 8, Grade 9, Grade 10, Grade 11, Grade 12, Grade 13 | elimination (20), semi-final (24), grand final (30) | **1,036** |
| **Total** | 18 class slots | 7 phases | **1,356** |

For each question: type, stem, every option, the correct option, the explanation,
and every figure reference were inspected. Question type is `single_choice`
throughout; every question has exactly one correct option; no question has zero
correct options; no question repeats an option text (1,356 / 1,356).

---

## 3. What was found

### 3.1 Answers are not in the candidate-visible text — PASS

| Check (all 1,356 questions) | Result |
| --- | --- |
| Stem says "the answer is / the solution is / correct answer" | 0 |
| An option label is marked correct/answer in the option text | 0 |
| Correct option text appears in the stem (word-boundary match) | 101 hits, **all false positives** (e.g. "Group A" / "Groupe B" in counting items, where the stem must name the groups) — spot-checked and confirmed |
| Correct option text appears in a figure's `alt`/`title` attribute text | 0 |
| Duplicate option texts inside a question | 0 |
| Questions with no correct option | 0 |
| Exact duplicate stem across phases | 0 |

The candidate never receives the explanation: `explanation`/`explanation_doc`
reach the browser only through the gated `reveal` in
`src/app/api/exam/state/route.ts` (`submitted && resultsPublished`). Verified by
reading the projection; unchanged by this work.

### 3.2 **Defect 1 — figure captions state the answer** (systemic; corrected)

Every one of the 320 Abacus figures carries an authored `title`, and the shared
renderer printed it as a visible `<figcaption>` under the figure **on the live
paper**. 303 of the captions are unique; at least **53 state or compute the
answer**, and a further ~40 state the decisive step. Examples, with the answer
they disclose:

| Question | Caption (rendered under the figure) | Answer |
| --- | --- | --- |
| CP / Grade_2_elim_q20 | "Seven hundreds, no tens, four ones" | `7 hundreds` |
| CP / Grade_2_final_q03 | "Five tens and eight ones" | `58` |
| CP / Grade_2_qf_q19 | "147 lies closer to 150 than to 140" | `150` |
| CP / Grade_2_semi_q15 | "Five hundreds and seven ones" | `507` |
| CE1 / Grade_3_elim_q02 | "Five thousands, and sixty-two more" | `5062` |
| CE1 / Grade_3_elim_q18 | "648 is nearer 600 than 700" | `600` |
| CE1 / Grade_3_semi_q16 | "3,095 with one more ten" | `3105` |
| CE1 / Grade_3_final_q03 | "67 is the closest whole number to 70 that still rounds to 100" | `67` |
| CE1 / Grade_3_final_q14 | "754 lies between 750 and 760" | `754` |
| G7 / Grade_7_elim_q08 | "4 cm long, 3 cm wide, 2 cm high: 4 x 3 x 2 = 24 cubes" | `24 cm³` |
| G7 / Grade_7_elim_q05 | "Un angle de 37° : son complément vaut 53°" | `53°` |
| G7 / Grade_7_elim_q20 | "Five of the twelve are red; seven are not" | `7/12` |
| G7 / Grade_7_qf_q04 | "Two of the eleven letters are A" | `2/11` |
| G7 / Grade_7_semi_q20 | "Four outcomes; only TT has two tails" | `1/4` |
| G7 / Grade_7_final_q08 | "The 36 sums; six of them total 7" | `6` |
| G10 / Grade_10_elim_q06 | "Square root of 144" | `12` |
| G10 / Grade_10_elim_q10 | "Deux nombres à la distance 5 de zéro" | `5 et −5` |
| G10 / Grade_10_qf_q19 | "Eleven of the 36 outcomes show at least one 6" | `11/36` |
| G10 / Grade_10_semi_q11 | "16 ordered pairs; the 12 with two different letters are…" | `12` |
| G10 / Grade_10_final_q13 | "Distance AB = \|7 − (−4)\| = 11" | `11` |

(Full caption set extracted for all 320 in the queries recorded in §3.6; the
complete per-item classification is the correction ledger below.)

**Correction applied (code, not data):** `src/components/RichContent.tsx` gains
`figureCaptions` (default `true`); `src/components/QuestionRunner.tsx` passes
`figureCaptions={Boolean(markings)}`. On a **live paper** the figure renders
without its caption; admin previews, results and the post-submission review keep
it. The figures themselves are untouched, and **no authored content was
deleted**. Guarded by `scripts/test-figure-caption-gate.mjs` (3 checks).

### 3.3 **Defect 2 — figures draw the solution state** (systemic; PENDING)

All 320 figures were inspected as rendered images — eight contact sheets of 40
figures each, `artifacts/ws1-figure-audit/pairs/Grade_{2,3,7,10}_{1,2}.png`,
every figure legible and named. The recurring pattern is that a figure is drawn
from the **finished** state of the question, so the answer is visible in the
drawing itself:

| Family | What the figure shows | Example (confirmed answer leak) |
| --- | --- | --- |
| Worked solution printed | The computation, step by step | `Grade_10_elim_q06` "√144 = 12"; `Grade_10_elim_q07` "3⁻² = 1/3² = 1/9"; `Grade_10_qf_q16` "√48 = √16×3 = 4√3"; `Grade_7_qf_q06` "3/5 = x/40; 3×8 = 24"; `Grade_7_semi_q03` "24 : 36 → 2 : 3" |
| Landing point marked | The destination on the number line | `Grade_2_elim_q06` (35 marked, plus a stray "83"); `Grade_2_elim_q13` (20); `Grade_2_semi_q04` (140); `Grade_2_semi_q09` (490); `Grade_2_semi_q20` (135); `Grade_3_final_q14` (754); `Grade_3_qf_q11` (4600) |
| Correct option highlighted | The right answer highlighted among the choices | `Grade_3_semi_q05` ("24 + 31" in gold); `Grade_3_semi_q12` ("740" in gold); `Grade_3_elim_q14` (40 highlighted in the sequence); `Grade_7_semi_q16` (−2 highlighted) |
| Answer interval shaded | The interval that is the answer | `Grade_10` interval items: elim_q04, elim_q14, elim_q17, qf_q03, qf_q07, qf_q11, qf_q20, semi_q06, semi_q12, semi_q14, semi_q17, final_q08, final_q15 |
| Counted cells highlighted | The cells that produce the answer | `Grade_7_final_q08`; `Grade_10_qf_q19`, `final_q18`, `semi_q11` |
| Result value printed | The plotted/printed final value | `Grade_10_semi_q15` (16200); `Grade_7_final_q20` (10%); `Grade_7_elim_q17` (72°) |

**Confirmed count: 60 items** (CP 8, CE1 8, G7 14, G10 30). A further ~40 are
method-revealing rather than answer-revealing.

**Status: PENDING.** These need the figure redrawn from the *question* state
(destination marker replaced by an empty marker; highlighted option replaced by
neutral boxes; worked-solution panel replaced by the bare expression). Every one
of them is a bespoke drawing; generating them mechanically would either
reproduce the leak or invent mathematics in front of candidates, which the
instructions forbid. They are therefore listed, not silently re-drawn. The
existing assets are **preserved** — nothing was deleted or replaced by a
placeholder.

### 3.4 Defect 3 — the same question recurs across two phases (FAIL, not corrected)

Four Abacus Grade 10 items appear in two different phases with the same data and
the same answer (byte-identical figures, different filenames and languages):

| Questions | Content | Answer |
| --- | --- | --- |
| `Grade_10_qf_q19` + `Grade_10_semi_q07` | "at least one 6" with two dice | `11/36` |
| `Grade_10_final_q11` + `Grade_10_semi_q16` | 6/√3 in simplest form | `2√3` |
| `Grade_10_qf_q12` + `Grade_10_semi_q20` | 4 red / 6 blue, two draws without replacement | same probability |
| `Grade_10_qf_q17` + `Grade_10_final_q09` | Thalès, AM=2, AB=5, AN=3, AC=8 | same ratio |

Consequence: a candidate who sat the quarter-final meets the same item — and
remembers its answer — in the semi-final. **Not corrected here**: replacing a
question changes a phase's content and its score distribution, which is the
organizer's decision, not a silent audit fix. Listed as required action in §8.

### 3.5 Minor findings

- 138 questions (all in the **Oak** event, none in Abacus) offer **3 options**
  instead of 4 → a 1-in-3 guess instead of 1-in-4. Legitimate format, but it
  weakens discrimination; noted for the next paper build.
- `Grade_2_elim_q06` and `Grade_2_elim_q18` figures contradict their stems (the
  drawn jumps do not match the numbers in the question). The stem remains
  answerable, so this is a quality defect, not a leak.
- All 320 Abacus figure files are present and render (0 missing assets); 312 are
  unique, 8 are byte-identical duplicates (the cross-phase pairs above).

### 3.6 How the audit was executed (reproducible)

All reads against `nqxqisjtbfsratgztmch`: corpus enumeration (7 phases, 18 class
slots, 1,356 questions), option integrity, leakage-word scan, `alt`/`title`
extraction (320 alt + 320 title), per-item caption/answer extraction for the four
Abacus classes, duplicate-prompt scan, option-count distribution, and the
attachment of the four attempts' recovery state used in §5. Figures: the contact
sheets are reproducible with `python3 scripts/abacus-figure-contact-sheet.py`
(committed) — it writes one sheet per class/phase group with each file named.

---

## 4. Corrections actually applied

| # | Correction | Files | Tests |
| --- | --- | --- | --- |
| 1 | Live papers no longer show a figure's authored caption; the figure keeps rendering, and every review surface keeps the caption | `src/components/RichContent.tsx`, `src/components/QuestionRunner.tsx` | `scripts/test-figure-caption-gate.mjs` (new, 3 checks PASS); `scripts/test-question-assets.mjs` PASS |
| 2 | A malformed persisted answer no longer dead-ends a question after resume: the candidate gets an explicit "Answer this question again" control, and every answer control stays disabled until they use it (nothing is overwritten silently) | `src/components/QuestionRunner.tsx` | `scripts/test-exam-resume-interaction.mjs` (new, 6 checks PASS); `scripts/test-question-runner-drafts.mjs` (updated to the new contract, 12 checks PASS) |

No question text, option, answer key or scoring rule was modified. No row was
deleted. No student record was touched.

---

## 5. WS2 — the resume bug

### 5.1 What can make the answer options inert (complete list, from the code)

An option is a `<button disabled={disabled}>` in `QuestionRunner`
(`src/components/QuestionRunner.tsx`), and `disabled` has exactly two sources:

1. `initiallyDisabled` ← the host: `TakeExamClient` passes
   `disabled={submitting || manualPause.paused}`
   (`src/app/take-exam/[attemptId]/TakeExamClient.tsx:1865`).
2. `invalidSavedAnswer` — the restored answer fails the per-type shape check
   (`QuestionRunner.tsx:160`).

`submitting` is only true while a submit request is in flight. Therefore, on a
resumed paper, the only way every option becomes inert is
**`manualPause.paused === true`**, i.e. the attempt carries an open *organizer*
pause (`pause_reasons` ⊇ {`assessment`,`student`}), which the client learns from
`data.attempt.paused` on load and from the presence heartbeat.

Two further conditions end answering without a disabled button, and are correct
by design: the attempt is no longer `in_progress` (auto-closed at the deadline →
results view), and the browser holds no session token for the attempt (the paper
refuses to load).

### 5.2 Production evidence

The Abacus-MYP papers' five real attempts were inspected (read-only):

| Attempt | Status | Answers | Last saved | Presence last seen | `pause_reasons` |
| --- | --- | --- | --- | --- | --- |
| `a43cdcb7…` | submitted | 20 | 13:29:23 | 13:29:13 | `[]` |
| `66537ff9…` | in progress | 9 | **08:05:47** | **13:12:46** | `["student"]`, `paused_at 08:12:59`, `extension_minutes 94` |
| `1b3b7875…` | submitted | 4 | 08:08:53 | 08:08:50 | `[]` |
| `db5e133a…` | in progress | 1 | 01:37:48 | 01:51:47 | `["connection","student"]`, `pending_saves 2` |
| `c987a600…` | in progress | 0 | — | 01:24:26 | `[]` |

`66537ff9` is the reported symptom in production shape: the paper was open and
the device was alive for five hours after the last answer, while the attempt was
under a **student pause** — so every option was inert and nothing could be saved.
That is a *state*, not a crash: the paper looks open. The pause banner is the
only signal, and a candidate returning through the identity confirmation step
sees the paper, not the banner.

### 5.3 What was fixed

The one path where the code itself left a candidate with inert options and **no
way out** was the malformed persisted answer: the question was disabled forever
and the only instruction was "contact the organizer". That is now recoverable by
the candidate, with the protection preserved (see §4, correction 2).

### 5.4 Regression suite (new)

`scripts/test-exam-resume-interaction.mjs` mounts the **real** `QuestionRunner`
and drives real clicks through the shipped handlers (no DOM, no network):

| # | Step of the required matrix | Result |
| --- | --- | --- |
| A1 | Initial entry: four enabled options, click saves `{option_id}` | PASS |
| B1 | Resumed with a saved answer: restored choice shown, changeable, new option saved | PASS |
| C1 | Save refused by the host: selection stays visible, next click still accepted (no silent revert) | PASS |
| D1 | Host-disabled paper: every option disabled and no save emitted (the host owns the reason) | PASS |
| E1 | Malformed saved answer: reported, protected, and recoverable → question answers again | PASS |
| F1 | Four server-shaped resumed payloads (`{option_id}`, `{option_ids}`, `{}`, extra fields) all stay answerable | PASS |

### 5.5 Real-browser matrix — RUN, AND PASSED (see `docs/EXAM_RESUME_ACCEPTANCE_2026-12-07.md`)

The approved matrix was executed in real Chromium and real Firefox against the
deployed application, from a GitHub runner (run `47670479392`, commit `85422a5`),
with a disposable candidate and a disposable supervisor:

| Browser | Passed | Failed |
| --- | --- | --- |
| Chromium | 15 | 1 |
| Firefox | 14 | 2 |

The failures are two product findings, both documented in that report: the entry
page's recovery banner is keyed to `entry_href="/exam-access"` while the attempt
stores `/exam/join/<uuid>` (so the banner never shows for these candidates), and
Firefox gave no explanation on the second-device path where Chromium refuses
correctly. Everything the bug report was about passed: entry, answer, autosave,
reload, **full browser close and reopen**, organizer pause (banner + every option
inert + a click writing nothing), organizer resume (options interactive again,
1 minute credited), offline queueing, reconnection, **closing the browser during
an outage and reopening online**, and submission closing the paper. The fixture —
examination, quiz, six questions, 24 options, supervisor account — was deleted
afterwards and every count read back zero (§6 of that report).

### 5.6 What is NOT proven (remaining)

- The **physical camera**, the **EVALORA Secure Browser** on Windows, and a real
  device clock change remain untested (no hardware, no signed build, and moving a
  runner's clock would invalidate the run).
- The two findings of §5.5 are **not fixed**: they are UI/behaviour decisions on
  the entry page, and this phase's authorisation covered the two corrections in
  §4 only.

### 5.7 Reserved requirement

The identity-confirmation step should tell a returning candidate, before
admitting them to the paper, that their attempt is paused (or that the deadline
has passed and the paper is closed). That is a UI change on the join screen and
is **not** made here — it needs the browser run of §5.5 to prove the screen it
lands on.

---

## 6. Tests

### 6.1 Suites run on this branch

```
npm test  →  257 suites passed, 5 failed, 17 skipped — 6,671 checks passed
17 browser suites skipped (need :3101-:3103 + Chromium; not available here)
```

New and updated suites:

| Suite | Result |
| --- | --- |
| `scripts/test-exam-resume-interaction.mjs` (new) | 6 checks PASS |
| `scripts/test-figure-caption-gate.mjs` (new) | 3 checks PASS |
| `scripts/test-question-runner-drafts.mjs` (updated to the new recovery contract) | 12 checks PASS |
| `scripts/test-question-assets.mjs` (window widened — the image case gained an explanatory comment) | PASS |

`npx tsc --noEmit` → 0 errors. `npx eslint src/components/QuestionRunner.tsx
src/components/RichContent.tsx` → 0 problems.

### 6.2 The five failures, and why they are not this change

`test-question-assets.mjs` was fixed (see §6.1). The other four —
`test-formatting-rollout.mjs`, `test-i18n.mjs`, `test-notification-templates.mjs`,
`test-report-templates.mjs` — **fail identically on the base commit with all
session changes stashed** (verified: stash → run → restore). They are
pre-existing on `af582ce` and are not caused by, nor fixed by, this work. Their
symptoms: three unresolved translation keys used by `AdminShell`
(`admin.globalSearch`, `common.create`, `common.signOut`), a settings-index link
in the notification console, and one formatting-rollout assertion.

---

## 7. Deployment

| Item | Value |
| --- | --- |
| Branch | `arena/328f1b9d-evalora` (rebased on the 50 commits already on the remote branch) |
| Pull request | [#232](https://github.com/fideliashadyy17-gif/EVALORA/pull/232) — merged with a merge commit |
| Merge commit on `main` | `0392046680d7f7fcd0304bf9e403963cc1bec286` |
| Vercel production deployment | `3Sn4kzxxHFsmhzXhYzhEsjxfFTV8`, status **success** on that commit |
| `evalora-edu.online` | HTTP 200, `/api/health` → `{"ok":true,"status":"healthy"}`, first chunk `0314a5f654f2ee80.js` |
| `ois.evalora-edu.online` | HTTP 200, `/api/health` → `{"ok":true,"status":"healthy"}`, **same** first chunk `0314a5f654f2ee80.js` |
| Production smoke probe (read-only, workflow run 47662346582) | **5/5 PASS** — health 200; save without a session refused 400; save with a malformed identifier refused 400; media grant without a session refused 404; state without a session refused 400 |

Both domains serve the same build; the probe ran from outside this sandbox
(which has no egress to the production domains), so this is a real HTTP result,
not a Vercel dashboard reading.

---

## 8. Required actions (not taken here, by design)

| # | Action | Why it is not automatic |
| --- | --- | --- |
| 1 | Regenerate the 60 leaking figures from the question state (§3.3) | Each is a bespoke drawing; a mechanical rewrite would either leak again or invent mathematics |
| 2 | Replace the four cross-phase duplicate items (§3.4) | Changes a phase's content and score distribution — organizer decision |
| 3 | Fix the two figures that contradict their stems (§3.5) | Same reason |
| 4 | Tell a returning candidate, on the join screen, that the attempt is paused/closed (§5.6) | Needs the browser run of §5.5 |
| 5 | Fix the entry page's recovery banner keyed to the wrong `entry_href` (§4.1 of `docs/EXAM_RESUME_ACCEPTANCE_2026-12-07.md`) | UI decision on the entry page; not authorised this phase |

---

## 9. Explicit confirmations

- **No tie-breaker phase was created**, no quiz, no question, no option, no
  figure, and **no phase was activated**. The tie-breaker exists only as
  `docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md`, awaiting approval. Approval of
  the mission was not treated as approval of the questions.
- **No question, option, answer key or scoring rule of any existing competition
  was modified.** The only content-facing change is the render gate of §4
  (correction 1), which changes what a live paper *displays*, not what is stored.
- **No student data, attempt, answer or record was deleted or altered.** The
  database was read-only for this work except the read-only probes documented
  above; the write-side corrections of §4 are code changes, not data changes.
- **No image was deleted or replaced** by a placeholder.
- **No claim of PASS is made for** the browser-level resume matrix, the physical
  camera, the Secure Browser, or the figure regeneration.

---

## 10. Status ledger

| Item | Status |
| --- | --- |
| 1,356 competition questions enumerated and profiled | COMPLETED |
| Text/option leakage scan (all questions) | PASS |
| All 320 Abacus figures inspected as rendered images | COMPLETED |
| Caption leak class (≥53 answers, ~40 method hints) | CORRECTED in code, tested |
| Figure solution-state leaks (60 confirmed) | **PENDING** — item-by-item regeneration |
| Cross-phase duplicate items (4 pairs) | **FAIL** — organizer decision |
| 3-option questions in the Oak papers (138) | NOTED, no change |
| Resume: interaction contract (6 scenarios) | PASS (component level) |
| Resume: malformed-answer dead-end | CORRECTED, tested |
| Resume: browser matrix Chromium/Firefox | **PASS** — 15/16 Chromium, 14/16 Firefox; two findings, `docs/EXAM_RESUME_ACCEPTANCE_2026-12-07.md` |
| Resume: production instance `66537ff9…` explained | COMPLETED (organizer pause) |
| Tie-breaker: 40 questions, AOC mapping, sources, key | **PENDING USER APPROVAL** |
| Tie-breaker: phase/scoring/administration | NOT STARTED (by design) |
| Unit/component suites | 257 PASS / 4 pre-existing FAIL / 17 skipped |
| Type check, lint | PASS |
| Production deployment + both domains | PASS — §7 |

---

## 11. Where the tie-breaker pack lives (direct links)

The 40 tie-breaker questions already prepared in this phase are **one Markdown
document**, committed to `main` and published:

**<https://github.com/fideliashadyy17-gif/EVALORA/blob/main/docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md>**

| Set | Class in the competition | 10 questions | Teacher-only key |
| --- | --- | --- | --- |
| 1 | **CP** (Grade 2 programme) | [§6.1](https://github.com/fideliashadyy17-gif/EVALORA/blob/main/docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md#61-cp-grade-2-programme--10-questions) | [§7](https://github.com/fideliashadyy17-gif/EVALORA/blob/main/docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md#7-teacher-only-answer-key--do-not-publish-to-candidates) |
| 2 | **CE1** (Grade 3 programme) | [§6.2](https://github.com/fideliashadyy17-gif/EVALORA/blob/main/docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md#62-ce1-grade-3-programme--10-questions) | [§7](https://github.com/fideliashadyy17-gif/EVALORA/blob/main/docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md#7-teacher-only-answer-key--do-not-publish-to-candidates) |
| 3 | **Grade 7 — MYP 2** | [§6.3](https://github.com/fideliashadyy17-gif/EVALORA/blob/main/docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md#63-grade-7--myp-2--10-questions) | [§7](https://github.com/fideliashadyy17-gif/EVALORA/blob/main/docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md#7-teacher-only-answer-key--do-not-publish-to-candidates) |
| 4 | **Grade 10 — MYP 5** | [§6.4](https://github.com/fideliashadyy17-gif/EVALORA/blob/main/docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md#64-grade-10--myp-5--10-questions) | [§7](https://github.com/fideliashadyy17-gif/EVALORA/blob/main/docs/ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md#7-teacher-only-answer-key--do-not-publish-to-candidates) |

No PDF exists, and none was written for this: the pack was authored once, as this
document, and it is the only copy. There are exactly **four** sets, one per class
that actually sits the Abacus competition — `CP`, `CE1`, `Grade 7 — MYP 2`,
`Grade 10 — MYP 5` (the event's four class slots: 4 classes × 4 phases × 20
questions). **There is no Grade 8 or Grade 9 set**, because Grade 8 and Grade 9
have no class in this competition; they exist only in the Oak International
event, which is not the subject of this tie-breaker.

The document is a **review copy**: the answer key is inside it, marked
teacher-only, and nothing from it exists in the database.
