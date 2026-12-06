# Examination resume — real-browser acceptance
## Chromium and Firefox against the deployed application · 2026-12-07

Branch `arena/328f1b9d-evalora` · commit **`85422a5`** · workflow run
**`47670479392`** (`exam-resume-acceptance.yml`) · deployment
`https://ois.evalora-edu.online` (production build of `main`).

The coding sandbox has no network path to the production domains, so the matrix
runs from a GitHub runner (real Chromium, real Firefox). Every scenario is the
candidate's own path through the real UI; no API shortcut is used to answer a
question.

---

## 1. Result

| Browser | Passed | Failed | Skipped |
| --- | --- | --- | --- |
| Chromium | **15** | 1 | 0 |
| Firefox | **14** | 2 | 0 |

Every scenario in the approved matrix passed in both browsers except two, and
both exceptions are **product findings**, not test artefacts — see §4. No
scenario was left untested.

---

## 2. The scenarios, with the evidence the run printed

Each line is the run's own `RESULT PASS` output (Chromium / Firefox quoted from
the run log; the two browsers produced identical text except where noted).

| # | Scenario | Evidence |
| --- | --- | --- |
| 1 | Public entry form admits the candidate and lands on the paper | `attempt 3671252d · 0 confirmed` / `attempt 2795c448 · 0 confirmed` |
| 2 | On a fresh paper every option is interactive | `4/4 options enabled` (both) |
| 3 | First answer reaches the server | `1/6 confirmed` (both) |
| 4 | A reload keeps the confirmed answer, keeps the paper interactive and accepts the next answer | `restored 1, now 2/6, 4/4 enabled` (both) |
| 5 | **Closing the browser and reopening it on the same device restores the paper and the answers** | `2/6 restored, 4/4 options enabled` (both) |
| 6 | A new answer after reopening is saved | `3/6 confirmed` (both) |
| 7 | A second device is refused, and says why | Chromium: `This candidate name has already been used for this examination, so a second participation is not permitted. If this is you, reopen the examination on the device where you started, or sign in with your personal candidate code…` (Firefox: see §4.2) |
| 8 | **A signed-in supervisor pauses THIS attempt through the supervision API** | `paused=true reasons=["student"]` (both) |
| 9 | **The candidate sees the organizer pause and every option becomes inert** | `banner shown, 4 options disabled` (both) |
| 10 | A click while paused writes nothing | `confirmed stayed at 3` (both) |
| 11 | **The supervisor resumes the attempt and the paper becomes interactive again** | `credited 1 min, 4/4 enabled, 4/6 confirmed` (both) |
| 12 | **Offline: an answer is queued and never claimed as saved** | `confirmed stayed at 4; the paper says an answer is awaiting confirmation` (both) |
| 13 | **Back online: the queue drains without a reload** | `5/6 confirmed` (both) |
| 14 | **Closing the browser during an outage, then reopening online, resumes and saves** | `5 restored then 6/6 confirmed, 4/4 enabled` (both) |
| 15 | **Submission closes the paper instead of leaving dead options** | `… Chromium r47670479392 Acceptance submitted Finish & exit for next student` (both) |

The eight bold rows are the ones the reported bug was about: the paper is opened,
answered, abandoned, reopened, paused by an organizer, resumed, cut off from the
network and reconnected — and the options are interactive at every step where
the product says they should be, and correctly inert only while an organizer hold
is in force.

---

## 3. How the fixture was built, and what it proves

The application itself created the candidate, the attempt and every answer — the
matrix never writes those rows directly. Only the shell around them is synthetic:

* one examination `ARENA ACCEPTANCE TEST — RESUME (synthetic 2026-12-07)`,
  access code `RESUM26`, in the OIS tenant, 90 minutes, window 10 minutes before
  to 6 hours after the run;
* one quiz of six synthetic single-choice questions (four options, one correct
  each, "which number is even", "7 + 5", …), 1 point each;
* one temporary supervisor account (`arena-resume-supervisor@arena-acceptance.invalid`,
  `supervisor` membership of the OIS tenant) whose password is derived inside the
  workflow from a passphrase, never stored in the repository and never typed into
  a URL.

The candidate identity is stamped per run (`Chromium r47670479392 Acceptance`), so
two runs can never collide and a stale candidate can never block a new one.

---

## 4. The two findings (both real, both reproducible)

### 4.1 The recovery banner on the entry page never appears for these candidates

The entry page renders an *"Unfinished examination recovery"* block when the
device holds an in-progress attempt — `readActiveCandidatePointer(local,
{ entryHref: "/exam-access" })` (`src/app/exam-access/ExamAccessClient.tsx:82`).
The attempt the entry form creates stores `entry_href: "/exam/join/<uuid>"`,
because that is what `link-access` returns. The filter therefore never matches on
`/exam-access`, and a candidate standing on the entry form sees no recovery
banner even though their own saved attempt is on that device.

