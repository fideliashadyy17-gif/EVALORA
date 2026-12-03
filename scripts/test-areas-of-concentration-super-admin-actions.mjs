// Execute the REAL Super Admin Areas of Concentration actions against PGlite.
//
//   node scripts/test-areas-of-concentration-super-admin-actions.mjs
//
// Only the authentication boundary and the Supabase transport are replaced.
// The actions themselves, the shared round/invite domain layer and the real
// migrations are the ones Next.js compiles. This proves that:
//
//   · a Super Admin can create and manage collections for any active
//     organization, with the same idempotent link generation as the
//     organization console;
//   · every mutation uses the tenant stored on the round/invite/submission,
//     not a tenant posted by the browser;
//   · review writes the same status, revision and audit trail;
//   · a non-Super-Admin caller is refused before anything changes.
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

const OAK = "0a400000-0000-4000-8000-000000000001";
const OTHER = "0a400000-0000-4000-8000-000000000002";
const SUPER = "a0000000-0000-4000-8000-00000000000a";
const TEACHER = "c0000000-0000-4000-8000-00000000000c";

const db = new PGlite();

await db.exec(`
  create schema if not exists auth;
  create role anon;
  create role authenticated;
  create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;

  create table organizations (id uuid primary key, slug text, name text, status text default 'active');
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
    ('${SUPER}', 'super@evalora.test', 'Platform Admin'),
    ('${TEACHER}', 'teacher@rival.test', 'Rival Teacher');
  insert into classes (id, organization_id, name, grade_order, status) values
    ('c1000000-0000-4000-8000-000000000001', '${OAK}', 'Junior Kindergarten', 0, 'active'),
    ('c1000000-0000-4000-8000-000000000002', '${OAK}', 'Grade 1', 1, 'active'),
    ('c1000000-0000-4000-8000-000000000003', '${OTHER}', 'Grade 1', 1, 'active');
`);

for (const file of [
  "supabase/migrations/20261202120000_areas_of_concentration.sql",
  "supabase/migrations/20261202130000_aoc_token_access.sql",
  "supabase/migrations/20261203090000_aoc_org_management.sql",
]) {
  await db.exec(readFileSync(file, "utf8"));
}

const redirects = [];
function redirect(url) {
  redirects.push(String(url));
  const error = new Error(`NEXT_REDIRECT:${url}`);
  error.digest = `NEXT_REDIRECT;replace;${url};307;`;
  throw error;
}
const navigationShim = { redirect, revalidatePath() {} };

const compiledDir = path.resolve("scripts/.aoc-super-admin-build");
const compile = (file, out) => ({
  target: path.resolve(compiledDir, out),
  code: ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText,
});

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
const aocLib = loadModule(compile("src/lib/competitions/areasOfConcentration.ts", "areasOfConcentration.cjs"), {
  "@/lib/supabase/server": supabaseShim,
  "@/lib/competitions/aocCopy": copyModule,
  "./aocCopy": copyModule,
  "@/lib/orgIdentity": { async resolveOrganizationIdentity() { return null; } },
});
const roundsLib = loadModule(compile("src/lib/competitions/aocRounds.ts", "aocRounds.cjs"), {
  "@/lib/supabase/server": supabaseShim,
  "@/lib/competitions/areasOfConcentration": aocLib,
  "./areasOfConcentration": aocLib,
  "@/lib/competitions/aocCopy": copyModule,
  "./aocCopy": copyModule,
});

let SUPER_ADMIN = true;
const actions = loadModule(compile("src/app/admin/competitions/areas-of-concentration/actions.ts", "superAdminActions.cjs"), {
  "@/lib/admin": {
    audit: async () => undefined,
    fstr(formData, key, max = 500) {
      const value = formData.get(key);
      if (typeof value !== "string") return null;
      return value.slice(0, max);
    },
    async requireSuperAdmin() {
      if (!SUPER_ADMIN) redirect("/admin?e=forbidden");
      return { user: { id: SUPER }, profile: { status: "active", platform_role: "super_admin" } };
    },
  },
  "@/lib/competitions/areasOfConcentration": aocLib,
  "@/lib/competitions/aocRounds": roundsLib,
  "@/lib/competitions/aocCopy": copyModule,
  "@/lib/supabase/server": supabaseShim,
  "next/cache": navigationShim,
  "next/navigation": navigationShim,
});

