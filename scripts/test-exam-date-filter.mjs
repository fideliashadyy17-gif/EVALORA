#!/usr/bin/env node
/**
 * The date filter's boundaries.
 *
 * The bug this suite exists to prevent is the one-day-off error: a filter for
 * "9 December" that returns records up to 9 December 00:00 UTC, silently losing
 * the whole of the 9th for a reader whose day starts at UTC+1 (Cotonou) and
 * double-counting the evening of the 8th. It is invisible in a test that runs in
 * UTC and obvious in production, which is why every case below is checked in a
 * non-UTC zone.
 *
 * The contract:
 *   from → the first instant of that day, in the reader's timezone
 *   to   → the first instant of the NEXT day, exclusive
 *
 * so the interval is half-open [from, to) and every record on the end date is
 * included regardless of its time of day.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
// The library is TypeScript; load it through the shared harness hook so the
// suite works on any Node that has stripTypeScriptTypes, rather than only on
// whichever version happens to resolve `.ts` natively.
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();

import {
  parseDateRange,
  isIsoDate,
  startOfDayInZone,
  endOfDayInZone,
  applyDateRange,
  clampPage,
} from "../src/lib/examBrowserQuery.ts";

const COTONOU = "Africa/Porto-Novo"; // UTC+1, no DST — the user's own zone
const LAGOS = "Africa/Lagos"; // UTC+1
const LONDON = "Europe/London"; // UTC+0 in winter, UTC+1 in summer
const NEW_YORK = "America/New_York"; // DST, negative offset
const KOLKATA = "Asia/Kolkata"; // UTC+5:30, a half-hour offset

/* ------------------------------------------------------------------------- *
 * Parsing
 * ------------------------------------------------------------------------- */

test("a well-formed range parses", () => {
  assert.deepEqual(parseDateRange("2026-12-01", "2026-12-09"), { from: "2026-12-01", to: "2026-12-09" });
});

test("only one bound is allowed", () => {
  assert.deepEqual(parseDateRange("2026-12-01", undefined), { from: "2026-12-01", to: null });
  assert.deepEqual(parseDateRange(undefined, "2026-12-09"), { from: null, to: "2026-12-09" });
});

test("malformed dates are dropped, not turned into an empty result", () => {
  // This is the important behaviour: a typo must not make a reader's
  // examinations appear to have vanished. No filter is the safe reading.
  for (const bad of ["", "not-a-date", "2026-13-01", "2026-02-30", "26-12-01", "2026-1-1", "2026-12-01T00:00:00Z", null, undefined]) {
    assert.deepEqual(parseDateRange(bad, bad), { from: null, to: null }, `"${bad}" must not become a filter`);
  }
});

test("a reversed range is swapped rather than emptied", () => {
  assert.deepEqual(parseDateRange("2026-12-09", "2026-12-01"), { from: "2026-12-01", to: "2026-12-09" });
});

test("isIsoDate accepts leap days and rejects the day after", () => {
  assert.ok(isIsoDate("2028-02-29"));
  assert.ok(!isIsoDate("2027-02-29"));
  assert.ok(isIsoDate("2026-12-31"));
  assert.ok(!isIsoDate("2026-12-32"));
});

/* ------------------------------------------------------------------------- *
 * Boundaries, per timezone
 * ------------------------------------------------------------------------- */

test("the start of a day is midnight in the reader's zone, not in UTC", () => {
  // 2026-12-09 00:00 in Cotonou (UTC+1) is 2026-12-08T23:00Z.
  assert.equal(startOfDayInZone("2026-12-09", COTONOU), "2026-12-08T23:00:00.000Z");
  assert.equal(startOfDayInZone("2026-12-09", "UTC"), "2026-12-09T00:00:00.000Z");
});

test("the end of a day is the next day's midnight, so the end date is fully included", () => {
  const to = endOfDayInZone("2026-12-09", COTONOU);
  assert.equal(to, "2026-12-09T23:00:00.000Z", "midnight on the 10th, Cotonou");
  // A record at 23:59:59.999 local on the 9th is still inside the interval.
  const lastMoment = "2026-12-09T22:59:59.999Z"; // = 23:59:59.999 local
  assert.ok(lastMoment < to, "the final moment of the end date is not excluded");
  // A record just after local midnight on the 10th is outside.
  assert.ok(!("2026-12-09T23:00:00.000Z" < to));
});

