/**
 * Regression & security audit for the remaining-role dashboard upgrades:
 * - Student & Guardian portal (/student, /student/homework, /student/results/[attemptId], loading, error)
 * - Institutional Supervision console (/supervision — school_founder / director_demo)
 * - Role-tailored staff overviews (Teacher, Supervisor, Corrector, Organizer)
 * - Upgraded legacy role sub-modules (homework, assessments, leadership, proctoring, monitoring)
 * - Multi-org workspace switcher (/workspaces)
 * - Strict preservation of Super Admin SaaS Console (/admin/*) and Owner/Admin Org Overview
 * - WCAG 2.2 AA contrast checks for all new role hero palettes
 */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
}

function read(path) {
  assert.ok(existsSync(path), `Missing required file: ${path}`);
  return readFileSync(path, "utf8");
}

function relativeLuminance(hex) {
  const clean = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(clean.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// 1. Student & Guardian portal invariants
const studentPage = read("src/app/student/page.tsx");
const studentHw = read("src/app/student/homework/page.tsx");
const studentRes = read("src/app/student/results/[attemptId]/page.tsx");
const studentLoading = read("src/app/student/loading.tsx");
const studentError = read("src/app/student/error.tsx");

check("Student hub preserves strict publication gate & zero results_validated", () => {
  const pubMatches = studentPage.match(/results_published/g) ?? [];
  assert.ok(pubMatches.length >= 2, `Expected >=2 results_published checks, found ${pubMatches.length}`);
  assert.ok(studentPage.includes("attempt.exams?.settings?.results_published"));
  assert.ok(!studentPage.includes("results_validated"), "Must never leak results_validated to students");
  assert.ok(!studentPage.includes("Assigned assessments are available"), "Must not show unauthenticated claim");
});

check("Student hub preserves strict student_id ownership & required routes", () => {
  assert.ok(studentPage.includes('.eq("student_id", student.id)'));
  assert.ok(studentPage.includes("/exam-access"));
  assert.ok(studentPage.includes("/join"));
  assert.ok(studentPage.includes("/student/homework"));
  assert.ok(studentPage.includes("/student/results/${attempt.id}"));
  assert.ok(studentPage.includes("Download My Exam (PDF)"));
  assert.ok(studentPage.includes("<main"));
});

check("Student hub supports Guardian (parent) workspace tone without leaking sibling data", () => {
  assert.ok(studentPage.includes('org.role === "parent"'));
  assert.ok(studentPage.includes("Guardian Workspace"));
  assert.ok(studentPage.includes("student-hero-guardian"));
});

check("Student progress visual is gated on >= 2 real published scores", () => {
  assert.ok(studentPage.includes("progressSeries.length >= 2"));
  assert.ok(studentPage.includes("Released average"));
});

check("Student homework & results share unified navigation & strict learner gates", () => {
  assert.ok(studentHw.includes("student-topbar"));
  assert.ok(studentHw.includes("Overdue"));
  assert.ok(studentHw.includes("Classroom average"));
  assert.ok(studentHw.includes("loadStudentAcademics"));

  assert.ok(studentRes.includes("student-topbar"));
  assert.ok(studentRes.includes("isMypLearner"));
  assert.ok(studentRes.includes("studentId: student.id"));
  assert.ok(studentRes.includes("includeUnpublished: false"));
  assert.ok(studentRes.includes('.eq("user_id", ctx.profile.id)'));
  assert.ok(studentRes.includes("Download My Exam (PDF)"));
  assert.ok(studentRes.includes("<MypExportButton"));
});

check("Student loading & error boundaries exist with accessible status/retry", () => {
  assert.ok(studentLoading.includes('role="status"'));
  assert.ok(studentError.includes('"use client"'));
  assert.ok(studentError.includes("Try again"));
});

// 2. Institutional Supervision console (/supervision) invariants
const supervisionPage = read("src/app/supervision/page.tsx");

check("Supervision console is strictly read-only (zero forms, zero mutations)", () => {
  assert.ok(!/<form\b/i.test(supervisionPage), "/supervision must never contain <form> elements");
  for (const forbidden of ["publishResults", "validateResults", "deleteExam"]) {
    assert.ok(!supervisionPage.includes(forbidden), `/supervision must not reference ${forbidden}`);
  }
  assert.ok(supervisionPage.includes('client.rpc("access_supervision_overview"'));
  assert.ok(supervisionPage.includes("Institutional overview unavailable"));
});

check("Supervision console preserves all required executive oversight domains & sticky nav", () => {
  for (const heading of [
    "Ongoing correction progress",
    "Results awaiting validation",
    "Published results",
    "Unpublished results",
    "Assessment configuration",
    "Candidate admission overview",
    "Question bank overview",
    "Paper Builder overview",
    "Proctoring overview",
    "Disabled",
    "supervision-hero",
    "supervision-nav-rail",
  ]) {
    assert.ok(supervisionPage.includes(heading), `/supervision missing expected token: ${heading}`);
  }
});

// 3. Dedicated role-tailored staff Overviews on /dashboard
const roleOverviews = read("src/components/dashboard/RoleOverviews.tsx");
const dashPage = read("src/app/dashboard/page.tsx");

check("RoleOverviews defines 4 distinct purpose-built non-admin Overviews", () => {
  for (const fn of [
    "export function TeacherDashboardOverview",
    "export function SupervisorDashboardOverview",
    "export function CorrectorDashboardOverview",
    "export function OrganizerDashboardOverview",
  ]) {
    assert.ok(roleOverviews.includes(fn), `Missing ${fn} in RoleOverviews.tsx`);
  }
  assert.ok(roleOverviews.includes('data-testid="my-subjects"'));
  assert.ok(roleOverviews.includes("My assigned classes"));
  assert.ok(roleOverviews.includes("eyebrow=\"Proctor & Supervision Console\""));
  assert.ok(roleOverviews.includes("eyebrow=\"Examiner & Marking Workbench\""));
  assert.ok(roleOverviews.includes("eyebrow=\"Events & Competitions Hub\""));
  assert.ok(roleOverviews.includes("<OrgDashboardHero"));
  assert.ok(dashPage.includes("<OrgDashboardHero"));
  assert.ok(roleOverviews.includes("perms.canHostSession"));
});

check("Dashboard page routes only teacher/supervisor/corrector/organizer to RoleOverviews & leaves owner/admin untouched", () => {
  assert.ok(
    dashPage.includes('role === "teacher" || role === "supervisor" || role === "corrector" || role === "organizer"'),
  );
  assert.ok(!dashPage.includes("createAdminClient"), "/dashboard/page.tsx must stay RLS-scoped");
  assert.ok(dashPage.includes('rpc("workspace_overview"'));
  assert.ok(dashPage.includes("degradedMetrics"));
  assert.ok(dashPage.includes("chunkIds"));
  assert.ok(dashPage.includes("School administration"));
  assert.ok(dashPage.includes("/dashboard/rbac"));
  assert.ok(dashPage.includes("/dashboard/accounts"));
  assert.ok(dashPage.includes("hasAttendance"));
  assert.ok(dashPage.includes('theme="org"'));
  assert.ok(dashPage.includes("teaching_assignments"));
  assert.ok(dashPage.includes("grading_assignments"));
  assert.ok(dashPage.includes("proctoring_incidents"));
});

// 4. Remaining upgraded legacy sub-modules
for (const modPath of [
  "src/app/dashboard/homework/page.tsx",
  "src/app/dashboard/assessments/page.tsx",
  "src/app/dashboard/leadership/page.tsx",
  "src/app/dashboard/proctoring/page.tsx",
  "src/app/dashboard/monitoring/page.tsx",
]) {
  check(`${modPath} uses DashboardPageHeader without legacy PageTitle`, () => {
    const src = read(modPath);
    assert.ok(src.includes("DashboardPageHeader"), `${modPath} missing DashboardPageHeader`);
    assert.ok(!src.includes("<PageTitle"), `${modPath} still renders legacy <PageTitle>`);
  });
}

// 5. Multi-org workspace switcher
const workspacesPage = read("src/app/workspaces/page.tsx");
check("Workspace switcher preserves <main>, secure cookie, and role descriptions", () => {
  assert.ok(workspacesPage.includes("<main"));
  assert.ok(workspacesPage.includes("MEMBER_ORG_COOKIE"));
  assert.ok(workspacesPage.includes("httpOnly: true"));
  assert.ok(workspacesPage.includes('sameSite: "lax"'));
  assert.ok(workspacesPage.includes("postAuthDestination"));
  assert.ok(workspacesPage.includes("Choose your workspace"));
});

// 6. Strict zero-touch preservation of Super Admin main landing dashboard & shell
check("Super Admin main landing dashboard & shell untouched vs origin/main", () => {
  const diff = execSync(
    "git diff --name-only origin/main -- src/app/admin/page.tsx src/app/admin/AdminShell.tsx src/app/admin/layout.tsx",
    { encoding: "utf8" },
  ).trim();
  // The admin shell may gain exactly one thing: the AI operations assistant's
  // nav entry (the mandate's separated SaaS assistant must be REACHABLE from
  // the console). The landing dashboard and the layout stay at zero diff.
  const changed = diff ? diff.split("\n").filter(Boolean) : [];
  const unexpected = changed.filter((f) => f !== "src/app/admin/AdminShell.tsx");
  assert.deepEqual(unexpected, [], `Protected Super Admin files must remain untouched, found edits:\n${unexpected.join("\n")}`);
  if (changed.includes("src/app/admin/AdminShell.tsx")) {
    const numstat = execSync("git diff --numstat origin/main -- src/app/admin/AdminShell.tsx", { encoding: "utf8" }).trim();
    const [added, removed] = numstat.split("\t").map((v) => Number.parseInt(v, 10));
    if (removed === 1 && added === 1) {
      // One deliberate fix: "Question Paper Builder" now opens /admin/paper-builder
      // instead of bouncing Super Admins back to the Global Dashboard.
      const hunk = execSync("git diff -U0 origin/main -- src/app/admin/AdminShell.tsx", { encoding: "utf8" });
      assert.ok(
        /^-\s+\{ href: "\/dashboard\/paper-builder", label: "Question Paper Builder"/m.test(hunk) &&
          /^\+\s+\{ href: "\/admin\/paper-builder", label: "Question Paper Builder"/m.test(hunk),
        "AdminShell.tsx's single allowed change is the Question Paper Builder link",
      );
    } else {
      assert.equal(removed, 0, `AdminShell.tsx must only gain lines (removed ${removed})`);
      assert.ok(added <= 4, `AdminShell.tsx gained ${added} lines; only the AI nav entry is allowed`);
      const addedText = execSync("git diff -U0 origin/main -- src/app/admin/AdminShell.tsx | grep '^+[^+]' || true", { encoding: "utf8" });
      assert.ok(addedText.includes("/admin/ai"), "AdminShell.tsx may only add the AI operations assistant nav entry");
    }
  }
});

// 7. WCAG 2.2 AA contrast audit for every role hero palette & CTA
const contrastPairs = [
  ["White text on Student Hero (#0a3b27)", "#ffffff", "#0a3b27", 4.5],
  ["White text on Guardian Hero (#0b332d)", "#ffffff", "#0b332d", 4.5],
  ["White text on Supervision Hero (#0b2d20)", "#ffffff", "#0b2d20", 4.5],
  ["Gold eyebrow (#e2c25f) on Supervision Hero (#0b2d20)", "#e2c25f", "#0b2d20", 4.5],
  ["Dark text (#062518) on Gold CTA (#e2c25f)", "#062518", "#e2c25f", 7.0],
  ["White text on Teacher Hero (#0b3a28)", "#ffffff", "#0b3a28", 4.5],
  ["White text on Supervisor Hero (#0d2f29)", "#ffffff", "#0d2f29", 4.5],
  ["White text on Corrector Hero (#10382b)", "#ffffff", "#10382b", 4.5],
  ["White text on Organizer Hero (#0d3927)", "#ffffff", "#0d3927", 4.5],
  ["Gold badge (#f2d679) on Teacher Hero (#0b3a28)", "#f2d679", "#0b3a28", 4.5],
];
for (const [label, fg, bg, minRatio] of contrastPairs) {
  check(`WCAG AA contrast: ${label}`, () => {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= minRatio, `${label}: got ${ratio.toFixed(2)}:1, expected >= ${minRatio}:1`);
  });
}

console.log(`✓ role dashboards upgrade audit — ${passed} checks passed`);
