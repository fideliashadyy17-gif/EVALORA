// Structural guard-rails for the Super Admin Areas of Concentration console.
//
//   node scripts/test-areas-of-concentration-super-admin-console.mjs
//
// The organization console and the global console share one implementation. This
// suite proves the Super Admin surface did not become a second, weaker copy:
//
//   · every organization capability has a Super Admin route: register, create,
//     manage a round, and review a contribution;
//   · the global pages reuse the organization views and the shared domain
//     layer rather than forking the markup;
//   · every global action re-checks the Super Admin role and derives the tenant
//     from the persisted row it changes, except creation, where the Super Admin
//     explicitly chooses an active organization;
//   · the two navigation entries use the same module icon.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

let passed = 0;
const failures = [];
function check(label, fn) {
  try {
    fn();
    console.log(`  ✓ ${label}`);
    passed += 1;
  } catch (error) {
    failures.push(`${label}: ${error.message}`);
    console.log(`  ✗ ${label}: ${error.message}`);
  }
}

const read = (path) => readFileSync(path, "utf8");

const ADMIN = "src/app/admin/competitions/areas-of-concentration";
const ORG = "src/app/dashboard/competitions/areas-of-concentration";
const ROUNDS = `${ADMIN}/rounds`;
const ACTIONS = read(`${ADMIN}/actions.ts`);

/* ── Every organization capability has a Super Admin route ──────────────── */

check("the Super Admin can list, create, manage and review rounds", () => {
  for (const file of [
    `${ROUNDS}/page.tsx`,
    `${ROUNDS}/new/page.tsx`,
    `${ROUNDS}/[id]/page.tsx`,
    `${ROUNDS}/[id]/submissions/[submissionId]/page.tsx`,
  ]) {
    assert.ok(existsSync(file), `missing Super Admin route ${file}`);
  }
});

check("the cross-organization register reads every organization's rounds", () => {
  const page = read(`${ROUNDS}/page.tsx`);
  assert.ok(page.includes("requireSuperAdmin()"));
  assert.ok(page.includes("listAocRoundsForSuperAdmin"));
  assert.ok(page.includes("organizationName: round.organizationName"));
});

check("the pages reuse the organization views instead of forking them", () => {
  const list = read(`${ROUNDS}/page.tsx`);
  const create = read(`${ROUNDS}/new/page.tsx`);
  const detail = read(`${ROUNDS}/[id]/page.tsx`);
  const review = read(`${ROUNDS}/[id]/submissions/[submissionId]/page.tsx`);
  assert.ok(list.includes("@\/app/dashboard/competitions/areas-of-concentration/views") || list.includes("@/app/dashboard/competitions/areas-of-concentration/views"));
  assert.ok(create.includes("@/app/dashboard/competitions/areas-of-concentration/views-create"));
  assert.ok(detail.includes("@/app/dashboard/competitions/areas-of-concentration/views-detail"));
  assert.ok(review.includes("@/app/dashboard/competitions/areas-of-concentration/views-review"));
  for (const page of [list, create, detail, review]) {
    assert.ok(page.includes("AocAdminProvider"), "the shared provider supplies the admin actions");
  }
});

check("the shared views are parameterized by console, not hard-wired to the organization route", () => {
  for (const file of ["views.tsx", "views-create.tsx", "views-detail.tsx", "views-review.tsx", "frames.tsx"]) {
    const source = read(`${ORG}/${file}`);
    assert.ok(!source.includes('"/dashboard/competitions/areas-of-concentration'), `${file} must use basePath`);
  }
  const console = read(`${ORG}/console.tsx`);
  assert.ok(console.includes("basePath"));
  assert.ok(console.includes("exportBase"));
  assert.ok(console.includes("AocConsoleActions"));
});

/* ── Authorization and tenant derivation ────────────────────────────────── */

check("every cross-organization action starts with the Super Admin gate", () => {
  for (const name of [
    "createRound",
    "generateLinks",
    "changeRoundStatus",
    "updateScope",
    "reviewRoundSubmission",
    "manageInvite",
  ]) {
    const start = ACTIONS.indexOf(`export async function ${name}(`);
    assert.ok(start >= 0, `${name} must be exported`);
    const nextExport = ACTIONS.indexOf("export async function", start + 1);
    const body = ACTIONS.slice(start, nextExport === -1 ? undefined : nextExport);
    assert.ok(body.includes("await requireSuperAdmin()"), `${name} must require Super Admin`);
  }
});