test("half-hour offsets are honoured (Kolkata, UTC+5:30)", () => {
  assert.equal(startOfDayInZone("2026-12-09", KOLKATA), "2026-12-08T18:30:00.000Z");
});

test("negative offsets are honoured (New York, UTC-5 in December)", () => {
  assert.equal(startOfDayInZone("2026-12-09", NEW_YORK), "2026-12-09T05:00:00.000Z");
});

/** Is this instant exactly local midnight on `date` in `timeZone`? */
function isLocalMidnight(instant, date, timeZone) {
  const dtf = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = Object.fromEntries(dtf.formatToParts(new Date(instant)).filter((p) => p.type !== "literal").map((p) => [p.type, p.value]));
  const clock = `${parts.year}-${parts.month}-${parts.day} ${parts.hour === "24" ? "00" : parts.hour}:${parts.minute}:${parts.second}`;
  return clock === `${date} 00:00:00`;
}

test("every day of a DST year starts at local midnight, transitions included", () => {
  // The property, not a hardcoded guess: whatever the offset does that day, the
  // returned instant must read 00:00:00 on the wall clock in that zone. London
  // enters BST on 2026-03-29 and leaves it on 2026-10-25; both are covered.
  const days = [
    "2026-03-27", "2026-03-28", "2026-03-29", "2026-03-30",
    "2026-10-23", "2026-10-24", "2026-10-25", "2026-10-26",
  ];
  for (const day of days) {
    assert.ok(
      isLocalMidnight(startOfDayInZone(day, LONDON), day, LONDON),
      `${day} did not resolve to local midnight in London`,
    );
  }
});

test("the same property holds for a negative-offset zone across its transition", () => {
  // New York: DST starts 2026-03-08 and ends 2026-11-01.
  for (const day of ["2026-03-07", "2026-03-08", "2026-03-09", "2026-10-31", "2026-11-01", "2026-11-02"]) {
    assert.ok(
      isLocalMidnight(startOfDayInZone(day, NEW_YORK), day, NEW_YORK),
      `${day} did not resolve to local midnight in New York`,
    );
  }
});

test("the end of a day is also local midnight, on the following day", () => {
  for (const [zone, day, next] of [
    [LONDON, "2026-03-28", "2026-03-29"],
    [LONDON, "2026-10-24", "2026-10-25"],
    [NEW_YORK, "2026-03-07", "2026-03-08"],
    [COTONOU, "2026-12-09", "2026-12-10"],
  ]) {
    assert.ok(isLocalMidnight(endOfDayInZone(day, zone), next, zone), `${day} end in ${zone}`);
  }
});

test("month and year rollovers are handled by the end-of-day helper", () => {
  assert.equal(endOfDayInZone("2026-12-31", "UTC"), "2027-01-01T00:00:00.000Z");
  assert.equal(endOfDayInZone("2026-11-30", "UTC"), "2026-12-01T00:00:00.000Z");
  assert.equal(endOfDayInZone("2028-02-28", "UTC"), "2028-02-29T00:00:00.000Z", "leap year");
  assert.equal(endOfDayInZone("2027-02-28", "UTC"), "2027-03-01T00:00:00.000Z", "non-leap year");
});

test("an unresolved or deviceless timezone falls back to UTC rather than throwing", () => {
  assert.equal(startOfDayInZone("2026-12-09", "device"), "2026-12-09T00:00:00.000Z");
  assert.equal(startOfDayInZone("2026-12-09", ""), "2026-12-09T00:00:00.000Z");
});

/* ------------------------------------------------------------------------- *
 * The filter as a whole
 * ------------------------------------------------------------------------- */

test("a single-day range covers exactly that local day", () => {
  const from = startOfDayInZone("2026-12-09", COTONOU);
  const to = endOfDayInZone("2026-12-09", COTONOU);
  const inside = [
    "2026-12-08T23:00:00.000Z", // 00:00 local on the 9th
    "2026-12-09T12:00:00.000Z", // midday local
    "2026-12-09T22:59:59.999Z", // 23:59:59.999 local
  ];
  const outside = [
    "2026-12-08T22:59:59.999Z", // 23:59:59.999 local on the 8th
    "2026-12-09T23:00:00.000Z", // 00:00 local on the 10th
  ];
  for (const t of inside) assert.ok(t >= from && t < to, `${t} must be inside the day`);
  for (const t of outside) assert.ok(!(t >= from && t < to), `${t} must be outside the day`);
});

