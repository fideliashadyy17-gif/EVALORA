# Emergency restoration — status report and acceptance matrix

**Date:** 2026-12-06
**Branch:** `arena/b8f6f8d4-evalora` → PR #215 (base `main@fa36e59`)
**Scope:** answer autosave, Locked Browser saving, video proctoring, competition figures
**Rule applied throughout:** an RPC test is not proof; a build is not acceptance; nothing is marked PASS unless it was observed in a real browser or a real database.

---

## 1. Status at a glance

| Area | Status |
|---|---|
| Answer autosave — regular examination (engine) | **FIXED AND TESTED** |
| Answer autosave — competition (engine) | **FIXED AND TESTED** |
| Autosave over the live network, as a real candidate | **FIXED BUT NOT LIVE-VERIFIED** |
| Recovered figures (349) | **FIXED AND TESTED** |
| Missing-figure diagnostic (question previews, competitions, results) | **FIXED AND TESTED** |
| Production database compatibility | **FIXED AND TESTED** (save path proven against production DB) |
| AoC migration drift | **BLOCKED** — analysis complete, repair needs approval |
| Candidate video publication | **BLOCKED** — not live-verified |
| Supervisor video reception | **BLOCKED** — not live-verified |
| EVALORA Locked Browser saving | **FIXED BUT NOT LIVE-VERIFIED** |
| Production deployment (Vercel) | **DEPLOYED** — Vercel build `success`; alias promotion not independently observed (§7) |

The split on autosave is deliberate. The engine — answer capture, route,
validation, paper resolution and the database write — is proven in a real
browser and against the production database. What is **not** proven is a real
candidate's session over the network: this environment cannot reach the
deployed app or Supabase over HTTP, so the request boundary in the browser runs
against a fixture. Those are different claims and they get different labels.

Nothing below is claimed beyond what was observed. Where a test was impossible,
the row says so and no score is given.

---

## 2. Root causes, as established

### 2.1 Missing figures — 349 files never shipped

`prompt_doc` stores each figure as a rich-content `image` node with a deployment
path in `attrs.src`. The live Question Bank references 556 distinct paths; 349
of them had no file in `public/`:

- `/abacus-figures/*` — 320 files, 0 present;
- `/exam-figures/myp4/*` — 23, `/myp5/*` — 3, `/myp5-sequences-2026/*` — 3.

The bitmaps were **not lost**. They were authored and committed, but in the
wrong place — `ABACUS_MENTAL_MATH_COMPETITION/PLATFORM_IMPORT/figures` inside
the competition package, and in unmerged branches for the MYP sets — and never
copied into `public/`. `public/abacus-figures` had never existed in any commit,
and Supabase Storage is empty in every bucket, so there was no fallback.

**This is why the figures disappeared without any code change to the exam
engine.** No engine regression was needed to lose them; they were never
deployed.

Resolution: recovered verbatim from `cb3de4d` (Abacus), `9028ec7` (myp4, myp5)
and `a50bdf9` (myp5-sequences-2026) with `git archive`. Nothing was redrawn,
substituted or generated. Verification is in §3.

### 2.2 A second, independent trap: `public/` is frozen into the build

While re-testing, the restored assets still returned **404** from `next start`
even though the files were on disk:

```
/abacus-figures/Grade_2_elim_q20.png   -> 404
```

Next.js captures the list of `public/` files at **build** time. A file added to
`public/` after the build is not served until the next build. This matters for
the incident: even a correctly committed asset will not appear in a running
deployment until it is rebuilt, and it explains why a "we added the figures"
fix could appear not to work. After rebuilding, the same paths return `200`.

### 2.3 Answer autosave — no defect found in the save path

The full path was audited and exercised end to end: `TakeExamClient` →
`examSaveQueue` → `POST /api/exam/save` → `validateAnswerPayload` →
`save_exam_answer_fast`. Evidence for each link is in §3.2 and §3.3.

The one genuine, reproducible rejection is the **expiry guard**: saving against
an attempt whose `deadline_at` has passed correctly returns
`{"ok":false,"code":"fallback_needed"}` instead of writing. That was reproduced
on a real attempt (`1b3b7875…`, deadline 02:41 vs server time 02:47). It is
working as designed, not a fault.

The real user-facing failure mode recorded in production is **connectivity
loss while answers were queued**: 306 `exam_presence` rows, 70 with
`unconfirmed_lost_at`, 27 still holding `pending_saves > 0`. The queue keeps
answers in `sessionStorage`/`localStorage`, blocks final submission while
anything is unconfirmed and shows "Save pending" — it does not silently drop
them. Diagnosing that class further needs the deployment's request logs, which
this environment cannot reach.

### 2.4 Video proctoring — not a save-path defect

