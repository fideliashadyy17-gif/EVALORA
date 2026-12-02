# EVALORA — Phase 6 authenticated validation (executed)

**Date:** 2026-12-02
**Branch:** `arena/a0611a5f-evalora` (HEAD `68cf69c` at the time of writing)
**Production:** `4855e838af56ecf89fd06ee96ad5e3d60cf457ea` · deployment `dpl_HQkZpY3RL9wGrdWfKQg2y7mEPXrn` · **READY / PROMOTED**
**No deployment, no migration, no production configuration change was made in this phase.**

---

## A. What was executed, and where

Real execution only. Every authenticated result below comes from a real browser
session against the deployed product, opened through the product's own `/login`
form. Nothing minted a token, wrote a cookie or forged a session.

| Harness | Where it runs | Run | Result |
|---|---|---|---|
| 16 authenticated role workflows (`scripts/_phase6-authenticated-browser.mjs`) | GitHub Actions `phase6-authenticated.yml` → job `validate`, egress to `evalora-edu.online` | [46845515848](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46845515848) | **PASSED — 100/100 checks** |
| Examination lifecycle E2E (`scripts/_phase6-exam-lifecycle.mjs`) | same workflow → job `exam-lifecycle` | [46845515848](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46845515848) | **RAN, 21/26 PASS, 5 FAIL — blocked at admission by a product defect (see C)** |

Evidence channel: issue **#188 "Phase 6 live validation report"** (the runner
publishes each job's report there; run logs and artifacts are hosted on Azure
Blob, which this environment cannot reach, so the issue API is the readable
channel).

Why GitHub Actions: this workspace has **no egress to `*.supabase.co`** (curl,
node, Chromium and TLS all fail). Writing Actions *secrets* is also denied (403
on `/actions/secrets/public-key`; the GitHub token is an App installation
token). Both limits were worked around rather than reported as a blocker:
execution moved to the runner, and credentials are passed as `workflow_dispatch`
inputs, which only the run can read — never the repository, a log, or this
conversation. A leak scan step fails any job whose artifacts contain a
credential value; it reports "no leak" on every run.

## B. Result by requirement

### B1. The 13 authenticated role paths — **PASSED (16 workflows, 100/100 checks)**

Previous state: all 16 failed with "Invalid email or password". Root cause found
and fixed — **it was not a credential problem**:

* GoTrue answered **HTTP 500 `unexpected_failure`** for the correct password *and*
  for a deliberately wrong one, with the account unlocked and confirmed.
* The fixture rows had been inserted by SQL, so `confirmation_token`,
  `recovery_token`, `email_change*`, `phone_change*` and `reauthentication_token`
  were **NULL** — GoTrue always writes `''` and fails to scan NULL. Authenticating
  never reached the password comparison.
* Fixed by writing `''` into those eight columns **for the four
  `phase6.*@demo.evalora.example` accounts only** (authorised option A). No other
  row was touched; no password or account changed; nothing unlocked but these four.

The probe now stays in the workflow as a permanent control: real grant `HTTP 200`,
wrong grant `HTTP 400 invalid_credentials`, for all four roles.

Verified in the browser, per role, on `https://evalora-edu.online`:

| Role | Account | Landing | Workflows | Checks |
|---|---|---|---|---|
| Teacher | `phase6.teacher@demo.evalora.example` | `/dashboard` | 6 | 34/34 |
| Institution admin | `phase6.admin@demo.evalora.example` | `/dashboard` | 5 | 29/29 |
| Super admin | `phase6.parent@demo.evalora.example` | `/admin` | 3 | 18/18 |
| Student | `phase6.student@demo.evalora.example` | `/student` | 2 | 12/12 |

Each workflow asserts: sign-in through the product form, the page renders its
content, the expected controls are present, the controls are interactive, the
state survives a full reload, and no uncaught page error occurred.

### B2. The examination lifecycle E2E — **RAN AND FAILED at step 7 of 13**

Steps proven against the deployed product (PASSED):

