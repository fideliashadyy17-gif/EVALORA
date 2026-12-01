// ══════════════════════════════════════════════════════════════════════
// Teacher scope — the difference between "no classes" and "all classes".
//
// A real fail-open bug found by this session: `resolveTeacherScope` read only
// `classes.teacher_id` and `teacher_subjects`, and returned
// `restricted: classIds.length > 0`. A teacher registered through
// `teaching_assignments` — the table the class workspace and the leadership page
// read — therefore resolved to `restricted: false`, i.e. the whole institution.
//
// The decision now lives in a pure function so it is testable without a database,
// and this suite drives that function directly.
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { decideTeacherScope, isAdministrativeRole } = await import("../src/lib/teacherScope.ts");

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};

const input = (over = {}) => ({
  platformRole: "user",
  membershipRole: "teacher",
  taughtClassIds: [],
  taughtSubjectIds: [],
  assignments: [],
  classesForSubjects: [],
  ...over,
});

// ── 1. NO ASSIGNMENTS IS "NOTHING", NOT "EVERYTHING" ─────────────────────
{
  const scope = decideTeacherScope(input());
  eq(scope.restricted, true, "a teacher with no assignment stays restricted — this is the bug that was fixed");
  eq(scope.classIds, [], "with no classes in scope");
  eq(scope.subjectIds, [], "and no subjects");
  check(!scope.restricted === false, "the old fail-open branch would have made this false");
}

// ── 2. ASSIGNMENTS FROM teaching_assignments ARE HONOURED ────────────────
{
  const scope = decideTeacherScope(
    input({ assignments: [{ classId: "class-7", subjectId: "sub-2" }] }),
  );
  eq(scope.restricted, true, "still restricted");
  eq(scope.classIds, ["class-7"], "but the assigned class is visible");
  eq(scope.subjectIds, ["sub-2"], "and its subject");
}

// ── 3. EVERY SOURCE IS MERGED, ONCE ──────────────────────────────────────
{
  const scope = decideTeacherScope(
    input({
      taughtClassIds: ["class-1"],
      taughtSubjectIds: ["sub-9"],
      assignments: [
        { classId: "class-2", subjectId: "sub-9" }, // duplicate subject on purpose
        { classId: "class-1", subjectId: null }, // duplicate class on purpose
      ],
      classesForSubjects: ["class-3", "class-1"], // class-1 again
    }),
  );
  eq(scope.classIds, ["class-1", "class-2", "class-3"], "classes from every source, each once");
  eq(scope.subjectIds, ["sub-9"], "subjects deduplicated");
}

// ── 4. BLANK AND NULL IDS NEVER BECOME A SCOPE ──────────────────────────
{
  const scope = decideTeacherScope(
    input({
      taughtClassIds: [null, undefined, "", "class-1"],
      assignments: [{ classId: null, subjectId: "" }],
      classesForSubjects: [undefined],
    }),
  );
  eq(scope.classIds, ["class-1"], "only real ids survive");
  eq(scope.subjectIds, [], "and no empty subject is invented");
}

// ── 5. ADMINISTRATORS AND SUPER ADMINS ARE NOT NARROWED ──────────────────
{
  for (const role of ["owner", "admin", "school_owner", "school_admin", "OWNER"]) {
    eq(decideTeacherScope(input({ membershipRole: role })).restricted, false, `${role} sees the institution`);
    check(isAdministrativeRole(role), `${role} is recognised as administrative`);
  }
  eq(decideTeacherScope(input({ platformRole: "super_admin" })).restricted, false, "the platform role is honoured");
}

// ── 6. A NON-ADMINISTRATIVE ROLE IS NEVER ADMINISTRATIVE ─────────────────
{
  for (const role of ["teacher", "corrector", "supervisor", "organizer", "participant", "", null, "admin ", "schooladmin"]) {
    check(!isAdministrativeRole(role), `${JSON.stringify(role)} is not administrative`);
  }
  // Specifically: the near-miss spellings must not grant administration.
  eq(decideTeacherScope(input({ membershipRole: "schooladmin" })).restricted, true, "a misspelled admin role stays restricted");
}

// ── 7. THE LOADER USES THE DECISION, AND READS BOTH TABLES ──────────────
{
  const source = readFileSync("src/lib/assessmentContributionsServer.ts", "utf8");
  const start = source.indexOf("export async function resolveTeacherScope(");
  const body = source.slice(start, source.indexOf("\n}\n", start));
  check(body.includes("decideTeacherScope({"), "resolveTeacherScope delegates the decision instead of inlining it");
  check(body.includes('from("teaching_assignments")'), "and reads teaching_assignments, the table the class workspace uses");
  check(body.includes('from("teacher_subjects")'), "as well as the legacy table, so the two cannot disagree");
  // Comments in the loader quote the old expression to explain the fix, so the
  // check reads code lines only.
  const code = body
    .split("\n")
    .filter((line) => !line.trim().startsWith("//") && !line.trim().startsWith("*"))
    .join("\n");
  check(!/restricted:\s*classIds\.length\s*>\s*0/.test(code), "the fail-open expression is gone from the loader's code");
}

console.log(`\n✓ teacher scope isolation — ${n} checks passed\n`);
