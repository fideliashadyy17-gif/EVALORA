/**
 * LIVE CLASS RLS AUTHORIZATION TESTS (correction 6).
 *
 * Runs the REAL migration supabase/migrations/20261217090000_live_class_module.sql
 * inside an isolated PGlite (real Postgres, no network, nothing touches the
 * production project), seeds two organizations, and then attempts every
 * unauthorized read/write as the actual `authenticated` / `anon` database
 * roles — so privilege revocation AND row-level security are both enforced
 * by the engine, not simulated.
 *
 * Covered: org isolation, student-vs-teacher participant visibility, safe
 * view column surface, credential-table denial, invitation-token denial,
 * attendance-gated recording access (invited/waiting/removed excluded),
 * cross-class composite FK rejection, helper-function execute hardening,
 * and write rejection on every table for client roles.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();

/* Deterministic fixture ids */
const ORG1 = "00000000-0000-4000-8000-000000000101";
const ORG2 = "00000000-0000-4000-8000-000000000102";
const T1 = "00000000-0000-4000-8000-000000000111"; // teacher, org1
const S1 = "00000000-0000-4000-8000-000000000112"; // student, org1 (attended class1)
const SW = "00000000-0000-4000-8000-000000000113"; // student, org1 (invited/waiting only)
const T2 = "00000000-0000-4000-8000-000000000121"; // teacher, org2
const S2 = "00000000-0000-4000-8000-000000000122"; // student, org2 (class2)
const SI = "00000000-0000-4000-8000-000000000114"; // student, org1 (invited only)
const CLASS1 = "00000000-0000-4000-8000-000000000201";
const CLASS2 = "00000000-0000-4000-8000-000000000202";
const PT_T1 = "00000000-0000-4000-8000-000000000301";
const PT_S1 = "00000000-0000-4000-8000-000000000302";
const PT_SW = "00000000-0000-4000-8000-000000000303";
const PT_X1 = "00000000-0000-4000-8000-000000000304"; // another class1 student (peer)
const PT_T2 = "00000000-0000-4000-8000-000000000311";
const PT_S2 = "00000000-0000-4000-8000-000000000312";
const PT_SI = "00000000-0000-4000-8000-000000000305"; // invited-only student in class1

let n = 0;
const test = async (name, fn) => {
  try {
    await fn();
    n++;
    console.log("  ✓ " + name);
  } catch (e) {
    console.error("  ✗ " + name);
    console.error("    " + (e.message || e));
    process.exitCode = 1;
  }
};
const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
const count = async (sql, params = []) => Number((await one(sql, params)).n);
const rejects = async (sql, params, pattern) => {
  let error = null;
  try {
    await db.query(sql, params);
  } catch (e) {
    error = e;
  }
  assert.ok(error, `expected a rejection: ${sql}`);
  if (pattern) assert.match(String(error.message), pattern);
  return error;
};
/** Run fn as a client role with a JWT subject (auth.uid() → test.uid). */
const asRole = async (role, uid, fn) => {
  await db.query(`select set_config('test.uid', $1, false)`, [uid ?? ""]);
  await db.exec(`set role ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role`);
    await db.query(`select set_config('test.uid', '', false)`);
  }
};

const migration = readFileSync("supabase/migrations/20261217090000_live_class_module.sql", "utf8");

/* ── Minimal host schema (only what the migration references) ─────────── */
await db.exec(`
  create schema auth;
  create role authenticated;
  create role anon;
  create role service_role;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $f$
    select nullif(current_setting('test.uid', true), '')::uuid;
  $f$;

  create table public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    email text not null,
    full_name text,
    avatar_url text,
    platform_role text not null default 'user',
    status text not null default 'active',
    created_at timestamptz not null default now()
  );
  create table public.organizations (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    slug text unique not null,
    type text not null default 'school',
    owner_id uuid not null references public.profiles(id),
    status text not null default 'active',
    settings jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  );
  create table public.organization_members (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid not null references public.organizations(id) on delete cascade,
    user_id uuid not null references public.profiles(id) on delete cascade,
    role text not null,
    status text not null default 'active',
    created_at timestamptz not null default now(),
    unique (organization_id, user_id)
  );
  create or replace function public.is_super_admin()
  returns boolean language sql security definer set search_path = public stable as $$
    select exists (select 1 from public.profiles where id = auth.uid() and platform_role = 'super_admin' and status = 'active');
  $$;
  create or replace function public.org_role(p_org uuid)
  returns text language sql security definer set search_path = public stable as $$
    select role from public.organization_members
    where organization_id = p_org and user_id = auth.uid() and status = 'active' limit 1;
  $$;
  create or replace function public.is_org_member(p_org uuid)
  returns boolean language sql security definer set search_path = public stable as $$
    select public.org_role(p_org) is not null;
  $$;
  create publication supabase_realtime;
  -- Supabase grants these by default to client roles; the migration must
  -- explicitly claw them back, so the harness reproduces that starting point.
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  alter role service_role bypassrls;
`);

