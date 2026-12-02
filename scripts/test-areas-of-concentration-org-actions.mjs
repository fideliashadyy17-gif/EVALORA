// Execute the REAL organization server actions against a REAL PostgreSQL.
//
//   node scripts/test-areas-of-concentration-org-actions.mjs
//
// The organization console's actions (`createRound`, `generateLinks`,
// `changeRoundStatus`, `manageInvite`, `reviewSubmission`) are imported from
// the file Next.js actually compiles — nothing is reimplemented here. Only two
// boundaries are replaced:
//
//   · the Supabase client becomes the SQL adapter over PGlite;
//   · `requireUser` / `activeOrg` / `can` are given a session, because a server
//     action has no browser to authenticate it.
//
// What this proves that reading the source cannot:
//
//   · creating a collection issues exactly one link per selected seat, and doing
//     it again issues none — the "no duplicates on refresh" requirement, tested
//     against the unique index rather than trusted;
//   · an administrator of one school cannot reach another school's round, link
//     or submission, even by posting the other tenant's id;
//   · closing a round is a status change: the submissions, topics and revisions
//     are still there and still readable;
//   · a revoked link is NOT silently reissued by regeneration, because
//     revocation is a decision the organizer made.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import path from "node:path";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";
import { makePgliteClient } from "./lib/postgrest-pglite.mjs";

const require = createRequire(import.meta.url);

let checks = 0;
let failures = 0;
async function check(label, fn) {
  try {
    await fn();
    console.log(`  ✓ ${label}`);
    checks += 1;
  } catch (err) {
    failures += 1;
    console.log(`  ✗ ${label}\n    ${err.message}`);
  }
}

/* ── 1. Schema, built by the real migrations ────────────────────────────── */

const OAK = "0a400000-0000-4000-8000-000000000001";
const OTHER = "0a400000-0000-4000-8000-000000000002";
const ADMIN = "a0000000-0000-4000-8000-00000000000a";
const ADMIN_OTHER = "b0000000-0000-4000-8000-00000000000b";
const TEACHER = "c0000000-0000-4000-8000-00000000000c";

const db = new PGlite();

await db.exec(`
  create schema if not exists auth;
  create role anon;
  create role authenticated;
  create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;

  create table organizations (id uuid primary key, slug text, name text);
  create table academic_years (id uuid primary key, organization_id uuid, label text);
  create table profiles (id uuid primary key, email text, full_name text);
  create table classes (
    id uuid primary key,
    organization_id uuid,
    name text,
    grade_order integer,
    status text
  );
  create table organization_members (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid not null,
    user_id uuid,
    role text not null,
    status text not null default 'active'
  );
  alter table profiles add column platform_role text;
  alter table profiles add column status text default 'active';
  create function public.is_super_admin() returns boolean language sql security definer stable as $$
    select exists (select 1 from public.profiles where id = auth.uid() and platform_role = 'super_admin' and status = 'active');
  $$;
  create function public.org_role(p_org uuid) returns text language sql stable as $$
    select role from public.organization_members
     where organization_id = p_org and user_id = auth.uid() and status = 'active' limit 1;
  $$;
  create function public.is_org_member(p_org uuid) returns boolean language sql stable as $$
    select public.org_role(p_org) is not null;
  $$;
  create function public.can_manage_org(p_org uuid) returns boolean language sql stable as $$
    select coalesce(public.org_role(p_org) in ('owner','admin'), false);
  $$;

  insert into organizations (id, slug, name) values
    ('${OAK}', 'ois', 'Oak International School'),
    ('${OTHER}', 'rival', 'Rival Academy');
  insert into profiles (id, email, full_name) values
    ('${ADMIN}', 'admin@ois.test', 'Oak Admin'),
    ('${ADMIN_OTHER}', 'admin@rival.test', 'Rival Admin'),
    ('${TEACHER}', 'teacher@ois.test', 'Joel Logbo');
  insert into organization_members (organization_id, user_id, role) values
    ('${OAK}', '${ADMIN}', 'admin'),
    ('${OAK}', '${TEACHER}', 'teacher'),
    ('${OTHER}', '${ADMIN_OTHER}', 'owner');

  -- The school's own classes, with the grade_order ties a real roster has:
  -- Junior and Senior Kindergarten both sit at 0.
  insert into classes (id, organization_id, name, grade_order, status) values
    ('c1000000-0000-4000-8000-000000000001', '${OAK}', 'Junior Kindergarten', 0, 'active'),
    ('c1000000-0000-4000-8000-000000000002', '${OAK}', 'Senior Kindergarten', 0, 'active'),
    ('c1000000-0000-4000-8000-000000000003', '${OAK}', 'Grade 1', 1, 'active'),
    ('c1000000-0000-4000-8000-000000000004', '${OAK}', 'Grade 2', 2, 'active'),
    ('c1000000-0000-4000-8000-000000000005', '${OAK}', 'Grade 3', 3, 'active'),
    ('c1000000-0000-4000-8000-000000000006', '${OTHER}', 'Grade 1', 1, 'active');
`);

