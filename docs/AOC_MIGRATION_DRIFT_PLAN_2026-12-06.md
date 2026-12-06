# Areas of Concentration — production drift: finding and safe plan

**Date:** 2026-12-06
**Project:** `nqxqisjtbfsratgztmch` (eu-west-3, PostgreSQL 17.11)
**Migrations in question:** `20261202120000`, `20261202130000`, `20261203090000`, `20261203091000`
**Status of this document:** analysis + plan. **Nothing in production was changed to produce it.**

---

## 1. Finding — corrected

An earlier note in this investigation said the AoC schema was absent from production. **That was wrong, and the correction matters**, because it changes the fix from "apply a migration" to "reconcile a bookkeeping row".

The AoC schema **is fully applied and in use** in production. It is the *migration ledger* that is missing the four versions.

### 1.1 The schema is present, with real data

Read-only query against the live database:

| Object | Expected from migration | Observed |
|---|---|---|
| `competition_submission_rounds` | `20261202120000` | present, RLS on, 2 policies, **1 row** |
| `competition_submission_invites` | `20261202120000` | present, RLS on, 1 policy, **26 rows** |
| `competition_submissions` | `20261202120000` | present, RLS on, 3 policies, **12 rows** |
| `competition_submission_topics` | `20261202120000` | present, RLS on, 1 policy, **40 rows** |
| `competition_submission_revisions` | `20261202120000` | present, RLS on, 2 policies, **27 rows** |
| `competition_submissions.teacher_user_id` nullable | `20261202130000` | `is_nullable = YES` |
| `competition_submissions_attribution_check` re-created | `20261202130000` | present |
| `competition_submission_rounds.round_key` | `20261203090000` | column present |
| `aoc_round_key_default()` | `20261203090000` | function present (1 in `pg_proc`) |
| `competition_submission_rounds_settings_check` | `20261203090000` | present |
| `plans.modules` AoC flags | `20261203091000` | `free=false, premium=false, institution=true` |

Row counts above are live user data (12 teacher submissions, 40 topics, 27 revisions). They must be preserved.

### 1.2 The ledger is missing the versions

`supabase_migrations.schema_migrations` filtered to `20261202*` / `20261203*` returns exactly one row:

```
20261203094354
```

None of `20261202120000`, `20261202130000`, `20261203090000`, `20261203091000` is recorded. `20261203094354` is a *later, unrelated* migration that sorts after the AoC set, which is why the ledger "looks" like it simply stops before AoC.

**Diagnosis: the AoC set was applied out-of-band** — executed against the database (SQL editor or dashboard) without being written to `schema_migrations`.

### 1.3 Why that is dangerous even though the schema is right

1. A future `supabase db push` compares the ledger to the migration directory and will try to **re-run all four**. If any statement is not re-runnable, it fails mid-transaction, or worse, drops and re-adds constraints while user rows are being written.
2. A `supabase db reset` / branch preview built from the ledger produces a database **without** AoC, so preview environments silently disagree with production.
3. The `20261203094354` migration was authored *after* the AoC set with a ledger present; anyone reading the ledger concludes AoC is unmerged code, and may "fix" it by rolling back code that production actually needs.

---

## 2. Re-runnability audit

Every statement in the four files was checked for guard clauses:

| Migration | Guarded? | Detail |
|---|---|---|
| `20261202120000` | **yes** | `create table if not exists` ×5, `create index if not exists` ×5, `create or replace function`, every trigger preceded by `drop trigger if exists`, every policy preceded by `drop policy if exists` |
| `20261202130000` | **yes** | `drop constraint if exists` before each `add constraint`; `add column if not exists` style alterations; `create index if not exists` |
| `20261203090000` | **yes** | `create or replace function`, `drop trigger if exists` before `create trigger`, `drop constraint if exists` before each re-added check, `alter table … if not exists` guards |
| `20261203091000` | **yes** | three `update … where slug = …`, idempotent by construction (assigns a literal) |

No bare `create table`, `create policy`, `create trigger`, `add column` or `add constraint` exists outside a guard. A re-run would therefore not lose the 12 submissions, 40 topics or 27 revisions — the tables are never dropped.

So a re-run is *survivable*, but it is still the wrong move: it rewrites hot constraints and triggers on tables that are serving live data, for no benefit.

---

## 3. The plan

Principle: **make the ledger describe reality.** Not the other way round. Do not re-run DDL, do not touch rows, do not reset.

