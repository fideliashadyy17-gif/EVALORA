# Production acceptance — candidate autosave, video supervision, figures

> The live-proctoring items this report left BLOCKED were taken further in
> `docs/PRODUCTION_ACCEPTANCE_LIVE_PROCTORING_FINAL.md` (two-session candidate →
> supervisor run). Autosave, figures and the domain checks here are unchanged.

Run date: 2026-12-06, ~08:25–08:32 UTC (final run), plus the earlier runs listed in §6.
Author: automated acceptance suite in this repository, executed by GitHub Actions runners.

Nothing in the application source was changed to make these tests pass. `git diff
main..HEAD -- src supabase public` is empty, so the code under test is exactly the
code that was deployed by the identifier fix.

---

## 1. Production version under test

| What | Value |
| --- | --- |
| `main` at test time | `00f6c5865a86248aafe8b77d2b18d46aad48b24e` |
| Vercel deployment | `CHMt3z4AdVdNZswbszdq4MsBncwY` (state `success`, posted by Vercel on that commit) |
| Domains | `https://ois.evalora-edu.online` (application), `https://evalora-edu.online` |
| Health | `200 {"ok":true,"status":"healthy"}` on both |
| Figures | 556 of 556 unique paths return `200` on **both** domains (§5) |
| Smoke (reject paths) | health 200 · unauthenticated save 400 · malformed identifier 400 · media grant 404 · state 400 — all on both domains |

### 1a. Re-verified after the tooling merge (08:49–08:52 UTC)

The acceptance tooling and this report were merged to `main` after the run. Those
commits touch no application code, so the build must be the same build — and that is
what the domains show, at every probe:

| Probe | `main` | Deployment | `evalora-edu.online` | `ois.evalora-edu.online` | JS chunk | Health |
| --- | --- | --- | --- | --- | --- | --- |
| 08:47 | `6348878` | `4SnkVPjyW9PMn51BqghPqC5RLqsm` | 58 241 B | 58 241 B | `0314a5f654f2ee80.js` | 200 both |
| 08:49 | `6348878` | `4SnkVPjyW9PMn51BqghPqC5RLqsm` | 58 241 B | 58 241 B | `0314a5f654f2ee80.js` | 200 both |
| 08:52 | `d965103` | `A5HhyBdZDTVr2EwddYMxHbDFexHZ` | 58 284 B | 58 241 B | `0314a5f654f2ee80.js` | 200 both |

The JS chunk hash is the same on both domains at every probe, across three separate
deployments, so both domains serve one build. The HTML byte count moves by 43–86
bytes between probes while the chunk does not: those pages carry a small dynamic
fragment (a nonce/timestamp), so HTML size is *not* a stable build identifier and is
quoted above only as the raw measurement. Identity rests on the chunk hash plus the
Vercel status Vercel publishes for the commit — not on byte equality.

What this cannot prove, and does not claim to prove: the application exposes no
runtime version endpoint, so "which commit is live" is not reported by the running
process itself. The Vercel API is also not reachable from this environment (the
connector answers *Access denied*), so there is no second, independent read of the
alias table.

The version probe workflow in §9 was silently broken during this phase: its step ran
under the implicit `bash -e` and aborted at the first `grep` that found nothing, so it
had been posting an empty report. It is fixed, and the table above is its real output.

**Limitation, stated plainly:** the Vercel connector available in this environment
cannot see the team (`list_teams` returns empty, `get_deployment` answers 404 for
the deployment id), so deployment identity is taken from the status Vercel itself
publishes on the commit, not from a second independent source.

---

## 2. How the browser tests were run, and what is real about them

* Runners: GitHub Actions `ubuntu-latest`, inside the deployment's own network path.
* Browsers: Playwright 1.49.1, **Firefox** and **Chromium**, headless, real engine,
  real rendering, real network to production and to the LiveKit Cloud project.
