/**
 * Write flows on the LIVE Cloudflare deployment, restricted to the TEST-AGENT
 * organisation. Every object created here is named with this run's id, and the
 * script refuses to run unless the teacher's dashboard shows TEST-AGENT.
 *
 * Diagnostics: when a step fails, the report lists the page path (no query
 * string), its headings, buttons, form fields and alert texts. Values typed by
 * the script are never printed.
 *
 *   BASE=https://evalora.schoolos-prod.workers.dev node scripts/e2e/cloudflare-write-flows.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

const BASE = (process.env.BASE ?? "https://evalora.schoolos-prod.workers.dev").replace(/\/$/, "");
const PASSWORD = process.env.EVALORA_TEST_PASSWORD ?? "";
const TEACHER = "enseignant.test-agent@evalora.test";
const OUT = "artifacts/e2e-cloudflare";
const RUN = `E2E-${Date.now().toString(36).toUpperCase()}`;
mkdirSync(OUT, { recursive: true });

if (!PASSWORD) {
  console.error("::error title=missing secret::EVALORA_TEST_PASSWORD is not available to this run");
  process.exit(2);
}

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
const executablePath = await chromium.executablePath();
const browser = await playwright.launch({ headless: true, executablePath, args: chromium.args });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(30_000);

const results = [];
const notes = [];
const pathOf = (url) => {
  try {
    return new URL(url).pathname;
  } catch {
    return "(invalid url)";
  }
};

/** Sanitised snapshot of a page: structure only, never typed values. */
async function dump(p) {
  try {
    return await p.evaluate(() => {
      const txt = (el) => (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60);
      const heads = [...document.querySelectorAll("h1,h2")].slice(0, 6).map(txt);
      const buttons = [...document.querySelectorAll("button,[role=button]")].map(txt).filter(Boolean).slice(0, 30);
      const fields = [...document.querySelectorAll("input,select,textarea,[contenteditable=true]")]
        .slice(0, 30)
        .map((el) => `${el.tagName.toLowerCase()}|${el.getAttribute("name") || el.getAttribute("aria-label") || el.getAttribute("type") || "-"}`);
      const alerts = [...document.querySelectorAll("[role=alert],.text-red-800,.text-red-700")].map(txt).filter(Boolean).slice(0, 5);
      return `heads=[${heads.join(" / ")}] buttons=[${buttons.join(" / ")}] fields=[${fields.join(", ")}] alerts=[${alerts.join(" / ")}]`;
    });
  } catch (error) {
    return `(dump failed: ${String(error?.message ?? error).split("\n")[0]})`;
  }
}

async function step(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail: detail ?? "" });
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
    return true;
  } catch (error) {
    const message = String(error?.message ?? error).split("\n")[0].slice(0, 240);
    const snapshot = await dump(page);
    results.push({ name, ok: false, detail: `${message} @ ${pathOf(page.url())} :: ${snapshot}` });
    console.log(`  ✗ ${name} — ${message} @ ${pathOf(page.url())}`);
    await page.screenshot({ path: `${OUT}/fail-${results.length}.png` }).catch(() => {});
    return false;
  }
}

/** Loads a page; every attempt is recorded (status and Cloudflare error code, never cookies). */
async function go(path, attempts = 1) {
  const log = [];
  for (let i = 1; i <= attempts; i += 1) {
    const response = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    const status = response?.status() ?? 0;
    const text = (await page.locator("body").innerText().catch(() => "")) ?? "";
    const code = (text.match(/Error (\d{4})/) || [])[1] ?? "";
    log.push(`${status}${code ? `/E${code}` : ""}`);
    if (status < 400 && !/application error|something went wrong|unhandled runtime error/i.test(text)) {
      if (attempts > 1) notes.push(`${path}: attempts ${log.join(" → ")}`);
      return;
    }
    if (i === attempts) {
      notes.push(`${path}: attempts ${log.join(" → ")}`);
      throw new Error(`HTTP ${status}${code ? ` (Cloudflare error ${code})` : ""} on ${path} after ${attempts} attempt(s)`);
    }
    await page.waitForTimeout(3000);
  }
}

/** Choose an option of a native select by the visible label that contains `needle`. */
async function selectByLabel(selector, needle) {
  const select = page.locator(selector).first();
  const value = await select.evaluate((el, n) => {
    const opt = [...el.options].find((o) => o.textContent && o.textContent.includes(n));
    return opt ? opt.value : null;
  }, needle);
  if (!value) throw new Error(`no option containing "${needle}" in ${selector}`);
  await select.selectOption(value);
}

async function typeInto(locator, text) {
  await locator.click();
  await page.keyboard.type(text, { delay: 5 });
}

