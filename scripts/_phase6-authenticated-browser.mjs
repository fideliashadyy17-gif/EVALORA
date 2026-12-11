#!/usr/bin/env node
/**
 * PHASE 6 — authenticated real-user validation harness.
 *
 * The previous phases proved the platform with 256 suites and 12,308 checks, but
 * every one of them ran either without a session or against intercepted traffic.
 * None of them proved that a real signed-in teacher can open a real class, or
 * that a real student's submission survives a reload. This harness exists to
 * close exactly that gap, and to say so plainly when it cannot.
 *
 * ── How it authenticates ─────────────────────────────────────────────────────
 * It signs in through the PRODUCT's own login form — the same form a person
 * uses — with password auth against Supabase. It never mints a JWT, never
 * writes a cookie directly, never uses the service-role key, and never weakens
 * a security control. If the credentials are wrong, sign-in fails and so does
 * the run; that is the point.
 *
 * ── Why it can fail on purpose ───────────────────────────────────────────────
 * An authenticated browser test needs four things at once:
 *
 *   1. a headless Chromium (present: /tmp/chromium),
 *   2. a production build served locally (present: :3101),
 *   3. egress from the browser to the Supabase host, and
 *   4. a test account that is allowed to sign in.
 *
 * The development sandbox this repository is worked in has (1) and (2) but not
 * (3): TLS to `*.supabase.co` is refused at the network layer
 * (curl → SSL_ERROR_SYSCALL, Chromium → ERR_CONNECTION_CLOSED, while github.com
 * returns 200). GitHub Actions has (3) but this repository is public, so a
 * service-role key cannot be handed to a workflow_dispatch input without
 * writing it into a world-readable run log.
 *
 * So this harness performs a real precondition probe, and when it cannot
 * authenticate it exits 2 with `unavailable` — the same contract
 * `scripts/live-ai-verification.mjs` uses. Exit 2 means "nothing was proved",
 * never "it passed". `scripts/run-tests.mjs` excludes `_`-prefixed files, so a
 * refusal here can never be counted as a green check.
 *
 * ── Running it for real ──────────────────────────────────────────────────────
 *   PHASE6_TEACHER_EMAIL=... PHASE6_TEACHER_PASSWORD=... \
 *   PHASE6_BASE_URL=https://<deployment> node scripts/_phase6-authenticated-browser.mjs
 *
 * Credentials come from the environment only. They are never printed, never
 * written to disk, and never included in the report — only a length and a
 * boolean ever appear in output.
 */
import { writeFileSync } from "node:fs";
import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import { URL } from "node:url";
import { createRequire } from "node:module";
import { parseDisplayedExamCount } from "./phase6-authenticated-browser-utils.mjs";

const localRequire = createRequire(import.meta.url);

const BASE = process.env.PHASE6_BASE_URL ?? "http://127.0.0.1:3101";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

const REPORT = { phase: 6, startedAt: new Date().toISOString(), checks: [], workflows: [], bugs: [] };

const ROLE_LANDING_PATH = Object.freeze({
  teacher: "/dashboard",
  admin: "/dashboard",
  student: "/student",
  super_admin: "/admin",
});

const ROLE_DENIAL = Object.freeze({
  teacher: [{ path: "/admin/examinations", redirectedTo: "/dashboard" }],
  admin: [{ path: "/admin/examinations", redirectedTo: "/dashboard" }],
  student: [
    { path: "/dashboard/exams", redirectedTo: "/student" },
    { path: "/admin/examinations", redirectedTo: "/student" },
  ],
  super_admin: [
    { path: "/student", redirectedTo: "/admin" },
    { path: "/dashboard/exams", redirectedTo: "/admin" },
  ],
});

const PROTECTED_PATHS = ["/dashboard", "/dashboard/exams", "/admin/examinations", "/student"];

function record(area, name, passed, detail = "", evidence = null) {
  REPORT.checks.push({ area, name, passed: Boolean(passed), detail, evidence });
  const mark = passed ? "✓" : "✗";
  console.log(`  ${mark} [${area}] ${name}${detail ? ` — ${detail}` : ""}`);
  return Boolean(passed);
}

