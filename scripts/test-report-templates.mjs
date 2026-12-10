// Saved reports — the whitelist, the engine, the codec, the store, the loaders.
//
// This suite executes the REAL report layer (src/lib/reportFamilies.ts,
// src/lib/reportQuery.ts, src/lib/reportTemplateStore.ts, src/lib/reportData.ts
// and src/lib/reportConsole.ts) with only the boundaries faked: the database, the
// configuration service and the formatting profile. Every assertion is about
// shipped code.
//
// What it pins down:
//
//   • the registry is internally consistent — every family declares columns,
//     a loader, a grain and a source; every default column exists; every filter
//     names a column or a loader key; every groupable field is a real field; the
//     closed option lists are the database's own CHECK domains; no family can
//     carry a credential; every exclusion states a reason; and every family is
//     reachable from a console that a human can navigate to;
//   • normalization is the whitelist — an unknown column, filter, grouping or
//     aggregate is refused rather than ignored, a tenant filter is refused under
//     an organization scope instead of being quietly stripped, aggregates demand a
//     grouping and a numeric field, and a `count` aggregate is injected so a total
//     is never read as a fact about one row;
//   • the day window is the tenant's own calendar day, not UTC, and the closing
//     day is included whole;
//   • the engine sorts with nulls last in both directions, groups on a key that
//     cannot be forged by a value containing the separator, truncates at the
//     family ceiling and says so;
//   • a run is a URL — paramsFromDefinition ∘ definitionFromParams is the identity,
//     so what the builder links to and what the server renders cannot differ;
//   • the CSV keeps numbers numeric and renders dates through the resolved
//     profile, and the exported grid is the grid on screen;
//   • the store writes what it validated, refuses a name outside the table's own
//     CHECK, refuses to touch a row belonging to another scope, hides a private
//     template from everybody but its saver, and re-validates a stored definition
//     against the registry as it is now;
//   • the loaders filter every examination query by `deleted_at`, never select an
//     admission secret, chunk `.in()` so a large tenant cannot build an
//     over-long query, resolve each tenant's own pass mark in a cross-tenant
//     report, and keep a reviewer's profile id out of a cell when the name is not
//     readable;
//   • the console runs nothing the URL did not ask for, runs nothing at all when
//     the caller may not export, and offers platform templates to an organization
//     as read-only starting points.
import "./__platform_config_stubs.mjs";

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { Module } from "node:module";
import path from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
let passed = 0;
const failures = [];

/**
 * Run one check and WAIT for it.
 *
 * Sequential on purpose: every check here shares one in-memory database and one
 * query log, so a check that resets the fixture would otherwise race the checks
 * around it and assert against rows it did not create. A suite that can only pass
 * when its checks happen to interleave favourably is not a suite.
 */
async function check(label, fn) {
  try {
    await fn();
    passed += 1;
  } catch (error) {
    failures.push(`${label}: ${error?.message ?? error}`);
  }
}

/* ───────────────────────── source loader ─────────────────────────
 * Same loader the other source-executing suites use: `@/…` and relative
 * specifiers resolve to real files under src/, anything registered in `fakes`
 * is returned instead of the real module, everything else falls through to the
 * shared harness shim.
 */
const fakes = new Map();
const loaded = new Map();
const EXTENSIONS = [".ts", ".tsx", "/index.ts", "/index.tsx"];

function isFile(candidate) {
  try {
    return statSync(candidate).isFile();
  } catch {
    return false;
  }
}
function resolveFile(base, suffix = "") {
  const stem = suffix ? path.resolve(base, suffix) : base;
  if (isFile(stem)) return stem;
  for (const ext of EXTENSIONS) {
    const candidate = `${stem}${ext}`;
    if (isFile(candidate)) return candidate;
  }
  return null;
}
const src = (rel) => path.join(ROOT, rel);
const read = (rel) => readFileSync(src(rel), "utf8");
function resolveRequest(request, parentFile) {
  if (request.startsWith("@/")) return resolveFile(src("src"), request.slice(2));
  if (request.startsWith(".")) return resolveFile(path.dirname(parentFile), request);
  return null;
}

function load(relOrAbs) {
  const file = path.isAbsolute(relOrAbs) ? relOrAbs : src(relOrAbs);
  if (fakes.has(file)) return fakes.get(file);
  if (loaded.has(file)) return loaded.get(file);

  const mod = new Module(file);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  loaded.set(file, mod.exports);
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === file) {
      const target = resolveRequest(request, file);
      if (target) return load(target);
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
      fileName: file,
    });
    mod._compile(outputText, file);
    loaded.set(file, mod.exports);
    return mod.exports;
  } finally {
    Module._load = originalLoad;
  }
}

/* ───────────────────────── in-memory database ─────────────────────────
 * Chainable AND thenable, because the loaders both `await` a query and chain
 * `.limit()` onto one, and the store chains `.insert(…).select(…).maybeSingle()`.
 * Embedded resources are resolved from the same foreign-key census the loaders
 * were written against, so a fixture row is a row and not a hand-built response.
 */
const ORG_A = "de000000-0000-4000-8000-000000000001";
const ORG_B = "0a400000-0000-4000-8000-000000000001";

const db = {
  organizations: [
    { id: ORG_A, name: "EVALORA DEMO ACADEMY", status: "active", deleted_at: null },
    { id: ORG_B, name: "Oak International School", status: "active", deleted_at: null },
  ],
  exams: [
    {
      id: "e1", title: "MYP 4 Mathematics", status: "closed", organization_id: ORG_A, quiz_id: "q1",
      duration_minutes: 60, starts_at: "2026-03-02T08:00:00.000Z", ends_at: "2026-03-02T10:00:00.000Z",
      settings: { pass_mark_percent: 50, results_published: true }, deleted_at: null, created_at: "2026-02-01T00:00:00.000Z",
    },
    {
      id: "e2", title: "Oak Biology Final", status: "open", organization_id: ORG_B, quiz_id: "q2",
      duration_minutes: 90, starts_at: "2026-03-05T08:00:00.000Z", ends_at: null,
      settings: null, deleted_at: null, created_at: "2026-02-02T00:00:00.000Z",
    },
    {
      id: "e3", title: "Deleted draft", status: "draft", organization_id: ORG_A, quiz_id: null,
      duration_minutes: 30, starts_at: "2026-03-09T08:00:00.000Z", ends_at: null,
      settings: null, deleted_at: "2026-03-10T00:00:00.000Z", created_at: "2026-02-03T00:00:00.000Z",
    },
  ],
  quizzes: [
    { id: "q1", title: "MYP 4 Mathematics — Paper 2", organization_id: ORG_A },
    { id: "q2", title: "Biology — Final paper", organization_id: ORG_B },
  ],
  quiz_questions: [
    { quiz_id: "q1", question_id: "qq1" }, { quiz_id: "q1", question_id: "qq2" }, { quiz_id: "q1", question_id: "qq3" },
    { quiz_id: "q2", question_id: "qq4" },
  ],
  questions: [
    { id: "qq1", type: "multiple_choice" }, { id: "qq2", type: "open_ended" },
    { id: "qq3", type: "open_ended" }, { id: "qq4", type: "open_ended" },
  ],
  exam_candidates: [
    { id: "c1", exam_id: "e1", full_name: "Ama Mensah", candidate_ref: "CAND-001" },
    { id: "c2", exam_id: "e1", full_name: "Kofi Boateng", candidate_ref: "CAND-002" },
    { id: "c3", exam_id: "e1", full_name: "Efua Owusu", candidate_ref: "CAND-003" },
    { id: "c4", exam_id: "e2", full_name: "Oak Candidate", candidate_ref: "CAND-100" },
  ],
  classes: [{ id: "cl1", name: "MYP 4A" }, { id: "cl2", name: "IB 2" }],
  exam_attempts: [
    {
      id: "a1", exam_id: "e1", candidate_id: "c1", class_id: "cl1", organization_id: ORG_A, status: "submitted",
      grading_status: "graded", score: 80, max_score: 100, started_at: "2026-03-02T08:05:00.000Z",
      submitted_at: "2026-03-02T09:00:00.000Z", extension_minutes: 0, attempt_number: 1, retake_request_id: null,
      lockdown_verified: true, pending_manual_count: 0, first_name: null, last_name: null,
    },
    {
      id: "a2", exam_id: "e1", candidate_id: "c2", class_id: "cl1", organization_id: ORG_A, status: "auto_submitted",
      grading_status: "awaiting_manual_grading", score: 60, max_score: 100, started_at: "2026-03-02T08:07:00.000Z",
      submitted_at: "2026-03-02T10:00:00.000Z", extension_minutes: 15, attempt_number: 2, retake_request_id: "rr1",
      lockdown_verified: false, pending_manual_count: 2, first_name: "Kofi", last_name: "Boateng",
    },
    {
      id: "a3", exam_id: "e1", candidate_id: "c3", class_id: "cl1", organization_id: ORG_A, status: "in_progress",
      grading_status: "not_started", score: null, max_score: null, started_at: "2026-03-02T08:10:00.000Z",
      submitted_at: null, extension_minutes: 0, attempt_number: 1, retake_request_id: null,
      lockdown_verified: false, pending_manual_count: 0, first_name: null, last_name: null,
    },
    {
      id: "a4", exam_id: "e2", candidate_id: "c4", class_id: "cl2", organization_id: ORG_B, status: "marked",
      grading_status: "graded", score: 30, max_score: 100, started_at: "2026-03-05T08:05:00.000Z",
      submitted_at: "2026-03-05T09:30:00.000Z", extension_minutes: 0, attempt_number: 1, retake_request_id: null,
      lockdown_verified: true, pending_manual_count: 0, first_name: null, last_name: null,
    },
  ],
  exam_answers: [
    { id: "an1", attempt_id: "a1", question_id: "qq1", is_correct: true, marked_by: null, moderation_status: "not_required", updated_at: null },
    { id: "an2", attempt_id: "a1", question_id: "qq2", is_correct: true, marked_by: "u2", moderation_status: "approved", updated_at: "2026-03-03T10:00:00.000Z" },
    { id: "an3", attempt_id: "a2", question_id: "qq2", is_correct: null, marked_by: null, moderation_status: "pending", updated_at: null },
    { id: "an4", attempt_id: "a3", question_id: "qq3", is_correct: null, marked_by: null, moderation_status: "pending", updated_at: null },
    { id: "an5", attempt_id: "a4", question_id: "qq4", is_correct: null, marked_by: null, moderation_status: "pending", updated_at: null },
  ],
  proctoring_incidents: [
    {
      id: "p1", exam_id: "e1", session_id: null, type: "focus_lost", severity: "high", status: "open", note: "Left the window twice",
      reported_by: "u-hidden", reviewed_by: null, created_at: "2026-03-02T08:30:00.000Z", reviewed_at: null, review_note: null,
      retention_state: "active", organization_id: ORG_A, attempt_id: "a1", candidate_id: "c1", participant_id: null,
    },
    {
      id: "p2", exam_id: "e1", session_id: null, type: "tab_hidden", severity: "low", status: "valid", note: null,
      reported_by: null, reviewed_by: "u2", created_at: "2026-03-02T08:45:00.000Z", reviewed_at: "2026-03-04T09:00:00.000Z",
      review_note: "Accepted", retention_state: "active", organization_id: ORG_A, attempt_id: "a2", candidate_id: "c2", participant_id: null,
    },
    {
      id: "p3", exam_id: "e1", session_id: null, type: "paste", severity: "medium", status: "investigating", note: null,
      reported_by: null, reviewed_by: null, created_at: "2026-03-02T09:10:00.000Z", reviewed_at: null, review_note: null,
      retention_state: "anonymized", organization_id: ORG_A, attempt_id: null, candidate_id: null, participant_id: null,
    },
    {
      id: "p4", exam_id: "e2", session_id: null, type: "focus_back", severity: "low", status: "open", note: null,
      reported_by: null, reviewed_by: null, created_at: "2026-03-05T08:20:00.000Z", reviewed_at: null, review_note: null,
      retention_state: "active", organization_id: ORG_B, attempt_id: "a4", candidate_id: "c4", participant_id: null,
    },
  ],
  quiz_sessions: [
    {
      id: "s1", title: "Live round 1", mode: "synchronized", status: "ended", phase: "podium", results_published: true,
      created_at: "2026-03-04T14:00:00.000Z", ended_at: "2026-03-04T14:40:00.000Z", organization_id: ORG_A, quiz_id: "q1", host_id: "u1",
    },
    {
      id: "s2", title: null, mode: "self_paced", status: "lobby", phase: "waiting", results_published: false,
      created_at: "2026-03-06T14:00:00.000Z", ended_at: null, organization_id: ORG_B, quiz_id: "q2", host_id: null,
    },
  ],
  session_participants: [
    { session_id: "s1", user_id: "u1", score: 10, status: "finished", reconnect_count: 1, display_name: "Ama M." },
    { session_id: "s1", user_id: "u2", score: 6, status: "finished", reconnect_count: 1, display_name: "Kofi B." },
    { session_id: "s1", user_id: "u3", score: 99, status: "rejected", reconnect_count: 0, display_name: "Blocked join" },
    { session_id: "s2", user_id: null, score: null, status: "pending", reconnect_count: 0, display_name: null },
  ],
  profiles: [
    { id: "u1", full_name: "Ama Mensah", email: "ama@example.test" },
    { id: "u2", full_name: null, email: "dana@example.test" },
    // `u-hidden` is deliberately absent: it stands for a reviewer this identity
    // may not read, which is what row-level security looks like from here.
  ],
  report_templates: [],
};

