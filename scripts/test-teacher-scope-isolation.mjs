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


// ══════════════════════════════════════════════════════════════════════
// 2. THE SCOPE RULE HAS TO BE APPLIED, NOT JUST DECIDED.
//
// The first version of this fix corrected `decideTeacherScope` — and left six
// call sites writing the narrowing by hand as
// `restricted && classIds.length > 0 && !classIds.includes(id)`.
//
// Read that condition carefully: when a teacher has NO assigned class the middle
// term is false, so the guard is false, so the request is ALLOWED. The loader
// then queried with the service-role client, which bypasses RLS entirely. So the
// gradebook, the assessment studio, the class workspace and the student record
// each returned the whole institution's data to a teacher assigned to nothing.
//
// Fixing the decision was necessary and not sufficient. These checks assert the
// shape of the *call sites*, because that is where the bug actually lived.
// ══════════════════════════════════════════════════════════════════════
{
  const { canSeeClass, canSeeSubject, isRestrictedToNothing } = await import("../src/lib/teacherScope.ts");

  const empty = { restricted: true, classIds: [], subjectIds: [] };
  const oneClass = { restricted: true, classIds: ["c1"], subjectIds: [] };
  const subjectScoped = { restricted: true, classIds: ["c1"], subjectIds: ["s1"] };
  const admin = { restricted: false, classIds: [], subjectIds: [] };

  // The helpers themselves: the empty case is the whole point.
  check(canSeeClass(empty, "c1") === false, "a teacher assigned to nothing sees no class");
  check(canSeeClass(empty, null) === false, "and no null-classed row either");
  check(canSeeClass(oneClass, "c1") === true, "an assigned class is visible");
  check(canSeeClass(oneClass, "c2") === false, "another class is not");
  check(canSeeClass(admin, "c2") === true, "an administrator is unrestricted");
  check(isRestrictedToNothing(empty) === true, "empty scope is flagged before a query is built");
  check(isRestrictedToNothing(oneClass) === false, "a populated scope is not");
  check(isRestrictedToNothing(admin) === false, "an administrator is never 'restricted to nothing'");

  check(canSeeSubject(empty, "s1") === true, "a class-scoped teacher is not narrowed by subject");
  check(canSeeSubject(subjectScoped, "s1") === true, "a subject-scoped teacher sees their subject");
  check(canSeeSubject(subjectScoped, "s2") === false, "and not another subject");
  check(canSeeSubject(subjectScoped, null) === false, "and not a subject-less row");
  check(canSeeSubject(admin, null) === true, "an administrator is not narrowed by subject");

  // No call site may re-type the fail-open condition. This is the exact string
  // that caused the defect, and it must not appear anywhere in src/.
  const files = [
    "src/lib/gradebookServer.ts",
    "src/lib/assessmentContributionsServer.ts",
    "src/lib/assessmentHandinsServer.ts",
    "src/lib/classWorkspaceServer.ts",
    "src/lib/institutionServer.ts",
    "src/app/dashboard/students/[id]/page.tsx",
  ];
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    const code = src
      .split("\n")
      .filter((line) => !line.trim().startsWith("//") && !line.trim().startsWith("*"))
      .join("\n");
    check(
      !/restricted\s*&&\s*[\w.]*classIds\.length\s*>\s*0/.test(code),
      `${file} must not re-introduce 'restricted && classIds.length > 0'`,
    );
    check(
      !/scope\.restricted\s*&&\s*scope\.subjectIds\.length\s*>\s*0/.test(code),
      `${file} must not re-introduce 'restricted && subjectIds.length > 0'`,
    );
    check(
      !/if\s*\(\s*(assessment|draft|contribution)\.class_id\s*&&\s*!\s*scope\.classIds/.test(code),
      `${file} must not skip the class check when class_id is null`,
    );
  }

  // And the guards that replaced them must actually be present, so a future edit
  // that deletes the check fails here rather than in production.
  check(
    /if \(isRestrictedToNothing\(scope\)\)/.test(readFileSync("src/lib/gradebookServer.ts", "utf8")),
    "the gradebook short-circuits an empty scope instead of dropping the filter",
  );
  check(
    /if \(!canSeeClass\(scope, classId\)\) return null/.test(readFileSync("src/lib/classWorkspaceServer.ts", "utf8")),
    "the class workspace refuses a class outside the scope",
  );
  check(
    /canSeeClass\(scope, String\(klass\.id\)\)/.test(readFileSync("src/lib/institutionServer.ts", "utf8")),
    "the institution overview filters classes through the helper",
  );
  check(
    /if \(!canSeeClass\(scope, assessment\.class_id/.test(readFileSync("src/lib/assessmentContributionsServer.ts", "utf8")),
    "saving scores checks the class even when the actor is unrestricted",
  );
  check(
    /if \(!canSeeClass\(scope, assessment\.class_id/.test(readFileSync("src/lib/assessmentHandinsServer.ts", "utf8")),
    "saving hand-ins checks the class too",
  );
}

console.log(`\n✓ teacher scope isolation — ${n} checks passed\n`);
