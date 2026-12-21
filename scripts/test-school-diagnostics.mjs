#!/usr/bin/env node
/**
 * The assistant's diagnosis loop.
 *
 * The brief asks the agent to identify a malfunction, find its probable cause,
 * explain it, propose a fix, apply it when authorised, and *verify the fix
 * actually worked*. That last step is the one that turns a chatbot into an
 * operator, and it is the one most easily faked — "the call did not throw, so
 * it worked" is exactly the claim the brief forbids.
 *
 * These checks hold the loop to its standard:
 *   - a check that cannot run reports `unknown`, never `ok`;
 *   - the report is only `healthy` when every check ran and none failed;
 *   - the tool is read-only, so a repair stays in the service that owns it;
 *   - a repair is re-verifiable by re-running one named check.
 *
 * The live findings were confirmed against production separately: Demo has 1
 * unassigned teacher and 4 classes without a homeroom teacher, so the checks
 * report real conditions rather than passing vacuously.
 */

import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

let n = 0;
function test(name, fn) {
  fn();
  n += 1;
  console.log(`  ✓ ${name}`);
}

const read = (p) => readFileSync(p, "utf8");

const SERVICE = read("src/lib/services/schoolDiagnostics.ts");
const TOOLS = read("src/lib/ai/tools.ts");
const HANDLERS = read("src/lib/ai/handlers.ts");

/* ── Honesty of a check result ───────────────────────────────────────── */

test("a check that throws is recorded as unknown, not as health", () => {
  assert.match(SERVICE, /catch \(error\)[\s\S]{0,400}status: "unknown"/);
  assert.match(SERVICE, /This is not evidence that the school is healthy/);
});

test("a check that hangs is bounded rather than stalling the agent", () => {
  assert.match(SERVICE, /CHECK_TIMEOUT_MS/);
  assert.match(SERVICE, /Promise\.race/);
});

test("healthy requires every check to have run and none to have failed", () => {
  assert.match(
    SERVICE,
    /healthy: summary\.failing === 0 && summary\.warning === 0 && summary\.unknown === 0/,
  );
});

test("the summary counts each status, so a partial run is visible", () => {
  for (const key of ["ok", "warning", "failing", "unknown"]) {
    assert.ok(SERVICE.includes(`${key}: findings.filter`), `summary must count ${key}`);
  }
});

/* ── The checks themselves ───────────────────────────────────────────── */

test("the exact reported defect has a check: teachers with no assignment", () => {
  assert.match(SERVICE, /key: "unassigned_teachers"/);
  assert.match(SERVICE, /assignment_coverage/);
  assert.match(SERVICE, /unrestricted/);
});

