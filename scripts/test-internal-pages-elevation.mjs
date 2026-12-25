import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL  ${name}\n        ${err?.message ?? err}`);
  }
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

console.log("\nRunning Internal Pages & Submodule UI/UX Elevation regression suite...\n");

// 1. Absolute protection of the 6 main landing pages + admin shell
// The organization dashboard home (`src/app/dashboard/page.tsx` and
// `RoleOverviews.tsx`) is intentionally redesigned as part of the premium
// organization dashboard mission (unified `OrgDashboardHero`, org logo/name,
// single surface language). Its functional contracts are enforced separately
// by test-saas-console-and-overviews.mjs and test-role-dashboards-upgrade.mjs.
const PROTECTED = [
  "src/app/admin/page.tsx",
  "src/app/admin/AdminShell.tsx",
  "src/app/admin/layout.tsx",
  "src/app/student/page.tsx",
  "src/app/supervision/page.tsx",
  "src/app/workspaces/page.tsx",
  "src/app/dashboard/exams/[id]/paper/page.tsx",
];

/**
 * The printable exam paper is protected because a print layout must not drift.
 * One later task legitimately ADDS a control to it — "Download the paper" beside
 * the unchanged Print button — so the page is allowed a strictly additive diff:
 * no existing line may be removed or rewritten (deletions must be 0), the
 * addition must mention the download control, and it must stay small enough to
 * read in review. Everything else in PROTECTED stays at an exact zero diff.
 */
const ADDITIVE_ONLY = {
  "src/app/dashboard/exams/[id]/paper/page.tsx": {
    maxInsertions: 12,
    mustMention: "CandidatePaperDownloadButton",
    mustKeep: "<PrintButton />",
  },
  // The SaaS console's AI operations assistant needs exactly one nav entry —
  // a link, nothing else. The rest of the shell stays at a zero-diff contract.
  "src/app/admin/AdminShell.tsx": {
    maxInsertions: 4,
    mustMention: "/admin/ai",
    mustKeep: "Platform Statistics",
  },
};

check("All 4 protected main landing pages + AdminShell + printable exam paper are unmodified (or additively extended)", () => {
  const diff = execSync(`git diff --name-only origin/main -- ${PROTECTED.join(" ")}`, {
    encoding: "utf8",
  }).trim();
  const changed = diff ? diff.split("\n").filter(Boolean) : [];
  const unexpected = changed.filter((file) => !(file in ADDITIVE_ONLY));
  assert.deepEqual(unexpected, [], `Protected files must remain unmodified, found:\n${unexpected.join("\n")}`);
  for (const file of changed) {
    const rule = ADDITIVE_ONLY[file];
    const [added, removed] = execSync(`git diff --numstat origin/main -- "${file}"`, { encoding: "utf8" })
      .trim()
      .split("\t")
      .map((value) => Number.parseInt(value, 10));
    // One deliberate fix: the Super Admin "Question Paper Builder" nav item
    // pointed at the org workspace and bounced back to /admin. It now opens
    // the dedicated /admin/paper-builder page; no other nav line may change.
    if (file === "src/app/admin/AdminShell.tsx" && removed === 1 && added === 1) {
      const hunk = execSync(`git diff -U0 origin/main -- "${file}"`, { encoding: "utf8" });
      assert.ok(
        /^-\s+\{ href: "\/dashboard\/paper-builder", label: "Question Paper Builder"/m.test(hunk) &&
          /^\+\s+\{ href: "\/admin\/paper-builder", label: "Question Paper Builder"/m.test(hunk),
        "AdminShell's single allowed change is the Question Paper Builder link",
      );
    } else {
      assert.equal(removed, 0, `${file} must only gain lines (removed ${removed})`);
      assert.ok(added <= rule.maxInsertions, `${file} gained ${added} lines, cap is ${rule.maxInsertions}`);
      const addedText = execSync(`git diff -U0 origin/main -- "${file}" | grep '^+[^+]' || true`, { encoding: "utf8" });
      assert.ok(addedText.includes(rule.mustMention), `${file} must only add the ${rule.mustMention} control`);
    }
    // The control this file is known for stays untouched: the page still
    // renders it (the printable paper keeps its print button, the admin shell
    // keeps its existing navigation).
    assert.ok(fs.readFileSync(file, "utf8").includes(rule.mustKeep), `${file} lost its ${rule.mustKeep} control`);
  }
});

// 2. No DB migration outside the declared ones
//
// The guard exists because a UI/UX elevation must not smuggle schema changes in.
// One later task does need a migration — the Tie-Breaker phase extends the
// closed `phase_key` vocabulary and inserts its own (inactive) question bank, and
// both files were reviewed as part of that task. They are named here so the
// exception is explicit and reviewable; anything else still fails this check.
//
// 2026-12-09: three more migrations were reviewed and declared for the Grade 9
// competition build-out (unified bilingual event, 5 phases x 20 questions,
// reusing the approved Grade 9 question bank) and the Grade 10 / cross-grade
// figure-leak corrections (repointing `prompt_doc` image `src`/`title` to the
// neutral `_corrected.png` assets; no question, option, score or attempt row
// touched).
const APPROVED_MIGRATIONS = [
  "supabase/migrations/20261206090000_tie_breaker_phase_key.sql",
  "supabase/migrations/20261206091000_tie_breaker_question_bank.sql",
  "supabase/migrations/20261209090000_grade9_unified_competition.sql",
  "supabase/migrations/20261209091000_grade10_elim_q3_q4_corrected_figures.sql",
  "supabase/migrations/20261209092000_abacus_figure_solution_state_corrections.sql",
  "supabase/migrations/20261210100000_abacus_rebuild_infra.sql",
  "supabase/migrations/20261210101000_abacus_comp_rebuild.sql",
  "supabase/migrations/20261210102000_abacus_rebuild_exams.sql",
  // Additive only: an index on competition_phase_classes(exam_id) and a partial
  // unique index making "one phase per examination" a database fact rather than
  // an assumption. No table, column, row or historical record is touched. It
  // exists so the browser can read each paper's real phase from its own link
  // instead of inheriting one from the event. See
  // docs/competition-phase-attribution.md.
  "supabase/migrations/20261211090000_competition_phase_attribution_index.sql",
  // 2026-12-12: reviewed security-hardening migrations. They bind AI-agent
  // credential RPCs to the authenticated actor and service_role, force RLS on
  // the G5 archive, drop the arbitrary-SQL test helper, revoke client
  // TRUNCATE/TRIGGER drift, add the service-role-only abuse counters, audit
  // out-of-band privilege changes on profiles, and make reporting views run
  // with security_invoker=true without profile PII. No exam, question,
  // attempt, user or organization row is modified or deleted.
  "supabase/migrations/20261212120000_security_hardening_2026_12_12.sql",
  "supabase/migrations/20261212123000_security_privilege_monitoring.sql",
  "supabase/migrations/20261212130000_security_view_invoker_isolation.sql",
  "supabase/migrations/20261212133000_security_org_logo_bucket_limits.sql",
  // 2026-12-13: mandatory TOTP/AAL2 for active super_admins and active
  // organization owners. Creates security_privileged_grants (one-time 7-day
  // grace for the 3 pre-existing privileged accounts only), single-use
  // recovery-code hashes + persisted lockout, audited admin recovery RPC,
  // RESTRICTIVE write policies on the 102 org-scoped tables, and adds a
  // fail-closed MFA pre-check to the 5 privileged RPCs (MD5 pre-image guarded).
  // Rehearsed transactionally against production: 48/48 checks, zero residue.
  // No existing user, exam, attempt or organization row is deleted.
  "supabase/migrations/20261213120000_security_privileged_mfa_totp.sql",
  // 2026-12-13: append-only triggers on audit_logs (effective even against
  // BYPASSRLS roles, unlike FORCE RLS) and MIME allowlists on the two private
  // buckets, aligned with magic-byte proof sniffing and normalised import
  // Content-Types. No audit row or stored object is modified or deleted.
  "supabase/migrations/20261213123000_security_audit_storage_hardening.sql",
  "supabase/migrations/20261213140000_security_audit_logs_fk_anonymisation.sql",
  "supabase/migrations/20261213150000_fix_storage_quota_permission_probe.sql",
  // 2026-12-13: the rebuilt Grade 10 (MYP 5) competition papers. Replaces the
  // prompt_doc / options / explanations of the five Grade 10 phase papers with
  // the reviewed bank (20/20/20/20/10, 55 SVG figures drawn by the app's own
  // renderers — no new PNG assets). Additive and scoped: it writes new question,
  // option and paper-item rows behind the `evalora:abacus:rebuild` marker and
  // repoints the 5 Grade 10 phase slots. No attempt, answer, mark, user or
  // organization row is read or written, and no other grade is touched.
  //
  // Review note: the file was authored with the timestamp 20261213120000, which
  // collides with 20261213120000_security_privileged_mfa_totp.sql. Two migrations
  // sharing one version silently drop one of them on apply, so it was reissued
  // as 20261213160000 (after every migration it depends on, before nothing).
  "supabase/migrations/20261213160000_abacus_grade10_diagrams.sql",
  // 2026-12-20: mandatory privileged MFA REMOVED by operator decision —
  // flips platform_settings security_privileged_mfa.enabled to false (the
  // policy's Rule-0 break-glass) and drops every RESTRICTIVE
  // mfa_privileged_* write policy created by 20261213120000. Configuration
  // flag + policies only: no user, profile, membership, organization, exam
  // or audit row is read or written; passwords, roles and permissions are
  // untouched; the voluntary MFA management functions stay in place.
  "supabase/migrations/20261221100000_security_privileged_mfa_disabled.sql",
  // 2026-12-20: cycle-6 verification caught a real defect in
  // next_certificate_number: the settings UPDATE's `returning ... into` leaves
  // every target NULL when the organization has no certificate_settings row
  // yet, so the fresh-settings INSERT wrote number_year = NULL and the first
  // issuance for any new organization failed. Production never hit it (its
  // settings row already existed). Replaces the function with a byte-identical
  // body except the INSERT's year, which now comes from the arguments — same
  // number format, same privileges, no table or row touched.
  "supabase/migrations/20261220230001_certificate_number_fresh_settings_fix.sql",
  // 2026-12-21: live_class joined the module catalog without an explicit plan
  // grant, so the absent key silently fell back to the all-true module
  // defaults and handed a Premium-recommended module to every tier. Additive
  // key writes only (free=false, premium/institution=true) — no DROP, no
  // DELETE, no row loss; each plan keeps every key it already had.
  "supabase/migrations/20261221140000_live_class_plan_module.sql",
  // 2026-12-25: additive 30-day trash + single-operation purge for
  // Examination, Paper Builder and Quiz on both dashboards. Adds deleted_*
  // columns to quizzes (already present on exams), the module_trash_items
  // ledger, restrictive hide_trashed_* SELECT policies so trashed items
  // disappear for students, indexes, and service-role-only set-based purge
  // RPCs. No existing row, column or policy is deleted or rewritten.
  "supabase/migrations/20261225060000_module_trash_and_bulk.sql",
  "supabase/migrations/20261225060001_module_trash_purge_indexes.sql",
  "supabase/migrations/20261225060002_fix_purge_view.sql",
];

check("Zero undeclared database migrations introduced", () => {
  const diff = execSync("git status --porcelain -- supabase/migrations", { encoding: "utf8" }).trim();
  const undeclared = diff
    .split("\n")
    // Porcelain is `XY<space>path`. A modified file starts `" M "` (space, M,
    // space), so a fixed `slice(3)` eats the first letter of its path; strip the
    // status field and the padding instead.
    .map((line) => line.replace(/^[\sA-Z?]{1,3}\s+/, "").trim())
    .filter(Boolean)
    .filter((file) => !APPROVED_MIGRATIONS.includes(file));
  assert.deepEqual(undeclared, [], `Undeclared DB migrations were added:\n${undeclared.join("\n")}`);
});

// 3. Zero legacy <PageTitle> across /dashboard/** and /student/**
check("Zero legacy <PageTitle> across all src/app/dashboard/** and src/app/student/** files", () => {
  const files = [...walk("src/app/dashboard"), ...walk("src/app/student")];
  const offenders = files.filter((f) => /<PageTitle\b/.test(fs.readFileSync(f, "utf8")));
  assert.deepEqual(offenders, [], `Found remaining <PageTitle> in:\n${offenders.join("\n")}`);
});

// 4. Shared sub-nav presets have 100% valid page.tsx targets
check("Every static href in InternalNav.tsx and AdminPage.tsx resolves to a real page.tsx", () => {
  const missing = [];
  for (const file of ["src/components/dashboard/InternalNav.tsx", "src/components/admin/AdminPage.tsx"]) {
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/href:\s*"(\/[^"]+)"/g)) {
      const clean = m[1].split("?")[0];
      const target = path.join("src/app", clean, "page.tsx");
      if (!fs.existsSync(target)) missing.push(`${file} -> ${m[1]} (${target})`);
    }
  }
  assert.deepEqual(missing, [], `Broken sub-nav links:\n${missing.join("\n")}`);
});

// 5. Key /dashboard/** submodule nav wiring
const DASH_SUBNAV_CHECKS = [
  ["src/app/dashboard/settings/page.tsx", "SettingsSubNav"],
  ["src/app/dashboard/settings/campuses/page.tsx", "SettingsSubNav"],
  ["src/app/dashboard/settings/configuration/page.tsx", "SettingsSubNav"],
  ["src/app/dashboard/settings/notifications/page.tsx", "SettingsSubNav"],
  ["src/app/dashboard/settings/proctoring/page.tsx", "SettingsSubNav"],
  ["src/app/dashboard/settings/reports/page.tsx", "SettingsSubNav"],
  ["src/app/dashboard/settings/templates/page.tsx", "SettingsSubNav"],
  ["src/app/dashboard/ai/page.tsx", "AiWorkspaceSubNav"],
  ["src/app/dashboard/ai/agents/page.tsx", "AiWorkspaceSubNav"],
  ["src/app/dashboard/ai/approvals/page.tsx", "AiWorkspaceSubNav"],
  ["src/app/dashboard/ai/activity/page.tsx", "AiWorkspaceSubNav"],
  ["src/app/dashboard/exams/[id]/page.tsx", "ExamDetailSubNav"],
  ["src/app/dashboard/exams/[id]/monitor/page.tsx", "ExamDetailSubNav"],
  ["src/app/dashboard/exams/[id]/proctor/page.tsx", "ExamDetailSubNav"],
  ["src/app/dashboard/exams/[id]/grades/page.tsx", "ExamDetailSubNav"],
  ["src/app/dashboard/exams/[id]/insights/page.tsx", "ExamDetailSubNav"],
  ["src/app/dashboard/exams/[id]/hints/page.tsx", "ExamDetailSubNav"],
  ["src/app/dashboard/exams/[id]/consolidation/page.tsx", "ExamDetailSubNav"],
  ["src/app/dashboard/exams/[id]/grade-adjustments/page.tsx", "ExamDetailSubNav"],
  ["src/app/dashboard/reports/exam/[id]/page.tsx", "ExamDetailSubNav"],
  ["src/app/dashboard/myp-results/page.tsx", "MypResultsSubNav"],
  ["src/app/dashboard/myp-results/settings/page.tsx", "MypResultsSubNav"],
  ["src/app/dashboard/academic/page.tsx", "AcademicSubNav"],
  ["src/app/dashboard/gradebook/page.tsx", "AcademicSubNav"],
  ["src/app/dashboard/grading/page.tsx", "AcademicSubNav"],
];

check(`All ${DASH_SUBNAV_CHECKS.length} /dashboard/** submodule routes mount their preset SubNav`, () => {
  const missing = DASH_SUBNAV_CHECKS.filter(([f, token]) => !fs.readFileSync(f, "utf8").includes(token));
  assert.deepEqual(missing, [], `Missing SubNav in: ${JSON.stringify(missing)}`);
});

// 6. All 5 flagship /admin detail pages mount AdminBreadcrumbs
const ADMIN_DETAIL_PAGES = [
  "src/app/admin/organizations/[id]/page.tsx",
  "src/app/admin/users/[id]/page.tsx",
  "src/app/admin/payments/[id]/page.tsx",
  "src/app/admin/competitions/[id]/page.tsx",
  "src/app/admin/examinations/attempts/[attemptId]/script/page.tsx",
];

check("All 5 flagship /admin detail pages render AdminBreadcrumbs", () => {
  for (const f of ADMIN_DETAIL_PAGES) {
    assert.ok(fs.readFileSync(f, "utf8").includes("AdminBreadcrumbs"), `Missing AdminBreadcrumbs in ${f}`);
  }
});

// 7. All 35 /admin submodule routes mount their horizontal Admin*SubNav
const ADMIN_SUBNAV_COUNTS = [
  ["AdminExamsSubNav", 10],
  ["AdminRbacSubNav", 5],
  ["AdminControlCenterSubNav", 6],
  ["AdminQuizzesSubNav", 4],
  ["AdminQuestionsSubNav", 6],
  ["AdminStudentsSubNav", 4],
];

check("All 35 /admin submodule pages mount their horizontal Admin*SubNav", () => {
  const adminPages = walk("src/app/admin").filter((f) => f.endsWith("/page.tsx"));
  for (const [token, expected] of ADMIN_SUBNAV_COUNTS) {
    const count = adminPages.filter((f) => fs.readFileSync(f, "utf8").includes(`<${token}`)).length;
    assert.equal(count, expected, `Expected ${expected} pages with <${token}>, found ${count}`);
  }
});

// 8. Every nested /admin/*/* page using <PageTitle> includes AdminBreadcrumbs
check("Every nested /admin/*/* <PageTitle> route mounts AdminBreadcrumbs", () => {
  const adminPages = walk("src/app/admin").filter((f) => f.endsWith("/page.tsx"));
  const missing = [];
  for (const f of adminPages) {
    const rel = f.replace("src/app/admin/", "").replace("/page.tsx", "");
    if (!rel.includes("/")) continue;
    const src = fs.readFileSync(f, "utf8");
    if (/<PageTitle\b/.test(src) && !src.includes("AdminBreadcrumbs")) {
      missing.push(rel);
    }
  }
  assert.deepEqual(missing, [], `Nested /admin routes missing AdminBreadcrumbs:\n${missing.join("\n")}`);
});