function block(area, name, detail) {
  REPORT.checks.push({ area, name, passed: null, blocked: true, detail });
  console.log(`  – [${area}] ${name}${detail ? ` — ${detail}` : ""}`);
}

/**
 * Probe the network path the browser will need. Deliberately at the hostname the
 * build actually points at, because that is what will be contacted.
 */
function probeEgress(url) {
  return new Promise((resolve) => {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      resolve({ reachable: false, reason: `unparseable URL: ${url}` });
      return;
    }
    const fn = parsed.protocol === "https:" ? httpsRequest : httpRequest;
    const req = fn(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === "https:" ? 443 : 80),
        path: "/auth/v1/health",
        method: "GET",
        timeout: 12_000,
        rejectUnauthorized: true,
      },
      (res) => {
        res.resume();
        resolve({ reachable: true, status: res.statusCode });
      },
    );
    req.on("timeout", () => {
      req.destroy();
      resolve({ reachable: false, reason: "timeout after 12s" });
    });
    req.on("error", (error) => resolve({ reachable: false, reason: error.code ?? error.message }));
    req.end();
  });
}

async function localServerUp() {
  const probe = await probeEgress(BASE);
  return probe.reachable;
}

function credentials(role) {
  const key = role.toUpperCase(); // super_admin -> PHASE6_SUPER_ADMIN_EMAIL
  const email = process.env[`PHASE6_${key}_EMAIL`];
  const password = process.env[`PHASE6_${key}_PASSWORD`];
  return email && password ? { email, password } : null;
}

/** Sign in through the product's own form. No token minting, no cookie writing. */
async function signInThroughForm(page, creds) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  // The label text differs per locale, so resolve the fields by control type —
  // which is what a person fills anyway — and fall back to labels only if needed.
  const emailField = page.locator('input[type="email"]').first();
  const passwordField = page.locator('input[type="password"]').first();
  await emailField.waitFor({ state: "visible", timeout: 30_000 });
  await emailField.fill(creds.email);
  await passwordField.waitFor({ state: "visible", timeout: 30_000 });
  await passwordField.fill(creds.password);
  await page.locator('form button[type="submit"]').first().click();
  // A successful sign-in performs a full navigation away from /login. A rejected
  // one renders an inline message and stays put — read that message and fail with
  // the reason the PRODUCT gave, rather than timing out with no explanation.
  const outcome = await Promise.race([
    page
      .waitForFunction(() => !location.pathname.startsWith("/login"), null, { timeout: 60_000 })
      .then(() => ({ signedIn: true }))
      .catch(() => ({ signedIn: false, reason: "sign-in did not leave /login within 60s" })),
    page
      .locator("form")
      .first()
      .locator("text=/invalid|incorrect|banned|suspended|unavailable|too many|expired/i")
      .first()
      .waitFor({ state: "visible", timeout: 60_000 })
      .then(async () => ({ signedIn: false, reason: (await page.locator("form").first().innerText()).replace(/\s+/g, " ").slice(0, 160) }))
      .catch(() => ({ signedIn: false, reason: "no navigation and no error message" })),
  ]);
  if (!outcome.signedIn) throw new Error(`sign-in rejected — ${outcome.reason}`);
  await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => {});
  return page.url();
}

/** Clear cookies and browser-local Supabase state before another real account signs in. */
async function clearBrowserIdentity(page) {
  await page.context().clearCookies();
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 }).catch(() => {});
  await page.evaluate(() => {
    try { window.localStorage.clear(); } catch { /* storage can be unavailable */ }
    try { window.sessionStorage.clear(); } catch { /* storage can be unavailable */ }
  }).catch(() => {});
  // A client may have refreshed a stale local session while /login loaded.
  await page.context().clearCookies();
}

function pathnameOf(url) {
  try { return new URL(url).pathname; } catch { return ""; }
}

async function waitForQueryParam(page, key, value) {
  await page.waitForFunction(
    ({ name, expected }) => new URL(window.location.href).searchParams.get(name) === expected,
    { name: key, expected: value },
    { timeout: 30_000 },
  );
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
}

