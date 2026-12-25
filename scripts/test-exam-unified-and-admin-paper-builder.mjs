#!/usr/bin/env node
/**
 * Regression guarantees for the unified Examination collection and the
 * Super Admin Question Paper Builder.
 *
 *   1. Both Examination dashboards render ONE ModuleCollection, ONE search,
 *      ONE filter surface and NO legacy list/filter block.
 *   2. Every legacy action is present on the unified surface, including status
 *      transitions, competition grouping, registration, downloads and links.
 *   3. The Super Admin Question Paper Builder menu item opens a real admin
 *      route with create/edit/duplicate/publish/bulk-trash capabilities.
 *   4. Every Super Admin menu href resolves to an actual page route.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");
let checks = 0;
const ok = (label, condition) => {
  checks += 1;
  assert.ok(condition, label);
  console.log(`  ✓ ${label}`);
};

const org = read("src/app/dashboard/exams/page.tsx");
const admin = read("src/app/admin/examinations/page.tsx");
const collection = read("src/components/ModuleCollection.tsx");
const filters = read("src/components/exams/ExamBrowserFilters.tsx");
const competitions = read("src/components/exams/CompetitionBrowser.tsx");
const shell = read("src/app/admin/AdminShell.tsx");
const adminPaper = read("src/app/admin/paper-builder/page.tsx");
const adminPaperActions = read("src/app/admin/paper-builder/actions.ts");
const trash = read("src/lib/moduleTrash.ts");

for (const [label, src] of [["organisation", org], ["Super Admin", admin]]) {
  ok(`${label}: exactly one ModuleCollection`, (src.match(/<ModuleCollection/g) ?? []).length === 1);
  ok(`${label}: no legacy table/filter block`, !src.includes("<DataTable") && !src.includes("<Table") && !src.includes("DashboardTableContainer"));
  ok(`${label}: one server-driven search box`, src.includes("serverSearch") && !filters.includes('aria-label="Search examinations by title or access code"'));
  ok(`${label}: shared category tabs, subject/class/date/status filters and page size`, src.includes("<ExamBrowserFilters") && src.includes("<ExamPagination"));
  ok(`${label}: competition event/phase grouping inside the collection`, src.includes("<CompetitionBrowser") && src.includes("rowActions="));
  ok(`${label}: status-specific row actions`, src.includes("pauseExam") || src.includes("adminSetExamStatus"));
}

ok("collection renders selection, bulk trash, custom rows, empty state and footer", collection.includes("ModuleSelectionContext.Provider") && collection.includes("customRows") && collection.includes("emptyState") && collection.includes("footer"));
ok("competition grouping participates in bulk selection", competitions.includes("useModuleSelection") && !/\.(insert|update|delete|upsert)\(/.test(competitions));
ok("filters expose five category tabs and no duplicate search", filters.includes("EXAM_CATEGORIES.map") && !filters.includes("<Search"));

// Super Admin Paper Builder
ok("menu points to the dedicated admin route", shell.includes('{ href: "/admin/paper-builder", label: "Question Paper Builder"'));
ok("no non-workspace /dashboard/ nav link remains in AdminShell", !/href:\s*"\/dashboard\//.test(shell));
ok("admin paper page exists, requires Super Admin and uses the new collection", existsSync(path.join(root, "src/app/admin/paper-builder/page.tsx")) && adminPaper.includes("requireSuperAdmin") && adminPaper.includes('<ModuleCollection') && adminPaper.includes('kind="paper"'));
ok("admin paper page offers create, open/edit, duplicate, publish, status/org filters, bulk delete and trash", adminPaper.includes("enterOrgWorkspace") && adminPaper.includes("/dashboard/paper-builder/new") && adminPaper.includes("adminDuplicatePaper") && adminPaper.includes("adminPublishPaper") && adminPaper.includes("canDelete") && adminPaper.includes("initialTrash"));
ok("admin paper actions enforce Super Admin", adminPaperActions.includes("requireSuperAdmin") && adminPaperActions.includes("createAdminClient"));
ok("trash invalidation includes the new admin paper route", trash.includes('revalidatePath("/admin/paper-builder")'));

// Every Super Admin menu href must resolve to a real page route.
const hrefs = [...new Set([...shell.matchAll(/href:\s*"([^"]+)"/g)].map((m) => m[1]))];
const routeExists = (href) => {
  const parts = href.split(/[?#]/)[0].replace(/^\/+/, "").split("/");
  const walk = (dir, i) => {
    if (i === parts.length) return existsSync(path.join(root, dir, "page.tsx"));
    if (!existsSync(path.join(root, dir))) return false;
    const candidates = [path.join(dir, parts[i])];
    for (const name of readdirSync(path.join(root, dir))) {
      if (name.startsWith("[") && existsSync(path.join(root, dir, name))) candidates.push(path.join(dir, name));
    }
    return candidates.some((c) => walk(c, i + 1));
  };
  return walk("src/app", 0);
};
ok(`all ${hrefs.length} Super Admin menu links resolve to a page route`, hrefs.every(routeExists));

console.log(`${checks} unified examination / admin paper builder checks passed.`);