// ── Guard: sign in and check that this is TEST-AGENT ─────────────────────
const signedIn = await step("sign-in (TEST-AGENT teacher)", async () => {
  await go("/login");
  await page.locator('input[name="email"]').fill(TEACHER);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.locator('form button[type="submit"]').first().click();
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard"), { timeout: 60_000 });
  await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
  const text = await page.locator("body").innerText();
  if (!/TEST-AGENT/.test(text)) throw new Error("signed in, but TEST-AGENT is not the active organisation");
  return "active organisation is TEST-AGENT";
});

if (signedIn) {
  // ── Question 1: single-answer multiple choice, published ────────────────
  const q1 = await step("question: create a multiple-choice question (published)", async () => {
    await go("/dashboard/questions/new");
    await page.locator("select").filter({ has: page.locator('option[value="single_choice"]') }).first().selectOption("single_choice");
    await page.locator("select").filter({ has: page.locator('option[value="published"]') }).first().selectOption("published");
    await typeInto(page.locator('[aria-label="Question prompt"]').first(), `${RUN} Q1 : combien font 2 + 2 ?`);
    await typeInto(page.locator('[aria-label="Option A"]').first(), "3");
    await typeInto(page.locator('[aria-label="Option B"]').first(), "4");
    await typeInto(page.locator('[aria-label="Option C"]').first(), "5");
    await typeInto(page.locator('[aria-label="Option D"]').first(), "6");
    await page.locator('input[name="correct"]').nth(1).check();
    const saveCall = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/dashboard/questions"), { timeout: 90_000 }).catch(() => null);
    await page.getByRole("button", { name: /^save question$/i }).click();
    const response = await saveCall;
    if (response) {
      const body = await response.text().catch(() => "");
      const code = (body.match(/Error (\d{4})/) || [])[1] ?? "";
      notes.push(`save question: POST ${response.status()}${code ? ` (Cloudflare ${code})` : ""}`);
    } else {
      notes.push("save question: no POST to /dashboard/questions within 90 s");
    }
    await page.waitForURL((url) => !url.pathname.endsWith("/questions/new"), { timeout: 60_000 });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    if (/e=/.test(page.url())) throw new Error(`save redirected with an error: ${pathOf(page.url())}`);
    return `saved, now on ${pathOf(page.url())}`;
  });

  // ── Quiz built from the question bank ───────────────────────────────────
  if (q1) {
    const quiz = await step("quiz: create a quiz with the question from the bank", async () => {
      await go("/dashboard/quizzes/new", 3);
      await typeInto(page.getByPlaceholder("Grade 7 Mathematics").first(), `${RUN} quiz`);
      // Search the bank for this run's question, then add it.
      await page.locator('input[placeholder="Filter questions…"]').fill(RUN);
      await page.locator("button", { hasText: `${RUN} Q1` }).first().click();
      // An examination can only be built on a PUBLISHED quiz (product rule).
      await page.locator("select").filter({ has: page.locator('option[value="published"]') }).first().selectOption("published");
      await page.getByRole("button", { name: /^create quiz$/i }).click();
      await page.waitForURL((url) => url.pathname === "/dashboard/quizzes", { timeout: 60_000 });
      await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
      // The list hydrates on the client: wait for the title, then retry through the list's own search.
      const seen = await page.waitForFunction((t) => document.body.innerText.includes(t), `${RUN} quiz`, { timeout: 30_000 }).then(() => true, () => false);
      if (!seen) {
        await go(`/dashboard/quizzes?q=${encodeURIComponent(RUN)}`, 2);
        await page.waitForFunction((t) => document.body.innerText.includes(t), `${RUN} quiz`, { timeout: 30_000 });
        return "quiz listed (found through the list search)";
      }
      return "quiz listed";
    });

    // ── Examination built on the quiz ─────────────────────────────────────
    if (quiz) {
      await step("examination: create an exam on the quiz", async () => {
        await go("/dashboard/exams/new");
        await page.locator('input[name="title"]').fill(`${RUN} examen`);
        await selectByLabel('select[name="quiz_id"]', `${RUN} quiz`);
        await page.getByRole("button", { name: /^create examination$/i }).click();
        await page.waitForURL((url) => /^\/dashboard\/exams\/[0-9a-f-]{36}/i.test(url.pathname), { timeout: 60_000 });
        return `created, now on ${pathOf(page.url())}`;
      });
    }
  }
}

const failed = results.filter((r) => !r.ok);
const summary = `${results.length - failed.length}/${results.length} passed (run ${RUN})\n` +
  notes.map((n) => `NOTE ${n}`).join("\n") + (notes.length ? "\n" : "") +
  results.map((r) => `${r.ok ? "OK " : "KO "} ${r.name}${r.detail ? " | " + r.detail : ""}`).join("\n");
writeFileSync(`${OUT}/write-report.txt`, summary);
const encoded = summary.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A").slice(0, 9000);
console.log(`::notice title=Write flows report::${encoded}`);
await context.close();
await browser.close();
if (failed.length) process.exit(1);
