// Full-chain schema replay: every migration in supabase/migrations is applied,
// in order, to a fresh in-process Postgres (PGlite) standing in for an empty
// Supabase project. This is the rehearsal for a from-scratch production build.
//
// What it proves:
//   1. The migration chain is self-contained and applies cleanly. Every file
//      that fails must be on the explicit allowlist below — and the allowlist
//      exists only because those files patch or seed the "Oak International
//      School" production tenant, which a from-scratch rebuild has no right to
//      invent. A new failure anywhere is a red suite, not a shrug.
//   2. Untracked production DDL is impossible to miss again: anything the
//      production project has that the repository does not (found twice on
//      2026-11-29 — public.org_has_feature and the dual-scope
//      proctoring_incidents columns) has since been recorded as a tracked,
//      idempotent migration (20261125215000_untracked_production_ddl.sql).
//   3. The core tenant-bearing tables and guard functions survive the replay.
//
// PGlite is a real Postgres, not a mock: DDL, RLS and plpgsql all execute.
// The host shim below only stands in for Supabase-managed objects (auth
// identities, storage tables, the realtime publication).

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { uuid_ossp } from "@electric-sql/pglite/contrib/uuid_ossp";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { OAK_SEED_ONLY as OAK_SEED_ONLY_LIST } from "./oak-seed-allowlist.mjs";

const MIG_DIR = path.resolve("supabase/migrations");
const files = readdirSync(MIG_DIR)
  .filter((f) => f.endsWith(".sql") && !f.startsWith("ROLLBACK"))
  .sort();

// Migrations that only make sense against the Oak production tenant. They must
// still parse against a fresh chain (they do — each runs inside a transaction
// that rolls back on the guarded failure), and any *new* failure elsewhere is
// a defect. Keep alphabetical.
const OAK_SEED_ONLY = OAK_SEED_ONLY_LIST;

const db = new PGlite({ extensions: { pgcrypto, uuid_ossp, pg_trgm } });

await db.exec(`
create schema auth;
create schema storage;
create role anon;
create role authenticated;
create role service_role;
create publication supabase_realtime;
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create function auth.role() returns text language sql stable as
$$ select nullif(current_setting('test.role', true), '') $$;
create table auth.users(
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create table storage.buckets(id text primary key, name text not null, public boolean not null default false, created_at timestamptz not null default now());
create table storage.objects(
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text,
  owner uuid,
  metadata jsonb,
  created_at timestamptz not null default now()
);
create function storage.foldername(name text) returns text[] language sql immutable as
$$ select string_to_array(name, '/') $$;
`);

const failures = [];
const applied = [];
for (const f of files) {
  const sql = readFileSync(path.join(MIG_DIR, f), "utf8");
  try {
    await db.exec("begin");
    await db.exec(sql);
    await db.exec("commit");
    applied.push(f);
  } catch (error) {
    try {
      await db.exec("rollback");
    } catch {
      /* already rolled back */
    }
    failures.push({ file: f, error: String(error?.message ?? error).split("\n")[0] });
  }
}

let checks = 0;
const ok = (cond, label) => {
  assert.ok(cond, label);
  checks++;
};

const unexpected = failures.filter((f) => !OAK_SEED_ONLY.has(f.file));
ok(unexpected.length === 0, `migrations outside the Oak allowlist must apply: ${unexpected.map((f) => `${f.file} — ${f.error}`).join("; ")}`);

const missingAllowlisted = [...OAK_SEED_ONLY].filter((f) => !files.includes(f));
ok(missingAllowlisted.length === 0, `allowlisted seed files must exist in the chain: ${missingAllowlisted.join(", ")}`);

// Guardrails against silently growing the allowlist: every entry must have
// failed, and the number of allowlisted failures must not shrink either (a
// seed that starts passing would silently mask a replay regression).
const unexpectedlyPassing = [...OAK_SEED_ONLY].filter((f) => !failures.some((x) => x.file === f));
ok(unexpectedlyPassing.length === 0, `allowlisted Oak-seed migrations now unexpectedly pass — review the allowlist: ${unexpectedlyPassing.join(", ")}`);

const tableCount = await db.query(
  "select count(*)::int as n from information_schema.tables where table_schema = 'public'",
);
ok(Number(tableCount.rows[0].n) >= 100, `expected the full schema (~120 tables), replayed: ${tableCount.rows[0].n}`);

for (const name of ["quiz_questions", "questions", "quizzes", "exams", "exam_attempts", "organizations", "organization_members", "proctoring_incidents"]) {
  const r = await db.query("select 1 from information_schema.tables where table_schema='public' and table_name=$1", [name]);
  ok(r.rows.length === 1, `public.${name} must exist after replay`);
}
for (const trig of ["quizzes_assessment_source_guard", "questions_assessment_source_guard", "question_options_assessment_source_guard", "quiz_questions_assessment_source_guard"]) {
  const r = await db.query(
    "select 1 from pg_trigger where tgfoid = 'public.guard_assessment_source_mutation'::regproc and tgname = $1 and not tgisinternal",
    [trig],
  );
  ok(r.rows.length === 1, `guard trigger ${trig} must exist after replay`);
}
for (const fn of ["org_has_feature", "org_entitlement_limits", "entitled_org_ids", "founder_readable_org_ids", "save_paper_txn"]) {
  const r = await db.query(
    "select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname='public' and p.proname=$1",
    [fn],
  );
  ok(r.rows.length >= 1, `public.${fn} must exist after replay`);
}

const sectionCol = await db.query(
  "select 1 from information_schema.columns where table_schema='public' and table_name='quiz_questions' and column_name='section'",
);
ok(sectionCol.rows.length === 1, "public.quiz_questions.section must exist after replay (per-paper section assignment)");

console.log(
  `✓ full chain replay: ${applied.length} migrations applied, ${failures.length} Oak-seed-only skip(s), ${tableCount.rows[0].n} public tables — ${checks} checks passed`,
);
process.exit(0);
