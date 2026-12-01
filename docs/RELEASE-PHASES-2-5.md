# Release — Phases 2 to 5

Branch `arena/a0611a5f-evalora`, pull request **#186** (open, not merged).
Base `3a582f27` → head `932771f`, 8 commits, 363 files.

**Nothing has been deployed.** Production remains `3a39ed2` /
`dpl_EUYD5BmTu5a3YvVgUEwXK5YFtxsv`. This document is the exact change set that a
promotion would release, for the final authorisation.

---

## What each phase delivers

### Phase 2 — the class workspace
`/dashboard/academic/[classId]` (new): one class's teachers, roster with
per-student counted averages, assessments, the examination marking queue,
registers and homework, in one place. It calls the existing
`loadGradingContext` and `resolveTeacherScope` — no second marking or
publication engine. A class outside the actor's scope returns `notFound()`, not
an empty page. `src/lib/classWorkspaceServer.ts` bounds every collection
(`MAX_EXAMS=100`, `MAX_SESSIONS=400`, 200-row batches) and a student's average
excludes assessments they have no mark for rather than scoring them zero.

### Phase 3 — leadership and institutional management
- `src/lib/institutionalAnalytics.ts` — pure, no DB, no clock. A class average is
  the **mean of its students' averages**, not the mean of every mark. Only
  published, counted, non-`record_only` marks contribute. An unmarked student is
  never a failing student. Any undefined figure renders `—`, never `0`.
- `src/lib/institutionServer.ts` — loads it under the existing
  `reports.view` / `org_reports` authorization and the existing teacher scope.
- `/dashboard/leadership` (new) — real figures with their denominators, named
  risks ordered by what actually blocks a school, classes sorted by need, and an
  explicit statement of which integrations this deployment has.
- `/dashboard/leadership/export` (new) — CSV from the same loader, additionally
  gated on `reports.export`.
- `src/lib/teacherIndicators.ts` — workload and publication discipline per
  teacher. **Deliberately not** a teaching score: an assessment row does not
  record who taught a class or who marked a script, so ranking teachers by their
  students' averages would be an invention.
- Attendance is **monitored**, never re-entered: the leadership page reads the
  existing `attendance_sessions` / `attendance_records`.

### Phase 4 — pedagogical intelligence
- `src/lib/pedagogyAnalytics.ts` — findings computed from marked answers. Topic
  gaps require at least two questions that declared that topic; a blank answer is
  blank **and** unjudged, never wrong; unjudged answers are excluded from every
  rate; no claim rests on fewer than five judged answers; a student with fewer
  than four gets "insufficient evidence".
- `/dashboard/exams/[id]/insights` (new) — the findings, the evidence behind each
  one, and a remediation per finding: a concrete activity plus a measurable check,
  drawn from the questions that exposed the gap.
- `src/lib/pedagogyNarrative.ts` — optional AI **phrasing only**, on the existing
  provider boundary (`ai-marking.ts`). The model never decides what is weak. No
  pupil identity is sent; unknown plan keys are dropped; any number the computed
  plan did not contain causes the sentence to be refused. AI text is labelled and
  shown beneath the computed plan, never instead of it. Generation is an explicit
  button, so a provider outage cannot empty the page.

### Phase 5 — scale and ecosystem
- `supabase/migrations/20261201120000_campuses.sql` — several sites inside one
  organization. **A campus is never a tenant**: `organization_id` remains the
  isolation boundary everywhere and `campus_id` is a nullable narrowing filter.
  `NULL` means "the whole institution", so every existing row and report is
  unchanged. Isolation is enforced in the database by trigger.
- `/dashboard/settings/campuses` (new) — create, rename, relocate, set primary,
  archive. Archiving replaces deleting so a closed site keeps its history.
- **Scale, measured.** `buildLeadershipOverview` was 928 ms at 200 classes /
  45 000 scores; indexing brought it to ~90 ms with identical output. The loader
  no longer calls `loadGradingContext` once per examination (two bulk reads
  instead). `scripts/test-leadership-scale.mjs` fails if quadrupling the data
  costs more than 8× — the old code measured 17.8×, the new 1.7×.
- Error boundaries on both new routes: "figures unavailable" rather than an empty
  page a head teacher would read as fact. The class table is paged.
- `docs/ops/restore-point-verification.sql` — a **read-only** read-back: row
  counts a restore must reproduce, twelve integrity checks that must all be zero,
  and the migration head. `scripts/test-restore-point-sql.mjs` asserts it contains
  no write statement at all.

---

## A security bug found and fixed

`resolveTeacherScope` returned `restricted: classIds.length > 0` and read only
`classes.teacher_id` and `teacher_subjects`. A teacher recorded through
`teaching_assignments` — the table the class workspace and the leadership page
use — therefore resolved to `restricted: false`, i.e. **the whole institution**.

The decision now lives in `src/lib/teacherScope.ts`: a non-administrator is
**always** restricted, an empty assignment list means "nothing", both assignment
tables are read, and near-miss role spellings (`schooladmin`) do not grant
administration. 36 checks pin it.

---

## Verification actually performed

| Check | Result |
|---|---|
| `tsc --noEmit` | 0 errors |
| `eslint` on new files | 0 |
| `npm test` | **235 suites, 0 failed, 17 skipped, 11 743 checks** |
| Production build | compiles; both new routes present |
| Browser (real Chromium, 6 viewports) | `test-ai-phrasing-browser.mjs` — 39 checks |
| Campuses migration | validated on a throwaway Supabase branch, then deleted; four guards rejected cross-tenant writes, the valid path accepted |
| Leadership scale | 200 classes / 45 000 scores in ~90 ms; growth 1.7× for 4× data |
| CI on PR #186 | pending at time of writing; earlier commits 5/5 green |

### Not claimed
- **No authenticated session was tested on `/dashboard/*`.** Every `/dashboard`
  route redirects to `/login` under the local harness; new pages were verified by
  unit tests, type-check, lint, build, route resolution (307 → `/login`) and the
  `/dev` harnesses. Only `test-tenant-isolation-live.mjs` runs against
  authenticated data, and it is unchanged.
- No end-to-end run against production.
- No load test against a real database: the scale figures measure the analytics
  function on synthetic data, not database throughput.
- The browser AI-phrasing suite does **not** test generation; that is covered with
  an injected transport.

---

## Exact production change set if promoted

1. **Two migrations**, both additive, both validated on a throwaway branch:
   - `20261201100000_assessment_handins.sql` — one new table.
   - `20261201120000_campuses.sql` — one new table, two nullable columns, one
     function set, three triggers, two policies.
   Neither drops a table, a column or a row; neither is destructive. Every
   existing row keeps `campus_id = NULL`.
2. **New routes:** `/dashboard/academic/[classId]`, `/dashboard/leadership`,
   `/dashboard/leadership/export`, `/dashboard/exams/[id]/insights`,
   `/dashboard/settings/campuses`.
3. **New libraries:** `classWorkspaceServer`, `institutionalAnalytics`,
   `institutionServer`, `teacherIndicators`, `teacherScope`, `pedagogyAnalytics`,
   `pedagogyServer`, `pedagogyNarrative`, `campuses`, `integrationStatus`.
4. **Modified:** `resolveTeacherScope` (the security fix), `DashboardChrome` (two
   nav entries), `modules.ts` (nav surfaces), `landing.ts` + the route-census
   audit (209 routes), `reports` page (link), `exams` list (Insights link).
5. **No environment variable is required.** Everything degrades honestly when
   nothing is configured; the leadership page states which integrations exist.

**Approval required before promotion.** Nothing below has been done: no merge, no
production deployment, no billing or plan change.
