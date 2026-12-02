// Migration compatibility for the Areas of Concentration tables.
//
//   node scripts/test-areas-of-concentration-migration.mjs
//
// Runs the REAL migration against an in-process PostgreSQL (PGlite) with the
// same RLS helpers production defines, then exercises the rules the module
// depends on:
//
//   · the migration applies twice (re-runnable);
//   · the subject split is structural — Grade 5 English and Grade 5 French are
//     two rows, and one teacher cannot create a duplicate seat;
//   · a second teacher CAN submit for the same grade+subject (no silent
//     overwrite of someone else's work);
//   · RLS: a teacher reads only their own contribution, an organizer of the
//     tenant reads all, a teacher of another school reads none, anon reads none;
//   · revisions are append-only;
//   · the rollback removes exactly the new objects.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const MIGRATION = readFileSync("supabase/migrations/20261202120000_areas_of_concentration.sql", "utf8");
const ROLLBACK = readFileSync("supabase/migrations/ROLLBACK_areas_of_concentration.sql", "utf8");
// The token-access follow-up: teachers reach the portal by invitation, not by
// account. It must apply on top of the base migration and stay reversible.
const TOKEN_MIGRATION = readFileSync("supabase/migrations/20261202130000_aoc_token_access.sql", "utf8");

let passed = 0;
const failures = [];
async function check(label, fn) {
  try {
    await fn();
    console.log(`  ✓ ${label}`);
    passed += 1;
  } catch (error) {
    failures.push(`${label}: ${error.message}`);
    console.log(`  ✗ ${label}: ${error.message}`);
  }
}

const db = new PGlite();

const ORG = "11111111-1111-4111-8111-111111111111";
const OTHER_ORG = "22222222-2222-4222-8222-222222222222";
const TEACHER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TEACHER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TEACHER_C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const MANAGER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const SUPER = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const ROUND = "99999999-9999-4999-8999-999999999999";

await check("the RLS helpers and peer tables the migration references exist", async () => {
  await db.exec(`
    create role authenticated;
    create role anon;
    create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;

    create table public.profiles(
      id uuid primary key,
      email text,
      full_name text,
      platform_role text not null default 'user',
      status text not null default 'active'
    );
    create table public.organizations(
      id uuid primary key default gen_random_uuid(),
      name text not null,
      slug text not null
    );
    create table public.organization_members(
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null,
      organization_id uuid not null,
      role text not null,
      status text not null default 'active'
    );
    create table public.academic_years(
      id uuid primary key default gen_random_uuid(),
      organization_id uuid not null,
      name text not null
    );
    create table public.classes(
      id uuid primary key default gen_random_uuid(),
      organization_id uuid not null,
      name text not null,
      status text not null default 'active'
    );

    create function public.is_super_admin() returns boolean language sql security definer stable as $$
      select exists (select 1 from public.profiles where id = auth.uid() and platform_role = 'super_admin' and status = 'active');
    $$;
    create function public.org_role(p_org uuid) returns text language sql security definer stable as $$
      select role from public.organization_members
       where organization_id = p_org and user_id = auth.uid() and status = 'active' limit 1;
    $$;
    create function public.is_org_member(p_org uuid) returns boolean language sql security definer stable as $$
      select public.org_role(p_org) is not null;
    $$;
    create function public.can_manage_org(p_org uuid) returns boolean language sql security definer stable as $$
      select coalesce(public.org_role(p_org) in ('owner','admin'), false);
    $$;
  `);
});

await check("the migration applies cleanly", async () => {
  await db.exec(MIGRATION);
});

await check("the migration is idempotent (re-applies without error)", async () => {
  await db.exec(MIGRATION);
});

await check("the token-access migration applies cleanly on top of the base one", async () => {
  await db.exec(TOKEN_MIGRATION);
});

await check("a contribution is attributable to an invitation instead of a user", async () => {
  const col = (
    await db.query(
      `select is_nullable from information_schema.columns
        where table_schema='public' and table_name='competition_submissions'
          and column_name='teacher_user_id'`,
    )
  ).rows[0];
  assert.equal(col?.is_nullable, "YES", "teacher_user_id must accept a token-held seat");
});

await check("the five tables and their RLS are in place", async () => {
  const tables = (
    await db.query(
      `select c.relname as table_name, c.relrowsecurity as rls
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
          and c.relname like 'competition_submission%'
        order by c.relname`,
    )
  ).rows;
  const names = tables.map((t) => t.table_name);
  assert.ok(tables.every((t) => t.rls === true), "every module table must have RLS enabled");
  assert.deepEqual(names, [
    "competition_submission_invites",
    "competition_submission_revisions",
    "competition_submission_rounds",
    "competition_submission_topics",
    "competition_submissions",
  ]);
});