function form(fields) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (Array.isArray(value)) for (const v of value) data.append(key, v);
    else data.append(key, value);
  }
  return data;
}

async function run(action, fields) {
  redirects.length = 0;
  try {
    await action(form(fields));
  } catch (error) {
    if (!String(error?.digest ?? "").startsWith("NEXT_REDIRECT")) throw error;
  }
  return redirects[0] ?? null;
}

console.log("AOC Super Admin actions — real actions, real SQL");
console.log("");

let roundId = null;

await check("a Super Admin creates a collection for another organization", async () => {
  const target = await run(actions.createRound, {
    organization_id: OTHER,
    title: "Rival Global Mathematics",
    academic_year_label: "2026–2027",
    round_key: "rival-global-mathematics-2026-2027",
    status: "open",
    opens_at: "2026-12-01T08:00",
    closes_at: "2027-02-01T23:59",
    grades: ["Grade 1"],
    subjects: ["english_maths", "french_maths"],
    invite_lifetime_days: "30",
    description: "Cross-organization management.",
    instructions: "Enter your chapters.",
  });
  assert.ok(target?.startsWith("/admin/competitions/areas-of-concentration/rounds/"), `unexpected redirect ${target}`);
  roundId = target.split("?")[0].split("/").pop();

  const round = (await db.query("select * from public.competition_submission_rounds where id = $1", [roundId])).rows[0];
  assert.equal(round.organization_id, OTHER);
  assert.equal(round.status, "open");

  const invites = (
    await db.query("select class_grade, subject from public.competition_submission_invites where round_id = $1", [roundId])
  ).rows;
  assert.equal(invites.length, 2, "one link per selected seat");
  assert.equal(new Set(invites.map((i) => `${i.class_grade}::${i.subject}`)).size, 2);
});

await check("a posted organization id cannot redirect a different tenant's writes", async () => {
  const before = (await db.query("select count(*)::int as n from public.competition_submission_invites")).rows[0].n;
  // The invite action takes no organization id at all; the extra form field is
  // intentionally ignored. The row stays in OTHER, not in the forged OAK.
  const invite = (
    await db.query("select id from public.competition_submission_invites where round_id = $1 order by subject limit 1", [roundId])
  ).rows[0];
  const target = await run(actions.manageInvite, {
    invite_id: invite.id,
    action: "bind",
    teacher_name: "Rival Teacher",
    organization_id: OAK,
  });
  assert.ok(target?.includes(`rounds/${roundId}?ok=inviteBound`));
  const bound = (await db.query("select teacher_name, organization_id from public.competition_submission_invites where id = $1", [invite.id])).rows[0];
  assert.equal(bound.teacher_name, "Rival Teacher");
  assert.equal(bound.organization_id, OTHER);
  const after = (await db.query("select count(*)::int as n from public.competition_submission_invites")).rows[0].n;
  assert.equal(after, before);
});

await check("link regeneration is idempotent and scope changes issue only missing links", async () => {
  let target = await run(actions.generateLinks, { round_id: roundId });
  assert.ok(target?.includes("ok=generated&links=0"));

  target = await run(actions.updateScope, {
    round_id: roundId,
    grades: ["Grade 1", "Grade 2"],
    subjects: ["english_maths", "french_maths"],
    invite_lifetime_days: "30",
  });
  assert.ok(target?.includes("ok=scope&links=2"), `unexpected ${target}`);
  const invites = (
    await db.query("select class_grade, subject from public.competition_submission_invites where round_id = $1", [roundId])
  ).rows;
  assert.equal(invites.length, 4);
});

