// Organization-level management of Areas of Concentration — schema tests.
//
//   node scripts/test-areas-of-concentration-org-migration.mjs
//
// Runs the REAL migrations against an in-process PostgreSQL (PGlite) with the
// same RLS helpers production defines, then proves the claims the organization
// console depends on:
//
//   · the base migrations, the new migration and its rollback all apply;
//   · an existing round keeps its data and gains its new columns;
//   · a school can now run a SECOND collection in the same academic year —
//     the reason this migration exists — while a duplicate of the same one is
//     still refused;
//   · one link per seat is structural, so a concurrent generator cannot mint a
//     second live credential for a seat;
//   · the settings contract refuses nonsense instead of storing it;
//   · the org policies let an owner/admin read their own rows and no others,
//     and give a plain teacher nothing new;
//   · the rollback restores the original constraint and drops only what this
//     migration added.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const BASE = readFileSync("supabase/migrations/20261202120000_areas_of_concentration.sql", "utf8");
const TOKEN = readFileSync("supabase/migrations/20261202130000_aoc_token_access.sql", "utf8");
const ORG_MIGRATION = readFileSync("supabase/migrations/20261203090000_aoc_org_management.sql", "utf8");
const ORG_ROLLBACK = readFileSync("supabase/migrations/ROLLBACK_aoc_org_management.sql", "utf8");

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
const OWNER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ADMIN = "adadadad-adad-4ada-8ada-adadadadadad";
const TEACHER = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OUTSIDER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SUPER = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const ROUND = "99999999-9999-4999-8999-999999999999";

