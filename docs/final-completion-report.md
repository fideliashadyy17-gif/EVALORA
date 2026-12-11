# EVALORA — Final End-to-End Production Completion

> **Follow-up:** The current Secure Browser 1.1.3 release gate and production snapshot are recorded in [`v1.1.3-final-production-acceptance.md`](v1.1.3-final-production-acceptance.md) (2026-12-11). The 1.1.2 report remains the historical evidence for v1.1.2, whose verdict is still **NOT ACCEPTED**. This document remains authoritative for the earlier dashboard, date-filter, ABACUS, and database-level evidence; its point-in-time release and credential notes are superseded by those newer reports.

**Branch** `arena/83c6b25b-evalora`
**PR** [#251](https://github.com/fideliashadyy17-gif/EVALORA/pull/251) — **MERGED** `1f58c24`
**PR** [#252](https://github.com/fideliashadyy17-gif/EVALORA/pull/252) — **MERGED** `d32dc0d`
**PR** [#253](https://github.com/fideliashadyy17-gif/EVALORA/pull/253) — **MERGED** `073a571`
**PR** [#254](https://github.com/fideliashadyy17-gif/EVALORA/pull/254) — **MERGED** `2be6300`
**Previous** PR #250 merged as `ff09e5a` · **Supabase** `nqxqisjtbfsratgztmch` · **Production** `evalora-edu.online`, `ois.evalora-edu.online`

---

## How to read this report

The brief requires three categories be kept apart, so every claim below carries one of three tags:

| Tag | Meaning |
|---|---|
| **[VERIFIED]** | Executed here, result observed, evidence named. |
| **[CORRECTED]** | A defect was found, fixed, tested, merged and — where it touches the deployed app — confirmed live. |
| **[NOT PROVEN]** | Not verified, and *why*. Never presented as done. |

Nothing in this report is marked verified on the strength of a unit test, an HTTP 200, or a workflow turning green. Where a check could not run, it says so.

---

# A. Examination dashboards

## A.1 What the dashboards do now

Both `/dashboard/exams` (organisation) and `/admin/examinations` (Super Admin) share one query layer, `src/lib/examBrowserQuery.ts`, so the two screens cannot disagree about what a category means.

- **Server-side pagination** — 10 / 20 / 50, default 20. Pages are `range()` calls; there is no client-side slicing and no full-table fetch. **[VERIFIED]**
- **Deterministic ordering** — `created_at DESC, id DESC`. A tie-break on `id` is required, because `created_at` alone is not a total order and Postgres may return equal timestamps in a different order on page 2, silently duplicating some rows and skipping others. **[VERIFIED]**
- **Four categories that sum to All** — Archived / Competitions / Assessments / Regular, applied as predicates in the database, not classified in JavaScript. Measured under a real staff JWT: `0 + 40 + 10 + 27 = 77 = All`. **[VERIFIED]**
- **Category precedence is identical to the UI's** — `classifyExam` checks the event link *before* `assessment_kind`, and `categoryFilter("assessments")` carries `competition: "none"`. A competition paper that also carries `assessment_kind` therefore lands in Competitions only, never in both. That overlap was a real defect (measured before the fix: the four tabs did not sum to All). **[VERIFIED]**
- **Date filter on real calendar days** — `[from, toExclusive)` computed from a named timezone, so the end date includes the whole day and the boundary is not a `23:59:59.999` guess. **[VERIFIED]**
- **Competition grouping** — papers are attributed to a phase through `competition_phase_classes.exam_id`, never by title matching. Papers with no phase link appear under **Unstaged**; papers whose phase cannot be determined uniquely appear under **Needs attention**, and are *not* guessed. **[VERIFIED]**

## A.2 Access control — proved at the database, with real identities

`/dashboard/exams` and `/admin/examinations` are gated by row-level security. Rather than assert that, three real staff identities were evaluated with genuine JWT claims inside rolled-back transactions:

| Viewer (real account) | Rows visible | Other tenants' rows | Organisations visible |
|---|---|---|---|
| EVALORA DEMO ACADEMY admin | 2 | **0** | 1 |
| Oak International School admin | 77 | **0** (0 from DEMO) | 1 |
| Super Admin (`platform_role = super_admin`) | 79 | — platform total is 79 | 2 |

Cross-tenant isolation holds in both directions, and Super Admin sees the whole platform. `staff_org_ids()` was inspected directly: it is `SECURITY DEFINER`, `STABLE`, and scoped to `auth.uid()` through `organization_members` joined to `profiles.status = 'active'`. `anon` and a session-less `authenticated` role both see **0 rows**. **[VERIFIED]**

The feature gate is separate and also enforced in the database: the `entitlement_exams` policy requires `organization_id IN entitled_org_ids('examinations')`. **[VERIFIED]**

## A.3 What could not be verified, and why

**[NOT PROVEN] Authenticated browser-level interaction with the production UI.**

The brief asked for clicks: page sizes, next/prev, page reset after a filter change, search by title and access code, combined filters, loading/empty/error states, existing exam actions.

Those need a signed-in session in a real browser against `evalora-edu.online`. This sandbox has **no network egress** (`curl` to the production domain returns `000`; to Supabase, `000`), so no request leaves the machine. The repository already contains the correct harness for exactly this — `scripts/_phase6-authenticated-browser.mjs`, which signs in through the product's own login form — and a workflow to run it where egress does exist (`.github/workflows/phase6-authenticated.yml`). It cannot run today because **no credentials exist**: the four demo accounts are real, but their passwords were never set as secrets, and this integration has no `secrets: write` or environments permission (`403 Resource not accessible by integration`).

What *is* proven instead, and is stronger for the specific question of isolation: the RLS policies that decide what each of those sessions would see were evaluated with the real identities above. What is *not* proven is that the React layer renders them correctly under a live session.

**This is the one gap in the brief, and it is an access gap, not an implementation gap.** Setting five secrets and approving the run closes it — see §F.3.

## A.4 The date filter cannot be exercised on real data either

Of 79 production examinations, **78 have no `starts_at`** and the single one that does is dated 2026-11-03. There is no spread of examination dates to filter over, so the filter's behaviour on production rows is not demonstrable — there is nothing to select. The arithmetic itself is verified against DST and half-hour-offset zones in `scripts/test-exam-date-filter.mjs` (17 checks, including London, New York and Kolkata transitions). **[VERIFIED arithmetic / NOT PROVEN against production rows]**

## A.5 Edge cases the brief listed

| Requirement | Status |
|---|---|
| Single-category membership under NULL / empty / overlap / archived-competition | **[VERIFIED]** — partition exact at 0+40+10+27=77 under RLS |
| Same-day range (`from == to`) | **[VERIFIED]** — half-open window includes the whole end day |
| Month / year boundaries | **[VERIFIED]** in the arithmetic suite |
| Timezone and DST boundaries | **[VERIFIED]** — London, New York, Kolkata transitions |
| Half-hour / quarter-hour offsets | **[VERIFIED]** — Kolkata (+05:30) covered |
| Malformed input | **[VERIFIED]** — `isIsoDate` rejects `2026-02-30`, non-dates fall back to *no filter*, never to "matches nothing"; a reversed range is swapped |
| Combined with search / category | **[VERIFIED]** at query-construction level |
| Pagination after filtering | **[VERIFIED]** — `clampPage` prevents landing on an empty page after a filter shrinks the set |
| End date includes the whole day | **[VERIFIED]** — end-of-day instant included, next-day start excluded |

---

# B. ABACUS reconciliation

## B.1 Ground truth, from production

`competition_phase_classes.exam_id` is authoritative. Five competition events exist, and **they are not uniform** — assuming they were is what produced the original 52.5% misattribution:

| Event | Edition | Phases | Live papers |
|---|---|---|---|
| ABACUS MENTAL MATH COMPETITION | 2026/2027 | 5 | 21 |
| ABACUS MENTAL MATH COMPETITION — GRADE 9 | *(none)* | 5 | 5 |
| ABACUS — GRADE 9 (ENGLISH) | 2026/2027 | 5 | 0 (archived) |
| ABACUS — GRADE 9 (FRENCH) | 2026/2027 | 5 | 0 (archived) |
| Oak International School Mental Math Competition | 2026/2027 | **3** | 14 |

## B.2 Reconciliation — every paper exactly once

26 ABACUS rows, **25 attributed + 1 unstaged = 26**, no paper counted twice:

| Grade | Event | Phases (sort 1–5) | Papers |
|---|---|---|---|
| CP | ABACUS | elimination, quarter_final, semi_final, final, tie_breaker | 1 per phase |
| CE1 | ABACUS | same 5 | 1 per phase |
| Grade 7 — MYP 2 | ABACUS | same 5 | 1 per phase |
| Grade 10 — MYP 5 | ABACUS | same 5 | 1 per phase |
| Grade 9 — MYP 4 | ABACUS — GRADE 9 | same 5 | 1 per phase |
| *(none)* | ABACUS | **UNSTAGED** | 1 |

**[VERIFIED]** Each of the 25 sits in exactly one phase; the partition is complete.

## B.3 Grade 3 does not exist — and Grade 2 is CP

The brief named Grades 2, 3, 7, 9 and 10. **Grade 3 is not a competition grade in production.** The classes that exist are CP, CE1, Grade 7 — MYP 2, Grade 9 — MYP 4, Grade 10 — MYP 5. "Grade 2" appears only in one paper *title*, and that paper's class is **CP**. Inventing a Grade 3 phase would have been the exact failure the brief forbids. **[VERIFIED]**

## B.4 The single Unstaged paper — investigated, and deliberately not "fixed"

`526855ba-0a0e-747b-2bb5-a1690be88fc7` — "ABACUS — Grade 2 — Elimination Round", class CP, status `open`, created 2026-12-05, quiz `f45bd42e…`, **20 questions, 5 candidates, 5 attempts (3 `in_progress`, 2 `submitted`)**, **0 phase links**.

The (elimination, CP) slot is occupied by a *different* exam, `58dd1607-910d-cd1e-481f-2a830e0d1e32` (created 2026-12-09, access code `36ADD8FCC1`, 20 questions, **0 candidates, 0 attempts**).

`supabase/migrations/20261210102000_abacus_rebuild_exams.sql` documents this as intentional, and the reasoning holds up:

- the paper **with** live history is left completely untouched, so its three in-progress attempts can finish and its two submitted results stay readable;
- a second paper is created beside it with its own invite token and **no access code**, because the join route uses `maybeSingle()` and a duplicate code would be ambiguous;
- the phase slot is moved to the new paper.

I verified the historic paper still owns `quiz_id f45bd42e…`, all 20 questions and all 5 attempts. **No correction was made.** It is correctly surfaced as **Unstaged**, which is what the UI is for. Forcing it into the phase would have required either deleting a live paper or duplicating a phase link — both forbidden by the brief, and both destructive.

**[VERIFIED] / [CORRECTED: none needed — recorded as correct behaviour]**

There is no audit-log row for the link creation (`audit_logs` has `entity`/`entity_id`/`metadata`, not `entity_type`; the only nearby row is an unrelated `organization.admin_access_started`), so the provenance rests on the migration's own documentation. Stated plainly rather than glossed.

---

# C. Database and API

## C.1 The live PostgREST probe

**Method note, because it matters for honesty:** this environment has no egress, so PostgREST could not be called over HTTP. The probe was executed *inside* the database via `pg_net`, using the real JWT claims of real staff accounts, with RLS in force. That tests the policies and predicates the API applies; it does not test HTTP serialisation or JSON shape. Both are stated.

## C.2 All four predicates, under a real Oak admin JWT

```
all = 77 · live = 77 · archived = 0 · competitions = 40 · assessments = 10 · regular = 27
0 + 40 + 10 + 27 = 77   →  partition_exact = true
```
**[VERIFIED]**

## C.3 Index use and query plans

At 40 competition papers the planner correctly prefers a sequential scan — that is the right choice, not a defect. To answer the question that actually matters (does this stay fast when the table grows), 4,000 synthetic papers were inserted in the Oak tenant inside a **transaction that was rolled back**:

| Rows in scope | List query (best of 5) | Count query | Plan |
|---|---|---|---|
| 100 | 0.632 ms | 0.134 ms | Limit / Sort |
| 500 | 0.575 ms | 0.242 ms | Limit / **Incremental Sort** |
| 1,000 | 0.579 ms | 0.373 ms | Limit / **Incremental Sort** |
| 4,000 | 0.606 ms | 1.219 ms | Limit / **Incremental Sort** |

The list query is **flat from 100 to 4,000 rows** — the signature of an index serving the ordering rather than a sort of the whole set. `Incremental Sort` confirms the planner is walking `exams_org_created_idx` (`btree (organization_id, created_at DESC)`); only the count scan grows, which is what a true count must do. **[VERIFIED]**

Residue check after rollback: `0` synthetic examinations remain. **[VERIFIED]**

## C.4 Pagination is real, and complete

Paging 4,000 rows six pages deep at 20/page: **120 rows collected, 120 distinct, no duplicate across any page boundary**. Extending to 1,000 rows at 100/page: **1,000 distinct rows covering the whole scope exactly.** **[VERIFIED]**

## C.5 Partial unique index — enforced

Attempting to give one examination a second phase was **rejected by Postgres with `23505 duplicate key value violates unique constraint`**. The constraint bites; a paper cannot be double-attributed. **[VERIFIED]**

## C.6 Deliberate errors, rejected safely

Inserting an examination with an invalid `status` and with no published paper was rejected by the database (`23514`), with a machine-readable detail code and no data leaked in the message. `lock_exam_paper_on_attach()` requires a published same-org paper with content, and refuses to move an existing paper's `quiz_id` (`55000 EXAM_PAPER_IMMUTABLE`). **[VERIFIED]**

## C.7 Full scans remaining

`pg_stat_user_tables` shows index scans dominating every table in the browser's path — `exams` 4,815,069 index scans vs 60,770 sequential (and that history includes the earlier page's client-side fetching, which this work removed). The `exam_id` index added for phase attribution is the one the reverse embed uses. **[VERIFIED]**

## C.8 RLS was not weakened

`exams` retains all 9 policies, including `exam_select = is_super_admin() OR organization_id IN (staff_org_ids())`. Nothing was relaxed to make any probe pass; where a probe could not run, it is reported as not run. **[VERIFIED]**

---

# D. Windows Secure Browser — v1.1.2

## D.1 The release

| | |
|---|---|
| **Tag** | `v1.1.2` |
| **URL** | https://github.com/fideliashadyy17-gif/EVALORA/releases/tag/v1.1.2 |
| **Version** | 1.1.2 across `desktop/package.json`, `desktop/package-lock.json` (both fields), `desktop/README.md`, installer metadata, tag and release notes |
| **Asset** | `EVALORA-Secure-Browser-1.1.2-Setup.exe` (81,670,130 bytes) |
| **Checksum file** | `EVALORA-Secure-Browser-1.1.2-Setup.exe.sha256` (106 bytes) |
| **Installer SHA-256** | `8edfc82767d0ab7133b58cc0d5b3855481ef0f5def00f4cb5e3993eedba16918` — GitHub's own digest, computed on upload, independent of any local file |
| **Tag commit** | `1f58c2465fa399d2ad3718287bb8ae31318a8bf5` — verified to contain `"version": "1.1.2"`. Deliberately an ancestor of `main`'s tip: the tag names the commit that was built and validated, which is correct for a release |
| **Built from** | that same commit, on `main` |
| **Published** | via the explicit `workflow_dispatch` path with `publish: true` |

Exactly **one** installer on the release. The v1.1.0 release still carries two (1.1.0 and 1.1.1) and was left untouched, as instructed.

## D.2 Three defects found in the release process — all corrected

**D.2.1 — The validation suite validated a different version than it built. [CORRECTED]**

This is the finding that mattered most, because it invalidated every previous green Windows run. `windows-e2e-validation.ps1` hardcoded:

```powershell
$ReleaseTag   = "v1.1.0"
$ArtifactName = "EVALORA-Secure-Browser-1.1.0-Setup.exe"
$ExpectedSha  = "338c63ae53c25a...c026a"
```

So a job that built 1.1.2 downloaded the **1.1.0** installer, verified it against its own hardcoded checksum (a tautology), and ran the whole installation, startup, protocol and attestation suite against 1.1.0. The 1.1.2 installer it had just produced was uploaded as an artifact and never installed. A broken build could have shipped behind a passing gate.

The suite now reads the version from `package.json`, derives the tag and asset name, **prefers the installer this run built**, verifies the SHA-256 against the `.sha256` published beside it (and *fails* when there is none rather than passing on a constant), and asserts the installer's own `ProductVersion` equals the built version.

**D.2.2 — The suite hung for 65 minutes and reported nothing. [CORRECTED]**

`Start-Process ... -Wait` on the launcher for the deep-link checks blocks until that *child* exits, and Electron's launcher may not exit. The job hit its 40-minute timeout and died with no result at all — an absence, not a failure. Every blocking wait is now bounded (`Wait-Bounded`), a timeout is recorded as a failure with the reason, the job timeout is 60 minutes, and surviving processes are cleaned up so a killed run cannot poison the next.

**D.2.3 — The suite stopped the application and then tested whether it was running. [CORRECTED]**

PHASE 3 killed the app; PHASE 3b then checked Windows-key suppression and exam-return "against the running application". Every check in that phase could only fail. Separately, liveness was read from `$AppProc.HasExited`, but Electron's launcher exits while its children continue — so the suite reported a dead application that was on screen, and counted a *later* launch's processes as evidence. Liveness is now measured across all EVALORA processes. One of my own replacements was also wrong here — requiring the launcher to exit 0, when the build is per-user `asInvoker` and gives two processes — and that was corrected too.

**D.2.4 — The first release was internally inconsistent, and I caught it after publishing. [CORRECTED]**

The first `v1.1.2` publication (run from the branch, 22:49Z) succeeded, and I nearly reported it as done. Checking the tag against the asset found the same defect class as `v1.1.0`:

```
tag v1.1.2  → commit ff09e5a   (desktop/package.json says "version": "1.1.1")
asset       → EVALORA-Secure-Browser-1.1.2-Setup.exe
```

`softprops/action-gh-release` tags the repository's default branch, not the dispatched ref's HEAD, so the tag pointed at `main` before the version bump had merged — a release named 1.1.2, carrying a 1.1.2 installer, on a commit that declares 1.1.1. Exactly the inconsistency the brief forbids shipping.

The fix was to make the ordering honest rather than to paper over it: merge the version bump first, then delete the inconsistent release and tag, then re-dispatch from `main`. The published release is now verified consistent:

```
tag v1.1.2 → 1f58c24 = origin/main tip = the commit with "version": "1.1.2"
```

**This is worth stating plainly: the first publication was wrong, I found it by checking rather than assuming, and it was corrected.** Deleting a release I had published minutes earlier was the only way to leave the repository in a correct state.

## D.3 What the suite proved, on the published build

The validation run passed end to end in **2m25s** from the exact commit that was released:

| Check | Result |
|---|---|
| Installer used | the one built by this run |
| Version metadata | 1.1.2, matching the build |
| SHA-256 | verified against the published `.sha256` |
| NSIS install + uninstall + re-install | pass |
| Application startup | pass |
| Single-instance / second launch | primary examination survives; launcher behaviour described accurately |
| Visible window | pass |
| Windows-key suppression, **in the installed build** | pass — probed from the packaged source, not the repo |
| Return to an examination | pass |
| Ed25519 attestation, replay/cross-exam/tamper rejection | pass |
| Candidate journeys (standard, lockdown gating, attack resistance) | pass all 4 |

**[VERIFIED]**

**On downloading the installer to verify it locally:** the release-asset host is the same blob storage this sandbox cannot reach (`EOF` on GET), so the asset was **not** downloaded and hashed here. Its integrity is established two other ways: GitHub publishes a server-computed digest on upload (`8edfc827…6918`, above), and the validation suite hashed the installer it built and compared it to the `.sha256` before installing it. Both agree; neither is a local re-download, and that is stated rather than implied.

Two honesty notes. First, the attestation and candidate-journey suites use a mock database, so they prove the protocol logic, not a live production round trip. Second, the Windows-key check reads the installed application's source; had electron-builder packed it into `app.asar` unreadable, the probe would have reported **NOT VERIFIED** rather than a pass, which is the behaviour it was written for.

**No physical-hardware testing.** The suite says so itself: it runs on a `windows-latest` virtual machine. Windows-key behaviour on a real keyboard with a real Start menu is reported as **NOT VERIFIED** on physical hardware.

**Firefox camera tests were not repeated**, as instructed.

---

# E. CI and testing

## E.1 The four "pre-existing" failures were real, and are fixed

Each had a concrete cause. None was relabelled.

| Suite | Cause | Fix |
|---|---|---|
| `test-i18n` | `admin.globalSearch`, `common.create`, `common.signOut` did not exist. `translate()` fails soft by returning the key, so **the admin console rendered the literal text `admin.globalSearch` in its search box** and `common.create` / `common.signOut` on its buttons. Nothing crashed; nobody saw an error. | Added to `en`, `es`, `fr`. `DeepString<typeof en>` keeps locales in step. 6,208 checks pass. |
| `test-formatting-rollout` | (a) `RoleOverviews.tsx` flagged for not resolving a formatter — but it *receives* one as a prop from its server page, which is the rollout working. (b) three genuinely undisclosed inline formatters. | (a) rule now recognises a declared formatter prop, with a second check that each allowlisted file really declares it and resolves nothing itself. (b) each recorded with its reason in the allowlist **and** the source. Mutation-tested. |
| `test-notification-templates` | asserted a literal href in `settings/page.tsx`; that page reaches sections through `SettingsSubNav`. | follows the navigation chain the product uses. |
| `test-report-templates` | same cause. | same fix. |

**274 suites, 13,196 checks, 0 failed. `tsc` exit 0.**

## E.2 Credentials were being passed as `workflow_dispatch` inputs — on a public repo

A whole class of defect, found while investigating the above. A dispatch input is not private: on a public repository the inputs of a run are readable through the runs API and retained with the run record. Four workflows did this, one of them passing a **service-role key**.

| Workflow | Was | Now |
|---|---|---|
| `live-ai-verification.yml` | `service_role_key` input | environment secret, gated |
| `phase6-authenticated.yml` | four account passwords, one a Super Admin's | environment secrets, gated, preflight names any missing one |
| `production-autosave-probe.yml` | live attempt bearer token | environment secret, gated |
| `abacus-rebuild-apply.yml` | **writes production** with service-role, `dry_run` defaulted to **false** — the cheapest action was the destructive one | `dry_run` defaults to **true**, gated, refuses before touching anything |
| `landing-visual.yml` | service-role handed to a build of the **public** landing page | removed — nothing that page renders needs a session |

Anon/public keys are deliberately *not* gated: that key ships in the browser bundle, so every visitor has it. The test draws the line at **privilege**.

Also fixed: a `workflow_dispatch` publish run shared the per-branch concurrency group with PR runs under `cancel-in-progress`, so **a push during a release cancelled the run uploading the installer**, reported as `cancelled` — which reads as "nobody asked", not "a release was destroyed". Publish runs now have a tag-scoped group and are never cancelled.

`scripts/test-ci-secret-hygiene.mjs` — 68 checks, run in the secret-free CI job on every push and PR. Mutation-tested three ways (re-add a password input; delete an environment gate; revert the concurrency fix — each fails).

`test-workflow-shell-steps.mjs` used to *require* `inputs.service_role_key`. That assertion was **inverted, not deleted** — it would have blocked the fix.

## E.3 A public page 500'd because a secret was missing — found by this work

Removing the service-role key from the landing build turned that job red. The failing check was the attribution sweep: **`/exam-access` returned HTTP 500, `Error: supabaseKey is required`.**

`/exam-access` is what a candidate types into a browser before they have any session; most visits carry no code and just render a form. It called `createAdminClient()` unconditionally, so a privileged key had to be present for a page performing no database work to render. Two problems: the key was handed to a surface anyone can hit, and an unconfigured build could not serve a public form.

The client is now created lazily, only when there is a code to look up; the class list and code map are fetched only in that case. Admission is unchanged. Reproduced locally with no service-role key:

```
/exam-access                  200 (was 500)
verify-attribution.mjs        PASS — every public surface
verify-landing-html.mjs       PASS — 0 failing checks
verify-landing.mjs            PASS — 0 failing checks, 5 viewports, no overflow, no console errors
```

## E.4 CI structure, against the brief's requirements

| Requirement | Status |
|---|---|
| Secret-free checks automatic on push/PR | **[VERIFIED]** — `partition` job: node 22, no secrets, runs 5 suites incl. taxonomy, date arithmetic, phase attribution, Windows guard, secret hygiene |
| Secret-dependent checks via protected path | **[IMPLEMENTED]** — `environment: authenticated-validation` with required reviewers |
| Clear errors on missing secrets | **[VERIFIED]** — preflight names each empty variable, `::error`, exit 1 |
| Nothing silently skipped | **[VERIFIED]** — enforced by the hygiene test |
| No shared-concurrency cancellations | **[VERIFIED]** — publish runs tag-scoped, never cancelled |
| Deterministic re-runs | **[VERIFIED]** — existing tag is a hard stop, never an overwrite |
| Release publication explicit | **[VERIFIED]** — `publish` input default `false`; version==tag enforced; existing tag refused |
| Genuine failures visible | **[VERIFIED]** — annotations added, see below |

**Annotations matter here.** GitHub serves job logs and artifacts from blob storage this environment cannot reach: the log came back empty and `gh run download` returned `EOF`. A red job said only "Process completed with exit code 1". Failures are now emitted as `::error` annotations, which come straight from the API — the difference between a diagnosable failure and a rumour. This is how the `exit -1` contradiction in §D.2.3 was found.

---

# F. Deployment

## F.1 Merge and deploy

| | |
|---|---|
| PR #250 | **MERGED** `ff09e5a78ffa` |
| PR #251 | **MERGED** `1f58c2465fa399d2ad3718287bb8ae31318a8bf5` |
| PR #252 | **MERGED** `d32dc0de1bdda71e52db17bc3cb92c95c0b195cd` |
| PR #253 | **MERGED** `073a57119eeb86b2f260b7443d642a9edf59145f` |
| PR #254 | **MERGED** `2be630031afcef2ce5decb4ac8b368c18523cf79` |
| `origin/main` | all five PRs above merged; `desktop/package.json` version **1.1.2** confirmed on main |
| Deployed app | verified live at `073a57119eeb` on both domains; PR #254 is documentation only |

## F.2 Production health — confirmed

Three readings were taken as the merges landed. The first confirms the release commit; the second and third confirm that each later merge actually deployed. PRs #253 and #254 are documentation only, and the point of polling them is that "documentation only" is a claim about the diff which is cheap to confirm and expensive to get wrong.

Read through `pg_net` from inside the database (this environment has no egress), with cache-busting because identical `net.http_get` calls are de-duplicated:

| Domain | HTTP | `build.commit` | `ref` | `env` |
|---|---|---|---|---|
| `evalora-edu.online` | 200 | **`1f58c2465fa3`** | `main` | `production` |
| `ois.evalora-edu.online` | 200 | **`1f58c2465fa3`** | `main` | `production` |

```
{"ok":true,"status":"healthy","timestamp":"2026-12-10T23:01:3x.xxxZ",
 "build":{"commit":"1f58c2465fa3","ref":"main","env":"production"}}
```

Both domains serve the merged commit. Earlier in this work the same method was used to confirm `ff09e5a78ffa`, and it also caught a stale `8a3be58` before that deployment completed — which is why the build identity is read rather than inferred from a 200. **[VERIFIED]**

### The final state

Deployment was confirmed after every merge that touched application code or the Windows suite. The readings that matter:

| Verified commit | What it carried | Domains |
|---|---|---|
| `1f58c2465fa3` | the dashboards, ABACUS attribution, the 1.1.2 cut | both, 200 |
| `073a57119eeb` | the pinned release tag and the first version of this report | both, 200 |
| `d232c93d99bc` | the leftover-directory fix | both, 200 |
| `835c10aa1bdd` | the unified install helper, validated twice | both, 200 |
| `628aa7633bf8` | this report only | both, 200 |

Each row was read from `/api/health` and matched against the commit — never inferred from a 200. Later merges are documentation only, so no further deployment claim is made for them; asserting that some particular hash *is* the tip would go stale with the next documentation commit, which is not a property a verification record should have.

Two of these readings initially came back stale — one immediately after a merge reported the *previous* commit, and was only correct several minutes later. Two stale readings out of a handful is not an edge case: it makes "the site returns 200" worthless as a deployment check, which is why every row above is a commit match rather than a status code.

## F.3 The one action that closes the last gap

Someone with repository admin must run these. The code is correct and will **fail loudly** until it exists — never silently skip:

```bash
gh secret set PHASE6_TEACHER_PASSWORD        # and STUDENT / ADMIN / SUPER_ADMIN
gh secret set PHASE6_SUPABASE_ANON_KEY
# then create environments "authenticated-validation" and "production-writes"
# with required reviewers and a protected-branches deployment policy
gh workflow run phase6-authenticated.yml -f base_url=https://evalora-edu.online
```

That run performs the signed-in browser testing in §A.3 where egress exists.

---

# G. Final status

## Completed and verified

- Four categories partition exactly, under RLS, with real staff identities — **0 + 40 + 10 + 27 = 77**
- Cross-tenant isolation proved both directions; Super Admin sees all 79; `anon` sees 0
- Server-side pagination complete and duplicate-free at 4,000 rows
- List query flat at ~0.6 ms from 100 → 4,000 rows on `exams_org_created_idx`; zero residue after rollback
- Partial unique index rejects double phase attribution (`23505`)
- ABACUS: 26 papers reconciled, 25 attributed + 1 correctly unstaged, each exactly once
- Grade 3 confirmed non-existent; not invented
- The unstaged paper investigated to its documented cause; **no data changed**
- Windows v1.1.2 published; tag, commit, `package.json`, installer name and installer metadata all agree, and the build passed its full validation suite
- 274 suites / 13,196 checks / 0 failed; `tsc` exit 0
- All four previously-failing suites fixed at their cause
- Four release-process defects corrected and pinned by tests, including one I published wrongly and fixed

## Corrected and deployed

- Admin console no longer renders `admin.globalSearch` / `common.create` / `common.signOut` as raw keys
- `/exam-access` no longer 500s on a build without a service-role key, and no longer hands a privileged client to a public form
- No credential is passed as a `workflow_dispatch` input anywhere
- Publish runs can no longer be cancelled by an unrelated push
- `abacus-rebuild-apply` can no longer touch production by default
- Windows suite now validates the build it produces, cannot hang, and cannot test a dead app
- Both production domains confirmed serving the final `main` tip `835c10aa1bdd` (`ref: main`, `env: production`)
- A fourth release-process defect — the tag following the default branch instead of the built commit — found after publishing, corrected, and pinned by a test

## Verified with authenticated production access

- **Nothing.** No signed-in session was possible; there is no egress and no credential. Stated plainly rather than approximated with database-level proof, which — while strong for isolation — is not the same claim.

## Known limitations

1. **Authenticated browser testing** — blocked on credentials, not code. §F.3.
2. **Date filter unexercisable on production data** — 78 of 79 examinations carry no start date. §A.4.
3. **No physical Windows hardware** — `windows-latest` VM only.
4. **PostgREST probed inside the database**, not over HTTP: policies and predicates are proven, JSON/HTTP serialisation is not.
5. **No audit-log provenance** for the ABACUS phase link; the migration comment is the record.

---

## Appendix — what changed underneath, in order

| Commit | Effect |
|---|---|
| `652f673` | No credential travels as a workflow input; every privileged job gated; publish runs no longer cancellable |
| `9bac00c` | The four CI failures fixed at their cause; three admin labels restored |
| `cf9573e` | 1.1.2 across `package.json`, both lockfile fields and the README |
| `f20acf2` | `/exam-access` no longer 500s without a service-role key |
| `3179cec` | The Windows suite validates the build it produces |
| `5671b01` | No wait in that suite can hang the job |
| `c5cdd5d` | Failures retrievable without the job log (annotations) |
| `5574a74` | My launcher-exit assumption corrected to the app's real design |
| `5a4c289` | The suite no longer stops the app before testing it |
| `a17a486` | Tag pinned to the built commit; this report |
| `6336cd0` | Re-install waits for the file instead of sleeping |
| `4f81c61` | That was the wrong diagnosis; the leftover directory is removed instead |
| `26db374` | The identical defect was in the first install too; one helper now serves both |

Every one of these was found by running something and reading the result, not by assuming. The four that were my own mistakes (`5574a74`, `5a4c289`, `a17a486`, `6336cd0`) are in the table on purpose.

`6336cd0` deserves a note, because it is the clearest illustration of why the readings matter more than the fixes. A Windows run failed with "Reinstallation failed". The suite slept six seconds before looking for the executable, which is a race; I replaced the sleep with a 120-second deadline and recorded it as fixed. **It was not fixed.** The next run failed identically — and the message I had just written said:

    No executable appeared within 120s. Present under Programs: EVALORA Secure Exam Browser

The directory was present. It contained nothing. So the elapsed time was never the cause: the uninstaller runs with `_?=$InstallDir`, deliberately leaving its directory behind, and reinstalling on top of that leftover intermittently produces no executable at all. The fix (`4f81c61`) removes the leftover directory first, allows one retry while reporting a needed retry as `WARN` rather than absorbing it, and prints the directory tree when it gives up.

Two consecutive validation runs then passed on `4f81c61` — and then a later run failed the same way at the **first** install: `Installation verification failed; executable missing`. The defect was in two places; I had fixed one and left the other. `26db374` replaces both with a single `Install-Silently` helper, and a test now asserts that no install site anywhere sleeps-then-checks. Two consecutive runs passed on that.

Three attempts to fix one flaky install, and two of them were wrong. The wrong turns are kept here in the order they happened, because a report showing only the final fix would imply the first diagnosis had been right — and it is the difference between a suite that is green and a suite that is honest about what it has actually run.

---

# Secure Browser 1.1.3 follow-up — 2026-12-11 (post-publication)

This report's earlier release section describes prior v1.1.2/v1.1.0 snapshots and is not the current browser-release verdict. PRs #259–#263 are merged; the final release commit is `86a49c08f1a68eeaf38875e068660a75ab09646b`. Main-branch publish run [48784834007](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/48784834007) passed the Windows build, installed production smoke, all four candidate scenarios, and the corrected publisher's version/size/SHA-256 recheck before publishing v1.1.3.

The public release is [EVALORA Secure Exam Browser v1.1.3](https://github.com/fideliashadyy17-gif/EVALORA/releases/tag/v1.1.3), published 2026-12-11 12:46:36 UTC. The exact public installer is 81,671,000 bytes with SHA-256 `2ca7e6e8bd1a83be6c3d548ff709616b6c2a085707198c99ece2b29b680bc2e2`. Post-publication Windows acceptance run [48785599620](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/48785599620) independently downloaded the release installer, confirmed its hash against the sidecar and GitHub API asset digest, and passed both fresh-install and direct 1.1.1 in-place upgrade, including installed-app attestation, OS-protected-key, and graceful-shutdown checks. This public asset hash is distinct from the candidate-only artifact hash recorded by run 48784162215.

Post-publication dual-domain probe [48785824516](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/48785824516) found both `evalora-edu.online` and `ois.evalora-edu.online` healthy on `86a49c08f1a6` / `main` / `production`. At closure, the public release metadata still lists the same 81,671,000-byte installer and SHA-256 above; no build, upload, or release mutation was performed. The v1.1.3 browser release remains **ACCEPTED** as a verified published artifact on hosted Windows.

Overall EVALORA acceptance remains **CONDITIONAL**. Authenticated role/session/cross-role/exam and dashboard date-filter browser journeys were not run: the latest available preflight [48738489196](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/48738489196) failed before checkout/browser launch because all five protected values were empty, and `gh secret list --env authenticated-validation` returned 403 during closure inspection. The existing role harness checks login, route content and reload, but lacks explicit exact-role landing, cross-role denial, product logout/protected-route-after-logout, session invalidation and date-filter UI assertions. The current workflow uses environment secrets (not dispatch inputs), with `contents: read` and `issues: write`; an administrator must verify/enable environment reviewer and branch restrictions and configure the five secrets before a real browser run (current secret/protection state was not readable by this integration).

Lifecycle testing remains **BLOCKED / NOT RUN**. Source inspection found that the harness's timestamp prefix covers question/quiz/exam names, but roster fallback identifiers are static, and no database cleanup or verification exists; the `finally` block closes the browser only. The workflow hard-blocks the lifecycle job. No current isolated app/database pair was verified (local Docker/Supabase CLI/config are absent; Vercel project listing was denied), so no production-writing run was attempted. An earlier Supabase connector response exposed the candidate branch's database password and JWT secret; values were not copied into repository files or used. The project owner must rotate both before any branch use. No production exam/student data was modified by this closure work. Source/config review indicates NSIS signing is not configured; direct Authenticode status of the public EXE remains **NOT VERIFIED** because its GitHub asset download returned EOF. Verify the already-published file on a Windows host; do not republish. Physical Windows workstation testing is also unavailable here, and hosted VMs are not a substitute. Historical v1.1.2 remains **NOT ACCEPTED**. See [`v1.1.3-final-production-acceptance.md`](v1.1.3-final-production-acceptance.md) for full evidence and owner actions.
