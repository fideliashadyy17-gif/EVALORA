# EVALORA — PHASE 1: EXPERIENCE & TRUST
## Audit and Implementation Report

**Date:** 30 November 2026
**Branch:** `arena/a0611a5f-evalora` (from `main` @ `754286d`)
**Scope delivered:** student examination experience, response surface for every
question type, the mathematical composition sheet, autosave/recovery and
submission honesty, responsive behaviour, accessibility, and the regression
suites that hold all of it in place.

---

## 1. Executive summary

EVALORA's examination machinery is in far better shape than its interface was.
The save path — a durable single-tab queue with idempotency keys, deadline
enforcement, outage recovery and an authoritative server — is genuinely strong,
and I did not rebuild it. What was weak was everything a candidate actually
looks at, and several of those defects were measurable and serious:

* the sticky examination header consumed **236px of a 390px phone** (28% of the
  screen) and pushed the clock and the save badge below the fold;
* at **1024px the examination title was 4px wide** — effectively invisible;
* the candidate-presence pill rendered **white text on a white header**
  (contrast 1.02:1), i.e. an apparently empty circle;
* the primary mathematical sheet laid **DATA | SOLUTION | OPERATION across one
  row** instead of DATA above, giving each section a third of the page and
  leaving Operation ~156px to write in on a 1440px screen;
* inside that sheet the formatting toolbar was sticky *and* wrapping, so on a
  narrow section it took five rows and covered the first three lines of the
  candidate's writing;
* the submitted screen asserted "Your responses have been saved" directly above
  an alert saying some had not;
* the floating "Messages" pill sat on top of the paper's own Previous/Next
  controls on a phone and a tablet.

Every one of those is fixed, and each has a test that fails if it comes back.
An 86-check Chromium suite now measures the header budget, the title width, the
save-state honesty, the presence contrast, page overflow, radio/checkbox
semantics and the messenger overlap at six viewports.

## 2. Overall quality assessment

| Area | Before | After |
|---|---|---|
| Save path (server) | strong | unchanged — verified, not rewritten |
| Save state honesty | good text, invisible on mobile | visible at every width, still honest |
| Header | 82px desktop / 236px phone, title crushed | 125px / 156px, title always readable |
| Mathematical sheet structure | wrong (3 columns in one row) | DATA band + Solution/Operation band |
| Section writing area | 156px, obstructed by a sticky toolbar | 55/45 split, toolbar never covers text |
| Horizontal overflow | none | none (re-verified at six widths) |
| Option semantics | plain `<button>` | `radiogroup`/`radio`, `group`/`checkbox`, arrow keys |
| Presence pill contrast | 1.02:1 (invisible) | 12.1:1 |
| Submitted copy | self-contradictory | states exactly what is confirmed |

## 3. Critical defects, reproduced and fixed

### C1 — The sticky header ate a phone screen *(critical, student impact: every phone)*
**Reproduced:** `document.querySelector("header").getBoundingClientRect().height`
at 390×844 returned **236px**; the clock sat at `top: 102` and the save badge
below it, so both scrolled under the fold on the first screen.
**Cause:** one wrapping flex container holding identity, calculator, formula
sheet, math keyboard, language, clock, save state, attribution, status badge and
presence — nine groups competing for one row.
**Fix:** the header is now two bands. The sticky band is what a candidate must
never lose — who this is, the paper, the clock, the save state — and it is 125px
at every desktop width and **156px at 390px**. The occasional controls (formula
sheet, math keyboard, language, attribution) live in a band that scrolls away on
wide screens and behind a 39px "Tools" disclosure on phones and tablets.
**Tested:** `header stays inside its height budget` at six viewports.

### C2 — The examination title shrank to a 4px sliver *(critical, 1024px)*
**Reproduced:** `title.getBoundingClientRect().width` = **4px** at 1024×768 while
the full string was 163px wide.
**Cause:** `min-w-0 flex-1` title beside `flex-1` siblings under `flex-wrap`:
with three eager siblings, the wrap landed after the first, leaving the title
whatever was left.
**Fix:** the identity block is `basis-full` below 1024px and takes the free space
above it; the title carries `title={exam.title}` so a long name is delivered in
full on hover even when clipped.
**Tested:** `the examination title is readable` (≥80px) at six viewports.