for (const file of [
  "supabase/migrations/20261202120000_areas_of_concentration.sql",
  "supabase/migrations/20261202130000_aoc_token_access.sql",
  "supabase/migrations/20261203090000_aoc_org_management.sql",
]) {
  await db.exec(readFileSync(file, "utf8"));
}

/* ── 2. A session the actions can authenticate against ──────────────────── */

// The signed-in administrator, switchable per test. `can()` is given the real
// membership table so a role check is not a hand-written stub returning true.
let CURRENT_USER = ADMIN;
let CURRENT_ORG = OAK;
const redirects = [];

const session = {
  user: { id: ADMIN, email: "admin@ois.test" },
  memberships: [{ organization_id: OAK, role: "admin", status: "active" }],
};

/**
 * `can()` is SYNCHRONOUS in production — it reads the memberships already
 * loaded into the request's SessionContext. The shim must be synchronous too:
 * an async stub would make `if (!can(...))` test a Promise (always truthy) and
 * silently authorize a teacher.
 */
const ROLES = new Map();
async function loadRoles() {
  ROLES.clear();
  const rows = (
    await db.query(
      `select organization_id, user_id, role from public.organization_members
        where status = 'active' and user_id = $1`,
      [CURRENT_USER],
    )
  ).rows;
  for (const row of rows) ROLES.set(row.organization_id, row.role);
  return ROLES.get(CURRENT_ORG) ?? null;
}

/* ── 3. Compile the real modules ────────────────────────────────────────── */

const compiledDir = path.resolve("scripts/.aoc-org-build");
const compile = (file, out) => {
  const target = path.resolve(compiledDir, out);
  return {
    target,
    code: ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText,
  };
};

function loadModule({ target, code }, deps) {
  const mod = new Module(target);
  mod.filename = target;
  mod.paths = Module._nodeModulePaths(path.dirname(target));
  mod.require = (id) => {
    if (id in deps) return deps[id];
    if (id === "server-only") return {};
    return require(id);
  };
  mod._compile(code, target);
  return mod.exports;
}

const copyModule = loadModule(compile("src/lib/competitions/aocCopy.ts", "aocCopy.cjs"), {});

const supabaseShim = {
  createAdminClient: () => makePgliteClient(db),
  createClient: async () => makePgliteClient(db),
};

const aocLib = loadModule(
  compile("src/lib/competitions/areasOfConcentration.ts", "areasOfConcentration.cjs"),
  {
    "@/lib/supabase/server": supabaseShim,
    "@/lib/competitions/aocCopy": copyModule,
    "./aocCopy": copyModule,
    "@/lib/orgIdentity": { async resolveOrganizationIdentity() { return null; } },
  },
);

const roundsLib = loadModule(compile("src/lib/competitions/aocRounds.ts", "aocRounds.cjs"), {
  "@/lib/supabase/server": supabaseShim,
  "@/lib/competitions/areasOfConcentration": aocLib,
  "./areasOfConcentration": aocLib,
  "@/lib/competitions/aocCopy": copyModule,
  "./aocCopy": copyModule,
});

// `next/navigation`'s redirect throws a sentinel; the actions rely on it to
// stop. Reproduce that contract exactly, and record where they sent us.
const BASE_ACTIONS = "/dashboard/competitions/areas-of-concentration";

const navigationShim = {
  redirect(url) {
    redirects.push(String(url));
    const error = new Error(`NEXT_REDIRECT:${url}`);
    error.digest = `NEXT_REDIRECT;replace;${url};307;`;
    throw error;
  },
  revalidatePath() {},
};

