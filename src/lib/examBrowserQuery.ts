/**
 * The database half of the examination browser.
 *
 * Both the organisation workspace and the Super Admin console build their list
 * queries here, so pagination, ordering and the category predicates are written
 * once. The only difference between the two callers is the tenant scope, which
 * the caller applies before calling in — the workspace pins `organization_id`
 * to the active organisation and never passes anything else.
 *
 * WHY THE COUNTS ARE FIVE HEAD-ONLY QUERIES
 * -----------------------------------------
 * The category tabs must show real totals across the WHOLE scope, not just the
 * current page, and they must respect the user's other filters. A head-only
 * request with `count: exact` returns a number and no rows, so each tab costs a
 * count scan and nothing else. Five of them run in parallel.
 *
 * An alternative — pulling every id and classifying in JavaScript — is exactly
 * what this page must stop doing: it puts the whole table in the browser.
 */

import type { ExamCategoryKey } from "@/lib/examTaxonomy";

/**
 * The category predicates.
 *
 * WHAT SHAPE THESE TAKE, AND WHY
 * ------------------------------
 * Archived and Competition are single-column tests — `deleted_at IS NOT NULL`
 * and `event_id IS NOT NULL` — so they are applied with the plain `.is()` /
 * `.not()` operators. No logical grouping is needed and none is invented.
 *
 * Assessment is the only signal with no column of its own: it lives in
 * `settings->>'assessment_kind'` ('formative' | 'mock'). Reading one JSON path
 * as a filter *column* is supported and already used elsewhere in this codebase
 * (`.eq("config->>myp_criterion", …)` in the MYP results actions).
 *
 * Assessment is also the only case needing NULL care. Most examinations have no
 * `assessment_kind` at all, so `assessment_kind NOT IN ('formative','mock')`
 * would evaluate to NULL and silently drop them. The "not an assessment" test is
 * therefore an explicit `IS NULL OR NOT IN (…)`, written as one flat `or` of two
 * simple terms. Deliberately flat: a nested logical group (`not.or(...)` inside
 * an `or=(...)`) is not something PostgREST documents, and guessing at it is how
 * a filter silently returns the wrong rows.
 */
export interface CategoryFilter {
  /** `null` = only live rows; `"any"` = both; `"archived"` = only archived. */
  archived: "live" | "archived" | "any";
  /** `null` = only rows without an event; `"any"` = both. */
  competition: "none" | "only" | "any";
  /** `"only"` = assessments; `"not"` = everything else; `"any"` = both. */
  assessment: "only" | "not" | "any";
}

export function categoryFilter(key: ExamCategoryKey): CategoryFilter {
  switch (key) {
    case "archived":
      return { archived: "archived", competition: "any", assessment: "any" };
    case "competitions":
      return { archived: "live", competition: "only", assessment: "any" };
    case "assessments":
      return { archived: "live", competition: "any", assessment: "only" };
    case "regular":
      return { archived: "live", competition: "none", assessment: "not" };
    default:
      return { archived: "any", competition: "any", assessment: "any" };
  }
}

/** The flat `or` term for "this row is not an assessment", including nulls. */
export const NOT_ASSESSMENT_OR =
  "settings->>assessment_kind.is.null,settings->>assessment_kind.not.in.(formative,mock)";

/** The `in` list for "this row is an assessment". */
export const ASSESSMENT_KINDS = ["formative", "mock"] as const;

/** True when a filter asks for anything at all. */
export function isUnfiltered(filter: CategoryFilter): boolean {
  return filter.archived === "any" && filter.competition === "any" && filter.assessment === "any";
}

/* ------------------------------------------------------------------------- *
 * Pagination
 * ------------------------------------------------------------------------- */

/**
 * The sizes a reader can choose. Deliberately small and fixed: the answer to a
 * table of several thousand examinations is server-side paging, never a bigger
 * page. 20 is the default — enough to scan, few enough that the page is quick.
 */
export const PAGE_SIZES = [10, 20, 50] as const;
export type PageSize = (typeof PAGE_SIZES)[number];
export const DEFAULT_PAGE_SIZE: PageSize = 20;

/** A requested size, or the default when the URL carries anything else. */
export function parsePageSize(value: string | undefined | null): PageSize {
  const n = Number.parseInt(value ?? "", 10);
  return (PAGE_SIZES as readonly number[]).includes(n) ? (n as PageSize) : DEFAULT_PAGE_SIZE;
}