/** Foreign keys the loaders embed, from the same census they were written against. */
const EMBEDS = {
  exams: { organizations: ["organization_id", "organizations"], quizzes: ["quiz_id", "quizzes"] },
  exam_attempts: {
    exams: ["exam_id", "exams"],
    exam_candidates: ["candidate_id", "exam_candidates"],
    classes: ["class_id", "classes"],
  },
  exam_answers: { exam_attempts: ["attempt_id", "exam_attempts"], questions: ["question_id", "questions"] },
  proctoring_incidents: {
    organizations: ["organization_id", "organizations"],
    exams: ["exam_id", "exams"],
    quiz_sessions: ["session_id", "quiz_sessions"],
    exam_candidates: ["candidate_id", "exam_candidates"],
    session_participants: ["participant_id", "session_participants"],
  },
  quiz_sessions: { organizations: ["organization_id", "organizations"], quizzes: ["quiz_id", "quizzes"] },
};

const queries = [];
let failNextSelect = null; // string → the awaited query reports this error instead of rows

function valueAt(row, column) {
  if (column.includes(".")) {
    const [head, ...rest] = column.split(".");
    const embedded = row[head];
    const target = Array.isArray(embedded) ? embedded[0] : embedded;
    return target ? valueAt(target, rest.join(".")) : null;
  }
  return row[column];
}

function matches(row, filters) {
  return filters.every(({ column, op, value }) => {
    const actual = valueAt(row, column);
    if (op === "eq") return String(actual) === String(value);
    if (op === "neq") return String(actual) !== String(value);
    if (op === "in") return value.map(String).includes(String(actual));
    if (op === "is") return value === null ? actual === null || actual === undefined : actual === value;
    if (op === "gte") return actual !== null && actual !== undefined && String(actual) >= String(value);
    if (op === "lte") return actual !== null && actual !== undefined && String(actual) <= String(value);
    if (op === "ilike") {
      if (actual === null || actual === undefined) return false;
      const pattern = String(value).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*");
      return new RegExp(`^${pattern}$`).test(String(actual).toLowerCase());
    }
    return true;
  });
}