The run printed the browser's own storage to prove it:

```
local:evalora-active-candidate-session = {"attempt_id":"3671252d-…","entry_href":"/exam/join/325407a2-…"}
local:evalora-attempt-3671252d-…       = {"token":"…","entry_href":"/exam/join/325407a2-…"}
```

**Severity**: recoverability only. Reopening the examination URL, or re-entering
the same codes on the same device, resumes correctly (scenarios 4–6 and 14 pass),
and the duplicate-name refusal tells the candidate to do exactly that. No answer
is lost by this defect. **Not fixed here** — it is a UI/behaviour decision on the
entry page, outside the two corrections this phase was authorised to make.

### 4.2 A second device: Chromium refuses with an explanation, Firefox gave none

In Chromium the refusal is explicit and correct (quoted in §2, row 7). In
Firefox, on this and the previous run, the second device neither reached the
paper nor was told why — the form simply stayed on screen (screenshot
`artifacts/exam-resume/firefox-07-second-device.png` in the run's artifact). The
submit button was enabled (`submit disabled before the click: false`), so this is
not the device-check gate.

**Severity**: informational. It is the *unhappy* path of an attempt that can only
be resumed on its own device; the Chromium leg proves the route does produce the
explanation. It is recorded as an inconsistency between browsers, not as a
resume failure, and it is not claimed to be fixed.

---

## 5. What this does **not** prove

* The **physical camera** — none on a runner; this phase did not test video.
* The **EVALORA Secure Browser** on Windows — no build and no Windows host here.
* **Firefox's secret-key insertion** — passwords are typed; nothing else.
* Clock behaviour across a **real device clock change** — the countdown credit was
  observed (`credited 1 min` after a pause), the device clock itself was not
  moved.
* Any real candidate's data: none was read, changed or deleted.

---

## 6. Cleanup — verified, not asserted

After the run, every row the fixture and the run created was deleted, in bounded
statements that named the fixture:

| Row | Deleted |
| --- | --- |
| proctoring incidents (created by the pause/resume events) | 11 |
| attempts (created by the application, both `submitted` at the end) | 2 |
| candidates | 2 |
| quiz questions | 6 |
| question options | 24 |
| questions | 6 |
| examination | 1 |
| quiz | 1 |
| organisation membership / profile / auth identity / auth user | 1 / 1 / 1 / 1 |

Post-cleanup counts, read back from the database:

```
exams_left 0 · quizzes_left 0 · questions_left 0 · attempts_left 0 · candidates_left 0
incidents_left 0 · answers_left 0 · users_left 0 · profiles_left 0 · members_left 0 · identities_left 0
```

No real student record, attempt, answer, mark or competition row was touched at
any point: every delete named an id created for this test.

---

## 7. Why the earlier runs failed (for the record)

The matrix was developed in this session; the earlier runs are in the run history
(`47663917653`, `47664478754`, `47665153664`, `47665874069`, `47666430468`,
`47667221579`, `47668067985`, `47669000165`, `47669734847`) and each failed for a
reason in the harness, never in the product:

| Cause | Fixed by |
| --- | --- |
| Chromium had no synthetic camera, so the entry form's device check kept the submit button disabled | `--use-fake-device-for-media-stream` + granted permissions |
| The matrix clicked the next option on the same question and expected the answered-question count to grow | answer → `Next` → answer, and `ensureUnanswered` before each offline click |
| An option's inertness was read from an `aria-disabled` attribute the component does not set | ask the browser (`isDisabled()`) |
| Two runs collided on the same candidate name (the route refuses a duplicate identity) | per-run `RUN_STAMP` in the candidate name |
| The login form was clicked before React hydrated in Chromium → native GET, password in the URL | wait for hydration, then a hard guard that fails the run if `password=` appears in the URL |
| The seeded supervisor could not sign in (NULL confirmation tokens in `auth.users`) | tokens set to `''`, matching a real account; sign-in then succeeded |
| Cleanup ran into `proctoring_incidents` guards (`Observation assessment and participant links cannot be reassigned`) | delete the incidents before the attempts |

---

## 8. Artefacts

* Run `47670479392` — commit comment carries the complete log of both legs.
* Screenshots and per-browser `summary.json`: workflow artifact
  `exam-resume-chromium` / `exam-resume-firefox` (7-day retention).
* Script: `scripts/acceptance/exam-resume.mjs`.
* Workflow: `.github/workflows/exam-resume-acceptance.yml`.