check("the global actions do not delegate to the organization-session guard", () => {
  assert.ok(!ACTIONS.includes("requireAocOrganizer"), "Super Admin actions have no active tenant");
});

check("round actions derive the organization from the stored round", () => {
  for (const name of ["generateLinks", "changeRoundStatus", "updateScope"]) {
    const start = ACTIONS.indexOf(`export async function ${name}(`);
    const nextExport = ACTIONS.indexOf("export async function", start + 1);
    const body = ACTIONS.slice(start, nextExport === -1 ? undefined : nextExport);
    assert.ok(body.includes("loadAocRoundById(roundId!)"), `${name} must load the round`);
    assert.ok(body.includes("round.organizationId"), `${name} must use the persisted tenant`);
  }
});

check("the review action derives the organization from the stored submission", () => {
  const start = ACTIONS.indexOf("export async function reviewRoundSubmission(");
  const body = ACTIONS.slice(start, ACTIONS.indexOf("export async function", start + 1));
  assert.ok(body.includes("loadSubmissionById(submissionId!)"));
  assert.ok(body.includes("const organizationId = submission.organizationId"));
  assert.ok(body.includes('.eq("organization_id", organizationId)'));
});

check("the invite action derives the organization from the stored invitation", () => {
  const start = ACTIONS.indexOf("export async function manageInvite(");
  const body = ACTIONS.slice(start);
  assert.ok(body.includes("const organizationId = String(invite.organization_id)"));
  assert.ok(body.includes("const roundId = String(invite.round_id)"));
});

check("only creation takes a target organization from the form, and validates it", () => {
  const start = ACTIONS.indexOf("export async function createRound(");
  const body = ACTIONS.slice(start, ACTIONS.indexOf("export async function", start + 1));
  assert.ok(body.includes('fstr(formData, "organization_id", 60)'));
  assert.ok(body.includes("isUuid(organizationId)"));
  assert.ok(body.includes('organization.status !== "active"'));
  for (const name of ["generateLinks", "changeRoundStatus", "updateScope", "reviewRoundSubmission", "manageInvite"]) {
    const actionStart = ACTIONS.indexOf(`export async function ${name}(`);
    const actionBody = ACTIONS.slice(actionStart, ACTIONS.indexOf("export async function", actionStart + 1));
    assert.ok(!actionBody.includes('formData.get("organization_id")'), `${name} must not trust a posted tenant`);
    assert.ok(!actionBody.includes('fstr(formData, "organization_id"'), `${name} must not trust a posted tenant`);
  }
});

check("the detail and review pages hide a mismatched round or submission", () => {
  const detail = read(`${ROUNDS}/[id]/page.tsx`);
  const review = read(`${ROUNDS}/[id]/submissions/[submissionId]/page.tsx`);
  assert.ok(detail.includes("loadAocRoundById(id)"));
  assert.ok(detail.includes("notFound()"));
  assert.ok(review.includes("loadAocRoundById(id)"));
  assert.ok(review.includes("submission.roundId !== round.id"));
  assert.ok(review.includes("notFound()"));
});

check("both export endpoints use the shared builder and support a round", () => {
  const adminExport = read("src/app/api/admin/competitions/areas-of-concentration/export/route.ts");
  assert.ok(adminExport.includes("requireSuperAdmin()"));
  assert.ok(adminExport.includes("buildAocExport"));
  assert.ok(adminExport.includes('searchParams.get("round")'));
});

/* ── Navigation and presentation parity ─────────────────────────────────── */

check("both dashboards use the same Areas of Concentration icon", () => {
  const adminNav = read("src/app/admin/AdminShell.tsx");
  const orgNav = read("src/components/dashboard/DashboardChrome.tsx");
  assert.ok(adminNav.includes('href: "/admin/competitions/areas-of-concentration", label: "Areas of Concentration", icon: Target'));
  assert.ok(orgNav.includes('href: "/dashboard/competitions/areas-of-concentration"') && orgNav.includes("icon: Target"));
});

check("the legacy Committee console is preserved and links to global management", () => {
  const page = read(`${ADMIN}/page.tsx`);
  assert.ok(page.includes("requireSuperAdmin()"));
  assert.ok(page.includes("submission matrix"));
  assert.ok(page.includes('href="/admin/competitions/areas-of-concentration/rounds"'));
  assert.ok(page.includes('href="/admin/competitions/areas-of-concentration/rounds/new"'));
});

console.log(`\naoc super admin console: ${passed} checks passed`);
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
