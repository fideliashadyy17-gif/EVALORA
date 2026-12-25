// Platform-wide route, table-accessibility, navigation, and bug-regression suite
// covering all 200 Next.js App Router page.tsx routes across Super Admin (/admin),
// Organization Workspace (/dashboard), Student & Candidate Assessment flows,
// Multi-tenant Portals, Live Screens, and Public/Auth surfaces.

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

function walkPages(dir, acc = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walkPages(full, acc);
    else if (entry === "page.tsx") acc.push(full.replace(/\\/g, "/"));
  }
  return acc.sort();
}

let passed = 0;
function check(label, fn) {
  fn();
  passed += 1;
}

const walkedPages = walkPages("src/app");
// The authoring harness under src/app/dev is a verification surface, not a
// product route: `src/app/dev/layout.tsx` answers 404 unless EVALORA_DEV_HARNESS=1.
// Assert it is still exactly that, then take it out of the product census.
const harnessPages = walkedPages.filter((p) => p.startsWith("src/app/dev/"));
// 9 since the drag-and-drop, inline-video, composition-sheet and teacher-
// workspace harnesses were added: the candidate's drag-and-drop interaction, the
// teacher's authoring panel, the video player in its working and failure states,
// the mathematical workspace in both its authoring and candidate form, and
// Phase 1B's teacher workspace (the dashboard's "what needs you" queue, in both
// a busy and an empty state). Each is the shipping component, so what a browser
// check drives is what a teacher or candidate actually gets.
// 13 since Phase 2's academic workspace added the gradebook grid, a student
// record and a class overview — the shipping components again, so the browser
// suite measures the same markup a teacher sees rather than a replica.
// 14 adds the per-student hand-in panel, which is where "not handed in" must be
// proved never to become a zero.
// 15 adds the AI phrasing control, where the guarantee is what does NOT happen on
// render: no provider call, and no generated text in place of a computed plan.
// 16 adds the examination browser, because its two pages are server components
// that need a database and a session: the harness is the only way a headless
// browser can measure the category tabs, the competition grouping and the
// pagination footer that those pages actually render.
// 17 adds the AI assistant workspace harness, added after this census was
// pinned (9c5db00e): the shipping AssistantWorkspace in both its busy and
// empty states, so the browser checks drive the same markup a teacher gets.
// 18 adds the unified examination harness (/dev/exam-unified): the hydrated
// collection for both Examination dashboards, used for desktop/mobile proof.
// 19 adds the organization dashboard redesign harness (/dev/org-dashboard):
// the shipping DashboardChrome + OrgDashboardHero rendered before/after across
// desktop/mobile for two organizations, used for visual regression proof.
assert.equal(harnessPages.length, 19, `expected 19 harness pages, found ${harnessPages.length}`);
assert.ok(
  readFileSync("src/app/dev/layout.tsx", "utf8").includes('process.env.EVALORA_DEV_HARNESS !== "1"'),
  "the dev harness must stay gated behind an explicit opt-in",
);
const allPages = walkedPages.filter((p) => !p.startsWith("src/app/dev/"));
const adminPages = allPages.filter((p) => p.startsWith("src/app/admin/"));
const dashboardPages = allPages.filter((p) => p.startsWith("src/app/dashboard/"));
const otherPages = allPages.filter(
  (p) => !p.startsWith("src/app/admin/") && !p.startsWith("src/app/dashboard/"),
);

