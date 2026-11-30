# Migration readiness — `20261129120000_new_interactive_question_types.sql`

**Status: PREPARED — not applied anywhere by this work. Production has NOT been authorized
to run it. This document is a safe-release preparation, not an approval.**
Review date: 2026-11-30. Author: agent working `arena/50c3d734-evalora` (PR #164, draft).
Every production fact below was gathered **read-only** on 2026-11-30 from project
`NQXQISJTBFSRATGZTMCH` ("EVALORA", eu-west-3, Postgres 17.11, ACTIVE_HEALTHY) — unless a line
says otherwise it must be re-verified at release time; none of these checks may be skipped
because this document exists.

## 1. What the migration does (the whole thing)

`supabase/migrations/20261129120000_new_interactive_question_types.sql` contains three statements:

1. `set lock_timeout = '5s'` — session-scoped; if the `ACCESS EXCLUSIVE` lock on
   `public.questions` cannot be taken within 5 s (e.g. a long candidate-write transaction),
   the migration **aborts instead of queuing** and blocking all reads/writes on the table.
2. `alter table public.questions drop constraint if exists questions_type_check`
3. `alter table public.questions add constraint questions_type_check check (type in (…16 types…))`
   — the original 11 plus `drag_and_drop`, `image_labeling`, `hotspot`, `table_completion`,
   `graph_based`, `document_based`.

It is additive only: no data is rewritten, no column/table/policy/grant/trigger/function is
touched, and no existing type becomes invalid. It is **required before the six new interactive
question types can be authored in production** — the current check would reject them with
SQLSTATE 23514 on insert.

Validated on the disposable isolated branch `verification-20261129` (`rvweihweqnmwxzdhfmhq`) on
2026-11-29: statements parsed (pglast/libpg_query), applied via `create_migration` (auto-rollback
on failure), post-apply definition listed all 16 types, synthetic `drag_and_drop` row inserted,
bogus type rejected 23514, legacy `single_choice` accepted, all synthetic rows deleted afterwards.
The branch itself is a stale, schema-only snapshot (its ledger ends at `20261106110934`) and is
NOT prod-equivalent — its success proves the SQL is correct, not that production is ready.

## 2. Measured production baseline (read-only, 2026-11-30)

| Check | Result |
|---|---|
| `questions` row count | 2,512 |
| `questions` size | heap 4,384 kB, total 5,584 kB (tiny — constraint swap is fast) |
| `questions_type_check` definition (verbatim) | `CHECK ((type = ANY (ARRAY['single_choice','multiple_select','true_false','short_answer','numeric','ordering','matching','poll','open_ended','slide','assess_parts'])))` — **11 types** |
| Type distribution | single_choice 1738 · assess_parts 294 · open_ended 254 · numeric 101 · true_false 59 · short_answer 42 · matching 16 · ordering 6 · multiple_select 2 · poll 0 · slide 0 |
| New-type rows present | **impossible** — constraint forbids them; distribution confirms none |
| SQL functions hardcoding a type list (`prosrc ILIKE '%single_choice%'`) | none — no hidden coupling to extend |
| Guard triggers on `guard_assessment_source_mutation()` | **ALL FOUR PRESENT** on `quizzes`, `quiz_questions`, `questions`, `question_options` |
| Untracked-prod-DDL objects (`org_has_feature`, `org_entitlement_limits`, `entitled_org_ids`, `founder_readable_org_ids`) | **PRESENT** (matches `20261125215000_untracked_production_ddl.sql` intent) |
| `attendance_records`, `attendance_sessions`, `attendance_totals` | **PRESENT** — attendance family is live in production |
| `assessment_deadlines` (i.e. `20261129092000`) | **ABSENT** — not applied |
| `quiz_questions.section` (i.e. `20261129093000`) | **ABSENT** (`position` only) — not applied |
| `save_paper_txn()` (i.e. `20261129095000`) | **ABSENT** — not applied |
| `list_migrations` ledger tail | ends at `20261128220000_close_grandfathered_marking_scope`; the whole `2026112909xx` family and the attendance migrations are **not recorded**, even though attendance is live — the ledger is NOT a reliable record of prod schema |

**Consequences that shape the release:**

- Production runs a schema the repo cannot reproduce: early Oak files live in the ledger under
  timestamps that do not match repo filenames, untracked DDL existed until it was recorded, and
  applied-but-unrecorded DDL (attendance, triggers) sits next to recorded-but-certainly-not-applied
  files. A blind `supabase db push` would replay Oak seed migrations that fail by design outside the
  Oak tenant (structural, pre-existing — see `docs/EVALORA_TAKEOVER_2026-11-29.md`, findings 2–3).
- Release verification must therefore be done by **inspection of the live database** (as in §2), not
  by comparing filenames to the ledger.

## 3. Migration order

**Dependencies of `20261129120000`:** only `public.questions` with the current
`questions_type_check` — nothing else in the repo chain. It can technically be applied at any
point after today. The *recommended* order for a single, verifiable release window is:

1. **Owner authorization + maintenance window** (no live examination/Oak event in progress;
   question-bank writes quiet). Confirm explicitly; do not start on assumption.
2. **Backup first** (§5). Without a verified backup, stop here.
3. **Reconcile the pending `20261129xx` family** (each construct in these files is idempotent —
   `create or replace`, `add column if not exists`, `drop … if exists` + `create` — so re-application
   is safe):
   - `20261125215000_untracked_production_ddl.sql` — objects already exist in prod; apply as idempotent
     re-assertion of the repo copy, after reading the file to confirm it only re-creates what §2 shows
     as present. Confirm zero behavioral delta.
   - `20261129093000_quiz_questions_section.sql` — adds `quiz_questions.section` + backfills from
     `questions.config->>'paper_section'` (verify backfill count before/after; it touches association
     rows, never attempts/answers/scores).
   - `20261129094000_fix_protect_demo_organization_delete.sql` — `protect_demo_organization()` now
     raises `P0001` instead of returning NULL on demo-org delete.
   - `20261129095000_save_paper_txn.sql` — atomic paper-save RPC (identity check, permission re-check
     via `access_has_permission` for `quizzes.create|quizzes.edit`).
   - `20261129096000_create_assessment_source_guard_triggers.sql` — the four triggers **already exist
     in production**; re-apply is drop-if-exists + create (same semantics) or skip deliberately.
   - `20261129092000_assessment_deadlines.sql` — NOT in the takeover's pending list but NOT in
     production either; **owner must decide** whether it ships in this release window or stays parked.
     Do not decide it inside the release.
   - `20261129090000` / `20261129091000` (attendance) — already live in prod, missing from the ledger;
     ledger repair (`supabase migration repair --status applied …`) only with explicit owner sign-off;
     never as a side effect of applying this migration.
4. **`20261129120000_new_interactive_question_types.sql` — apply LAST**, so the release ends on the
   one migration this document covers and post-release verification is unambiguous.
5. **Deploy the application** (migration first, build second — the established order; building against
   an unmigrated prod only yields 23514 errors when new types are authored, nothing else breaks).
6. **Read-back verification + monitoring** (§6, §7).

## 4. Production schema compatibility of this migration

- **Existing rows stay valid.** The old check accepts 11 types, all of which remain valid in the new
  check. PG revalidates the table on `add constraint` — 2,512 small rows, negligible time; lock scope
  is the `questions` table only.
- **New types unlock automatically.** From the moment the constraint lands, rows with
  `drag_and_drop`, `image_labeling`, `hotspot`, `table_completion`, `graph_based`, `document_based`
  become writable. The authoring UI (already in this branch) is the only writer of such rows; it is
  unreachable in production until the branch deploys.
- **Atomicity.** Applied through `create_migration` (or an equivalent single-transaction path), all
  three statements commit together or not at all. A failure mid-apply — including the `lock_timeout`
  abort — leaves production byte-identical to today. `set lock_timeout` is session-scoped and vanishes
  with the session.
- **No dependent objects.** No function body references the type list (§2); CHECK constraints carry no
  dependents; no view/index/policy/trigger references the constraint itself.
- **RLS/permissions untouched.** Insert paths keep their existing policies (org + teacher/authored-question
  guards as already shipped); the constraint is orthogonal.
- **Performance.** The 5.6 MB table takes an `ACCESS EXCLUSIVE` lock for catalog-only work; expect
  sub-second hold time. The `lock_timeout = '5s'` converts pathological contention into a clean,
  reportable failure instead of an outage.
- **Idempotency.** The file drops with `if exists` and adds unconditionally — safe to re-run in the
  sense that a second run is a no-op semantically (same 16-type list). Do not use re-application as a
  "fix"; diagnose instead.
- **App compatibility pre-migration.** The branch code must not be exercised for new-type authoring
  against production before the migration lands (the insert would 23514). Everything else in the build
  is indifferent to the constraint.

## 5. Backup — required before any apply

Mandatory, in this order:

1. **Logical backup** of the production database: full `pg_dump` (custom format, schema + data;
   at minimum the full `public` schema + `auth` references needed to restore) taken **immediately
   before** the apply, stored outside the sandbox (owner-controlled storage, encrypted), filename
   recorded with timestamp and the apply window. *This document does not run the dump — the release
   operator does, with production credentials that are never pasted into the repo, this file, or chat.*
2. **Platform backup**: confirm Supabase PITR/last automated backup exists and note its timestamp;
   PITR is the recovery backstop if the logical dump is insufficient (e.g. roles/grants drift).
3. **Verification**: row counts for `questions`, `question_options`, `attempts`, `answers`
   pre-apply (read-only) — record them; re-check after apply that they are unchanged.
4. **Restore drill** on a scratch project/branch (or documented confidence in the dump) before the
   window opens. A backup that has never been restored is a hypothesis, not a backup.

If any of the four cannot be produced, **do not apply to production.**

## 6. Safe release procedure (for the authorized operator)

1. Owner authorization recorded; maintenance window; branch deploys frozen or queued behind it.
2. Complete §5 backup steps; record artifacts in the release log.
3. Read-only re-verification (must all pass, else stop):
   - constraint still shows the 11-type definition;
   - `select count(*) from public.questions` matches the recorded baseline (≈2,512);
   - `pg_stat_activity` shows no idle-in-transaction stragglers holding locks; `questions` unblocked;
   - §2's open questions for this release (e.g. `20261129092000` disposition) are reconciled and
     recorded.
4. Apply `20261129120000_new_interactive_question_types.sql` via the normal migration path
   (`create_migration`, single call = single transaction; it rolls back on failure). **Never** via
   `db push` of the whole repo folder, **never** via the SQL editor ad hoc without a recorded plan.
5. Read-back verification (read-only):
   - `pg_get_constraintdef(oid)` for `questions_type_check` lists all 16 types;
   - row counts unchanged (questions/options/attempts/answers);
   - no failed statements in the apply log; triggers from §2 still present.
6. Deploy the app build for this branch (normal pipeline; production target requires the existing
   release-gate conditions to be satisfied — see PR #164, kept in draft until they are).
7. Smoke test after deploy, on a **fixture/sandbox organization — never on a live Oak paper**:
   author one question of each new type (or reuse the seeded fixtures), save, reload, reopen, save
   again, delete the fixtures. Confirm the audit trail rows landed.
8. Monitor for 24 h: 23514 bursts on `questions` inserts, 5xx rate on save actions, and any
   `[audit]` error lines (must be absent; post-save audit is now non-fatal by construction).

## 7. Rollback / recovery

**Decision tree:**

| Situation | Correct response |
|---|---|
| Apply failed mid-transaction (create_migration) | Nothing to undo — transaction rolled back; production is unchanged. Fix the cause (usually lock_timeout contention), reschedule. |
| Applied, but app broken / release aborted, **zero new-type rows exist** | Re-add the original constraint (SQL below). Safe at this point: every row is valid under the old definition. |
| Applied, and **new-type rows exist** | Do NOT re-add the old constraint (it would fail validation on those rows). Forward-fix: repair the app, or delete/convert the new-type questions first, then revisit. Deleting authored questions is destructive — owner decision. |
| Catastrophic corruption (any cause) | Restore from the §5 backup (logical dump or PITR). This is why §5 is non-negotiable. |
| App rolled back to pre-branch build | Fine without touching the constraint — old code never reads `questions_type_check`. The migration is not coupled to the app version. |

**Rollback SQL (gate on zero new-type rows first):**

```sql
-- Gate query — MUST return 0 before running the rollback:
select count(*) from public.questions
where type in ('drag_and_drop','image_labeling','hotspot','table_completion','graph_based','document_based');

-- Rollback (only if gate = 0), single transaction:
begin;
set lock_timeout = '5s';
alter table public.questions drop constraint if exists questions_type_check;
alter table public.questions add constraint questions_type_check
  check (type in ('single_choice','multiple_select','true_false','short_answer',
                  'numeric','ordering','matching','poll','open_ended','slide','assess_parts'));
commit;
```

**Recovery implications to state out loud before authorizing:**

- There is no point-of-no-return for the schema change itself; the real cost of rollback after
  authors start using new types is their authored questions (data), which backup restores.
- Attempts, answers, scores and results are never touched by this migration or its rollback;
  if any recovery path ever needs them, that is a different, larger incident with PITR.
- The `55000` attempt-lock triggers (already live in prod) are orthogonal and must not be dropped
  as part of any rollback of this migration.

## 8. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Lock contention during `add constraint` (exam in progress) | `lock_timeout = '5s'` aborts cleanly; schedule outside exam windows; check `pg_stat_activity` before apply |
| Ledger/repo drift resurfaces at the next `db push` | Never `db push` this repo to prod; apply files individually through the gated path; repair ledger only with owner sign-off |
| App deployed before migration → 23514 on new-type authoring | Migration first, deploy second (§3 order) |
| Rollback attempted after new-type rows exist | §7 gate query; forward-fix preferred; backup restore as backstop |
| Backup assumed but absent at apply time | §5 is a hard gate; release log records artifacts |
| Oak seed files fail on prod | Structural; excluded from the pending set; Oak migrations never re-applied |
| Constraint definition drifts from this document by release time | §2 facts must be re-verified read-only at step 6.3 of the release procedure — this doc is a snapshot, not a pass |
| "Applied because the file was in the repo" | This document exists to prevent exactly that; release authorization is a separate, explicit step |

## 9. Explicit non-goals / status

- **Not applied to any environment by this document.** Not applied to the isolated branch by this
  document either (that happened earlier, separately, for validation only).
- **Not authorized for production.** Release gate for PR #164 remains FAILED. Production deploys
  and production migrations both await explicit owner authorization, a verified backup, and the
  release procedure above.
- **No secrets** appear in this document; the `pg_dump` runbook deliberately omits credentials.
- Isolated-branch validation evidence and the feature work these six types unlock: see
  `docs/EXECUTION_TRACKER.md` (2026-11-30 entries) and `docs/PREMIUM_QUESTION_AUTHORING_2026-11-29.md`.