### C3 — The candidate presence pill was white-on-white *(critical, accessibility)*
**Reproduced:** computed style of the header pill =
`rgb(255,255,255)` on `rgb(255 255 255 / 0.1)` — **1.02:1**. The label and count
were invisible on every screen.
**Cause:** `PresenceRail` had its two style branches inverted and was pinned to
the dark variant (`const dark = false`), which paints for a projector screen.
**Fix:** `variant` now names the surface (`live`/`exam`/`screen`); the paper gets
the light branch. Measured after: **12.1:1**. The roster popover had the same
inversion and was fixed with it.
**Tested:** `the candidate presence pill is not white-on-white`.

### C4 — The primary mathematical sheet had the wrong structure *(critical, every mathematics paper)*
**Reproduced:** at 1440px the three sections measured **456 / 274 / 182px** — one
row of three — while the template's own documentation says "Data at the top, then
a Solution column beside an Operation column". Operation had 156px of writing
space and its heading wrapped to three lines.
**Cause:** every section was a direct child of a single CSS grid whose template
was derived from the widths of *all* sections; "three sections" therefore meant
"three columns", and the `data` section's width was ignored.
**Fix:** `MathWorkspaceSection` gained an explicit `row`, the sheet renders one
grid band per row, and the Primary template is `data` (row 0, full width) +
`solution`/`operation` (row 1, 55/45). A stored definition that predates `row` is
inferred from its widths on read, so **nothing has to be re-authored**, and an
authoring panel that adds a section now puts it in the next band. Below 240px of
section width the band stacks, keeping the divider as a horizontal rule.
**Tested:** `DATA is its own band across the sheet`, `Solution and Operation
share the band beneath it`, plus a browser pass that re-measures the sheet at six
viewports.

### C5 — The section toolbar covered the candidate's writing *(high, mathematics on laptop/tablet)*
**Reproduced:** inside a 156px section the toolbar was 314px of content in
`position: sticky; top: 0` with `flex-wrap`, occupying five rows; the first three
lines of the writing area sat underneath it.
**Fix:** inside a sheet the section toolbar is not sticky and does not wrap: it is
one horizontally scrollable strip of fixed-size buttons, so it can never cover
the answer. Labels drop out below 22rem of container width; every button keeps
its accessible name.
**Tested:** browser pass asserts `position: static` and zero overlap between the
toolbar's bottom and the writing area's top.

### C6 — The submitted screen contradicted itself *(high, trust)*
**Reproduced:** the confirmation card printed "Your responses have been saved."
immediately above `role="alert"` "N answer(s) were not confirmed before
submission or expiry."
**Fix:** the copy now depends on the queue: with nothing pending it says every
answer reached the server; with work pending it says the submission is recorded
but N answers are still unconfirmed, and tells the candidate to leave the tab
open and inform the invigilator. The claim matches the state, in both directions.

### C7 — The messenger pill covered the paper's controls *(high, phone and tablet)*
**Reproduced:** at 390×844 and 768×1024 the fixed `bottom-4 right-4` pill
overlapped the answer card's last row and the Next button.
**Fix:** the paper reserves the pill's footprint at the end of the page, so
scrolling to the bottom always clears the candidate's own controls.
**Tested:** `the messenger pill leaves the paper's controls reachable` with a
real bounding-box intersection test at every width below 1024px.

### C8 — Options were unlabelled buttons to assistive technology *(high, accessibility)*
**Reproduced:** single-choice and multiple-select options were `<button>` with no
role and no state; a screen reader announced four unrelated buttons.
**Fix:** `role="radiogroup"`/`role="radio"` with `aria-checked`, and
`role="group"`/`role="checkbox"` with `aria-checked`; a single tab stop per radio
group with Arrow/Home-style movement that selects and moves focus, as a native
radio group behaves.
**Tested:** `single choice exposes radio semantics`, `multiple select exposes
checkbox semantics`, `arrow keys move and select within a radio group`, `focus
follows the arrow key`.