// ── Fixtures ────────────────────────────────────────────────────────────────
await db.exec(`
  insert into public.profiles (id, email, full_name, platform_role) values
    ('${TEACHER_A}', 'a@demo.evalora.example', 'Teacher A', 'user'),
    ('${TEACHER_B}', 'b@demo.evalora.example', 'Teacher B', 'user'),
    ('${TEACHER_C}', 'c@demo.evalora.example', 'Teacher C', 'user'),
    ('${MANAGER}',   'm@demo.evalora.example', 'Manager',   'user'),
    ('${SUPER}',     's@demo.evalora.example', 'Super',     'super_admin');
  insert into public.organizations (id, name, slug) values
    ('${ORG}', 'Oak International School', 'ois'),
    ('${OTHER_ORG}', 'Another School', 'other');
  insert into public.organization_members (user_id, organization_id, role) values
    ('${TEACHER_A}', '${ORG}', 'teacher'),
    ('${TEACHER_B}', '${ORG}', 'teacher'),
    ('${TEACHER_C}', '${OTHER_ORG}', 'teacher'),
    ('${MANAGER}',   '${ORG}', 'admin');
  insert into public.academic_years (organization_id, name) values ('${ORG}', '2026/2027');
  insert into public.competition_submission_rounds
    (id, organization_id, title, academic_year_label, status)
  values
    ('${ROUND}', '${ORG}', 'Abacus Mental Maths Competition', '2026–2027', 'open');
`);

await check("the attribution check exists on the table", async () => {
  const check = (
    await db.query(
      `select pg_get_constraintdef(oid) as def from pg_constraint
        where conrelid = 'public.competition_submissions'::regclass
          and conname = 'competition_submissions_attribution_check'`,
    )
  ).rows[0];
  assert.ok(check, "the attribution check must be present");
  assert.match(check.def, /teacher_user_id IS NOT NULL/i);
  assert.match(check.def, /teacher_name/i);
});

await check("an anonymous contribution with no name is refused by the table itself", async () => {
  // A round is created inside the transaction so the insert really reaches the
  // table: an earlier version of this test inserted nothing at all (no round
  // existed yet) and silently "passed" the negative path.
  await db.exec("begin");
  const round = (
    await db.query(
      `insert into public.competition_submission_rounds
         (organization_id, competition_key, title, academic_year_label, status)
       values ('${ORG}', 'aoc-attribution-probe', 'Probe', 'probe-year', 'open')
       returning id`,
    )
  ).rows[0];

  let refused = false;
  try {
    await db.query(
      `insert into public.competition_submissions
         (round_id, organization_id, class_grade, class_label, subject, teacher_user_id, teacher_name)
       values ($1, '${ORG}', 'Grade 3', 'CE1',
               'english_maths', null, '   ')`,
      [round.id],
    );
  } catch (error) {
    refused = /attribution_check|violates check constraint/i.test(String(error?.message ?? error));
  }
  await db.query("rollback").catch(() => undefined);
  assert.ok(refused, "a nameless, userless seat must be rejected");
});

await check("a named seat held by a link is accepted, and keeps its own identity", async () => {
  await db.exec("begin");
  const round = (
    await db.query(
      `insert into public.competition_submission_rounds
         (organization_id, competition_key, title, academic_year_label, status)
       values ('${ORG}', 'aoc-token-probe', 'Probe', 'probe-yeartwo', 'open')
       returning id`,
    )
  ).rows[0];
  const row = (
    await db.query(
      `insert into public.competition_submissions
         (round_id, organization_id, class_grade, class_label, subject, teacher_user_id, teacher_name, teacher_email)
       values ($1, '${ORG}', 'Grade 3', 'CE1',
               'english_maths', null, 'LOGBO Joel', 'joel@oisbenin.com')
       returning teacher_user_id, teacher_name`,
      [round.id],
    )
  ).rows[0];
  assert.equal(row.teacher_user_id, null);
  assert.equal(row.teacher_name, "LOGBO Joel");
  await db.query("rollback").catch(() => undefined);
});

await check("the token migration reverses without touching the module tables", async () => {
  await db.exec(readFileSync("supabase/migrations/ROLLBACK_aoc_token_access.sql", "utf8"));
  const tables = (
    await db.query(
      `select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='public' and c.relkind='r' and c.relname like 'competition_submission%'`,
    )
  ).rows[0];
  assert.equal(tables.n, 5, "the five module tables must survive the follow-up rollback");
});

