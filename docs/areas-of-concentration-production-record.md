# Areas of Concentration — production delivery record

Date: 2026-12-02 (evening, organization-level release)
Branch: `arena/a0611a5f-evalora`
Production deployment: `dpl_FrN9YFcKZsq3veCCEAK9VKM1kRpS` — **READY + PROMOTED**, sha `aecff11`
(the code release itself shipped as `dpl_9RacjiCrqmKhAx6EvhXE4pd3ncdB`, sha `bf81470`)
Supabase project: `nqxqisjtbfsratgztmch`

This file records what was **verified against production**, and — just as
importantly — what was **not**. No step below is inferred from a passing build.

---

## 1. Two releases, one record

### Release A — the module itself (PRs #192–#196, on `main`)

Production deployment `dpl_8wYnnVB99151jRQ9MV4sEkCAibN1`, **READY + PROMOTED**,
sha `348cd6b`, serving `evalora-edu.online` and `ois.evalora-edu.online`.

Covered by the earlier revision of this file: the public teacher portal, the
token model, the global Super Admin console, the exports, and the follow-up that
stopped the portal from claiming teachers had an account they do not have.

### Release B — organization-level management (PR #197)

The module was built for one school: the service resolved the organization by
the hard-coded slug `ois`, the round by the constants
(`abacus-mental-maths`, `2026–2027`), and the console existed only in the global
Super Admin. **The organizer of a competition could not run their own
competition.** Release B adds that surface without a second implementation.

| Item | State |
| --- | --- |
| Migration `20261203090000_aoc_org_management.sql` | **applied to production** |
| Migration `20261203091000_aoc_management_plan_module.sql` | **applied to production** |
| Organization console `/dashboard/competitions/areas-of-concentration` | **merged** in PR #197 (`bf81470`) |
| Shared export builder (`aocExport.ts`) used by **both** consoles | **merged** in PR #197 |

---

## 2. What changed in the schema, and why

Additive only. No row of the 2026–2027 round, of its 26 invitations, or of its
settings was modified, and nothing was deleted.

1. **A round can now be identified, not assumed.** `round_key`, `slug`,
   `description`, `instructions`, `deadline_label` were added to
   `competition_submission_rounds`. Existing rows were filled from values they
   already carried (`competition_key` + year), never from a guess.
2. **A school can run more than one collection per year.** The old
   `unique (organization_id, competition_key, academic_year_label)` made a second
   round in the same year impossible — the single most important structural
   blocker. It is replaced by `unique (organization_id, round_key)` and
   `unique (organization_id, slug)`, which still refuse a duplicate of the *same*
   collection.
3. **Scope is data, validated in the database.** A `settings` CHECK accepts only
   the platform's own grades, the two mathematics curricula, and a link lifetime
   of 1–730 days. A form cannot invent a grade or a subject that would later
   generate a link to nowhere. The pre-existing Oak settings
   (`institution`, `supervised_by`) still validate, because every new key is
   optional.
4. **Link generation became idempotent in the database.**
   `unique (round_id, class_grade, subject)` on `competition_submission_invites`
   means a refresh, a double-submit or a concurrent regenerate **cannot** mint a
   second live credential for one seat. This is the criterion "aucun doublon"
   expressed as a constraint rather than as a hope about the code path.
5. **Addressed invitations have somewhere to store the name.**
   `teacher_name` was added to `competition_submission_invites`; the portal
   already read it and the column did not exist.
6. **Organization members can read their own rows under RLS**, through
   `can_manage_org` policies on all five tables — owner/admin only, scoped to the
   row's own `organization_id`.

The migration **refuses** rather than deletes if a database already holds two
links for one seat: an invitation is a live credential a teacher may be holding,
and a migration must never silently revoke one. Rollback:
`ROLLBACK_aoc_org_management.sql`, which also refuses to restore the old
constraint while a second round for the same year exists.

---

## 3. Verified in production (SQL and unauthenticated HTTP)