await check("the RLS helpers and peer tables the migrations reference exist", async () => {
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
      slug text not null unique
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
      grade_order int,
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

await check("the existing module migrations apply", async () => {
  await db.exec(BASE);
  await db.exec(TOKEN);
});

// ── Fixtures that predate the new migration ─────────────────────────────────
await db.exec(`
  insert into public.profiles (id, email, full_name, platform_role) values
    ('${OWNER}',   'owner@demo.evalora.example',   'Owner',   'user'),
    ('${ADMIN}',   'admin@demo.evalora.example',   'Admin',   'user'),
    ('${TEACHER}', 'teacher@demo.evalora.example', 'Teacher', 'user'),
    ('${OUTSIDER}','out@demo.evalora.example',     'Outsider','user'),
    ('${SUPER}',   'super@demo.evalora.example',   'Super',   'super_admin');
  insert into public.organizations (id, name, slug) values
    ('${ORG}', 'Oak International School', 'ois'),
    ('${OTHER_ORG}', 'Another School', 'other');
  insert into public.organization_members (user_id, organization_id, role) values
    ('${OWNER}',    '${ORG}',       'owner'),
    ('${ADMIN}',    '${ORG}',       'admin'),
    ('${TEACHER}',  '${ORG}',       'teacher'),
    ('${OUTSIDER}', '${OTHER_ORG}', 'owner');
  insert into public.academic_years (organization_id, name) values ('${ORG}', '2026/2027');

  -- The real 2026–2027 round, as production holds it.
  insert into public.competition_submission_rounds
    (id, organization_id, competition_key, title, academic_year_label, status, settings)
  values
    ('${ROUND}', '${ORG}', 'abacus-mental-maths', 'Abacus Mental Maths Competition',
     '2026–2027', 'open', '{}'::jsonb);
  insert into public.competition_submission_invites
    (round_id, organization_id, class_grade, subject) values
    ('${ROUND}', '${ORG}', 'Grade 1', 'english_maths'),
    ('${ROUND}', '${ORG}', 'Grade 1', 'french_maths');
`);

await check("the organization migration applies on top of a seeded database", async () => {
  await db.exec(ORG_MIGRATION);
});

await check("the organization migration is idempotent (re-applies without error)", async () => {
  await db.exec(ORG_MIGRATION);
});

await check("the existing round keeps its row, and gains round_key and slug from its own values", async () => {
  const row = (
    await db.query(
      `select title, academic_year_label, status, settings::text, round_key, slug
         from public.competition_submission_rounds where id = '${ROUND}'`,
    )
  ).rows[0];
  assert.equal(row.title, "Abacus Mental Maths Competition");
  assert.equal(row.academic_year_label, "2026–2027");
  assert.equal(row.status, "open");
  assert.equal(row.settings, "{}", "the settings of an existing round are not rewritten");
  assert.equal(row.round_key, "abacus-mental-maths-2026-2027");
  assert.equal(row.slug, "abacus-mental-maths-2026-2027");
});

await check("the existing invitations survive and keep their tokens", async () => {
  const rows = (
    await db.query(
      `select class_grade, subject, token::text from public.competition_submission_invites
        where round_id = '${ROUND}' order by subject`,
    )
  ).rows;
  assert.equal(rows.length, 2);
  assert.equal(rows[0].class_grade, "Grade 1");
  assert.ok(rows.every((r) => /^[0-9a-f-]{36}$/.test(r.token)));
});

await check("the old uniqueness is gone: a second collection in the same year is accepted", async () => {
  await db.exec(`
    insert into public.competition_submission_rounds
      (organization_id, competition_key, round_key, slug, title, academic_year_label, status, settings)
    values
      ('${ORG}', 'abacus-mental-maths', 'winter-cup-2026-2027', 'winter-cup-2026-2027',
       'Winter Cup', '2026–2027', 'draft', '{}'::jsonb);
  `);
  const n = (
    await db.query(
      `select count(*)::int as n from public.competition_submission_rounds
        where organization_id = '${ORG}' and academic_year_label = '2026–2027'`,
    )
  ).rows[0].n;
  assert.equal(n, 2, "two collections must coexist for the same year");
});

await check("a duplicate collection is still refused", async () => {
  let failed = null;
  try {
    await db.exec(`
      insert into public.competition_submission_rounds
        (organization_id, competition_key, round_key, slug, title, academic_year_label)
      values
        ('${ORG}', 'abacus-mental-maths', 'winter-cup-2026-2027', 'other-slug',
         'Winter Cup again', '2026–2027');
    `);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed, "the same round_key must not be inserted twice");
  assert.match(String(failed.message), /competition_submission_rounds_org_round_key|duplicate key/i);
});

await check("the same round_key is allowed in a DIFFERENT organization", async () => {
  await db.exec(`
    insert into public.competition_submission_rounds
      (organization_id, competition_key, round_key, slug, title, academic_year_label)
    values
      ('${OTHER_ORG}', 'abacus-mental-maths', 'winter-cup-2026-2027', 'winter-cup-2026-2027',
       'Winter Cup', '2026–2027');
  `);
});

await check("one link per seat is enforced by a unique index", async () => {
  let failed = null;
  try {
    await db.exec(`
      insert into public.competition_submission_invites
        (round_id, organization_id, class_grade, subject)
      values ('${ROUND}', '${ORG}', 'Grade 1', 'english_maths');
    `);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed, "a second link for the same seat must be refused");
  assert.match(String(failed.message), /competition_submission_invites_one_per_seat|duplicate key/i);
});

await check("a revoked link STILL occupies its seat (revocation is not a licence to duplicate)", async () => {
  await db.exec(`
    update public.competition_submission_invites set revoked_at = now()
     where round_id = '${ROUND}' and class_grade = 'Grade 1' and subject = 'english_maths';
  `);
  let failed = null;
  try {
    await db.exec(`
      insert into public.competition_submission_invites
        (round_id, organization_id, class_grade, subject)
      values ('${ROUND}', '${ORG}', 'Grade 1', 'english_maths');
    `);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed, "regeneration must not quietly manufacture a replacement credential");
  await db.exec(`
    update public.competition_submission_invites set revoked_at = null
     where round_id = '${ROUND}' and class_grade = 'Grade 1' and subject = 'english_maths';
  `);
});

await check("a round may hold many links, one per seat", async () => {
  await db.exec(`
    insert into public.competition_submission_invites
      (round_id, organization_id, class_grade, subject)
    values ('${ROUND}', '${ORG}', 'Grade 2', 'english_maths'),
           ('${ROUND}', '${ORG}', 'Grade 2', 'french_maths');
  `);
  const n = (
    await db.query(
      `select count(*)::int as n from public.competition_submission_invites where round_id = '${ROUND}'`,
    )
  ).rows[0].n;
  assert.equal(n, 4);
});

await check("the settings contract accepts a well-formed scope", async () => {
  await db.exec(`
    update public.competition_submission_rounds
       set settings = '{"grades":["Grade 1","Grade 2"],"subjects":["english_maths"],"invite_lifetime_days":90}'::jsonb
     where id = '${ROUND}';
  `);
});

await check("the settings contract refuses an unknown subject", async () => {
  let failed = null;
  try {
    await db.exec(`
      update public.competition_submission_rounds
         set settings = '{"subjects":["mathematics"]}'::jsonb where id = '${ROUND}';
    `);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed, "a subject outside the two curricula must be refused");
  assert.match(String(failed.message), /settings_check/i);
});

await check("the settings contract refuses a link lifetime of zero days", async () => {
  let failed = null;
  try {
    await db.exec(`
      update public.competition_submission_rounds
         set settings = '{"invite_lifetime_days":0}'::jsonb where id = '${ROUND}';
    `);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed);
});

await check("the settings contract refuses grades that are not an array", async () => {
  let failed = null;
  try {
    await db.exec(`
      update public.competition_submission_rounds
         set settings = '{"grades":"Grade 1"}'::jsonb where id = '${ROUND}';
    `);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed);
});

await check("the settings contract refuses an empty grade list (a round that covers nothing)", async () => {
  let failed = null;
  try {
    await db.exec(`
      update public.competition_submission_rounds
         set settings = '{"grades":[]}'::jsonb where id = '${ROUND}';
    `);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed);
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

await check("RLS: an owner reads their own organization's rounds", async () => {
  const rows = await asUser(OWNER, async () =>
    (await db.query(`select id from public.competition_submission_rounds order by id`)).rows,
  );
  assert.equal(rows.length, 2, "the owner sees exactly the two Oak rounds");
});

await check("RLS: an admin reads the same rows as the owner", async () => {
  const rows = await asUser(ADMIN, async () =>
    (await db.query(`select id from public.competition_submission_rounds`)).rows,
  );
  assert.equal(rows.length, 2);
});

await check("RLS: a teacher reads their own organization's round but cannot manage it", async () => {
  // The module's own `csr_select` policy already allows this — the portal needs
  // the round's title and window to render. What matters here is that the
  // organization console added no NEW visibility: a teacher sees the round and
  // nothing of the organizer register beyond it.
  const rows = await asUser(TEACHER, async () =>
    (await db.query(`select id from public.competition_submission_rounds`)).rows,
  );
  assert.equal(rows.length, 2, "a teacher sees their own organization's rounds, as before");

  let refused = false;
  await asUser(TEACHER, async () => {
    try {
      await db.exec(`select * from public.competition_submission_invites`);
      const invites = (await db.query(`select id from public.competition_submission_invites`)).rows;
      refused = invites.length === 0;
    } catch (error) {
      refused = /permission denied/i.test(String(error.message));
    }
  });
  assert.ok(refused, "the link register stays organizer-only");
});

await check("RLS: an owner of another school reads none of these rows", async () => {
  const rounds = await asUser(OUTSIDER, async () =>
    (await db.query(`select id from public.competition_submission_rounds`)).rows,
  );
  const invites = await asUser(OUTSIDER, async () =>
    (await db.query(`select id from public.competition_submission_invites`)).rows,
  );
  assert.equal(rounds.length, 1, "only their own round");
  assert.equal(invites.length, 0, "and none of Oak's links");
});

await check("RLS: the super admin still reads across tenants", async () => {
  const rows = await asUser(SUPER, async () =>
    (await db.query(`select id from public.competition_submission_rounds`)).rows,
  );
  assert.equal(rows.length, 3, "every round of every school");
});

await check("RLS: a teacher still cannot write a round", async () => {
  let failed = null;
  await asUser(TEACHER, async () => {
    try {
      await db.exec(`
        insert into public.competition_submission_rounds
          (organization_id, competition_key, round_key, slug, title, academic_year_label)
        values ('${ORG}', 'self-service', 'self-service', 'self-service', 'Mine', '2026–2027');
      `);
    } catch (error) {
      failed = error;
    }
  });
  assert.ok(failed, "creating a round is not a teacher capability");
});

await check("RLS: anon still holds no privilege on any module table", async () => {
  await db.exec(`set role anon`);
  try {
    let refused = false;
    try {
      await db.query(`select id from public.competition_submission_invites`);
    } catch (error) {
      refused = /permission denied/i.test(String(error.message));
    }
    assert.ok(refused, "a token, not a role, is how a teacher reaches the portal");
  } finally {
    await db.exec(`reset role`);
  }
});

// ── Rollback ────────────────────────────────────────────────────────────────
await check("the rollback refuses while a second round for the same year exists", async () => {
  let failed = null;
  try {
    await db.exec(ORG_ROLLBACK);
  } catch (error) {
    failed = error;
  }
  assert.ok(failed, "restoring the old constraint cannot silently orphan a round");
  await db.exec("rollback").catch(() => undefined);
});

await check("with the extra round removed, the rollback restores the original schema", async () => {
  await db.exec(`
    delete from public.competition_submission_rounds
     where round_key = 'winter-cup-2026-2027';
  `);
  await db.exec(ORG_ROLLBACK);

  const cols = (
    await db.query(
      `select column_name from information_schema.columns
        where table_schema='public' and table_name='competition_submission_rounds'`,
    )
  ).rows.map((r) => r.column_name);
  assert.ok(!cols.includes("round_key"));
  assert.ok(!cols.includes("slug"));

  const inviteCols = (
    await db.query(
      `select column_name from information_schema.columns
        where table_schema='public' and table_name='competition_submission_invites'`,
    )
  ).rows.map((r) => r.column_name);
  assert.ok(!inviteCols.includes("teacher_name"));

  const constraint = (
    await db.query(
      `select c.conname from pg_constraint c
        where c.conrelid = 'public.competition_submission_rounds'::regclass
          and c.contype = 'u'
          and (select array_agg(a.attname order by a.attname)
                 from unnest(c.conkey) as k(attnum)
                 join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum)
              = array['academic_year_label','competition_key','organization_id']::name[]`,
    )
  ).rows[0];
  assert.ok(constraint, "the original three-column uniqueness is back");

  const rounds = (
    await db.query(`select id from public.competition_submission_rounds`)
  ).rows;
  assert.equal(rounds.length, 1, "the Oak round survives the rollback intact");
});

if (failures.length) {
  console.error(`\naoc organization migration: ${failures.length} FAILURE(S)`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`\naoc organization migration: ${passed} checks passed`);