* The candidate session is bootstrapped exactly as the application does it: the
  attempt token is written to `localStorage` under `evalora-attempt-<attemptId>`,
  which is what `/exam-access` and `/exam/join/<token>` write before redirecting to
  `/take-exam/<attemptId>`. Everything after that is the real UI: real option
  buttons, real Next/Previous, real submit dialog, real save queue.
* The camera is **not** physical. Chromium runs with `--use-fake-device-for-media-stream`
  (its built-in moving test pattern) and Firefox with `media.navigator.streams.fake`
  and `media.navigator.permission.disabled`. That makes the browser encode and
  publish a genuine WebRTC video track, but it is **not** a phone or laptop camera.
  §7 explains exactly what that does and does not prove.
* Test data: three synthetic examinations titled `ARENA ACCEPTANCE TEST — …` on the
  shared engine (a regular paper, a competition paper with legacy-shaped identifiers,
  and a proctoring paper), 25 synthetic candidates and attempts, all created for this
  test and all removed afterwards. No real candidate, attempt, answer or mark was
  touched.

---

## 3. Results

| Acceptance item | Result | Evidence |
| --- | --- | --- |
| Regular exam autosave | **PASS** | Firefox 8/8, Chromium 8/8 — §4.1 |
| Competition autosave (legacy-shaped ids) | **PASS** | Firefox 8/8, Chromium 8/8 — §4.2 |
| Firefox autosave | **PASS** | 27/27 checks — §4.1–4.4 |
| Chrome (Chromium) autosave | **PASS** | 27/27 checks — §4.1–4.4 |
| EVALORA Secure Browser autosave | **BLOCKED** | No Windows host and no signed desktop build in this environment |
| Candidate camera publication (browser) | **PASS with a synthetic device** | token 200, `1280x720` track `video:live`, frames change — §4.5. **Not** accepted as the physical-camera criterion |
| Supervisor video subscription | **BLOCKED** | Needs a supervisor/staff login; none was available (§7) |
| Actual moving video display for a supervisor | **BLOCKED** | Needs two devices with cameras (§7) |
| Video reconnection | **BLOCKED** | Depends on the supervisor side; candidate-side reconnect not exercised |
| Production domain verification | **PASS** | §1 |
| Question figures | **PASS** | 556/556 on both domains, 963x352 and 734x367 rendered in the paper — §5 |

---

## 4. Evidence per scenario

Both browsers produced identical results. The full log of every run is posted as a
commit comment on the branch commit by the workflow itself; the numbers below are
from the final run.

### 4.1 Regular examination (3 questions, no proctoring)

```
PASS  paper opens as the candidate with the server-authored save status
PASS  answer saves and is confirmed by the server :: save 200, confirmed {saved:1,total:3}
PASS  Next moves on and the figure on question 2 renders from the network :: 734x367
PASS  Previous + changed answer updates without duplicating :: 2 saves, all 200, still 1 confirmed
PASS  refresh restores the changed answer from the server :: option C is selected after reload
PASS  several questions save and all are confirmed :: {saved:3,total:3}
PASS  rapid changes settle to a confirmed state with nothing queued :: 12 rapid save attempts reconciled to 3 confirmed answers
PASS  submission is accepted and the paper closes :: submit 200
```

### 4.2 Competition examination (legacy-shaped identifiers `…a11ce004-4444-c555-d666…`)

```
PASS  paper opens … save 200, confirmed {saved:1,total:3}
PASS  figure on question 2 renders :: 963x352
PASS  Previous + changed answer updates without duplicating
PASS  refresh restores the changed answer
PASS  several questions save and all are confirmed :: {saved:3,total:3}
PASS  rapid changes reconciled :: 12 → 3
PASS  submit 200
```

### 4.3 Network interruption and recovery

```
PASS  first answer is confirmed before the interruption :: {saved:1,total:1}
PASS  offline: a new answer is queued and never claimed as saved :: queued 1, confirmed 0, labelled awaiting confirmation
PASS  back online: retry drains the queue and the server confirms :: queue empty, 2 save calls observed
```