/* ── Apply the REAL migration ─────────────────────────────────────────── */
await db.exec(migration);
console.log("migration applied in isolated PGlite");

/* ── Fixture (two orgs, classes, participants, attendance, recordings) ── */
await db.exec(`
  insert into auth.users (id) values
    ('${T1}'), ('${S1}'), ('${SW}'), ('${T2}'), ('${S2}'), ('${SI}');
  insert into public.profiles (id, email, full_name) values
    ('${T1}', 't1@rls.test', 'Teacher One'),
    ('${S1}', 's1@rls.test', 'Student One'),
    ('${SW}', 'sw@rls.test', 'Student Waiting'),
    ('${T2}', 't2@rls.test', 'Teacher Two'),
    ('${S2}', 's2@rls.test', 'Student Two'),
    ('${SI}', 'si@rls.test', 'Student Invited');
  insert into public.organizations (id, name, slug, owner_id) values
    ('${ORG1}', 'Org One', 'org-one-rls', '${T1}'),
    ('${ORG2}', 'Org Two', 'org-two-rls', '${T2}');
  insert into public.organization_members (organization_id, user_id, role) values
    ('${ORG1}', '${T1}', 'owner'),
    ('${ORG1}', '${S1}', 'participant'),
    ('${ORG1}', '${SW}', 'participant'),
    ('${ORG1}', '${SI}', 'participant'),
    ('${ORG2}', '${T2}', 'owner'),
    ('${ORG2}', '${S2}', 'participant');
`);

const seed = await one(`
  insert into public.live_classes (id, organization_id, created_by, title, format, status, room_name, scheduled_at)
  values
    ('${CLASS1}', '${ORG1}', '${T1}', 'Algebra I', 'group', 'live', 'class-00000000-0000-4000-8000-000000000201', now()),
    ('${CLASS2}', '${ORG2}', '${T2}', 'Mechanics', 'tutoring', 'live', 'class-00000000-0000-4000-8000-000000000202', now())
  returning id`);
assert.ok(seed);

await db.exec(`
  insert into public.live_class_participants (id, class_id, user_id, guest_name, display_name, role, status, identity, can_speak) values
    ('${PT_T1}', '${CLASS1}', '${T1}', NULL, 'Teacher One', 'teacher', 'admitted', 'teacher-${PT_T1}', true),
    ('${PT_S1}', '${CLASS1}', '${S1}', NULL, 'Student One', 'student', 'admitted', 'student-${PT_S1}', false),
    ('${PT_SW}', '${CLASS1}', '${SW}', NULL, 'Student Waiting', 'student', 'waiting', 'student-${PT_SW}', false),
    ('${PT_SI}', '${CLASS1}', '${SI}', NULL, 'Student Invited', 'student', 'invited', 'student-${PT_SI}', false),
    ('${PT_X1}', '${CLASS1}', NULL, 'Guest Peer', 'Guest Peer', 'student', 'admitted', 'student-${PT_X1}', false),
    ('${PT_T2}', '${CLASS2}', '${T2}', NULL, 'Teacher Two', 'teacher', 'admitted', 'teacher-${PT_T2}', true),
    ('${PT_S2}', '${CLASS2}', '${S2}', NULL, 'Student Two', 'student', 'admitted', 'student-${PT_S2}', false);

  insert into public.live_class_participant_credentials (participant_id, class_id) values
    ('${PT_S1}', '${CLASS1}'), ('${PT_SW}', '${CLASS1}');

  insert into public.live_class_attendance (class_id, participant_id, joins, total_seconds, first_joined_at)
  values ('${CLASS1}', '${PT_S1}', 1, 600, now());

  insert into public.live_class_invitations (class_id, token, expires_at)
  values ('${CLASS1}', '11111111-1111-4111-8111-111111111111', now() + interval '1 day');

  insert into public.live_class_messages (class_id, participant_id, body)
  values ('${CLASS1}', '${PT_T1}', 'Welcome class');

  insert into public.live_class_whiteboard_documents (class_id, page, document)
  values ('${CLASS1}', 1, '{"strokes":[{"tool":"pen"}]}');

  insert into public.live_class_recordings (class_id, status, storage_path)
  values ('${CLASS1}', 'completed', 'class1/comp.mp4');

  insert into public.live_class_events (class_id, participant_id, event)
  values ('${CLASS1}', '${PT_T1}', 'class_started');
`);

