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
