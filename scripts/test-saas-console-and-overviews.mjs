// Regression, security, contrast, and unit checks for the EVALORA Super Admin
// enterprise SaaS console transformation and dynamic Organization Overview.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import ts from "typescript";

let passed = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  passed++;
};

const read = (p) => readFileSync(p, "utf8");

// 1. Transpile & unit-test pure analytics helpers (zero fabricated data invariants)
const helperSrc = read("src/lib/analyticsHelpers.ts");
const transpiled = ts.transpileModule(helperSrc, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
new Function("exports", "module", transpiled)(mod.exports, mod);
const { buildDailyTrend, computeWindowDelta, computeScoreBands, humanizeAuditAction } = mod.exports;

const fixedNow = new Date("2026-12-04T12:00:00.000Z");
const trend = buildDailyTrend(
  [
    "2026-12-04T08:00:00Z",
    "2026-12-04T10:00:00Z",
    "2026-12-02T09:00:00Z",
    "2026-11-26T15:30:00Z",
    "invalid-date",
    null,
    undefined,
  ],
  14,
  fixedNow,
);
ok(trend.length === 14, "buildDailyTrend outputs exact contiguous day window");
ok(trend[trend.length - 1].key === "2026-12-04" && trend[trend.length - 1].value === 2, "counts UTC today accurately");
ok(trend.find((p) => p.key === "2026-12-03").value === 0, "quiet days remain honest 0 (never fabricated)");
ok(trend.find((p) => p.key === "2026-12-02").value === 1, "counts valid historical day");
ok(trend.reduce((s, p) => s + p.value, 0) === 4, "ignores null/undefined/invalid timestamps");

// Window delta must return null when prior window has 0 baseline (never +Infinity or fake +100%)
const zeroPrior = buildDailyTrend(["2026-12-04T09:00:00Z"], 14, fixedNow);
ok(computeWindowDelta(zeroPrior, 7) === null, "computeWindowDelta returns null when prior baseline is 0");

const validDelta = computeWindowDelta(
  buildDailyTrend(
    [
      "2026-11-22T09:00:00Z",
      "2026-11-23T09:00:00Z",
      "2026-12-01T09:00:00Z",
      "2026-12-02T09:00:00Z",
      "2026-12-03T09:00:00Z",
    ],
    14,
    fixedNow,
  ),
  7,
);
ok(validDelta && validDelta.label === "+50% vs prior 7d" && validDelta.tone === "positive", "computes exact trailing delta when both windows populated");

const bands = computeScoreBands([
  { score: 90, max_score: 100, status: "submitted" },
  { score: 75, max_score: 100, status: "graded" },
  { score: 60, max_score: 100, status: "submitted" },
  { score: 30, max_score: 100, status: "submitted" },
  { score: 100, max_score: 100, status: "in_progress" }, // excluded
  { score: null, max_score: 100, status: "submitted" }, // excluded
  { score: 10, max_score: 0, status: "submitted" }, // excluded
]);
ok(bands.excellent === 1 && bands.proficient === 1 && bands.developing === 1 && bands.below === 1, "classifies achievement bands accurately");
ok(bands.gradedCount === 4, "excludes in_progress, null score, and max_score <= 0");
ok(Math.abs(bands.averagePct - 63.75) < 0.01, "computes exact arithmetic mean percentage");
ok(computeScoreBands([]).averagePct === null, "empty attempt list returns null mean");

ok(humanizeAuditAction("exam.score_adjusted") === "Exam score adjusted", "humanizes audit action strings");

// 2. WCAG 2.2 AA contrast verification for new Super Admin obsidian/slate/brass/teal tokens
function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
}
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [la, lb] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (la + 0.05) / (lb + 0.05);
}

const pairs = [
  ["Sidebar link #cbd5e1 on obsidian #0c121a", "#cbd5e1", "#0c121a", 4.5],
  ["Sidebar active #ffffff on obsidian #0c121a", "#ffffff", "#0c121a", 4.5],
  ["Sidebar brass accent #e2c25f on obsidian #0c121a", "#e2c25f", "#0c121a", 4.5],
  ["Sidebar group heading #94a3b8 on obsidian #0c121a", "#94a3b8", "#0c121a", 4.5],
  ["Primary CTA text #0f172a on brass #e2c25f", "#0f172a", "#e2c25f", 4.5],
  ["Admin heading #0f172a on white #ffffff", "#0f172a", "#ffffff", 4.5],
  ["Admin heading #0f172a on alabaster #f3f5f8", "#0f172a", "#f3f5f8", 4.5],
  ["Admin body muted #475569 on white #ffffff", "#475569", "#ffffff", 4.5],
  ["Admin eyebrow teal #0f766e on white #ffffff", "#0f766e", "#ffffff", 4.5],
  ["Admin link teal-800 #115e59 on white #ffffff", "#115e59", "#ffffff", 4.5],
];
for (const [label, fg, bg, min] of pairs) {
  const ratio = contrast(fg, bg);
  ok(ratio >= min, `WCAG AA ${label}: ${ratio.toFixed(2)}:1 >= ${min}:1`);
}

