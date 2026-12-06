# Examination engine regression investigation — 2026-12-06

Scope: answer autosave, Locked Browser, video proctoring, and question figures
across every examination and competition.

Method: repository history, the live production database
(`nqxqisjtbfsratgztmch`, eu-west-3), the production migration ledger, the
project's own test suites, and a transactional call of the production save RPC.
No production rows were modified. Every write above the read-only level was
executed inside a `BEGIN … ROLLBACK` block and verified reverted.

---

## 1. What is actually broken, and what is not

| Reported failure | Verdict | Evidence |
| --- | --- | --- |
| Answer autosave globally broken | **Not reproduced at the engine level**; residual failures are network/edge, already surfaced honestly | Production save RPC executes and returns `ok: true`; 6,299 answers stored, newest 2026-12-06 01:37 UTC |
| Locked Browser does not save | **No Locked-Browser-specific defect found**; it uses the same `/api/exam/save` contract | `desktop/src/main.js` intercepts navigation only, never `fetch`/XHR |
| Video proctoring stopped working | **Infrastructure verified working**; the new competition never established a media session | LiveKit rooms + 15 signed webhook events, candidate *and* supervisor joins through 2026-12-05 01:46 |
| Competition images/diagrams missing | **Confirmed and reproduced** | 320/320 Abacus figure paths and 26 MYP figure paths resolve to no file; `public/abacus-figures` does not exist; storage has 0 objects |

Two of the four reported problems are real and proven. The other two are real to
the user but are **not** regressions in the shared engines: the evidence shows
the shared save path and the LiveKit path both functioning in production during
the same window in which the user reports failure.

### 1.1 Why "competition code broke the shared engine" is not supported

The last change to the answer-persistence path is `f4e2f10` (2026-12-03) and
`f5b1f93` (2026-12-03). The last commit on `main` is `fa36e59` (2026-12-04).
The Abacus competition rows were created **2026-12-05 21:00 UTC** — after every
commit on the branch. No commit exists that both follows the last known-good
behaviour and precedes the first reported failure, so no code commit can be
blamed for it. The failure boundary is a *data* boundary, not a code boundary
(see §3).

---

## 2. Answer autosave — what was audited and what was proven

Audited end to end: candidate state (`TakeExamClient`), the durable save queue
(`src/lib/examSaveQueue.ts`), the route (`/api/exam/save`), server validation
(`validateAnswerPayload`), attempt/question resolution, RLS, the
service-role client, and the SQL fast path (`save_exam_answer_fast`).

Proof that persistence works in production, executed against a live in-progress
attempt (`1b3b7875…`, Abacus Grade 2 Elimination) inside a transaction:

```
save_exam_answer_fast(...) -> {"ok": true, "saved_at": "2026-12-06T02:14:10.573055+00:00",
                               "question_type": "single_choice", "quiz_question_id": "1aed9e31…"}
```

The inserted row was visible inside the transaction and the `ROLLBACK` left the
attempt with **0** answers, so the test wrote nothing.

Supporting facts:

- `save_exam_answer_fast` exists in production, is `SECURITY DEFINER`, and is
  granted to `service_role` only (`anon`/`authenticated` cannot execute it).
- The route always resolves the paper row from the examination itself, so a
  client cannot address another paper's question.
- `exam_answers` RLS is intact: restrictive entitlement + founder guards plus
  permissive staff select/update. The candidate path never depends on these
  because it uses the service role, which is why RLS changes cannot cause this
  symptom.
- 6,299 answers across 298 of 319 attempts; last write 2026-12-06 01:37 UTC.
- No paper in production contains a duplicated question, so the
  `maybeSingle()` paper lookup cannot fail on ambiguity.

### 2.1 The residual failure that is real

`exam_presence` shows the genuine, honest failure mode:

- 306 presence rows, **70** carry `unconfirmed_lost_at`;
- **27** currently hold `pending_saves > 0`, including today's Abacus attempts
  (3 attempts, 3 pending, 2 marked unconfirmed).

That is the system correctly recording that a candidate's device lost the
network while holding unsent answers. It is not silent data loss: the queue
keeps the answer in `sessionStorage` + `localStorage`, blocks final submission
while anything is unconfirmed, and shows "Save pending". Fixing this class
requires the deployment's request logs, which are not reachable from this
environment (§6.1).

---

## 3. Missing figures — root cause

`prompt_doc` stores figures as rich-content `image` nodes whose `attrs.src` is a
deployment path. Production references **556 distinct figure paths**:

- `/abacus-figures/*` — 320 distinct files, **0 present**
- `/exam-figures/*` — 236 distinct files; 207 resolve, and these do not:
  - `exam-figures/myp4/*` — 23 files (`q02_stemleaf.jpg`, `q26_ogive.jpg`, …)
  - `exam-figures/myp5/*` — 3 files
  - `exam-figures/myp5-sequences-2026/*` — 3 files

**349 referenced figures ship with no file.** As of this audit,
`public/abacus-figures` had never existed in any commit (`git log
--diff-filter=D` is empty for it): the directory was never added, not deleted.
Supabase Storage is empty (0 objects in every bucket), so there was no fallback
copy. The *sources* did exist elsewhere in history — that is how they were
recovered (§3.1).