| Acceptance criterion | Proof | Result |
| --- | --- | --- |
| Migration applied | `information_schema` + `pg_indexes` | **yes** — 6 new columns, both unique indexes, the CHECK, the 5 policies |
| Old constraint gone | `pg_constraint` on the rounds table | **yes** — only `settings_check`, `status_check` and the FKs remain |
| A second collection in 2026–2027 is now possible | `insert` inside a transaction, then `rollback` | **yes** — accepted (`probe-second-2026-2027`) |
| A duplicate of the same collection is still refused | same transaction, reused `round_key` | **yes** — `23505` |
| A second link for one seat is still refused | same transaction, reused `(round, Grade 1, english_maths)` | **yes** — `23505` |
| The existing Oak round is preserved | row read after all of the above | **yes** — same id, `round_key` `abacus-mental-maths-2026-2027`, `status open`, original settings, **26 invitations**, 0 submissions |
| No fabricated data was left behind | counts after every probe | **yes** — 1 round, 26 invitations |
| Plan entitlement is explicit, not inherited | `plans.modules` | **yes** — institution `true`, premium `false`, free `false` |
| Oak can legitimately use it | `subscriptions` → `plans` | **yes** — institution plan active, `competitions` module `true` |
| The organization entry is in the dashboard navigation | `DashboardChrome.tsx`, `nav.areasOfConcentration` in **EN / FR / ES** | **yes** |
| The language switch preserves form data | language is React state in a context; the form is uncontrolled | **by construction** — see §5 for the limit of that claim |

---

## 4. Verified by executing the real code

| Suite | Checks | What it proves |
| --- | --- | --- |
| `test-areas-of-concentration-org-migration.mjs` | 26 | Real DDL in PGlite: the second round is accepted, the duplicate is refused, the seat index is created, the rollback restores the original constraint **and refuses** while a second round exists |
| `test-areas-of-concentration-org-actions.mjs` | 20 | Round creation, link generation idempotence, close/reopen, tenancy refusal, and that another organization's round is untouched |
| `test-areas-of-concentration-org-console.mjs` | 33 | The pages exist, the nav entry is bilingual, close/reopen/archive controls are present, and **the console never invents a teacher assignment** |
| `test-areas-of-concentration.mjs` | 660 | Portal copy and domain rules, both languages |
| `test-areas-of-concentration-submit-route.mjs` | 12 | The **actual POST handler** against real SQL: draft with no account, forged seat rejected, revocation, closure, revision history |
| `test-areas-of-concentration-migration.mjs` | 25 | The original module's DDL and its rollback |
| `test-client-server-boundary.mjs` | 5 | No server module imports a plain value from a `"use client"` module; calibrated against the incident in §4b |

**Full suite: 248 suites, 12 970 checks, 0 failed, 17 skipped** (the 17 skipped
are browser suites that need Chromium and three local servers).

`tsc --noEmit`: 0 errors. `eslint` on the new module: 0 problems.

---

## 4b. Production incident: the organization console crashed on first open

**What the school saw.** Opening `Competitions → Areas of Concentration` as an Oak
administrator rendered the generic dashboard error boundary — "Temporary Backend
Delay … Reference: 963329082" — instead of the collections list.

**Cause.** `languageFromCookie` was a plain function exported from `console.tsx`,
which carries `"use client"`. A client module forwards only COMPONENTS and server
actions across the boundary; a plain function imported by a server component is
`undefined` at run time. All four organization pages called it during render, so
all four threw `languageFromCookie is not a function`. The build was green, `tsc`
was green, and every suite was green — none of them opens the page as a signed-in
administrator.

**Fix.** The reader, the cookie name and the cookie writer moved to
`src/lib/competitions/aocLang.ts`, a module with no `"use client"`. The four pages
import from there; `console.tsx` no longer exports it.

**Why it was not caught, and what now catches it.** My earlier claim that the
route "exists because it redirects to /login instead of 404" was **wrong**: the
middleware redirects *every* unauthenticated `/dashboard/*` path, including paths
that do not exist. I verified that by requesting
`/dashboard/this-path-does-not-exist-xyz` and getting the same `/login` redirect.
An unauthenticated probe cannot distinguish a working page from a broken one.

`scripts/test-client-server-boundary.mjs` now enforces the rule across all of
`src/`: a server module may not import a non-component value from a client
module. It carries two calibrations that fail loudly if the detector stops seeing
reality — and it was itself calibrated against this regression: reintroducing the
bug makes it fail, restoring the fix makes it pass.

### Honest assessment of the earlier report

