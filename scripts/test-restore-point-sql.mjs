// ══════════════════════════════════════════════════════════════════════
// Restore-point verification must be safe to run in production.
//
// The script in docs/ops/restore-point-verification.sql is meant to be pasted
// into an incident. That makes two things non-negotiable, and both are checked
// here rather than trusted: it must write NOTHING, and it must actually cover the
// relationships a restore can break.
// ══════════════════════════════════════════════════════════════════════
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};

const sql = readFileSync("docs/ops/restore-point-verification.sql", "utf8");
const body = sql
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n");

// ── 1. IT WRITES NOTHING ─────────────────────────────────────────────────
for (const forbidden of [
  ["insert into", /\binsert\s+into\b/i],
  ["update ", /\bupdate\s+public\./i],
  ["delete from", /\bdelete\s+from\b/i],
  ["truncate", /\btruncate\b/i],
  ["drop ", /\bdrop\s+(table|column|policy|function|index)\b/i],
  ["alter table", /\balter\s+table\b/i],
  ["create table", /\bcreate\s+table\b/i],
  ["grant", /\bgrant\b/i],
]) {
  check(!forbidden[1].test(body), `the restore-point script never runs ${forbidden[0].trim()} — it must be safe in production`);
}

// ── 2. IT COUNTS WHAT A RESTORE MUST REPRODUCE ───────────────────────────
for (const table of [
  "organizations",
  "students",
  "student_enrollments",
  "classes",
  "campuses",
  "exams",
  "exam_attempts",
  "assessment_contributions",
  "assessment_contribution_scores",
  "assessment_handins",
  "attendance_sessions",
  "attendance_records",
]) {
  check(body.includes(`('${table}')`), `row counts cover ${table}`);
}

// ── 3. IT CHECKS THE RELATIONSHIPS A RESTORE BREAKS ──────────────────────
for (const relation of [
  "enrolments pointing at a missing student",
  "enrolments pointing at a missing class",
  "classes on a campus of another organization",
  "students on a campus of another organization",
  "scores on a missing assessment",
  "hand-ins on a missing assessment",
  "hand-ins for a student outside the assessment organization",
  "attendance records on a missing session",
  "attendance records for a student outside the session organization",
  "attempts on a missing examination",
  "answers on a missing attempt",
  "duplicate active primary campus in one organization",
]) {
  check(body.includes(relation), `integrity covers: ${relation}`);
}

// ── 4. IT NAMES THE SCHEMA HEAD ──────────────────────────────────────────
check(
  /from supabase_migrations\.schema_migrations/i.test(body),
  "the script reports the migration head, so a restored database can be matched to the code that wrote it",
);
check(
  !/pg_restore|drop\s+schema\s+public\s+cascade/i.test(body),
  "and it never resets a schema: the destructive step is a NEW project, compared against this output",
);

console.log(`\n✓ restore-point script — ${n} checks passed\n`);