/* ══════════════════════════════════════════════════════════════════════ */
console.log("\ncorrection 5 — explicit write/privilege rejection (client roles)");

await test("authenticated INSERT into live_classes is rejected", () =>
  asRole("authenticated", T1, () =>
    rejects(`insert into public.live_classes (organization_id, title, room_name) values ('${ORG1}', 'x', 'class-x')`, [], /permission denied/)));

await test("authenticated UPDATE of participants is rejected", () =>
  asRole("authenticated", T1, () =>
    rejects(`update public.live_class_participants set can_speak = true where id = '${PT_S1}'`, [], /permission denied/)));

await test("authenticated DELETE from messages is rejected", () =>
  asRole("authenticated", S1, () =>
    rejects(`delete from public.live_class_messages`, [], /permission denied/)));

await test("authenticated INSERT into recordings is rejected", () =>
  asRole("authenticated", T1, () =>
    rejects(`insert into public.live_class_recordings (class_id) values ('${CLASS1}')`, [], /permission denied/)));

await test("authenticated INSERT into whiteboard documents is rejected", () =>
  asRole("authenticated", T1, () =>
    rejects(`insert into public.live_class_whiteboard_documents (class_id) values ('${CLASS1}')`, [], /permission denied/)));

await test("authenticated INSERT into the credential table is rejected", () =>
  asRole("authenticated", T1, () =>
    rejects(`insert into public.live_class_participant_credentials (participant_id, class_id) values ('${PT_T1}', '${CLASS1}')`, [], /permission denied/)));

await test("authenticated cannot read access tokens from the credential table", () =>
  asRole("authenticated", T1, () =>
    rejects(`select access_token from public.live_class_participant_credentials`, [], /permission denied/)));

await test("authenticated cannot SELECT * from the credential table", () =>
  asRole("authenticated", S1, () =>
    rejects(`select * from public.live_class_participant_credentials`, [], /permission denied/)));

await test("anon cannot SELECT any Live Class table", () =>
  asRole("anon", null, () =>
    rejects(`select * from public.live_classes`, [], /permission denied/)));

await test("anon cannot execute the helper functions", () =>
  asRole("anon", null, () =>
    rejects(`select public.is_live_class_participant('${CLASS1}')`, [], /permission denied/)));

/* ══════════════════════════════════════════════════════════════════════ */
console.log("\ncorrection 2 — participant visibility");

