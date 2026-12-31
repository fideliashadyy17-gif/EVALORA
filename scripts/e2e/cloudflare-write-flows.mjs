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
const STUDENT = "candidat.test-agent@evalora.test";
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
async function go(path, attempts = 3, readySelector = null) {
  const log = [];
  for (let i = 1; i <= attempts; i += 1) {
    const response = await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    const status = response?.status() ?? 0;
    const text = (await page.locator("body").innerText().catch(() => "")) ?? "";
    const code = (text.match(/Error (\d{4})/) || [])[1] ?? "";
    // A page can answer 200 yet render only its shell: require the element the next step needs.
    const ready = readySelector ? await page.locator(readySelector).first().waitFor({ timeout: 20_000 }).then(() => true, () => false) : true;
    log.push(`${status}${code ? `/E${code}` : ""}${ready ? "" : "/no-form"}`);
    if (status < 400 && ready && !/application error|something went wrong|unhandled runtime error/i.test(text)) {
      if (log.length > 1) notes.push(`${path}: attempts ${log.join(" → ")}`);
      return;
    }
    if (i === attempts) {
      notes.push(`${path}: attempts ${log.join(" → ")}`);
      const snippet = text.replace(/\s+/g, " ").trim().slice(0, 120);
      throw new Error(`HTTP ${status}${code ? ` (Cloudflare error ${code})` : ""}${ready ? "" : ", form not rendered"} on ${path} after ${attempts} attempt(s) — page starts: "${snippet}"`);
    }
    await page.waitForTimeout(3000);
  }
}