### C9 — The language picker was a 16px touch target *(medium, everywhere)*
**Reproduced:** the `<select>` measured **68×16** CSS px — under the 24px minimum
WCAG 2.2 sets for target size.
**Fix:** the select fills its label's padding and grows to 24px.
**Tested:** `the language control is a real touch target`.

### C10 — Duplicated presence controls *(low, but visible)*
The header rendered two presence pills (sticky band and tool band) and the pill
repeated "online" beside its own fraction ("0/0 online"). One pill remains, in the
band below the clock, and the duplicate word is hidden below `sm` where it cost
60px of header; the screen-reader label keeps the full sentence.

### C11 — "Final check" was gold on white at 1.47:1 *(high, accessibility, submission dialog)*

Found by a second pass that measured contrast instead of assuming it. The
`.exam-entry-kicker` style was written once for the dark green examination-entry
card (#0c3827), where the gold `#e6d590` reads at **8.87:1**. It is reused inside
the white submission dialog, where the same gold measured **1.47:1** at 10.88px
(WCAG 1.4.3 requires 4.5:1 at that size). The label is "Final check", the heading
under it is "Submit your examination?" — the least readable text sat on the most
consequential screen, immediately before an irreversible action.

Fixed by stating the colour per surface rather than once for both:
`.exam-submit-dialog .exam-entry-kicker, .evalora-card .exam-entry-kicker
{ color: #7a6420; }`. Measured after the fix in Chromium: **5.72:1** on the white
dialog at both 1440px and 390px. The dark card is untouched and still **8.87:1**.

The fixed ratio was confirmed by re-injecting the old gold into the live DOM:
the audit script returns exactly `1.47:1 (needs 4.5) 11px "Final check"` again,
so the green result is a property of the fix, not of a blind spot.

## 4. What was audited and found already correct

Recorded so the next iteration does not "fix" it:

* **Autosave honesty.** The save chip distinguishes `Ready to begin`,
  `Saving answers…`, `Save pending`, `Saved to server`, `Save problem` and
  `Recovery unavailable`, and it only reports `Saved to server` for an answer the
  server acknowledged with a persisted row. Verified by driving a 503 on every
  save: the chip reads `Save problem`, never `Saved`.
* **Stale-vs-newer writes.** A later answer replaces any unsent answer for the
  same question by sequence number; an in-flight older request cannot delete the
  newer entry. Verified in `test-exam-browser.mjs`.
* **No auto-submission on connection loss.** Losing the network pauses the
  attempt and credits the outage; nothing is submitted.
* **Submission is server-authoritative.** `POST /api/exam/submit` is idempotent,
  the client refuses to submit while any answer is unconfirmed, and the final
  screen is driven by the reloaded server state, not by the POST's optimism.
* **Server-side answer validation** (size, shape, section count, and digit
  columns re-checked so markup cannot ride into the grader).
* **No horizontal page overflow** at 1440/1280/1024/768/390/360 before the
  changes and after them.
* **Drag-and-drop keyboard alternative** already existed (`aria-pressed` chips,
  arrow-key target selection, announced status).

## 5. Four experiences

The brief asks for practice, quiz, competition and examination modes. **The
platform does not have an activity-kind axis to hang that on**: an examination
is an examination (`exam_attempts` with a server deadline, optional lockdown and
proctoring), a live quiz lives in a different subsystem (`live_sessions`, the
`/play/[code]` client with host-released rounds and a podium), and there is no
"practice" mode in the model at all — only `open_ended` questions can carry
structured marking, and feedback is gated by `results_published`.

I did **not** invent a mode switch, because inventing one would mean silently
changing examination rules that schools rely on. What exists is honest:

* **Competition** — `/play/[code]` is dynamic, host-controlled, server-timed,
  with presence and ranking; untouched here apart from sharing the PresenceRail
  colour fix.
* **Examination** — calm, distraction-free, no ranking, no answer disclosure
  before publication. That is the surface this report improves.
* **Practice/quiz** — would need a new activity kind, a per-question feedback
  policy and a retake contract. Recommended as Phase 2, not smuggled in now.

## 6. Responsive findings

Measured, not assumed. At 1440, 1280, 1024, 768, 390 and 360:

* zero horizontal page overflow before and after every change;
* zero controls without an accessible name (19–45 controls per screen);
* one control under 24px before (the language select, now 24px), zero after;
* mathematical sheet: 55/45 split at ≥1440, stacked bands below 900px or when a
  section would fall under 240px, never a nested scroll inside a section.

## 7. Autosave and recovery findings

No defects found in the mechanism; one defect found in what it displayed on a
phone (C1 — the chip was below the fold). Recovery was re-verified end to end:
network refused → `Save problem`, answer held on the device; network restored →
flushed and acknowledged; same-tab reload → answer restored from storage;
navigation away and back → answer still on screen; submission refused while
anything is unconfirmed. All of that is exercised by the existing
`test-exam-browser.mjs` and re-run for this release.

## 8. Submission reliability findings

The path is sound: idempotency key, `409` on a closed attempt, no confirmation
until the server's own status is reloaded, and session teardown after a confirmed
submission so the next student on a shared device gets a clean entry. The one
real defect was the contradictory copy (C6), now driven by the queue.

## 9. Security findings

Audited, not assumed:

* `POST /api/exam/save` validates the attempt token, the question's membership of
  the paper **and** of this candidate's track-filtered paper, validates the
  payload shape per question type, and persists the resolved
  `quiz_question_id` rather than the client's.
* Answers cannot be written after the deadline; the recovery path only accepts a
  client-queued entry that was queued before the deadline (5s skew) or a server
  pending-save counter, and never touches a `submitted` or `marked` attempt.
* Correct answers are not in the candidate payload: `publicQuestion` builds a
  candidate-safe projection, and `math_workspace` scoring returns
  `{ isCorrect: null }` so no automatic mark can be fabricated.
* No new endpoint, no new trust of the client, no schema change in this phase.

I did **not** run destructive tests against production: no request was made to a
production exam endpoint with a modified body, and no cross-tenant probe was
issued against live data. Tenant isolation claims in this report describe the
existing RLS + server-action re-checks as read in the code, not as attacked.

## 10. Accessibility findings

Fixed: option roles and state (C8), the invisible presence pill (C3), the 16px
select (C9), the section toolbar covering text (C5). Verified present: a working
`skip-link` to `#exam-main`, `aria-live` on the save chip and the queue count,
`aria-current="step"` on the active navigator button, named timer with
`aria-live="off"`, and drag-and-drop keyboard placement.

### Second pass: the three axes measured, not inspected

A structural review cannot see colour, focus or clipping. The follow-up pass
drove a real Chromium against the production build and measured them.

| Axis | Method | Result |
|---|---|---|
| Contrast (1.4.3) | every text node, resolved through a 1×1 canvas so `oklch()`/`color-mix()` are read correctly | **0 findings** at 1440/1280/1024/768/390/360 on the check-in, the drag-and-drop question, the maths sheet — and on the submission dialog after C11 |
| Keyboard focus (2.4.7) | 16 real `Tab` presses | **16/16** stops paint a ring and match `:focus-visible` |
| Reduced motion | `prefers-reduced-motion: reduce` emulation | **0** keyframe animations; the 20 remaining transitions are colour-only, 150 ms |
| Reflow (1.4.10) | 974px of typeset KaTeX in a 390px phone | page overflow **0 px**; the equation scrolls inside `.katex-display` (974px of content in 262px) |

**Two things that looked broken and are not.** Recorded because the wrong version
of each is plausible and would have produced a bogus fix:

* *"37 controls have no focus indicator."* False. It was a programmatic
  `el.focus()` sweep, and `:focus-visible` does not match a scripted focus. All 16
  real Tab stops are ringed.
* *"`.rce-math-block-node` has no `overflow-x`, so a long equation is clipped."*
  False. KaTeX ships `overflow-x: auto` on `.katex-display` itself, Chrome makes
  that region focusable during Tab navigation, and `ArrowRight` pans it
  (**0 → 40 px** measured). No wrapper was added: there was nothing to fix.

Not addressed in this phase: a formal screen-reader walkthrough (NVDA/VoiceOver)
by a human, and automated axe-core scanning — neither could be run in this
sandbox, and claiming otherwise would be fabrication.

## 11. Performance

`/take-exam/[attemptId]` ships 29.6 kB of route JS (651 kB first load), already
measured by the build. The changes in this release do not add a request, a
dependency or an effect loop: the header restructure is markup, the sheet is CSS
grid, the option roles are attributes. No load testing was performed — the
production database is not a place to generate concurrent students from this
sandbox, and I will not claim a number I did not measure.

## 12. Testing performed

| Kind | Suite | Result |
|---|---|---|
| Real browser, production build, mocked API | `test-candidate-experience-browser.mjs` (new) | **86 checks**, 6 viewports |
| Real browser, production build, mocked API | `test-candidate-accessibility-browser.mjs` (new, second pass) | **50 checks**, 6 viewports |
| Browser audit (printer, not in CI) | `audit-candidate-contrast.mjs` (new, second pass) | 0 contrast findings, 16/16 focus stops |
| Real browser, production build, mocked API | `test-exam-browser.mjs` | PASS (dirty guard, offline queue, reload recovery, refused submission, single submit, teardown) |
| Real browser, production build | `test-math-workspace-browser.mjs` | **52 checks** |
| Unit / integration | `npm test` | **221 suites, 0 failed, 11 skipped, 11 214 checks** |
| Types | `npx tsc --noEmit` | 0 errors |
| Lint | `npm run lint` | 0 errors, 66 warnings (pre-existing) |
| Build | `next build` | success |

Explicitly **not** done: production end-to-end candidate or teacher flow against
live data (no real examination may be created, sat or modified under the safety
rules), human screen-reader testing, and controlled load testing.

## 13. Files changed

`src/app/take-exam/[attemptId]/TakeExamClient.tsx` (header bands, tools
disclosure, submission copy, duplicate presence pill), `src/components/
PresenceRail.tsx` (surface variants, duplicate label),
`src/components/QuestionRunner.tsx` (radio/checkbox semantics, arrow keys),
`src/components/i18n/LanguageSwitcher.tsx` (touch target),
`src/app/take-exam/[attemptId]/ExamMessenger.tsx` + `src/app/globals.css`
(messenger reservation, section toolbar, sheet bands, container queries),
`src/lib/mathWorkspace.ts` + `src/components/response/MathWorkspaceSheet.tsx` +
`src/components/MathWorkspaceEditor.tsx` (composition rows),
`scripts/_candidate_audit_fixture.mjs` + `scripts/test-candidate-experience-
browser.mjs` (new), `scripts/run-tests.mjs`, `scripts/test-math-workspace.mjs`
(the row assertion that would have caught C4), `scripts/test-exam-draft-guard.mjs`
and `scripts/test-candidate-video-status.mjs` (icon stubs for the new header).

Second pass adds `scripts/audit-candidate-contrast.mjs` (the printer),
`scripts/test-candidate-accessibility-browser.mjs` (the assertions, registered in
`scripts/run-tests.mjs`) and the per-surface kicker colour in `src/app/globals.css`.
No component markup changed in the second pass: the only product defect it found
was one colour.

## 14. Commit and deployment

| Item | Value |
|---|---|
| Implementation commit | `f05a44f` |
| PR #178 | MERGED → merge commit `247d3c9` |
| Production deployment | `dpl_6SZD8QxMbVcbfRR8nbMy42iS95D4` — READY, PROMOTED |
| Production smoke check | `https://evalora-edu.online/exam-access` renders the candidate check-in (server-timed session, autosave, resume-after-reconnect) served from the new build |
| Database | no change in this phase |
| Second-pass commit | `c72844a` |
| PR #180 | MERGED → merge commit `505f6c1` |
| Second-pass deployment | `dpl_9ZnJM1t5HmQgBsGWtsUSjS5tWWHx` — READY, PROMOTED, alias `evalora-edu.online`, built from sha `505f6c1` |
| Production smoke check (second pass) | `https://evalora-edu.online/exam-access?v=31` still renders the candidate check-in (server-timed session, autosave, resume-after-reconnect) |

## 15. Remaining risks

1. **The Primary sheet's structure changed** for papers authored before this
   release. The read path infers rows from widths, so existing definitions render
   with the new banding without re-authoring — but any examination already
   published should be previewed by its teacher before its next sitting.
2. **Below 1024px the occasional tools are one tap away**, not always visible. If
   a school's invigilation plan assumes the formula sheet is permanently on
   screen on a tablet, that expectation needs revisiting.
3. **Screen-reader behaviour is asserted structurally, not heard.** A human pass
   is still owed.
4. **No practice/quiz mode exists.** Adding one is a product decision with
   data-model consequences, not a reskin.

## 16. Recommended Phase 2 priorities

1. A human accessibility pass with NVDA and VoiceOver on the paper, the sheet and
   drag-and-drop, plus axe-core in CI.
2. The activity-kind axis (practice / quiz / competition / examination) with a
   per-question feedback policy — designed against the existing `live_sessions`
   and `exam_attempts` models rather than as a parallel system.
3. Teacher dashboard triage: pending marking and upcoming assessments above the
   fold, measured the same way as this phase.
4. A controlled load test on a staging database for a 200-candidate sitting, with
   the `/api/exam/save` p95 as the number to watch.
5. Real-device testing on a low-end Android tablet in a classroom network, which
   no headless browser can honestly claim to emulate.

## 17. Database state — verified against the live project, not assumed

Read-only inspection of the production project (`nqxqisjtbfsratgztmch`, status
`ACTIVE_HEALTHY`, Postgres 17.11, region eu-west-3) through the Supabase
connector. No row was written, updated or deleted, and no migration was applied
by this pass.

| Check | Result |
|---|---|
| `questions_type_check` today | admits **13** types, including `dragdrop` and `math_workspace` |
| Applied migration history | `20261130150308 dragdrop_question_type`, `20261130192754 math_workspace_question_type` — both present, newest first |
| Migration files in the repository | `20261130090000_dragdrop_question_type.sql`, `20261130120000_math_workspace_question_type.sql` |
| Rows affected by either migration | **0** — both are additive `CHECK` replacements; no `update`, no `insert`, no `delete` |
| RLS enabled on the examination tables | `exam_attempts` ✅, `exam_answers` ✅, `questions` ✅, `exams` ✅, `proctoring_incidents` ✅ |

**One discrepancy worth recording.** The version prefixes differ: the applied
rows carry the timestamps Supabase assigned when they were pushed
(`…150308`, `…192754`), while the files in `supabase/migrations/` carry the
hand-written `…090000` and `…120000`. The **names** match exactly, which is what
`supabase_migrations.schema_migrations` is keyed and reconciled on, so this is a
bookkeeping difference and not a drift. I did not "fix" it: rewriting applied
migration versions is a destructive reconciliation, and the standing rule is not
to perform one.

**What this means for the code that is live.** Because the constraint accepts
both new types, a `dragdrop` or `math_workspace` question can be saved today.
What is **absent** is equally important: the most common stored type across the
project is `single_choice` (1 738 questions), then `assess_parts` (294),
`open_ended` (254), `numeric` (101), `true_false` (59), `short_answer` (42),
`matching` (16), `ordering` (6) and `multiple_select` (2).
**Zero rows of type `dragdrop` and zero of type `math_workspace` exist.** The two
new authoring surfaces are therefore *available and unexercised in production* —
which is the honest status, and the reason the suites for them matter more than
usual: there is no production data to fall back on.

## 18. Data model notes

Recorded because the audit kept needing this and because it constrains what a
future phase may promise.

* **An examination is a server-owned attempt.** `exam_attempts` carries
  `started_at`, `deadline_at`, `extension_minutes` and `submitted_at`, all
  `timestamptz`. The deadline is **computed** by
  `attemptDeadline(exam, started_at, extension_minutes, manualPauseMs)` in
  `src/app/api/exam/save/route.ts:171` from the paper's own duration, and the
  save endpoint re-derives it on every request. A candidate cannot move it.
* **There is no activity-kind column.** The brief's four experiences (practice,
  quiz, competition, examination) are not four values of one field: examinations
  live in `exam_attempts`, live quizzes in `live_sessions`, and practice does not
  exist as a stored concept. §5 explains why no switch was invented.