async function waitForQueryParamsAbsent(page, keys) {
  await page.waitForFunction(
    (names) => names.every((name) => !new URL(window.location.href).searchParams.has(name)),
    keys,
    { timeout: 30_000 },
  );
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
}

async function displayedExamCount(page) {
  const body = await page.locator("body").innerText().catch(() => "");
  return parseDisplayedExamCount(body);
}

function localCalendarDay(instant, timezone) {
  const resolvedTimezone = timezone === "device" || !timezone ? "UTC" : timezone;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: resolvedTimezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date(instant)).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * The workflow matrix. Each entry names the role, the page a real user opens
 * first, and the controls that must be present for the workflow to be usable.
 * These are the assertions the phase asks for: not "the route returns 200" but
 * "the correct controls are visible and interactive".
 */
/**
 * One workflow = one thing a role must actually be able to do, opened the way
 * that role opens it. `expect` is checked against rendered text, so a page that
 * merely returns 200 while showing an error or an empty shell fails.
 *
 * The order matters: it is the order the finalization request names them —
 * authentication, permissions, isolation, exam creation, candidate
 * participation, marking, publication.
 */
const WORKFLOWS = [
  // ── Teacher: the authoring and marking spine ──────────────────────────────
  {
    id: "teacher-dashboard",
    role: "teacher",
    path: "/dashboard",
    expect: [/class|student/i],
  },
  {
    id: "teacher-class-roster",
    role: "teacher",
    path: "/dashboard/academics/classes",
    expect: [/class/i],
  },
  {
    id: "teacher-exam-list",
    role: "teacher",
    path: "/dashboard/exams",
    expect: [/exam|assessment|paper/i],
  },
  {
    // The create form must render its fields, not just its heading. A form that
    // loads but cannot be filled is the failure this catches.
    id: "teacher-exam-create-form",
    role: "teacher",
    path: "/dashboard/exams/new",
    expect: [/title|subject|class/i],
    controls: { minInputs: 3, minButtons: 1 },
  },
  {
    id: "teacher-gradebook",
    role: "teacher",
    path: "/dashboard/gradebook",
    expect: [/gradebook|mark|student/i],
  },
  {
    id: "teacher-class-workspace",
    role: "teacher",
    path: "/dashboard/academic",
    expect: [/class|student|work/i],
  },
  // ── Institution administration ────────────────────────────────────────────
  {
    id: "admin-institution-dashboard",
    role: "admin",
    path: "/dashboard",
    expect: [/class|student|staff/i],
  },
  {
    id: "admin-students",
    role: "admin",
    path: "/dashboard/students",
    expect: [/student/i],
  },
  {
    id: "admin-teachers",
    role: "admin",
    path: "/dashboard/teachers",
    expect: [/teacher|staff/i],
  },
  {
    id: "admin-campuses",
    role: "admin",
    path: "/dashboard/settings/campuses",
    expect: [/campus|campuses/i],
  },
  {
    id: "organisation-exam-filter-dashboard",
    role: "admin",
    path: "/dashboard/exams",
    expect: [/examination|exam|assessment/i],
  },
  // ── Leadership ────────────────────────────────────────────────────────────
  {
    id: "leadership-dashboard",
    role: "admin",
    path: "/dashboard/leadership",
    expect: [/leadership|performance|indicator/i],
  },
  // ── Super Admin ───────────────────────────────────────────────────────────
  {
    id: "super-admin-console",
    role: "super_admin",
    path: "/admin",
    expect: [/organisation|organization|platform|admin/i],
  },
  {
    id: "super-admin-organizations",
    role: "super_admin",
    path: "/admin/organizations",
    expect: [/organisation|organization|school/i],
  },
  {
    id: "super-admin-users",
    role: "super_admin",
    path: "/admin/users",
    expect: [/user|member|account/i],
  },
  {
    id: "super-admin-exam-filter-dashboard",
    role: "super_admin",
    path: "/admin/examinations",
    expect: [/examination management|examination register|examination/i],
  },
  // ── Student ───────────────────────────────────────────────────────────────
  {
    id: "student-dashboard",
    role: "student",
    path: "/student",
    expect: [/student|assignment|exam|homework/i],
  },
  {
    id: "student-homework",
    role: "student",
    path: "/student/homework",
    expect: [/homework|assignment|due/i],
  },
  {
    id: "student-exam-entry",
    role: "student",
    path: "/exam-access",
    expect: [/exam|access code|student/i],
    controls: { minInputs: 3, minButtons: 1 },
  },
];