await check("the same grade + subject cannot be seeded twice per teacher", async () => {
  await db.exec(`
    insert into public.competition_submissions
      (round_id, organization_id, class_grade, class_label, subject, teacher_user_id, teacher_name, status)
    values
      ('${ROUND}', '${ORG}', 'Grade 5', 'Grade 5', 'english_maths', '${TEACHER_A}', 'Teacher A', 'draft');
  `);
  let failed = null;
  try {
    await db.exec(`
      insert into public.competition_submissions
        (round_id, organization_id, class_grade, class_label, subject, teacher_user_id, teacher_name, status)
      values
        ('${ROUND}', '${ORG}', 'Grade 5', 'Grade 5', 'english_maths', '${TEACHER_A}', 'Teacher A', 'draft');
    `);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed, "a duplicate seat must be rejected");
  assert.match(String(failed.message), /competition_submissions_unique_seat|duplicate key/i);
});

await check("English and French Mathematics are separate seats for one grade", async () => {
  await db.exec(`
    insert into public.competition_submissions
      (round_id, organization_id, class_grade, class_label, subject, teacher_user_id, teacher_name, status)
    values
      ('${ROUND}', '${ORG}', 'Grade 5', 'Grade 5', 'french_maths', '${TEACHER_A}', 'Teacher A', 'draft');
  `);
  const rows = (
    await db.query(
      `select subject from public.competition_submissions
        where round_id = '${ROUND}' and class_grade = 'Grade 5' and teacher_user_id = '${TEACHER_A}'
        order by subject`,
    )
  ).rows;
  assert.deepEqual(rows.map((r) => r.subject), ["english_maths", "french_maths"]);
});

await check("a second teacher contributes to the same grade+subject without overwriting", async () => {
  await db.exec(`
    insert into public.competition_submissions
      (round_id, organization_id, class_grade, class_label, subject, teacher_user_id, teacher_name, status)
    values
      ('${ROUND}', '${ORG}', 'Grade 5', 'Grade 5', 'english_maths', '${TEACHER_B}', 'Teacher B', 'submitted');
  `);
  const rows = (
    await db.query(
      `select teacher_name, status from public.competition_submissions
        where round_id = '${ROUND}' and class_grade = 'Grade 5' and subject = 'english_maths'
        order by teacher_name`,
    )
  ).rows;
  assert.deepEqual(rows.map((r) => r.teacher_name), ["Teacher A", "Teacher B"]);
});

await check("the subject check constraint refuses an unknown subject", async () => {
  let failed = null;
  try {
    await db.exec(`
      insert into public.competition_submissions
        (round_id, organization_id, class_grade, class_label, subject, teacher_user_id, teacher_name)
      values
        ('${ROUND}', '${ORG}', 'Grade 9', 'Grade 9', 'mathematics', '${TEACHER_A}', 'Teacher A');
    `);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed, "an unknown subject must be rejected");
});

// ── Topics ──────────────────────────────────────────────────────────────────
const SUB_A_EN = (
  await db.query(
    `select id from public.competition_submissions
      where teacher_user_id = '${TEACHER_A}' and subject = 'english_maths'`,
  )
).rows[0].id;

await check("topics keep the teacher's order and wording, and an empty title is refused", async () => {
  await db.exec(`
    insert into public.competition_submission_topics
      (submission_id, organization_id, position, title, description)
    values
      ('${SUB_A_EN}', '${ORG}', 0, 'Fractions and decimals', 'Addition and subtraction of unlike fractions'),
      ('${SUB_A_EN}', '${ORG}', 1, 'Percentages', null),
      ('${SUB_A_EN}', '${ORG}', 2, 'Area and perimeter', null);
  `);
  const rows = (
    await db.query(
      `select position, title from public.competition_submission_topics
        where submission_id = '${SUB_A_EN}' order by position`,
    )
  ).rows;
  assert.deepEqual(rows.map((r) => r.title), ["Fractions and decimals", "Percentages", "Area and perimeter"]);

  let failed = null;
  try {
    await db.exec(`
      insert into public.competition_submission_topics (submission_id, organization_id, position, title)
      values ('${SUB_A_EN}', '${ORG}', 9, '   ');
    `);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed, "a whitespace-only topic title must be rejected");
});