/** Resolve the embedded resources named in a select string, like PostgREST does. */
function project(table, row, selectString) {
  const out = { ...row };
  // `exam_attempts!inner(exam_id, status)` — the embed name is the identifier
  // before an optional `!hint`, so a bare `\w+\(` would capture "inner" instead
  // and resolve nothing at all.
  const wanted = [...String(selectString ?? "").matchAll(/([A-Za-z_]\w*)(?:![A-Za-z_]\w*)?\(/g)];
  for (const [, name] of wanted) {
    if (name === "count") continue;
    const relation = EMBEDS[table]?.[name];
    if (!relation) continue;
    const [foreignKey, related] = relation;
    const key = row[foreignKey];
    out[name] = key === null || key === undefined
      ? null
      : (db[related] ?? []).find((candidate) => candidate.id === key) ?? null;
  }
  // `exam_candidates(count)` is the aggregate form the performance loader reads.
  if (String(selectString ?? "").includes("exam_candidates(count)") && table === "exams") {
    out.exam_candidates = [{ count: (db.exam_candidates ?? []).filter((c) => c.exam_id === row.id).length }];
  }
  return out;
}

function readRows(table, state) {
  queries.push({ table, op: "select", state: JSON.parse(JSON.stringify({ ...state })) });
  // Projected BEFORE filtering, because PostgREST applies a condition on an
  // embedded resource (`questions.type`) to the embedded row it resolved. A
  // dotted filter against an unprojected row matches nothing, which would turn
  // "one answer awaits marking" into "this examination has no answers".
  let rows = (db[table] ?? [])
    .map((row) => project(table, row, state.select))
    .filter((row) => matches(row, state.filters));
  if (state.order?.column) {
    const { column, ascending } = state.order;
    rows = [...rows].sort((a, b) => {
      const left = valueAt(a, column);
      const right = valueAt(b, column);
      if (left === null || left === undefined) return 1;
      if (right === null || right === undefined) return -1;
      const compared = String(left).localeCompare(String(right));
      return ascending ? compared : -compared;
    });
  }
  if (state.limit) rows = rows.slice(0, state.limit);
  return rows;
}

function writeRows(table, state) {
  const rows = db[table] ?? [];
  const affected = rows.filter((row) => matches(row, state.filters));
  if (state.op === "insert") {
    // A real id: the store validates every identifier it is handed as a uuid
    // before it queries, so a fake "t1" would be refused rather than tested.
    const created = { id: randomUUID(), created_at: "2026-03-08T00:00:00.000Z", is_active: true, ...state.payload };
    rows.push(created);
    db[table] = rows;
    queries.push({ table, op: "insert", payload: JSON.parse(JSON.stringify(state.payload)) });
    return state.select ? [project(table, created, state.select)] : [];
  }
  if (state.op === "update") {
    for (const row of affected) Object.assign(row, state.payload);
    queries.push({ table, op: "update", payload: JSON.parse(JSON.stringify(state.payload)), matched: affected.length, state: JSON.parse(JSON.stringify({ ...state })) });
    return state.select ? affected.map((row) => project(table, row, state.select)) : [];
  }
  if (state.op === "delete") {
    db[table] = rows.filter((row) => !affected.includes(row));
    queries.push({ table, op: "delete", matched: affected.length });
    return [];
  }
  return [];
}

/**
 * One query builder, chainable AND thenable: the loaders both `await` a query and
 * chain `.limit()` onto one, and the store chains
 * `.insert(…).select("*").maybeSingle()`. Settling performs a read or a write
 * depending on what was chained — which is what PostgREST does, and what a fake
 * has to do before a store test can mean anything.
 */
function makeBuilder(table, state) {
  const perform = async () => {
    if (failNextSelect) {
      const message = failNextSelect;
      failNextSelect = null;
      throw new Error(message);
    }
    if (state.op === "select") return readRows(table, state);
    return writeRows(table, state);
  };

  const extend = (patch) => makeBuilder(table, { ...state, ...patch });
  const filter = (column, op, value) => extend({ filters: [...state.filters, { column, op, value }] });

  return {
    select: (columns, options) =>
      extend({ select: columns ?? "*", head: options?.head === true, countMode: options?.count ?? null }),
    eq: (column, value) => filter(column, "eq", value),
    neq: (column, value) => filter(column, "neq", value),
    in: (column, value) => filter(column, "in", value),
    is: (column, value) => filter(column, "is", value),
    gte: (column, value) => filter(column, "gte", value),
    lte: (column, value) => filter(column, "lte", value),
    ilike: (column, value) => filter(column, "ilike", value),
    order: (column, options) => extend({ order: { column, ascending: options?.ascending !== false } }),
    limit: (n) => extend({ limit: n }),
    range: (from, to) => extend({ limit: to - from + 1 }),
    insert: (payload) => extend({ op: "insert", payload }),
    update: (payload) => extend({ op: "update", payload }),
    upsert: (payload) => extend({ op: "insert", payload }),
    delete: () => extend({ op: "delete" }),
    maybeSingle: async () => {
      try {
        const rows = await perform();
        return { data: rows[0] ?? null, error: null };
      } catch (error) {
        return { data: null, error: { message: error.message } };
      }
    },
    single: async () => {
      try {
        const rows = await perform();
        return rows.length ? { data: rows[0], error: null } : { data: null, error: { message: "no rows" } };
      } catch (error) {
        return { data: null, error: { message: error.message } };
      }
    },
    then: (onFulfilled, onRejected) =>
      Promise.resolve()
        .then(perform)
        .then(
          (rows) => (onFulfilled ? onFulfilled({ data: state.head ? null : rows, error: null, count: rows.length }) : undefined),
          (error) =>
            onRejected
              ? onRejected(error)
              : onFulfilled
                ? onFulfilled({ data: null, error: { message: error.message } })
                : undefined,
        ),
  };
}

const fakeDb = {
  from: (table) => {
    if (!db[table]) db[table] = [];
    return makeBuilder(table, { filters: [], select: null, order: null, limit: null, op: "select", head: false });
  },
};

fakes.set(src("src/lib/supabase/server.ts"), {
  createAdminClient: () => fakeDb,
  createClient: async () => fakeDb,
  createBrowseClient: () => fakeDb,
});

/* ───────────────────────── the modules under test ───────────────────────── */
const F = load("src/lib/reportFamilies.ts");
const Q = load("src/lib/reportQuery.ts");
const S = load("src/lib/reportTemplateStore.ts");
const D = load("src/lib/reportData.ts");
const C = load("src/lib/reportConsole.ts");

const {
  REPORT_FAMILIES, REPORT_FAMILY_KEYS, reportFamily, reportField, normalizeReportDefinition, zonedDayWindow,
  applyReportDefinition, reportCsvRows, formatReportValue, describeReportDefinition, ADMISSION_SECRETS,
  REPORT_FORBIDDEN_FIELD_PATTERN, REPORT_GROUP_MAX, REPORT_FILTER_TEXT_MAX,
} = F;

/** A formatter that is obviously not the default, so a formatting assertion means something. */
const fmt = {
  dateTime: (value) => `DT(${String(value).slice(0, 10)})`,
  number: (value) => `N(${value})`,
  percent: (value) => `P(${value})`,
  date: (value) => String(value).slice(0, 10),
  time: (value) => String(value).slice(11, 16),
  money: (value) => `M(${value})`,
  cfg: {},
};

const ORG_SCOPE = { kind: "organization", organizationId: ORG_A };
const PLATFORM_SCOPE = { kind: "platform", organizationId: null };

/* ══════════════════════════════════════════════════════════════════════
 * A — the registry is internally consistent and cannot carry a secret.
 * ══════════════════════════════════════════════════════════════════════ */
await check("A: the registry declares five families, each with a unique key", () => {
  assert.equal(REPORT_FAMILIES.length, 5);
  assert.equal(new Set(REPORT_FAMILY_KEYS).size, REPORT_FAMILY_KEYS.length);
  assert.deepEqual(
    [...REPORT_FAMILY_KEYS].sort(),
    ["exam_performance", "exam_results", "marking_progress", "proctoring_incidents", "quiz_sessions"],
  );
});

await check("A: every family declares the parts a console and a loader both need", () => {
  for (const family of REPORT_FAMILIES) {
    assert.ok(family.label.length > 3, `${family.key} has a label`);
    assert.ok(family.grain.length > 2, `${family.key} says what one row is`);
    assert.ok(family.source.length > 3, `${family.key} says where rows come from`);
    assert.ok(family.description.length > 20, `${family.key} explains itself`);
    assert.ok(["both", "organization", "platform"].includes(family.scope), `${family.key} declares a scope`);
    assert.ok(Array.isArray(family.fields) && family.fields.length >= 10, `${family.key} declares columns`);
    assert.ok(Number.isInteger(family.rowCap) && family.rowCap >= 1000, `${family.key} caps one run`);
    assert.ok(Array.isArray(family.loaderKeys), `${family.key} declares the row keys that are not columns`);
    assert.ok(family.caveats.length >= 3, `${family.key} states its own limits`);
    assert.ok(Array.isArray(family.excluded) && family.excluded.length >= 3, `${family.key} lists what it refuses`);
    assert.ok(typeof reportFamily(family.key) === "object", `${family.key} resolves by key`);
  }
});

await check("A: every family's columns are unique, typed and labelled", () => {
  const types = new Set(["text", "number", "percent", "datetime", "boolean"]);
  for (const family of REPORT_FAMILIES) {
    const keys = family.fields.map((f) => f.key);
    assert.equal(new Set(keys).size, keys.length, `${family.key} has no duplicate column`);
    for (const field of family.fields) {
      assert.ok(types.has(field.type), `${family.key}.${field.key} has a declared type`);
      assert.ok(field.label.length > 0, `${family.key}.${field.key} has a label a reader understands`);
      if (field.always) assert.ok(family.defaultFields.includes(field.key), `${family.key}.${field.key} is always included, so it is a default`);
    }
  }
});

await check("A: default columns, the default sort and every groupable column exist", () => {
  for (const family of REPORT_FAMILIES) {
    assert.ok(family.defaultFields.length >= 3, `${family.key} defaults to a useful set`);
    for (const key of family.defaultFields) assert.ok(reportField(family, key), `${family.key} defaults to a real column (${key})`);
    if (family.defaultSort) {
      assert.ok(reportField(family, family.defaultSort.field), `${family.key} sorts on a real column`);
      assert.ok(["asc", "desc"].includes(family.defaultSort.direction), `${family.key} sorts in a real direction`);
    }
    if (family.dateField) {
      const field = reportField(family, family.dateField);
      assert.ok(field, `${family.key} windows on a real column`);
      assert.equal(field.type, "datetime", `${family.key} windows on a datetime column`);
    }
    for (const field of family.fields) {
      if (field.groupable) assert.notEqual(field.type, "datetime", `${family.key}.${field.key} is not grouped on an instant`);
    }
  }
});

await check("A: every filter names a real column or a loader key, and a select filter offers values", () => {
  for (const family of REPORT_FAMILIES) {
    const known = new Set([...family.fields.map((f) => f.key), ...family.loaderKeys]);
    const keys = family.filters.map((f) => f.key);
    assert.equal(new Set(keys).size, keys.length, `${family.key} has no duplicate filter`);
    for (const filter of family.filters) {
      assert.ok(["select", "text"].includes(filter.kind), `${family.key}.${filter.key} has a kind`);
      assert.ok(filter.label.length > 0, `${family.key}.${filter.key} is labelled`);
      if (filter.field) {
        // A filter may target a database column that is not a projected column
        // (organization_id), so the assertion is that the engine can apply it:
        // either it is a column, or the family declares it as a loader key.
        const applies = known.has(filter.field) || family.loaderKeys.includes(filter.field) || filter.field.endsWith("_id");
        assert.ok(applies, `${family.key}.${filter.key} targets something the loader emits (${filter.field})`);
      }
      if (filter.options) {
        // A declared domain: the database's own CHECK values, and the engine
        // refuses anything outside it.
        assert.ok(filter.options.length >= 2, `${family.key}.${filter.key} offers a real list`);
        for (const option of filter.options) {
          assert.ok(option.value.length > 0 && option.label.length > 0, `${family.key}.${filter.key} options are complete`);
        }
        assert.equal(
          new Set(filter.options.map((o) => o.value)).size,
          filter.options.length,
          `${family.key}.${filter.key} offers each value once`,
        );
      } else if (filter.kind === "select") {
        // No declared domain means the values come from the caller's own rows, so
        // the filter must be an identifier or a name the console can enumerate —
        // and section G asserts the console really does enumerate it.
        assert.ok(filter.uuid || filter.field, `${family.key}.${filter.key} reads a real column`);
      }
      if (filter.uuid) assert.equal(filter.kind, "select", `${family.key}.${filter.key} is a uuid filter`);
    }
  }
});

await check("A: a closed option list is the database's own CHECK domain, quoted from the migration census", () => {
  // Values the live database would reject are not options. These are the CHECK
  // constraint domains read out of pg_constraint, not the values that happen to
  // exist today: exams.status has five legal values and four in data.
  const domains = {
    status: ["draft", "scheduled", "open", "paused", "closed"],
    attempt_status: ["in_progress", "submitted", "auto_submitted", "marked"],
    grading: ["not_started", "grading", "awaiting_manual_grading", "graded", "grading_failed"],
    severity: ["low", "medium", "high"],
    incident_status: ["open", "investigating", "valid", "invalid"],
    retention: ["active", "anonymized"],
    session_mode: ["synchronized", "self_paced"],
    session_status: ["lobby", "live", "paused", "ended"],
  };
  const perf = reportFamily("exam_performance");
  const results = reportFamily("exam_results");
  const incidents = reportFamily("proctoring_incidents");
  const sessions = reportFamily("quiz_sessions");
  const values = (family, key) => family.filters.find((f) => f.key === key).options.map((o) => o.value);
  assert.deepEqual(values(perf, "status"), domains.status);
  assert.deepEqual(values(results, "status"), domains.attempt_status);
  assert.deepEqual(values(results, "grading_status"), domains.grading);
  assert.deepEqual(values(incidents, "severity"), domains.severity);
  assert.deepEqual(values(incidents, "status"), domains.incident_status);
  assert.deepEqual(values(incidents, "retention_state"), domains.retention);
  assert.deepEqual(values(sessions, "mode"), domains.session_mode);
  assert.deepEqual(values(sessions, "status"), domains.session_status);
});

await check("A: incident type is a contains filter, because the column has no CHECK constraint", () => {
  const incidents = reportFamily("proctoring_incidents");
  const typeFilter = incidents.filters.find((f) => f.key === "type");
  assert.equal(typeFilter.kind, "text", "a select would pretend the domain is closed");
  assert.ok(!typeFilter.options, "no option list is offered for an open domain");
});

await check("A: no column, filter or loader key can carry a credential or an admission secret", () => {
  for (const family of REPORT_FAMILIES) {
    for (const field of family.fields) {
      assert.ok(!REPORT_FORBIDDEN_FIELD_PATTERN.test(field.key), `${family.key}.${field.key} is not a secret`);
      assert.ok(!REPORT_FORBIDDEN_FIELD_PATTERN.test(field.label), `${family.key}.${field.key} is not labelled like a secret`);
    }
    for (const filter of family.filters) {
      assert.ok(!REPORT_FORBIDDEN_FIELD_PATTERN.test(filter.key), `${family.key} cannot filter on ${filter.key}`);
      assert.ok(!REPORT_FORBIDDEN_FIELD_PATTERN.test(String(filter.field ?? "")), `${family.key}.${filter.key} cannot target a secret column`);
    }
    for (const key of family.loaderKeys) {
      assert.ok(!REPORT_FORBIDDEN_FIELD_PATTERN.test(key), `${family.key} does not even load ${key}`);
    }
  }
  // The named secrets are the ones that actually exist in these tables, and each
  // carries the reason it is refused — an exclusion without a reason is a rumour.
  const secretColumns = ADMISSION_SECRETS.map((entry) => entry.column);
  for (const secret of ["access_code", "join_code", "access_token", "invite_token", "guest_key_hash", "access_code_hash"]) {
    assert.ok(secretColumns.includes(secret), `${secret} is on the exclusion list`);
  }
  for (const entry of ADMISSION_SECRETS) {
    assert.ok(REPORT_FORBIDDEN_FIELD_PATTERN.test(entry.column), `${entry.column} matches the forbidden pattern`);
  }
});

await check("A: every exclusion states the column and the reason it is refused", () => {
  for (const family of REPORT_FAMILIES) {
    for (const exclusion of family.excluded) {
      assert.ok(exclusion.column.length > 1, `${family.key} names an excluded column`);
      assert.ok(exclusion.reason.length > 10, `${family.key}.${exclusion.column} says why`);
      assert.ok(!reportField(family, exclusion.column), `${family.key}.${exclusion.column} is excluded and not also offered`);
      assert.ok(!family.loaderKeys.includes(exclusion.column), `${family.key}.${exclusion.column} is not loaded either`);
    }
  }
});

await check("A: no loader select string anywhere in the loader names an admission secret", () => {
  const source = read("src/lib/reportData.ts");
  const selects = [...source.matchAll(/\.select\(\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(selects.length >= 10, `the loader declares its columns literally (${selects.length} selects)`);
  for (const select of selects) {
    for (const secret of ADMISSION_SECRETS.map((entry) => entry.column)) {
      assert.ok(!select.includes(secret), `no report reads ${secret} (found in "${select.slice(0, 60)}…")`);
    }
    assert.ok(!REPORT_FORBIDDEN_FIELD_PATTERN.test(select), `no report select matches the forbidden pattern ("${select.slice(0, 60)}…")`);
  }
});

await check("A: every examination query in the loader excludes soft-deleted rows", () => {
  const source = read("src/lib/reportData.ts");
  const examQueries = [...source.matchAll(/from\("exams"\)/g)].length;
  const guards = [...source.matchAll(/\.is\("deleted_at", null\)/g)].length;
  assert.ok(examQueries >= 3, `the loader reads exams in several families (${examQueries})`);
  assert.ok(guards >= examQueries, `every exams query is guarded (${guards} guards for ${examQueries} queries)`);
});

await check("A: the loader chunks `.in()` and caps every fetch, so a large tenant cannot stall a run", () => {
  const source = read("src/lib/reportData.ts");
  assert.ok(source.includes("inChunks"), "fetches go through the chunking helper");
  assert.ok(/const CHUNK = \d+/.test(source), "the chunk size is a named constant");
  for (const cap of ["EXAM_LIMIT", "ATTEMPT_LIMIT", "ANSWER_LIMIT", "INCIDENT_LIMIT", "SESSION_LIMIT", "PARTICIPANT_LIMIT"]) {
    const declared = new RegExp(`const ${cap} = (\\d+)`).exec(source);
    assert.ok(declared, `${cap} is declared`);
    assert.ok(Number(declared[1]) >= 1000, `${cap} is a real ceiling (${declared[1]})`);
    assert.ok(source.includes(`.limit(${cap})`), `${cap} is applied to a query`);
  }
});

await check("A: each family's columns are the ones the loader actually emits", () => {
  // A column the loader never sets would render as an em dash forever, which reads
  // as missing data rather than as an unwired feature.
  const source = read("src/lib/reportData.ts");
  const loaders = {
    exam_performance: "loadExamPerformance",
    exam_results: "loadExamResults",
    marking_progress: "loadMarkingProgress",
    proctoring_incidents: "loadProctoringIncidents",
    quiz_sessions: "loadQuizSessions",
  };
  for (const family of REPORT_FAMILIES) {
    const name = loaders[family.key];
    assert.ok(name, `${family.key} has a loader`);
    assert.ok(source.includes(`async function ${name}(`), `${family.key} loader is defined in reportData.ts`);
    assert.ok(source.includes(`case "${family.key}"`), `${family.key} is reachable from the loader switch`);
  }
});

/* ══════════════════════════════════════════════════════════════════════
 * B — normalization is the whitelist.
 * ══════════════════════════════════════════════════════════════════════ */
const perf = reportFamily("exam_performance");
const results = reportFamily("exam_results");
const incidents = reportFamily("proctoring_incidents");

function normalizeOk(family, input, scope = "organization") {
  const validation = normalizeReportDefinition(family, input, scope);
  assert.ok(validation.ok, `expected a valid definition, got ${validation.code}: ${validation.message}`);
  return validation.definition;
}
function normalizeFails(family, input, code, scope = "organization") {
  const validation = normalizeReportDefinition(family, input, scope);
  assert.equal(validation.ok, false, `expected ${code}, got a valid definition`);
  assert.equal(validation.code, code);
  assert.ok(validation.message.length > 10, "the refusal explains itself");
  return validation;
}

await check("B: an unknown family is refused", () => {
  normalizeFails(null, { fields: ["x"] }, "unknown_family");
  normalizeFails(reportFamily("not_a_report"), {}, "unknown_family");
});

await check("B: a definition cannot ask for no columns, and a blank entry is not a column", () => {
  // Omitting the list entirely is a first visit, not a choice: the family's
  // always-included subject column is what makes a report attributable.
  const omitted = normalizeOk(perf, {});
  assert.deepEqual(omitted.fields, ["examination"], "the subject of a row is always projected");
  const forced = perf.fields.filter((f) => f.always).map((f) => f.key);
  assert.deepEqual(forced, ["examination"]);
  for (const family of REPORT_FAMILIES) {
    assert.ok(family.fields.some((f) => f.always), `${family.key} has a subject column, so a number is never unattributed`);
  }
  // A blank entry is a form that posted an empty value: refused as "choose a
  // column", not as "unknown_field", which would blame the reader.
  normalizeFails(perf, { fields: ["   "] }, "empty_fields");
  normalizeFails(perf, { fields: ["examination", ""] }, "empty_fields");
});

await check("B: an unknown column is refused, named, and pointed at", () => {
  const refusal = normalizeFails(perf, { fields: ["examination", "not_a_column"] }, "unknown_field");
  assert.equal(refusal.field, "not_a_column");
});

await check("B: a column another family has is still refused here", () => {
  normalizeFails(perf, { fields: ["examination", "candidate"] }, "unknown_field");
  normalizeFails(results, { fields: ["candidate", "written_answers"] }, "unknown_field");
});

await check("B: an unknown filter is refused rather than ignored", () => {
  normalizeFails(perf, { fields: ["examination"], filters: { not_a_filter: "x" } }, "unknown_filter");
});

await check("B: a tenant filter under an organization scope is refused, not silently stripped", () => {
  // Stripping it would render a narrower report than the URL asked for and say
  // nothing about it, which is the failure mode this whole layer exists to avoid.
  const refusal = normalizeFails(
    perf,
    { fields: ["examination"], filters: { organization: ORG_B } },
    "scope_filter_forbidden",
    "organization",
  );
  assert.equal(refusal.field, "organization");
  // The same filter is legitimate on the platform console.
  const platform = normalizeOk(perf, { fields: ["examination"], filters: { organization: ORG_B } }, "platform");
  assert.deepEqual(platform.filters.map((f) => f.key), ["organization"]);
});

await check("B: a uuid filter must be a uuid, and a text filter is length-bounded", () => {
  normalizeFails(perf, { fields: ["examination"], filters: { organization: "not-a-uuid" } }, "bad_filter_value", "platform");
  normalizeFails(results, { fields: ["candidate"], filters: { examination: "e1" } }, "bad_filter_value");
  normalizeFails(perf, { fields: ["examination"], filters: { search: "x".repeat(REPORT_FILTER_TEXT_MAX + 1) } }, "bad_filter_value");
});

await check("B: a closed-list filter refuses a value the database would reject", () => {
  normalizeFails(perf, { fields: ["examination"], filters: { status: "published" } }, "bad_filter_value");
  normalizeFails(results, { fields: ["candidate"], filters: { grading_status: "done" } }, "bad_filter_value");
  const ok = normalizeOk(results, { fields: ["candidate"], filters: { grading_status: "graded" } });
  assert.deepEqual(ok.filters.map((f) => f.value), ["graded"]);
});

await check("B: an incident type filter accepts an open value, because the column has no CHECK", () => {
  const definition = normalizeOk(incidents, { fields: ["type"], filters: { type: "integrity_new_value" } });
  assert.equal(definition.filters[0].value, "integrity_new_value");
});

await check("B: grouping is bounded and must name real columns", () => {
  normalizeFails(perf, { fields: ["examination"], groupBy: ["not_a_column"] }, "unknown_group");
  // The refusal is about how many, not which — so it needs a family that offers
  // more groupable columns than the ceiling.
  const roomy = REPORT_FAMILIES.filter((family) => family.fields.filter((f) => f.groupable).length > REPORT_GROUP_MAX);
  assert.ok(roomy.length >= 1, "at least one family offers more groupable columns than the ceiling");
  for (const family of roomy) {
    const groupable = family.fields.filter((f) => f.groupable).map((f) => f.key);
    normalizeFails(
      family,
      { fields: family.defaultFields, groupBy: groupable.slice(0, REPORT_GROUP_MAX + 1) },
      "too_many_groups",
    );
    const atTheCeiling = normalizeOk(family, { fields: family.defaultFields, groupBy: groupable.slice(0, REPORT_GROUP_MAX) });
    assert.equal(atTheCeiling.groupBy.length, REPORT_GROUP_MAX, `${family.key} allows exactly the ceiling`);
  }
  assert.equal(REPORT_GROUP_MAX, 3);
});

await check("B: an aggregate demands a grouping and a numeric column", () => {
  normalizeFails(perf, { fields: ["examination"], aggregates: [{ field: "attempts", fn: "sum" }] }, "aggregate_without_group");
  normalizeFails(
    perf,
    { fields: ["examination"], groupBy: ["status"], aggregates: [{ field: "examination", fn: "sum" }] },
    "aggregate_not_numeric",
  );
  normalizeFails(
    perf,
    { fields: ["examination"], groupBy: ["status"], aggregates: [{ field: "attempts", fn: "median" }] },
    "unknown_aggregate",
  );
});

await check("B: a grouped definition always carries the row count, so a total is never read as one row", () => {
  const definition = normalizeOk(perf, { fields: ["examination"], groupBy: ["status"], aggregates: [{ field: "attempts", fn: "sum" }] });
  const fns = definition.aggregates.map((a) => a.fn);
  assert.ok(fns.includes("count"), `the row count is injected (got ${fns.join(", ")})`);
  assert.ok(definition.aggregates.every((a) => a.label.length > 0), "each aggregate is labelled for the reader");
});

await check("B: a sort column must be one this report projects, and a direction must be a direction", () => {
  normalizeFails(perf, { fields: ["examination"], sort: { field: "not_a_column", direction: "asc" } }, "unknown_sort");
  // `attempts` is a real column of the family but not of THIS report, so sorting
  // on it is refused rather than applied invisibly: reordering rows by a value the
  // reader cannot see looks like a defect.
  normalizeFails(perf, { fields: ["examination"], sort: { field: "attempts", direction: "asc" } }, "unknown_sort");
  normalizeFails(
    perf,
    { fields: ["examination", "attempts"], sort: { field: "attempts", direction: "sideways" } },
    "bad_sort_direction",
  );
  const ok = normalizeOk(perf, { fields: ["examination", "attempts"], sort: { field: "attempts", direction: "desc" } });
  assert.deepEqual(ok.sort, { field: "attempts", direction: "desc" });
});

await check("B: a day window is two calendar days or nothing", () => {
  normalizeFails(perf, { fields: ["examination"], dateRange: { from: "02/03/2026", to: "2026-03-04" } }, "bad_date");
  // One code covers a window that is not two calendar days, whichever way
  // round it fails: the reader is told the window is wrong, not which parser
  // noticed.
  normalizeFails(perf, { fields: ["examination"], dateRange: { from: "2026-03-04", to: "2026-03-02" } }, "bad_date");
  const definition = normalizeOk(perf, { fields: ["examination"], dateRange: { from: "2026-03-02", to: "2026-03-04" } });
  assert.deepEqual(definition.dateRange, { from: "2026-03-02", to: "2026-03-04" });
  const none = normalizeOk(perf, { fields: ["examination"] });
  assert.equal(none.dateRange, null);
});

await check("B: a window becomes the tenant's own midnight, and the closing day is whole", () => {
  const utc = zonedDayWindow({ from: "2026-03-02", to: "2026-03-04" }, "UTC");
  assert.equal(utc.from, "2026-03-02T00:00:00.000Z");
  assert.equal(utc.to, "2026-03-04T23:59:59.999Z", "the closing day is included, not excluded");

  // Porto-Novo is UTC+1 with no daylight saving, so midnight there is 23:00 UTC
  // the day before: a report windowed on a local day must not read UTC days.
  const local = zonedDayWindow({ from: "2026-03-02", to: "2026-03-02" }, "Africa/Porto-Novo");
  assert.equal(local.from, "2026-03-01T23:00:00.000Z");
  assert.equal(local.to, "2026-03-02T22:59:59.999Z");

  // A zone the runtime does not know falls back to UTC rather than throwing away
  // the window silently.
  const fallback = zonedDayWindow({ from: "2026-03-02", to: null }, "Not/AZone");
  assert.equal(fallback.from, "2026-03-02T00:00:00.000Z");
  assert.equal(fallback.to, null);
  assert.deepEqual(zonedDayWindow(null, "UTC"), { from: null, to: null });
});

await check("B: a family without a date column refuses a window instead of ignoring it", () => {
  const noDate = REPORT_FAMILIES.find((family) => !family.dateField);
  if (!noDate) return; // every family windows; the assertion below still holds if one stops
  normalizeFails(noDate, { fields: [noDate.fields[0].key], dateRange: { from: "2026-03-02", to: null } }, "date_range_unsupported");
});

await check("B: normalization is idempotent — a stored definition normalizes to itself", () => {
  for (const family of REPORT_FAMILIES) {
    const once = normalizeOk(family, { fields: family.defaultFields }, family.scope === "platform" ? "platform" : "organization");
    const twice = normalizeOk(family, once, family.scope === "platform" ? "platform" : "organization");
    assert.deepEqual(twice, once, `${family.key} normalizes to the same definition twice`);
  }
});

/* ══════════════════════════════════════════════════════════════════════
 * C — the engine: filtering, grouping, sorting, truncation.
 * ══════════════════════════════════════════════════════════════════════ */
const ROWS = [
  { candidate: "Ama", percent: 90, status: "submitted", submitted_at: "2026-03-02T09:00:00.000Z", organization_id: ORG_A },
  { candidate: "Kofi", percent: 40, status: "submitted", submitted_at: "2026-03-03T09:00:00.000Z", organization_id: ORG_A },
  { candidate: "Efua", percent: null, status: "in_progress", submitted_at: null, organization_id: ORG_A },
  { candidate: "Yaw", percent: 70, status: "marked", submitted_at: "2026-03-04T09:00:00.000Z", organization_id: ORG_B },
];

await check("C: an ungrouped run projects exactly the requested columns, in order", () => {
  const definition = normalizeOk(results, { fields: ["candidate", "percent"] });
  const result = applyReportDefinition(ROWS, results, definition);
  assert.deepEqual(result.columns.map((c) => c.key), ["candidate", "percent"]);
  assert.deepEqual(result.columns.map((c) => c.label), ["Candidate", "Score"]);
  assert.equal(result.rows.length, 4);
  assert.equal(result.grouped, false);
  assert.equal(result.loadedRows, 4);
  assert.equal(result.matchedRows, 4);
  assert.equal(result.truncated, false);
});

await check("C: a filter narrows the rows and the count says how many matched", () => {
  const definition = normalizeOk(results, { fields: ["candidate"], filters: { status: "submitted" } });
  const result = applyReportDefinition(ROWS, results, definition);
  assert.equal(result.rows.length, 2);
  assert.equal(result.matchedRows, 2);
  assert.equal(result.loadedRows, 4, "the loaded count is still reported, so a filter is visible as a filter");
  assert.deepEqual(result.rows.map((r) => r.candidate), ["Ama", "Kofi"]);
});

await check("C: a text filter matches case-insensitively and on a substring", () => {
  const definition = normalizeOk(results, { fields: ["candidate"], filters: { search: "kof" } });
  const result = applyReportDefinition(ROWS, results, definition);
  assert.deepEqual(result.rows.map((r) => r.candidate), ["Kofi"]);
});

await check("C: grouping projects the group columns, the row count and each aggregate", () => {
  const definition = normalizeOk(results, {
    fields: ["candidate", "percent"],
    groupBy: ["status"],
    aggregates: [{ field: "percent", fn: "avg" }, { field: "percent", fn: "max" }],
  });
  const result = applyReportDefinition(ROWS, results, definition);
  assert.equal(result.grouped, true);
  const keys = result.columns.map((c) => c.key);
  assert.ok(keys.includes("status"), "the group column is projected");
  assert.ok(keys.includes("row_count"), "the row count is projected");
  assert.ok(keys.includes("percent_avg") && keys.includes("percent_max"), "aggregates are projected as field_fn");
  assert.ok(!keys.includes("candidate"), "a column that is neither grouped nor aggregated is not projected");
  assert.equal(result.rows.length, 3, "three distinct statuses");

  const submitted = result.rows.find((row) => row.status === "submitted");
  assert.equal(submitted.row_count, 2);
  assert.equal(submitted.percent_avg, 65, "(90 + 40) / 2");
  assert.equal(submitted.percent_max, 90);
  const inProgress = result.rows.find((row) => row.status === "in_progress");
  assert.equal(inProgress.row_count, 1);
  assert.equal(inProgress.percent_avg, null, "an aggregate over no numbers is empty, not zero");
});

await check("C: a group key cannot be forged by a value containing the separator", () => {
  const forged = [
    { candidate: "x", status: "a\u0000b", percent: 10, submitted_at: null, organization_id: ORG_A },
    { candidate: "y", status: "a", percent: 20, submitted_at: null, organization_id: ORG_A },
  ];
  const definition = normalizeOk(results, { fields: ["candidate"], groupBy: ["status"], aggregates: [{ field: "percent", fn: "sum" }] });
  const result = applyReportDefinition(forged, results, definition);
  assert.equal(result.rows.length, 2, "the two statuses stay separate");
  const counts = result.rows.map((row) => row.row_count).sort();
  assert.deepEqual(counts, [1, 1]);
});

await check("C: sorting puts nulls last in both directions", () => {
  const desc = applyReportDefinition(ROWS, results, normalizeOk(results, { fields: ["candidate", "percent"], sort: { field: "percent", direction: "desc" } }));
  assert.deepEqual(desc.rows.map((r) => r.percent), [90, 70, 40, null]);
  const asc = applyReportDefinition(ROWS, results, normalizeOk(results, { fields: ["candidate", "percent"], sort: { field: "percent", direction: "asc" } }));
  assert.deepEqual(asc.rows.map((r) => r.percent), [40, 70, 90, null], "a null is not the smallest value");
  assert.deepEqual(desc.sortedBy, { field: "percent", direction: "desc" });
});

await check("C: a run with no sort uses the family default when that column is projected", () => {
  const projected = applyReportDefinition(ROWS, results, normalizeOk(results, { fields: ["candidate", "percent"] }));
  assert.deepEqual(projected.sortedBy, results.defaultSort, "the default sort is reported, not applied invisibly");
  assert.deepEqual(projected.rows.map((row) => row.percent), [90, 70, 40, null]);

  // Sorting on a column the report does not show would reorder rows the reader
  // cannot see the reason for, so it is dropped rather than applied silently.
  const notProjected = applyReportDefinition(ROWS, results, normalizeOk(results, { fields: ["candidate"] }));
  assert.equal(notProjected.sortedBy, null);
});

await check("C: a run is truncated at the family ceiling and the truncation is reported", () => {
  const many = Array.from({ length: 12 }, (_, i) => ({
    candidate: `C${i}`, percent: i, status: "submitted", submitted_at: null, organization_id: ORG_A,
  }));
  const family = { ...results, rowCap: 5 };
  const result = applyReportDefinition(many, family, normalizeOk(results, { fields: ["candidate"] }));
  assert.equal(result.rows.length, 5);
  assert.equal(result.truncated, true, "the reader is told the report stopped early");
  assert.equal(result.matchedRows, 12, "and how many rows there were");
});

await check("C: a window filters on the family's own date column", () => {
  const definition = normalizeOk(results, { fields: ["candidate"], dateRange: { from: "2026-03-03", to: "2026-03-03" } });
  const window = zonedDayWindow(definition.dateRange, "UTC");
  const result = applyReportDefinition(ROWS, results, definition, window);
  assert.deepEqual(result.rows.map((r) => r.candidate), ["Kofi"], "only the attempt submitted inside the day window");
  assert.equal(result.matchedRows, 1);
  assert.equal(result.loadedRows, 4, "the engine reports what it was given as well as what matched");
});

await check("C: the CSV grid is the screen grid — numbers stay numbers, dates go through the profile", () => {
  const definition = normalizeOk(results, { fields: ["candidate", "percent", "submitted_at"] });
  const result = applyReportDefinition(ROWS, results, definition);
  assert.deepEqual(result.rows.map((row) => row.candidate), ["Ama", "Yaw", "Kofi", "Efua"], "the default sort orders the export too");
  const grid = reportCsvRows(result, fmt);
  assert.deepEqual(grid[0], ["Candidate", "Score", "Submitted"], "the header row is the column labels");
  assert.equal(grid.length, result.rows.length + 1);
  const ama = grid[1];
  assert.equal(ama[0], "Ama", "the highest score is the first exported row");
  assert.equal(ama[1], 90, "a number is exported as a number so a spreadsheet can still total it");
  assert.equal(ama[2], "DT(2026-03-02)", "a date is exported through the resolved profile");
  const efua = grid.find((row) => row[0] === "Efua");
  assert.ok(efua, "every row is exported, including the one with nothing to show");
  assert.equal(efua[1], "", "an empty cell exports empty, not as the on-screen em dash");
});

await check("C: the exported grid goes through the same formula-injection guard as every other export", () => {
  const { toCsv } = load("src/lib/utils.ts");
  const hostile = [{ candidate: "=CMD()", percent: 1, status: "submitted", submitted_at: null, organization_id: ORG_A }];
  const result = applyReportDefinition(hostile, results, normalizeOk(results, { fields: ["candidate", "percent"] }));
  const csv = toCsv(reportCsvRows(result, fmt));
  assert.ok(csv.includes("'=CMD()"), `a leading formula is neutralised (got ${JSON.stringify(csv)})`);
  assert.ok(!csv.split("\n").some((line) => line.startsWith("=")), "no exported line begins with a formula");
});

await check("C: a cell is rendered by type, and an empty cell reads as empty rather than as zero", () => {
  assert.equal(formatReportValue(null, "number", fmt), "—");
  assert.equal(formatReportValue("", "text", fmt), "—");
  assert.equal(formatReportValue(0, "number", fmt), "N(0)", "zero is a value, not an absence");
  assert.equal(formatReportValue(12.5, "percent", fmt), "P(12.5)");
  assert.equal(formatReportValue("2026-03-02T09:00:00.000Z", "datetime", fmt), "DT(2026-03-02)");
  assert.equal(formatReportValue(true, "boolean", fmt), "Yes");
  assert.equal(formatReportValue(false, "boolean", fmt), "No");
});

await check("C: a definition describes itself in plain language for the saved-report list", () => {
  const definition = normalizeOk(results, {
    fields: ["candidate", "percent"],
    groupBy: ["status"],
    aggregates: [{ field: "percent", fn: "avg" }],
    filters: { grading_status: "graded" },
    dateRange: { from: "2026-03-01", to: "2026-03-31" },
  });
  const lines = describeReportDefinition(results, definition);
  const text = lines.join(" | ");
  assert.ok(/group/i.test(text), "the description says it is grouped");
  assert.ok(text.includes("Grading status"), "the description names the filter by its label, not its key");
  assert.ok(text.includes("2026-03-01"), "the description states the window");
  assert.ok(lines.length >= 2 && lines.every((line) => line.length > 3), "each line is a sentence a reader can act on");
});

/* ══════════════════════════════════════════════════════════════════════
 * D — a run is a URL: the codec round-trips.
 * ══════════════════════════════════════════════════════════════════════ */
await check("D: definition → params → definition is the identity for every family", () => {
  for (const family of REPORT_FAMILIES) {
    const scope = family.scope === "platform" ? "platform" : "organization";
    const definition = normalizeOk(
      family,
      {
        fields: family.defaultFields,
        groupBy: family.fields.filter((f) => f.groupable).slice(0, 1).map((f) => f.key),
        dateRange: family.dateField ? { from: "2026-03-01", to: "2026-03-31" } : undefined,
      },
      scope,
    );
    const params = Q.paramsFromDefinition(family, definition);
    const record = Object.fromEntries(params);
    const again = Q.definitionFromParams(family, Q.paramGetterFromRecord(record));
    const renormalized = normalizeOk(family, again, scope);
    assert.deepEqual(renormalized, definition, `${family.key} survives the URL round trip`);
  }
});

await check("D: a filter round-trips under its own parameter name", () => {
  const definition = normalizeOk(results, { fields: ["candidate"], filters: { grading_status: "graded", status: "marked" } });
  const record = Object.fromEntries(Q.paramsFromDefinition(results, definition));
  assert.equal(record[Q.filterParam("grading_status")], "graded");
  assert.equal(record[Q.filterParam("status")], "marked");
  const again = normalizeOk(results, Q.definitionFromParams(results, Q.paramGetterFromRecord(record)));
  assert.deepEqual(again.filters.map((f) => f.key).sort(), ["grading_status", "status"]);
});

await check("D: aggregates travel as field:fn pairs and a bare count is not re-posted", () => {
  const definition = normalizeOk(results, {
    fields: ["candidate"], groupBy: ["status"], aggregates: [{ field: "percent", fn: "avg" }, { field: "score", fn: "sum" }],
  });
  const record = Object.fromEntries(Q.paramsFromDefinition(results, definition));
  const agg = String(record[Q.REPORT_PARAMS.aggregates]);
  assert.ok(agg.includes("percent:avg") && agg.includes("score:sum"), `aggregates are encoded (${agg})`);
  assert.ok(!agg.includes("count"), "the injected row count is derived, so it is not posted back");
  const again = normalizeOk(results, Q.definitionFromParams(results, Q.paramGetterFromRecord(record)));
  assert.deepEqual(again.aggregates.map((a) => `${a.field}:${a.fn}`).sort(), definition.aggregates.map((a) => `${a.field}:${a.fn}`).sort());
});

await check("D: no parameters at all means the family's default columns, not an empty report", () => {
  const empty = Q.definitionFromParams(perf, () => null);
  const definition = normalizeOk(perf, empty);
  assert.deepEqual(definition.fields, [...perf.defaultFields]);
});

await check("D: a hand-edited URL cannot widen a report", () => {
  // The codec happily parses anything; the whitelist is what refuses it.
  const record = {
    [Q.REPORT_PARAMS.family]: "exam_performance",
    [Q.REPORT_PARAMS.fields]: "examination,access_code,organization_id",
    [Q.filterParam("organization")]: ORG_B,
  };
  const parsed = Q.definitionFromParams(perf, Q.paramGetterFromRecord(record));
  const validation = normalizeReportDefinition(perf, parsed, "organization");
  assert.equal(validation.ok, false);
  assert.ok(["unknown_field", "scope_filter_forbidden"].includes(validation.code), `refused with ${validation.code}`);
});

await check("D: a run href is a real URL whose parameters parse back to the same definition", () => {
  const definition = normalizeOk(perf, { fields: ["examination", "attempts"], filters: { status: "closed" } });
  const href = Q.reportRunHref("/dashboard/settings/reports", perf, definition);
  assert.ok(href.startsWith("/dashboard/settings/reports?report=exam_performance"), href);
  const search = new URL(href, "https://example.test").searchParams;
  const again = normalizeOk(perf, Q.definitionFromParams(perf, (name) => search.get(name)));
  assert.deepEqual(again, definition);
});

await check("D: the save form carries the definition, the name and the visibility — and nothing else", () => {
  const definition = normalizeOk(perf, { fields: ["examination"] });
  const params = Q.saveParamsFromDefinition(perf, definition, { name: "March papers", templateId: "t1", shared: true });
  const record = Object.fromEntries(params);
  assert.equal(record[Q.REPORT_PARAMS.name], "March papers");
  assert.equal(record[Q.REPORT_PARAMS.template], "t1");
  assert.equal(record[Q.REPORT_PARAMS.shared], "on");
  for (const key of Object.keys(record)) {
    assert.ok(
      Object.values(Q.REPORT_PARAMS).includes(key) || key.startsWith("f_"),
      `the save form posts only known parameter names (${key})`,
    );
  }
});

await check("D: a FormData getter reads a posted form the same way a URL is read", () => {
  const form = new FormData();
  form.set(Q.REPORT_PARAMS.family, "exam_results");
  form.set(Q.REPORT_PARAMS.fields, "candidate,percent");
  form.set(Q.filterParam("status"), "marked");
  const definition = normalizeOk(results, Q.definitionFromParams(results, Q.paramGetterFromFormData(form)));
  assert.deepEqual(definition.fields, ["candidate", "percent"]);
  assert.deepEqual(definition.filters.map((f) => f.value), ["marked"]);
});

/* ══════════════════════════════════════════════════════════════════════
 * E — the store: one write door, scoped by the caller.
 * ══════════════════════════════════════════════════════════════════════ */
const ACTOR = "u1";

function resetTemplates() {
  db.report_templates = [];
  queries.length = 0;
}

await check("E: saving stores the NORMALIZED definition, so a stored template always runs", async () => {
  resetTemplates();
  const result = await S.saveReportTemplate({
    db: fakeDb,
    actorId: ACTOR,
    organizationId: ORG_A,
    scopeKind: "organization",
    name: "March results",
    reportKey: "exam_results",
    definition: { fields: ["candidate", "percent", "not_a_column"], filters: { status: "marked" } },
    isShared: true,
  });
  assert.equal(result.ok, false, "an unknown column is refused before the write");
  assert.equal(result.code, "unknown_field");
  assert.equal(db.report_templates.length, 0, "a refusal touches nothing");

  const saved = await S.saveReportTemplate({
    db: fakeDb,
    actorId: ACTOR,
    organizationId: ORG_A,
    scopeKind: "organization",
    name: "March results",
    reportKey: "exam_results",
    definition: { fields: ["candidate", "percent"], filters: { status: "marked" } },
    isShared: true,
  });
  assert.equal(saved.ok, true, saved.message ?? "");
  assert.equal(db.report_templates.length, 1);
  const row = db.report_templates[0];
  assert.equal(row.organization_id, ORG_A);
  assert.equal(row.report_key, "exam_results");
  assert.equal(row.is_shared, true);
  assert.equal(row.is_active, true);
  assert.equal(row.created_by, ACTOR);
  assert.deepEqual(row.definition.fields, ["candidate", "percent"], "what is stored is what was validated");
  assert.ok(!("not_a_column" in (row.definition.fields ?? [])));
  // Re-validating the stored row against the registry as it is now succeeds.
  const state = S.storedDefinitionState(row, "organization");
  assert.equal(state.ok, true, state.message ?? "a stored definition normalizes");
});

await check("E: a name is bounded by the table's own CHECK constraint", async () => {
  resetTemplates();
  for (const name of ["", " ", "M", "x".repeat(S.REPORT_TEMPLATE_NAME_MAX + 1)]) {
    const result = await S.saveReportTemplate({
      db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
      name, reportKey: "exam_results", definition: { fields: ["candidate"] },
    });
    assert.equal(result.ok, false, `“${name.slice(0, 12)}” is refused`);
    assert.equal(result.code, "bad_name");
    assert.equal(result.field, "name");
  }
  assert.equal(S.REPORT_TEMPLATE_NAME_MIN, 2);
  assert.equal(S.REPORT_TEMPLATE_NAME_MAX, 160);
  assert.equal(db.report_templates.length, 0);
});

await check("E: whitespace is collapsed, so two names cannot differ only invisibly", async () => {
  resetTemplates();
  const result = await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    name: "  March   results  ", reportKey: "exam_results", definition: { fields: ["candidate"] },
  });
  assert.equal(result.ok, true);
  assert.equal(db.report_templates[0].name, "March results");
});

await check("E: an unknown family and a missing actor are refused without touching the table", async () => {
  resetTemplates();
  const unknown = await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    name: "Nope", reportKey: "not_a_report", definition: {},
  });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.code, "unknown_family");

  const noActor = await S.saveReportTemplate({
    db: fakeDb, actorId: "", organizationId: ORG_A, scopeKind: "organization",
    name: "Nope", reportKey: "exam_results", definition: { fields: ["candidate"] },
  });
  assert.equal(noActor.ok, false);
  assert.equal(noActor.code, "no_actor");
  assert.equal(db.report_templates.length, 0);
});

