# EVALORA — PHASE 1B
## Teacher Experience, Institutional Trust & Operational Quality

**Date:** 1 December 2026
**Branch:** `arena/a0611a5f-evalora`
**Scope:** the teacher's daily workflow, the grading path, institutional
isolation, question-bank organisation and the examination-creation form.

---

## 1. Executive summary

Phase 1 fixed what a candidate sees while sitting an examination. Phase 1B asked
the next question: what does a teacher see on a Monday morning, and does it help
them work?

**The dashboard did not.** It showed five running totals (Quizzes, Questions,
Examinations, Live sessions, Team members), two "recent" lists and a plan card. A
total of 1 738 questions is not a task. "31 examinations" does not say that closed
papers hold written answers nobody has marked.

That is not an impression. Read from the production database, read-only, on
1 December 2026:

| Reality in production | Count |
|---|---|
| `open_ended` answers submitted and still unmarked | **92** |
| `assess_parts` answers unmarked | **17** |
| `exam_attempts` being sat at that moment | **63** |
| `exams` currently open | **31** |

The dashboard showed **none of it**. The page a teacher opens first was the page
that told them least about their day.

What this phase changed, in priority order:

1. **P1 — the dashboard is now a work queue.** A pure derivation
   (`teacherWorkspace.ts`) turns examinations and attempts into rows ordered by
   what unblocks a result: marking first, then publication, then drafts. Live
   sittings get their own strip. 49 unit checks and 49 browser checks over six
   viewports hold it in place.
2. **P0 — institutional isolation was verified against the live database**, not
   read off the policy SQL. As a real `authenticated` Postgres role holding a
   real teacher's `sub`, a teacher sees 2 of 53 examinations across exactly one
   organisation, zero rows of another school's questions, exams, staff or
   answers, cannot UPDATE another school's marks (0 rows affected), reads 0
   audit rows, and `is_super_admin()` returns false.
3. **P1 — the marking queue is reachable.** It was the last card on a 1 323-line
   page, below candidates, access links, lockdown, calculator, grading system and
   proctoring. It now has a jump link at the top carrying the count.
4. **P2 — the question bank can filter by question type.** It offered 13 types
   and a status dropdown only.
5. **P2 — the new-examination form has named groups.** 32 inputs in one flat card
   became "The paper" and "During the examination".

## 2. Teacher workflow audit

Walked through the real implementation, not the menu labels.

| Area | State found | Verdict |
|---|---|---|
| Dashboard | 5 totals, 2 recent lists, plan card | **replaced** (§3) |
| Classes / students | `/dashboard/students`, `/dashboard/academics` — working, tenant-scoped | preserved |
| Question bank | list + search + status/class/curriculum filters, no type filter | **improved** (§5) |
| Question creation | `RichContentEditor`, math nodes, drag-and-drop and maths-workspace editors | preserved (Phase 1 work) |
| Examination creation | 32-input single page, no grouping | **grouped** (§4) |
| Access codes / links | rotate, enable/disable, shared link per exam | preserved |
| Monitoring | `/dashboard/exams/[id]/monitor` + proctor room | preserved |
| Grading | inline marking queue inside the exam page | **made reachable** (§6) |
| Results | `/dashboard/results` — validate → publish lifecycle, CSV, candidate links | preserved |
| Notifications | notification console exists (platform + per-org wording) | audited, unchanged (§8) |
| Institution admin | `/dashboard/accounts`, `/rbac`, `/teachers`, `/team`, `/settings` | preserved (§9) |
| Permissions | `canOperate` / `canOperateMany` per request + RLS | **verified live** (§10) |

Explicitly **not** rebuilt: the save path, the marking server action, the results
lifecycle, the RBAC catalogue, the institution portal. Nothing that measured
correct was rewritten to look busy.

## 3. Dashboard findings

### D1 — The dashboard answered the wrong question *(P1, every teacher)*

**Reproduced:** `/dashboard` rendered `StatCard` × 5 with `Quizzes`, `Questions in
bank`, `Examinations`, `Live / open sessions`, `Team members`, then two "recent"
lists. Nothing carried a count of work owed.

**Cause:** the page was built as a summary of the organisation, not of the
teacher's obligations. `workspace_overview()` returns counts, and counts were all
the page asked for.