await test("student gets ZERO rows from the participant base table", async () => {
  const n = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_participants`));
  assert.equal(n, 0, `expected 0 rows, got ${n}`);
});

await test("teacher sees only their own class's participants on the base table", async () => {
  const n = await asRole("authenticated", T1, () =>
    count(`select count(*) as n from public.live_class_participants where class_id = '${CLASS1}'`));
  assert.equal(n, 5, `expected 5 rows, got ${n}`);
  const other = await asRole("authenticated", T1, () =>
    count(`select count(*) as n from public.live_class_participants where class_id = '${CLASS2}'`));
  assert.equal(other, 0, "cross-org participants must be invisible");
});

await test("safe view exposes only minimal columns (no identity/guest_name/user_id/token)", async () => {
  const cols = await db.query(
    `select column_name from information_schema.columns
     where table_schema = 'public' and table_name = 'live_class_participants_safe'`);
  const names = cols.rows.map((r) => r.column_name);
  for (const forbidden of ["access_token", "identity", "guest_name", "user_id", "created_at", "updated_at"]) {
    assert.ok(!names.includes(forbidden), `view exposes ${forbidden}`);
  }
  assert.ok(names.includes("display_name") && names.includes("is_self") && names.includes("hand_raised"));
});

await test("student sees classmates of their own class through the safe view", async () => {
  const rows = await asRole("authenticated", S1, () =>
    db.query(`select id, display_name, is_self from public.live_class_participants_safe order by id`));
  const ids = rows.rows.map((r) => r.id);
  assert.ok(ids.includes(PT_S1) && ids.includes(PT_T1) && ids.includes(PT_X1) && ids.includes(PT_SW));
  assert.ok(!ids.includes(PT_S2) && !ids.includes(PT_T2), "other-class rows must be hidden");
  const self = rows.rows.find((r) => r.id === PT_S1);
  assert.equal(self.is_self, true);
});

await test("student of org2 sees ONLY their class through the safe view", async () => {
  const rows = await asRole("authenticated", S2, () =>
    db.query(`select id from public.live_class_participants_safe`));
  const ids = rows.rows.map((r) => r.id);
  assert.ok(ids.includes(PT_S2) && ids.includes(PT_T2), "own class rows must be visible");
  for (const foreign of [PT_S1, PT_SW, PT_X1, PT_T1]) {
    assert.ok(!ids.includes(foreign), `cross-org roster row ${foreign} must be hidden`);
  }
});

await test("non-teacher org member cannot see another class's roster via the safe view", async () => {
  const rows = await asRole("authenticated", S1, () =>
    db.query(`select id from public.live_class_participants_safe where class_id = '${CLASS2}'`));
  assert.equal(rows.rows.length, 0);
});

/* ══════════════════════════════════════════════════════════════════════ */
console.log("\nfinal correction 1 — recording metadata: students see playback only");

await test("teacher reads internal recording fields (storage_path, egress_id, error)", async () => {
  const r = await asRole("authenticated", T1, () =>
    one(`select storage_path, egress_id, error from public.live_class_recordings where class_id = '${CLASS1}'`));
  assert.equal(r.storage_path, "class1/comp.mp4", "teacher must retain management access");
  assert.ok("egress_id" in r && "error" in r);
});

await test("attended student reads playback metadata from the SAFE VIEW", async () => {
  const r = await asRole("authenticated", S1, () =>
    one(`select status, duration_seconds from public.live_class_recordings_safe where class_id = '${CLASS1}'`));
  assert.ok(r, "attended student must see playback metadata");
  assert.equal(r.status, "completed");
});

await test("attended student cannot read storage_path from the base table", async () => {
  const rows = await asRole("authenticated", S1, () =>
    db.query(`select storage_path from public.live_class_recordings`));
  assert.equal(rows.rows.length, 0, "storage_path must yield zero rows for students");
});

await test("attended student cannot read egress_id from the base table", async () => {
  const rows = await asRole("authenticated", S1, () =>
    db.query(`select egress_id from public.live_class_recordings`));
  assert.equal(rows.rows.length, 0, "egress_id must yield zero rows for students");
});

await test("attended student cannot read internal processing errors", async () => {
  const rows = await asRole("authenticated", S1, () =>
    db.query(`select error from public.live_class_recordings`));
  assert.equal(rows.rows.length, 0, "error must yield zero rows for students");
});

await test("attended student cannot SELECT * from the recordings base table", async () => {
  const rows = await asRole("authenticated", S1, () =>
    db.query(`select * from public.live_class_recordings`));
  assert.equal(rows.rows.length, 0);
});

await test("student cannot materialize a playback URL (path columns do not exist for students)", () =>
  asRole("authenticated", S1, () =>
    rejects(
      `select storage_path, egress_id from public.live_class_recordings_safe`,
      [], /does not exist/,
    )));

await test("safe view exposes EXACTLY the approved playback metadata columns", async () => {
  const cols = await db.query(
    `select column_name from information_schema.columns
     where table_schema = 'public' and table_name = 'live_class_recordings_safe'
     order by column_name`);
  const names = cols.rows.map((r) => r.column_name);
  assert.deepEqual(names, ["class_id", "completed_at", "created_at", "duration_seconds", "id", "started_at", "status"]);
  for (const forbidden of ["storage_path", "egress_id", "error", "created_by", "updated_at"]) {
    assert.ok(!names.includes(forbidden), `view must not expose ${forbidden}`);
  }
});

await test("invited/waiting student cannot access recordings (base or safe view)", async () => {
  const base = await asRole("authenticated", SW, () =>
    count(`select count(*) as n from public.live_class_recordings`));
  assert.equal(base, 0);
  const view = await asRole("authenticated", SW, () =>
    count(`select count(*) as n from public.live_class_recordings_safe`));
  assert.equal(view, 0, "waiting student must not see recordings");
});

await test("unauthorized student of another class/org cannot access the recording", async () => {
  const view = await asRole("authenticated", S2, () =>
    count(`select count(*) as n from public.live_class_recordings_safe`));
  assert.equal(view, 0, "cross-org student must see nothing");
  const base = await asRole("authenticated", S2, () =>
    count(`select count(*) as n from public.live_class_recordings`));
  assert.equal(base, 0);
});

await test("other-org teacher cannot read the recording base table", async () => {
  const n = await asRole("authenticated", T2, () =>
    count(`select count(*) as n from public.live_class_recordings`));
  assert.equal(n, 0, "cross-org recording access must be hidden");
});

await test("student without verified attendance loses safe-view access", async () => {
  await db.query(`delete from public.live_class_attendance where participant_id = '${PT_S1}'`);
  const n = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_recordings_safe`));
  assert.equal(n, 0, "no attendance → no recording");
  await db.query(
    `insert into public.live_class_attendance (class_id, participant_id, joins, total_seconds, first_joined_at)
     values ('${CLASS1}', '${PT_S1}', 1, 600, now())`);
});