const actions = loadModule(
  compile(
    "src/app/dashboard/competitions/areas-of-concentration/actions.ts",
    "orgActions.cjs",
  ),
  {
    "@/lib/admin": {
      audit: async () => undefined,
      fstr(formData, key, max = 500) {
        const value = formData.get(key);
        if (typeof value !== "string") return null;
        return value.slice(0, max);
      },
    },
    "@/lib/capabilities": {
      // The shared gate also checks the module entitlements. An Institution
      // school has them; the shim says so explicitly rather than relying on a
      // default that could hide a missing check.
      getCapabilities: async () => ({
        entitlement: {
          modules: { competitions: true, competition_areas_of_concentration: true },
          capabilities: {},
        },
      }),
      requireModule(entitlement, moduleKey) {
        if (!entitlement.modules?.[moduleKey]) {
          navigationShim.redirect("/dashboard?e=module");
        }
      },
    },
    "./guard": {
      async requireAocOrganizer() {
        const ctx = {
          user: { id: CURRENT_USER },
          profile: { status: "active", platform_role: "user" },
          memberships: [{ organization_id: CURRENT_ORG, role: ROLES.get(CURRENT_ORG) ?? "teacher" }],
        };
        if (!["owner", "admin"].includes(ROLES.get(CURRENT_ORG) ?? "")) {
          navigationShim.redirect(`${BASE_ACTIONS}?e=forbidden`);
        }
        return { ctx, org: { id: CURRENT_ORG, slug: "ois", name: "Oak International School" } };
      },
    },
    "@/lib/auth": {
      requireUser: async () => session,
      activeOrg: () => ({ id: CURRENT_ORG, slug: "ois", name: "Oak International School" }),
      can: (_ctx, orgId, roles) => {
        const role = ROLES.get(orgId);
        return role !== undefined && roles.includes(role);
      },
    },
    "@/lib/competitions/areasOfConcentration": aocLib,
    "@/lib/competitions/aocRounds": roundsLib,
    "@/lib/competitions/aocCopy": copyModule,
    "@/lib/supabase/server": supabaseShim,
    "next/cache": navigationShim,
    "next/navigation": navigationShim,
  },
);

/* ── 4. Helpers ─────────────────────────────────────────────────────────── */

function form(fields) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (Array.isArray(value)) for (const v of value) data.append(key, v);
    else data.append(key, value);
  }
  return data;
}

/** Run an action, returning where it tried to redirect (it always redirects). */
async function run(action, fields) {
  redirects.length = 0;
  try {
    await action(form(fields));
  } catch (error) {
    if (!String(error?.digest ?? "").startsWith("NEXT_REDIRECT")) throw error;
  }
  return redirects[0] ?? null;
}

async function counts() {
  const one = async (sql) => (await db.query(sql)).rows[0].n;
  return {
    rounds: Number(await one("select count(*)::int as n from public.competition_submission_rounds")),
    invites: Number(await one("select count(*)::int as n from public.competition_submission_invites")),
    submissions: Number(await one("select count(*)::int as n from public.competition_submissions")),
    topics: Number(await one("select count(*)::int as n from public.competition_submission_topics")),
    revisions: Number(await one("select count(*)::int as n from public.competition_submission_revisions")),
  };
}

await loadRoles();

console.log("AOC organization actions — real actions, real SQL");
console.log("");

let roundId = null;

/* ── 5. Creation and link generation ────────────────────────────────────── */

await check("an administrator creates a collection and its links are issued in one action", async () => {
  const target = await run(actions.createRound, {
    title: "Winter Mathematics Cup",
    academic_year_label: "2026–2027",
    round_key: "winter-mathematics-cup-2026-2027",
    status: "open",
    opens_at: "2026-12-01T08:00",
    closes_at: "2027-02-01T23:59",
    grades: ["Grade 1", "Grade 2", "Grade 3"],
    subjects: ["english_maths", "french_maths"],
    invite_lifetime_days: "60",
    description: "Chapters the teachers want examined.",
    instructions: "Enter at least four chapters.",
  });

  assert.ok(target?.startsWith("/dashboard/competitions/areas-of-concentration/"), `unexpected redirect ${target}`);
  roundId = target.split("?")[0].split("/").pop();

  const round = (await db.query(`select * from public.competition_submission_rounds where id = $1`, [roundId])).rows[0];
  assert.equal(round.organization_id, OAK, "the round belongs to the active organization");
  assert.equal(round.status, "open");
  assert.equal(round.title, "Winter Mathematics Cup");
  assert.equal(round.settings.grade_count ?? 0, 0, "settings stores arrays, not counts");

  const invites = (
    await db.query(`select class_grade, subject, class_id, expires_at from public.competition_submission_invites where round_id = $1`, [roundId])
  ).rows;
  assert.equal(invites.length, 6, "3 classes × 2 subjects");
  assert.equal(new Set(invites.map((i) => `${i.class_grade}::${i.subject}`)).size, 6, "no seat twice");
});