These are load-bearing, not decorative. Example — Abacus Grade 2, Elimination
Q20, "In the number 704, what does the digit 7 stand for?":

```json
{"type":"image","attrs":{"alt":"Figure","src":"/abacus-figures/Grade_2_elim_q20.png",
                         "title":"Seven hundreds, no tens, four ones"}}
```

There is no spec block to reconstruct it; the bitmap *is* the figure.

Impact per assessment (questions whose figures cannot load):

| Assessment | Questions affected |
| --- | --- |
| Every Abacus round (Grade 2/3/7/10 × Elim/QF/Semi/Final) | 20 of 20 each |
| MYP 4 Mathematics — Statistics & Distributions | 23 |
| MYP 5 Mathematics — Sequences & Series | 3 |

This is why the problem is **not** competition-only: the shared rich-content
renderer is used by every paper, and two *regular* MYP assessments reference
figures that are equally absent. The renderer was also part of the problem: a
bare `<img>` that 404s renders nothing, so a missing diagram looked like a
layout bug and produced no error anywhere.

### 3.1 What was fixed

1. **`src/components/QuestionFigure.tsx`** (new) — a client component that
   renders the figure exactly as before when the asset loads, and on failure
   shows a visible, accessible notice (`role="alert"`) naming the asset path.
   It never substitutes artwork and never hides the problem.
2. **`src/components/RichContent.tsx`** — the `image` node now renders through
   `QuestionFigure`. `RichContent` is the shared renderer for the candidate
   paper, admin previews, live competitions, results and explanations, so the
   fix applies platform-wide from one place.
3. **`src/components/QuestionRunner.tsx`** — `config.media_url` images use the
   same component.
4. **`src/app/globals.css`** — styled failure notice.

The missing files themselves were **not** created here. Fabricating 349 diagrams
would place invented mathematical content in front of candidates, which is worse
than an honest error.

**Resolved later the same day.** All 349 were recovered as genuine originals
from git history — they had been committed under
`ABACUS_MENTAL_MATH_COMPETITION/PLATFORM_IMPORT/figures` and inside unmerged
branches, but were never copied into `public/`. They now ship, verified by
exact name-set hash against the live Question Bank, and a rendered proof is in
`artifacts/exam-autosave/competition-abacus-round-figure-rendered.png`. The full
path → question → source mapping is
[`ASSET_RECOVERY_INVENTORY.csv`](./ASSET_RECOVERY_INVENTORY.csv); nothing was
recreated or substituted.

### 3.2 Regression guard

- `scripts/audit-question-assets.mjs` — audits repository content, and with
  `--db` the live Question Bank, against `public/`. Reports missing assets
  grouped by folder, exits non-zero when any are absent.
- `scripts/test-question-assets.mjs` — wired into `npm test`; asserts that every
  figure referenced by repository-authored content exists, that the shared
  renderer routes images through the guard, and that the guard is a client
  component with an accessible failure state.

Repository content currently passes (`213` paths, all present). The same audit
with `--db` reports the 349 production gaps above.

---

## 4. Video proctoring

Verified working, with real evidence:

- `platform_settings.features.proctoring = true`.
- Two proctoring-enabled exams exist; both have `proctoring_rooms` rows.
- `proctoring_room_events` holds 15 signed webhook events, including
  `candidate-9355a046…` and `supervisor-355ba2fe…` joins, the newest at
  **2026-12-05 01:46 UTC**. Signed webhooks can only be produced by LiveKit
  Cloud with the production API secret, so credentials, room issuance,
  candidate publish and supervisor join all worked after the reported "few days
  ago".
- Candidate tokens are deadline-bounded and only issued for an in-progress
  attempt belonging to that exam; supervisor tokens can subscribe but not
  publish.

The one proctoring anomaly is specific to the new competition: the Abacus room
(`exam-526855ba…`, created 2026-12-05 21:11) has **zero** participant events.
`last_event_at` advanced only because a token was issued, not because anyone
joined. So for the Abacus competition no candidate ever established a media
session, which is consistent with the teacher having nothing to watch — but it
is not a LiveKit or credential failure, and it is **not** proof that the
supervisor UI could not render: the client subscription does not depend on
webhooks.

Honest conclusion: proctoring as a shared subsystem is functioning; the
competition-specific media session is not established, and the cause sits in the
candidate browser session (camera/permission/connection) which cannot be
exercised from this environment. It is not attributable to a code regression on
the evidence available.

---

## 5. Regression timeline

