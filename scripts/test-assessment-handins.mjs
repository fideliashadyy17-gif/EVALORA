// ══════════════════════════════════════════════════════════════════════
// Per-student hand-in state — the rules that stop "missed" becoming a zero.
//
// A class never hands work in on one day. The danger in tracking that is not the
// tracking itself, it is the two shortcuts it invites: treating "not handed in"
// as a mark of zero, and treating "handed in" as a mark already earned. Every
// block below asserts that neither shortcut is taken.
//
// Pure module — no browser, no database. Runs in the default `npm test` set.
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const {
  HANDIN_STATES,
  buildHandins,
  daysLate,
  handinConsistency,
  handinLabel,
  aggregateHandinState,
  latePenaltyApplied,
} = await import("../src/lib/assessmentHandins.ts");

const { buildGradebook } = await import("../src/lib/gradebook.ts");

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};

const TODAY = new Date("2026-12-01T09:00:00Z");
const record = (over = {}) => ({
  studentId: "s1",
  studentName: "Awa Diallo",
  state: "submitted",
  handedInAt: "2026-11-30T16:00:00Z",
  returnedAt: null,
  note: null,
  updatedAt: "2026-11-30T16:00:00Z",
  ...over,
});
const student = (id, name) => ({ id, name });

// ── 1. THE CORE NEGATIVE RULE ────────────────────────────────────────────
// A hand-in state is not a mark. Nothing in this module may produce a score,
// and a missed hand-in must never be read as zero in the gradebook.
{
  check(!("score" in record()), "a hand-in record has no score field at all");
  check(latePenaltyApplied() === false, "no automatic late penalty is applied");
  check(HANDIN_STATES.length === 5, `five hand-in states, found ${HANDIN_STATES.length}`);
  check(!HANDIN_STATES.includes("not_required"), "not_required stays an assessment-level value only");

  // The gradebook, given the same student with no score, reports null — not 0.
  const gradebook = buildGradebook(
    [
      {
        id: "a1",
        title: "Essay",
        categoryKey: "homework",
        categoryLabel: "Homework",
        assessedOn: "2026-11-20",
        dueOn: "2026-11-25",
        submissionState: "expected",
        maxScore: 20,
        status: "published",
        subjectId: null,
        subjectName: null,
        classId: null,
        className: null,
        termLabel: null,
        contributionMethod: "direct_points",
        contributesToResult: true,
        contributionWeight: 1,
      },
    ],
    [],
    [{ id: "s1", name: "Awa Diallo", className: null }],
  );
  eq(gradebook.students[0].averagePercent, null, "a student who handed nothing in and was not marked has no average, not 0%");
  eq(gradebook.students[0].averagePercent === 0, false, "and specifically not a zero");
}

// ── 2. A STUDENT WITH NOTHING RECORDED IS NOT ACCUSED OF ANYTHING ────────
{
  const summary = buildHandins({
    students: [student("s1", "Awa"), student("s2", "Kwame")],
    records: [],
    dueOn: "2026-11-25",
    today: TODAY,
  });
  eq(summary.total, 2, "every student on the roster appears");
  eq(summary.expected, 2, "both are expected, not missed");
  eq(summary.missed, 0, "nobody is marked missing before a teacher says so");
  eq(summary.rows[0].effectiveState, "expected", "the default state is expected");
  eq(summary.rows[0].record, null, "and the row is honest that nothing was recorded");
  eq(summary.rows[0].inconsistent, false, "no record cannot be inconsistent");
  eq(handinLabel(summary.rows[0]), "Nothing recorded yet", "the label says nothing was recorded");
}

