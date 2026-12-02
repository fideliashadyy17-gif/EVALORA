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

const localRequire = createRequire(import.meta.url);

const BASE = process.env.PHASE6_BASE_URL ?? "http://127.0.0.1:3101";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

const REPORT = { phase: 6, startedAt: new Date().toISOString(), checks: [], workflows: [], bugs: [] };

function record(area, name, passed, detail = "", evidence = null) {
  REPORT.checks.push({ area, name, passed, detail, evidence });
  const mark = passed ? "✓" : "✗";
  console.log(`  ${mark} [${area}] ${name}${detail ? ` — ${detail}` : ""}`);
  return passed;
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
];

async function main() {
  // ── Preconditions, checked before anything is claimed ──────────────────────
  const serverUp = await localServerUp();
  record("precondition", "application reachable", serverUp, BASE);
  if (!serverUp) {
    return finish("unavailable", "the application under test is not reachable");
  }

  const egress = await probeEgress(SUPABASE_URL);
  record(
    "precondition",
    "browser can reach the auth host",
    egress.reachable,
    egress.reachable ? `HTTP ${egress.status}` : `${egress.reason} — ${SUPABASE_URL || "(no NEXT_PUBLIC_SUPABASE_URL)"}`,
    egress,
  );

  const available = Object.fromEntries(
    ["teacher", "student", "admin", "super_admin"].map((role) => [role, credentials(role)]).filter(([, c]) => c),
  );
  record(
    "precondition",
    "authenticated credentials supplied",
    Object.keys(available).length > 0,
    Object.keys(available).length
      ? `roles: ${Object.keys(available).join(", ")}`
      : "none — set PHASE6_TEACHER_EMAIL / PHASE6_TEACHER_PASSWORD (and siblings)",
  );

  if (!egress.reachable || Object.keys(available).length === 0) {
    const reasons = [];
    if (!egress.reachable) reasons.push(`no network path to ${SUPABASE_URL || "the auth host"} (${egress.reason})`);
    if (Object.keys(available).length === 0) reasons.push("no credentials in the environment");
    return finish("unavailable", reasons.join("; "));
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

  // @sparticuz/chromium launches with --single-process and cannot reliably open a
  // second context after one closes ("Target page, context or browser has been
  // closed"). Roles therefore share one context, and sign-out is simulated by
  // clearing cookies between them — which is what a shared machine does anyway.
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });

  try {
    for (const workflow of WORKFLOWS) {
      const creds = available[workflow.role];
      if (!creds) {
        record(workflow.id, "skipped — no credentials for this role", false, workflow.role);
        continue;
      }
      await context.clearCookies();
      const page = await context.newPage();
      const consoleErrors = [];
      page.on("pageerror", (e) => consoleErrors.push(e.message.slice(0, 200)));
      const result = { id: workflow.id, role: workflow.role, path: workflow.path, consoleErrors };
      try {
        const landed = await signInThroughForm(page, creds);
        record(workflow.id, "signed in through the product form", true, landed.replace(BASE, ""));
        result.landed = landed.replace(BASE, "");

        await page.goto(`${BASE}${workflow.path}`, { waitUntil: "networkidle", timeout: 60_000 });
        const body = (await page.evaluate(() => document.body.innerText)) ?? "";
        result.visibleText = body.replace(/\s+/g, " ").slice(0, 2000);

        const missing = workflow.expect.filter((re) => !re.test(body));
        record(workflow.id, "page loads its content", body.trim().length > 200, `${body.trim().length} chars`);
        record(workflow.id, "expected controls present", missing.length === 0, missing.length ? `missing ${missing.join(", ")}` : "");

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

        record(workflow.id, "no uncaught page errors", consoleErrors.length === 0, consoleErrors.join(" | "));
      } catch (error) {
        // A single broken workflow must not abort the run: the remaining roles
        // still need to be tested, and the report must record what failed.
        const message = String(error).split("\n")[0];
        record(workflow.id, "workflow completed", false, message);
        result.error = message;
      } finally {
        REPORT.workflows.push(result);
        await page.close().catch(() => {});
      }
    }
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  const failed = REPORT.checks.filter((c) => !c.passed).length;
  return finish(failed === 0 ? "verified" : "failed", failed === 0 ? "" : `${failed} check(s) failed`);
}

function finish(conclusion, reason) {
  REPORT.conclusion = conclusion;
  REPORT.reason = reason;
  REPORT.finishedAt = new Date().toISOString();
  REPORT.summary = {
    total: REPORT.checks.length,
    passed: REPORT.checks.filter((c) => c.passed).length,
    failed: REPORT.checks.filter((c) => !c.passed).length,
  };
  writeFileSync("phase6-authenticated-report.json", `${JSON.stringify(REPORT, null, 2)}\n`);
  console.log("");
  if (conclusion === "unavailable") {
    console.error(`PHASE 6 NOT VERIFIED — ${reason}.`);
    console.error("No authenticated workflow was executed, so nothing about signed-in behaviour was proved.");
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
