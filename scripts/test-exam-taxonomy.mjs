#!/usr/bin/env node
/**
 * The four examination categories must partition the scope.
 *
 * THE PROPERTY
 * ------------
 * "All examinations" must equal Regular + Competitions + Assessments + Archived,
 * exactly, for any row the database can hold. If two buckets overlap, the tab
 * counts do not sum and a reader is told there are more examinations than exist.
 * If one omits a row, an examination becomes unreachable by tab.
 *
 * THE DEFECT THIS SUITE FOUND
 * ---------------------------
 * `categoryFilter("assessments")` returned `competition: "any"`. A competition
 * paper that also carries `settings.assessment_kind` therefore satisfied BOTH
 * the Competitions and the Assessments predicate. It is not hypothetical: the
 * classifier in `examTaxonomy.ts` checks the event link before the assessment
 * kind, so the two layers disagreed, and `docs/examination-browser-category-partition.sql`
 * shows the row counted in both tabs.
 *
 * THE TWO CLASSIFIERS
 * -------------------
 * `classifyExam` (taxonomy) decides which badge a row wears.
 * `categoryFilter` (query) decides which SQL predicate a tab applies.
 * They are separate because one runs in the browser and one builds PostgREST
 * filters — but they must agree on every input, so this suite runs both over the
 * same matrix, including NULL, empty string, wrong type and overlap cases, and
 * asserts they never disagree.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
// The library is TypeScript; load it through the shared harness hook so the
// suite works on any Node that has stripTypeScriptTypes, rather than only on
// whichever version happens to resolve `.ts` natively.
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();

import { classifyExam, EXAM_CATEGORY_KEYS } from "../src/lib/examTaxonomy.ts";
import { categoryFilter } from "../src/lib/examBrowserQuery.ts";

/* ------------------------------------------------------------------------- *
 * Reference implementation of a categoryFilter as a SQL predicate, so the two
 * layers can be compared on identical inputs.
 * ------------------------------------------------------------------------- */
function filterMatches(filter, row) {
  const live = row.deleted_at == null;
  if (filter.archived === "live" && !live) return false;
  if (filter.archived === "archived" && live) return false;

  const hasEvent = row.event_id != null;
  if (filter.competition === "only" && !hasEvent) return false;
  if (filter.competition === "none" && hasEvent) return false;

  const kind = row.settings?.assessment_kind;
  const isAssessment = kind === "formative" || kind === "mock";
  if (filter.assessment === "only" && !isAssessment) return false;
  if (filter.assessment === "not" && isAssessment) return false;
  return true;
}

/**
 * Every shape an examination row can actually take.
 *
 * The awkward ones matter more than the obvious ones: a wrong JSON type, an
 * empty string, settings that are not an object, and — the case that broke this
 * — a row that is a competition AND looks like an assessment at the same time.
 */
const ROWS = [
  { name: "plain live exam", deleted_at: null, event_id: null, settings: {} },
  { name: "deleted_at set", deleted_at: "2026-01-01T00:00:00Z", event_id: null, settings: {} },
  { name: "competition", deleted_at: null, event_id: "evt-1", settings: {} },
  { name: "formative", deleted_at: null, event_id: null, settings: { assessment_kind: "formative" } },
  { name: "mock", deleted_at: null, event_id: null, settings: { assessment_kind: "mock" } },
  { name: "unknown kind", deleted_at: null, event_id: null, settings: { assessment_kind: "diagnostic" } },
  { name: "empty-string kind", deleted_at: null, event_id: null, settings: { assessment_kind: "" } },
  { name: "numeric kind", deleted_at: null, event_id: null, settings: { assessment_kind: 42 } },
  { name: "uppercase kind", deleted_at: null, event_id: null, settings: { assessment_kind: "FORMATIVE" } },
  { name: "array kind", deleted_at: null, event_id: null, settings: { assessment_kind: ["formative"] } },
  { name: "null kind", deleted_at: null, event_id: null, settings: { assessment_kind: null } },
  { name: "settings not an object", deleted_at: null, event_id: null, settings: "just a string" },
  { name: "settings null", deleted_at: null, event_id: null, settings: null },
  // The overlap cases. These are what the fix is for.
  { name: "competition that claims assessment", deleted_at: null, event_id: "evt-2", settings: { assessment_kind: "formative" } },
  { name: "competition that claims mock", deleted_at: null, event_id: "evt-3", settings: { assessment_kind: "mock" } },
  { name: "archived competition", deleted_at: "2026-02-02T00:00:00Z", event_id: "evt-4", settings: {} },
  { name: "archived assessment", deleted_at: "2026-03-03T00:00:00Z", event_id: null, settings: { assessment_kind: "mock" } },
  { name: "archived competition claiming assessment", deleted_at: "2026-04-04T00:00:00Z", event_id: "evt-5", settings: { assessment_kind: "formative" } },
];