await test("removed participant loses safe-view access even with prior attendance", async () => {
  await db.query(`update public.live_class_participants set status = 'removed' where id = '${PT_S1}'`);
  const n = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_recordings_safe`));
  assert.equal(n, 0, "removed participant must not retain recording access");
  await db.query(`update public.live_class_participants set status = 'admitted' where id = '${PT_S1}'`);
});

await test("attendance rows stay teacher-only (student privacy)", async () => {
  const n = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_attendance`));
  assert.equal(n, 0, "students must not read attendance records");
  const t = await asRole("authenticated", T1, () =>
    count(`select count(*) as n from public.live_class_attendance`));
  assert.equal(t, 1);
});

/* ══════════════════════════════════════════════════════════════════════ */
console.log("\norg isolation, invitations, chat & history");

await test("teacher sees only their own organization's classes", async () => {
  const rows = await asRole("authenticated", T1, () =>
    db.query(`select id from public.live_classes`));
  assert.deepEqual(rows.rows.map((r) => r.id), [CLASS1]);
});

await test("student sees only classes they participate in", async () => {
  const rows = await asRole("authenticated", S2, () =>
    db.query(`select id from public.live_classes`));
  assert.deepEqual(rows.rows.map((r) => r.id), [CLASS2]);
});

await test("students cannot read invitation tokens via RLS", async () => {
  const n = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_invitations`));
  assert.equal(n, 0, "invitation rows must be teacher-only");
  const t = await asRole("authenticated", T1, () =>
    count(`select count(*) as n from public.live_class_invitations`));
  assert.equal(t, 1);
});

await test("chat history is isolated to class participants", async () => {
  const s1 = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(s1, 1);
  const s2 = await asRole("authenticated", S2, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(s2, 0, "other-class student must not read this chat");
});

await test("whiteboard documents are isolated to class participants", async () => {
  const s1 = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(s1, 1);
  const s2 = await asRole("authenticated", S2, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(s2, 0);
});

await test("class events/audit stay teacher-only", async () => {
  const s1 = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_events`));
  assert.equal(s1, 0);
  const t1 = await asRole("authenticated", T1, () =>
    count(`select count(*) as n from public.live_class_events`));
  assert.equal(t1, 1);
});