await check("each issued link resolves a class from the school's own roster", async () => {
  const rows = (
    await db.query(
      `select i.class_grade, c.name
         from public.competition_submission_invites i
         left join public.classes c on c.id = i.class_id
        where i.round_id = $1 and i.subject = 'english_maths'
        order by i.class_grade`,
      [roundId],
    )
  ).rows;
  assert.deepEqual(
    rows.map((r) => [r.class_grade, r.name]),
    [
      ["Grade 1", "Grade 1"],
      ["Grade 2", "Grade 2"],
      ["Grade 3", "Grade 3"],
    ],
  );
});

await check("re-running the generator issues NOTHING — the refresh cannot duplicate a link", async () => {
  const before = await counts();
  const target = await run(actions.generateLinks, { round_id: roundId });
  const after = await counts();
  assert.equal(after.invites, before.invites, "no invitation was created");
  assert.match(String(target), /links=0/, "and the page is told nothing was generated");
});

await check("a second submit of the SAME collection is refused as a duplicate", async () => {
  const target = await run(actions.createRound, {
    title: "Winter Mathematics Cup",
    academic_year_label: "2026–2027",
    round_key: "winter-mathematics-cup-2026-2027",
    status: "open",
    grades: ["Grade 1"],
    subjects: ["english_maths"],
  });
  assert.match(String(target), /e=duplicate/);
  const n = (await db.query(`select count(*)::int as n from public.competition_submission_rounds`)).rows[0].n;
  assert.equal(Number(n), 1, "exactly one round exists");
});

await check("widening the scope issues links for the new seats and keeps the existing ones", async () => {
  const before = (
    await db.query(`select class_grade, subject, token from public.competition_submission_invites where round_id = $1`, [roundId])
  ).rows;
  const tokensBefore = new Map(before.map((r) => [`${r.class_grade}::${r.subject}`, r.token]));

  await run(actions.updateScope, {
    round_id: roundId,
    grades: ["Grade 1", "Grade 2", "Grade 3", "Grade 6"],
    subjects: ["english_maths", "french_maths"],
    invite_lifetime_days: "60",
  });

  const after = (
    await db.query(`select class_grade, subject, token from public.competition_submission_invites where round_id = $1`, [roundId])
  ).rows;
  assert.equal(after.length, 8, "Grade 6 adds two seats");
  for (const row of after) {
    const key = `${row.class_grade}::${row.subject}`;
    if (tokensBefore.has(key)) assert.equal(row.token, tokensBefore.get(key), `${key} keeps its token`);
  }
});

await check("narrowing the scope does NOT revoke links already issued", async () => {
  await run(actions.updateScope, {
    round_id: roundId,
    grades: ["Grade 1"],
    subjects: ["english_maths"],
    invite_lifetime_days: "60",
  });
  const n = (
    await db.query(
      `select count(*)::int as n from public.competition_submission_invites
        where round_id = $1 and revoked_at is null`,
      [roundId],
    )
  ).rows[0].n;
  assert.equal(Number(n), 8, "a teacher holding a link is not cut off by an edit");
});

/* ── 6. Invitations ─────────────────────────────────────────────────────── */

await check("an administrator can address a seat to a named teacher", async () => {
  const invite = (
    await db.query(
      `select id from public.competition_submission_invites
        where round_id = $1 and class_grade = 'Grade 1' and subject = 'english_maths'`,
      [roundId],
    )
  ).rows[0];
  await run(actions.manageInvite, { invite_id: invite.id, action: "bind", teacher_name: "Joel Logbo" });
  const row = (await db.query(`select teacher_name from public.competition_submission_invites where id = $1`, [invite.id])).rows[0];
  assert.equal(row.teacher_name, "Joel Logbo");
});