// 3. Distinct Super Admin identity vs Organization evergreen identity in globals.css
const css = read("src/app/globals.css");
ok(css.includes("--sa-rail-top: #0c121a") && css.includes("--sa-brass: #e2c25f"), "Super Admin has distinct obsidian/brass tokens");
ok(css.includes("--dash-rail-bg-top: #0b2b1e") && css.includes(".dashboard-chrome"), "Organization Dashboard retains evergreen/gold identity");
ok(css.includes(".admin-command-hero") && css.includes(".admin-nav-link[data-active=\"true\"]"), "Super Admin hero & active indicator styles present");

// 4. AdminShell navigation integrity & UX features
const shell = read("src/app/admin/AdminShell.tsx");
const adminHrefs = [...new Set([...shell.matchAll(/href:\s*"(\/admin[^"?#]*)/g)].map((m) => m[1]))];
ok(adminHrefs.length >= 60, `AdminShell exposes ${adminHrefs.length} unique /admin routes (>= 60)`);
for (const h of adminHrefs) {
  const file = h === "/admin" ? "src/app/admin/page.tsx" : `src/app${h}/page.tsx`;
  ok(existsSync(file), `Sidebar destination exists: ${file}`);
}
ok(shell.includes("expandedSecondary") && shell.includes("toggleAllGroups"), "Sidebar supports primary/secondary grouping and expand/collapse all");
ok(shell.includes('e.key !== "/"'), "Global search supports keyboard '/' shortcut");
ok(shell.includes("optimisticHref"), "Sidebar highlights active navigation optimistically");
ok(shell.includes("groupAlerts") && shell.includes("cleanGroupHeading"), "Collapsed group headers show alert counts & clean labels");

// 5. Super Admin Overview security, perf & interactive charts
const adminOverview = read("src/app/admin/page.tsx");
ok(/await requireSuperAdmin\(\)/.test(adminOverview), "Admin Overview keeps literal await requireSuperAdmin()");
ok(adminOverview.includes("loadAdminShellData"), "Admin Overview reuses cached shellData loader");
ok(
  adminOverview.includes("AreaTrendChart") &&
    adminOverview.includes("DonutDistributionChart") &&
    adminOverview.includes("HorizontalBarChart") &&
    adminOverview.includes("SegmentedBarChart"),
  "Admin Overview wires all 4 interactive chart visualizations",
);
ok(adminOverview.includes("safeQuery") && adminOverview.includes("QUERY_TIMEOUT_MS"), "Admin Overview bounds DB latency with timeout");

// 6. Organization Dashboard Overview tenant isolation, perf & interactive charts
const orgOverview = read("src/app/dashboard/page.tsx");
ok(!orgOverview.includes("createAdminClient"), "Org Overview never uses service-role createAdminClient()");
ok(orgOverview.includes('rpc("workspace_overview"') && orgOverview.includes("degradedMetrics"), "Org Overview keeps workspace_overview RPC + fallback");
ok(orgOverview.includes("chunkIds("), "Org Overview chunks .in() queries for large exam sets");
ok(orgOverview.includes("hasAttendance") && orgOverview.includes("{hasAttendance && ("), "Attendance chart renders conditionally only when real data exists");
ok(orgOverview.includes('data-testid="my-subjects"') && orgOverview.includes("School administration"), "Preserves my-subjects and School administration cards");
ok(orgOverview.includes('theme="org"') && orgOverview.includes("AreaTrendChart") && orgOverview.includes("DonutDistributionChart"), "Org Overview wires evergreen-themed interactive charts");

// 7. Flagship Super Admin module upgrades
for (const modPath of [
  "src/app/admin/statistics/page.tsx",
  "src/app/admin/revenue/page.tsx",
  "src/app/admin/system/page.tsx",
  "src/app/admin/organizations/page.tsx",
  "src/app/admin/proctoring/page.tsx",
  "src/app/admin/support/page.tsx",
  "src/app/admin/users/page.tsx",
  "src/app/admin/payments/page.tsx",
  "src/app/admin/subscriptions/page.tsx",
  "src/app/admin/examinations/page.tsx",
  "src/app/admin/competitions/page.tsx",
  "src/app/admin/questions/page.tsx",
  "src/app/admin/audit/page.tsx",
]) {
  const src = read(modPath);
  ok(src.includes("AdminMetricStrip"), `${modPath} uses upgraded AdminMetricStrip`);
}
ok(read("src/app/admin/proctoring/page.tsx").includes('eq("severity", severityFilter)'), "Proctoring supports direct ?severity= filter from Overview chart");

console.log(`PASS: ${passed} SaaS console, analytics helper, WCAG AA contrast, and Overview checks succeeded.`);