await test("removed participant loses class visibility", async () => {
  await db.query(`update public.live_class_participants set status = 'removed' where id = '${PT_S1}'`);
  const n = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_classes`));
  assert.equal(n, 0, "removed participant must not see the class");
  await db.query(`update public.live_class_participants set status = 'admitted' where id = '${PT_S1}'`);
});

/* ══════════════════════════════════════════════════════════════════════ */
console.log("\ncorrection 4 — composite FK same-class integrity");

await test("message with a participant from ANOTHER class is rejected", () =>
  rejects(
    `insert into public.live_class_messages (class_id, participant_id, body)
     values ('${CLASS1}', '${PT_S2}', 'spoof')`, [], /foreign key|violates/));

await test("attendance with a participant from ANOTHER class is rejected", () =>
  rejects(
    `insert into public.live_class_attendance (class_id, participant_id, joins)
     values ('${CLASS2}', '${PT_S1}', 1)`, [], /foreign key|violates/));

await test("event with a participant from ANOTHER class is rejected", () =>
  rejects(
    `insert into public.live_class_events (class_id, participant_id, event)
     values ('${CLASS1}', '${PT_S2}', 'spoof')`, [], /foreign key|violates/));

await test("credential with a participant from ANOTHER class is rejected", () =>
  rejects(
    `insert into public.live_class_participant_credentials (participant_id, class_id)
     values ('${PT_S2}', '${CLASS1}')`, [], /foreign key|violates/));

await test("event with NULL participant is allowed (MATCH SIMPLE)", async () => {
  await db.query(
    `insert into public.live_class_events (class_id, participant_id, event)
     values ('${CLASS1}', NULL, 'room_note')`);
  await db.query(`delete from public.live_class_events where participant_id is null`);
});

/* ══════════════════════════════════════════════════════════════════════ */
console.log("\ncorrection A — safe view: reads work, write surface is closed");

await test("authorized student SELECT from the safe view returns their classmates", async () => {
  const rows = await asRole("authenticated", S1, () =>
    db.query(`select display_name, is_self from public.live_class_participants_safe where class_id = '${CLASS1}'`));
  assert.ok(rows.rows.length >= 3, `expected classmates, got ${rows.rows.length}`);
  assert.ok(rows.rows.some((r) => r.is_self === true));
});

await test("authenticated INSERT through the safe view is denied", async () => {
  const before = await count(`select count(*) as n from public.live_class_participants`);
  await asRole("authenticated", T1, () =>
    rejects(
      `insert into public.live_class_participants_safe (class_id, display_name)
       values ('${CLASS1}', 'Intruder')`, [], /permission denied/));
  const after = await count(`select count(*) as n from public.live_class_participants`);
  assert.equal(after, before, "no participant row may appear from a view write");
});

await test("authenticated UPDATE through the safe view is denied", () =>
  asRole("authenticated", T1, () =>
    rejects(
      `update public.live_class_participants_safe set display_name = 'Hacked' where id = '${PT_S1}'`,
      [], /permission denied/)));

await test("authenticated DELETE through the safe view is denied", () =>
  asRole("authenticated", T1, () =>
    rejects(
      `delete from public.live_class_participants_safe where id = '${PT_X1}'`,
      [], /permission denied/)));

await test("anon INSERT through the safe view is denied", () =>
  asRole("anon", null, () =>
    rejects(
      `insert into public.live_class_participants_safe (class_id, display_name)
       values ('${CLASS1}', 'X')`, [], /permission denied/)));

await test("anon UPDATE through the safe view is denied", () =>
  asRole("anon", null, () =>
    rejects(`update public.live_class_participants_safe set display_name = 'X'`, [], /permission denied/)));

await test("anon DELETE through the safe view is denied", () =>
  asRole("anon", null, () =>
    rejects(`delete from public.live_class_participants_safe`, [], /permission denied/)));

await test("anon cannot even SELECT from the safe view", () =>
  asRole("anon", null, () =>
    rejects(`select * from public.live_class_participants_safe`, [], /permission denied/)));

/* ══════════════════════════════════════════════════════════════════════ */
console.log("\ncorrection B — SECURITY DEFINER helpers are self-scoped probes only");

await test("student probing an unrelated class with is_live_class_participant → false", async () => {
  const r = await asRole("authenticated", S1, () =>
    one(`select public.is_live_class_participant('${CLASS2}') as v`));
  assert.equal(r.v, false, "unrelated class must yield false, not data");
});

await test("student probing an unrelated class with has_attended_live_class → false", async () => {
  const r = await asRole("authenticated", S1, () =>
    one(`select public.has_attended_live_class('${CLASS2}') as v`));
  assert.equal(r.v, false, "attendance of another class must yield false");
});

await test("teacher probing another org with can_teach_live_class → false", async () => {
  const r = await asRole("authenticated", T1, () =>
    one(`select public.can_teach_live_class('${ORG2}') as v`));
  assert.equal(r.v, false, "cross-org teacher probe must yield false");
});

await test("random uuid probes yield false (no class/org existence oracle)", async () => {
  const rnd = "99999999-9999-4999-8999-999999999999";
  const a = await asRole("authenticated", S1, () =>
    one(`select public.is_live_class_participant('${rnd}') as v`));
  const b = await asRole("authenticated", S1, () =>
    one(`select public.has_attended_live_class('${rnd}') as v`));
  const c = await asRole("authenticated", T1, () =>
    one(`select public.can_teach_live_class('${rnd}') as v`));
  assert.equal(a.v, false);
  assert.equal(b.v, false);
  assert.equal(c.v, false);
});

await test("helpers return boolean scalars only (never row data)", async () => {
  const r = await asRole("authenticated", S1, () =>
    one(`select pg_typeof(public.is_live_class_participant('${CLASS1}'))::text as t`));
  assert.equal(r.t, "boolean");
});

await test("student's own-class probe still answers correctly (RLS evaluation intact)", async () => {
  const r = await asRole("authenticated", S1, () =>
    one(`select public.is_live_class_participant('${CLASS1}') as v`));
  assert.equal(r.v, true, "legitimate RLS evaluation must keep working");
  const t = await asRole("authenticated", T1, () =>
    one(`select public.can_teach_live_class('${ORG1}') as v`));
  assert.equal(t.v, true);
});

/* ══════════════════════════════════════════════════════════════════════ */
console.log("\ncorrection C — credential isolation & service-role operations");

await test("teacher cannot SELECT * from the credential table", () =>
  asRole("authenticated", T1, () =>
    rejects(`select * from public.live_class_participant_credentials`, [], /permission denied/)));

await test("service_role can insert chat messages (server chat route)", async () => {
  await asRole("service_role", null, () =>
    db.query(
      `insert into public.live_class_messages (class_id, participant_id, body)
       values ('${CLASS1}', '${PT_T1}', 'server-side ok')`));
  const n = await count(`select count(*) as n from public.live_class_messages where body = 'server-side ok'`);
  assert.equal(n, 1);
  await db.query(`delete from public.live_class_messages where body = 'server-side ok'`);
});

/* ══════════════════════════════════════════════════════════════════════ */
console.log("\nfinal correction 2 — invited/waiting blocked from live chat & whiteboard");

await test("invited student can still see the class (invitation access)", async () => {
  const n = await asRole("authenticated", SI, () =>
    count(`select count(*) as n from public.live_classes`));
  assert.equal(n, 1, "invited students keep class/invitation visibility");
});

await test("invited student cannot read chat messages", async () => {
  const n = await asRole("authenticated", SI, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(n, 0, "invited must be denied live chat");
});

await test("invited student cannot read whiteboard content", async () => {
  const n = await asRole("authenticated", SI, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(n, 0, "invited must be denied whiteboard");
});

await test("waiting student cannot read chat messages", async () => {
  const n = await asRole("authenticated", SW, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(n, 0, "waiting must be denied live chat");
});

await test("waiting student cannot read whiteboard content", async () => {
  const n = await asRole("authenticated", SW, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(n, 0, "waiting must be denied whiteboard");
});

await test("invited student cannot write to chat", () =>
  asRole("authenticated", SI, () =>
    rejects(
      `insert into public.live_class_messages (class_id, participant_id, body)
       values ('${CLASS1}', '${PT_SI}', 'sneak')`, [], /permission denied/)));

await test("waiting student cannot write to chat", () =>
  asRole("authenticated", SW, () =>
    rejects(
      `insert into public.live_class_messages (class_id, participant_id, body)
       values ('${CLASS1}', '${PT_SW}', 'sneak')`, [], /permission denied/)));

await test("waiting student cannot write to the whiteboard", () =>
  asRole("authenticated", SW, () =>
    rejects(
      `insert into public.live_class_whiteboard_documents (class_id, page, document)
       values ('${CLASS1}', 2, '{"strokes":[]}')`, [], /permission denied/)));

await test("admitted student has no direct DB write (server-route mediated)", () =>
  asRole("authenticated", S1, () =>
    rejects(
      `insert into public.live_class_messages (class_id, participant_id, body)
       values ('${CLASS1}', '${PT_S1}', 'client-write')`, [], /permission denied/)));

await test("former participant (left) has NO live chat/whiteboard while class runs", async () => {
  await db.query(`update public.live_class_participants set status = 'left' where id = '${PT_S1}'`);
  const chat = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(chat, 0, "left participant gets no live chat during the class");
  const board = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(board, 0, "left participant gets no live whiteboard during the class");
});

await test("former participant gains READ-ONLY history after the class ends", async () => {
  await db.query(`update public.live_classes set status = 'completed' where id = '${CLASS1}'`);
  const chat = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(chat, 1, "historical chat read after completion");
  const board = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(board, 1, "historical whiteboard read after completion");
});

await test("former participant still cannot WRITE after the class ends", () =>
  asRole("authenticated", S1, () =>
    rejects(
      `insert into public.live_class_messages (class_id, participant_id, body)
       values ('${CLASS1}', '${PT_S1}', 'post-class write')`, [], /permission denied/)));

await test("removed participant gets NO historical access (even after class ends)", async () => {
  await db.query(`update public.live_class_participants set status = 'removed' where id = '${PT_S1}'`);
  const chat = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(chat, 0, "removed participants are revoked from history too");
  await db.query(`update public.live_class_participants set status = 'admitted' where id = '${PT_S1}'`);
  await db.query(`update public.live_classes set status = 'live' where id = '${CLASS1}'`);
});

await test("admitted participant CAN use chat and whiteboard while class is live", async () => {
  const cls = await one(`select status from public.live_classes where id = '${CLASS1}'`);
  assert.equal(cls.status, "live", "precondition: class must be live");
  const chat = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(chat, 1, "admitted + live → chat readable");
  const board = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(board, 1, "admitted + live → whiteboard readable");
});

await test("admitted participant CANNOT access chat/whiteboard when class is scheduled", async () => {
  await db.query(`update public.live_classes set status = 'scheduled' where id = '${CLASS1}'`);
  const chat = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(chat, 0, "scheduled class → no live chat even for admitted");
  const board = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(board, 0, "scheduled class → no whiteboard even for admitted");
  await db.query(`update public.live_classes set status = 'live' where id = '${CLASS1}'`);
});

await test("admitted participant CANNOT access chat/whiteboard when class is completed", async () => {
  await db.query(`update public.live_classes set status = 'completed' where id = '${CLASS1}'`);
  const chat = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(chat, 0, "completed class → admitted loses live chat");
  const board = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(board, 0, "completed class → admitted loses live whiteboard");
  await db.query(`update public.live_classes set status = 'live' where id = '${CLASS1}'`);
});

await test("admitted participant CANNOT access chat/whiteboard when class is cancelled", async () => {
  await db.query(`update public.live_classes set status = 'cancelled' where id = '${CLASS1}'`);
  const chat = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(chat, 0, "cancelled class → no live chat");
  const board = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(board, 0, "cancelled class → no whiteboard");
  await db.query(`update public.live_classes set status = 'live' where id = '${CLASS1}'`);
});

await test("left participant retains historical read after CANCELLATION (and cannot write)", async () => {
  await db.query(`update public.live_class_participants set status = 'left' where id = '${PT_S1}'`);
  await db.query(`update public.live_classes set status = 'cancelled' where id = '${CLASS1}'`);
  const chat = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(chat, 1, "history read after cancellation");
  const board = await asRole("authenticated", S1, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(board, 1, "history read after cancellation");
  await asRole("authenticated", S1, () =>
    rejects(
      `insert into public.live_class_messages (class_id, participant_id, body)
       values ('${CLASS1}', '${PT_S1}', 'cancelled-class write')`, [], /permission denied/));
  await db.query(`update public.live_class_participants set status = 'admitted' where id = '${PT_S1}'`);
  await db.query(`update public.live_classes set status = 'live' where id = '${CLASS1}'`);
});

await test("teachers retain chat/whiteboard management when class is completed", async () => {
  await db.query(`update public.live_classes set status = 'completed' where id = '${CLASS1}'`);
  const chat = await asRole("authenticated", T1, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.ok(chat >= 1, "teacher manages chat regardless of lifecycle");
  const board = await asRole("authenticated", T1, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.ok(board >= 1, "teacher manages whiteboard regardless of lifecycle");
  await db.query(`update public.live_classes set status = 'live' where id = '${CLASS1}'`);
});

await test("teachers retain chat and whiteboard management access", async () => {
  const chat = await asRole("authenticated", T1, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.ok(chat >= 1, "teacher reads chat");
  const board = await asRole("authenticated", T1, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.ok(board >= 1, "teacher reads whiteboard");
});

await test("cross-org student stays blocked from chat and whiteboard", async () => {
  const chat = await asRole("authenticated", S2, () =>
    count(`select count(*) as n from public.live_class_messages`));
  assert.equal(chat, 0);
  const board = await asRole("authenticated", S2, () =>
    count(`select count(*) as n from public.live_class_whiteboard_documents`));
  assert.equal(board, 0);
});

/* ══════════════════════════════════════════════════════════════════════ */
console.log("\nservice role (server routes) retains full operational access");

await test("service_role can read credentials (join/token routes)", async () => {
  const n = await asRole("service_role", null, () =>
    count(`select count(*) as n from public.live_class_participant_credentials`));
  assert.equal(n, 2);
});

await test("service_role can write participant state (server-validated moderation)", async () => {
  await asRole("service_role", null, () =>
    db.query(`update public.live_class_participants set hand_raised = true where id = '${PT_S1}'`));
  await db.query(`update public.live_class_participants set hand_raised = false where id = '${PT_S1}'`);
});

console.log(`\nlive-class RLS: ${n} authorization tests passed${process.exitCode ? " (FAILURES ABOVE)" : ""}`);