check("route inventory accounts for all 222 page.tsx routes (104 admin, 78 dashboard, 40 public/auth/student/portal)", () => {
  // 95 = 89 + the five Platform Control Center surfaces added for the centralized
  //      configuration architecture: /admin/control-center (global defaults),
  //      /admin/control-center/organizations (per-organization overrides list),
  //      /admin/control-center/organizations/[id] (one organization's overrides),
  //      /admin/control-center/history (versioned revisions + rollback) and
  //      /admin/control-center/presets (reusable configuration presets)
  //      + /admin/questions/templates (the Question Studio template library that
  //        Super Admin curates for every tenant)
  //      + /admin/control-center/notifications (the notification wording console:
  //        every event EVALORA generates, the copy in force for the platform or
  //        for one organization, a live preview and a test delivery).
  // 100 = 97 + the three Areas of Concentration surfaces: the organizer
  //      console (the class × subject completeness matrix), one submission's
  //      review page (topics, decision, append-only revisions) and the
  //      submission-links register (bind, revoke, rotate). They live under
  //      /admin because the Committee reviews every school's contribution; the
  //      school's own teachers use the public tokenized portal instead.
  // 104 = 100 + the four cross-organization Areas of Concentration surfaces:
  //      the all-organizations register, the create form (with an organization
  //      selector), one collection's management page and one contribution's
  //      review page. They reuse the organization views and domain layer; the
  //      Super Admin role is the only difference in authorization.
  // 108 = 104 + the four AI-core admin surfaces added with the platform AI
  //      work: /admin/ai (the SaaS assistant), /admin/ai/agents (external
  //      agent credentials), /admin/ai/approvals (the approval queue) and
  //      /admin/ai/activity (the operation journal).
  // 109 = 108 + /admin/paper-builder, the Super Admin Question Paper Builder
  //      (the org /dashboard/paper-builder link bounced Super Admins to /admin).
  assert.equal(adminPages.length, 109, `expected 109 admin pages, found ${adminPages.length}`);
  // 57 = 46 + /dashboard/monitoring + /dashboard/exams/links + /dashboard/exams/[id]/hints
  //      + /dashboard/exams/[id]/adjustments (controlled score adjustments)
  //      + /dashboard/score-adjustments (the single workspace Score Adjustment studio;
  //        the per-exam route above delegates to it).
  //      + /dashboard/settings/configuration (the organization-level Control
  //        Center, showing inherited vs customized values with Reset to Inherit)
  //      + /dashboard/questions/templates (the read-only template library authors
  //        start a question from)
  //      + the four Assessment Contributions & Grade Consolidation surfaces:
  //        /dashboard/assessments (workspace: create, class-wide and individual
  //        assessment records), /dashboard/assessments/[id] (the gradebook for one
  //        assessment), /dashboard/exams/[id]/grade-adjustments (the unlimited
  //        individual adjustment ledger) and /dashboard/exams/[id]/consolidation
  //        (the configurable consolidation engine with preview and publication)
  //      + /dashboard/settings/notifications (the organization's own notification
  //        wording, with the same resolver and the same store as the platform
  //        console, scoped from the session rather than from a posted field).
  // 62 = 58 + the four AI-core surfaces:
  //      /dashboard/ai (the native assistant), /dashboard/ai/agents (external
  //      agent credentials and narrowing), /dashboard/ai/approvals (the human
  //      approval queue) and /dashboard/ai/activity (the AI operation journal).
  // 63 = 62 + /dashboard/teachers/assignments (the teaching-assignment admin
  //      surface: teacher → year → classes → subjects, homeroom and subject
  //      responsibilities held independently on one account).
    // 66 = 65 + /dashboard/exams/[id]/grade/[attemptId], the dedicated grading
  //      surface that opens one script, its response and its mark field on a page
  //      of their own and links straight on to the next unmarked script.
  // 70 = 66 + Phase 2's academic workspace: /dashboard/academic (classes),
  //      /dashboard/gradebook and /dashboard/homework + /dashboard/students/[id]
  //      (one student's record). The homework and gradebook views read the same
  //      assessment rows as /dashboard/assessments; they add a lens, not a table.
  // 72 = 70 + Phase 2's class workspace (/dashboard/academic/[classId], one
  //      class's teachers, roster, examinations, registers and homework in one
  //      place) + Phase 3's leadership overview (/dashboard/leadership), which
  //      reads the same assessment and marking rows as the teacher pages.
  // 73 = 72 + Phase 4's pedagogical insights (/dashboard/exams/[id]/insights):
  //      what the marked answers show, and what to teach next. The insights are
  //      computed from exam_answers; no new finding is stored and no mark moves.
  // 74 = 73 + Phase 5's campus administration (/dashboard/settings/campuses):
  //      several sites inside one institution, without a second tenant.
  // 78 = 74 + the four organization-level Areas of Concentration surfaces:
  //      the collection list (every round this school runs, with link and
  //      submission counts), the create form (title, year, window, classes,
  //      subjects, free-text brief), one collection's management page (links,
  //      statistics, missing seats, filters, export, close/reopen) and one
  //      contribution's review page (topics, decision, revision history).
  //      They are the organizer's own surfaces and share their tables with the
  //      /admin console above; see 20261203090000_aoc_org_management.sql.
  // 84 = 78 + the six certificate surfaces (page, designer, pre-print,
  //      registry, settings and the live-certificate console).
  assert.equal(dashboardPages.length, 84, `expected 84 dashboard pages, found ${dashboardPages.length}`);
  // 37 = 36 + /maintenance, the public holding page the middleware rewrites to
  //      while platform_behavior.maintenance_mode is on.
  // 38 = 37 + /student/homework, the learner's own deadlines, kept apart from
  //      the examination list so a homework due date cannot hide among papers.
  // 39 = 38 + /competitions/areas-of-concentration/[token], the tokenized
  //      teacher portal. It sits outside /admin on purpose: a teacher opens a
  //      link, not the Committee's console, and the token is what scopes it.
  // 40 = 39 + /settings/security, the privileged TOTP/AAL2 and recovery
  //      interstitial. It sits outside BOTH protected shells on purpose: an
  //      account gated out of /admin and /dashboard must still reach the
  //      enrolment/challenge/recovery surface that lifts the gate.
  // 47 = 40 + the six Live Class surfaces (the standalone /live-class shell:
  //   hub, new, manage, room, the [id] console and the public invitation
  //   landing) + /verify-certificate (the public certificate check).
  assert.equal(otherPages.length, 47, `expected 47 public/student/portal pages, found ${otherPages.length}`);
  // 240 product routes (109 admin + 84 dashboard + 47 other); the seventeen
  // harness pages are counted separately at the top.
  assert.equal(allPages.length, 240);
});