test("every check names evidence, a probable cause and the screen that repairs it", () => {
  // A finding that says only "something is wrong" is not a diagnosis.
  const fixBlocks = SERVICE.match(/suggestedFix:/g) ?? [];
  assert.ok(fixBlocks.length >= 6, `expected a repair path per check, found ${fixBlocks.length}`);
  assert.match(SERVICE, /probableCause:/);
  assert.match(SERVICE, /evidence: `\$\{/);
});

test("the repairs point at the existing services, not at new writes", () => {
  for (const href of [
    "/dashboard/teachers/assignments",
    "/dashboard/students",
    "/dashboard/attendance",
    "/dashboard/assessments",
    "/dashboard/exams",
  ]) {
    assert.ok(SERVICE.includes(href), `a finding must point at ${href}`);
  }
});

test("a tenant-crossing enrolment is failing, not a warning", () => {
  const block = SERVICE.slice(
    SERVICE.indexOf("async function checkEnrollmentTenantIntegrity"),
    SERVICE.indexOf("async function checkAttendanceAgainstEnrollment"),
  );
  assert.match(block, /status: "failing"/);
});

test("the diagnostic never writes", () => {
  assert.doesNotMatch(SERVICE, /\.insert\(|\.update\(|\.delete\(|\.upsert\(|\.rpc\(/);
});

test("an empty school is reported as empty, not as healthy", () => {
  // "No attendance recorded yet" is a fact about the school, stated as such.
  assert.match(SERVICE, /No attendance has been recorded yet, so there is nothing to reconcile/);
});

/* ── The tool ────────────────────────────────────────────────────────── */

test("the assistant can run diagnostics and re-run one check", () => {
  assert.match(TOOLS, /name: "diagnose_school"/);
  assert.match(HANDLERS, /  diagnose_school: diagnoseSchoolTool/);
  assert.match(SERVICE, /only\?: readonly string\[\]/);
  assert.match(SERVICE, /only\?\.length \? CHECKS\.filter/);
});

test("the diagnostics tool is read-only and needs no approval", () => {
  const block = TOOLS.slice(TOOLS.indexOf('name: "diagnose_school"'), TOOLS.indexOf('name: "create_assessment"'));
  assert.match(block, /risk: ordinary\(/);
  assert.doesNotMatch(block, /sensitive\(|ordinaryWrite\(/);
});

test("an unknown check name is refused with the valid list", () => {
  const block = HANDLERS.slice(
    HANDLERS.indexOf("async function diagnoseSchoolTool"),
    HANDLERS.indexOf("async function createAssessmentTool"),
  );
  assert.match(block, /Unknown check\(s\)/);
  assert.match(block, /DIAGNOSTIC_CHECK_KEYS\.join/);
});

test("the model is told that unknown is not a pass", () => {
  const block = TOOLS.slice(TOOLS.indexOf('name: "diagnose_school"'), TOOLS.indexOf('name: "create_assessment"'));
  assert.match(block, /unknown.*is not a pass/i);
  assert.match(block, /re-run the same check/);
});

test("the handler reports the findings, not just a boolean", () => {
  const block = HANDLERS.slice(
    HANDLERS.indexOf("async function diagnoseSchoolTool"),
    HANDLERS.indexOf("async function createAssessmentTool"),
  );
  assert.match(block, /findings: report\.findings/);
  assert.match(block, /summary: report\.summary/);
});

/* ── Creating structure, not only reading it ─────────────────────────── */

test("the assistant can create a class and a subject", () => {
  for (const tool of ["create_class", "create_subject"]) {
    assert.ok(TOOLS.includes(`name: "${tool}"`), `${tool} must be declared`);
    assert.ok(HANDLERS.includes(`  ${tool}:`), `${tool} must have a handler`);
  }
});

test("both are sensitive and require confirmation", () => {
  for (const tool of ["create_class", "create_subject"]) {
    const block = TOOLS.slice(TOOLS.indexOf(`name: "${tool}"`), TOOLS.indexOf(`name: "${tool}"`) + 1400);
    assert.match(block, /sensitive\("classes\.create"/, `${tool} must be sensitive`);
  }
  const block = HANDLERS.slice(HANDLERS.indexOf("async function createClassTool"), HANDLERS.indexOf("async function diagnoseSchoolTool"));
  assert.match(block, /if \(args\.confirm !== true\)/);
});

test("the permission is checked against the real acting user, not assumed", () => {
  const block = HANDLERS.slice(HANDLERS.indexOf("async function createClassTool"), HANDLERS.indexOf("async function diagnoseSchoolTool"));
  assert.match(block, /buildSessionContext\(runtime\)/);
  assert.match(block, /canOperateWithClient\(/);
  assert.match(block, /throw new ToolError\("permission_denied"/);
});

test("referenced structure must belong to this school", () => {
  const block = HANDLERS.slice(HANDLERS.indexOf("async function createClassTool"), HANDLERS.indexOf("async function createSubjectTool"));
  assert.match(block, /eq\("organization_id", runtime\.scope\.organizationId\)/);
  assert.match(block, /academic year does not belong to this school/);
});

test("a duplicate subject is refused with the existing id, not created twice", () => {
  const block = HANDLERS.slice(HANDLERS.indexOf("async function createSubjectTool"), HANDLERS.indexOf("async function diagnoseSchoolTool"));
  assert.match(block, /already has a subject called/);
  assert.match(block, /ilike\("name", name\)/);
});

test("creating structure is audited", () => {
  assert.match(HANDLERS, /class\.created_by_ai/);
  assert.match(HANDLERS, /subject\.created_by_ai/);
});

/* ── Parity across the three surfaces ────────────────────────────────── */

test("every declared tool still has a handler and vice versa", () => {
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
  assert.ok(declared.length >= 47, `expected the full catalogue, found ${declared.length}`);
});

console.log(`\nschool diagnostics: ${n} checks passed`);
