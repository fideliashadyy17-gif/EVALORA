// End-to-end examination security lifecycle with the actual server modules and
// a mocked Supabase boundary.
//
//   node scripts/test-exam-security-lifecycle.mjs
//
// Covers: native interruption -> automatic security submission -> deduplicated
// incident -> exact server-authoritative remaining time -> CONTINUE EXAM on the
// same attempt, and separately RESTART EXAM with a genuinely new attempt.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const tmpFiles = [];
function compile(file, name) {
  const target = path.join(ROOT, "scripts", name);
  const source = readFileSync(path.join(ROOT, file), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  writeFileSync(target, output);
  tmpFiles.push(target);
  const m = new Module(target);
  m.filename = target;
  m.paths = Module._nodeModulePaths(path.dirname(target));
  m._compile(output, target);
  return m;
}

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const EXAM_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CANDIDATE_A = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ATTEMPT_A = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const STUDENT_A = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const EVENT_1 = "11111111-1111-4111-8111-111111111111";
const EVENT_2 = "22222222-2222-4222-8222-222222222222";

const state = {
  organizations: [{ id: ORG_A, name: "Org A" }, { id: ORG_B, name: "Org B" }],
  exams: [{ id: EXAM_A, organization_id: ORG_A, title: "Mathematics", duration_minutes: 60, ends_at: null, quiz_id: "quiz-a", settings: {}, deleted_at: null }],
  exam_candidates: [{ id: CANDIDATE_A, exam_id: EXAM_A, student_id: STUDENT_A, full_name: "Ada Student", status: "in_progress" }],
  exam_attempts: [{
    id: ATTEMPT_A,
    exam_id: EXAM_A,
    candidate_id: CANDIDATE_A,
    student_id: STUDENT_A,
    status: "in_progress",
    started_at: "2026-12-03T10:00:00.000Z",
    submitted_at: null,
    extension_minutes: 0,
    question_order: ["q1", "q2"],
    flagged: [],
    attempt_number: 1,
    security_resume_count: 0,
    lockdown_verified: true,
  }],
  exam_presence: [{ attempt_id: ATTEMPT_A, current_question: 2 }],
  exam_answers: [{ id: "answer-1", attempt_id: ATTEMPT_A, question_id: "q1", answer: { choice: "B" } }],
  exam_security_incidents: [],
  exam_security_actions: [],
  exam_result_events: [],
  audit_logs: [],
};

const writes = [];
function makeDb() {
  return {
    from(table) {
      let mode = "select";
      let payload = null;
      let filters = [];
      let limitN = null;
      const q = {
        select() { return q; },
        insert(value) { mode = "insert"; payload = value; return q; },
        update(value) { mode = "update"; payload = value; return q; },
        eq(key, value) { filters.push((row) => row[key] === value); return q; },
        in(key, values) { filters.push((row) => values.includes(row[key])); return q; },
        order() { return q; },
        limit(n) { limitN = n; return q; },
        maybeSingle() { return execute(true); },
        single() { return execute(true); },
        then(resolve, reject) { return execute(false).then(resolve, reject); },
      };
      async function execute(single) {
        const rows = state[table] ?? (state[table] = []);
        if (mode === "insert") {
          const items = Array.isArray(payload) ? payload : [payload];
          const inserted = [];
          for (const item of items) {
            if (table === "exam_security_incidents" && rows.some((row) => row.attempt_id === item.attempt_id)) {
              return { data: null, error: { code: "23505", message: "duplicate key uq_exam_security_incident_attempt" } };
            }
            if (table === "exam_attempts" && rows.some((row) => row.candidate_id === item.candidate_id && row.attempt_number === item.attempt_number)) {
              return { data: null, error: { code: "23505", message: "duplicate key uq_exam_attempts_number" } };
            }
            const row = { id: item.id ?? crypto.randomUUID(), created_at: new Date().toISOString(), ...item };
            rows.push(row);
            inserted.push(row);
          }
          writes.push({ table, mode, payload });
          return { data: single ? inserted[0] ?? null : inserted, error: null };
        }
        if (mode === "update") {
          const matched = rows.filter((row) => filters.every((fn) => fn(row)));
          for (const row of matched) Object.assign(row, payload);
          writes.push({ table, mode, payload, matched: matched.length });
          return { data: single ? matched[0] ?? null : matched, error: null };
        }
        let found = rows.filter((row) => filters.every((fn) => fn(row)));
        if (limitN !== null) found = found.slice(0, limitN);
        return { data: single ? found[0] ?? null : found, error: null };
      }
      return q;
    },
  };
}
const db = makeDb();

const deadlineModule = compile("src/lib/examDeadline.ts", "__sec_deadline.cjs");
const pauseModule = compile("src/lib/examPause.ts", "__sec_pause.cjs");
let securityModule;
let serverModule;

const oldLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent?.filename?.endsWith("__sec_rules.cjs")) {
    if (request === "./examDeadline" || request === "@/lib/examDeadline") return deadlineModule.exports;
    if (request === "./examPause" || request === "@/lib/examPause") return pauseModule.exports;
  }
  if (parent?.filename?.endsWith("__sec_server.cjs")) {
    if (request === "./examDeadline" || request === "@/lib/examDeadline") return deadlineModule.exports;
    if (request === "./examPause" || request === "@/lib/examPause") return pauseModule.exports;
    if (request === "./examSecurity") return securityModule.exports;
    if (request === "./exam") {
      return {
        loadAttemptContext: async (_admin, attemptId, token) => {
          const attempt = state.exam_attempts.find((row) => row.id === attemptId);
          if (!attempt || token !== "valid-token") return null;
          return {
            attempt,
            exam: state.exams.find((row) => row.id === attempt.exam_id),
            candidate: state.exam_candidates.find((row) => row.id === attempt.candidate_id),
          };
        },
        attemptRows: async () => [{ questions: { id: "q1" } }, { questions: { id: "q2" } }],
        gradeAttemptDetailed: async () => ({
          score: 3, max: 4, autoScore: 3, autoMax: 4, failedCount: 0, ungradedCount: 0,
        }),
      };
    }
  }
  return oldLoad.apply(this, arguments);
};
securityModule = compile("src/lib/examSecurity.ts", "__sec_rules.cjs");
serverModule = compile("src/lib/examSecurityServer.ts", "__sec_server.cjs");
Module._load = oldLoad;