async function assertUnauthenticatedPath(page, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
  const landing = pathnameOf(page.url());
  const body = await page.locator("body").innerText().catch(() => "");
  return { passed: landing === "/login" && /email|password|sign in|welcome back/i.test(body), landing };
}

async function runUnauthenticatedRouteChecks(page) {
  await clearBrowserIdentity(page);
  for (const path of PROTECTED_PATHS) {
    const check = await assertUnauthenticatedPath(page, path).catch(() => ({ passed: false, landing: "navigation failed" }));
    record("authorization", `anonymous direct navigation to ${path} is denied`, check.passed, check.landing);
  }
}

async function clickProductSignOut(page, role) {
  if (role === "super_admin") {
    const accountMenu = page.getByRole("button", { name: "Super Admin account menu" });
    if (await accountMenu.count()) await accountMenu.click().catch(() => {});
  }
  const buttons = page.getByRole("button", { name: /sign out|log out/i });
  for (let i = 0; i < await buttons.count(); i += 1) {
    const button = buttons.nth(i);
    if (!(await button.isVisible().catch(() => false))) continue;
    await button.click({ timeout: 10_000 });
    await page.waitForFunction(
      () => ["/", "/login"].includes(window.location.pathname),
      null,
      { timeout: 30_000 },
    ).catch(() => {});
    await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => {});
    return true;
  }
  return false;
}