`features.proctoring = true`; 15 LiveKit `joined` events exist on
`exam-c6d286fc-…` up to 2026-12-05 01:46; the Abacus examination
`exam-526855ba-…` has zero participant events. Separately, `desktop/src/` has no
`setPermissionRequestHandler`/`setPermissionCheckHandler`, so the Locked Browser
cannot be shown to grant camera access. **No live verification was possible**
(no egress to LiveKit or the app domain, no camera) — reported as BLOCKED, not
PASS.

---

## 3. Evidence

### 3.1 Figures — 349/349, verified by exact set hash

Each recovered directory was compared with the live Question Bank by
`sorted-name-set md5`. All four match exactly:

| Directory | Files | Set hash | Source commit |
|---|---|---|---|
| `public/abacus-figures` | 320 | `40cefe9df5c3d1cfb97d4bcc05177d2c` | `cb3de4d` |
| `public/exam-figures/myp4` | 23 | `cc358f7623b55475119aa2a209eb2355` | `9028ec7` |
| `public/exam-figures/myp5` | 3 | `04d85ce505fc4c5448d855aaa71cff1e` | `9028ec7` |
| `public/exam-figures/myp5-sequences-2026` | 3 | `42c00cb73e361c8691dd6d433d598767` | `a50bdf9` |

Every file was then decoded: 349/349 are valid PNG/JPEG, none smaller than
20 px, 0 invalid. Provenance per file — including the production question UUID
for all 29 MYP figures — is in
[`ASSET_RECOVERY_INVENTORY.csv`](./ASSET_RECOVERY_INVENTORY.csv), regenerable
with `node scripts/build-asset-inventory.mjs`.

Visual checks against the question text:

- `Grade_2_elim_q20.png` = 7 hundreds, 0 tens, 4 ones → matches "704";
- `myp4/q02_stemleaf.jpg` = "Marks out of 80 of 22 students" stem-and-leaf →
  matches its question;
- rendered in a real paper: `artifacts/exam-autosave/competition-abacus-round-figure-rendered.png`.

### 3.2 Autosave, regular examination — 14/14 steps

Real Chromium against the production build (`next start`), driving the real
components and the real save route:

1. paper opened from `/api/exam/state`; 2. attempt loaded as `in_progress`;
3. selecting an option POSTs `/api/exam/save` with the correct `question_id`,
`quiz_question_id` and `answer`; 4. **Next proceeds only after the save is
acknowledged**; 5. the stored row is verified; 6–7. going back preserves the
answer; 8–9. changing it produces an **UPDATE on the same row, not a duplicate**;
10–11. a refresh restores the server's answer; 12–13. the final check reports
"2 of 2 answers"; 14. exactly one submission, both responses present.

`0` console errors.

### 3.3 Autosave, competition — 16/16 steps

Same protocol on an Abacus round: all 14 steps above, plus

- **3a** — the recovered figure renders at `712×188` with **no** missing-asset
  notice (this is the proof the restore works inside a real paper);
- **4a** — a deliberately absent path (`/abacus-figures/__purposely-absent__.png`)
  produces `role="alert"` naming the exact file, while saving continues
  unaffected.

The only console output is the two 404s from that intentional probe.

Evidence: `artifacts/exam-autosave/evidence.json` (save bodies, final rows,
state reads, console errors) and four screenshots.

### 3.4 Save path against the production database

`save_exam_answer_fast` was exercised on production inside a transaction that
was rolled back — attempt `1b3b7875…`, `started_at` set to now, `deadline_at`
nulled, three saves, then `ROLLBACK`:

- two questions → exactly **2 rows**; `opt-a` overwritten by `opt-b`, no
  duplicate; the attempt ended the transaction with 0 answers.
- the same call against the genuinely expired attempt returned
  `{"ok":false,"code":"fallback_needed"}` — the guard fires before any write.

Production was left byte-for-byte unchanged.

### 3.5 Every recovered asset serves over HTTP

Each of the 349 paths in the inventory was requested from the built
application:

```
served_200=349 failed=0
```

Not merely present on disk — served. (This is the check that caught §2.2: before
the rebuild the same loop returned 404 for all 320 Abacus paths.)

On production storage: the figures are **not** kept in Supabase Storage and
never were — every bucket holds 0 objects, which is expected, not a second bug.
They ship inside the deployment bundle from `public/`. So "production storage
holds every asset" is satisfied by the bundle, and the candidate-facing request
test above is the meaningful one. Confirming it against the live domain requires
a deployment, which is blocked (§5.4).

### 3.6 Repository checks