// ── 3. DAYS LATE IS MEASURED IN UTC DATES ────────────────────────────────
{
  eq(daysLate("2026-11-25", "2026-11-25T23:59:00Z"), 0, "handed in on the deadline is 0 days late");
  eq(daysLate("2026-11-25", "2026-11-26T00:01:00Z"), 1, "one minute past midnight is 1 day late");
  eq(daysLate("2026-11-25", "2026-11-23T12:00:00Z"), -2, "before the deadline is negative");
  eq(daysLate(null, "2026-11-25T12:00:00Z"), null, "no deadline means no lateness");
  eq(daysLate("2026-11-25", null), null, "no hand-in means no lateness");
  eq(daysLate("not-a-date", "2026-11-25T12:00:00Z"), null, "an unreadable deadline is null, not NaN");
  eq(daysLate("2026-11-25", "garbage"), null, "an unreadable timestamp is null, not NaN");
}

// ── 4. CONTRADICTIONS ARE REPORTED, NEVER SILENTLY REWRITTEN ──────────────
{
  check(
    handinConsistency(record({ state: "late", handedInAt: "2026-11-30T10:00:00Z" }), "2026-11-25"),
    "late + after the deadline is consistent",
  );
  check(
    !handinConsistency(record({ state: "late", handedInAt: "2026-11-20T10:00:00Z" }), "2026-11-25"),
    "claiming late when it arrived early is inconsistent",
  );
  check(
    !handinConsistency(record({ state: "missed", handedInAt: "2026-11-20T10:00:00Z" }), "2026-11-25"),
    "claiming missed while holding the work is inconsistent",
  );
  check(
    handinConsistency(record({ state: "missed", handedInAt: null }), "2026-11-25"),
    "missed with no hand-in time is consistent",
  );
  check(
    !handinConsistency(record({ state: "late", handedInAt: null }), null),
    "late without any deadline is inconsistent",
  );

  const summary = buildHandins({
    students: [student("s1", "Awa")],
    records: [record({ state: "late", handedInAt: "2026-11-20T10:00:00Z" })],
    dueOn: "2026-11-25",
    today: TODAY,
  });
  eq(summary.rows[0].effectiveState, "late", "the stored state is kept as stored");
  eq(summary.rows[0].inconsistent, true, "and it is flagged as inconsistent");
  eq(summary.inconsistent, 1, "the summary counts the contradiction");
}

// ── 5. COUNTING ──────────────────────────────────────────────────────────
{
  const summary = buildHandins({
    students: [
      student("s1", "Awa"),
      student("s2", "Bruno"),
      student("s3", "Chloé"),
      student("s4", "Davi"),
      student("s5", "Esi"),
    ],
    records: [
      record({ studentId: "s1", studentName: "Awa", state: "submitted", handedInAt: "2026-11-24T10:00:00Z" }),
      record({ studentId: "s2", studentName: "Bruno", state: "late", handedInAt: "2026-11-27T10:00:00Z" }),
      record({ studentId: "s3", studentName: "Chloé", state: "missed", handedInAt: null }),
      record({ studentId: "s4", studentName: "Davi", state: "returned", handedInAt: "2026-11-23T10:00:00Z", returnedAt: "2026-11-30T10:00:00Z" }),
    ],
    dueOn: "2026-11-25",
    today: TODAY,
  });
  eq(summary.submitted, 1, "one on-time hand-in");
  eq(summary.late, 1, "one late hand-in");
  eq(summary.missed, 1, "one missed hand-in");
  eq(summary.returned, 1, "one returned");
  eq(summary.expected, 1, "one still expected");
  eq(summary.received, 3, "received counts on time, late and returned");
  eq(summary.notReceived, 2, "not received counts expected and missed");
  eq(summary.received + summary.notReceived, summary.total, "every student is in exactly one bucket");
  eq(summary.rows.find((r) => r.studentId === "s2").daysLate, 2, "Bruno is 2 days late");
  eq(handinLabel(summary.rows.find((r) => r.studentId === "s2")), "Handed in 2 days late", "the label reads naturally");
  eq(handinLabel(summary.rows.find((r) => r.studentId === "s3")), "Not handed in", "missed is described, never scored");
  eq(handinLabel(summary.rows.find((r) => r.studentId === "s4")), "Returned to the student", "returned is the settled state");
}

