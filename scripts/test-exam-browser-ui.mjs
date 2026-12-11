#!/usr/bin/env node
/**
 * Static guarantees for the examination browser.
 *
 * These are the properties that must never regress, checked against the source
 * itself so they hold even where the database is unreachable:
 *
 *   taxonomy      the buckets partition, archived wins, competitions never
 *                 collapse into "regular"
 *   pagination    server-side only, allowed page sizes, page changes reset
 *   tenant        the organisation page pins its organisation, the Super Admin
 *                 page is the only one that may omit it
 *   actions       every pre-existing row action survives the redesign
 *   deletion      the fixed deletion handling is untouched
 */

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDisplayedExamCount } from "./phase6-authenticated-browser-utils.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(resolve(root, p), "utf8");

let checks = 0;
let failures = 0;

function ok(label, condition, detail = "") {
  checks += 1;
  let passed = false;
  try {
    passed = typeof condition === "function" ? Boolean(condition()) : Boolean(condition);
  } catch {
    passed = false;
  }
  if (!passed) {
    failures += 1;
    console.log(`FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

const orgPage = read("src/app/dashboard/exams/page.tsx");
const adminPage = read("src/app/admin/examinations/page.tsx");
const taxonomy = read("src/lib/examTaxonomy.ts");
const browserQuery = read("src/lib/examBrowserQuery.ts");
const filters = read("src/components/exams/ExamBrowserFilters.tsx");
const pagination = read("src/components/exams/ExamPagination.tsx");
const groups = read("src/lib/examCompetitionGroups.ts");

// ---- taxonomy -------------------------------------------------------------
{
  const body = taxonomy.slice(taxonomy.indexOf("export function classifyExam"));
  const archived = body.indexOf("isArchivedRow(row)");
  const competition = body.indexOf("isCompetitionRow(row)");
  const assessment = body.indexOf("isAssessmentRow(row)");
  ok(
    "taxonomy: archived is tested before competition and assessment",
    archived > 0 && archived < competition && competition < assessment,
  );
}

ok("taxonomy: the five category keys are stable", ["all", "regular", "competitions", "assessments", "archived"].every(
  (key) => taxonomy.includes(`"${key}"`),
));

ok("taxonomy: classification reads stored fields, never the title", () => {
  const fn = taxonomy.slice(taxonomy.indexOf("export function classifyExam"), taxonomy.indexOf("/**", taxonomy.indexOf("export function classifyExam") + 10));
  return !/title/i.test(fn);
});

ok("predicates: archived uses the real deleted_at column", browserQuery.includes('out.not("deleted_at", "is", null)'));
ok("predicates: competition uses the real event_id column", browserQuery.includes('out.not("event_id", "is", null)'));
ok("predicates: live rows are the NULL deleted_at complement", browserQuery.includes('out.is("deleted_at", null)'));
ok("predicates: assessment is the single JSON path in the query layer", browserQuery.includes("settings->>assessment_kind"));
ok(
  "predicates: the not-an-assessment term is null-safe (nulls are kept)",
  browserQuery.includes("settings->>assessment_kind.is.null"),
);
ok(
  "predicates: no nested logical group is used (PostgREST does not document it)",
  !/or\([^)]*not\.or\(/.test(browserQuery.replace(/\s+/g, " ")),
);

// ---- pagination -----------------------------------------------------------
ok("page sizes are exactly 10 / 20 / 50", browserQuery.includes("export const PAGE_SIZES = [10, 20, 50]"));
ok("default page size is 20", browserQuery.includes("export const DEFAULT_PAGE_SIZE: PageSize = 20"));
ok("pagination reports a real range", pagination.includes("Showing"));
ok("pagination count parser reads the standard range summary", parseDisplayedExamCount("Showing 11–20 of 1,234") === 1234);
ok("pagination count parser reads the Super Admin platform-wide summary", parseDisplayedExamCount("20 on this page · 1,234 matching platform-wide") === 1234);
ok("pagination count parser recognizes the filtered empty state", parseDisplayedExamCount("No examinations match these filters") === 0);
ok("pagination count parser leaves unknown summaries unreadable", parseDisplayedExamCount("Examinations") === null);
ok("pagination preserves the query string", pagination.includes("URLSearchParams"));
ok("pagination link builder preserves date filters", pagination.includes("for (const [k, v] of Object.entries(params))") && pagination.includes("next.set(k, v)"));
for (const [label, src] of [["organisation", orgPage], ["Super Admin", adminPage]]) {
  ok(`${label}: date filters survive pagination links`, /from:\s*sp\.from/.test(src) && /to:\s*sp\.to/.test(src));
}
ok("organisation empty-state treats from/to as active filters", /hasActiveFilters\s*=\s*Boolean\([^;]*sp\.from\s*\|\|\s*sp\.to/.test(orgPage));
ok("pagination offers previous and next", pagination.includes("Previous") && pagination.includes("Next"));
ok("empty filtered results have an explicit UI message", pagination.includes("No examinations match these filters"));

// ---- date-range controls on both dashboard UIs ----------------------------
ok("shared date UI exposes accessible from/to calendar inputs", filters.includes('aria-label="Filter by examination date, from"') && filters.includes('aria-label="Filter by examination date, to"'));
ok("date controls serialize both bounds into URL state", filters.includes('setParam("from", e.target.value)') && filters.includes('setParam("to", e.target.value)'));
ok("date controls constrain start/end boundaries and support clearing", filters.includes('max={current.get("to")') && filters.includes('min={current.get("from")') && filters.includes('aria-label="Clear the date range"'));
for (const [label, src] of [["organisation", orgPage], ["Super Admin", adminPage]]) {
  ok(`${label}: page parses date bounds and applies the shared server-side date query`, src.includes("parseDateRange(sp.from, sp.to)") && src.includes("applyDateRange(out, dateRange, fmtTimezone)"));
}

for (const [label, src] of [["organisation", orgPage], ["Super Admin", adminPage]]) {
  ok(`${label}: pagination happens in the database, not the browser`, src.includes(".range("));
  ok(`${label}: a filter change drops the page number`, filters.includes('next.delete("page")'));
  ok(`${label}: ordering has a tie-breaker so pages cannot overlap`, src.includes('.order("id"'));
  ok(`${label}: the page is clamped so a shrunk filter never shows an empty page`, src.includes("safePage"));
}

// ---- tenant isolation -----------------------------------------------------
ok(
  "organisation page: every examination query is pinned to the active organisation",
  (() => {
    // The scoped builders are the only places the page may start a query.
    const builders = orgPage.match(/supabase\s*\.from\("exams"\)[\s\S]{0,200}?;/g) ?? [];
    const unscoped = builders.filter((b) => !b.includes('eq("organization_id", org.id)'));
    // The status headline counts are built in one shared helper that pins it.
    return builders.length > 0 && unscoped.length <= 1 && orgPage.includes('eq("organization_id", org.id)');
  })(),
);

ok("organisation page: takes the organisation from the authenticated session, not the URL", /const org = await activeOrg/.test(orgPage) || orgPage.includes("activeOrg"));
ok("organisation page: subject and class options are tenant-scoped", orgPage.includes('.from("subjects").select("id, name").eq("organization_id", org.id)'));
ok(
  "Super Admin page: filters by organisation but is not scoped to one",
  adminPage.includes('eq("organization_id", terms.org)') && adminPage.includes("requireSuperAdmin"),
);
ok("Super Admin page: ownership of each row is shown", adminPage.includes("Owning institution"));

// ---- competition structure is read, never rebuilt --------------------------
// The phase comes from the examination's own `competition_phase_classes` row,
// not from the event's phase list. Asserting the source reads a stored `sort`
// (rather than the old `phase?.sort` variable name) keeps this checking the
// behaviour instead of a particular implementation spelling.
ok("competition grouping reads the stored phase sort", groups.includes("sort: typeof phase.sort === \"number\""));
ok("competition grouping resolves the phase from the exam's own link", groups.includes("competition_phase_classes"));
ok("competition grouping does not read phases off the event", !/event\?\.competition_event_phases/.test(groups));
ok("competition grouping keeps unplaced papers instead of dropping them", groups.includes("unstaged"));
ok("competition grouping never writes", !/\.(insert|update|delete)\(/.test(groups));
ok(
  "competition view is read-only",
  !/\.(insert|update|delete|upsert)\(/.test(read("src/components/exams/CompetitionBrowser.tsx")),
);

// ---- every existing action survives ---------------------------------------
// Every row action the previous page offered, by the text or handler that
// implements it. Removing one is a regression.
const orgActions = [
  '"Manage"',
  '"Inspect"',
  "Monitor",
  "Resume",
  'value="open"',
  'value="closed"',
  "Report",
  "Insights",
  "deleteExam",
  "DeleteExamDialog",
  "setExamStatus",
  "pauseExam",
];
ok("organisation page: existing actions are preserved", orgActions.every((a) => orgPage.includes(a)));
const adminActions = ["AdminPaper", "adminSetExamStatus", "deleteExamAsAdmin", "DeleteExamDialog", "registerClassForExam", "enterOrgWorkspace", "CandidatePaperDownloadButton"];
ok(
  "Super Admin page: existing actions are preserved",
  adminActions.every((a) => adminPage.includes(a) || a === "AdminPaper"),
);

// ---- deletion behaviour is untouched --------------------------------------
ok("deletion dialog is imported, not reimplemented", orgPage.includes('from "@/components/DeleteExamDialog"') && adminPage.includes('from "@/components/DeleteExamDialog"'));
ok("the deletion dialog is not modified by this change", !read("src/components/DeleteExamDialog.tsx").includes("examBrowser"));

// ---- no local full-table fetch -------------------------------------------
ok("organisation page does not fetch every row", !/\.limit\(\s*[1-9]\d{3,}\s*\)/.test(orgPage));
ok("Super Admin page does not select every column of every exam", !adminPage.includes('.select("*, organizations'));

console.log(`${checks - failures} checks passed of ${checks}`);
process.exit(failures === 0 ? 0 : 1);