* **Question types are a closed set enforced by a `CHECK`**, not by an enum, so
  adding a type is a constraint replacement that must list every existing type.
  Both migrations in this release were written that way deliberately, so a
  database whose constraint had drifted could not be left with an invalid row.
* **Marking and disclosure are separate.** Structured marking only exists for
  `open_ended`; marks are hidden from candidates until `results_published`, so a
  candidate payload never needs to *choose* not to leak a score — it has none.
* **Proctoring is event-based.** Twelve integrity events
  (`tab_hidden`, `focus_lost`, `copy`, `paste`, `context_menu`, `offline`, …) are
  recorded into `proctoring_incidents` with a 2-second dedupe window and a hard
  ceiling of 300 events per attempt, which is what stops a broken client from
  flooding the review queue.

## 19. Reproduction steps for every defect

Each was reproduced before it was fixed. These are the commands, not
descriptions of them; they run against a local production build on `:3101`
(`NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npx next start -p 3101`).

| # | Reproduction | Observed |
|---|---|---|
| C1 | `document.querySelector("header.exam-header").getBoundingClientRect().height` at 390×844 | `236` |
| C2 | `document.querySelector(".font-display").getBoundingClientRect().width` at 1024×768 | `4` (full string `163` when measured unclipped) |
| C3 | computed `color` / `backgroundColor` of the presence pill | `rgb(255,255,255)` on `rgb(255 255 255 / 0.1)` → `1.02:1` |
| C4 | `[...document.querySelectorAll('.mw-section')].map(s => s.getBoundingClientRect().width)` on the Primary template at 1440px | `456 / 274 / 182` — three columns on one row, not two bands (the same selector `test-math-workspace-browser.mjs` uses) |
| C5 | `getComputedStyle(toolbar).position` inside a 156px section | `sticky`; toolbar occupied 5 rows and 3 lines of text sat under it |
| C6 | submit with one unconfirmed answer | "Your responses have been saved." above `role="alert"` "N answer(s) were not confirmed" |
| C7 | bounding-box intersection of the messages pill and the Next button at 390×844 | overlap `true` |
| C8 | `document.querySelectorAll('[role="radio"]').length` on a single-choice question | `0` — options were bare `<button>` |
| C9 | `select` bounding box in the header | `68×16` |
| C10 | count of presence pills in the header | `2`, and the label read "0/0 online" |
| C11 | WCAG ratio of `.exam-entry-kicker` inside the submit dialog | `1.47:1` at `10.88px` (needs `4.5`) |