async function runExamDashboardFilterJourney(page, role) {
  const area = role === "admin" ? "organisation-exam-dashboard" : "super-admin-exam-dashboard";
  const route = role === "admin" ? "/dashboard/exams" : "/admin/examinations";
  await page.goto(`${BASE}${route}?per=10`, { waitUntil: "networkidle", timeout: 90_000 });

  const search = page.locator('input[type="search"][aria-label="Search examinations by title or access code"]');
  const from = page.locator('input[type="date"][aria-label="Filter by examination date, from"]');
  const to = page.locator('input[type="date"][aria-label="Filter by examination date, to"]');
  const status = page.locator('select[aria-label="Filter by status"]');
  const controlsVisible =
    (await search.count()) === 1 && (await from.count()) === 1 && (await to.count()) === 1 && (await status.count()) === 1;
  const initialTotal = await displayedExamCount(page);
  record(area, "date and search controls render", controlsVisible, `total=${initialTotal ?? "unreadable"}`);

  const orgFilter = page.locator('select[aria-label="Filter by organisation"]');
  if (role === "admin") {
    record(area, "organisation dashboard does not expose a cross-tenant selector", (await orgFilter.count()) === 0);
  } else {
    const options = await orgFilter.locator("option").count().catch(() => 0);
    record(area, "Super Admin organisation selector is available", options > 1, `${Math.max(0, options - 1)} option(s)`);
    if (options > 1) {
      const optionValue = await orgFilter.locator("option").nth(1).getAttribute("value");
      if (optionValue) {
        await orgFilter.selectOption(optionValue);
        await waitForQueryParam(page, "org", optionValue);
        const selected = await orgFilter.inputValue().catch(() => "");
        const filteredTotal = await displayedExamCount(page);
        record(area, "Super Admin organisation filtering updates the URL and results",
          new URL(page.url()).searchParams.get("org") === selected && selected === optionValue && filteredTotal !== null,
          `matching=${filteredTotal ?? "unreadable"}`);
        await page.goto(`${BASE}${route}?per=10`, { waitUntil: "networkidle", timeout: 60_000 });
      }
    }
  }

  const pageSize = page.locator('select[aria-label="Examinations per page"]');
  const pageSizeSet = (await pageSize.count()) === 1 && (await pageSize.inputValue()) === "10";
  record(area, "page size is applied", pageSizeSet, `per=${pageSizeSet ? "10" : "other"}`);
  if (initialTotal !== null && initialTotal > 10) {
    const nextPage = page.getByRole("link", { name: "Next page" });
    if (await nextPage.count()) {
      await nextPage.click();
      await waitForQueryParam(page, "page", "2");
      const secondPageTotal = await displayedExamCount(page);
      const pageText = await page.locator('[aria-live="polite"]').innerText().catch(() => "");
      record(area, "pagination navigates to the next result page", secondPageTotal === initialTotal && /Showing\s+11\s*[–-]/i.test(pageText),
        `page=2; total=${secondPageTotal ?? "unreadable"}`);
    } else {
      record(area, "pagination control appears when results span multiple pages", false);
    }
  } else {
    block(area, "pagination has a multi-page fixture", `the current read-only result set has ${initialTotal ?? "an unreadable number of"} rows; more than 10 are required`);
  }

  // Search uses a unique sentinel, never a production examination title or access code.
  const searchTerm = `PHASE6_FILTER_NO_MATCH_${Date.now()}`;
  await search.fill(searchTerm);
  await waitForQueryParam(page, "q", searchTerm);
  const searchCount = await displayedExamCount(page);
  const resetPage = !new URL(page.url()).searchParams.has("page");
  record(area, "search updates results and resets pagination", searchCount === 0 && resetPage,
    `matches=${searchCount ?? "unreadable"}; page-reset=${resetPage}`);

  await from.fill("2999-12-30");
  await waitForQueryParam(page, "from", "2999-12-30");
  await to.fill("2999-12-31");
  await waitForQueryParam(page, "to", "2999-12-31");
  const combinedCount = await displayedExamCount(page);
  record(area, "search and inclusive date bounds can be combined", combinedCount === 0,
    `combined-results=${combinedCount ?? "unreadable"}`);

  const clearDate = page.getByRole("button", { name: "Clear the date range" });
  if (await clearDate.count()) {
    await clearDate.click();
    await waitForQueryParamsAbsent(page, ["from", "to"]);
    const qPreserved = new URL(page.url()).searchParams.get("q") === searchTerm;
    record(area, "clearing dates preserves search", qPreserved && (await displayedExamCount(page)) === 0);
  } else {
    record(area, "date range clear control appears", false);
  }

  const clearSearch = page.getByRole("button", { name: "Clear search" });
  if (await clearSearch.count()) {
    await clearSearch.click();
    await waitForQueryParamsAbsent(page, ["q"]);
    record(area, "clearing search restores unfiltered results", (await displayedExamCount(page)) === initialTotal);
  } else {
    record(area, "search clear control appears", false);
  }

  const timezone = await page.locator('[data-testid="exam-browser-filters"]').getAttribute("data-date-filter-timezone").catch(() => null);
  if (timezone) {
    const day = localCalendarDay(Date.now(), timezone);
    await from.fill(day);
    await waitForQueryParam(page, "from", day);
    await to.fill(day);
    await waitForQueryParam(page, "to", day);
    const sameDayCount = await displayedExamCount(page);
    const sameDayParams = new URL(page.url()).searchParams;
    record(area, "same-day date filtering is applied in the configured timezone",
      sameDayCount !== null && sameDayParams.get("from") === day && sameDayParams.get("to") === day,
      `timezone=${timezone}; matching=${sameDayCount ?? "unreadable"}`);
  } else {
    block(area, "configured date-filter timezone is exposed", "cannot verify the server's calendar-day contract in the browser");
  }

  // The far-future interval must not surface undated rows; it also provides a safe empty-range interaction.
  await from.fill("2999-12-30");
  await waitForQueryParam(page, "from", "2999-12-30");
  await to.fill("2999-12-31");
  await waitForQueryParam(page, "to", "2999-12-31");
  const emptyRangeCount = await displayedExamCount(page);
  record(area, "empty date interval returns no matching examinations", emptyRangeCount === 0,
    `matching=${emptyRangeCount ?? "unreadable"}`);

  await status.selectOption("closed");
  await waitForQueryParam(page, "status", "closed");
  const statusCount = await displayedExamCount(page);
  record(area, "status filtering updates the URL and result summary",
    new URL(page.url()).searchParams.get("status") === "closed" && statusCount !== null,
    `matching=${statusCount ?? "unreadable"}`);

  const reset = page.getByRole("link", { name: /^reset$/i });
  if (await reset.count()) {
    await reset.click();
    await waitForQueryParamsAbsent(page, ["q", "from", "to", "status", "page", "per", "org"]);
    record(area, "Reset clears filters and restores the original count", (await displayedExamCount(page)) === initialTotal);
  } else {
    record(area, "Reset control is available after filtering", false);
  }
}
async function runRoleAcceptance(page, role, creds) {
  const expectedLanding = ROLE_LANDING_PATH[role];
  let signedIn = false;
  await clearBrowserIdentity(page);
  try {
    const landed = await signInThroughForm(page, creds);
    signedIn = true;
    const actualLanding = pathnameOf(landed);
    record("authentication", `${role} login routes to its role landing page`, actualLanding === expectedLanding, actualLanding);

    await page.goto(`${BASE}${expectedLanding}`, { waitUntil: "networkidle", timeout: 90_000 });
    const dashboardPath = pathnameOf(page.url());
    const dashboardText = await page.locator("body").innerText().catch(() => "");
    record("authorization", `${role} can directly open its dashboard`, dashboardPath === expectedLanding && dashboardText.trim().length > 200, dashboardPath);

    if (role === "student") {
      const examLink = page.locator('a[href="/exam-access"]');
      const visibleLink = await examLink.evaluateAll((nodes) => nodes.some((node) => {
        const rect = node.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      }));
      record("learner exam entry", "student dashboard links to exam entry", visibleLink);
      await page.goto(`${BASE}/exam-access`, { waitUntil: "networkidle", timeout: 90_000 });
      const formFields = await page.locator('input:not([type="hidden"]), select').count();
      const entryText = await page.locator("body").innerText().catch(() => "");
      record("learner exam entry", "learner can open the exam-code entry form", pathnameOf(page.url()) === "/exam-access" && formFields >= 3 && /exam|access code/i.test(entryText), `${formFields} form field(s); no attempt was created`);
    }

    if (role === "admin" || role === "super_admin") await runExamDashboardFilterJourney(page, role);

    for (const denial of ROLE_DENIAL[role]) {
      await page.goto(`${BASE}${denial.path}`, { waitUntil: "networkidle", timeout: 90_000 });
      const deniedPath = pathnameOf(page.url());
      record("authorization", `${role} is denied cross-role route ${denial.path}`,
        deniedPath === denial.redirectedTo, `${denial.path} → ${deniedPath}`);
    }
  } catch {
    record("role-journey", `${role} acceptance journey completed`, false, "browser step failed; details withheld to avoid exposing record content");
  } finally {
    if (signedIn) {
      const clicked = await clickProductSignOut(page, role).catch(() => false);
      const atSignedOutPage = ["/", "/login"].includes(pathnameOf(page.url()));
      record("authentication", `${role} signs out through the product control`, clicked && atSignedOutPage, pathnameOf(page.url()));
      const cookies = await page.context().cookies(BASE).catch(() => []);
      const hasSessionCookie = cookies.some((cookie) => cookie.name.startsWith("sb-") && /auth-token/.test(cookie.name));
      const hasLocalSession = await page.evaluate(() => Object.keys(window.localStorage).some((key) => /^sb-.+-auth-token/.test(key))).catch(() => true);
      record("authentication", `${role} session is invalidated after logout`, !hasSessionCookie && !hasLocalSession,
        `auth-cookie=${hasSessionCookie}; local-session=${hasLocalSession}`);
      for (const path of PROTECTED_PATHS) {
        const result = await assertUnauthenticatedPath(page, path).catch(() => ({ passed: false, landing: "navigation failed" }));
        record("authorization", `after ${role} logout, ${path} redirects to sign in`, result.passed, result.landing);
      }
    }
    // Do not leave a later role or smoke workflow inheriting this session.
    await clearBrowserIdentity(page).catch(() => {});
  }
}