// 9. Every /admin/** <PageTitle> preserves eyebrow= attribute
check("All <PageTitle> tags in src/app/admin/** keep an eyebrow attribute", () => {
  const adminFiles = walk("src/app/admin");
  const missing = [];
  for (const f of adminFiles) {
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(/<PageTitle\b([\s\S]*?)\/>/g)) {
      if (!m[1].includes("eyebrow=")) missing.push(f);
    }
  }
  assert.deepEqual(missing, [], `PageTitle missing eyebrow in:\n${missing.join("\n")}`);
});

// 10. System-state loading.tsx and error.tsx coverage
check("Platform has >= 35 loading.tsx skeletons and >= 12 accessible error.tsx boundaries", () => {
  const allFiles = walk("src/app");
  const loadings = allFiles.filter((f) => f.endsWith("/loading.tsx"));
  const errors = allFiles.filter((f) => f.endsWith("/error.tsx"));
  assert.ok(loadings.length >= 35, `Expected >= 35 loading.tsx, found ${loadings.length}`);
  assert.ok(errors.length >= 12, `Expected >= 12 error.tsx, found ${errors.length}`);
  for (const ef of errors) {
    const src = fs.readFileSync(ef, "utf8");
    assert.ok(src.includes('"use client"'), `${ef} must be a Client Component`);
    assert.ok(src.includes("reset"), `${ef} must expose a reset() recovery action`);
  }
});