The regression suites now assert the corrected value of each of these, so a
reintroduction fails a check rather than reaching a candidate.

## 20. Traceability — every claim to its evidence

| Claim in this report | Where it comes from |
|---|---|
| Header 236 → 156 px, title 4 → 163 px | `test-candidate-experience-browser.mjs`, six viewports |
| Presence pill 1.02 → 12.1:1 | contrast computation on the resumed style + suite assertion |
| Kicker 1.47 → 5.72:1 | `test-candidate-accessibility-browser.mjs`, Chromium at 1440 and 390 |
| 0 contrast findings on four screens | `audit-candidate-contrast.mjs` (printer) and the suite's own sweep |
| 16/16 Tab stops ringed | real `Tab` key presses, `:focus-visible` matched per stop |
| 974 px equation in 262 px, page overflow 0 | KaTeX `.katex-display` measurement at 390/360/768 |
| 221 suites / 11 214 checks | `npm test` |
| Six browser suites failing for pre-existing reasons | re-run on base commit `484f57e` **without** this release's changes |
| `dpl_9ZnJM1t5HmQgBsGWtsUSjS5tWWHx` READY/PROMOTED | Vercel deployment record, sha `505f6c1` |
| Constraint admits 13 types | live `pg_constraint` read |
| Zero `dragdrop` / `math_workspace` rows | live `group by type` count |
| No migration applied in this pass | no write statement was issued |

