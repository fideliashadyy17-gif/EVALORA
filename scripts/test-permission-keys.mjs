// ══════════════════════════════════════════════════════════════════════
// Every permission key we reference must exist in the registry.
//
// This suite exists because of a real release-blocking defect: the campuses RLS
// policy used 'organization.edit' while the platform's key is 'organizations.edit'.
// A wrong key fails silently — `access_has_permission` simply returns false — so
// the table would have shipped readable but never writable, with no error to trace.
//
// The registry is read from the migration that creates it, so the check runs
// without a database. Keys referenced by our code and SQL are compared against it.
// ══════════════════════════════════════════════════════════════════════
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};

// ── The registry, as seeded by the RBAC migration ────────────────────────
const registrySource = readFileSync(
  "supabase/migrations/20261125120000_rbac_system.sql",
  "utf8",
);
const registry = new Set([...registrySource.matchAll(/'([a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+)'/g)].map((m) => m[1]));
check(registry.size >= 10, `the registry parsed ${registry.size} permission keys`);
check(registry.has("organizations.edit"), "the registry really does use 'organizations.edit'");
check(registry.has("reports.view"), "and 'reports.view'");
check(registry.has("reports.export"), "and 'reports.export'");
check(!registry.has("organization.edit"), "and 'organization.edit' (singular) is NOT a key — this was the bug");

// ── Keys used in SQL policies ────────────────────────────────────────────
const migrations = readdirSync("supabase/migrations").filter((name) => name.endsWith(".sql"));
const usedInSql = new Map();
for (const file of migrations) {
  const sql = readFileSync(`supabase/migrations/${file}`, "utf8");
  for (const match of sql.matchAll(/access_has_permission\([^)]*?,\s*'([^']+)'\s*\)/g)) {
    const list = usedInSql.get(match[1]) ?? [];
    list.push(file);
    usedInSql.set(match[1], list);
  }
}
for (const [key, files] of usedInSql) {
  check(registry.has(key), `SQL policy key '${key}' exists in the registry (used in ${files.join(", ")})`);
}

// ── The keys the Phase 2-5 surfaces ask for ───────────────────────────────
const referenced = [
  ["src/lib/institutionServer.ts", "reports.view"],
  ["src/app/dashboard/leadership/export/route.ts", "reports.export"],
  ["src/app/dashboard/settings/campuses/actions.ts", "organizations.edit"],
  ["src/app/dashboard/settings/campuses/page.tsx", "organizations.edit"],
];
for (const [file, key] of referenced) {
  const source = readFileSync(file, "utf8");
  check(source.includes(key), `${file} asks for '${key}'`);
  check(registry.has(key), `and '${key}' is a real permission key`);
}

// ── No singular-key typo survives anywhere in our sources ────────────────
const singular = /['"]organization\.edit['"]/;
for (const file of [...migrations.map((m) => `supabase/migrations/${m}`)]) {
  check(!singular.test(readFileSync(file, "utf8")), `${file} contains no 'organization.edit' typo`);
}
const walk = (dir, acc = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(full, acc);
    else if (/\.tsx?$/.test(entry.name) && (full.startsWith("src/lib") || full.startsWith("src/app/dashboard/settings/campuses"))) acc.push(full);
  }
  return acc;
};
const campusSources = [...walk("src/app/dashboard/settings/campuses"), "src/lib/campuses.ts", "src/lib/institutionServer.ts"];
for (const file of campusSources) {
  check(!singular.test(readFileSync(file, "utf8")), `${file} contains no 'organization.edit' typo`);
}

console.log(`\n✓ permission keys — ${n} checks passed (${usedInSql.size} SQL policy keys verified)`);
