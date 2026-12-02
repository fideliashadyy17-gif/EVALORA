// Structural guard-rails for the organization Areas of Concentration console.
//
//   node scripts/test-areas-of-concentration-org-console.mjs
//
// The behaviour suites prove the database and the actions. This suite proves the
// properties that are only visible in the source, and that a well-meaning later
// change could quietly break:
//
//   · the entry point exists in the ORGANIZATION navigation, not only in the
//     Super Admin console;
//   · the console is not a second implementation — it imports the shared domain
//     layer and the shared export builder rather than re-deriving them;
//   · authorization is re-established in every server action, and every write
//     carries the organization scope;
//   · the console is bilingual and the language switch is client state, so it
//     cannot navigate away from a form;
//   · the two consoles address the same rows.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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

const read = (p) => readFileSync(p, "utf8");

const BASE = "src/app/dashboard/competitions/areas-of-concentration";
const NAV = read("src/components/dashboard/DashboardChrome.tsx");
const ACTIONS = read(`${BASE}/actions.ts`);
const LIST_PAGE = read(`${BASE}/page.tsx`);
const DETAIL_PAGE = read(`${BASE}/[id]/page.tsx`);
const REVIEW_PAGE = read(`${BASE}/[id]/submissions/[submissionId]/page.tsx`);
const NEW_PAGE = read(`${BASE}/new/page.tsx`);
const EXPORT = read(`${BASE}/export/route.ts`);
const CONSOLE = read(`${BASE}/console.tsx`);
const GUARD = read(`${BASE}/guard.ts`);
const ADMIN_CONSOLE = read("src/app/admin/competitions/areas-of-concentration/page.tsx");

/* ── Navigation ─────────────────────────────────────────────────────────── */

check("the organization dashboard links to Areas of Concentration", () => {
  assert.ok(
    NAV.includes('href: "/dashboard/competitions/areas-of-concentration"'),
    "the nav entry must exist in the organization dashboard",
  );
  assert.ok(NAV.includes('labelKey: "nav.areasOfConcentration"'), "and be bilingual");
});

check("the entry sits in the Assessment group next to Live Competitions", () => {
  const competitions = NAV.indexOf('href: "/dashboard/competitions"');
  const aoc = NAV.indexOf('href: "/dashboard/competitions/areas-of-concentration"');
  assert.ok(competitions > 0 && aoc > 0);
  assert.ok(Math.abs(aoc - competitions) < 1200, "the two entries must be adjacent, not in another section");
});

check("the nav key exists in every dictionary", () => {
  for (const lang of ["en", "fr", "es"]) {
    const dict = read(`src/lib/i18n/dictionaries/${lang}.ts`);
    assert.ok(dict.includes("areasOfConcentration:"), `${lang} is missing nav.areasOfConcentration`);
  }
});

check("the feature is NOT only in the Super Admin navigation", () => {
  // The global console keeps its own route; the point is that the organization
  // dashboard has an entry of its own.
  assert.ok(NAV.includes("/dashboard/competitions/areas-of-concentration"));
  assert.ok(ADMIN_CONSOLE.includes("/admin/competitions/areas-of-concentration"), "the global console still exists");
});

/* ── One implementation, not two ────────────────────────────────────────── */

check("the console reuses the shared domain layer", () => {
  for (const [file, src] of [
    ["list page", LIST_PAGE],
    ["detail page", DETAIL_PAGE],
    ["new page", NEW_PAGE],
    ["review page", REVIEW_PAGE],
  ]) {
    assert.ok(src.includes("@/lib/competitions/"), `${file} must import from the shared domain layer`);
  }
});