// ── RLS ─────────────────────────────────────────────────────────────────────
async function asUser(uid, fn) {
  await db.exec(`select set_config('test.uid', '${uid}', false)`);
  await db.exec(`set role authenticated`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role`);
  }
}

await check("RLS: a teacher reads only their own contribution", async () => {
  const rows = await asUser(TEACHER_A, async () =>
    (await db.query(`select teacher_name from public.competition_submissions order by teacher_name`)).rows,
  );
  assert.deepEqual(rows.map((r) => r.teacher_name), ["Teacher A", "Teacher A"]);
});

await check("RLS: Teacher B cannot read Teacher A's topic list", async () => {
  const own = await asUser(TEACHER_B, async () =>
    (await db.query(`select id from public.competition_submission_topics`)).rows,
  );
  assert.equal(own.length, 0, "Teacher B must see no topic rows belonging to Teacher A");
});

await check("RLS: a teacher of another school reads nothing", async () => {
  const rows = await asUser(TEACHER_C, async () =>
    (await db.query(`select id from public.competition_submissions`)).rows,
  );
  assert.equal(rows.length, 0);
});

await check("RLS: the organizer of the tenant reads every contribution", async () => {
  const rows = await asUser(MANAGER, async () =>
    (await db.query(`select teacher_name from public.competition_submissions`)).rows,
  );
  assert.equal(rows.length, 3);
});

await check("RLS: a teacher cannot write a submission for another teacher", async () => {
  let failed = null;
  await asUser(TEACHER_B, async () => {
    try {
      await db.exec(`
        insert into public.competition_submissions
          (round_id, organization_id, class_grade, class_label, subject, teacher_user_id, teacher_name)
        values
          ('${ROUND}', '${ORG}', 'Grade 7', 'Grade 7', 'english_maths', '${TEACHER_A}', 'Teacher A');
      `);
    } catch (error) {
      failed = error;
    }
  });
  assert.ok(failed, "writing under another teacher's identity must be refused by policy");
});

await check("RLS: the super admin reads across tenants", async () => {
  const rows = await asUser(SUPER, async () =>
    (await db.query(`select id from public.competition_submissions`)).rows,
  );
  assert.ok(rows.length >= 3);
});

await check("RLS: anon reads no submission and no invite", async () => {
  await db.exec(`set role anon`);
  try {
    let refused = false;
    try {
      await db.query(`select id from public.competition_submissions`);
    } catch (error) {
      refused = /permission denied/i.test(String(error.message));
    }
    assert.ok(refused, "anon must not hold table privileges at all");
  } finally {
    await db.exec(`reset role`);
  }
});

// ── Revisions ───────────────────────────────────────────────────────────────
await check("revisions are append-only and snapshot the topics", async () => {
  await db.exec(`
    insert into public.competition_submission_revisions
      (submission_id, organization_id, revision, status, snapshot, change_kind, changed_by)
    values
      ('${SUB_A_EN}', '${ORG}', 1, 'draft',
       (select jsonb_agg(jsonb_build_object('title', t.title, 'description', t.description) order by t.position)
          from public.competition_submission_topics t where t.submission_id = '${SUB_A_EN}'),
       'draft_saved', '${TEACHER_A}');
  `);
  const snap = (
    await db.query(
      `select jsonb_array_length(snapshot) as n from public.competition_submission_revisions
        where submission_id = '${SUB_A_EN}'`,
    )
  ).rows[0].n;
  assert.equal(Number(snap), 3);

  // Append-only is enforced twice over: `authenticated` holds no UPDATE grant
  // on this table, and no UPDATE policy exists either. A teacher who tries to
  // rewrite history is refused at the privilege layer.
  let refused = null;
  await asUser(TEACHER_A, async () => {
    try {
      await db.query(`update public.competition_submission_revisions set note = 'tampered'`);
    } catch (error) {
      refused = error;
    }
  });
  assert.ok(refused, "rewriting a revision must be refused");
  assert.match(String(refused.message), /permission denied/i);
  const note = (
    await db.query(`select note from public.competition_submission_revisions where submission_id = '${SUB_A_EN}'`)
  ).rows[0].note;
  assert.equal(note, null, "the stored history is unchanged");
});

await check("an unknown change_kind is refused", async () => {
  let failed = null;
  try {
    await db.exec(`
      insert into public.competition_submission_revisions
        (submission_id, organization_id, revision, status, snapshot, change_kind)
      values ('${SUB_A_EN}', '${ORG}', 2, 'draft', '[]'::jsonb, 'edited_by_hand');
    `);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed);
});

// ── Rollback ────────────────────────────────────────────────────────────────
await check("the rollback drops only this module's objects", async () => {
  await db.exec(ROLLBACK);
  const left = (
    await db.query(
      `select table_name from information_schema.tables
        where table_schema = 'public' and table_name like 'competition_submission%'`,
    )
  ).rows;
  assert.equal(left.length, 0, "every module table must be gone");
  const still = (
    await db.query(
      `select count(*)::int as n from information_schema.tables
        where table_schema = 'public' and table_name in ('exams','students','classes','profiles')`,
    )
  ).rows[0].n;
  assert.equal(Number(still), 2, "peer tables are untouched");
});

if (failures.length) {
  console.error(`\nareas of concentration migration: ${failures.length} FAILURE(S)`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`\nareas of concentration migration: ${passed} checks passed`);