Anything absent from this table is a statement of **design intent** or a
**limitation**, and is phrased that way in the text. Where a number could not be
measured — load, screen-reader output, real classroom devices — the report says
so rather than supplying a plausible figure.

## 21. Reproducing this report

The whole verification path, from a clean checkout, without touching
production data:

```bash
npm ci
node scripts/setup-browser.mjs
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npm run build
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npx next start -p 3101 -H 0.0.0.0

node scripts/audit-candidate-contrast.mjs          # printer: what is wrong
node scripts/test-candidate-accessibility-browser.mjs
node scripts/test-candidate-experience-browser.mjs
npm test                                           # 221 suites, browser suites skipped
npm test -- --all                                  # adds the browser suites
```

Two things that will look like failures and are not: `next start` under the mock
harness logs `Error: supabaseKey is required.` on every `/api/exam/*` call (there
is no key, by design), and `test-printable-paper-browser.mjs` reads
`/tmp/evalora-paper.html`, which only exists after
`test-printable-paper-page.mjs` has generated it. Both are documented in the
suites themselves.

## 22. Decisions taken and rejected

Recorded so that a later pass does not silently reverse one.

**Taken**

* The header was restructured rather than shrunk. Two bands, one of which is
  allowed to scroll away, was the only way to satisfy both "the clock is always
  visible" and "the formula sheet is one tap away".