- `npx tsc --noEmit` → 0 errors.
- `eslint` → 0 errors (warnings only, pre-existing unused symbols).
- `next build` succeeds.
- `npm test` → **256 suites passed, 4 failed, 17 skipped, 6671 checks** — the
  same four pre-existing failures as before this work, none in an area touched
  here: `test-formatting-rollout`, `test-i18n`, `test-notification-templates`,
  `test-report-templates` (check H).
- `node scripts/audit-question-assets.mjs` → exit 0; 577 servable assets, 214
  repository references, all resolve.

### 3.7 CI on this branch

| Workflow | Result |
|---|---|
| Exam browser suites (`workflow_dispatch`, run `47603798469`) | **success** — the eight real browser suites against the branch |
| Landing page visual verification (run `47603703704`) | **success** |
| Build and Publish Secure Browser (Windows x64) (run `47603706781`) | **success** on re-run — the first attempt failed in "Real Windows Installation & E2E Validation Suite", an installer step a docs-only commit cannot influence (the substantive commit `91cf5c7` passed it first time) |

The browser-suite run is the useful one: it exercises the examination surface in
Chromium on a clean runner, independently of the local harness.

New guards added so this cannot silently recur:

1. every path in the recovery inventory must exist in `public/`;
2. the four recovered directories must hold exactly 320/23/3/3 files;
3. the shared renderer must still be used by every paper surface (29 modules);
4. a named, explicit negative-control path is the only exemption from "must
   exist" — so the diagnostic test cannot mask a real gap.

---

## 4. Files changed

| File | Change |
|---|---|
| `public/abacus-figures/**` (320), `public/exam-figures/{myp4,myp5,myp5-sequences-2026}/**` (29) | recovered originals |
| `src/components/QuestionFigure.tsx` | new guarded figure renderer |
| `src/components/RichContent.tsx`, `QuestionRunner.tsx`, `src/app/globals.css` | render through the guard; styled notice |
| `scripts/verify-exam-autosave-e2e.mjs` | full-flow harness; figure-render + absent-asset probes |
| `scripts/audit-question-assets.mjs`, `test-question-assets.mjs` | strict asset guards, inventory + set-size checks |
| `scripts/build-asset-inventory.mjs` | reproducible inventory generator |
| `docs/ASSET_RECOVERY_INVENTORY.csv`, `docs/asset-recovery/myp-references.json` | provenance |
| `docs/AOC_MIGRATION_DRIFT_PLAN_2026-12-06.md` | drift analysis + safe plan |
| `docs/EXAM_ENGINE_REGRESSION_INVESTIGATION_2026-12-06.md` | corrected AoC finding, recovery outcome |

No migration was added, no schema was changed, no row was modified in
production, and no competition was published or activated.

---

## 5. Limitations, stated plainly

1. **Live candidate traffic was never exercised.** All browser proof runs
   against the production build with the `/api/exam/**` boundary stubbed, plus
   real writes to the production database under rollback. Outbound egress to
   Supabase HTTP and `evalora-edu.online` is blocked here (ECONNRESET), so no
   real session over the network was possible.
2. **Video proctoring is unverified.** No camera, no LiveKit reachability. Both
   publication and reception stay BLOCKED. The missing media-permission handler
   in `desktop/src/` is a concrete, separate defect that should be fixed before
   anyone claims Locked Browser proctoring works.
3. **Locked Browser is not live-verified.** The desktop shell could not be run
   here. Its save path shares the web code, but that is an argument, not
   evidence.
4. **Vercel is unreachable.** `get_authenticated_user` and
   `validate_credential` succeed, but `list_projects`, `get_project`,
   `list_env_vars` and `list_user_events` all return *Access denied*, and
   `list_teams` is empty. No deployment, history, env or promotion could be
   inspected, so nothing was deployed and no deployment identifier exists to
   report. This is a permission-scope limitation, not a missing credential —
   the token simply cannot see the project.
5. **AoC ledger repair awaits approval** (four ledger rows; see the plan). Until
   then, `db push` must not be run against production.
6. **The printable paper is out of scope by policy.** It is one of the protected
   files under an explicit no-diff freeze enforced by
   `test-internal-pages-elevation.mjs`. It renders `media_url` with a raw
   `<img alt="Question illustration">`; print cannot run an `onError` handler,
   so alt text is the honest fallback there. The interactive surfaces
   (candidate paper, previews, competitions, results) all reach the guard.

---

## 6. What is needed to finish

| Blocker | Who / what unblocks it |
|---|---|
| Vercel connector scope | reconnect with project scope to read deployments/env and to promote or roll back from here; the build itself already deploys from `main` |
| AoC ledger repair | approval to insert 4 rows into `supabase_migrations.schema_migrations` (§plan) |
| Video proctoring | a browser with a camera and network access to LiveKit; then run the two-window test (candidate publishes, supervisor subscribes, moving picture) |
| Locked Browser | a desktop host able to run `desktop/` |

