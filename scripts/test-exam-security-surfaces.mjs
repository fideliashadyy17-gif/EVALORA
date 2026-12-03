// Regression contracts for the two dashboards, candidate surface and timing.
//
//   node scripts/test-exam-security-surfaces.mjs
//
// The lifecycle and authorization suites exercise behavior. This suite keeps
// the UI/route wiring from silently drifting: both dashboards expose the same
// incident/recovery surface, the Organization Admin queries are tenant-pinned,
// the Super Admin surface is requireSuperAdmin-gated, candidate routes honour
// the security-resume deadline, and no path turns a network outage into an
// incident.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(path, "utf8");
let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

const orgExamPage = read("src/app/dashboard/exams/[id]/page.tsx");
const orgMonitoring = read("src/app/dashboard/monitoring/page.tsx");
const superMonitoring = read("src/app/admin/examinations/monitoring/page.tsx");
const orgAction = read("src/app/dashboard/exams/actions.ts");
const superAction = read("src/app/admin/examinations/actions.ts");
const panel = read("src/components/exam/SecurityIncidentsPanel.tsx");
const panelActions = read("src/components/exam/SecurityIncidentActions.tsx");
const lifecycle = read("src/lib/examSecurityServer.ts");
const native = read("desktop/src/securityMonitor.js");
const main = read("desktop/src/main.js");
const client = read("src/app/take-exam/[attemptId]/TakeExamClient.tsx");

check("Organization Admin examination detail shows incidents scoped to its own organization", () => {
  assert.match(orgExamPage, /listSecurityIncidents\(createAdminClient\(\), \{ organizationId: org\.id, examId: id \}\)/);
  assert.match(orgExamPage, /<SecurityIncidentsPanel/);
  assert.match(orgExamPage, /action=\{authorizeSecurityRecoveryAction\}/);
});

check("Organization Admin monitoring exposes the same authorized action, tenant-pinned", () => {
  assert.match(orgMonitoring, /listSecurityIncidents\(admin, \{ organizationId: org\.id, examId: selectedExamId \|\| null \}\)/);
  assert.match(orgMonitoring, /<SecurityIncidentsPanel/);
  assert.match(orgMonitoring, /action=\{authorizeSecurityRecoveryAction\}/);
});

check("Super Admin monitoring has cross-organization visibility behind requireSuperAdmin", () => {
  assert.match(superMonitoring, /await requireSuperAdmin\(\)/);
  assert.match(superMonitoring, /listSecurityIncidents\(admin, \{ examId: sp\.exam \|\| null \}\)/);
  assert.match(superMonitoring, /showOrganization/);
  assert.match(superMonitoring, /action=\{authorizeSecurityRecoveryAsAdmin\}/);
});

check("both server actions enforce their own authorization boundary", () => {
  assert.match(orgAction, /canOperate\(ctx, org\.id, "proctoring\.manage", "proctoring"\)/);
  assert.match(orgAction, /organizationId: org\.id,\s+isSuperAdmin: false/);
  assert.match(superAction, /await requireSuperAdmin\(\)/);
  assert.match(superAction, /organizationId: null,\s+isSuperAdmin: true/);
});

check("the shared table displays student, exam, reason, attempt, submission, time and actions", () => {
  for (const label of ["Student", "Examination", "Incident reason", "Attempt", "Submitted", "Time left", "Status", "Authorized action"]) {
    assert.ok(panel.includes(`>${label}<`), `missing column ${label}`);
  }
  assert.match(panelActions, /window\.confirm/);
  assert.match(panelActions, /CONTINUE EXAM/);
  assert.match(panelActions, /RESTART EXAM/);
});

check("every authoritative candidate/sweep path consumes the security-resume deadline", () => {
  for (const path of [
    "src/app/api/exam/state/route.ts",
    "src/app/api/exam/submit/route.ts",
    "src/lib/examSubmission.ts",
    "src/lib/expiredAttempts.ts",
  ]) {
    assert.match(read(path), /security_deadline_at/, `${path} ignores security_deadline_at`);
  }
  for (const path of [
    "src/app/api/exam/save/route.ts",
    "src/app/api/exam/presence/route.ts",
    "src/app/dashboard/monitoring/page.tsx",
    "src/app/api/exam/access/route.ts",
    "src/app/api/exam/link-access/route.ts",
    "src/app/api/livekit/token/route.ts",
  ]) {
    assert.match(read(path), /authoritativeAttemptDeadline/, `${path} does not use the authoritative deadline`);
  }
});

check("the candidate surface arms native monitoring and re-reads authoritative state", () => {
  assert.match(client, /armNativeSecurity\(attemptId, token\)/);
  assert.match(client, /disarmNativeSecurity\(\)/);
  assert.match(client, /onNativeSecurityEvent\(/);
  assert.match(client, /reportSecurityInterruption\(/);
  assert.match(client, /loadRef\.current\?\.\(\)/);
});

check("no network-state path can create an incident, and no gesture is fabricated", () => {
  assert.doesNotMatch(native, /THREE_FINGER_GESTURE/);
  assert.doesNotMatch(main, /THREE_FINGER_GESTURE/);
  assert.doesNotMatch(native, /navigator\.onLine|networkState/i);
  assert.doesNotMatch(read("src/lib/expiredAttempts.ts"), /examSecurity/);
  assert.doesNotMatch(read("src/lib/connectionLost.ts"), /examSecurity/);
  assert.doesNotMatch(read("src/lib/examSubmission.ts"), /security_interruption/);
});

check("the lifecycle writes tenant/actor/student/exam/attempt audit linkage", () => {
  assert.match(lifecycle, /action: `exam\.security_\$\{facts\.action\}`/);
  for (const field of ["actor_id", "organization_id", "student_id", "exam_id", "attempt_id", "resulting_attempt_id", "remaining_seconds"]) {
    assert.ok(lifecycle.includes(field), `audit field ${field} missing`);
  }
});

console.log(`\n${passed} exam-security dashboard/surface checks passed.`);