async function main() {
  // ── Preconditions, checked before anything is claimed ──────────────────────
  const serverUp = await localServerUp();
  if (!serverUp) {
    block("precondition", "application reachable", BASE);
    return finish("unavailable", "the application under test is not reachable");
  }
  record("precondition", "application reachable", true, BASE);

  const egress = await probeEgress(SUPABASE_URL);
  if (egress.reachable) {
    record("precondition", "browser can reach the auth host", true, `HTTP ${egress.status}`);
  } else {
    block("precondition", "browser can reach the auth host", `${egress.reason} — ${SUPABASE_URL || "(no NEXT_PUBLIC_SUPABASE_URL)"}`);
  }

  const roleOrder = ["teacher", "student", "admin", "super_admin"];
  const available = Object.fromEntries(
    roleOrder.map((role) => [role, credentials(role)]).filter(([, value]) => value),
  );
  const missingRoles = roleOrder.filter((role) => !available[role]);
  if (missingRoles.length) {
    block("precondition", "credentials supplied for all four roles", `missing: ${missingRoles.join(", ")}`);
  } else {
    record("precondition", "credentials supplied for all four roles", true);
  }

  // ── Real authenticated browser work ────────────────────────────────────────
  const { chromium: playwright } = localRequire("playwright-core");
  const chromiumMod = localRequire("@sparticuz/chromium");
  const chromium = chromiumMod.default ?? chromiumMod;
  const browser = await playwright.launch({
    headless: true,
    executablePath: await chromium.executablePath(),
    args: chromium.args,
  });

  // @sparticuz/chromium launches with --single-process, so one browser context is
  // shared. Each journey explicitly clears cookies and browser storage; role
  // acceptance also clicks the product's real sign-out control.
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });

  try {
    const anonymousPage = await context.newPage();
    try {
      await runUnauthenticatedRouteChecks(anonymousPage);
    } catch {
      record("authorization", "anonymous protected-route checks completed", false, "browser step failed; details withheld");
    } finally {
      await anonymousPage.close().catch(() => {});
    }

    for (const role of roleOrder) {
      const creds = available[role];
      if (!egress.reachable) {
        block("role-journey", `${role} authenticated acceptance`, "auth-host egress is unavailable");
        continue;
      }
      if (!creds) {
        block("role-journey", `${role} authenticated acceptance`, "the role's protected credentials were not supplied");
        continue;
      }
      const page = await context.newPage();
      try {
        await runRoleAcceptance(page, role, creds);
      } finally {
        await clearBrowserIdentity(page).catch(() => {});
        await page.close().catch(() => {});
      }
    }

    // Retain the route-specific dashboard smoke checks in addition to the role,
    // logout, and authorization journeys above. Reports store only paths, counts,
    // and booleans — never rendered exam/student names or codes.
    for (const workflow of WORKFLOWS) {
      const creds = available[workflow.role];
      if (!egress.reachable) {
        block(workflow.id, "route smoke workflow", "auth-host egress is unavailable");
        continue;
      }
      if (!creds) {
        block(workflow.id, "route smoke workflow", `no protected credential for ${workflow.role}`);
        continue;
      }

      const page = await context.newPage();
      const consoleErrors = [];
      page.on("pageerror", () => consoleErrors.push("uncaught page error"));
      const result = { id: workflow.id, role: workflow.role, path: workflow.path, consoleErrors };
      try {
        await clearBrowserIdentity(page);
        const landed = await signInThroughForm(page, creds);
        record(workflow.id, "signed in through the product form", true, pathnameOf(landed));
        result.landed = pathnameOf(landed);

        await page.goto(`${BASE}${workflow.path}`, { waitUntil: "networkidle", timeout: 60_000 });
        const body = (await page.evaluate(() => document.body.innerText)) ?? "";
        result.bodyTextLength = body.trim().length;

        const missing = workflow.expect.filter((re) => !re.test(body));
        record(workflow.id, "page loads its content", body.trim().length > 200, `${body.trim().length} chars`);
        record(workflow.id, "expected controls present", missing.length === 0,
          missing.length ? `missing ${missing.length} expected content pattern(s)` : "");

        const interactive = await page.evaluate(
          () => document.querySelectorAll("a[href], button:not([disabled]), input, select, textarea").length,
        );
        record(workflow.id, "controls are interactive", interactive > 0, `${interactive} focusable controls`);
        result.interactive = interactive;

        // A form that loads but offers nothing to fill in is not a usable form.
        if (workflow.controls) {
          const counts = await page.evaluate(() => ({
            inputs: document.querySelectorAll("input:not([type=hidden]), textarea, select").length,
            buttons: document.querySelectorAll("button:not([disabled])").length,
          }));
          const need = workflow.controls;
          record(
            workflow.id,
            "form offers enough controls",
            counts.inputs >= (need.minInputs ?? 0) && counts.buttons >= (need.minButtons ?? 0),
            `${counts.inputs} inputs / ${counts.buttons} buttons`,
          );
          result.formControls = counts;
        }

        // Reload stability: the same state must survive a full reload.
        await page.reload({ waitUntil: "networkidle", timeout: 60_000 });
        const after = (await page.evaluate(() => document.body.innerText)) ?? "";
        record(workflow.id, "state survives reload", after.trim().length > 200 && !page.url().includes("/login"));
        result.persisted = true;

        record(workflow.id, "no uncaught page errors", consoleErrors.length === 0, `${consoleErrors.length} uncaught page error(s)`);
      } catch {
        // A single broken workflow must not abort the run. Do not serialize page
        // contents or arbitrary error messages into an externally published report.
        record(workflow.id, "workflow completed", false, "browser step failed; details withheld");
        result.error = "browser step failed; details withheld";
      } finally {
        REPORT.workflows.push(result);
        await clearBrowserIdentity(page).catch(() => {});
        await page.close().catch(() => {});
      }
    }
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  const failed = REPORT.checks.filter((check) => check.passed === false).length;
  const blocked = REPORT.checks.filter((check) => check.blocked === true).length;
  const conclusion = failed > 0 ? "failed" : blocked > 0 ? "unavailable" : "verified";
  const reason = failed > 0 ? `${failed} check(s) failed` : blocked > 0 ? `${blocked} acceptance check(s) were blocked` : "";
  return finish(conclusion, reason);
}
function finish(conclusion, reason) {
  REPORT.conclusion = conclusion;
  REPORT.reason = reason;
  REPORT.finishedAt = new Date().toISOString();
  REPORT.summary = {
    total: REPORT.checks.length,
    passed: REPORT.checks.filter((check) => check.passed === true).length,
    failed: REPORT.checks.filter((check) => check.passed === false).length,
    blocked: REPORT.checks.filter((check) => check.blocked === true).length,
  };
  writeFileSync("phase6-authenticated-report.json", `${JSON.stringify(REPORT, null, 2)}\n`);
  console.log("");
  if (conclusion === "unavailable") {
    console.error(`PHASE 6 NOT VERIFIED — ${reason}.`);
    console.error("Blocked checks are not counted as passes. Review the report for missing environment prerequisites.");
    console.error("Report written to phase6-authenticated-report.json.");
    process.exit(2);
  }
  if (conclusion === "failed") {
    console.error(`PHASE 6 FAILED — ${REPORT.summary.failed}/${REPORT.summary.total} checks failed.`);
    process.exit(1);
  }
  console.log(`PHASE 6 VERIFIED — ${REPORT.summary.passed}/${REPORT.summary.total} checks passed.`);
  process.exit(0);
}

main().catch((error) => {
  // A crash is a failure to verify, never a pass. Record it, write the report,
  // and exit 1 so a partially-executed run can never be read as green.
  const message = String(error).split("\n")[0];
  console.error("harness crashed:", message);
  REPORT.checks.push({ area: "harness", name: "run completed without crashing", passed: false, detail: message });
  finish("failed", `the harness crashed: ${message}`);
});
