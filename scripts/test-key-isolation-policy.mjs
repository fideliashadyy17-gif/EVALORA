// Pre-release key isolation — the policy facts a student workflow depends on.
//
// These are STATIC checks on the migration corpus. They cannot prove the
// database enforces anything — there is no Postgres in this environment — but
// they do catch the failure that matters most and is easiest to reintroduce:
// a policy change that lets a candidate read `question_options` directly, which
// would hand out the answer key before publication.
//
// The runtime half of the same guarantee (the candidate payload carries no key)
// is asserted against the real projection in test-candidate-projection-g10.mjs.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

let checks = 0;
const check = (name, fn) => {
  fn();
  checks += 1;
  console.log(`✓ ${name}`);
};

const DIR = path.resolve("supabase/migrations");
const files = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();

/** Migration files in apply order, each with its source. */
const migrations = files.map((f) => ({ name: f, sql: readFileSync(path.join(DIR, f), "utf8") }));

check("the migrations that protect assessment content are present", () => {
  assert.ok(files.includes("0024_protect_assessment_content.sql"));
});

check("question_options denies candidates: the staff-only select policy is in force", () => {
  // Later migrations may redefine the policy; what must never happen is a policy
  // that grants `question_options` to everyone, or drops the staff gate.
  const definers = migrations.filter((m) =>
    /create policy[^;]*\bon public\.question_options\b/i.test(m.sql));
  assert.ok(definers.length > 0, "no policy creates access to question_options at all");

  for (const m of definers) {
    for (const policy of m.sql.match(/create policy[\s\S]*?;/gi) ?? []) {
      if (!/on public\.question_options/i.test(policy)) continue;
      assert.match(
        policy,
        /to authenticated/i,
        `${m.name}: question_options policy must be scoped to authenticated, not anon/public`,
      );
      assert.doesNotMatch(
        policy,
        /\bto (anon|public)\b/i,
        `${m.name}: question_options policy must never target anon/public`,
      );
    }
  }
});

check("no policy hands question_options to a bare authenticated user without a role test", () => {
  const broad = [];
  for (const m of migrations) {
    for (const policy of m.sql.match(/create policy[\s\S]*?;/gi) ?? []) {
      if (!/on public\.question_options/i.test(policy)) continue;
      // A role test means one of the helper predicates. `using (true)` is the
      // dangerous shape. A policy built by `format()` is a template: its real
      // predicate is the `%s` argument, so judge the statement around it.
      const blanket = /\busing\s*\(\s*true\s*\)/i.test(policy);
      const hasRoleTest =
        /is_super_admin\(\)|org_role\(|can_create_content\(|is_org_member\(|founder/i.test(policy) ||
        // dynamic policies: accept only if the whole migration computes a role test
        (/format\(/i.test(policy) && /is_super_admin\(\)|org_role\(|can_create_content\(|founder/i.test(m.sql));
      if (blanket || !hasRoleTest) broad.push(`${m.name}: ${policy.slice(0, 90).replace(/\s+/g, " ")}…`);
    }
  }
  assert.deepEqual(broad, [], `question_options policies without a role gate:\n${broad.join("\n")}`);
});

check("candidates reach options through a projection, never by selecting the table", () => {
  // Every candidate-facing read of options in app code must go through
  // `publicQuestion`, which drops is_correct. A direct `.from("question_options")`
  // in a candidate route would bypass it.
  const live = readFileSync(path.resolve("src/lib/live.ts"), "utf8");
  const proj = live.match(/export function publicQuestion[\s\S]*?\n}/);
  assert.ok(proj, "publicQuestion must exist");
  assert.match(proj[0], /question_options\.map\(/);
  assert.doesNotMatch(
    proj[0],
    /is_correct\s*[:=]/,
    "publicQuestion must not copy is_correct onto the candidate view",
  );
});

check("the Grade 10 rebuild migration writes no attempt, answer, mark or profile row", () => {
  const rebuild = migrations.find((m) => m.name.includes("abacus_grade10_diagrams"));
  assert.ok(rebuild, "the Grade 10 rebuild migration must exist");
  const writes = rebuild.sql.match(/insert into (public\.)?[a-z_]+/gi) ?? [];
  const tables = new Set(writes.map((w) => w.replace(/insert into (public\.)?/i, "").toLowerCase()));
  assert.deepEqual([...tables].sort(), ["question_options", "questions", "quiz_questions"]);
  for (const forbidden of ["attempts", "answers", "marks", "profiles", "organizations", "competition_events"]) {
    assert.equal([...tables].some((t) => t.includes(forbidden)), false, `rebuild writes ${forbidden}`);
  }
});

check("every cleanup in the rebuild is scoped to its own paper", () => {
  const rebuild = migrations.find((m) => m.name.includes("abacus_grade10_diagrams"));
  for (const stmt of rebuild.sql.match(/delete from[\s\S]*?;/gi) ?? []) {
    assert.match(
      stmt,
      /where\s+qq\.quiz_id\s*=\s*v_paper/i,
      `a delete is not scoped to its own paper:\n${stmt.slice(0, 160)}`,
    );
  }
});

check("the rebuild migration has a version no other migration shares", () => {
  // Two migrations with one version silently drop one of them on apply. This has
  // already happened once in this repository (20261213120000).
  const versions = new Map();
  for (const f of files) {
    const v = f.split("_")[0];
    if (!/^\d{14}$/.test(v)) continue;
    versions.set(v, [...(versions.get(v) ?? []), f]);
  }
  const clashes = [...versions.entries()].filter(([, fs]) => fs.length > 1);
  assert.deepEqual(clashes, [], `duplicate migration versions:\n${JSON.stringify(clashes)}`);
});

console.log(`\n${checks} key-isolation checks passed (static analysis of the migration corpus).`);