/** Fetches a PDF route with the signed-in session; records each attempt. */
async function pdf(path) {
  const log = [];
  for (let i = 1; i <= 3; i += 1) {
    const response = await page.request.get(`${BASE}${path}`, { timeout: 90_000 });
    const body = await response.body().catch(() => Buffer.alloc(0));
    const type = response.headers()["content-type"] ?? "";
    log.push(`${response.status()}`);
    if (response.status() === 200 && body.subarray(0, 4).toString() === "%PDF") {
      if (i > 1) notes.push(`${path.split("/").slice(-2).join("/")}: attempts ${log.join(" → ")}`);
      return { status: 200, type, head: `%PDF ${body.length} bytes` };
    }
    if (i === 3) {
      notes.push(`${path.split("/").slice(-2).join("/")}: attempts ${log.join(" → ")}`);
      throw new Error(`PDF not produced: HTTP ${response.status()} ${type} after 3 attempts`);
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
  // Up to 3 attempts for the login page: a Cloudflare 1102 on /login is transient, each try is logged.
  const loginLog = [];
  for (let i = 1; i <= 3; i += 1) {
    const r = await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    const code = ((await page.locator("body").innerText().catch(() => "")).match(/Error (\d{4})/) || [])[1] ?? "";
    loginLog.push(`${r?.status() ?? 0}${code ? `/E${code}` : ""}`);
    if ((r?.status() ?? 0) < 400 && (await page.locator('input[name="email"]').count()) > 0) break;
    if (i === 3) throw new Error(`login page unavailable after 3 attempts (${loginLog.join(" → ")})`);
    await page.waitForTimeout(3000);
  }
  if (loginLog.length > 1) notes.push(`/login: attempts ${loginLog.join(" → ")}`);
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
      const exam = await step("examination: create an exam on the quiz", async () => {
        await go("/dashboard/exams/new", 3, 'input[name="title"]');
        await page.locator('input[name="title"]').fill(`${RUN} examen`);
        await selectByLabel('select[name="quiz_id"]', `${RUN} quiz`);
        await page.getByRole("button", { name: /^create examination$/i }).click();
        await page.waitForURL((url) => /^\/dashboard\/exams\/[0-9a-f-]{36}/i.test(url.pathname), { timeout: 60_000 });
        return `created, now on ${pathOf(page.url())}`;
      });

      if (exam) {
        const examPath = pathOf(page.url()).replace(/\/$/, "");
        const examId = examPath.split("/")[3];
        let accessCode = "";

        const opened = await step("examination: open it to candidates", async () => {
          await go(examPath);
          await page.getByRole("button", { name: /^open examination$/i }).first().click();
          // The status form always returns to the list: ?ok=status on success, ?e=status on failure.
          await page.waitForURL((url) => /[?&](ok|e)=status/.test(url.search), { timeout: 60_000 });
          if (/[?&]e=status/.test(new URL(page.url()).search)) throw new Error("status change refused (?e=status)");
          await go(examPath);
          await page.waitForFunction(() => /Live\s*·\s*Open/.test(document.body.innerText), null, { timeout: 60_000 });
          const body = await page.locator("body").innerText();
          accessCode = (body.match(/\b[0-9A-F]{10}\b/) || [""])[0];
          return accessCode ? "status Live · Open, access code read" : "status Live · Open (access code not found on page)";
        });

        if (opened && accessCode) {
          await step("paper: teacher PDF of the examination", async () => {
            const url = `/api/dashboard/exams/${examId}/paper-pdf`;
            const r = await pdf(url);
            return `HTTP ${r.status} ${r.type} ${r.head}`;
          });

          const studentCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
          const sp = await studentCtx.newPage();
          sp.setDefaultTimeout(30_000);
          await step("candidate: sign in as the TEST-AGENT student", async () => {
            // Two submissions: a sign-in that never answers is retried once, each try is logged.
            const tries = [];
            for (let i = 1; i <= 2; i += 1) {
              await sp.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 });
              await sp.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
              await sp.locator('input[name="email"]').fill(STUDENT);
              await sp.locator('input[name="password"]').fill(PASSWORD);
              await sp.locator('form button[type="submit"]').first().click();
              const moved = await sp.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 45_000 }).then(() => true, () => false);
              tries.push(moved ? `ok` : "no redirect after 45 s");
              if (moved) {
                if (tries.length > 1) notes.push(`candidate sign-in: ${tries.join(" → ")}`);
                return `landed on ${pathOf(sp.url())}`;
              }
            }
            const text = ((await sp.locator("body").innerText().catch(() => "")) ?? "").replace(/\s+/g, " ").slice(0, 160);
            throw new Error(`candidate still on ${pathOf(sp.url())} (${tries.join(" / ")}) — page says: "${text}"`);
          });

          const taken = await step("candidate: enter the examination with the code", async () => {
            await sp.goto(`${BASE}/exam-access`, { waitUntil: "domcontentloaded", timeout: 60_000 });
            await sp.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
            await sp.locator('input[name="first_name"], input[name="firstName"]').first().fill("Candidat").catch(async () => {
              await sp.getByLabel("First Name").fill("Candidat");
            });
            await sp.getByLabel("Last Name").fill("TEST-AGENT");
            await sp.getByLabel("Examination Code").fill(accessCode);
            const classSelect = sp.getByLabel("Class");
            if ((await classSelect.evaluate((el) => el.tagName)) === "SELECT") {
              await classSelect.selectOption({ label: "TEST-AGENT Classe 1" });
            } else {
              await classSelect.fill("TEST-AGENT Classe 1");
            }
            await sp.locator('form button[type="submit"]').first().click();
            await sp.waitForURL((url) => url.pathname.startsWith("/take-exam/") || url.pathname.startsWith("/exam/"), { timeout: 60_000 });
            return `entered, now on ${pathOf(sp.url())}`;
          });

          if (taken) {
            await step("candidate: answer the multiple-choice question and submit", async () => {
              await sp.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
              await sp.getByLabel("4", { exact: true }).first().check({ force: true }).catch(async () => {
                await sp.getByText("4", { exact: true }).first().click();
              });
              await sp.getByRole("button", { name: /submit/i }).first().click();
              const confirm = sp.getByRole("button", { name: /confirm|yes|submit/i }).last();
              if (await confirm.count()) await confirm.click().catch(() => {});
              await sp.waitForFunction(() => /submitted|soumis|thank|merci/i.test(document.body.innerText), null, { timeout: 60_000 });
              return "submitted";
            });
          }
          await studentCtx.close();
        }
      }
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