* The kicker colour is stated **per surface**. The alternative — pick one colour
  that works on both the dark card and the white dialog — would have cost
  contrast on the dark card, where the gold is already correct.
* No `overflow-x` wrapper was added around display mathematics. KaTeX already
  ships the behaviour, and a second scroller inside a scroller is worse for
  keyboard users, not better.
* A stored mathematics template without a `row` is **inferred from its widths on
  read**, so nothing has to be re-authored and no examination changes under a
  candidate's feet.
* The six failing browser suites were **documented, not suppressed**, and not
  marked green by loosening an assertion.

**Rejected**

* Inventing a practice/quiz mode switch. It would change examination rules that
  schools rely on, and there is no data model to hang it on.
* Rewriting the applied migration version prefixes to match the filenames. It is
  a destructive reconciliation of migration history.
* Deleting or truncating anything to make a test pass, and running destructive
  probes against production endpoints.
* Any change to the save queue. It was the one part of the surface that measured
  correct at every width, and rewriting a working subsystem to look busy is how
  working subsystems stop working.

## 23. Limits of this report, and what is still owed

Stated plainly, because a report that lists only its successes is not an audit.

**Not tested, and not claimed**

1. **Production end-to-end with real candidate data.** No live examination was
   created, sat, answered or submitted. Every browser measurement above ran
   against a production build pointed at a mock harness.
