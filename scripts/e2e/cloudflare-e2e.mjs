/**
 * End-to-end checks against the LIVE Cloudflare deployment, in a real Chromium.
 *
 * Read-only phase: it signs in with the two TEST-AGENT accounts and checks that
 * the pages each role reaches render, that protected pages refuse anonymous and
 * wrong-role access, and that the public entry points and downloads answer.
 * It writes nothing to the database.
 *
 * Secrets and privacy:
 *   - the password comes only from EVALORA_TEST_PASSWORD (GitHub secret); it is
 *     never printed, never put in a URL, and never written to a file;
 *   - logs show page paths WITHOUT query strings (invitation and display tokens
 *     live in query strings);
 *   - screenshots only show the synthetic TEST-AGENT data.
 *
 *   BASE=https://evalora.schoolos-prod.workers.dev node scripts/e2e/cloudflare-e2e.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

const BASE = (process.env.BASE ?? "https://evalora.schoolos-prod.workers.dev").replace(/\/$/, "");
const PASSWORD = process.env.EVALORA_TEST_PASSWORD ?? "";
const TEACHER = "enseignant.test-agent@evalora.test";
const STUDENT = "candidat.test-agent@evalora.test";
const OUT = "artifacts/e2e-cloudflare";
mkdirSync(OUT, { recursive: true });

if (!PASSWORD) {
  console.error("::error title=missing secret::EVALORA_TEST_PASSWORD is not available to this run");
  process.exit(2);
}

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
const executablePath = await chromium.executablePath();
const browser = await playwright.launch({ headless: true, executablePath, args: chromium.args });

const results = [];
const record = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "  ✓" : "  ✗"} ${name}${detail ? ` — ${detail}` : ""}`);
};
const pathOf = (url) => {
  try {
    const u = new URL(url);
    return u.pathname;
  } catch {
    return "(invalid url)";
  }
};
const BROKEN = /application error|something went wrong|unhandled runtime error|internal server error/i;

async function step(name, fn) {
  try {
    const detail = await fn();
    record(name, true, detail ?? "");
  } catch (error) {
    record(name, false, String(error?.message ?? error).split("\n")[0].slice(0, 300));
  }
}

async function shot(page, label) {
  try {
    await page.screenshot({ path: `${OUT}/${label}.png`, fullPage: false });
  } catch {
    /* screenshots are evidence, not checks */
  }
}

const attemptLog = [];
async function login(context, email) {
  const page = await context.newPage();
  // Each attempt is recorded (HTTP status and Cloudflare error code only).
  for (let i = 1; i <= 3; i += 1) {
    const response = await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    const status = response?.status() ?? 0;
    const text = (await page.locator("body").innerText().catch(() => "")) ?? "";
    const code = (text.match(/Error (\d{4})/) || [])[1] ?? "";
    attemptLog.push(`login ${status}${code ? `/E${code}` : ""}`);
    if (status < 400 && (await page.locator('input[name="email"]').count()) > 0) break;
    if (i === 3) throw new Error(`login page unavailable after 3 attempts (${attemptLog.slice(-3).join(", ")})`);
    await page.waitForTimeout(3000);
  }
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('form button[type="submit"]').first().click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 60_000 });
  return page;
}

const pageAttempts = [];
async function openPage(page, path, expectText) {
  const log = [];
  for (let i = 1; i <= 3; i += 1) {
    const response = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    const status = response?.status() ?? 0;
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    const text = (await page.locator("body").innerText().catch(() => "")) ?? "";
    const code = (text.match(/Error (\d{4})/) || [])[1] ?? "";
    log.push(`${status}${code ? `/E${code}` : ""}`);
    const broken = status >= 400 || BROKEN.test(text);
    if (!broken) {
      if (expectText && !new RegExp(expectText, "i").test(text)) throw new Error(`expected "${expectText}" on ${path}`);
      if (log.length > 1) pageAttempts.push(`${path}: ${log.join(" → ")}`);
      return { status, page: pathOf(page.url()) };
    }
    if (i === 3) {
      pageAttempts.push(`${path}: ${log.join(" → ")}`);
      throw new Error(`HTTP ${status}${code ? ` (Cloudflare ${code})` : ""} on ${path}, 3 attempts`);
    }
    await page.waitForTimeout(3000);
  }
}