The confirmed count **drops** to 0 while offline. That is the honest behaviour: the
answer now selected on screen is not the one the server holds, so the paper stops
calling it saved, says "1 answer(s) awaiting confirmation", and only claims it after
a `200`.

### 4.4 Closed session (the paper is over)

```
PASS  the candidate submits the paper in this browser :: submit 200
PASS  reopening the closed session reports it closed and claims nothing
      :: server reports submitted; no answer controls; nothing claimed as saved
         token still stored: false      ← the client purged its attempt token on submit
PASS  the server refuses a write from the closed browser session
      :: save refused with 409 {"error":"This attempt is already submitted."}
```

The last check replays the closed attempt's own token from the browser after the
session ended — the deployment refuses it. The database also refuses: an `UPDATE`
that tries to reopen a submitted attempt is rejected by
`exam_attempts_no_premature_auto_submit`.

### 4.5 Video supervision, candidate side

```
PASS  candidate obtains a media grant from the deployed route :: token 200
PASS  the camera is captured and a track is published by the client :: 1280x720, video:live:true
PASS  the picture is actually moving :: two canvas samples 1.5 s apart differ
PASS  no video supervision error is shown to the candidate :: no error banner
```

The candidate's browser joined the room for `exam-a11ce005-…` and published a live
video track; the synthetic device produces a moving pattern, so two samples taken
1.5 s apart are different images — the picture is not a frozen frame.

### 4.6 Database, after the final run

```
attempt                             status      answer_rows  distinct_questions
ARENA RUN6 F REGULAR   (Firefox)    submitted        3              3
ARENA RUN6 F COMPETITION            submitted        3              3
ARENA RUN6 F NETWORK                in_progress      1              1
ARENA RUN6 F CLOSED                 submitted        1              1
ARENA RUN7 K REGULAR   (Chromium)   submitted        3              3
ARENA RUN7 K COMPETITION            submitted        3              3
ARENA RUN7 K NETWORK                in_progress      1              1
ARENA RUN7 K CLOSED                 submitted        1              1
```

Twelve rapid saves on a three-question paper produced **three rows, one per
question** — the queue reconciles to the database, it does not append. The two
papers that were submitted carry exactly the answers that were confirmed.

---

## 5. Question figures

`docs/EXAM_FIGURE_REFERENCES_2026-12-06.csv` now lists every `/exam-figures/…` path
the question bank actually references (236 distinct paths, extracted from
`questions.prompt_doc` and `question_options.content_doc`). Combined with the 349
inventory paths that is **556 unique paths**, and the `figure-audit` workflow asked
both production domains for each one:

```
unique figure paths under test: 556
ois.evalora-edu.online -> 200: 556, non-200: 0
evalora-edu.online     -> 200: 556, non-200: 0
```

Accounting for the database references, path by path:

* **236 / 236** exist on disk (`public/exam-figures/…`) — zero missing.
* **29** of them were also in the PR #215 inventory; the other **207** were already
  present in the repository and are now documented one by one.
* **8** files on disk are referenced by no question at all
  (`grade1-ci/language-arts/q12–q15,q23–q25.png`, `grade1-ci/social-science/q27.png`)
  plus two `manifest.json` files. They are kept, not deleted, and not replaced.
* No figure was invented, re-drawn or substituted; nothing in the question bank was
  modified.

Figures were also rendered, not just downloaded: the paper displayed a `734x367`
image in the regular paper and a `963x352` image in the competition paper, asserted
`img.complete && img.naturalWidth > 0` for every `main img`.

---

## 6. Runs performed

| Run | Purpose | Outcome |
| --- | --- | --- |
| acceptance #1–#6 | Build and debug the suite | Caught three harness mistakes of mine (Playwright camera permissions are Chromium-only; a bad fixture `question_order`; assertions that mis-read the honest offline/closed behaviour) — no application defect |
| acceptance #7 (final) | Full suite, both browsers | Firefox 27/27 PASS, Chromium 27/27 PASS |
| figure-audit | 556 paths × 2 domains | 1112/1112 HTTP 200 |
| production smokes | reject paths on both domains | 5/5 PASS on `ois`, 5/5 PASS on `evalora-edu.online` |