// 11. Critical domain & security contracts preserved
check("Student MYP result detail preserves learner visibility & export guards", () => {
  const src = fs.readFileSync("src/app/student/results/[attemptId]/page.tsx", "utf8");
  for (const token of [
    "DashboardPageHeader",
    "isMypLearner",
    "includeUnpublished: false",
    "<MypExportButton",
    "<CandidatePaperDownloadButton",
  ]) {
    assert.ok(src.includes(token), `Missing required contract token "${token}"`);
  }
});

check("Dashboard globals.css preserves scoped internal surface utilities", () => {
  const css = fs.readFileSync("src/app/globals.css", "utf8");
  assert.ok(css.includes(".nav-scroll-x"), "Missing .nav-scroll-x helper");
  assert.ok(css.includes(".dashboard-chrome"), "Missing .dashboard-chrome scope");
  assert.ok(css.includes(".admin-console"), "Missing .admin-console scope");
  assert.ok(css.includes("::backdrop"), "Missing modal dialog ::backdrop styling");
});

check("entitlements.ts stays React-free", () => {
  const src = fs.readFileSync("src/lib/entitlements.ts", "utf8");
  assert.ok(!/from\s+["']react["']/.test(src), "entitlements.ts must remain React-free");
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.\n`);
if (failed > 0) process.exit(1);