await check("E: an organization scope must resolve to a real tenant", async () => {
  resetTemplates();
  const result = await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: "not-a-uuid", scopeKind: "organization",
    name: "Nope", reportKey: "exam_results", definition: { fields: ["candidate"] },
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "bad_scope");
  assert.equal(db.report_templates.length, 0);
});

await check("E: updating re-reads the row and refuses to touch another scope's template", async () => {
  resetTemplates();
  const mine = await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    name: "Mine", reportKey: "exam_results", definition: { fields: ["candidate"] },
  });
  assert.equal(mine.ok, true);
  const id = db.report_templates[0].id;

  const theirs = await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_B, scopeKind: "organization",
    id, name: "Hijacked", reportKey: "exam_results", definition: { fields: ["candidate"] },
  });
  assert.equal(theirs.ok, false, "an id from another tenant is not writable");
  assert.equal(theirs.code, "scope_mismatch");
  assert.equal(db.report_templates[0].name, "Mine", "and nothing was changed");

  const missing = await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    id: "11111111-1111-4111-8111-111111111111", name: "Ghost", reportKey: "exam_results", definition: { fields: ["candidate"] },
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, "not_found", "a tampered id answers not found rather than creating a row");
  assert.equal(db.report_templates.length, 1);

  const updated = await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    id, name: "Mine, revised", reportKey: "exam_results", definition: { fields: ["candidate", "percent"] },
  });
  assert.equal(updated.ok, true, updated.message ?? "");
  assert.equal(db.report_templates.length, 1, "an update does not create a second row");
  assert.equal(db.report_templates[0].name, "Mine, revised");
  assert.deepEqual(db.report_templates[0].definition.fields, ["candidate", "percent"]);
});