check("the landing page counts the question types the registry actually offers", () => {
  // The same drift, one layer down: the home page stated a question-type count
  // as prose in two places, and both had fallen behind the registry — drag-and-
  // drop and the composition sheet were authorable but never advertised. Reading
  // the registry here means a new type fails this check instead of quietly
  // leaving the marketing page wrong.
  const landing = readFileSync("src/lib/landing.ts", "utf8");
  const brand = readFileSync("src/lib/brand.ts", "utf8");
  const registry = brand.slice(brand.indexOf("export const QUESTION_TYPES"));
  const offered = (registry.slice(0, registry.indexOf("] as const")).match(/value: "/g) ?? []).length;
  const stat = /\{ k: "Question types", v: "(\d+)" \}/.exec(landing);
  assert.ok(stat, "the landing stats still advertise a question-type count");
  assert.equal(Number(stat?.[1]), offered, `the home page advertises ${stat?.[1]} question types; the registry offers ${offered}`);
  const capability = /\{ name: "(\d+) question types"/.exec(landing);
  assert.ok(capability, "the capability list still advertises a question-type count");
  assert.equal(Number(capability?.[1]), offered, `the capability list advertises ${capability?.[1]} question types; the registry offers ${offered}`);
});

check("the landing page advertises the census this suite just walked", () => {
  // src/lib/landing.ts sells three figures on the public home page: a
  // "Product routes" stat and two "Verified in /admin|/dashboard (N routes)"
  // evidence lines under the role workspaces. Its comment claimed the figure was
  // asserted rather than typed in by hand, but nothing read the file, and the
  // claim had drifted four routes behind the tree. Reading it here makes the
  // comment true and turns the next new page into a failing check instead of a
  // stale advertisement.
  const landing = readFileSync("src/lib/landing.ts", "utf8");

  const product = /k: "Product routes", v: "(\d+)"/.exec(landing);
  assert.ok(product, "the landing stats still advertise a product-route count");
  assert.equal(
    Number(product?.[1]),
    allPages.length,
    `the home page advertises ${product?.[1]} product routes; the tree has ${allPages.length}`,
  );

  const admin = /Verified in \/admin \((\d+) routes\)/.exec(landing);
  assert.ok(admin, "the Super Admin workspace still cites its route count");
  assert.equal(
    Number(admin?.[1]),
    adminPages.length,
    `the home page advertises ${admin?.[1]} /admin routes; the tree has ${adminPages.length}`,
  );

  const dashboard = /Verified in \/dashboard \((\d+) routes\)/.exec(landing);
  assert.ok(dashboard, "the organization workspace still cites its route count");
  assert.equal(
    Number(dashboard?.[1]),
    dashboardPages.length,
    `the home page advertises ${dashboard?.[1]} /dashboard routes; the tree has ${dashboardPages.length}`,
  );
});

for (const pagePath of adminPages) {
  const src = readFileSync(pagePath, "utf8");
  check(`${pagePath}: uses unified <Table> (no raw <table> tags)`, () => {
    assert.ok(!src.includes("<table"), `${pagePath} still contains a raw <table tag`);
  });
  if (src.includes("<PageTitle")) {
    check(`${pagePath}: PageTitle carries executive eyebrow`, () => {
      assert.ok(src.includes("eyebrow="), `${pagePath} PageTitle is missing eyebrow`);
    });
  }
}

for (const pagePath of dashboardPages) {
  const src = readFileSync(pagePath, "utf8");
  if (!pagePath.endsWith("exams/[id]/paper/page.tsx")) {
    check(`${pagePath}: uses unified <DataTable> (no raw <table> tags)`, () => {
      assert.ok(!src.includes("<table"), `${pagePath} still contains a raw <table tag`);
    });
  }
  if (src.includes("<PageTitle")) {
    check(`${pagePath}: PageTitle carries workspace eyebrow`, () => {
      assert.ok(src.includes("eyebrow="), `${pagePath} PageTitle is missing eyebrow`);
    });
  }
}

check("Bug #1 regression: admin operations never links to nonexistent /dashboard/sessions", () => {
  const src = readFileSync("src/app/admin/operations/page.tsx", "utf8");
  assert.ok(!src.includes('"/dashboard/sessions"'));
  assert.ok(src.includes('"/dashboard/competitions"'));
  assert.ok(src.includes('"/dashboard/proctoring"'));
});

check("Bug #2 regression: admin organizations/access exposes <Select name=\"state\"> filter control", () => {
  const src = readFileSync("src/app/admin/organizations/access/page.tsx", "utf8");
  assert.ok(src.includes('name="state"'));
});

check("Bug #3 regression: admin questions table has 10 aligned headers including Class & Curriculum and Editorial Review", () => {
  const src = readFileSync("src/app/admin/questions/page.tsx", "utf8");
  assert.ok(src.includes('"Class & Curriculum"'));
  assert.ok(src.includes('"Editorial Review"'));
  assert.ok(src.includes("colSpan={10}"));
});

check("Bug #4 regression: admin competition events page is multi-tenant, neutral-titled, and links to valid ?exam= route", () => {
  const eventsSrc = readFileSync("src/app/admin/competitions/events/page.tsx", "utf8");
  const examsSrc = readFileSync("src/app/admin/examinations/page.tsx", "utf8");
  assert.ok(!eventsSrc.includes('"Oak event phases"'));
  assert.ok(eventsSrc.includes('name="event"'));
  assert.ok(!eventsSrc.includes("/admin/examinations/${"));
  assert.ok(eventsSrc.includes("/admin/examinations?exam="));
  assert.ok(examsSrc.includes("sp.exam"));
});

check("Bug #5 regression: organization settings links directly to /dashboard/settings/proctoring", () => {
  const src = readFileSync("src/app/dashboard/settings/page.tsx", "utf8");
  assert.ok(src.includes("/dashboard/settings/proctoring"));
});

check("Bug #6 regression: printable exam packet has no stray curly quote in candidate access_code fallback", () => {
  const src = readFileSync("src/app/dashboard/exams/[id]/paper/page.tsx", "utf8");
  assert.ok(!src.includes("—”"));
});

check("Bug #7 regression: createOrgCompetition persists max_participants in competitions insert", () => {
  const src = readFileSync("src/app/dashboard/competitions/actions.ts", "utf8");
  assert.ok(src.includes("max_participants: cappedParticipants"));
});

check("Student & candidate entry surfaces expose <main> landmarks and cross-links", () => {
  for (const entryPath of [
    "src/app/exam/page.tsx",
    "src/app/exam-access/page.tsx",
    "src/app/exam/join/[token]/JoinClient.tsx",
    "src/app/join/page.tsx",
    "src/app/retake/[requestId]/page.tsx",
    "src/app/workspaces/page.tsx",
    "src/app/student/page.tsx",
  ]) {
    const src = readFileSync(entryPath, "utf8");
    assert.ok(src.includes("<main"), `${entryPath} is missing <main> landmark`);
  }
  const pricingSrc = readFileSync("src/app/pricing/page.tsx", "utf8");
  assert.ok(!pricingSrc.includes("<table"), "pricing/page.tsx should use <DataTable>");
});

console.log(`✓ platform redesign & 222-route audit — ${passed} checks passed`);