| Time (UTC) | Event | Effect |
| --- | --- | --- |
| 2026-11-25 | `exam_high_concurrency_performance`, `exam_disk_io_and_rls_hotpath_hardening` | `save_exam_answer_fast` introduced/optimised — **present in production, verified working** |
| 2026-12-03 | `exam_security_interruptions` (prod ledger `20261203094354`) | last production migration |
| 2026-12-03 | `f4e2f10`, `f5b1f93` | last commits touching the save path; save route unchanged since |
| 2026-12-04 | `fa36e59` (HEAD of `main`) | last repository commit; nothing after it |
| 2026-12-05 01:46 | Last successful LiveKit candidate/supervisor join | proctoring demonstrably working |
| 2026-12-05 21:00 | Abacus competition + 16 rounds created in production | questions reference `/abacus-figures/*`, which was never delivered → **figures break here** |
| 2026-12-06 01:26–01:59 | Abacus attempts, stuck pending saves, 2 `unconfirmed_lost` | live save-retry evidence on the new competition |

**Last known good:** `fa36e59` (2026-12-04) is the current HEAD and is not
implicated by the save/proctoring evidence.

**Code/database drift — corrected on 2026-12-06 after re-verification.**
An earlier version of this section claimed the AoC schema was absent from
production. That was wrong. Re-querying the live database showed all five
`competition_submission_*` tables present, RLS enabled, all nine policies in
place, `teacher_user_id` nullable, `round_key` plus `aoc_round_key_default()`
present, and the plan flags set to `free=false, premium=false, institution=true`
— with **live data** in them (1 round, 26 invites, 12 submissions, 40 topics, 27
revisions).

Two lookups had been conflated: `areas_of_concentration` is only a *migration
filename*, and `competition_areas_of_concentration` is a *plan module key* in
`plans.modules` (present, Institution-only), not a table.

The real drift is therefore **bookkeeping only**: the four AoC versions are
missing from `supabase_migrations.schema_migrations`, whose recorded head is
`20261203094354`. The schema and the code agree; only the ledger disagrees, so a
future `db push` would try to re-run four migrations over tables serving live
data. Full analysis, idempotency audit and the safe repair are in
[`AOC_MIGRATION_DRIFT_PLAN_2026-12-06.md`](./AOC_MIGRATION_DRIFT_PLAN_2026-12-06.md).
This remains unrelated to answer saving (AoC is referenced in 4 places, none on
the exam path), and it is why a blind rollback or "just redeploy main" is
unsafe — but it is **not** a blocker for deploying the code: the objects the
code needs are already there.

---

## 6. Production safety and what could not be verified

Nothing was deleted, reset or overwritten. Approved questions and answer keys
were not modified. No RLS policy, proctoring control or Locked Browser security
control was weakened or bypassed.

### 6.1 Blocked, and why

| Item | Status |
| --- | --- |
| Vercel deployments / env vars | **Blocked.** The connected Vercel token is scope-limited: `get_authenticated_user` reports `limited: true`, `list_teams` returns no teams, and every `list_projects` / `list_env_vars` call returns `Access denied`. Deployment history, the promoted commit, and `LIVEKIT_*`/`NEXT_PUBLIC_LIVEKIT_URL` presence could not be read. |
| Deploying the repair | **Not performed.** Same limitation — the token cannot create or promote a deployment. |
| Live HTTP against production | Not possible: this environment's egress allows only GitHub, npm and PyPI hosts. |
| Real browser / Locked Browser E2E | Not run: browser suites need three servers plus Chromium, and a live LiveKit session with real camera devices. |
| Live video acceptance (candidate publish → supervisor display) | Not run, for the reason above. It is the only test that can settle the proctoring question definitively. |

### 6.2 Commands to settle the remaining questions

```bash
# Which assets are missing, per folder (repo + live Question Bank)
NEXT_PUBLIC_SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… \
  node scripts/audit-question-assets.mjs --db

# Save path, end to end, in a real browser
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npm run build
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npx next start -p 3101
npm test -- --all

# Proctoring acceptance: candidate publishes, supervisor subscribes
#   open /take-exam/<attempt> as the candidate (camera on)
#   open /dashboard/exams/<id>/proctor as the supervisor
#   expect "Video room connected", a candidate tile, and a moving picture
```

---

## 7. Files changed

| File | Change |
| --- | --- |
| `src/components/QuestionFigure.tsx` | new — figure renderer with an honest, accessible missing-asset state |
| `src/components/RichContent.tsx` | `image` nodes render through `QuestionFigure` |
| `src/components/QuestionRunner.tsx` | `media_url` images render through `QuestionFigure` |
| `src/app/globals.css` | missing-figure notice styling |
| `scripts/audit-question-assets.mjs` | new — repository + live-bank asset audit |
| `scripts/test-question-assets.mjs` | new — regression guard, runs in `npm test` |
| `docs/EXAM_ENGINE_REGRESSION_INVESTIGATION_2026-12-06.md` | this report |

No database component was changed.

---

## 8. Remaining limitations

1. The 349 missing figures cannot be restored from this repository; they were
   never committed and storage is empty. They must come from the original
   Abacus and MYP source material. Until then every Abacus round shows an
   honest "figure could not be loaded" notice instead of silently missing
   diagrams.
2. The save and proctoring failures the user experiences are **not** reproducible
   from the available evidence, and no code change was made to working engines.
   Confirming them needs deployment logs and a real browser session.
3. Production is behind `main` in migrations. The AoC migrations must be applied
   (or the AoC code held back) before the next production deploy, and a rollback
   must not be attempted without checking that compatibility first.