await check("E: an update carries the scope it was verified against, so a row cannot move tenants", async () => {
  resetTemplates();
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    name: "Stays put", reportKey: "exam_results", definition: { fields: ["candidate"] },
  });
  const id = db.report_templates[0].id;
  queries.length = 0;
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    id, name: "Stays put", reportKey: "exam_results", definition: { fields: ["candidate"] },
  });
  const update = queries.find((q) => q.op === "update");
  assert.ok(update, "the write happened");
  assert.ok(
    update.state.filters.some((f) => f.column === "organization_id" && f.op === "eq" && f.value === ORG_A),
    `the update is scoped to the tenant (${JSON.stringify(update.state.filters)})`,
  );
  assert.equal(db.report_templates[0].organization_id, ORG_A);
});

await check("E: a platform template is written with no organization and is Super-Admin territory", async () => {
  resetTemplates();
  const result = await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: null, scopeKind: "platform",
    name: "Marking backlog", reportKey: "marking_progress",
    definition: { fields: ["examination", "pending"], filters: { organization: ORG_A } },
    isShared: true,
  });
  assert.equal(result.ok, true, result.message ?? "");
  assert.equal(db.report_templates[0].organization_id, null, "a platform row belongs to no tenant");
  assert.equal(db.report_templates[0].is_shared, true);

  // Under an organization scope the same definition is refused, not stripped.
  const asOrg = await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    name: "Marking backlog", reportKey: "marking_progress",
    definition: { fields: ["examination", "pending"], filters: { organization: ORG_A } },
  });
  assert.equal(asOrg.ok, false);
  assert.equal(asOrg.code, "scope_filter_forbidden");
});