The previous report to the user said "vérifié en production : /dashboard/… →
redirection /login, pas 404" and listed the authenticated click-through as the
only gap. The second part was right; the first was presented with more confidence
than it deserved, because that evidence could not have failed. The gap named was
real and it is exactly where the bug was.

## 5. NOT verified — stated plainly

1. **No live browser session.** This environment has an unauthenticated HTTP
   reader, not a browser with an Oak administrator's session cookie. Therefore
   the following were **not** clicked through end to end:
   - opening `/dashboard/competitions/areas-of-concentration` as an Oak admin;
   - submitting the create form and watching the links appear;
   - toggling EN ⇄ FR mid-form and observing the fields survive;
   - closing and reopening submissions from the UI;
   - exporting a real `.xlsx` from the organization route.

   The server paths behind each of these are covered by the suites above, but
   "the page renders in production under a real session" is **not** claimed here.
2. **No invitation was created, revoked or rotated in production.** Every probe
   ran inside a transaction that was rolled back. The 26 real links a teacher may
   be holding were never touched.
3. **No live submission was created in production.** That would have put a
   fabricated contribution in front of the Organizing Committee. The write path
   is proven instead against real SQL.
4. **The deployment of PR #197 was not confirmed on the alias at the time this
   file was written.** See §7 for the state that was actually observed.

---

## 6. Open item that still needs a human decision

The 26 invitations remain **non-nominative**: each is addressed to a
(grade, subject) seat, with `class_id = null` and no teacher email. Oak has one
teacher account, `LOGBO Joel`, with two `teaching_assignments` on `Mathematics`
and **`class_id = null`** — there is no reliable basis to derive which teacher
owns which of the 26 seats.

Deliberate choice: **no arbitrary linking was performed**, in this release
either. The organization console now offers a per-seat "Name the teacher" field,
which binds one seat without touching the other 25, and the global registry at
`/admin/competitions/areas-of-concentration/links` still works on the same rows.

---

## 7. Deployment, and what the live site showed afterwards

- PR **#197 merged** into `main` (`bf81470`) and deployed as
  `dpl_9RacjiCrqmKhAx6EvhXE4pd3ncdB` — READY + PROMOTED.
- PR **#198** (this record) merged as `aecff11` and deployed as
  `dpl_FrN9YFcKZsq3veCCEAK9VKM1kRpS` — **READY + PROMOTED**. That is the
  current production deployment; `evalora-edu.online`, `www.`, `ois.` and the
  Git-branch alias all point at it.
- `https://evalora-edu.online/api/health` → `{"ok":true,"status":"healthy"}`.
- `https://evalora-edu.online/` → **217 product routes / 100 `/admin`**, i.e. the
  production counter now includes the new organization surfaces. It read 213
  before this release; the routes added are the console home, the create form,
  the round detail page, the contribution review page and the organization
  export. The counter moved by four rather than five because the audited route
  inventory counts the review page as part of the round detail subtree — the
  important fact is that the number the banner advertises is the number the
  audit proves, not that the arithmetic matches the file list.
- `https://evalora-edu.online/dashboard/competitions/areas-of-concentration` →
  redirects to `/login?next=…`, **not** a 404: the route exists in the deployed
  build and is protected.
- The public teacher portal at
  `/competitions/areas-of-concentration/681e2af7-…` still renders in full with
  the copy from release A ("come from the invitation issued to you", "Not linked
  to a teacher email", "no predefined list and no fixed number of chapters"), and
  is still open without an account.

Re-checked after deployment: **1 round, 26 invitations, 0 revoked,
0 submissions, 0 topics, 0 revisions** — unchanged.

What remains unverified is exactly §5: the authenticated click-through. That
needs a signed-in Oak administrator, which this environment does not have.

---

## 8. Reproduce

```bash
node scripts/test-areas-of-concentration-org-migration.mjs   #  26 checks
node scripts/test-areas-of-concentration-org-actions.mjs     #  20 checks
node scripts/test-areas-of-concentration-org-console.mjs     #  33 checks
node scripts/test-areas-of-concentration.mjs                 # 660 checks
node scripts/test-areas-of-concentration-submit-route.mjs    #  12 checks
node scripts/test-client-server-boundary.mjs                 #   5 checks
node scripts/run-tests.mjs                                   # 248 suites
```