const BUCKETS = ["regular", "competitions", "assessments", "archived"];

/* ------------------------------------------------------------------------- *
 * The partition
 * ------------------------------------------------------------------------- */

test("every row lands in exactly one of the four buckets", () => {
  for (const row of ROWS) {
    const matches = BUCKETS.filter((key) => filterMatches(categoryFilter(key), row));
    assert.equal(
      matches.length,
      1,
      `"${row.name}" matched ${matches.length} buckets (${matches.join(", ") || "none"}); it must match exactly one`,
    );
  }
});

test("the four bucket counts sum to All", () => {
  const all = categoryFilter("all");
  const total = ROWS.filter((row) => filterMatches(all, row)).length;
  const sum = BUCKETS.reduce(
    (n, key) => n + ROWS.filter((row) => filterMatches(categoryFilter(key), row)).length,
    0,
  );
  assert.equal(sum, total, `buckets sum to ${sum} but All is ${total}`);
  assert.equal(total, ROWS.length, "the All predicate must not drop rows");
});

test("no two buckets overlap on any input", () => {
  for (const row of ROWS) {
    for (let i = 0; i < BUCKETS.length; i += 1) {
      for (let j = i + 1; j < BUCKETS.length; j += 1) {
        const a = filterMatches(categoryFilter(BUCKETS[i]), row);
        const b = filterMatches(categoryFilter(BUCKETS[j]), row);
        assert.ok(!(a && b), `"${row.name}" appears in both ${BUCKETS[i]} and ${BUCKETS[j]}`);
      }
    }
  }
});

test("the overlap case specifically: a competition that claims assessment is a competition only", () => {
  const row = { deleted_at: null, event_id: "evt-x", settings: { assessment_kind: "formative" } };
  assert.ok(filterMatches(categoryFilter("competitions"), row));
  assert.ok(
    !filterMatches(categoryFilter("assessments"), row),
    "a competition paper must not also count as an assessment",
  );
  assert.ok(!filterMatches(categoryFilter("regular"), row));
});

test("archiving wins over every other bucket", () => {
  for (const row of ROWS.filter((r) => r.deleted_at != null)) {
    assert.ok(filterMatches(categoryFilter("archived"), row), `"${row.name}" must be archived`);
  }
});

/* ------------------------------------------------------------------------- *
 * The two classifiers must agree
 * ------------------------------------------------------------------------- */

test("classifyExam and categoryFilter never disagree", () => {
  for (const row of ROWS) {
    const classified = classifyExam(row);
    const matches = BUCKETS.filter((key) => filterMatches(categoryFilter(key), row));
    assert.deepEqual(
      matches,
      [classified],
      `"${row.name}": classifyExam says "${classified}" but the SQL predicate puts it in ${matches.join(", ") || "nothing"}`,
    );
  }
});

test("categoryFilter keeps its documented shape for every key", () => {
  for (const key of EXAM_CATEGORY_KEYS) {
    const filter = categoryFilter(key);
    assert.ok(filter, `${key} must have a filter`);
    if (key === "all") {
      assert.deepEqual(filter, { archived: "any", competition: "any", assessment: "any" });
    }
  }
  // The regression: assessments must exclude competitions.
  assert.equal(categoryFilter("assessments").competition, "none");
  assert.equal(categoryFilter("assessments").assessment, "only");
  // And regular must exclude both.
  assert.equal(categoryFilter("regular").competition, "none");
  assert.equal(categoryFilter("regular").assessment, "not");
});

/* ------------------------------------------------------------------------- *
 * The live-tab invariants
 * ------------------------------------------------------------------------- */

test("live buckets never contain an archived row", () => {
  for (const key of ["regular", "competitions", "assessments"]) {
    for (const row of ROWS.filter((r) => r.deleted_at != null)) {
      assert.ok(!filterMatches(categoryFilter(key), row), `"${row.name}" leaked into ${key}`);
    }
  }
});

test("an archived row is never counted twice across archive-sensitive views", () => {
  // "All" includes archived; the three live tabs must not. A row archived after
  // being a competition appears once, under Archived.
  const archivedCompetition = { deleted_at: "2026-05-05T00:00:00Z", event_id: "evt-6", settings: {} };
  assert.ok(filterMatches(categoryFilter("all"), archivedCompetition), "All still shows it");
  assert.ok(!filterMatches(categoryFilter("competitions"), archivedCompetition));
  assert.ok(filterMatches(categoryFilter("archived"), archivedCompetition));
});
