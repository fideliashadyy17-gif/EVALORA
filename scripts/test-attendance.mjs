#!/usr/bin/env node
/**
 * Attendance: storage, rules and the surfaces that reach them.
 *
 * The brief said the module could not be found in the UI. It could not be found
 * because it did not exist — `find src supabase -iname "*attendance*"` returned
 * nothing before this work. So these checks guard a module that was written,
 * not one that was repaired:
 *
 *   - the migration is additive and carries the tenant + enrolment guards;
 *   - the service applies the rules the brief names (roster from real
 *     enrolments, morning and afternoon, locked registers, controlled edits);
 *   - the route exists, is navigable, and is plan-gated by a real module key;
 *   - the AI can reach it (an attendance tool must exist, not just a page).
 *
 * The live behaviour was verified against production separately: a student from
 * another class is refused by the trigger, six enrolled students save, and an
 * Oak administrator sees zero Demo rows. Those results are in the report.
 */

import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";

let n = 0;
function test(name, fn) {
  fn();
  n += 1;
  console.log(`  ✓ ${name}`);
}

const read = (p) => readFileSync(p, "utf8");

const SQL = read("supabase/migrations/20261129090000_attendance.sql");
const PLAN_SQL = read("supabase/migrations/20261129091000_attendance_plan_module.sql");
const SERVICE = read("src/lib/services/attendance.ts");
const PAGE = read("src/app/dashboard/attendance/page.tsx");
const ACTION = read("src/app/dashboard/attendance/actions.ts");
const NAV = read("src/components/dashboard/DashboardChrome.tsx");
const MODULES = read("src/lib/modules.ts");

/* ── Storage ──────────────────────────────────────────────────────────── */

test("both tables exist in the migration and nothing is dropped", () => {
  assert.match(SQL, /create table if not exists public\.attendance_sessions/);
  assert.match(SQL, /create table if not exists public\.attendance_records/);
  // `on delete cascade` is a foreign-key clause, not a destructive statement —
  // assert on the statements themselves.
  assert.doesNotMatch(SQL, /^\s*drop table\b|^\s*delete from\b|^\s*truncate\b/im);
});

test("a class has one register per day and slot", () => {
  assert.match(SQL, /unique \(class_id, session_date, session_slot\)/);
});

test("a student appears at most once in a register", () => {
  assert.match(SQL, /unique \(session_id, student_id\)/);
});

test("the four statuses the brief names are the only ones storable", () => {
  const check = SQL.match(/status text not null check \(status in \(([^)]*)\)\)/)?.[1] ?? "";
  for (const status of ["present", "absent", "late", "excused"]) {
    assert.ok(check.includes(`'${status}'`), `status ${status} must be storable`);
  }
});

test("both session slots exist", () => {
  const check = SQL.match(/session_slot text not null check \(session_slot in \(([^)]*)\)\)/)?.[1] ?? "";
  assert.ok(check.includes("'morning'"), "morning register");
  assert.ok(check.includes("'afternoon'"), "afternoon register");
});