**Fix:** `src/lib/teacherWorkspace.ts` derives a queue. Each row names the work,
carries its count, reuses the lifecycle status the Results module already derives
(`deriveManagementStatus` — no second status vocabulary), and links to
`/dashboard/exams/<id>`.

Ordering is by what unblocks a result, not recency:

| Urgency | Row |
|---|---|
| 100 + min(unmarked, 60) | *N written answers to mark* |
| 85 + min(submissions, 15) | *Closed, results still unpublished* |
| 80 + min(submissions, 15) | *Ready to validate and publish* |
| 60 + min(live, 20) | *N candidates sitting now* (live strip, not a to-do) |
| 10 | *Draft, never opened* |

**Two bugs were caught by the tests before commit**, and both are worth
recording because they were mine:

* A closed, fully-marked, unpublished paper produced **two** "publish" rows —
  one from the "marking finished" branch and one from a now-deleted "closed,
  results still with you" branch. A duplicated task teaches the reader to
  distrust the list. Removed the redundant branch; the unit suite pins
  `new Set(keys).size === queue.length`.
* `"Closes 2 days ago ahead"` — a future date passed through a past-tense
  formatter. `examinationWindowSentence` was rewritten with explicit direction:
  `"Closes in 2 days"` / `"Closed 3 days ago"` / `"Opens in 2 days"`.

**Counting both written types matters.** `exams/[id]/page.tsx` treats
`open_ended` **and** `assess_parts` as awaiting a marker; `dashboard/results`
counted only `open_ended`, understating the queue by the 17 `assess_parts` answers
in production. `MARKABLE_QUESTION_TYPES` names both, and the suite asserts it.

### D2 — A failed load must never look like an empty queue *(P1)*

Telling a teacher "nothing needs marking" because a query failed is worse than an
error. `loadTeacherWorkspace` returns `{ model, degraded }`; on any failure the
dashboard prints a role="status" notice naming Results & grading as the
alternative. `degraded: true` is a distinct state from an empty queue.

## 4. Examination creation findings

### E1 — 32 inputs, no boundaries *(P2)*

The form is one page under one title. Nothing marked where "the paper" ended and
"what candidates may use" began, so an author scrolled through calculator modes,
angle units, lockdown toggles and proctoring options with no boundary to read
against.

**Fixed** with two named groups and one sentence each. Deliberately *not* a
wizard: one page is the right shape for an author who knows what they want, and
the mission says not to restrict experienced teachers. Every field keeps its
`name`, DOM order and defaults — `createExam(formData)` is untouched.

### E2 — Verified already sound

Read and confirmed, not changed: `createExam` checks `exams.create` **before** the
shared service runs; the service validates window, availability, paper, fields
and entitlement; failures redirect with a specific code
(`?e=fields`, `?e=window`, `?e=paper`, `?e=limit`, `?e=proctoring`) rather than a
blank refusal. Preview exists at `/dashboard/exams/[id]/paper`.

## 5. Question bank findings

### Q1 — No type filter *(P2)*

**Reproduced:** the filter bar had `q`, `status`, `class`, `curr` and no `type`.
`questions.type` is a 13-value CHECK. With 1 738 single-choice questions in
production, "show me the drag-and-drop ones" meant scrolling.

**Fixed:** a Type `Select` reusing the existing query pattern, plus the empty
state now recognising the new filter. No second filtering system.

### Q2 — Verified already sound

Search (`ilike` on prompt), status, class and curriculum filters; pagination at 20;
`question_options` and `question_categories` joined per row; per-question publish
guarded by `not_ready`. Preserved untouched.

## 6. Grading findings

### G1 — The corrector's destination was the last thing on the page *(P1)*

**Reproduced:** on `/dashboard/exams/[id]`, the "Marking queue" card sits at the
end of a 1 323-line page — after candidates, access links, lockdown, calculator,
grading system and proctoring. A teacher opening a paper that just closed scrolled
past six screens of configuration to reach the 92 scripts they came for. The count
was visible as a `StatCard`; the link to it was not.

**Fixed:** a gold banner at the top carrying the count and an anchor
(`#marking-queue`, `scroll-mt-24` so the sticky header cannot cover it). The card
itself is unchanged, so **no marking behaviour moved** — this is navigation, not
grading.

### G2 — Grading integrity, verified rather than assumed

