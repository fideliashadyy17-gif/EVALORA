// Verifies supabase/migrations/20261203120000_exam_security_interruptions.sql
// against a real PostgreSQL engine (PGlite), not a mock.
//
//   node scripts/test-exam-security-migration.mjs
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const MIGRATION = readFileSync("supabase/migrations/20261203120000_exam_security_interruptions.sql", "utf8");
const db = new PGlite();
let passed = 0;
function ok(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

await db.exec(`
  create role authenticated;
  create role service_role bypassrls;
  create schema if not exists auth;
  create table public.organizations (id uuid primary key default gen_random_uuid(), name text);
  create table public.profiles (id uuid primary key default gen_random_uuid());
  create table public.students (id uuid primary key default gen_random_uuid());
  create function public.org_role(p uuid) returns text language sql stable as $$ select null::text $$;
  create function public.exam_attempt_deadline_at(
    p_started_at timestamptz, p_duration_minutes int, p_ends_at timestamptz, p_extension_minutes int
  ) returns timestamptz language sql immutable as $$
    select case when p_started_at is null then null else least(
      case when coalesce(p_duration_minutes,0) > 0
           then p_started_at + make_interval(mins => coalesce(p_duration_minutes,0) + greatest(coalesce(p_extension_minutes,0),0))
           else null end,
      case when p_ends_at is not null
           then p_ends_at + make_interval(mins => greatest(coalesce(p_extension_minutes,0),0))
           else null end)
    end;
  $$;
  create function public.is_super_admin() returns boolean language sql stable as $$ select false $$;
  create table public.exams (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid references public.organizations(id),
    duration_minutes int not null default 60,
    ends_at timestamptz,
    deleted_at timestamptz
  );
  create table public.exam_candidates (
    id uuid primary key default gen_random_uuid(),
    exam_id uuid not null references public.exams(id) on delete cascade,
    student_id uuid references public.students(id)
  );
  create table public.exam_attempts (
    id uuid primary key default gen_random_uuid(),
    exam_id uuid not null references public.exams(id) on delete cascade,
    candidate_id uuid not null references public.exam_candidates(id) on delete cascade,
    started_at timestamptz not null default now(),
    submitted_at timestamptz,
    status text not null default 'in_progress'
      check (status in ('in_progress','submitted','auto_submitted','marked')),
    extension_minutes int not null default 0,
    deadline_at timestamptz,
    question_order jsonb not null default '[]'::jsonb,
    attempt_number int not null default 1
  );
`);

await db.exec(`
  insert into public.organizations (id, name) values
    ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Org A'),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Org B');
  insert into public.exams (id, organization_id, duration_minutes)
    values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 60);
  insert into public.exam_candidates (id, exam_id)
    values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
  insert into public.exam_attempts (id, exam_id, candidate_id, started_at, status)
    values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
            'dddddddd-dddd-4ddd-8ddd-dddddddddddd', '2026-12-03T10:00:00Z', 'in_progress');
`);

await db.exec(MIGRATION);
console.log("  · migration applied");
await db.exec(MIGRATION);
ok("the migration is idempotent", () => {});

// An ordinary early automatic closure remains forbidden.
await db.query(`update public.exam_attempts set started_at = now(), extension_minutes = 0
                 where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'`);
{
  let failed = null;
  try {
    await db.query(`update public.exam_attempts set status = 'auto_submitted', submitted_at = now()
                     where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'`);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed, "ordinary early automatic submission must be refused");
  assert.match(String(failed.message), /Automatic submission refused/);
  console.log("  ✓ the clock guard still rejects ordinary premature auto-submission");
  passed += 1;
}

// The server security closure is the one permitted early automatic closure.
await db.query(`update public.exam_attempts
                   set status = 'auto_submitted', submitted_at = now(),
                       security_reason = 'WINDOW_FOCUS_LOST',
                       security_submitted_at = now(),
                       security_remaining_seconds = 2220,
                       security_resume_question = 4
                 where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'`);
{
  const row = (await db.query(`select status, security_reason, security_remaining_seconds,
                                       security_resume_question
                                  from public.exam_attempts
                                 where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'`)).rows[0];
  assert.equal(row.status, "auto_submitted");
  assert.equal(row.security_reason, "WINDOW_FOCUS_LOST");
  assert.equal(row.security_remaining_seconds, 2220);
  assert.equal(row.security_resume_question, 4);
  console.log("  ✓ a fully server-marked security closure is accepted before the deadline");
  passed += 1;
}

// An incomplete security record cannot bypass the clock.
await db.query(`update public.exam_attempts
                   set status = 'in_progress', submitted_at = null, security_reason = null,
                       security_submitted_at = null, security_remaining_seconds = null
                 where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'`);
{
  let failed = null;
  try {
    await db.query(`update public.exam_attempts
                       set status = 'auto_submitted', security_reason = 'WINDOW_HIDDEN'
                     where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'`);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed);
  assert.match(String(failed.message), /incomplete security record/);
  console.log("  ✓ a bare security reason cannot bypass the deadline guard");
  passed += 1;
}

// CONTINUE: exact server-restored remaining time, independent of duration/window.
await db.query(`update public.exam_attempts
                   set status = 'auto_submitted', security_reason = 'WINDOW_FOCUS_LOST',
                       security_submitted_at = now(), security_remaining_seconds = 2220,
                       security_deadline_at = '2026-12-03T11:00:00Z'
                 where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'`);
{
  const row = (await db.query(`select deadline_at from public.exam_attempts
                                where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'`)).rows[0];
  assert.equal(new Date(row.deadline_at).toISOString(), "2026-12-03T11:00:00.000Z");
  console.log("  ✓ the security-resume deadline is authoritative over duration/window");
  passed += 1;
}
await db.query(`update public.exam_attempts set extension_minutes = extension_minutes + 5
                 where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'`);
{
  const row = (await db.query(`select deadline_at, security_deadline_at from public.exam_attempts
                                where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'`)).rows[0];
  assert.equal(row.security_deadline_at, null, "a genuine extension clears the one-time resume override");
  assert.notEqual(new Date(row.deadline_at).toISOString(), "2026-12-03T11:00:00.000Z");
  console.log("  ✓ a later genuine start/extension change clears the resume override");
  passed += 1;
}

// Incident tenant integrity and per-attempt deduplication.
await db.query(`update public.exam_attempts set status = 'auto_submitted', security_reason = 'WINDOW_FOCUS_LOST',
                   security_submitted_at = now(), security_remaining_seconds = 2220
                 where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'`);
await db.query(`insert into public.exam_security_incidents
  (id, organization_id, exam_id, attempt_id, candidate_id, reason, detected_at, submitted_at, remaining_seconds)
  values ('11111111-2222-4333-8444-555555555555', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
          'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'WINDOW_FOCUS_LOST', now(), now(), 2220)`);
{
  let failed = null;
  try {
    await db.query(`insert into public.exam_security_incidents
      (organization_id, exam_id, attempt_id, candidate_id, reason, detected_at, submitted_at, remaining_seconds)
      values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
              'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
              'WINDOW_HIDDEN', now(), now(), 2220)`);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed, "the same attempt cannot have two incidents");
  assert.match(String(failed.message), /uq_exam_security_incident_attempt|duplicate key/);
  console.log("  ✓ incident dedupe is enforced per attempt by the database");
  passed += 1;
}
{
  let failed = null;
  try {
    await db.query(`insert into public.exam_security_incidents
      (organization_id, exam_id, attempt_id, candidate_id, reason, detected_at, submitted_at, remaining_seconds)
      values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
              'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
              'WINDOW_HIDDEN', now(), now(), 2220)`);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed);
  assert.match(String(failed.message), /must belong to the examination organization/);
  console.log("  ✓ a cross-tenant incident row is rejected by the integrity trigger");
  passed += 1;
}

// RLS: no authenticated write policy exists, and a non-staff caller sees nothing.
{
  const policies = (await db.query(`select tablename, policyname, cmd from pg_policies
                                     where schemaname='public' and tablename in
                                       ('exam_security_incidents','exam_security_actions')
                                     order by tablename, cmd`)).rows;
  assert.deepEqual(policies.map((p) => `${p.tablename}:${p.cmd}`), [
    "exam_security_actions:SELECT",
    "exam_security_incidents:SELECT",
  ]);
  console.log("  ✓ only SELECT policies exist; students have no write policy");
  passed += 1;
}
await db.exec(`grant usage on schema public to authenticated;
               grant select on public.exams, public.exam_candidates, public.exam_attempts to authenticated;
               grant select, insert, update, delete on public.exam_security_incidents to authenticated;
               set role authenticated;`);
{
  const visible = (await db.query(`select id from public.exam_security_incidents`)).rows;
  assert.equal(visible.length, 0, "non-staff cannot read another tenant's incident");
  let failed = null;
  try {
    await db.query(`insert into public.exam_security_incidents
      (organization_id, exam_id, attempt_id, candidate_id, reason, detected_at, submitted_at, remaining_seconds)
      values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
              'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
              'WINDOW_HIDDEN', now(), now(), 1)`);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed, "authenticated direct insert must be denied by RLS");
  console.log("  ✓ RLS hides incidents from non-staff and denies direct student writes");
  passed += 1;
}
await db.exec(`reset role;`);

console.log(`\n${passed} exam-security migration checks passed (real PostgreSQL via PGlite).`);
await db.close();