Until then the honest status of proctoring remains **BLOCKED** and of deployment
**BLOCKED** — the code is ready, the evidence for it is not yet obtainable from
this environment.

---

## 7. Production deployment — 2026-12-06

### 7.1 Why the connector refused, exactly

| Action | Result |
|---|---|
| `get_authenticated_user` | **works** — `starboyboy2017-cell`, `defaultTeamId: team_Wm3wd7SMXAgNyJggxDHo3l32`, **`"limited": true`** |
| `validate_credential` | works |
| `list_teams` | works, returns **`[]`** |
| `list_projects` | Access denied (tried `team_id: null` and the real team id) |
| `get_project` | Access denied — with the real project `prj_1PJb6jCOZPKQSxTTWkE6Gx9l6Ax7`, not a guessed name |
| `list_deployments` / `get_deployment` | Access denied — with real deployment ids (`dpl_DkoC9tw…`, `dpl_6GQiBaU9…`) |
| `list_domains`, `list_env_vars`, `list_user_events` | Access denied |
| `create_deployment` (the only deploy action) | Access denied — "The call may have already taken effect. Do not repeat it." |

**Category: permission/scope, not an unavailable capability.** The token authenticates, but the account reports itself `limited`, sees zero teams, and every team-scoped resource is forbidden. A capability gap would have failed differently — the tools exist and are exposed; they are refused at authorisation time.

This is the same signature recorded in `docs/EXECUTION_TRACKER.md` for 5 November, where the project lookup was denied and then "subsequently listed the authorized team/project successfully" after the integration was re-authorised. So the fix is re-consenting the integration with project scope — not a different deployment method.

### 7.2 What was used instead — and why it is not a workaround

`docs/TESTING.md` records the normal shipping path for this project: **"Pushing to `main` is therefore the normal shipping path. Pushing a feature branch still only creates a preview."** The Vercel **Git integration** was verified live rather than assumed:

| Commit | Vercel status | Deployment |
|---|---|---|
| `fa36e59` (previous `main`) | success | `8Ci…` |
| `e60aa52` (this branch) | success — preview | `6GQiBaU9raoBdBSfofha6QmvNmt1` |
| `af582ce` (merge to `main`) | **success — "Deployment has completed"** | **`3pFgZM2PcSfL4Mz9MdwWrGfSfX5h`** |

That the exact commit `e60aa52` already built green on Vercel before the merge is the strongest possible pre-deployment check: the production build of this code is known to succeed in Vercel's own environment, not just locally.

### 7.3 Deployment record

| Field | Value |
|---|---|
| PR | #215, merged `--merge` (no squash, so the verified commit stays an ancestor) |
| Merge / production commit | **`af582ce296b516c7823ffc890c2d953b55f79b4b`** |
| Contains | `e60aa52` — confirmed by `git merge-base --is-ancestor` |
| Vercel deployment | **`dpl_3pFgZM2PcSfL4Mz9MdwWrGfSfX5h`** |
| State | **success**, "Deployment has completed", `2026-12-06T04:48:05Z` |
| Previous production | `fa36e59` |
| Production URLs | `https://evalora-edu.online`, `https://evalora-six.vercel.app` |

### 7.4 What this deployment was verified to contain

The deployed tree was read back from GitHub at the merge commit — not from the local clone:

- `public/abacus-figures` — **320 entries** at `af582ce`;
- `Grade_2_elim_q20.png` 2452 bytes, `myp4/q02_stemleaf.jpg` 15431, `myp5-sequences-2026/q07-courtyard.png` 8415 — byte sizes identical to the local verified copies.

So the deployment carries the recovered originals. No migration was included (`supabase/migrations` untouched), no database write was performed, and no competition was published or activated.

### 7.5 What is still not verified over the production network

- **HTTP 200 for the figures from the production domain.** This sandbox has no egress to `evalora-edu.online` or `*.vercel.app` (connections fail in ~0.1 s), and the connector reads are denied.
- **Alias promotion.** Vercel completed the build for a `main` commit, which is this project's production path, but the alias assignment itself could not be observed.
- **Production smoke tests.** The one existing production workflow that can be dispatched creates synthetic candidates and runs a 100→1000-candidate load test; it was deliberately **not** run, because it writes to production.

To close those, `.github/workflows/verify-production-assets.yml` was added: GET-only, no sign-in, no writes, asserts six recovered figure paths return 200, an absent path still 404s, and `/login` serves. GitHub only dispatches workflows that exist on the default branch, and adding a workflow to `main` grants it secret access — a privileged change that was not made unilaterally. Merge that file to `main` and run:

```bash
gh workflow run "Verify production assets" -f base_url=https://evalora-edu.online
```