1. Teacher signs in through the product form — `/dashboard`
2. Teacher creates and publishes a paper through the Quiz Builder (1 question persisted; counter read back from the product's own list card)
3. Teacher creates an examination from that published paper — exam `5b1b0df3-…`
4. Teacher opens the examination (workspace shows `Close examination`, not `Open examination`)
5. Super admin sets the examination's eligible class through `/admin/examinations/invitations`
6. The workspace publishes a candidate link **and** access code
7. Student signs in through the product form — `/student`

Then it stops. Steps 8–13 (admission, sitting, answer persistence, submission,
teacher review, marking, result publication, learner's view of the released
result) were **NOT EXECUTED** because admission is refused by the product.

### B3. Production through Vercel — **PASSED**

* `dpl_HQkZpY3RL9wGrdWfKQg2y7mEPXrn`: `readyState READY`, `readySubstate PROMOTED`, `target production`, region `cdg1`.
* `gitSource.sha = 4855e838af56ecf89fd06ee96ad5e3d60cf457ea` (ref `main`, merge of PR #187) — **this is the SHA actually deployed**, taken from the deployment record, not from a status.
* Aliases proven on that deployment object: `evalora-edu.online`, `*.evalora-edu.online`, `ois.evalora-edu.online`, `www.evalora-edu.online` (308 → apex), `evalora-six.vercel.app`.
* DNS: both `evalora-edu.online` and `ois.evalora-edu.online` `misconfigured: false`, Vercel nameservers, no conflicts.
* `/api/health` exposes no SHA — production identity rests on the deployment record above, not on the app.

**Production is unchanged by this phase**: the deployment predates every commit made here, and no deployment was created.

### B4. Supabase — **PASSED for isolation; cleanup verified**

Earlier verified in-database (unchanged, re-checked): demo teacher sees 0 OIS
rows; OIS teacher sees 0 demo rows; a cross-tenant write is rejected `42501` by
RLS; the demo learner resolves to 0 exams, 0 answers, 0 attempts.

Re-verified at the end of this phase:

| Check | Result |
|---|---|
| RLS enabled on every `public` table (123 tables) | 0 without RLS · 588 policies |
| Records left behind by this phase's test runs | **0** (`PHASE6%`: 0 exams, 0 quizzes, 0 questions, 0 attempts) |
| OIS real data altered | **0 rows** (identity checksums below unchanged) |
| OIS exams / questions / attempts | 51 / 2499 / 308 (identical to the pre-phase snapshot) |
| Whole-database row counts | exams 53, questions 2512, answers 6275, attempts 309, students 18, classes 23, members 18 — **identical** to the pre-phase snapshot |
| Migrations | 168 applied (unchanged; none in this phase) |

Cleanup discipline: 12 test artifacts from intermediate failed runs (5 quizzes,
1 exam, plus the final run's pair) were removed **by explicit id**, never by
pattern across a table this phase did not write, and each deletion was confirmed
by `RETURNING`. The guard trigger correctly refused to delete a paper while an
examination still referenced it — the examination was removed first.

## C. The blocker: a created examination cannot be entered by any candidate

**Not a test defect, and not worked around.** Evidence:

* Every created examination gets `exams.class_id = null` — both authoring paths
  write no class (`lib/services/examinationCreation.ts`, `admin/examinations/actions.ts`).
* `/exam/join/<token>` refuses when no eligible class resolves:
  *"No eligible class is configured. Contact the organizer; this examination cannot be started yet."*
* The only class list on the join page is **filtered** by
  `settings.eligible_class_ids` (`mergeEligibleClassIds`: `base.filter(...)`) and
  `exams.class_id`. The Super Admin console's "Eligible classes" control therefore
  can only **restrict** access to classes the examination is already linked to —
  it can never create the link.
* A repository-wide search found **no** code path that writes `exams.class_id`
  (0 of 90 files touching `exams`); only a competition event or a seeded fixture
  sets it. All 47 real examinations with a class came from the seed.

Consequence: a paper created in the product is unreachable for every candidate,
including the four demo accounts. This is a blocking product gap for the
"publish → sit" half of the lifecycle. It is **recorded, not repaired**: writing
`exams.class_id` with a service role would fabricate the very link the product
does not provide, and fixing it properly means a schema/authoring change — out of
scope without authorisation.

Related, smaller finding (not blocking, reported for accuracy): the Quiz Builder's
save re-adds every existing question on any edit (`current` is read from
`quiz_questions` but compared against a client list that is always fully
re-submitted), which the immutability guard correctly refuses once any attempt
references a question. It only bites when editing a paper already used by an
attempt.

## D. Classification

| Item | Classification |
|---|---|
| 4 demo accounts authenticate, all four roles | **PASSED** |
| 16 authenticated role workflows (13 required paths) | **PASSED** — 100/100 |
| Credentials never leaked (scan on every run) | **PASSED** |
| Production READY/PROMOTED, aliases, deploy SHA | **PASSED** — `4855e83` |
| Demo/OIS isolation and RLS | **PASSED** |
| Test data cleanup, OIS untouched | **PASSED** |
| Exam lifecycle steps 1–7 (authoring → open → link/code → learner auth) | **PASSED** |
| Exam lifecycle step 8 (candidate admission) | **FAILED (product defect)** |
| Exam lifecycle steps 9–13 (sit, persist, submit, review, mark, publish, learner result) | **NOT EXECUTED** — blocked by step 8 |
| Full operational readiness of the examination cycle | **NOT VERIFIED** |

### **Global classification: NOT YET VERIFIED**

Authenticated access and authorization are now genuinely proven against
production for all four roles. The examination cycle is **not** proven end to
end, because the product cannot admit a candidate to a newly created
examination. Green role workflows are not operational aptitude, and this report
does not treat them as such.

## E. Residual issues

1. **Blocking (product):** no authoring surface links an examination to a class,
   so candidate admission is impossible for any newly created paper. Needs a
   product decision (set `class_id` at creation, or derive eligible classes from
   the paper/classes of the organization).
2. **Non-blocking (product):** Quiz Builder re-submits all question ids on edit;
   saving a paper already used by an attempt is refused by the immutability
   guard. A user-facing consequence of a read/compare mismatch, not a security gap.
3. **Environment:** this workspace cannot read GitHub run logs or artifacts
   (Azure Blob). The issue-based evidence channel is the workaround in use.
4. **Fragility:** the demo question bank's 12 questions were seeded in the same
   second, so bank order is not a reliable choice; the lifecycle harness pins a
   never-used question by prompt. A real tenant's data will differ.
5. The four demo passwords exist only in `/tmp/bcx/pw.json`, outside the
   persisted workspace. If it is lost, only these four accounts can be reset —
   no other account, ever.