### Step 0 — snapshot before anything (required)

```bash
# record the pre-state so the repair is auditable and reversible
psql "$PROD_URL" -c "copy (select version, name from supabase_migrations.schema_migrations order by version) to stdout with csv header" > ledger-before.csv
psql "$PROD_URL" -c "select count(*) from public.competition_submissions" > submissions-before.txt
```

Expected: `submissions-before.txt` = `12`.

### Step 1 — register the four versions (the only write)

Each row asserts "this migration is applied". Nothing branches on these rows at runtime, so the insert cannot change application behaviour.

```sql
-- begin;  …run inside a transaction, verify, then commit
insert into supabase_migrations.schema_migrations (version, name, statements)
values
  ('20261202120000', 'areas_of_concentration', null),
  ('20261202130000', 'aoc_token_access',        null),
  ('20261203090000', 'aoc_org_management',      null),
  ('20261203091000', 'aoc_management_plan_module', null)
on conflict (version) do nothing;
```

`version` is the primary key (`text`, `NOT NULL`); `on conflict do nothing` makes the repair itself idempotent. `statements` may stay null — it is nullable, and the migration files remain the record of what ran.

Ordering note: insert in ascending version order. The four are independent of `20261203094354`, but ascending keeps `supabase migration list` output sane.

### Step 2 — verify (in the same transaction, before commit)

```sql
-- all four present
select count(*) from supabase_migrations.schema_migrations
 where version in ('20261202120000','20261202130000','20261203090000','20261203091000');
-- must be 4

-- nothing was lost
select (select count(*) from public.competition_submissions) as submissions,
       (select count(*) from public.competition_submission_topics) as topics,
       (select count(*) from public.competition_submission_revisions) as revisions;
-- must be 12 / 40 / 27

-- policies intact
select count(*) from pg_policies
 where tablename like 'competition_submission%';
-- must be 9  (rounds 2 + invites 1 + submissions 3 + topics 1 + revisions 2)
```

If any number moved, `rollback;` — the only change would have been four ledger rows.

### Step 3 — confirm the drift is closed

```bash
supabase migration list --project-ref nqxqisjtbfsratgztmch
```

Local and remote columns must now align through `20261203094354`. No "pending" AoC rows.

### Step 4 — RLS

**No RLS change is required.** RLS is already enabled on all five tables and all nine policies exist and match the migrations (`csr_select`, `csr_write`, `csi_manage`, `csub_select`, `csub_insert`, `csub_update`, `cst_all`, `csrev_select`, `csrev_insert`). Inventory isolation is enforced by `organization_id` predicates in those policies, unchanged by this repair. Do **not** enable `force row level security` as part of this work: that would apply RLS to the table owner and is a behaviour change unrelated to the drift.

### Step 5 — deployment ordering

The database already carries everything `8953a38` needs. That removes the schema blocker from the deployment: the remaining blocker is Vercel authorization only (see the acceptance matrix). Deploy order, once authorized:

1. Step 1–3 above (ledger repair) — or immediately after, since the app does not depend on the ledger.
2. Deploy the PR #215 build.
3. Smoke-test one AoC surface (rounds list) and one exam save.

Never deploy a build that *expects* AoC objects after a database reset without Step 1 having been applied to the target.

### Rollback

The repair is four ledger rows:

```sql
delete from supabase_migrations.schema_migrations
 where version in ('20261202120000','20261202130000','20261203090000','20261203091000');
```

That restores the exact prior state — the schema is untouched either way. There is no schema rollback to write, which is precisely why this is the safe fix.

---

## 4. What must not be done

- **Do not** run `supabase db reset` on production. It would destroy 12 submissions, 40 topics, 27 revisions and every exam attempt.
- **Do not** run `supabase db push` before Step 1. It re-runs DDL over live data for no benefit.
- **Do not** "roll back" the AoC code assuming an absent schema. The schema is present; rolling back code would remove a working feature.
- **Do not** edit the four migration files to match a guess about production. They already match.
- **Do not** apply any of this without the transaction in Step 1 and the counts in Step 2.

## 5. Open item

Step 1 needs write access to `supabase_migrations`. All work so far has been read-only by design. The ledger repair is a one-row-per-migration insert with a verified rollback and no data effect; it should be executed by the account owner (or with explicit approval) rather than silently.

**Current status: BLOCKED ON APPROVAL — analysis complete, plan ready, nothing applied.**