await check("E: an organization sees its own templates and never another tenant's", async () => {
  resetTemplates();
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    name: "Shared by Ama", reportKey: "exam_results", definition: { fields: ["candidate"] }, isShared: true,
  });
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    name: "Private to Ama", reportKey: "exam_results", definition: { fields: ["candidate"] }, isShared: false,
  });
  await S.saveReportTemplate({
    db: fakeDb, actorId: "u9", organizationId: ORG_A, scopeKind: "organization",
    name: "Private to somebody else", reportKey: "exam_results", definition: { fields: ["candidate"] }, isShared: false,
  });
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_B, scopeKind: "organization",
    name: "Another tenant entirely", reportKey: "exam_results", definition: { fields: ["candidate"] }, isShared: true,
  });
  db.report_templates[3].id = "t4";

  const seen = await S.listReportTemplates(fakeDb, { organizationId: ORG_A, actorId: ACTOR });
  const names = seen.map((row) => row.name).sort();
  assert.deepEqual(names, ["Private to Ama", "Shared by Ama"], `a private template is the saver's own (got ${names.join(", ")})`);

  const seenByOther = await S.listReportTemplates(fakeDb, { organizationId: ORG_A, actorId: "u9" });
  assert.deepEqual(
    seenByOther.map((row) => row.name).sort(),
    ["Private to somebody else", "Shared by Ama"],
    "a shared template belongs to the tenant, a private one to its saver",
  );

  const seenByTenantB = await S.listReportTemplates(fakeDb, { organizationId: ORG_B, actorId: ACTOR });
  assert.deepEqual(seenByTenantB.map((row) => row.name), ["Another tenant entirely"]);
});

await check("E: a non-uuid organization id lists nothing rather than everything", async () => {
  const seen = await S.listReportTemplates(fakeDb, { organizationId: "'; drop table", actorId: ACTOR });
  assert.deepEqual(seen, []);
});

await check("E: pausing withdraws a platform offer without deleting it, and is reversible", async () => {
  resetTemplates();
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: null, scopeKind: "platform",
    name: "Offered", reportKey: "exam_performance", definition: { fields: ["examination"] }, isShared: true,
  });
  const id = db.report_templates[0].id;

  const paused = await S.setReportTemplateActive(fakeDb, { id, organizationId: null, isActive: false });
  assert.equal(paused.ok, true);
  assert.equal(db.report_templates[0].is_active, false);
  assert.ok(/copies/i.test(paused.message), "the message says what happens to copies already made");

  const offered = await S.listPlatformReportTemplates(fakeDb);
  assert.equal(offered.length, 0, "a paused template stops being offered");
  const includingInactive = await S.listPlatformReportTemplates(fakeDb, { includeInactive: true });
  assert.equal(includingInactive.length, 1, "and is still there, which is why pausing exists");
  // Paused and unshared are separate questions, and the platform console asks
  // both so a curator can see a draft they have not offered yet.
  const drafts = await S.listPlatformReportTemplates(fakeDb, { includeInactive: true, includeUnshared: true });
  assert.equal(drafts.length, 1, "an unshared or paused row is still visible to its curator");
  assert.equal(drafts[0].is_active, false, "and is shown as what it is");

  const resumed = await S.setReportTemplateActive(fakeDb, { id, organizationId: null, isActive: true });
  assert.equal(resumed.ok, true);
  assert.equal((await S.listPlatformReportTemplates(fakeDb)).length, 1);

  const wrongScope = await S.setReportTemplateActive(fakeDb, { id, organizationId: ORG_A, isActive: false });
  assert.equal(wrongScope.ok, false);
  assert.equal(wrongScope.code, "not_found", "an organization cannot pause a platform row");
  assert.equal(db.report_templates[0].is_active, true);
});

await check("E: deleting removes only the row in the scope that asked", async () => {
  resetTemplates();
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    name: "Tenant row", reportKey: "exam_results", definition: { fields: ["candidate"] },
  });
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: null, scopeKind: "platform",
    name: "Platform row", reportKey: "exam_results", definition: { fields: ["candidate"] }, isShared: true,
  });
  assert.equal(db.report_templates.length, 2);

  const wrong = await S.deleteReportTemplate(fakeDb, { id: db.report_templates[1].id, organizationId: ORG_A });
  assert.equal(wrong.ok, false, "a tenant cannot delete a platform row");
  assert.equal(db.report_templates.length, 2);

  const right = await S.deleteReportTemplate(fakeDb, { id: db.report_templates[0].id, organizationId: ORG_A });
  assert.equal(right.ok, true);
  assert.equal(db.report_templates.length, 1);
  assert.equal(db.report_templates[0].name, "Platform row");

  const platformDelete = await S.deleteReportTemplate(fakeDb, { id: db.report_templates[0].id, organizationId: null });
  assert.equal(platformDelete.ok, true);
  assert.equal(db.report_templates.length, 0);
});

await check("E: a stored definition that no longer validates is named, not silently dropped", () => {
  const stale = {
    id: "t9", organization_id: ORG_A, name: "Stale", report_key: "exam_results",
    definition: { fields: ["candidate", "column_removed_in_a_later_release"], filters: [], groupBy: [], aggregates: [], sort: null, dateRange: null },
    is_shared: false, is_active: true, created_by: ACTOR, created_at: null, updated_at: null,
  };
  const state = S.storedDefinitionState(stale, "organization");
  assert.equal(state.ok, false);
  assert.equal(state.code, "unknown_field");
  assert.ok(/column_removed_in_a_later_release/.test(state.message), "the reason names the column that went away");

  const gone = S.storedDefinitionState({ ...stale, report_key: "family_that_no_longer_exists" }, "organization");
  assert.equal(gone.ok, false);
  assert.equal(gone.code, "unknown_family");
});

await check("E: a failed write reports that nothing was stored, rather than pretending", async () => {
  resetTemplates();
  failNextSelect = 'relation "public.report_templates" does not exist';
  const result = await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    name: "Cannot be stored", reportKey: "exam_results", definition: { fields: ["candidate"] },
  });
  failNextSelect = null;
  assert.equal(result.ok, false);
  assert.equal(result.code, "not_saved");
  assert.ok(/could not be stored/i.test(result.message), result.message);
});

/* ══════════════════════════════════════════════════════════════════════
 * F — the loaders: what a run actually reads.
 * ══════════════════════════════════════════════════════════════════════ */
async function run(familyKey, definition, scope = ORG_SCOPE, timeZone = "UTC") {
  const outcome = await D.runReportDefinition(fakeDb, { family: familyKey, definition, scope, timeZone });
  assert.equal(outcome.ok, true, `expected ${familyKey} to run, got ${outcome.code}: ${outcome.message}`);
  return outcome;
}

await check("F: an organization run reads only that organization's examinations", async () => {
  const outcome = await run("exam_performance", { fields: ["examination", "organization", "attempts"] });
  const titles = outcome.result.rows.map((row) => row.examination);
  assert.deepEqual(titles, ["MYP 4 Mathematics"], `a tenant sees its own rows (got ${titles.join(", ")})`);
  const examQueries = queries.filter((q) => q.table === "exams");
  assert.ok(examQueries.length >= 1);
  assert.ok(
    examQueries.every((q) => q.state.filters.some((f) => f.column === "organization_id" && f.value === ORG_A)),
    "the tenant filter is applied in the query, not after it",
  );
});

await check("F: a soft-deleted examination is in no report", async () => {
  const outcome = await run("exam_performance", { fields: ["examination"] });
  assert.ok(!outcome.result.rows.some((row) => row.examination === "Deleted draft"));
});

await check("F: examination performance computes the metrics the fixed admin report shows", async () => {
  const outcome = await run("exam_performance", {
    fields: ["examination", "candidates", "attempts", "submitted", "in_progress", "completion_pct", "average_pct", "pass_mark_pct", "pass_rate_pct", "auto_submitted", "extensions", "pending_marking", "incidents", "questions", "results_published"],
  });
  const row = outcome.result.rows[0];
  assert.equal(row.candidates, 3, "candidates come from the examination's own candidate list");
  assert.equal(row.attempts, 3);
  assert.equal(row.submitted, 2);
  assert.equal(row.in_progress, 1);
  assert.equal(row.completion_pct, 66.7, "submitted as a share of candidates");
  assert.equal(row.average_pct, 70, "(80 + 60) / 2 over scored attempts only");
  assert.equal(row.pass_mark_pct, 50, "the paper's own override wins");
  assert.equal(row.pass_rate_pct, 100, "both scored attempts clear 50");
  assert.equal(row.auto_submitted, 1);
  assert.equal(row.extensions, 1);
  assert.equal(row.pending_marking, 1, "one unmarked open-ended answer on a submitted attempt");
  assert.equal(row.incidents, 3);
  assert.equal(row.questions, 3);
  assert.equal(row.results_published, true);
});

await check("F: an attempt still in progress is not a marking backlog", async () => {
  const outcome = await run("marking_progress", { fields: ["examination", "written_answers", "marked", "pending", "mark_rate_pct", "distinct_markers", "moderated"] });
  const row = outcome.result.rows[0];
  assert.equal(row.written_answers, 2, "open-ended answers on submitted attempts, not on the one still open");
  assert.equal(row.marked, 1);
  assert.equal(row.pending, 1);
  assert.equal(row.mark_rate_pct, 50);
  assert.equal(row.distinct_markers, 1);
  assert.equal(row.moderated, 1);
});

await check("F: the marking window is applied to the examination, not to answer rows", async () => {
  // A paper that ran in March is still being marked in April; windowing the
  // answers would hide exactly the backlog this report exists to show.
  const april = await D.runReportDefinition(fakeDb, {
    family: "marking_progress",
    definition: { fields: ["examination", "pending"], dateRange: { from: "2026-04-01", to: "2026-04-30" } },
    scope: ORG_SCOPE,
    timeZone: "UTC",
  });
  assert.equal(april.ok, true);
  assert.equal(april.result.rows.length, 0, "no examination opened in April");

  const query = queries.filter((q) => q.table === "exams").at(-1);
  assert.ok(query, "the loader read examinations");
  assert.ok(
    query.state.filters.some((f) => f.column === "starts_at"),
    "the window is a condition on the examination's own date column",
  );
});

await check("F: a result is pass, fail or unmarked against the pass mark that applied to that paper", async () => {
  const outcome = await run("exam_results", { fields: ["candidate", "percent", "pass_mark_pct", "result", "is_retake", "attempt_number", "class_name", "lockdown_verified", "pending_manual"] });
  const byCandidate = Object.fromEntries(outcome.result.rows.map((row) => [row.candidate, row]));
  assert.equal(byCandidate["Ama Mensah"].result, "pass");
  assert.equal(byCandidate["Ama Mensah"].percent, 80);
  assert.equal(byCandidate["Kofi Boateng"].result, "pass", "60 clears the paper's own 50");
  assert.equal(byCandidate["Kofi Boateng"].is_retake, true);
  assert.equal(byCandidate["Kofi Boateng"].attempt_number, 2);
  assert.equal(byCandidate["Kofi Boateng"].class_name, "MYP 4A");
  assert.equal(byCandidate["Kofi Boateng"].lockdown_verified, false);
  assert.equal(byCandidate["Kofi Boateng"].pending_manual, 2);
  assert.equal(byCandidate["Efua Owusu"].result, "unmarked", "an unscored attempt is not a fail");
  assert.equal(byCandidate["Efua Owusu"].percent, null);
});

await check("F: a candidate name falls back through the record rather than printing an id", async () => {
  const outcome = await run("exam_results", { fields: ["candidate", "candidate_ref"] });
  const names = outcome.result.rows.map((row) => row.candidate);
  assert.ok(names.includes("Ama Mensah"), "the candidate record's own name wins");
  assert.ok(names.includes("Kofi Boateng"));
  assert.ok(!names.some((name) => /^[0-9a-f-]{8,}$/i.test(String(name))), "no cell is a bare identifier");
  const refs = outcome.result.rows.map((row) => row.candidate_ref);
  assert.ok(refs.includes("CAND-001"));
});

await check("F: a proctoring report resolves reviewer names and leaves an unreadable one empty", async () => {
  const outcome = await run("proctoring_incidents", { fields: ["type", "severity", "status", "reported_by", "reviewed_by", "candidate", "retention_state", "source"] });
  assert.equal(outcome.result.rows.length, 3, "the other tenant's incident is not here");
  const byType = Object.fromEntries(outcome.result.rows.map((row) => [row.type, row]));
  assert.equal(byType.focus_lost.reported_by, "", "a reviewer this identity may not read is an empty cell");
  assert.equal(byType.tab_hidden.reviewed_by, "dana@example.test", "a profile with no name falls back to its email");
  assert.equal(byType.paste.retention_state, "anonymized");
  assert.equal(byType.focus_lost.source, "Examination");
  assert.ok(
    !outcome.result.rows.some((row) => String(row.reported_by).startsWith("u-")),
    "no cell prints a profile id as though it were a name",
  );
});

await check("F: a live-session report counts participants, not rejected join requests", async () => {
  const outcome = await run("quiz_sessions", { fields: ["session", "participants", "average_score", "top_score", "reconnects", "results_published", "mode", "status"] });
  const row = outcome.result.rows[0];
  assert.equal(row.session, "Live round 1");
  assert.equal(row.participants, 2, "the rejected join is a record, not a participant");
  assert.equal(row.average_score, 8, "(10 + 6) / 2 — the rejected score of 99 is not in it");
  assert.equal(row.top_score, 10);
  assert.equal(row.reconnects, 2);
  assert.equal(row.results_published, true);
});

await check("F: a session with no title is still a row, and is labelled as untitled", async () => {
  const outcome = await D.runReportDefinition(fakeDb, { family: "quiz_sessions", definition: { fields: ["session", "participants"] }, scope: PLATFORM_SCOPE, timeZone: "UTC" });
  assert.equal(outcome.ok, true);
  const titles = outcome.result.rows.map((row) => row.session);
  assert.ok(titles.includes("Untitled session"), `an empty cell is not a row label (got ${titles.join(", ")})`);
});