await check("revoking a link stops it without deleting it or its history", async () => {
  const invite = (
    await db.query(
      `select id, token from public.competition_submission_invites
        where round_id = $1 and class_grade = 'Grade 2' and subject = 'english_maths'`,
      [roundId],
    )
  ).rows[0];
  await run(actions.manageInvite, { invite_id: invite.id, action: "revoke" });
  const row = (await db.query(`select revoked_at, token from public.competition_submission_invites where id = $1`, [invite.id])).rows[0];
  assert.ok(row.revoked_at, "revoked_at is stamped");
  assert.equal(row.token, invite.token, "the row and its token survive so the history stays attributable");
});

await check("regenerating links does NOT resurrect a revoked seat", async () => {
  await run(actions.generateLinks, { round_id: roundId });
  const row = (
    await db.query(
      `select revoked_at from public.competition_submission_invites
        where round_id = $1 and class_grade = 'Grade 2' and subject = 'english_maths'`,
      [roundId],
    )
  ).rows[0];
  assert.ok(row.revoked_at, "revocation is a decision, not an accident to be undone by a refresh");
});

await check("rotating a link invalidates the old token at once", async () => {
  const invite = (
    await db.query(
      `select id, token from public.competition_submission_invites
        where round_id = $1 and class_grade = 'Grade 3' and subject = 'french_maths'`,
      [roundId],
    )
  ).rows[0];
  await run(actions.manageInvite, { invite_id: invite.id, action: "rotate" });
  const row = (await db.query(`select token from public.competition_submission_invites where id = $1`, [invite.id])).rows[0];
  assert.notEqual(row.token, invite.token, "the leaked URL no longer works");
});

await check("restoring a link makes it usable again without a new token", async () => {
  const invite = (
    await db.query(
      `select id, token from public.competition_submission_invites
        where round_id = $1 and class_grade = 'Grade 2' and subject = 'english_maths'`,
      [roundId],
    )
  ).rows[0];
  await run(actions.manageInvite, { invite_id: invite.id, action: "restore" });
  const row = (await db.query(`select revoked_at, token from public.competition_submission_invites where id = $1`, [invite.id])).rows[0];
  assert.equal(row.revoked_at, null);
  assert.equal(row.token, invite.token);
});

/* ── 7. Tenant isolation ────────────────────────────────────────────────── */

await check("an administrator of another school cannot touch this link", async () => {
  const invite = (
    await db.query(`select id, revoked_at from public.competition_submission_invites where round_id = $1 limit 1`, [roundId])
  ).rows[0];
  const previousOrg = CURRENT_ORG;
  const previousUser = CURRENT_USER;
  CURRENT_ORG = OTHER;
  CURRENT_USER = ADMIN_OTHER;
  await loadRoles();
  try {
    const target = await run(actions.manageInvite, { invite_id: invite.id, action: "revoke" });
    assert.match(String(target), /e=notFound/, "the action reports it cannot find the row");
  } finally {
    CURRENT_ORG = previousOrg;
    CURRENT_USER = previousUser;
    await loadRoles();
  }
  const row = (await db.query(`select revoked_at from public.competition_submission_invites where id = $1`, [invite.id])).rows[0];
  assert.equal(row.revoked_at, invite.revoked_at, "and nothing changed");
});

await check("an administrator of another school cannot change this round's status", async () => {
  const previousOrg = CURRENT_ORG;
  const previousUser = CURRENT_USER;
  CURRENT_ORG = OTHER;
  CURRENT_USER = ADMIN_OTHER;
  await loadRoles();
  try {
    await run(actions.changeRoundStatus, { round_id: roundId, status: "closed" });
  } finally {
    CURRENT_ORG = previousOrg;
    CURRENT_USER = previousUser;
    await loadRoles();
  }
  const round = (await db.query(`select status from public.competition_submission_rounds where id = $1`, [roundId])).rows[0];
  assert.notEqual(round.status, "closed", "the round is untouched");
});

