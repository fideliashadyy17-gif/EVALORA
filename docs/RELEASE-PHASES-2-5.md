# Release — Phases 2 to 5

**RELEASED.** Pull request **#186** was merged into `main` as **`71fe3a1`** on
2026-12-01 at 13:03 UTC, and Vercel built and promoted production deployment
**`dpl_GzxXVWkafik2T6EaKfZ9Snxd1Xyo`** (READY 13:05 UTC) for that commit.
Previous production was `3a39ed2` / `dpl_EUYD5BmTu5a3YvVgUEwXK5YFtxsv`.

This file is kept as the release record. The table and change set below are the
ones that actually shipped; where they differ from earlier drafts, the shipped
state is recorded, not the draft.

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
| `npm test` | **237 suites, 0 failed, 17 skipped, 11 999 checks** (final run, including the two new guard suites) |
| Production build | compiles; both new routes present |
| Browser (real Chromium, 6 viewports) | `test-ai-phrasing-browser.mjs` — 39 checks |
| Campuses + hand-in migrations | validated on a throwaway Supabase branch, then deleted; four guards rejected cross-tenant writes (42501), duplicates rejected (23505), a cross-tenant hand-in rejected (P0001), the valid path accepted |
| Leadership scale | 200 classes / 45 000 scores in ~90 ms; growth 1.7× for 4× data |
| CI on PR #186 | 5/5 green on `258c0e0`, the exact commit merged |
| Production, both domains | `evalora-edu.online` and `ois.evalora-edu.online` serve `/login`; `/dashboard/leadership`, `/dashboard/settings/campuses`, `/dashboard/academic/<id>` all resolve to the login boundary (`next=` preserved), not 404; `/exam-access` renders the real class list |
| Production data after migration | exams 53 (unchanged), questions 2 512, answers 6 275, marked answers 5 629, candidates 314, students 18, classes 23 — identical to the pre-migration baseline |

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

## Exact production change set, as applied

1. **Four migrations**, all additive, applied to production project
   `nqxqisjtbfsratgztmch` and recorded in `supabase_migrations.schema_migrations`
   (head is now `20261201141000`):
   - `20261201100000_assessment_handins.sql` — one new table.
   - `20261201120000_campuses.sql` — one new table, two nullable columns, one
     function set, three triggers, two policies.
   - `20261201140000_harden_teaching_assignments.sql` — **security fix.** RLS +
     4 policies + revoke `anon`. See below.
   - `20261201141000_harden_regrade_support_table.sql` — RLS with no policy +
     revoke `anon` on a leftover support table.
   None drops a table, a column or a row; none is destructive. Every existing
   row keeps `campus_id = NULL`.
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

## Two more defects found in production schema, and fixed

1. **A permission key that would have failed silently.**
   `20261201120000_campuses.sql` gated writes on `'organization.edit'`. The
   registered key is `'organizations.edit'` (plural). `access_has_permission`
   returns `false` for an unknown key **without raising**, so the table would have
   shipped readable but never writable, with no error anywhere to trace. Corrected
   before the migration was ever applied. `scripts/test-permission-keys.mjs`
   (233 checks) now validates every SQL policy key and every key used in code
   against the RBAC registry.

2. **Two tables exposed to `anon`.** Both `teaching_assignments` (pre-existing,
   created by `20261128160000`) and the unused `regrade_myp_version_c` had
   **no row-level security and no policies**, and had inherited the default
   `anon` grants — including `TRUNCATE`. `anon` is the publishable key, which
   ships inside the browser bundle: anyone holding it could read, rewrite or
   delete every school's rota. Both are closed now. `teaching_assignments` still
   works for every existing caller because the page already requires
   `organizations.manage_members` and the AI tool writes through the service role,
   which bypasses RLS. The support table is **not deleted** — a dropped table
   cannot be inspected afterwards.

Verified in production after applying: `teaching_assignments` rls `true`, 4
policies, 0 anon grants; `regrade_myp_version_c` rls `true`, 0 policies, 0 anon
grants, `authenticated` keeps `SELECT` only. `scripts/test-table-exposure.mjs`
(20 checks) asserts the shape of both migrations and that no release migration
creates a tenant table without RLS.

## No billing, plan or Vercel setting was changed

No environment variable, domain, plan or guardrail was modified. The single
production deployment was the automatic build of the `main` merge; nothing was
promoted by hand and no additional deployment was created.