await check("F: a platform run crosses tenants only because the caller is the platform", async () => {
  const outcome = await D.runReportDefinition(fakeDb, {
    family: "exam_performance",
    definition: { fields: ["examination", "organization"] },
    scope: PLATFORM_SCOPE,
    timeZone: "UTC",
  });
  assert.equal(outcome.ok, true);
  const titles = outcome.result.rows.map((row) => row.examination).sort();
  assert.deepEqual(titles, ["MYP 4 Mathematics", "Oak Biology Final"]);
});

await check("F: a platform run filtered to one tenant reads only that tenant", async () => {
  const outcome = await D.runReportDefinition(fakeDb, {
    family: "exam_performance",
    definition: { fields: ["examination"], filters: { organization: ORG_B } },
    scope: PLATFORM_SCOPE,
    timeZone: "UTC",
  });
  assert.equal(outcome.ok, true);
  assert.deepEqual(outcome.result.rows.map((row) => row.examination), ["Oak Biology Final"]);
});

await check("F: an organization scope with no tenant is refused before any query runs", async () => {
  queries.length = 0;
  const outcome = await D.runReportDefinition(fakeDb, {
    family: "exam_performance",
    definition: { fields: ["examination"] },
    scope: { kind: "organization", organizationId: "not-a-uuid" },
    timeZone: "UTC",
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "bad_scope");
  assert.equal(queries.length, 0, "a refused run reads nothing");
});

await check("F: a tenant filter posted under an organization scope is refused, not stripped", async () => {
  const outcome = await D.runReportDefinition(fakeDb, {
    family: "exam_performance",
    definition: { fields: ["examination"], filters: { organization: ORG_B } },
    scope: ORG_SCOPE,
    timeZone: "UTC",
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "scope_filter_forbidden");
});

await check("F: an unknown family is refused by the runner as well as by the registry", async () => {
  const outcome = await D.runReportDefinition(fakeDb, {
    family: "everything",
    definition: { fields: ["*"] },
    scope: ORG_SCOPE,
    timeZone: "UTC",
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "unknown_family");
});

await check("F: a database failure is reported as a refusal, and nothing is rendered", async () => {
  failNextSelect = 'relation "public.exams" does not exist';
  const outcome = await D.runReportDefinition(fakeDb, {
    family: "exam_performance",
    definition: { fields: ["examination"] },
    scope: ORG_SCOPE,
    timeZone: "UTC",
  });
  failNextSelect = null;
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "load_failed");
  assert.ok(/nothing was rendered/i.test(outcome.message), `the refusal says what did not happen (${outcome.message})`);
});

await check("F: a window is applied in the query, in the tenant's own timezone", async () => {
  queries.length = 0;
  const outcome = await D.runReportDefinition(fakeDb, {
    family: "exam_results",
    definition: { fields: ["candidate"], dateRange: { from: "2026-03-02", to: "2026-03-02" } },
    scope: ORG_SCOPE,
    timeZone: "Africa/Porto-Novo",
  });
  assert.equal(outcome.ok, true);
  const attemptQuery = queries.filter((q) => q.table === "exam_attempts").at(-1);
  const bounds = attemptQuery.state.filters.filter((f) => ["gte", "lte"].includes(f.op));
  assert.equal(bounds.length, 2, "the window is two conditions on submitted_at");
  assert.equal(bounds[0].value, "2026-03-01T23:00:00.000Z", "midnight in Porto-Novo, not midnight in UTC");
  // Porto-Novo is UTC+1 with no daylight saving, so 2 March there runs from
  // 23:00Z on 1 March to 22:59:59.999Z on 2 March: Ama (09:00Z) and Kofi (10:00Z)
  // are both inside it. The same two calendar days read in UTC+14 contain
  // neither, which is the point — the window is the tenant's, not UTC's.
  assert.deepEqual(outcome.result.rows.map((row) => row.candidate).sort(), ["Ama Mensah", "Kofi Boateng"]);

  // The same calendar day read in UTC starts at 00:00Z, which is 01:00 in
  // Porto-Novo: Ama's 09:00Z submission is inside it and Kofi's 10:00Z one is not
  // (10:00Z is 11:00 local, still 2 March locally, but the UTC day ends at
  // 23:59:59.999Z so both are inside it — the difference shows at the edges).
  const utcDay = await D.runReportDefinition(fakeDb, {
    family: "exam_results",
    definition: { fields: ["candidate"], dateRange: { from: "2026-03-02", to: "2026-03-02" } },
    scope: ORG_SCOPE,
    timeZone: "UTC",
  });
  assert.equal(utcDay.ok, true);
  assert.deepEqual(utcDay.result.rows.map((row) => row.candidate).sort(), ["Ama Mensah", "Kofi Boateng"]);

  // A zone a full day ahead reads a different day entirely: 2 March in UTC+14
  // began at 2026-03-01T10:00Z and ended at 2026-03-02T09:59:59.999Z, so Ama's
  // 09:00Z submission is inside it and Kofi's 10:00Z one is a second too late.
  const shifted = await D.runReportDefinition(fakeDb, {
    family: "exam_results",
    definition: { fields: ["candidate"], dateRange: { from: "2026-03-02", to: "2026-03-02" } },
    scope: ORG_SCOPE,
    timeZone: "Pacific/Kiritimati",
  });
  assert.equal(shifted.ok, true);
  assert.deepEqual(
    shifted.result.rows.map((row) => row.candidate),
    ["Ama Mensah"],
    "the same two characters on a form read a different set of attempts in a different zone",
  );
});

await check("F: a grouped run over real rows aggregates what the loader produced", async () => {
  const outcome = await run("exam_results", {
    fields: ["candidate"],
    groupBy: ["result"],
    aggregates: [{ field: "percent", fn: "avg" }, { field: "percent", fn: "min" }],
  });
  const byResult = Object.fromEntries(outcome.result.rows.map((row) => [row.result, row]));
  assert.equal(byResult.pass.row_count, 2);
  assert.equal(byResult.pass.percent_avg, 70, "(80 + 60) / 2");
  assert.equal(byResult.pass.percent_min, 60);
  assert.equal(byResult.unmarked.row_count, 1);
  assert.equal(byResult.unmarked.percent_avg, null);
});

await check("F: loader keys are emitted but never projected as columns", async () => {
  const outcome = await run("exam_results", { fields: ["candidate", "examination"] });
  assert.ok(
    !outcome.result.columns.some((column) => results.loaderKeys.includes(column.key)),
    `a loader key is not a column (${outcome.result.columns.map((c) => c.key).join(", ")})`,
  );
  // And it can be asked for as a column, which is the point of declaring it.
  const refused = normalizeReportDefinition(results, { fields: ["candidate", "organization_id"] }, "organization");
  assert.equal(refused.ok, false, "a loader key is not selectable");
});

/* ══════════════════════════════════════════════════════════════════════
 * G — the console: the shared assembler both pages render.
 * ══════════════════════════════════════════════════════════════════════ */
function consoleRequest(overrides = {}) {
  return {
    scopeKind: "organization",
    organizationId: ORG_A,
    actorId: ACTOR,
    get: () => null,
    pathname: "/dashboard/settings/reports",
    canRun: true,
    ...overrides,
  };
}

await check("G: a console with no `report` parameter runs nothing at all", async () => {
  resetTemplates();
  queries.length = 0;
  const state = await C.reportConsoleState(consoleRequest());
  assert.equal(state.activeFamily, null);
  assert.equal(state.run, null, "the console never runs a report the URL did not ask for");
  assert.equal(state.refusal, null);
  assert.equal(state.runHref, null);
  assert.equal(state.families.length, 5);
  assert.ok(!queries.some((q) => ["exams", "exam_attempts", "proctoring_incidents"].includes(q.table)), "and reads no report data");
});

await check("G: a console asked for a report runs it and returns a link to the same run", async () => {
  const search = new URLSearchParams({ report: "exam_results", fields: "candidate,percent", f_status: "marked" });
  const state = await C.reportConsoleState(consoleRequest({ get: (name) => search.get(name) }));
  assert.equal(state.activeFamily?.key, "exam_results");
  assert.equal(state.run?.ok, true);
  assert.deepEqual(state.activeDefinition.fields, ["candidate", "percent"]);
  assert.deepEqual(state.activeDefinition.filters.map((f) => f.key), ["status"]);
  assert.ok(state.runHref.includes("report=exam_results"), state.runHref);
  assert.ok(state.runHref.includes("f_status=marked"), "the link carries the filter, so it reproduces the result");
  assert.equal(state.filename?.endsWith(".csv"), true);
});

await check("G: a console whose caller may not export runs nothing and says why", async () => {
  const search = new URLSearchParams({ report: "exam_results" });
  queries.length = 0;
  const state = await C.reportConsoleState(consoleRequest({ canRun: false, get: (name) => search.get(name) }));
  assert.equal(state.run, null, "no rows are read for a caller who may not export them");
  assert.ok(!queries.some((q) => q.table === "exam_attempts"), "the loader was not called");
  assert.equal(state.activeFamily?.key, "exam_results", "the builder still shows the definition");
});

await check("G: a definition the whitelist refuses is refused by the console, with its reason", async () => {
  const search = new URLSearchParams({ report: "exam_results", fields: "candidate,access_code" });
  const state = await C.reportConsoleState(consoleRequest({ get: (name) => search.get(name) }));
  assert.equal(state.run, null);
  assert.ok(state.refusal, "the refusal is surfaced rather than swallowed");
  assert.ok(/access_code|column|\?\?/i.test(state.refusal.message), state.refusal.message);
});

await check("G: a tenant filter in an organization console's URL is refused, not stripped", async () => {
  const search = new URLSearchParams({ report: "exam_performance", f_organization: ORG_B });
  const state = await C.reportConsoleState(consoleRequest({ get: (name) => search.get(name) }));
  assert.equal(state.run, null);
  assert.ok(state.refusal);
  assert.ok(/organization|scope/i.test(state.refusal.message), state.refusal.message);
});

await check("G: an unknown family in the URL is treated as no family, not as a crash", async () => {
  const search = new URLSearchParams({ report: "salary_report" });
  const state = await C.reportConsoleState(consoleRequest({ get: (name) => search.get(name) }));
  assert.equal(state.activeFamily, null);
  assert.equal(state.run, null);
});

await check("G: filter options are real ids from the caller's own rows", async () => {
  const search = new URLSearchParams({ report: "exam_results" });
  const state = await C.reportConsoleState(consoleRequest({ get: (name) => search.get(name) }));
  const examinations = state.filterOptions.find((entry) => entry.key === "examination");
  assert.ok(examinations, "the examination filter is offered real values");
  assert.deepEqual(examinations.values.map((v) => v.value), ["e1"], "only this tenant's examinations");
  const classes = state.filterOptions.find((entry) => entry.key === "class_name");
  assert.ok(classes, "the class filter is offered real names");
  assert.deepEqual(classes.values.map((v) => v.value), ["MYP 4A"]);
  assert.ok(!state.filterOptions.some((entry) => entry.key === "organization"), "an organization filter is not offered to a tenant");
});

await check("G: a platform console offers the organization filter and every tenant's rows", async () => {
  const search = new URLSearchParams({ report: "exam_results" });
  const state = await C.reportConsoleState(consoleRequest({
    scopeKind: "platform", organizationId: null, get: (name) => search.get(name), pathname: "/admin/control-center/reports",
  }));
  const organizations = state.filterOptions.find((entry) => entry.key === "organization");
  assert.ok(organizations, "the platform console can scope a report to one tenant");
  assert.equal(organizations.values.length, 2);
  assert.equal(state.scopeLabel, "every organization");
  assert.equal(state.run?.ok, true);
  assert.equal(state.run.result.rows.length, 4, "all four attempts across both tenants");
  assert.ok(state.templates.every((template) => template.origin === "platform"), "every listed row here is a platform row");
  assert.ok(state.templates.every((template) => template.actorOwns), "and a Super Admin may edit it");
});

await check("G: an organization console sees platform templates as read-only starting points", async () => {
  resetTemplates();
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: null, scopeKind: "platform",
    name: "Marking backlog", reportKey: "marking_progress",
    definition: { fields: ["examination", "pending"] }, isShared: true,
  });
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: ORG_A, scopeKind: "organization",
    name: "Our results", reportKey: "exam_results", definition: { fields: ["candidate"] }, isShared: true,
  });
  const state = await C.reportConsoleState(consoleRequest());
  const byName = Object.fromEntries(state.templates.map((template) => [template.name, template]));
  assert.equal(byName["Marking backlog"].origin, "platform");
  assert.equal(byName["Our results"].origin, "own");
  assert.ok(byName["Marking backlog"].runHref?.startsWith("/dashboard/settings/reports?"), "a template link resolves on the page it is listed on");
  assert.ok(byName["Marking backlog"].summary?.length >= 1, "the list describes what a saved report does");
});

await check("G: a paused platform template stops being offered to organizations but stays visible to the platform", async () => {
  resetTemplates();
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: null, scopeKind: "platform",
    name: "Withdrawn", reportKey: "exam_performance", definition: { fields: ["examination"] }, isShared: true,
  });
  const id = db.report_templates[0].id;
  await S.setReportTemplateActive(fakeDb, { id, organizationId: null, isActive: false });

  const orgState = await C.reportConsoleState(consoleRequest());
  assert.ok(!orgState.templates.some((template) => template.name === "Withdrawn"), "an organization no longer sees it");

  const platformState = await C.reportConsoleState(consoleRequest({ scopeKind: "platform", organizationId: null, pathname: "/admin/control-center/reports" }));
  const listed = platformState.templates.find((template) => template.name === "Withdrawn");
  assert.ok(listed, "the platform console still lists it");
  assert.equal(listed.isActive, false, "and shows that it is not being offered");
});