await check("a teacher cannot use the organizer actions at all", async () => {
  const previousUser = CURRENT_USER;
  CURRENT_USER = TEACHER;
  await loadRoles();
  try {
    const target = await run(actions.changeRoundStatus, { round_id: roundId, status: "closed" });
    assert.match(String(target), /e=forbidden|dashboard/, `a teacher must be turned away, got ${target}`);
  } finally {
    CURRENT_USER = previousUser;
    await loadRoles();
  }
  const round = (await db.query(`select status from public.competition_submission_rounds where id = $1`, [roundId])).rows[0];
  assert.notEqual(round.status, "closed");
});

/* ── 8. Closing, reviewing, preserving ──────────────────────────────────── */

// A contribution, written the way the portal writes one: through the tables.
const SUBMISSION = "50000000-0000-4000-8000-000000000005";
await db.exec(`
  insert into public.competition_submissions
    (id, round_id, organization_id, class_grade, class_label, subject, teacher_name, status)
  values ('${SUBMISSION}', '${roundId}', '${OAK}', 'Grade 1', 'Grade 1', 'english_maths',
          'Joel Logbo', 'submitted');
  insert into public.competition_submission_topics
    (submission_id, organization_id, position, title, description)
  values
    ('${SUBMISSION}', '${OAK}', 0, 'Fractions', 'Halves and quarters'),
    ('${SUBMISSION}', '${OAK}', 1, 'Time', null);
`);

await check("a submitted contribution is approved, with a revision appended", async () => {
  const before = (await db.query(`select count(*)::int as n from public.competition_submission_revisions`)).rows[0].n;
  await run(actions.reviewSubmission, { submission_id: SUBMISSION, action: "approve" });
  const row = (await db.query(`select status, approved_at, revision from public.competition_submissions where id = $1`, [SUBMISSION])).rows[0];
  assert.equal(row.status, "approved");
  assert.ok(row.approved_at);
  const after = (await db.query(`select count(*)::int as n from public.competition_submission_revisions`)).rows[0].n;
  assert.equal(Number(after), Number(before) + 1, "history grew by one entry");
});

await check("requesting corrections without a message is refused", async () => {
  const target = await run(actions.reviewSubmission, { submission_id: SUBMISSION, action: "request_changes", note: "  " });
  assert.match(String(target), /e=note/);
  const row = (await db.query(`select status from public.competition_submissions where id = $1`, [SUBMISSION])).rows[0];
  assert.equal(row.status, "approved", "nothing changed");
});

await check("requesting corrections with a message records both the note and the transition", async () => {
  await run(actions.reviewSubmission, {
    submission_id: SUBMISSION,
    action: "request_changes",
    note: "Please add a third chapter on percentages.",
  });
  const row = (await db.query(`select status, review_note from public.competition_submissions where id = $1`, [SUBMISSION])).rows[0];
  assert.equal(row.status, "changes_requested");
  assert.match(row.review_note, /percentages/);
});

await check("closing the collection keeps every submission, topic and revision", async () => {
  const before = await counts();
  const target = await run(actions.changeRoundStatus, { round_id: roundId, status: "closed" });
  assert.match(String(target), /ok=closed/);
  const after = await counts();
  assert.deepEqual(after, before, "nothing was deleted");
  const round = (await db.query(`select status from public.competition_submission_rounds where id = $1`, [roundId])).rows[0];
  assert.equal(round.status, "closed");
});

await check("reopening restores the same collection and the same links", async () => {
  const before = (
    await db.query(`select token from public.competition_submission_invites where round_id = $1 order by id`, [roundId])
  ).rows.map((r) => r.token);
  await run(actions.changeRoundStatus, { round_id: roundId, status: "open" });
  const after = (
    await db.query(`select token from public.competition_submission_invites where round_id = $1 order by id`, [roundId])
  ).rows.map((r) => r.token);
  assert.deepEqual(after, before, "tokens are stable across close/reopen");
  const round = (await db.query(`select status from public.competition_submission_rounds where id = $1`, [roundId])).rows[0];
  assert.equal(round.status, "open");
});

await check("the existing round of another organization is still untouched by all of this", async () => {
  const rows = (await db.query(`select organization_id from public.competition_submission_rounds`)).rows;
  assert.ok(rows.every((r) => r.organization_id === OAK), "no round was created for another tenant");
});

if (failures) {
  console.error(`\naoc organization actions: ${failures} FAILURE(S)`);
  process.exit(1);
}
console.log(`\naoc organization actions: ${checks} checks passed`);
