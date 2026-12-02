# Areas of Concentration — production delivery record

Date: 2026-12-02
Branch: `arena/a0611a5f-evalora`
Production deployment: `dpl_GbXGUwfPeeoat7UMoyFSHRMYwatu` — **READY + PROMOTED**, sha `a8f6621`

This file records what was **verified against production**, and — just as
importantly — what was **not**. No step below is inferred from a passing build.

---

## 1. What is live

| Item | State |
| --- | --- |
| PR #192 — AOC module (portal, API, admin console, exports) | **merged** into `main` (`cf67f73`) |
| PR #193 — Gemini live-proof retried once on a transient failure | **merged** (`413d737`) |
| PR #194 — portal copy no longer claims an account teachers do not have | **merged** (`5be3a5f`) |
| PR #195 — real submit route executed against real SQL | **merged** (`a8f6621`) |
| Migration `20261202120000_areas_of_concentration.sql` | applied to production |
| Migration `20261202130000_aoc_token_access.sql` | applied to production |
| Production build | `dpl_GbXGUwfPeeoat7UMoyFSHRMYwatu`, READY, **PROMOTED**, `aliasAssigned` set |

Supabase project: `nqxqisjtbfsratgztmch`

### Why production was not deploying before

Three consecutive production builds failed with `BUILD_UTILS_SPAWN_1` in ~9s,
before `next build` began. The cause was **outside** the AOC module: the build
guard `scripts/verify-gemini-build.mjs` aborts the build when a live Gemini
probe fails. Two separate problems were found:

1. A single transient provider failure aborted a release unrelated to AI.
   PR #193 added exactly one retry, after 5s, for `timeout`, `provider_error`,
   `rate_limited`, `quota_exhausted` and "no answer". **A rejected key is still
   not retried** — an auth error fails immediately so a real fault is diagnosed
   rather than hidden. The gate still exits non-zero when the proof fails twice.
2. The configured model, `AI_CORE_GEMINI_MODEL=gemini-3.1-flash-lite`, is listed
   by `ListModels` (HTTP 200, 49 models) but the generate call fails. It was
   pointed at `gemini-flash-lite-latest`. Once corrected, the live proof passed
   and the build completed in the normal time.

---

## 2. Verified in production, without any EVALORA account

All checks below used an unauthenticated channel against the custom domain.

| Acceptance criterion | Result |
| --- | --- |
| (2) production deployment succeeds | **yes** — READY + PROMOTED, `evalora-edu.online` serves the new build |
| (3) teacher portal no longer 404s | **yes** — `/competitions/areas-of-concentration/<token>` renders the portal; an invalid token renders "This submission link is not valid", not a 404 |
| (4) Oak branding | **yes** — "OAK INTERNATIONAL SCHOOL", organizer letterhead, `ois.evalora-edu.online` serves the Oak logo `/brand/oak-international-school-logo.webp` |
| Invitation is the credential | **yes** — no login, no Vercel SSO wall, no session; identity, class and subject read from the token and shown locked |
| `ois.evalora-edu.online` | **yes** — school portal live with the official logo |
| Super Admin dashboard stays protected | **yes** — `/admin/competitions/areas-of-concentration` redirects to `/login?next=…`, no data disclosed |
| Product counters | **213** product routes / **100** `/admin` (matches the AOC inventory) |
| 26 invitations intact | **yes** — 26 rows, 26 distinct (grade, subject) seats, 0 revoked |
| No duplicates, no damaged data | **yes** — submissions 0, topics 0, revisions 0; unchanged after all work |
| `opens_at` respected | **yes** — round `opens_at 2026-12-02 14:25Z` has passed; `closes_at 2027-01-15` |

---

## 3. Verified by executing the real code, not by reading it

### `scripts/test-areas-of-concentration-submit-route.mjs` — 12 checks

Executes the **actual POST handler** against PGlite built by the **actual
migrations**. Only the Supabase client is substituted (explicit PostgREST-shaped
adapter; a wrong column name throws rather than passing).

- a teacher with **no account** saves a draft → 1 submission, 1 topic, 1 revision
- the seat (class, subject) comes from the invitation, never the payload
- a forged `subject` or `grade` → 400, nothing written
- reopening the same link edits **that** row: still 1 submission, topics
  replaced, revision appended
- submit moves the same row to `submitted`, `submitted_at` stamped
- the organizer's view reads it back, with 3 revisions of history
- unknown token → 404; revoked link → 410 (`invite_revoked`), record intact;
  reinstated link → access restored, work preserved
- closed round → 409 (`round_closed`), the submitted record survives

### `scripts/test-areas-of-concentration.mjs` — 660 checks

Includes the copy guards added by PR #194: no copy may claim an authenticated
account, both languages must name the invitation as the source of identity, and
an unaddressed seat must be described rather than left blank.

### `scripts/test-areas-of-concentration-migration.mjs` — 25 checks

Real DDL in PGlite, including the attribution constraint, the anonymous refusal
and the reverse migration.

**Full suite: 244 suites, 12 850 checks, 0 failed.**

---

## 4. NOT verified — stated plainly

These were **not** performed. They need a browser session that this environment
does not have: an unauthenticated HTTP reader cannot type into a form, submit it,
or hold a session cookie.

1. **Clicking through the browser form** (typing a name, adding topics with the
   arrow reorder, pressing "Save as draft" / "Submit to the Committee") was not
   driven end-to-end in a live browser. The equivalent server path is covered by
   the 12 route checks above, and the page renders in production.
2. **The FR interface was not toggled in a live browser.** The EN rendering is
   verified on the production URL; FR copy is verified by the suite, which
   compiles the copy module and asserts both languages. The language switcher is
   a client control writing a first-party cookie (`?lang=fr` is not the
   mechanism), so it cannot be exercised without a browser.
3. **The Super Admin review workflow was not executed**: approve / request a
   correction / reopen / export. The admin routes exist and are protected
   (verified: redirect to `/login`), but performing the actions requires an
   authorized session for `starboyboy2017@gmail.com` or an OIS administrator.
   The export route returning a real `.xlsx` was therefore not downloaded from
   production.
4. **No live submission was created in production on purpose.** The round has
   0 submissions, and creating one would have put a fabricated contribution in
   front of the Organizing Committee. The write path is instead proven by the
   route suite against real SQL.

---

## 5. Open item that needs a human decision

The 26 invitations are **not nominative**: each one is addressed to a
(grade, subject) seat, with `class_id = null` and no teacher email. Oak
International School has exactly one teacher account, `LOGBO Joel`, with two
`teaching_assignments` rows on `Mathematics` and **`class_id = null`** — so there
is no reliable basis to derive which teacher owns which of the 26 seats.

Deliberate choice: **no arbitrary linking was performed.** Binding all 26 seats
to the single teacher, or guessing class ownership, would have written false
attribution into the record. The portal therefore asks an unnamed seat's holder
to type their name once, and tells them plainly that no email is on file and to
ask the Committee to link their name if it matters.

To nominate seats, the organizer uses the protected registry at
`/admin/competitions/areas-of-concentration/links`, which binds a seat to a
teacher without touching the other 25.

---

## 6. Reproduce

```bash
node scripts/test-areas-of-concentration.mjs                    # 660 checks
node scripts/test-areas-of-concentration-migration.mjs          #  25 checks
node scripts/test-areas-of-concentration-submit-route.mjs       #  12 checks
node scripts/run-tests.mjs                                      # 244 suites
```