await check("G: an unshared platform template is offered to nobody", async () => {
  resetTemplates();
  await S.saveReportTemplate({
    db: fakeDb, actorId: ACTOR, organizationId: null, scopeKind: "platform",
    name: "Draft", reportKey: "exam_performance", definition: { fields: ["examination"] }, isShared: false,
  });
  const orgState = await C.reportConsoleState(consoleRequest());
  assert.equal(orgState.templates.length, 0, "a draft is not an offer");
  const platformState = await C.reportConsoleState(consoleRequest({ scopeKind: "platform", organizationId: null }));
  assert.equal(platformState.templates.length, 1, "but its author can still see it");
});

/* ══════════════════════════════════════════════════════════════════════
 * H — the surfaces: gated, linked, and wired to the table.
 * ══════════════════════════════════════════════════════════════════════ */
const ORG_PAGE = "src/app/dashboard/settings/reports/page.tsx";
const ORG_ACTIONS = "src/app/dashboard/settings/reports/actions.ts";
const ADMIN_PAGE = "src/app/admin/control-center/reports/page.tsx";
const ADMIN_ACTIONS = "src/app/admin/control-center/reports/actions.ts";

await check("H: both consoles exist, and each is a page plus a server-action module", () => {
  for (const file of [ORG_PAGE, ORG_ACTIONS, ADMIN_PAGE, ADMIN_ACTIONS]) {
    assert.ok(existsSync(src(file)), `${file} exists`);
  }
  assert.ok(read(ORG_ACTIONS).startsWith('"use server"'), "the organization actions are server actions");
  assert.ok(read(ADMIN_ACTIONS).startsWith('"use server"'), "the platform actions are server actions");
});

await check("H: the organization console is gated on the module that owns it and on two distinct capabilities", () => {
  const page = read(ORG_PAGE);
  assert.ok(page.includes('requireModule(entitlement, "org_settings"'), "the module gate names org_settings");
  assert.ok(page.includes('permission: "reports.export"'), "running a report needs the export permission");
  assert.ok(page.includes('permission: "organizations.edit"'), "saving a definition is a settings act");
  assert.ok(page.includes("activeOrg(ctx)"), "the scope comes from the session");
  assert.ok(!page.includes('requireModule(entitlement, "platform"'), "never gated on the institution-only platform module");
});

await check("H: the organization actions derive the scope from the session, never from a posted field", () => {
  const actions = read(ORG_ACTIONS);
  assert.ok(actions.includes("activeOrg(ctx)"), "the tenant is the caller's own");
  assert.ok(actions.includes('canOperate(ctx, org.id, "organizations.edit", "org_settings")'), "the action re-checks what the page checks");
  assert.ok(!/formData\.get\("organization_id"\)/.test(actions), "no posted organization id is read");
  assert.ok(actions.includes('scopeKind: "organization"'), "the store is told the scope explicitly");
  assert.ok(actions.includes('audit(auth.ctx, "report_template.save"'), "a save is audited");
  assert.ok(actions.includes('audit(auth.ctx, "report_template.delete"'), "a deletion is audited");
  assert.ok(actions.includes('formData.get("confirm") !== "on"'), "a deletion needs an explicit confirmation");
});

await check("H: the platform console is a Super Admin surface with a permission check on top", () => {
  const page = read(ADMIN_PAGE);
  assert.ok(page.includes("requireSuperAdmin()"), "only a Super Admin reaches it");
  assert.ok(page.includes('permission: "reports.templates.manage"'), "and the permission catalog is asked too");
  assert.ok(page.includes('permission: "reports.export"'), "reading rows still needs the export permission");
  const actions = read(ADMIN_ACTIONS);
  assert.ok(actions.includes('canOperate(ctx, null, PERMISSION)'), "the actions authorize the same way the page does");
  assert.ok(actions.includes('organizationId: null'), "a platform row belongs to no tenant");
  assert.ok(actions.includes('audit(ctx, "report_template.save"'), "a save is audited");
  assert.ok(actions.includes('audit(ctx, "report_template.pause"'), "withdrawing an offer is audited");
});

await check("H: no grant migration is added for reports.templates.manage — the founder ceiling forbids it", () => {
  // `access_founder_permission_allowed` admits only keys ending .view|.analytics|
  // .monitor outside users|roles|permissions|system|security|billing, and
  // `access_guard_founder_permissions` raises on an attempt, so granting this key
  // to school_founder would fail — and granting it to organization roles would
  // lock founder-only administrators out of their own console.
  const granted = [];
  const dir = src("supabase/migrations");
  for (const entry of readdirSafe(dir)) {
    if (!entry.endsWith(".sql")) continue;
    const body = readFileSync(path.join(dir, entry), "utf8");
    if (/reports\.templates\.manage/.test(body) && /access_role_permissions/i.test(body) && /granted\s*[:=]?\s*true|insert into\s+public\.access_role_permissions/i.test(body)) {
      granted.push(entry);
    }
  }
  assert.deepEqual(granted, [], `no migration grants reports.templates.manage to a role (${granted.join(", ")})`);
  // The key itself exists, because the console asks for it.
  const seed = readFileSync(path.join(dir, "20261126220000_platform_control_center_config.sql"), "utf8");
  assert.ok(seed.includes("reports.templates.manage"), "the permission key is seeded");
});

function readdirSafe(dir) {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

await check("H: both consoles are reachable from a navigation a human actually uses", () => {
  const chrome = read("src/components/dashboard/DashboardChrome.tsx");
  assert.ok(chrome.includes('"/dashboard/settings/reports"'), "the organization sidebar lists it");
  assert.ok(chrome.includes("nav.orgSavedReports"), "with a translatable label");
  const shell = read("src/app/admin/AdminShell.tsx");
  assert.ok(shell.includes('"/admin/control-center/reports"'), "the Super Admin sidebar lists it");
  assert.ok(shell.includes("admin.reportTemplatesNav"), "with a translatable label");
  for (const [file, key] of [
    ["src/lib/i18n/dictionaries/en.ts", "orgSavedReports"],
    ["src/lib/i18n/dictionaries/fr.ts", "orgSavedReports"],
    ["src/lib/i18n/dictionaries/es.ts", "orgSavedReports"],
    ["src/lib/i18n/dictionaries/en.ts", "reportTemplatesNav"],
    ["src/lib/i18n/dictionaries/fr.ts", "reportTemplatesNav"],
    ["src/lib/i18n/dictionaries/es.ts", "reportTemplatesNav"],
  ]) {
    assert.ok(read(file).includes(`${key}:`), `${file} translates ${key}`);
  }
  // The catalog owns the sidebar, so the href must be registered under the module
  // whose gate the page uses (scripts/test-module-sync.mjs §H asserts both ways).
  const modules = read("src/lib/modules.ts");
  assert.ok(modules.includes('"/dashboard/settings/reports"'), "the module catalog registers the destination");
  // As with the notification editor, the settings index reaches its sections
  // through SettingsSubNav rather than a literal href in the page body.
  assert.match(
    read("src/app/dashboard/settings/page.tsx"),
    /SettingsSubNav/,
    "the settings index renders the sub-navigation",
  );
  assert.ok(
    read("src/components/dashboard/InternalNav.tsx").includes('"/dashboard/settings/reports"'),
    "the settings sub-navigation links to it",
  );
  assert.ok(read("src/app/admin/control-center/page.tsx").includes('"/admin/control-center/reports"'), "the control center index links to it");
});

await check("H: the module catalog's nav href and the page's gate name the same module", () => {
  const M = load("src/lib/modules.ts");
  const entry = M.MODULE_CATALOG.find((m) => (m.surface?.hrefs ?? []).includes("/dashboard/settings/reports"));
  assert.ok(entry, "a catalog module owns /dashboard/settings/reports");
  assert.equal(entry.key, "org_settings");
  assert.ok(read(ORG_PAGE).includes(`requireModule(entitlement, "${entry.key}"`), "the page redirects when that module is off");
  const N = load("src/lib/navModules.ts");
  const map = N.moduleForHref();
  assert.equal(map["/dashboard/settings/reports"], "org_settings", "the sidebar href resolves to the same module");
});

await check("H: the store is the only module that writes report_templates", () => {
  const writers = [];
  for (const file of walk(src("src"))) {
    if (!/\.(ts|tsx)$/.test(file)) continue;
    const body = readFileSync(file, "utf8");
    if (!/report_templates/.test(body)) continue;
    const writes = /\.(insert|update|delete|upsert)\(/.test(body) && /from\("report_templates"\)/.test(body);
    if (writes) writers.push(path.relative(ROOT, file));
  }
  assert.deepEqual(writers, ["src/lib/reportTemplateStore.ts"], `one write door (${writers.join(", ")})`);
});

function walk(dir) {
  const out = [];
  for (const entry of readdirSafe(dir)) {
    const absolute = path.join(dir, entry);
    const stats = statSync(absolute);
    if (stats.isDirectory()) out.push(...walk(absolute));
    else out.push(absolute);
  }
  return out;
}

await check("H: the table this feature writes is the one Phase 2 created, and it has policies", () => {
  const ddl = read("supabase/migrations/20261126220000_platform_control_center_config.sql");
  assert.ok(/create table if not exists public\.report_templates/i.test(ddl), "report_templates is created");
  assert.ok(/char_length\(trim\(name\)\) between 2 and 160/i.test(ddl), "the name CHECK matches the store's limits");
  assert.ok(/report_templates_organization_id_fkey|on delete cascade/i.test(ddl), "a tenant row goes with its tenant");
  const policies = [...ddl.matchAll(/create policy (\w+) on public\.report_templates/gi)].map((m) => m[1]);
  assert.ok(policies.length >= 2, `row-level security is defined (${policies.join(", ")})`);
  assert.ok(/is_super_admin\(\)/.test(ddl), "a platform row is Super-Admin territory");
  assert.ok(/idx_report_templates_org/.test(ddl), "the listing query is indexed");
  // The store's own limits are the table's limits, so a refusal is never a
  // database error the reader cannot act on.
  assert.equal(S.REPORT_TEMPLATE_NAME_MIN, 2);
  assert.equal(S.REPORT_TEMPLATE_NAME_MAX, 160);
});

await check("H: both consoles render the shared body, so they cannot drift about what a run is", () => {
  for (const file of [ORG_PAGE, ADMIN_PAGE]) {
    const page = read(file);
    assert.ok(page.includes("reportConsoleState("), `${file} assembles state through the shared builder`);
    assert.ok(page.includes("<ReportConsole"), `${file} renders the shared body`);
    assert.ok(page.includes("paramGetterFromRecord"), `${file} parses the same flat parameters the codec writes`);
  }
  const body = read("src/components/reports/ReportConsole.tsx");
  assert.ok(body.includes("<ReportResultTable"), "the shared body renders the result");
  assert.ok(body.includes("<ReportTemplateWorkspace"), "and the builder");
  assert.ok(body.includes("ReportRefusal"), "and a refusal in the same place a result would be");
});

await check("H: the builder is a GET form and the saved list renders real links, so a run works without JavaScript", () => {
  const workspace = read("src/components/reports/ReportTemplateWorkspace.tsx");
  assert.ok(workspace.includes('"use client"'), "the builder is the client half");
  assert.ok(workspace.includes('method="get"'), "the builder submits a GET form");
  assert.ok(workspace.includes("template.runHref"), "a saved report is a link, not a fetch");
  assert.ok(workspace.includes("<noscript>"), "and the page says what still works without script");
  assert.ok(workspace.includes("useActionState"), "saving keeps the draft on screen instead of redirecting");
  assert.ok(workspace.includes('name="confirm"'), "a deletion needs an explicit confirmation");
  assert.ok(!/fetch\(/.test(workspace), "the client never fetches report rows");
});

await check("H: the result table is a server component formatted through the resolved profile", () => {
  const table = read("src/components/reports/ReportResultTable.tsx");
  assert.ok(!table.includes('"use client"'), "the table renders on the server");
  assert.ok(table.includes("reportCsvRows(result, fmt)"), "the CSV is the screen grid");
  assert.ok(table.includes("formatReportValue("), "and each cell goes through the profile");
  assert.ok(table.includes("ExportButton") && table.includes("PrintButton"), "export and print are the existing tools");
  assert.ok(table.includes("result.truncated"), "a truncated report says so");
  assert.ok(table.includes("family.caveats"), "and its limits are printed next to it");
});

await check("H: the report families module stays import-free so a bare-tsc suite can compile it", () => {
  const body = read("src/lib/reportFamilies.ts");
  assert.ok(!/^import\s/m.test(body), "reportFamilies.ts imports nothing");
  assert.ok(!/^export .* from "/m.test(body), "and re-exports nothing");
  const codec = read("src/lib/reportQuery.ts");
  const codecImports = [...codec.matchAll(/^import[^;]*?from "([^"]+)"/gm)].map((m) => m[1]);
  assert.deepEqual(codecImports, ["@/lib/reportFamilies"], "reportQuery.ts imports only the registry");
});

await check("H: the documentation exists and states what a saved report is", () => {
  const doc = "docs/REPORT_TEMPLATES_2026-11-28.md";
  assert.ok(existsSync(src(doc)), `${doc} exists`);
  const body = read(doc);
  for (const claim of ["report_templates", "whitelist", "definition", "URL", "reports.templates.manage", "org_settings"]) {
    assert.ok(body.includes(claim), `the documentation explains ${claim}`);
  }
});

if (failures.length) {
  console.error(`\n✗ report templates — ${failures.length} of ${passed + failures.length} checks failed:`);
  for (const failure of failures) console.error(`  • ${failure}`);
  process.exit(1);
}
console.log(`✓ report templates — ${passed} checks passed`);