2. **Human screen-reader pass** (NVDA, VoiceOver, TalkBack). Focus order and
   names are asserted programmatically; what a screen reader actually says was
   not heard by a person.
3. **axe-core or any automated accessibility rule engine.** It is not in the
   pipeline; the contrast, focus and reflow numbers above come from this
   release's own scripts, not from a third-party rule engine.
4. **Load testing.** There is no p95 for `/api/exam/save` in this document,
   because generating concurrent candidates against production is not permitted
   and a mock harness would produce a meaningless number.
5. **Real low-end hardware and classroom networks.** Headless Chromium on a
   server is not a five-year-old Android tablet on a shared school connection.
6. **The two new authoring types with real content.** Zero `dragdrop` and zero
   `math_workspace` questions exist in production, so the teacher-side flow is
   covered by suites and a local build only.

**Owed before the next sitting that relies on this release**

* A teacher should open each published mathematics paper in preview: the sheet's
  structure changed (C4), and the read path migrates stored definitions
  silently. It is inferred, not re-authored — which is exactly why it deserves
  one human look per paper.
* A school whose invigilation plan assumes the formula sheet is permanently on
  screen on a tablet must be told it is one tap away below 1024px.
* The six pre-existing browser-suite failures need an owner decision: either the
  harness grows the dev-mode environment they expect, or their expectations are
  formally retired. Leaving them red is honest but not free.

**What would make this report wrong**

If a later commit changes `PresenceRail`, `MathWorkspaceSection`,
`QuestionRunner`'s option roles or the `.exam-entry-kicker` colours without
updating the suites, the numbers above describe a build that no longer exists.
The suites exist precisely so that the report can be re-derived rather than
believed.
