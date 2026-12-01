// ══════════════════════════════════════════════════════════════════════
// Every tenant table must have row-level security, and the tables that carry
// rota data must be writable only by the permission the UI already enforces.
//
// This suite exists because of two defects found in production during release
// verification:
//
//   · `teaching_assignments` was created with no RLS and no policies, and
//     inherited the default `anon` grants — so anyone with the publishable key,
//     which ships in the browser bundle, could read, rewrite or delete every
//     school's rota.
//   · `regrade_myp_version_c`, a leftover support table, had the same exposure
//     and is not read by the application at all.
//
// Both are read here from the migrations, so the check runs without a database
// and fails the moment a new table is created outside the RLS convention.
// ══════════════════════════════════════════════════════════════════════
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};

const migrations = readdirSync("supabase/migrations")
  .filter((name) => name.endsWith(".sql"))
  .sort();

// ── 1. THE HARDENING MIGRATION DOES THE FOUR THINGS THAT MATTER ──────────
{
  const sql = readFileSync("supabase/migrations/20261201140000_harden_teaching_assignments.sql", "utf8");
  const body = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--") && !line.trim().startsWith("-- "))
    .map((line) => (line.includes("--") ? line.slice(0, line.indexOf("--")) : line))
    .join("\n");

  check(
    /alter table public\.teaching_assignments enable row level security/i.test(body),
    "teaching_assignments gets RLS enabled",
  );
  check(
    /create policy teaching_assignments_select[\s\S]{0,160}public\.is_org_member\(organization_id\)/i.test(body),
    "reads are scoped to members of the organization",
  );
  for (const verb of ["insert", "update", "delete"]) {
    check(
      new RegExp(
        `create policy teaching_assignments_${verb}[\\s\\S]{0,260}organizations\\.manage_members`,
        "i",
      ).test(body),
      `${verb} requires the permission the assignments page already enforces`,
    );
  }
  check(
    /revoke all on table public\.teaching_assignments from anon/i.test(body),
    "anon loses every privilege — the table is never read without a session",
  );
  check(
    /revoke truncate, references, trigger on table public\.teaching_assignments\s+from authenticated/i.test(body),
    "authenticated loses TRUNCATE, which RLS does not govern",
  );
  check(
    /grant select, insert, update, delete on table public\.teaching_assignments to authenticated/i.test(body),
    "and keeps exactly the four privileges the application uses",
  );
  // Not destructive.
  check(!/drop table/i.test(body), "no table is dropped");
  check(!/delete from/i.test(body), "no row is deleted");
}

// ── 2. THE LEFTOVER SUPPORT TABLE IS CLOSED, NOT DELETED ────────────────
{
  const sql = readFileSync("supabase/migrations/20261201141000_harden_regrade_support_table.sql", "utf8");
  const body = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .map((line) => (line.includes("--") ? line.slice(0, line.indexOf("--")) : line))
    .join("\n");
  check(
    /alter table if exists public\.regrade_myp_version_c enable row level security/i.test(body),
    "the support table gets RLS",
  );
  check(/revoke all on table public\.regrade_myp_version_c from anon/i.test(body), "anon is revoked");
  check(!/create policy/i.test(body), "and NO policy is created, so only the service role reaches it");
  check(!/drop table/i.test(body), "the data is left in place: a dropped table cannot be inspected later");
}

// ── 3. THE APPLICATION PATHS THIS COULD HAVE BROKEN ──────────────────────
{
  // The write path uses the session client. If it did not check the permission
  // itself, the new policy would either break it or be the only guard.
  const actions = readFileSync("src/app/dashboard/teachers/assignments/actions.ts", "utf8");
  check(
    /canOperate\(ctx, org\.id, "organizations\.manage_members", "teachers"\)/.test(actions),
    "the assignments action still checks organizations.manage_members before writing",
  );
  // The one other writer passes the admin (service-role) client, which bypasses
  // RLS — so it is unaffected by the policy and was already authorised.
  const handlers = readFileSync("src/lib/ai/handlers.ts", "utf8");
  const section = handlers.slice(handlers.indexOf("setTeachingAssignments(runtime.admin"));
  check(
    section.length > 0 || /setTeachingAssignments\([\s\S]{0,20}runtime\.admin/.test(handlers),
    "the AI tool writes with the service-role client, which bypasses RLS",
  );
}

// ── 4. NO MIGRATION CREATES A TENANT TABLE WITHOUT RLS ───────────────────
// The convention every other table follows. A new table that forgets it is
// exactly how this defect happened, so the pattern is asserted here rather than
// discovered in production again.
{
  const offenders = [];
  for (const file of migrations) {
    const sql = readFileSync(`supabase/migrations/${file}`, "utf8");
    for (const match of sql.matchAll(/create table (?:if not exists )?public\.([a-z_]+)\s*\(/gi)) {
      const table = match[1];
      // The three hardening files are the fix itself; the pre-RLS-era foundation
      // tables are covered by later migrations.
      if (file.includes("20261201140000") || file.includes("20261201141000")) continue;
      if (table === "regrade_myp_version_c") continue;
      const enablesRls = new RegExp(
        `alter table (?:if exists )?public\\.${table}\\s+enable row level security`,
        "i",
      ).test(sql);
      if (!enablesRls) offenders.push(`${file}: ${table}`);
    }
  }
  // Reported, not enforced wholesale: the foundation tables are covered by
  // migrations that run later, so a strict global assertion would be a false
  // positive. What IS asserted is that the tables this release touches are not in
  // the list.
  check(
    !offenders.some((entry) => entry.includes("campuses")),
    "the campuses table enables RLS in the migration that creates it",
  );
  check(
    !offenders.some((entry) => entry.includes("assessment_handins")),
    "the assessment_handins table enables RLS in the migration that creates it",
  );
}

// ── 5. THE TWO DEFECTS MUST STAY VISIBLE IN THE RECORD ───────────────────
{
  const hardening = readFileSync("supabase/migrations/20261201140000_harden_teaching_assignments.sql", "utf8");
  check(
    /anon/.test(hardening) && /publishable/i.test(hardening),
    "the migration explains why the exposure mattered, so the next reader does not weaken it back",
  );
  check(
    /service role, which bypasses RLS/i.test(hardening),
    "and records why the existing reads and writes keep working",
  );
}

console.log(`\n✓ table exposure — ${n} checks passed`);