// ── 1. Public entry points ────────────────────────────────────────────────
{
  const anon = await browser.newContext();
  const page = await anon.newPage();

  await step("public: login page renders the sign-in form", async () => {
    await openPage(page, "/login", "sign in|connexion|welcome back");
    if ((await page.locator('input[name="email"]').count()) === 0) throw new Error("no email field");
    await shot(page, "01-login");
    return "email field present";
  });

  await step("public: anonymous dashboard redirects to login", async () => {
    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    const path = pathOf(page.url());
    if (!path.startsWith("/login")) throw new Error(`landed on ${path}`);
    return "redirected to /login";
  });

  await step("public: /join (live quiz entry, no account) renders", async () => {
    await openPage(page, "/join", "join|quiz|session");
  });

  await step("public: /exam-access (candidate code entry) renders", async () => {
    await openPage(page, "/exam-access", "examination|candidate|code");
  });

  await step("public: /verify-certificate renders", async () => {
    await openPage(page, "/verify-certificate", "certificate");
  });

  await step("public: health endpoint is healthy", async () => {
    const res = await page.request.get(`${BASE}/api/health`, { timeout: 30_000 });
    const body = await res.json().catch(() => ({}));
    if (res.status() !== 200 || body.status !== "healthy") throw new Error(`HTTP ${res.status()} status=${body.status}`);
    return `status=${body.status}`;
  });

  await step("public: Lockdown version endpoint answers JSON", async () => {
    const res = await page.request.get(`${BASE}/api/lockdown/android/version`, { timeout: 30_000 });
    const body = await res.json().catch(() => ({}));
    if (res.status() !== 200 || !body.current_version) throw new Error(`HTTP ${res.status()}`);
    return `android current_version=${body.current_version}`;
  });

  await step("public: Lockdown Android download is reachable", async () => {
    const res = await page.request.get(`${BASE}/api/lockdown/android/download`, { maxRedirects: 0, timeout: 60_000 });
    const status = res.status();
    if (![200, 301, 302, 303, 307, 308].includes(status)) throw new Error(`HTTP ${status}`);
    return `HTTP ${status}`;
  });

  await anon.close();
}

// ── 2. Teacher (TEST-AGENT, role teacher) ─────────────────────────────────
let teacherPage = null;
const teacherCtx = await browser.newContext();
await step("teacher: sign-in lands on the dashboard", async () => {
  teacherPage = await login(teacherCtx, TEACHER);
  const path = pathOf(teacherPage.url());
  if (!path.startsWith("/dashboard")) throw new Error(`landed on ${path}`);
  await shot(teacherPage, "02-teacher-dashboard");
  return `landed on ${path}`;
});

if (teacherPage) {
  const teacherPages = [
    ["/dashboard", null],
    ["/dashboard/exams", null],
    ["/dashboard/exams/new", "create|examination|title"],
    ["/dashboard/quizzes", null],
    ["/dashboard/quizzes/new", "quiz"],
    ["/dashboard/questions", null],
    ["/dashboard/questions/new", "question"],
    ["/dashboard/competitions", null],
    ["/dashboard/students", null],
    ["/live-class", null],
  ];
  for (const [path, expect] of teacherPages) {
    await step(`teacher: ${path} renders`, async () => {
      const r = await openPage(teacherPage, path, expect);
      return `HTTP ${r.status}`;
    });
  }
  await shot(teacherPage, "03-teacher-exams");
}

// ── 3. Student (TEST-AGENT, role student) ─────────────────────────────────
const studentCtx = await browser.newContext();
let studentPage = null;
await step("student: sign-in lands on the dashboard", async () => {
  studentPage = await login(studentCtx, STUDENT);
  const path = pathOf(studentPage.url());
  // Students land on their own space (/student), not the staff dashboard.
  if (!/^\/(dashboard|student)/.test(path)) throw new Error(`landed on ${path}`);
  await shot(studentPage, "04-student-dashboard");
  return `landed on ${path}`;
});

if (studentPage) {
  await step("student: own space renders without an error screen", async () => {
    await openPage(studentPage, pathOf(studentPage.url()));
  });
  await step("student: cannot open the teacher quiz builder", async () => {
    await studentPage.goto(`${BASE}/dashboard/quizzes/new`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await studentPage.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    const text = (await studentPage.locator("body").innerText()) ?? "";
    const path = pathOf(studentPage.url());
    const denied = path !== "/dashboard/quizzes/new" || /not authori[sz]ed|access denied|permission|forbidden/i.test(text);
    if (!denied) throw new Error(`the student reached ${path}`);
    return `ended on ${path}`;
  });
  await step("student: cannot create an examination", async () => {
    await studentPage.goto(`${BASE}/dashboard/exams/new`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await studentPage.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    const path = pathOf(studentPage.url());
    const createButton = await studentPage.getByRole("button", { name: /create examination/i }).count();
    if (path === "/dashboard/exams/new" && createButton > 0) throw new Error("the create button is visible to a student");
    return `ended on ${path}`;
  });
}

// Cross-tenant and anonymous isolation: a teacher page must not leak to anonymous.
await step("security: anonymous quiz builder is refused", async () => {
  const anon = await browser.newContext();
  const page = await anon.newPage();
  await page.goto(`${BASE}/dashboard/quizzes/new`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  const path = pathOf(page.url());
  await anon.close();
  if (!path.startsWith("/login")) throw new Error(`anonymous visitor landed on ${path}`);
  return "redirected to /login";
});

await teacherCtx.close();
await studentCtx.close();
await browser.close();

const failed = results.filter((r) => !r.ok);
const summary = { base: BASE, total: results.length, passed: results.length - failed.length, failed: failed.length, results };
writeFileSync(`${OUT}/report.json`, JSON.stringify(summary, null, 2));
console.log(`\n${summary.passed}/${summary.total} checks passed`);
const lines = [`attempts: ${attemptLog.join(" → ") || "none"}`, ...pageAttempts.map((a) => `retry ${a}`)].concat(results.map((r) => `${r.ok ? "OK " : "KO "} ${r.name}${r.detail ? " | " + r.detail : ""}`));
const report = `${summary.passed}/${summary.total} passed\n` + lines.join("\n");
const encoded = report.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A").slice(0, 9000);
console.log(`::notice title=E2E report::${encoded}`);
if (failed.length) process.exit(1);