await check("revoking, restoring and rotating a link keep it in its own tenant", async () => {
  const invite = (
    await db.query("select id, token from public.competition_submission_invites where round_id = $1 order by subject limit 1", [roundId])
  ).rows[0];

  await run(actions.manageInvite, { invite_id: invite.id, action: "revoke" });
  let row = (await db.query("select revoked_at from public.competition_submission_invites where id = $1", [invite.id])).rows[0];
  assert.ok(row.revoked_at);

  await run(actions.manageInvite, { invite_id: invite.id, action: "restore" });
  row = (await db.query("select revoked_at from public.competition_submission_invites where id = $1", [invite.id])).rows[0];
  assert.equal(row.revoked_at, null);

  await run(actions.manageInvite, { invite_id: invite.id, action: "rotate" });
  row = (await db.query("select token, organization_id from public.competition_submission_invites where id = $1", [invite.id])).rows[0];
  assert.notEqual(row.token, invite.token, "rotation mints a new token");
  assert.equal(row.organization_id, OTHER);
});

await check("a Super Admin reviews a contribution and appends a revision for that tenant", async () => {
  const submissionId = "d0000000-0000-4000-8000-000000000001";
  await db.query(
    `insert into public.competition_submissions
       (id, round_id, organization_id, class_grade, class_label, subject, teacher_user_id, teacher_name, status, revision)
     values ($1, $2, $3, 'Grade 1', 'Grade 1', 'english_maths', null, 'Rival Teacher', 'submitted', 1)`,
    [submissionId, roundId, OTHER],
  );
  await db.query(
    `insert into public.competition_submission_topics (submission_id, organization_id, position, title, description)
     values ($1, $2, 1, 'Fractions', 'Compare and order fractions.')`,
    [submissionId, OTHER],
  );

  const target = await run(actions.reviewRoundSubmission, {
    submission_id: submissionId,
    action: "approve",
    note: "Approved for the competition.",
  });
  assert.ok(target?.includes(`rounds/${roundId}?ok=reviewed`), `unexpected ${target}`);

  const submission = (
    await db.query("select status, organization_id from public.competition_submissions where id = $1", [submissionId])
  ).rows[0];
  assert.equal(submission.status, "approved");
  assert.equal(submission.organization_id, OTHER);

  const revision = (
    await db.query(
      "select status, organization_id, change_kind from public.competition_submission_revisions where submission_id = $1 order by revision desc limit 1",
      [submissionId],
    )
  ).rows[0];
  assert.equal(revision.status, "approved");
  assert.equal(revision.organization_id, OTHER);
  assert.equal(revision.change_kind, "approved");
});

await check("round status changes are scoped to the round's own organization", async () => {
  const target = await run(actions.changeRoundStatus, { round_id: roundId, status: "closed" });
  assert.ok(target?.includes("ok=closed"));
  const round = (await db.query("select status, organization_id from public.competition_submission_rounds where id = $1", [roundId])).rows[0];
  assert.equal(round.status, "closed");
  assert.equal(round.organization_id, OTHER);
});

await check("an inactive organization cannot receive a new collection", async () => {
  await db.query("update public.organizations set status = 'suspended' where id = $1", [OTHER]);
  const before = (await db.query("select count(*)::int as n from public.competition_submission_rounds")).rows[0].n;
  const target = await run(actions.createRound, {
    organization_id: OTHER,
    title: "Should Not Exist",
    academic_year_label: "2026–2027",
    grades: ["Grade 1"],
    subjects: ["english_maths"],
    invite_lifetime_days: "30",
  });
  assert.ok(target?.endsWith("/rounds/new?e=organization"), `unexpected ${target}`);
  const after = (await db.query("select count(*)::int as n from public.competition_submission_rounds")).rows[0].n;
  assert.equal(after, before);
});

await check("a non-Super-Admin is refused before any write", async () => {
  await db.query("update public.organizations set status = 'active' where id = $1", [OTHER]);
  SUPER_ADMIN = false;
  const before = (await db.query("select count(*)::int as n from public.competition_submission_rounds")).rows[0].n;
  const target = await run(actions.createRound, {
    organization_id: OTHER,
    title: "Forbidden Collection",
    academic_year_label: "2026–2027",
    grades: ["Grade 1"],
    subjects: ["english_maths"],
    invite_lifetime_days: "30",
  });
  assert.ok(target?.includes("e=forbidden"), `unexpected ${target}`);
  const after = (await db.query("select count(*)::int as n from public.competition_submission_rounds")).rows[0].n;
  assert.equal(after, before);
  SUPER_ADMIN = true;
});

console.log(`\naoc super admin actions: ${checks} checks passed`);
if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