/**
 * Clamp a requested page to the last page that actually exists.
 *
 * Filtering can shrink a result set under a reader who is on page 4; without
 * this they would land on an empty page and reasonably conclude there was
 * nothing to find.
 */
export function clampPage(page: number, total: number, pageSize: number): number {
  const last = Math.max(1, Math.ceil(total / pageSize));
  const requested = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  return Math.min(requested, last);
}

/**
 * Ordering that stays correct while paging over an archived/inactive mix.
 *
 * `created_at DESC` alone is not a total order: several examinations can share
 * a timestamp, and Postgres is then free to return them in a different order on
 * page 2 than page 1 — which silently duplicates some rows and skips others.
 * Adding `id` makes the ordering deterministic.
 */
export const EXAM_ORDER = "created_at.desc,id.desc" as const;

/**
 * Columns the list needs, as a literal type.
 *
 * Declared as the joined string directly (not `[...].join(", ")`) because
 * supabase-js infers the row type from the literal. A computed `string` widens
 * to `GenericStringError` and every `row.title` in the page stops type-checking.
 *
 * What is here and why:
 *   settings                      category badges, lockdown, question count
 *   subjects(name), classes(name) subject and grade without a second round trip
 *   quizzes(title)                the paper behind the examination
 *   exam_candidates(count)        candidate tally, counted by the database
 *   exam_attempts(id, status)     submitted / in-progress split
 *   competition_events(...)       the event, its academic year, its phases
 *
 * The competition chain is embedded rather than fetched per row so a page of 20
 * competitions is one request, not twenty. It is read-only here: the browser
 * displays the phase a paper belongs to and never writes to the phase tables.
 */
export const EXAM_LIST_COLUMNS =
  "id, title, status, access_code, duration_minutes, starts_at, ends_at, created_at, deleted_at, event_id, subject_id, class_id, settings, quizzes(title), subjects(name), classes(name), exam_candidates(count), exam_attempts(id, status), competition_events(name, academic_years(name), competition_event_phases(phase_key, title, sort))" as const;

/**
 * The same list plus the owning organisation, for the Super Admin console.
 *
 * A separate literal rather than a string manipulation of the workspace one:
 * supabase-js infers the row type from the literal, so building the Super Admin
 * list by `.replace()` on the shared constant widens it to `string` and every
 * column access in the page stops type-checking. Keeping two literals costs one
 * line and stays honest about the one thing that actually differs between the
 * two screens.
 */
export const ADMIN_EXAM_LIST_COLUMNS =
  "id, title, status, access_code, duration_minutes, starts_at, ends_at, created_at, deleted_at, event_id, subject_id, class_id, settings, quizzes(title), subjects(name), classes(name), exam_candidates(count), exam_attempts(id, status), competition_events(name, academic_years(name), competition_event_phases(phase_key, title, sort)), organization_id, organizations(id, name)" as const;

/**
 * Apply a category filter to a query builder.
 *
 * Shared by both consoles so the tabs, the list and the five counts can never
 * disagree about what a category means. Structural typing keeps it independent
 * of supabase-js's fluent generics: the caller passes its own builder and gets
 * the same builder back.
 *
 * `.is()`/`.not()` carry the single-column tests; `.or()` is used only for the
 * flat, null-safe assessment term. If a builder does not support one of them the
 * mistake surfaces as a compile error at the call site, not as a wrong count.
 */
export function applyCategory<T extends {
  is: (column: string, value: null) => T;
  not: (column: string, operator: string, value: unknown) => T;
  or: (filters: string) => T;
  in: (column: string, values: readonly string[]) => T;
}>(query: T, key: ExamCategoryKey): T {
  const filter = categoryFilter(key);
  if (isUnfiltered(filter)) return query;

  let out = query;
  if (filter.archived === "live") out = out.is("deleted_at", null);
  else if (filter.archived === "archived") out = out.not("deleted_at", "is", null);

  if (filter.competition === "only") out = out.not("event_id", "is", null);
  else if (filter.competition === "none") out = out.is("event_id", null);

  if (filter.assessment === "only") out = out.in("settings->>assessment_kind", ASSESSMENT_KINDS);
  else if (filter.assessment === "not") out = out.or(NOT_ASSESSMENT_OR);

  return out;
}