// ── 6. WORK DOES NOT VANISH WHEN AN ENROLMENT CLOSES ─────────────────────
{
  const summary = buildHandins({
    students: [student("s1", "Awa")],
    // s9 handed work in and has since left the class.
    records: [record({ studentId: "s9", studentName: "Zoe Left", state: "returned", handedInAt: "2026-11-20T10:00:00Z", returnedAt: "2026-11-21T10:00:00Z" })],
    dueOn: "2026-11-25",
    today: TODAY,
  });
  eq(summary.total, 2, "a departed student's hand-in is still listed");
  check(summary.rows.some((r) => r.studentId === "s9"), "and can be found by id");
  eq(summary.returned, 1, "and still counts as returned");
}

// ── 7. THE ASSESSMENT-LEVEL STATE IS DERIVED, NOT TYPED ──────────────────
{
  const all = (state, over = {}) =>
    buildHandins({
      students: [student("s1", "A"), student("s2", "B")],
      records: [
        record({ studentId: "s1", state, handedInAt: state === "missed" ? null : "2026-11-20T10:00:00Z", returnedAt: state === "returned" ? "2026-11-21T10:00:00Z" : null, ...over }),
        record({ studentId: "s2", state, handedInAt: state === "missed" ? null : "2026-11-20T10:00:00Z", returnedAt: state === "returned" ? "2026-11-21T10:00:00Z" : null, ...over }),
      ],
      dueOn: "2026-11-25",
      today: TODAY,
    });

  eq(aggregateHandinState(all("returned")), "returned", "all returned → returned");
  eq(aggregateHandinState(all("submitted")), "submitted", "all handed in → submitted");
  eq(aggregateHandinState(all("late")), "late", "all late → late");
  eq(aggregateHandinState(all("missed")), "missed", "all missed → missed");
  eq(
    aggregateHandinState(
      buildHandins({
        students: [student("s1", "A"), student("s2", "B")],
        records: [record({ studentId: "s1", state: "submitted", handedInAt: "2026-11-20T10:00:00Z" })],
        dueOn: "2026-11-25",
        today: TODAY,
      }),
    ),
    "expected",
    "a partly received class is still expected, not submitted",
  );
  eq(
    aggregateHandinState(buildHandins({ students: [], records: [], dueOn: null, today: TODAY })),
    "expected",
    "an empty assessment never claims to be returned",
  );
  check(
    aggregateHandinState(all("missed")) !== "not_required",
    "a caller with hand-in rows never gets not_required back",
  );
}

// ── 8. NO DEADLINE MEANS NO LATENESS CLAIM ───────────────────────────────
{
  const summary = buildHandins({
    students: [student("s1", "Awa")],
    records: [record({ state: "submitted", handedInAt: "2026-11-20T10:00:00Z" })],
    dueOn: null,
    today: TODAY,
  });
  eq(summary.rows[0].daysLate, null, "without a deadline nothing is late");
  eq(summary.rows[0].inconsistent, false, "and a normal hand-in is not flagged");
  eq(summary.submitted, 1, "the hand-in is still recorded");
}

// ── 9. ROSTER ORDER IS STABLE AND HUMAN ──────────────────────────────────
{
  const summary = buildHandins({
    students: [student("s3", "chloé"), student("s1", "Awa"), student("s2", "Bruno")],
    records: [],
    dueOn: null,
    today: TODAY,
  });
  eq(
    summary.rows.map((r) => r.studentName),
    ["Awa", "Bruno", "chloé"],
    "the roster sorts by name, case-insensitively",
  );
  // Duplicated roster entries (a student enrolled twice) must not double-count.
  const dup = buildHandins({
    students: [student("s1", "Awa"), student("s1", "Awa")],
    records: [],
    dueOn: null,
    today: TODAY,
  });
  eq(dup.total, 1, "a duplicate roster entry is collapsed");
  eq(dup.expected, 1, "and counted once");
}

console.log(`\n✓ per-student hand-in state — ${n} checks passed\n`);