const { recordSecurityInterruption, authorizeSecurityRecovery } = serverModule.exports;
const { authoritativeAttemptDeadline, remainingSecondsAt, securityReasonLabel } = securityModule.exports;
const { submissionWindow } = deadlineModule.exports;

let nowMs = Date.parse("2026-12-03T10:23:00.000Z");
const realNow = Date.now;
Date.now = () => nowMs;

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}
function resetAttempt() {
  const attempt = state.exam_attempts[0];
  Object.assign(attempt, {
    status: "in_progress",
    submitted_at: null,
    started_at: "2026-12-03T10:00:00.000Z",
    extension_minutes: 0,
    security_reason: null,
    security_submitted_at: null,
    security_remaining_seconds: null,
    security_resume_question: null,
    security_deadline_at: null,
    security_resume_count: 0,
    security_last_action: null,
    lockdown_verified: true,
    score: null,
    max_score: null,
  });
  state.exam_security_incidents.length = 0;
  state.exam_security_actions.length = 0;
  state.audit_logs.length = 0;
  state.exam_result_events.length = 0;
  state.exam_candidates[0].status = "in_progress";
  writes.length = 0;
}

try {
  await test("a native interruption at 23/60 minutes auto-submits with exactly 37 minutes", async () => {
    resetAttempt();
    const result = await recordSecurityInterruption(db, {
      attemptId: ATTEMPT_A,
      token: "valid-token",
      eventId: EVENT_1,
      reason: "WINDOW_MINIMIZED",
      source: "lockdown_native",
      occurredAt: new Date(nowMs).toISOString(),
    });
    assert.equal(result.ok, true);
    assert.equal(result.remainingSeconds, 37 * 60);
    assert.equal(result.alreadyRecorded, false);
    const attempt = state.exam_attempts[0];
    assert.equal(attempt.status, "auto_submitted");
    assert.equal(attempt.security_reason, "WINDOW_MINIMIZED");
    assert.equal(attempt.security_remaining_seconds, 2220);
    assert.equal(attempt.security_resume_question, 2);
    assert.equal(attempt.score, 3);
    assert.equal(state.exam_candidates[0].status, "submitted");
    assert.equal(state.exam_security_incidents.length, 1);
    assert.equal(state.exam_security_incidents[0].reason, "WINDOW_MINIMIZED");
    assert.equal(state.exam_security_incidents[0].status, "open");
    assert.equal(state.exam_result_events.length, 1);
    assert.equal(state.exam_result_events[0].metadata.reason, "security_interruption");
  });

  await test("Windows key / Start menu / harmless focus change never auto-submits — answers preserved", async () => {
    resetAttempt();
    // Even with answered questions present
    assert.equal(state.exam_answers.length, 1);
    const beforeStatus = state.exam_attempts[0].status;
    const result = await recordSecurityInterruption(db, {
      attemptId: ATTEMPT_A,
      token: "valid-token",
      eventId: crypto.randomUUID(),
      reason: "WINDOW_FOCUS_LOST",
      source: "lockdown_native",
      occurredAt: new Date(nowMs).toISOString(),
    });
    assert.equal(result.ok, true);
    assert.equal(result.ignored, true);
    assert.equal(result.reason, "harmless_focus_change");
    assert.equal(state.exam_attempts[0].status, beforeStatus, "examination must remain intact");
    assert.equal(state.exam_attempts[0].security_reason, null);
    assert.equal(state.exam_security_incidents.length, 0, "no incident for harmless focus change");
    assert.equal(state.exam_answers[0].answer.choice, "B", "answers preserved");

    // FULLSCREEN_EXIT is also harmless
    const result2 = await recordSecurityInterruption(db, {
      attemptId: ATTEMPT_A,
      token: "valid-token",
      eventId: crypto.randomUUID(),
      reason: "FULLSCREEN_EXIT",
      source: "lockdown_native",
      occurredAt: new Date(nowMs).toISOString(),
    });
    assert.equal(result2.ok, true);
    assert.equal(result2.ignored, true);
    assert.equal(state.exam_attempts[0].status, "in_progress");
    assert.equal(state.exam_security_incidents.length, 0);

    // Repeating the Windows-key press does not create duplicates either
    const result3 = await recordSecurityInterruption(db, {
      attemptId: ATTEMPT_A,
      token: "valid-token",
      eventId: crypto.randomUUID(),
      reason: "WINDOW_FOCUS_LOST",
      source: "lockdown_renderer",
      occurredAt: new Date(nowMs).toISOString(),
    });
    assert.equal(result3.ignored, true);
    assert.equal(state.exam_security_incidents.length, 0);
  });

  await test("answers are never deleted or rewritten by the security procedure", async () => {
    // Return to a submitted state for this check (harmless test left it in_progress)
    await recordSecurityInterruption(db, {
      attemptId: ATTEMPT_A, token: "valid-token", eventId: EVENT_1,
      reason: "WINDOW_MINIMIZED", source: "lockdown_native",
    });
    assert.equal(state.exam_answers.length, 1);
    assert.deepEqual(state.exam_answers[0].answer, { choice: "B" });
    assert.equal(writes.some((write) => write.table === "exam_answers"), false);
  });

  await test("the same event is idempotent; a later native signal deduplicates to one incident", async () => {
    const same = await recordSecurityInterruption(db, {
      attemptId: ATTEMPT_A, token: "valid-token", eventId: EVENT_1,
      reason: "WINDOW_MINIMIZED", source: "lockdown_renderer",
    });
    assert.equal(same.ok, true);
    assert.equal(same.alreadyRecorded, true);
    assert.equal(state.exam_security_incidents.length, 1);
    assert.equal(state.exam_security_incidents[0].event_count, 1);

    const second = await recordSecurityInterruption(db, {
      attemptId: ATTEMPT_A, token: "valid-token", eventId: EVENT_2,
      reason: "WINDOW_MINIMIZED", source: "lockdown_native",
    });
    assert.equal(second.ok, true);
    assert.equal(second.alreadyRecorded, true);
    assert.equal(state.exam_security_incidents.length, 1);
    assert.equal(state.exam_security_incidents[0].event_count, 2);
  });

  await test("an invalid token cannot create an incident (network/client callers are not trusted)", async () => {
    const before = state.exam_security_incidents.length;
    const result = await recordSecurityInterruption(db, {
      attemptId: ATTEMPT_A, token: "wrong-token", eventId: crypto.randomUUID(),
      reason: "WINDOW_FOCUS_LOST", source: "lockdown_native",
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, 404);
    assert.equal(state.exam_security_incidents.length, before);
  });

  await test("CONTINUE EXAM restores the same attempt with only the server-recorded time", async () => {
    resetAttempt();
    await recordSecurityInterruption(db, {
      attemptId: ATTEMPT_A, token: "valid-token", eventId: EVENT_1,
      reason: "WINDOW_MINIMIZED", source: "lockdown_native",
    });
    const originalStartedAt = state.exam_attempts[0].started_at;
    nowMs = Date.parse("2026-12-03T10:30:00.000Z");
    const result = await authorizeSecurityRecovery(db, {
      incidentId: state.exam_security_incidents[0].id,
      operation: "continue",
      actorId: "admin-1",
      organizationId: ORG_A,
      isSuperAdmin: false,
    });
    assert.equal(result.ok, true);
    assert.equal(result.remainingSeconds, 2220);
    assert.equal(result.deadline, "2026-12-03T11:07:00.000Z");
    const attempt = state.exam_attempts[0];
    assert.equal(attempt.status, "in_progress");
    assert.equal(attempt.submitted_at, null);
    assert.equal(attempt.started_at, originalStartedAt);
    assert.deepEqual(attempt.question_order, ["q1", "q2"]);
    assert.equal(attempt.security_deadline_at, "2026-12-03T11:07:00.000Z");
    assert.equal(attempt.security_resume_count, 1);
    assert.equal(attempt.lockdown_verified, false, "lockdown restrictions must be re-attested");
    assert.equal(state.exam_security_incidents[0].status, "continued");
    assert.equal(state.exam_security_incidents[0].resolution_action, "continue");
    assert.equal(state.exam_security_actions.length, 1);
    assert.equal(state.exam_security_actions[0].action, "continue");
    assert.equal(state.audit_logs.length, 1);
    assert.equal(state.audit_logs[0].actor_id, "admin-1");
    assert.equal(state.audit_logs[0].organization_id, ORG_A);
    assert.equal(state.audit_logs[0].metadata.attempt_id, ATTEMPT_A);
    assert.equal(state.audit_logs[0].metadata.student_id, STUDENT_A);
  });

  await test("refresh/reconnect/reopen keeps the same authoritative deadline, not the old one", async () => {
    const attempt = state.exam_attempts[0];
    const later = Date.parse("2026-12-03T11:00:00.000Z");
    const deadline = authoritativeAttemptDeadline(state.exams[0], attempt, later);
    assert.equal(deadline.toISOString(), "2026-12-03T11:07:00.000Z");
    const window = submissionWindow(
      state.exams[0], attempt, later, attempt.extension_minutes, 0, attempt.security_deadline_at,
    );
    assert.equal(window.boundBy, "security_resume");
    assert.equal(window.deadline, "2026-12-03T11:07:00.000Z");
    assert.equal(remainingSecondsAt(deadline, later), 7 * 60);
  });

  await test("Organization Admin cannot resolve another tenant's incident", async () => {
    resetAttempt();
    await recordSecurityInterruption(db, {
      attemptId: ATTEMPT_A, token: "valid-token", eventId: EVENT_1,
      reason: "WINDOW_MINIMIZED", source: "lockdown_native",
    });
    const before = state.exam_attempts[0].status;
    const result = await authorizeSecurityRecovery(db, {
      incidentId: state.exam_security_incidents[0].id,
      operation: "continue",
      actorId: "org-b-admin",
      organizationId: ORG_B,
      isSuperAdmin: false,
    });
    assert.equal(result.ok, false);
    assert.equal(state.exam_attempts[0].status, before);
    assert.equal(state.exam_security_incidents[0].status, "open");
    assert.equal(state.exam_security_actions.length, 0);
  });

  await test("RESTART EXAM creates a genuinely new attempt and preserves the old attempt/answers/incident", async () => {
    resetAttempt();
    await recordSecurityInterruption(db, {
      attemptId: ATTEMPT_A, token: "valid-token", eventId: EVENT_1,
      reason: "WINDOW_MINIMIZED", source: "lockdown_native",
    });
    const oldAttempt = { ...state.exam_attempts[0] };
    const oldAnswer = { ...state.exam_answers[0] };
    nowMs = Date.parse("2026-12-03T10:40:00.000Z");
    const result = await authorizeSecurityRecovery(db, {
      incidentId: state.exam_security_incidents[0].id,
      operation: "restart",
      actorId: "super-1",
      organizationId: null,
      isSuperAdmin: true,
    });
    assert.equal(result.ok, true);
    assert.equal(result.operation, "restart");
    assert.notEqual(result.resultingAttemptId, ATTEMPT_A);
    assert.equal(state.exam_attempts.length, 2);
    const oldAfter = state.exam_attempts.find((row) => row.id === ATTEMPT_A);
    const created = state.exam_attempts.find((row) => row.id === result.resultingAttemptId);
    assert.equal(oldAfter.status, oldAttempt.status);
    assert.equal(oldAfter.security_reason, oldAttempt.security_reason);
    assert.deepEqual(oldAfter.question_order, oldAttempt.question_order);
    assert.deepEqual(state.exam_answers[0], oldAnswer);
    assert.equal(created.status, "in_progress");
    assert.equal(created.attempt_number, 2);
    assert.equal(created.previous_attempt_id, ATTEMPT_A);
    assert.equal(created.started_at, "2026-12-03T10:40:00.000Z");
    assert.equal(state.exam_security_incidents[0].status, "restarted");
    assert.equal(state.exam_security_incidents[0].resolution_attempt_id, created.id);
    assert.equal(state.exam_security_actions[0].action, "restart");
    assert.equal(state.audit_logs[0].organization_id, ORG_A);
    assert.equal(state.audit_logs[0].metadata.resulting_attempt_id, created.id);
  });

  await test("a resolved incident cannot be continued after it was restarted", async () => {
    const result = await authorizeSecurityRecovery(db, {
      incidentId: state.exam_security_incidents[0].id,
      operation: "continue",
      actorId: "super-1",
      organizationId: null,
      isSuperAdmin: true,
    });
    assert.equal(result.ok, false);
    assert.match(result.error, /different action/);
  });

  await test("reasons have explicit dashboard labels", () => {
    assert.equal(securityReasonLabel("WINDOW_FOCUS_LOST"), "Examination window lost focus");
    assert.equal(securityReasonLabel("WINDOW_MINIMIZED"), "Examination window was minimized");
  });

  console.log(`\n${passed} exam-security lifecycle checks passed (actual server modules; mocked DB boundary).`);
} finally {
  Date.now = realNow;
  for (const file of tmpFiles) {
    try { rmSync(file, { force: true }); } catch {}
  }
}