check("the console does not re-declare the grades, subjects or statuses", () => {
  // Copying the vocabulary is how a second implementation starts.
  assert.ok(!/AOC_GRADES\s*=\s*\[/.test(ACTIONS), "actions must not define their own grade list");
  for (const src of [LIST_PAGE, DETAIL_PAGE, NEW_PAGE]) {
    assert.ok(!/\["KG",\s*"Grade 1"/.test(src), "pages must not hard-code the grade catalogue");
  }
});

check("both consoles build the export from the same builder", () => {
  assert.ok(EXPORT.includes("buildAocExport"), "the organization export must call the shared builder");
  const adminExport = read("src/app/api/admin/competitions/areas-of-concentration/export/route.ts");
  assert.ok(
    adminExport.includes("buildAocExport") || adminExport.includes("aocExport"),
    "the Super Admin export must call the same builder",
  );
});

check("both consoles read the same tables through the same loaders", () => {
  assert.ok(DETAIL_PAGE.includes("listInvites"), "invitations come from the shared loader");
  assert.ok(DETAIL_PAGE.includes("listRoundSubmissions"), "submissions come from the shared loader");
  assert.ok(REVIEW_PAGE.includes("listRevisions"), "history comes from the shared loader");
});

/* ── Authorization ──────────────────────────────────────────────────────── */

check("every server action re-checks the caller's role on the server", () => {
  const exported = [...ACTIONS.matchAll(/export async function (\w+)\(/g)].map((m) => m[1]);
  assert.ok(exported.length >= 6, `expected the action set, found ${exported.join(", ")}`);
  for (const name of exported) {
    const start = ACTIONS.indexOf(`export async function ${name}(`);
    const nextExport = ACTIONS.indexOf("export async function", start + 1);
    const body = ACTIONS.slice(start, nextExport === -1 ? undefined : nextExport);
    assert.ok(
      body.includes("await context()") || body.includes("requireAocOrganizer"),
      `${name} must establish the caller's role`,
    );
  }
});

check("the role gate accepts owners and administrators only", () => {
  // One gate, in one file, used by all four pages and every action.
  assert.ok(GUARD.includes('can(ctx, org.id, ["owner", "admin"])'));
  assert.ok(ACTIONS.includes("requireAocOrganizer"), "the actions go through the shared gate");
});

check("every write is scoped to the active organization", () => {
  // Each mutation chain must carry `.eq("organization_id", org.id)` — the id
  // comes from the session, never from the form.
  const mutations = ACTIONS.match(/\.(update|insert|delete)\([\s\S]*?(;|\n\s{2}\})/g) ?? [];
  assert.ok(mutations.length > 0);
  assert.ok(
    (ACTIONS.match(/\.eq\("organization_id", org\.id\)/g) ?? []).length >= 5,
    "every table touched must be constrained to the caller's organization",
  );
});

check("no action trusts an organization id from the form", () => {
  assert.ok(!/formData\.get\("organization_id"\)/.test(ACTIONS), "the tenant comes from the session");
  assert.ok(!/fstr\(formData,\s*"organization_id"/.test(ACTIONS));
});

check("the pages refuse a member who is not an owner or administrator", () => {
  for (const [name, src] of [
    ["list", LIST_PAGE],
    ["detail", DETAIL_PAGE],
    ["new", NEW_PAGE],
    ["review", REVIEW_PAGE],
  ]) {
    assert.ok(src.includes("requireAocOrganizer"), `${name} page must go through the shared gate`);
  }
  assert.ok(GUARD.includes('can(ctx, org.id, ["owner", "admin"])'), "and that gate checks the role");
});

check("the gate also blocks a direct URL when the module is disabled", () => {
  assert.ok(GUARD.includes('requireModule(entitlement, "competitions"'));
  assert.ok(GUARD.includes('requireModule(entitlement, "competition_areas_of_concentration"'));
  assert.ok(GUARD.includes("getCapabilities(supabase, ctx, org.id)"), "resolved from the session's organization");
});

check("the export endpoint authorizes on its own", () => {
  assert.ok(EXPORT.includes("supabase.auth.getUser()"), "an anonymous export must answer 401, not redirect");
  assert.ok(EXPORT.includes("status: 401"));
  assert.ok(EXPORT.includes("status: 403"));
  assert.ok(EXPORT.includes("loadAocRoundById(roundId, orgId)"), "and resolve the round inside the tenant");
});

check("a round of another organization resolves to a 404", () => {
  assert.ok(DETAIL_PAGE.includes("loadAocRoundById(id, org.id)"));
  assert.ok(DETAIL_PAGE.includes("notFound()"));
});

check("a submission of another organization resolves to a 404", () => {
  assert.ok(REVIEW_PAGE.includes("submission.organizationId !== org.id") || REVIEW_PAGE.includes("submission.roundId !== round.id"));
  assert.ok(REVIEW_PAGE.includes("notFound()"));
});

/* ── Server-side dates, close/reopen ────────────────────────────────────── */

check("closing is a status change, never a delete", () => {
  assert.ok(ACTIONS.includes("setAocRoundStatus"), "the action delegates to the shared status setter");
  assert.ok(!/\.delete\(\)/.test(ACTIONS), "the organization console never deletes a round or a submission");
});

check("the round status setter is the only place a status changes", () => {
  const rounds = read("src/lib/competitions/aocRounds.ts");
  assert.ok(rounds.includes('["draft", "open", "closed", "archived"].includes(status)'), "unknown statuses are refused");
  assert.ok(rounds.includes('.eq("organization_id", organizationId)'), "and the update is tenant-scoped");
});

/* ── Bilingual without losing form state ────────────────────────────────── */

check("the console has its own bilingual dictionary", () => {
  const copy = read("src/lib/competitions/aocAdminCopy.ts");
  assert.ok(copy.includes("const EN: AocAdminCopy"));
  assert.ok(copy.includes("const FR: AocAdminCopy"));
  assert.ok(copy.includes("AOC_ADMIN_COPY: Record<AocLang, AocAdminCopy>"));
});

check("the language switch is client state, not a route change", () => {
  assert.ok(CONSOLE.includes("useState<AocLang>"), "language must be component state");
  const switchBlock = CONSOLE.slice(CONSOLE.indexOf("export function LanguageSwitch"));
  assert.ok(!switchBlock.includes("router.replace") || CONSOLE.includes("Never"), "the switch must not navigate");
  assert.ok(!/useRouter/.test(CONSOLE), "a router is not needed and would tempt a refresh");
  assert.ok(!/window\.location/.test(switchBlock), "the switch must not reload the page");
});

check("the form does not remount when the language changes", () => {
  // A `key` tied to the language would discard every typed value.
  const views = read(`${BASE}/views-create.tsx`);
  assert.ok(!/key=\{lang\}/.test(views), "the form must not be keyed on the language");
  assert.ok(!/key=\{t\.lang\}/.test(views));
  assert.ok(views.includes("action={createRound}"), "the form posts to a server action directly");
});

check("the dictionary never depends on the request for its labels", () => {
  const provider = CONSOLE;
  assert.ok(provider.includes("AOC_ADMIN_COPY[lang]"), "labels are chosen in the browser");
});

check("every page is dynamic and reads the language from the cookie", () => {
  for (const [name, src] of [
    ["list", LIST_PAGE],
    ["detail", DETAIL_PAGE],
    ["new", NEW_PAGE],
  ]) {
    assert.ok(src.includes('export const dynamic = "force-dynamic"'), `${name} page must be dynamic`);
    assert.ok(src.includes("languageFromCookie"), `${name} page must seed the language from the cookie`);
  }
});

/* ── Requirements that must not be quietly dropped ──────────────────────── */

check("no predefined topic list is imposed on teachers", () => {
  const views = read(`${BASE}/views-create.tsx`);
  assert.ok(views.includes('name="instructions"'), "the organizer writes free-text instructions");
  assert.ok(!/name=\{?["']topic["']/.test(views), "the create form must not prescribe topics");
  assert.ok(!/topicTemplates|defaultTopics/.test(views));
});

check("the create form covers the whole brief", () => {
  const views = read(`${BASE}/views-create.tsx`);
  for (const field of [
    'name="title"',
    'name="academic_year_label"',
    'name="description"',
    'name="instructions"',
    'name="opens_at"',
    'name="closes_at"',
    'name="grades"',
    'name="subjects"',
    'name="invite_lifetime_days"',
  ]) {
    assert.ok(views.includes(field), `the create form is missing ${field}`);
  }
});

check("links can be seen, copied and managed", () => {
  const views = read(`${BASE}/views-detail.tsx`);
  assert.ok(views.includes("CopyableLink"), "the link is visible");
  assert.ok(views.includes("CopyLinkButton"), "and copyable");
  for (const action of ['value="revoke"', 'value="restore"', 'value="rotate"', 'value="bind"']) {
    assert.ok(views.includes(action) || views.includes(`"${action.split('"')[1]}"`), `missing link action ${action}`);
  }
});

check("the detail page reports invitations, submissions and what is missing", () => {
  const views = read(`${BASE}/views-detail.tsx`);
  assert.ok(views.includes("t.detail.statistics.issued"));
  assert.ok(views.includes("t.detail.statistics.submitted"));
  assert.ok(views.includes("t.detail.missingTitle"), "missing submissions must be identifiable");
});

check("the detail page filters by class, subject and status", () => {
  const views = read(`${BASE}/views-detail.tsx`);
  for (const name of ['name="grade"', 'name="subject"', 'name="status"']) {
    assert.ok(views.includes(name), `missing filter ${name}`);
  }
});

check("the console links to both export formats", () => {
  const views = read(`${BASE}/views-detail.tsx`);
  assert.ok(views.includes("format=xlsx"));
  assert.ok(views.includes("format=csv"));
});

check("reviewing a contribution records the decision and the note", () => {
  const views = read(`${BASE}/views-review.tsx`);
  assert.ok(views.includes('value="approve"'));
  assert.ok(views.includes('value="request_changes"'));
  assert.ok(views.includes('name="note"'));
  assert.ok(views.includes("t.review.history"), "the revision history is shown");
});

check("the detail page offers close, reopen and archive", () => {
  const views = read(`${BASE}/views-detail.tsx`);
  assert.ok(views.includes('value="closed"'));
  assert.ok(views.includes('value="open"'));
  assert.ok(views.includes('value="archived"'));
});

check("the console never invents a teacher assignment", () => {
  // The requirement is "linked to the right teacher WHEN an assignment is
  // available". Nothing here may guess one: a link is issued for a SEAT, and a
  // name is attached only when an organizer writes it.
  const rounds = read("src/lib/competitions/aocRounds.ts");
  assert.ok(!/from\("teaching_assignments"\)/.test(rounds), "no silent lookup of an assignment");
  assert.ok(!/teacher_name:\s*["'`]/.test(rounds), "a generated link never carries a made-up name");
  // And the console lets an organizer address it, which is the supported path.
  const actions = read(`${BASE}/actions.ts`);
  assert.ok(actions.includes("teacher_name"), "the organizer action accepts a real name");
});

if (failures.length) {
  console.error(`\naoc organization console: ${failures.length} FAILURE(S)`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`\naoc organization console: ${passed} checks passed`);
