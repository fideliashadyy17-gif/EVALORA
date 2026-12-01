// ══════════════════════════════════════════════════════════════════════
// Campuses — a subdivision of one institution, never a tenant.
//
// Two kinds of check: the validation a form goes through, and the SQL itself.
// The second matters because the database is where the isolation promise is
// kept: a page can be buggy, a trigger cannot be bypassed by a new caller.
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { validateCampus, campusMatches, describeCampus, CAMPUS_NAME_MAX, CAMPUS_CODE_MAX } = await import(
  "../src/lib/campuses.ts"
);

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};

// ── 1. A NAME IS REQUIRED AND IS TRIMMED ─────────────────────────────────
{
  eq(validateCampus({ name: "" }).ok, false, "an empty name is refused");
  eq(validateCampus({ name: "   " }).ok, false, "a name of only spaces is refused, not stored as blank");
  eq(validateCampus({ name: 42 }).ok, false, "a non-string name is refused");
  const ok = validateCampus({ name: "  North   Campus  " });
  eq(ok.ok, true, "a real name is accepted");
  eq(ok.value.name, "North Campus", "whitespace is collapsed exactly as the trigger will collapse it");
}

// ── 2. LIMITS MATCH THE COLUMN ───────────────────────────────────────────
{
  eq(validateCampus({ name: "x".repeat(CAMPUS_NAME_MAX) }).ok, true, `a ${CAMPUS_NAME_MAX}-character name is allowed`);
  eq(validateCampus({ name: "x".repeat(CAMPUS_NAME_MAX + 1) }).ok, false, "one character more is refused");
  eq(validateCampus({ name: "A", code: "y".repeat(CAMPUS_CODE_MAX + 1) }).ok, false, "an oversized code is refused");
}

// ── 3. EMPTY OPTIONAL FIELDS BECOME NULL, NOT "" ─────────────────────────
{
  const parsed = validateCampus({ name: "North", code: "  ", city: "", address: undefined });
  eq(parsed.ok, true, "blank optional fields are accepted");
  eq(parsed.value.code, null, "and stored as NULL, so two campuses without a code are not \"\" and \"\"");
  eq(parsed.value.city, null, "likewise for the city");
  eq(parsed.value.address, null, "and the address");
}

// ── 4. THE FILTER NEVER WIDENS ───────────────────────────────────────────
{
  eq(campusMatches("c1", null), true, "no filter means the whole institution — every existing row keeps its meaning");
  eq(campusMatches(null, null), true, "including rows with no campus");
  eq(campusMatches("c1", "c1"), true, "a matching campus matches");
  eq(campusMatches("c2", "c1"), false, "a different campus does not");
  eq(campusMatches(null, "c1"), false, "an unassigned row is not silently pulled into a campus view");
  eq(campusMatches("c1", "deleted-id"), false, "an unknown id matches nothing, never everything");
}

// ── 5. THE SUMMARY SAYS WHAT IS MISSING ──────────────────────────────────
{
  const base = {
    id: "c1",
    name: "North",
    code: null,
    city: null,
    address: null,
    status: "active",
    isPrimary: false,
    classCount: 0,
    studentCount: 0,
  };
  check(describeCampus(base).includes("No location recorded"), "an empty campus says so rather than showing a blank");
  eq(describeCampus({ ...base, city: "Porto-Novo", code: "NTH" }), "Porto-Novo · code NTH", "city and code compose");
  check(describeCampus({ ...base, status: "archived" }).includes("archived"), "an archived campus is labelled");
}

// ── 6. THE MIGRATION IS ADDITIVE ─────────────────────────────────────────
{
  const sql = readFileSync("supabase/migrations/20261201120000_campuses.sql", "utf8");
  const statements = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  check(!/\bdrop table\b/i.test(statements), "no table is dropped");
  check(!/\bdelete from\b/i.test(statements), "no row is deleted");
  check(!/\btruncate\b/i.test(statements), "nothing is truncated");
  check(!/\balter table .* drop column\b/i.test(statements), "no column is dropped");
  check(
    /add column if not exists campus_id uuid references public\.campuses\(id\) on delete set null/i.test(statements),
    "the two new columns are nullable and additive, so every existing row keeps campus_id = NULL",
  );
}

// ── 7. THE MIGRATION KEEPS ISOLATION AT THE ORGANIZATION ─────────────────
{
  const sql = readFileSync("supabase/migrations/20261201120000_campuses.sql", "utf8");
  check(
    /organization_id uuid not null references public\.organizations\(id\) on delete cascade/i.test(sql),
    "a campus belongs to an organization, and is therefore never itself a tenant",
  );
  check(
    /if v_campus_org <> new\.organization_id then\s+raise exception/i.test(sql),
    "a class cannot be attached to another organization's campus — enforced in the database, not only in a form",
  );
  check(
    /A campus cannot be moved to another organization/i.test(sql),
    "and a campus cannot be moved across tenants after creation",
  );
  check(
    /for select using \(public\.is_org_member\(organization_id\)\)/i.test(sql),
    "reads are open to members of the organization — a campus is the name of a building, not a secret",
  );
  check(
    /with check \(public\.access_has_permission\(auth\.uid\(\), organization_id, 'organizations\.edit'\)\)/i.test(sql),
    "writes are narrow, through the platform's existing permission predicate",
  );
  // The key must be the one the registry actually defines. The singular
  // 'organization.edit' would have failed silently: `access_has_permission`
  // returns false for an unknown key, so the table would have been readable but
  // never writable, with no error to trace. See test-permission-keys.mjs.
  check(
    !/'organization\.edit'/.test(sql),
    "and it uses the registered key 'organizations.edit', not a singular typo",
  );
  check(
    !/organization_id\s*=\s*null/i.test(sql),
    "no statement can unset a tenant",
  );
}

// ── 8. ONE PRIMARY PER INSTITUTION, AND ARCHIVE, NOT DELETE ──────────────
{
  const sql = readFileSync("supabase/migrations/20261201120000_campuses.sql", "utf8");
  check(
    /create unique index if not exists uq_campuses_one_primary[\s\S]{0,120}where is_primary and status = 'active'/i.test(sql),
    "at most one active primary campus per organization, enforced by a partial unique index",
  );
  check(
    /check \(status in \('active', 'archived'\)\)/i.test(sql),
    "a site is archived rather than deleted, so its classes and registers survive closure",
  );
  eq(/on delete cascade/i.test(sql.split("alter table public.classes")[1] ?? ""), false, "closing a campus never deletes its classes");
}

console.log(`\n✓ campuses — ${n} checks passed\n`);