test("a record must match its session's organization", () => {
  assert.match(SQL, /session_org <> new\.organization_id/);
  assert.match(SQL, /raise exception 'attendance record organization/);
});

test("a student cannot be marked outside a class they are enrolled in", () => {
  assert.match(SQL, /student_enrollments/);
  assert.match(SQL, /raise exception 'student % is not enrolled/);
});

test("row level security is enabled on both tables", () => {
  assert.match(SQL, /alter table public\.attendance_sessions enable row level security/);
  assert.match(SQL, /alter table public\.attendance_records enable row level security/);
});

test("reads need membership and writes reuse the existing content permission", () => {
  assert.match(SQL, /using \(public\.is_org_member\(organization_id\) or public\.is_super_admin\(\)\)/i);
  assert.match(SQL, /public\.can_create_content\(organization_id\)/);
});

test("the reporting view obeys the caller's row policy", () => {
  assert.match(SQL, /security_invoker = true/);
});

/* ── Plan gating ──────────────────────────────────────────────────────── */

test("attendance is stated explicitly for all three plan tiers", () => {
  for (const slug of ["free", "premium", "institution"]) {
    assert.match(PLAN_SQL, new RegExp(`jsonb_build_object\\('attendance', true\\)\\s*\\nwhere slug = '${slug}'`), `${slug} plan`);
  }
});

test("the plan migration is additive", () => {
  assert.doesNotMatch(PLAN_SQL, /^\s*drop\b|^\s*delete\b|^\s*truncate\b/im);
});

test("attendance is a real catalog module with a real route", () => {
  assert.match(MODULES, /key: "attendance"/);
  assert.match(MODULES, /surface: \{ kind: "nav", hrefs: \["\/dashboard\/attendance"\] \}/);
  assert.ok(existsSync("src/app/dashboard/attendance/page.tsx"), "the advertised route must exist");
});

/* ── Service rules ────────────────────────────────────────────────────── */

test("the roster comes from real enrolments, not a stored copy", () => {
  assert.match(SERVICE, /from\("student_enrollments"\)[\s\S]{0,200}eq\("status", "active"\)/);
});

test("a locked register refuses edits", () => {
  assert.match(SERVICE, /failure: "session_locked"/);
  assert.match(SERVICE, /Unlock it before editing/);
});

test("marks for students outside the class are refused, not silently dropped", () => {
  assert.match(SERVICE, /failure: "student_not_enrolled"/);
});

test("saving is an upsert, so re-saving never duplicates a register", () => {
  assert.match(SERVICE, /upsert\(rows, \{ onConflict: "session_id,student_id" \}\)/);
});

test("the service refuses to act without the caller's permission result", () => {
  assert.match(SERVICE, /if \(!allowed\) return \{ ok: false/);
});

test("every save is audited with class, date and slot", () => {
  assert.match(SERVICE, /attendance\.register_saved/);
  assert.match(SERVICE, /session_date: sessionDate, session_slot: sessionSlot/);
});

test("locking and unlocking are audited separately", () => {
  assert.match(SERVICE, /attendance\.register_locked/);
  assert.match(SERVICE, /attendance\.register_unlocked/);
});

/* ── Surfaces ─────────────────────────────────────────────────────────── */

test("attendance is reachable from the dashboard navigation", () => {
  assert.match(NAV, /href: "\/dashboard\/attendance"/);
});

test("the page filters by academic year, class, date and session", () => {
  for (const field of ["Academic year", "Class", "Date", "Session"]) {
    assert.ok(PAGE.includes(field), `selector: ${field}`);
  }
});

test("the page offers both morning and afternoon", () => {
  assert.match(PAGE, /value="morning"/);
  assert.match(PAGE, /value="afternoon"/);
});

test("the page shows history and a totals strip", () => {
  assert.match(PAGE, /Recent registers for this class/);
  assert.match(PAGE, /Unmarked/);
});

test("an unmarked row is not silently submitted as a status", () => {
  assert.match(ACTION, /if \(!status\) continue;/);
});

test("the server action checks permission before touching the service", () => {
  assert.match(ACTION, /canOperate\(ctx, org\.id, "classes\.edit", "attendance"\)/);
  assert.match(ACTION, /redirect\(`\$\{back\}&e=forbidden`\)/);
});

test("submitting nothing is refused rather than reported as saved", () => {
  assert.match(ACTION, /entries\.length === 0/);
  assert.match(ACTION, /No status was selected, so nothing was saved/);
});

/* ── The AI can work the module, not merely describe it ───────────────── */

const TOOLS = read("src/lib/ai/tools.ts");
const HANDLERS = read("src/lib/ai/handlers.ts");

test("the assistant has an attendance tool for each real operation", () => {
  for (const tool of ["read_attendance_register", "record_attendance", "lock_attendance_register"]) {
    assert.ok(TOOLS.includes(`name: "${tool}"`), `${tool} must be declared`);
    assert.ok(HANDLERS.includes(`  ${tool}:`), `${tool} must have a handler`);
  }
});

test("no attendance tool exists without a handler, or a handler without a tool", () => {
  // Both catalogues: organization tools live in tools.ts, SaaS console tools
  // in saasTools.ts — the HANDLERS map serves both surfaces.
  const SAAS_TOOLS = read("src/lib/ai/saasTools.ts");
  const declared = [...(TOOLS + "\n" + SAAS_TOOLS).matchAll(/^    name: "([a-z_]+)"/gm)].map((x) => x[1]);
  const mapBlock = HANDLERS.slice(HANDLERS.indexOf("const HANDLERS"), HANDLERS.indexOf("export async function runTool"));
  // The dispatch map spreads SAAS_HANDLERS (saasTools.ts) into the literal, so
  // the SaaS keys must be counted from that map too or every platform tool
  // looks handler-less.
  const saasMapBlock = SAAS_TOOLS.slice(SAAS_TOOLS.indexOf("SAAS_HANDLERS: Record"), SAAS_TOOLS.indexOf("\n};", SAAS_TOOLS.indexOf("SAAS_HANDLERS: Record")) + 3);
  const mapped = [
    ...[...mapBlock.matchAll(/^\s{2}([a-z_]+):/gm)].map((m) => m[1]),
    ...[...saasMapBlock.matchAll(/^  ([a-z_]+):/gm)].map((m) => m[1]),
  ];
  assert.deepEqual(declared.filter((x) => !mapped.includes(x)), [], "tools with no handler");
  assert.deepEqual(mapped.filter((x) => !declared.includes(x)), [], "handlers with no declaration");
});

test("attendance tools declare the permission and the module they need", () => {
  assert.match(TOOLS, /name: "read_attendance_register"[\s\S]{0,2000}?ordinary\("classes\.view", "attendance"\)/);
  assert.match(TOOLS, /name: "record_attendance"[\s\S]{0,2000}?ordinaryWrite\("classes\.edit", "attendance"\)/);
  assert.match(TOOLS, /name: "lock_attendance_register"[\s\S]{0,2000}?sensitive\("classes\.edit", "attendance"\)/);
});

test("the AI reuses the dashboard's service rather than reimplementing the rule", () => {
  const block = HANDLERS.slice(HANDLERS.indexOf("async function readAttendanceRegister"), HANDLERS.indexOf("async function transferStudent"));
  assert.match(block, /import\("\.\.\/services\/attendance"\)/, "must import the shared service");
  assert.match(block, /saveRegister\(/, "writes go through the same service as the form");
  assert.match(block, /loadRegister\(/, "reads go through the same service as the page");
  // A second implementation of "who is enrolled" would drift from the first.
  assert.doesNotMatch(block, /from\("student_enrollments"\)/, "the handler must not query the roster itself");
});

test("writing marks requires explicit human confirmation", () => {
  const block = HANDLERS.slice(HANDLERS.indexOf("async function recordAttendance"), HANDLERS.indexOf("async function lockAttendanceRegister"));
  assert.match(block, /if \(args\.confirm !== true\)/, "record_attendance must refuse without confirm");
  assert.match(block, /confirm the marks with a human first/);
});

test("the assistant is told the truth about an untaken register", () => {
  // The model must not be able to read "no register" as "everyone present".
  assert.match(HANDLERS, /no \$\{sessionSlot\} register was taken on/);
  assert.match(HANDLERS, /register_status: register\.status \?\? "not_taken"/);
  assert.match(TOOLS, /do not assume everyone was present/);
});

test("attendance is a page the assistant understands", () => {
  const CONTEXT = read("src/app/dashboard/ai/pageContext.ts");
  assert.match(CONTEXT, /dashboard\\\/attendance[^\n]*surface: "attendance"/);
  assert.match(CONTEXT, /attendance: "the attendance register"/);
  assert.match(PAGE, /<AssistantPanel/, "the page carries the assistant");
});

/* ── Assessments and homework ─────────────────────────────────────────── */

const ASSESS_SQL = read("supabase/migrations/20261129092000_assessment_deadlines.sql");
const ASSESS_LIB = read("src/lib/assessmentContributions.ts");
const ASSESS_SRV = read("src/lib/assessmentContributionsServer.ts");
const ASSESS_CLIENT = read("src/components/assessments/AssessmentWorkspaceClient.tsx");

test("homework is an existing assessment category, not a second system", () => {
  assert.match(ASSESS_LIB, /key: "homework"/, "homework must already be a category");
  // If a second homework table or module ever appears, this is the place to notice.
  assert.doesNotMatch(ASSESS_SQL, /create table/i, "deadlines are columns on the existing table, not a new one");
});

test("a deadline is additive and cannot precede the assessment date", () => {
  assert.match(ASSESS_SQL, /add column if not exists due_on date/);
  assert.match(ASSESS_SQL, /check \(due_on is null or due_on >= assessed_on\)/);
});

test("existing assessments keep their behaviour (submission defaults to not_required)", () => {
  assert.match(ASSESS_SQL, /submission_state text not null default 'not_required'/);
});

test("the validator refuses a deadline earlier than the assessment date", () => {
  assert.match(ASSESS_LIB, /dueOn < assessedOn/);
  assert.match(ASSESS_LIB, /deadline cannot be earlier than the assessment date/);
});

test("a deadline marks work as expected; no deadline leaves it not required", () => {
  assert.match(ASSESS_SRV, /submission_state: draft\.dueOn \? "expected" : "not_required"/);
});

test("the deadline reaches the form and the list", () => {
  assert.match(ASSESS_CLIENT, /label="Deadline"/);
  assert.match(ASSESS_CLIENT, /due \$\{assessment\.dueOn\}/);
});

test("the assistant can create an assessment and record its marks", () => {
  for (const tool of ["create_assessment", "record_assessment_scores"]) {
    assert.ok(TOOLS.includes(`name: "${tool}"`), `${tool} must be declared`);
    assert.ok(HANDLERS.includes(`  ${tool}:`), `${tool} must have a handler`);
  }
});

test("AI assessment writes reuse the existing service and require confirmation", () => {
  const block = HANDLERS.slice(HANDLERS.indexOf("async function createAssessmentTool"), HANDLERS.indexOf("async function readAttendanceRegister"));
  assert.match(block, /import\("\.\.\/assessmentContributionsServer"\)/, "must use the existing service");
  assert.match(block, /createAssessment\(/, "creates through the real service");
  assert.match(block, /saveAssessmentScores\(/, "scores through the real service");
  // The service performs its own authorization against the acting user.
  assert.match(block, /buildSessionContext\(runtime\)/, "must resolve the real acting user, not borrow the executor");
  assert.match(block, /if \(args\.confirm !== true\)/, "both writes must refuse without confirm");
});

test("an AI-created assessment is a draft, so nothing is published by omission", () => {
  const block = HANDLERS.slice(HANDLERS.indexOf("async function createAssessmentTool"), HANDLERS.indexOf("async function recordAssessmentScores"));
  assert.doesNotMatch(block, /status:\s*"published"/);
  assert.match(ASSESS_SRV, /status: "draft"/);
});

console.log(`\nattendance: ${n} checks passed`);