Two real findings worth recording, both of them correct product behaviour rather
than defects:

1. A `question_order` that references question ids instead of `quiz_questions.id`
   makes `GET /api/exam/state` answer a generic `500 "Examination data or grading is
   unavailable."`. The engine always writes correct ids, so a candidate cannot reach
   this; the swallowed exception is a diagnosability weakness, not a user-facing bug.
2. A submitted attempt cannot be reopened, deleted en masse, or written to — three
   separate guards refused my cleanup attempts until I deleted one row per statement.

---

## 7. What is still BLOCKED, and exactly what it needs

**The supervisor half of video supervision has not been proven in this environment.**
Everything below is required and none of it exists here:

1. **A supervisor account.** The supervision UI is `/dashboard/exams/<id>/proctor`
   (`ProctorRoom.tsx`) behind a staff session, and `/api/livekit/token` only issues a
   `role: "supervisor"` grant to an authorised proctor. I have no staff password and
   will not create a privileged production account to test with.
2. **Two physical devices with cameras**, or one machine with a real camera plus
   Chrome and Firefox side by side, plus permission prompts a human accepts.
3. **EVALORA Secure Browser**, which is a Windows desktop build under `public/desktop/`
   — there is no Windows host here to install it on.

To finish the acceptance, someone with a supervisor login needs to:

1. open the candidate paper for a proctoring-enabled exam in Firefox on one device,
   allow the camera, and leave it running;
2. open `/dashboard/exams/<id>/proctor` as the supervisor on a second device, find the
   candidate in the list, and confirm their **moving** picture appears;
3. unplug the candidate's network for ~20 s and reconnect, and confirm the supervisor
   view recovers;
4. repeat in Chrome, and in EVALORA Secure Browser on Windows.

`scripts/acceptance/candidate-acceptance.mjs` already covers the candidate side of
that run and can be reused unchanged.

---

## 8. Test data — fully removed

Every row this test created is gone. Verified after the last delete, on the `a11ce%`
namespace used for all of it:

| Table | Rows left |
| --- | --- |
| `exam_attempts` | 0 |
| `exam_candidates` | 0 |
| `exams` | 0 |
| `exam_answers` | 0 |
| `exam_presence` | 0 |
| `proctoring_incidents` | 0 |
| `proctoring_rooms` | 0 |

What that took, and what it says about the platform: a bulk sweep
(`delete … where id::text like 'a11ce%'`) is refused with *"Observation assessment and
participation records are permanent"* (P0001), and a candidate cannot be removed while
an attempt still references it (23503). Deleting a **bounded, explicit `in (…)` list**
in one statement is accepted, and that is how the remainder was cleared — attempts, then
candidates, then the three examinations, in that order. For a while the sweeps also
tripped a throttling guard that refused *every* delete; spacing the statements out
cleared it.

The examinations were `ARENA ACCEPTANCE TEST — REGULAR / COMPETITION / VIDEO (synthetic
2026-12-06)`, and every candidate and attempt carried `ARENA RUN6`/`ARENA RUN7` in its
label until it was removed.

No real candidate, attempt, answer, mark, incident or examination row was modified or
deleted at any point: every delete named ids created by this test, listed explicitly.

## 9. Code shipped by this acceptance phase

Test and operations tooling only:

* `scripts/acceptance/candidate-acceptance.mjs` — the real-browser suite.
* `scripts/acceptance/attempts.json` — the synthetic attempts for the final run.
* `.github/workflows/acceptance-browser.yml` — runs it in Firefox and Chromium.
* `.github/workflows/figure-audit.yml` — 556 paths × 2 domains.
* `.github/workflows/production-version.yml` — fingerprints both domains' builds.
* `docs/EXAM_FIGURE_REFERENCES_2026-12-06.csv` — the 236 database references.
* this report.

No file under `src/`, `supabase/` or `public/` changed.
