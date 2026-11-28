#!/usr/bin/env node
/**
 * Member names must survive the `profiles` row policy.
 *
 * The reported defect: an administrator created a teacher, the creation
 * succeeded, but the teacher showed no name in `/dashboard/teachers` and was
 * absent from the class/subject selectors — which read as "no teacher
 * available". The cause was not creation. `profiles` carries
 *
 *     prof_select: (id = auth.uid()) OR is_super_admin()
 *
 * so the session client returns exactly one profile — the caller's own. Every
 * dashboard that read colleagues' profiles with the session client got an empty
 * result. The membership row was always correct.
 *
 * Measured against production before the fix, acting as the Demo owner
 * (de000000-0000-4000-8000-000000000065):
 *
 *     teacher memberships in the organization : 2
 *     teacher profiles visible to that owner  : 0
 *
 * These tests are source-level because the defect is structural: a page that
 * goes back to the session client for a colleague's name is broken again,
 * whatever the UI looks like. The live numbers were verified separately through
 * the SQL editor and are recorded in the report.
 */

import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

let n = 0;
function test(name, fn) {
  fn();
  n += 1;
  console.log(`  ✓ ${name}`);
}

function read(path) {
  return readFileSync(path, "utf8");
}

const RESOLVER = read("src/lib/memberProfiles.ts");

/* ── The shared resolver ──────────────────────────────────────────────── */

test("the resolver reads profiles with the service client, not the session client", () => {
  assert.match(RESOLVER, /createAdminClient\(\)/, "the resolver must use the admin client");
  assert.match(RESOLVER, /from\("profiles"\)/, "it reads profiles");
  assert.doesNotMatch(RESOLVER, /createClient\(\)/, "it must never use the caller-scoped client for other members");
});

test("the resolver selects only the three display fields", () => {
  const select = RESOLVER.match(/select\("([^"]+)"\)/)?.[1] ?? "";
  const fields = select.split(",").map((f) => f.trim());
  assert.deepEqual(fields, ["id", "full_name", "email"], `unexpected selection: ${select}`);
});

test("the resolver explains the row policy it works around", () => {
  assert.match(RESOLVER, /prof_select/, "future readers must find the reason, not guess it");
  assert.match(RESOLVER, /id = auth\.uid\(\)/, "the policy predicate is quoted");
});

test("the resolver returns early for an empty id list (no unbounded profiles scan)", () => {
  assert.match(RESOLVER, /if \(!unique\.length\) return EMPTY/, "an empty id list must not hit the database");
});

test("the resolver de-duplicates ids", () => {
  assert.match(RESOLVER, /new Set\(ids\)/, "duplicate member ids must collapse");
});

test("display falls back name → email → neutral label, never blank", () => {
  assert.match(RESOLVER, /full_name\?\.trim\(\)/, "name first");
  assert.match(RESOLVER, /email\?\.trim\(\)/, "then email");
  assert.match(RESOLVER, /return fallback/, "then the caller's label");
});

/* ── The surfaces that had the defect ─────────────────────────────────── */

const surfaces = {
  "src/app/dashboard/teachers/page.tsx": "the teacher list",
  "src/app/dashboard/teachers/assignments/page.tsx": "the class/subject assignment selectors",
  "src/app/dashboard/academics/classes/page.tsx": "the class teacher selector",
  "src/app/dashboard/students/page.tsx": "the students roster teacher selector",
};

for (const [path, label] of Object.entries(surfaces)) {
  const src = read(path);

  test(`${label} resolves colleague names through the shared resolver`, () => {
    assert.match(src, /from "@\/lib\/memberProfiles"/, `${path} must import the resolver`);
  });

  test(`${label} no longer joins profiles under the row policy`, () => {
    assert.doesNotMatch(src, /select\([^)]*profiles\s*\(/, `${path} still has an embedded profiles( join`);
  });

  test(`${label} never reads another member's profile with the session client`, () => {
    // A session-client profiles read is only legal when it is the caller's own row.
    const sessionProfileReads = [...src.matchAll(/(?:supabase|client)\.from\("profiles"\)/g)];
    assert.equal(sessionProfileReads.length, 0, `${path} reads profiles with the session client`);
  });
}

/* ── The bug report itself ────────────────────────────────────────────── */

test("the teacher list shows a name for every member row, even without a profile", () => {
  const src = read("src/app/dashboard/teachers/page.tsx");
  // The row must render from the resolved profile, with a visible fallback —
  // an absent profile row must not render an empty cell.
  assert.match(src, /profileById\.get\(/, "the list maps members to resolved profiles");
  assert.match(src, /Unnamed member|email/, "a member with no profile still renders something identifiable");
});

test("the assignment selectors offer every active member, even without a profile row", () => {
  const src = read("src/app/dashboard/teachers/assignments/page.tsx");
  // Building the roster from resolved profiles alone drops a teacher whose
  // profile row is missing — the same user-visible failure as a blank name.
  assert.doesNotMatch(
    src,
    /\.map\(\(id\) => profileById\.get\(id\)\)\s*\n\s*\.filter\(\(profile\): profile is/,
    "the roster must not be filtered down to members that have a profile row",
  );
  assert.match(src, /profileById\.get\(id\) \?\? \{ id, full_name: null, email: null \}/, "a missing profile becomes a name-less member, not an absent one");
});

test("creation writes the fields the lists read", () => {
  const actions = read("src/app/dashboard/accounts/actions.ts");
  assert.match(actions, /\.from\("profiles"\)[\s\S]{0,120}update\(\{ full_name: fullName \}\)/, "creation must write the display name");
  assert.match(actions, /from\("organization_members"\)[\s\S]{0,200}status: "active"/, "creation must create an active membership");
  assert.match(actions, /role: selectedRole\.memberRole/, "creation must write the resolved role");
});

console.log(`\nmember profile resolution: ${n} checks passed`);