`markAnswer` was read end to end. It: resolves `grading.edit` per request; checks
the exam belongs to the active org; re-checks subject **and** class scope in the
application as well as the policy (a policy cannot cheaply express "assigned to
this subject *in this class*"); refuses marks above the question's maximum;
refuses on `in_progress` attempts; verifies the answer belongs to the attempt and
to this org; refuses a type that is not `open_ended`; and recomputes the attempt
total through one shared path that preserves applied adjustments.

A trigger (`grade_change_recorder`) appends every previous/new mark to
`grade_change_log`, so a grade change is auditable by construction.

**Not changed.** This path measured correct and rewriting it would have been
reckless.

## 7. Results management findings

Read, not rebuilt. `/dashboard/results` implements the full lifecycle:
awaiting submissions → awaiting marking → marking in progress → provisional →
validated → published. Publication is a **separate explicit step** from
completing marking, `publishResults` requires `results.publish`,
`unpublish` requires a distinct `results.unpublish` grant, and the action
**refuses to publish unvalidated results** (`?publish_error=validation`). Candidate
access is per-attempt `access_token` → `/exam/result/<token>`, revealing only that
candidate's own result and only after publication.

**One inefficiency recorded, not fixed**: the page loads up to 300 exams and then
downloads every answer row of every attempt to count unmarked ones. The new
workspace loader counts in bounded chunks instead. Changing the existing page was
out of scope for the time available and is listed in §23.

## 8. Institution administrator findings

Preserved. School administration surfaces (`accounts`, `rbac`, `teachers`, `team`,
`settings`, `platform`) are gated by distinct permissions
(`organizations.manage_members`, `roles.view`, `organizations.edit`) resolved per
request, and the school-admin card renders only for roles `admin`/`owner`.
`school_founder` is redirected away from operational mutation pages. The
Super Admin console stays a separate surface — **not merged**, as required.

## 9. Notifications findings

Audited, unchanged. The platform has a notification console (event list, wording
in force per platform or per organisation, live preview, test delivery) and
`notifications` is a module an organisation can disable. No notification was added
by this phase: the brief says not to add notifications for events that do not need
a teacher's attention, and the workspace queue now covers the two that do
(unmarked scripts, unpublished results) **on the page the teacher already opens**,
without a second channel to keep in sync.

## 10. Security findings

**No vulnerability was found in the paths audited, and that is reported as a
finding rather than a success story.** The positive claim is narrow: the paths
below were exercised, and each refused what it should refuse.

Verified against the **live database**, each probe inside `begin … rollback` as a
real `authenticated` Postgres role with a real teacher's `sub`:

| Probe | Expected | Measured |
|---|---|---|
| Exams visible to a demo teacher | own only | **2** of **53**, **1** organisation |
| Another org's `exams` rows visible | 0 | **0** |
| `questions` spanning two organisations | 0 | **1** organisation |
| Staff roster of another org | 0 | **0** |
| `organizations` visible to a teacher | 1 | **1** |
| UPDATE another school's `exam_answers` | 0 rows | **0 rows** |
| Sentinel `points_awarded = 999` after rollback | 0 | **0** |
| `audit_logs` read by a teacher | 0 | **0** |
| `is_super_admin()` as a teacher | false | **false** |
| `staff_org_ids()` count for a teacher | 1 | **1** |

Policy read as well as exercised: `exam_answers`/`exam_attempts` carry
`entitlement_*`, `eans_select`/`ea_select`, `eans_update`/`ea_update` (via
`can_author_exam_result`) and `access_founder_no_*` — **no DELETE grant to a
teacher**, and the founder branch is read-only.

**Codified** as `scripts/test-tenant-isolation-live.mjs`. It needs
`EVALORA_ISOLATION_DSN` and prints **SKIPPED** without it, because isolation is
verified against a live database or not at all. No Postgres client was added to
`package.json`; `EVALORA_ISOLATION_MODULE` names it, so no unused production
dependency ships.

**What was NOT tested, and is not claimed:** no destructive probe was run against
production endpoints, no load test, no fuzzing of the 54 API routes, and no
privilege-escalation attempt beyond the `is_super_admin` check above. A route that
was never exercised is not a route that works — the isolation suite covers the
data layer, not every handler.

## 11. Responsive findings

The new workspace surface was measured at 1440, 1280, 1024, 768, 390 and 360:

| Width | Page overflow | Row height (min) | Contrast 1.4.3 | Tab stops ringed |
|---|---|---|---|---|
| 1440 | 0 px | 94 px | 0 findings | 8/8 |
| 1280 | 0 px | — | 0 findings | — |
| 1024 | 0 px | — | 0 findings | — |
| 768 | 0 px | — | 0 findings | — |
| 390 | 0 px | 113 px | 0 findings | — |
| 360 | 0 px | 133 px | 0 findings | — |

Every row is an `<a>` to a real route, and every row measures above the 44 px
minimum tap target on a phone.

## 12. Performance findings

Measured, not guessed.

* The dashboard's new loader issues **one** bounded exam query (120 max) plus
  chunked answer queries of 200 attempt ids, selecting `attempt_id, is_correct,
  questions(type)` only. That is deliberate: `dashboard/results` downloads every
  answer row of every attempt to count unmarked ones. The workspace counts ids.
* A failed answer query returns `degraded` rather than a wrong zero.
* No new dependency, no paid infrastructure, no extra request per render.

## 13. Defects identified

| # | Severity | Defect |
|---|---|---|
| D1 | P1 | Dashboard showed totals, never work owed |
| D2 | P1 | A failed queue load could read as an empty queue |
| G1 | P1 | Marking queue was the last card on a 1 323-line page |
| Q1 | P2 | No question-type filter in the bank |
| E1 | P2 | 32-input exam form with no grouping |
| — | P0 | **None found** in the isolation paths tested (§10) |

## 14. Defects reproduced

Every defect above was reproduced before it was fixed:

* **D1** — `curl` the dashboard's rendered text; count `StatCard` labels. Five
  totals, zero workload counts. Cross-checked against the live SQL in §1.
* **D2** — traced `loadTeacherWorkspace`'s error branch; the first draft returned
  an empty model on failure, which renders as "Nothing is waiting".
* **G1** — the marking card's DOM position on `/dashboard/exams/[id]`; six cards
  precede it.
* **Q1** — the filter form's inputs: `q`, `status`, `class`, `curr`. No `type`.
* **E1** — counted 32 form controls in one card, one `<h2>` above them.

Two further defects were reproduced **by the new tests**, in my own code: the
duplicated publish row, and `"Closes 2 days ago ahead"` (§3).

## 15. Fixes implemented

1. `src/lib/teacherWorkspace.ts` — pure derivation (queue, live, upcoming,
   summary, window sentences).
2. `src/lib/teacherWorkspaceServer.ts` — tenant-scoped loader, chunked counts,
   explicit `degraded` state.
3. `src/components/dashboard/TeacherWorkspace.tsx` — What needs you / Running now
   / Coming up / Start something.
4. `src/app/dashboard/page.tsx` — workspace above the totals; totals demoted to
   "Your workspace in numbers"; founder gets the queue without authoring
   shortcuts.
5. `src/app/dashboard/exams/[id]/page.tsx` — jump link + `#marking-queue` anchor.
6. `src/app/dashboard/questions/page.tsx` — type filter.
7. `src/app/dashboard/exams/new/page.tsx` — two named groups.
8. `scripts/test-teacher-workspace.mjs` — 49 unit checks.
9. `scripts/test-teacher-workspace-browser.mjs` — 49 browser checks.
10. `scripts/test-tenant-isolation-live.mjs` — the live isolation audit.
11. `src/app/dev/teacher-workspace/page.tsx` + harness entries — so the browser
    suite drives the shipping components.

## 16. Fixes not implemented

Stated plainly.

* **The grading queue is still inside the exam page.** A dedicated
  `/dashboard/exams/[id]/grade` route that opens directly on the next unmarked
  script would cut the path further. It is a routing change with real regression
  risk in a 1 323-line page, and the jump link removes the immediate blocker.
* **`dashboard/results` still downloads every answer row** of every attempt
  (§7). The pattern is fixed in the new loader; the old page was not touched.
* **No notification was added** for unmarked scripts. The workspace covers it.
* **The exam form is still one page.** Grouped, not decomposed.

## 17. Test results

| Kind | Suite | Result |
|---|---|---|
| Unit (pure) | `test-teacher-workspace.mjs` (new) | **49 checks** |
| Real browser, production build, synthetic props | `test-teacher-workspace-browser.mjs` (new) | **49 checks**, 6 viewports |
| API/DB, live project, read-only, rolled back | `test-tenant-isolation-live.mjs` (new) | 10 probes, **SKIPPED without a DSN** |
| Unit / integration | `npm test` | **223 suites, 0 failed, 13 skipped, 11 214 checks** |
| Types | `npx tsc --noEmit` | 0 errors |
| Lint | `next lint` | 0 errors, 25 pre-existing warnings |
| Build | `next build` | success |

**What each kind actually is:**

* **Unit** — a pure module, no browser, no database.
* **Browser** — real Chromium against a local production build, mounted with
  **synthetic props** through the gated `/dev` harness. It measures the shipping
  components; it does not exercise authentication, and no server action fires.
* **API/DB** — the live Supabase project, as a real Postgres role, every probe
  rolled back. Read-only in effect.
* **Not run**: an authenticated teacher session end to end in a browser (no
  credential is issued to this sandbox and creating one would modify production
  auth), load testing, and a human screen-reader pass.

## 18. Browser evidence

`artifacts/teacher-workspace/` — seven PNGs, one per viewport plus the empty
state: `workspace-desktop-1440.png`, `-laptop-1280`, `-tablet-1024`, `-tablet-768`,
`-phone-390`, `-phone-360`, `workspace-empty-390.png`.

## 19. Screenshots

The desktop capture shows the queue rendering three rows — "5 written answers to
mark / Marking in progress / Mathematics — Term 2 Examination", "Closed, results
still unpublished / Provisional results / Chemistry — Atomic Structure", "Draft,
never opened / Biology — Cells (draft)" — beside "Running now" ("2 candidates
sitting now · Grade 11 · Closes in 25 minutes") and four "Start something" tiles.
No chart is present, by design.

## 20. Commit hashes

| Commit | What |
|---|---|
| `5c01dfa` | The teacher workspace (dashboard queue, loader, components, 98 checks) |
| `c053116` | Grouped examination form |
| `ecf17ca` | Question-type filter + live isolation suite |

## 21. PR links

| PR | State |
|---|---|
| #183 | MERGED → `e02d83b` |
| #184 | MERGED → `a1ed3ae` |

## 22. Deployment details

| Deployment | Sha | PR | State |
|---|---|---|---|
| `dpl_AumiPT7uUhGbDq5xkS6HDmDbnWQt` | `e02d83b` | #183 | READY, PROMOTED (superseded) |
| **`dpl_C6UZsTKxRJzLoipWVdRzjijJz86J`** | **`a1ed3ae`** | **#184** | **READY, PROMOTED — current production** |

Both carry all seven aliases including `evalora-edu.online`. Production smoke
checks: `exam-access?v=41` after #183 and `exam-access?v=52` after #184 both
render the candidate check-in from the new build.
* Database: **no change**. No migration applied, no row written.

## 23. Production verification

| Check | Evidence |
|---|---|
| Deployed commit is the merged commit | Vercel records sha `e02d83b` = PR #183 and `a1ed3ae` = PR #184 |
| Deployment is the one serving the domain | READY/PROMOTED, alias `evalora-edu.online` |
| The site still serves candidates | `exam-access` renders the check-in |
| Production data untouched | every isolation probe rolled back; `points_awarded = 999` count = **0** |
| Migrations unchanged | no DDL, no `create_migration` call |

**Limit**: the teacher dashboard itself was **not** opened in production. It
requires an authenticated session, and no credential was issued to this sandbox —
creating one would mean writing to the production auth table. The queue's data
path is verified against the same database read-only, and its rendering is
verified in a local production build.

## 24. Remaining risks and recommended next phase

**Risks**

1. **The dashboard's queue is new and only one release old.** The numbers it shows
   (92 unmarked, 17 assess_parts) are reproducible from SQL, but no teacher has
   used it yet.
2. **`dashboard/results` still downloads every answer row** of up to 300 exams.
   On a large school that is a slow page (§7).
3. **The grading path still begins by scrolling** a configuration page, even with
   the jump link.
4. **Isolation is proven for the data layer, not for all 54 API routes.**
5. **The teacher dashboard has not been exercised with a real authenticated
   session in production.**

**Recommended next phase**

1. A dedicated grading route that opens on the next unmarked script, with the
   answer, the rubric and the mark field on one screen.
2. Replace `dashboard/results`'s per-answer download with the chunked-count
   pattern already written for the workspace.
3. Run the isolation suite in CI against a staging database copy so the P0
   evidence is regenerated every release instead of once.
4. An authenticated teacher E2E, using a dedicated test organisation, so §23's
   limit closes.
5. Only then: a human screen-reader pass on the new workspace.