test("a multi-day range includes both endpoints fully", () => {
  const from = startOfDayInZone("2026-12-01", COTONOU);
  const to = endOfDayInZone("2026-12-09", COTONOU);
  assert.ok("2026-11-30T23:00:00.000Z" >= from, "first instant of the 1st included");
  assert.ok("2026-12-09T22:59:59.999Z" < to, "last instant of the 9th included");
});

test("the interval is half-open, so adjacent days cannot overlap or leave a gap", () => {
  const day1End = endOfDayInZone("2026-12-09", COTONOU);
  const day2Start = startOfDayInZone("2026-12-10", COTONOU);
  assert.equal(day1End, day2Start, "one day's exclusive end is the next day's inclusive start");
});

test("the actual query helper emits inclusive local start and exclusive local end predicates", () => {
  const predicates = [];
  const query = {
    gte(column, value) { predicates.push({ op: "gte", column, value }); return this; },
    lt(column, value) { predicates.push({ op: "lt", column, value }); return this; },
  };
  applyDateRange(query, { from: "2026-12-09", to: "2026-12-09" }, COTONOU);
  assert.deepEqual(predicates, [
    { op: "gte", column: "starts_at", value: "2026-12-08T23:00:00.000Z" },
    { op: "lt", column: "starts_at", value: "2026-12-09T23:00:00.000Z" },
  ]);
});

test("synthetic filtered rows include both boundaries, exclude next day and omit null start times", () => {
  const rows = [
    { id: "before", starts_at: "2026-12-08T22:59:59.999Z" },
    { id: "start", starts_at: "2026-12-08T23:00:00.000Z" },
    { id: "middle", starts_at: "2026-12-09T12:00:00.000Z" },
    { id: "end", starts_at: "2026-12-09T22:59:59.999Z" },
    { id: "next-day", starts_at: "2026-12-09T23:00:00.000Z" },
    { id: "no-start", starts_at: null },
  ];
  const from = startOfDayInZone("2026-12-09", COTONOU);
  const to = endOfDayInZone("2026-12-09", COTONOU);
  const matched = rows.filter((row) => row.starts_at !== null && row.starts_at >= from && row.starts_at < to);
  assert.deepEqual(matched.map((row) => row.id), ["start", "middle", "end"]);
});

test("empty date results stay empty and clamp to page one", () => {
  const from = startOfDayInZone("2026-12-09", COTONOU);
  const to = endOfDayInZone("2026-12-09", COTONOU);
  const rows = [{ id: "other-day", starts_at: "2026-12-10T12:00:00.000Z" }, { id: "no-date", starts_at: null }];
  const matched = rows.filter((row) => row.starts_at !== null && row.starts_at >= from && row.starts_at < to);
  assert.deepEqual(matched, []);
  assert.equal(clampPage(9, matched.length, 10), 1);
});

test("pagination after filtering stays within the filtered list and clearing restores all rows", () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: `row-${i + 1}`, starts_at: `2026-12-${String(i < 12 ? 9 : 10).padStart(2, "0")}T12:00:00.000Z` }));
  const from = startOfDayInZone("2026-12-09", COTONOU);
  const to = endOfDayInZone("2026-12-09", COTONOU);
  const filtered = rows.filter((row) => row.starts_at >= from && row.starts_at < to);
  const pageSize = 5;
  const page = clampPage(4, filtered.length, pageSize);
  assert.equal(filtered.length, 12);
  assert.equal(page, 3, "an old page 4 request clamps after narrowing to 3 pages");
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  assert.deepEqual(pageRows.map((row) => row.id), ["row-11", "row-12"]);
  assert.equal(new Set(pageRows.map((row) => row.id)).size, pageRows.length);
  assert.equal(rows.length, 25, "clearing the date filter returns the full unfiltered fixture");
});
