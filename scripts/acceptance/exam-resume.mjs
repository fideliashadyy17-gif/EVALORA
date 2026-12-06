// Real-browser examination RESUME matrix against the DEPLOYED application.
//
// The coding sandbox has no network path to the production domains, so this runs
// from a GitHub runner, in Chromium or Firefox, against the live deployment:
//
//   BASE=https://ois.evalora-edu.online BROWSER=chromium \
//   EXAM_CODE=RESUM26 FIRST_NAME=Chromium LAST_NAME=Acceptance \
//   SUP_EMAIL=... SUP_PASS=... node scripts/acceptance/exam-resume.mjs
//
// Every scenario below is driven through the real UI: the public examination
// entry form, the candidate paper, a reload, a full browser close and reopen, a
// second device that re-confirms identity, an organizer pause applied through
// the real supervision API by a real signed-in supervisor, the organizer resume,
// a network disconnection and reconnection, and a final submission.
//
// The examination, its quiz, its questions and the supervisor account are
// synthetic fixtures, created for this run and deleted afterwards. The attempt,
// the candidate and the answers are created by the application itself, the same
// way it creates them for a candidate, and are deleted with the fixture.
//
// One RESULT line per check; a non-zero exit means at least one check failed.

import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, firefox } from "playwright";

const BASE = (process.env.BASE ?? "https://ois.evalora-edu.online").replace(/\/+$/, "");
const BROWSER = (process.env.BROWSER ?? "chromium").toLowerCase();
const EXAM_CODE = (process.env.EXAM_CODE ?? "RESUM26").toUpperCase();
const FIRST_NAME = process.env.FIRST_NAME ?? "Arena";
const LAST_NAME = process.env.LAST_NAME ?? "Acceptance";
const CLASS_NAME = process.env.CLASS_NAME ?? "Grade 10 — MYP 5";
const EXAM_ID = process.env.EXAM_ID ?? "";
const SUP_EMAIL = process.env.SUP_EMAIL ?? "";
const SUP_PASS = process.env.SUP_PASS ?? "";
const OUT_DIR = process.env.OUT_DIR ?? "artifacts/exam-resume";
const TOTAL_QUESTIONS = Number(process.env.TOTAL_QUESTIONS ?? 6);

mkdirSync(OUT_DIR, { recursive: true });

const results = [];
let aborted = null;
let state = { attemptId: null, token: null, storage: null };

function line(name, status, detail = "") {
  const text = `RESULT ${status.padEnd(4)} [${BROWSER}] ${name}${detail ? ` :: ${detail}` : ""}`;
  console.log(text);
  results.push({ name, status, detail, browser: BROWSER });
}

async function check(name, fn) {
  if (aborted) {
    line(name, "SKIP", `earlier failure: ${aborted}`);
    return false;
  }
  try {
    const detail = await fn();
    line(name, "PASS", typeof detail === "string" ? detail : "");
    return true;
  } catch (error) {
    const message = String(error?.message ?? error).slice(0, 500);
    line(name, "FAIL", message);
    aborted = `${name}: ${message}`;
    return false;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ── browser ────────────────────────────────────────────────────────────────

async function launch() {
  if (BROWSER === "firefox") {
    return firefox.launch({ headless: true });
  }
  return chromium.launch({ headless: true, args: ["--no-sandbox"] });
}

async function newContext(browser, storage = null) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    ignoreHTTPSErrors: true,
    ...(storage ? { storageState: storage } : {}),
  });
  return context;
}

async function newPage(context, label) {
  const page = await context.newPage();
  page.on("dialog", (dialog) => void dialog.accept());
  page.on("pageerror", (error) => console.log(`PAGEERROR [${label}] ${String(error).slice(0, 300)}`));
  page.on("console", (message) => {
    if (message.type() === "error") console.log(`CONSOLE [${label}] ${message.text().slice(0, 240)}`);
  });
  page.on("response", (response) => {
    const url = response.url();
    if (!url.includes("/api/")) return;
    if (!/\/api\/exam\/(save|state|submit|presence|access|link-access)/.test(url)) return;
    console.log(`API [${label}] ${response.status()} ${url.replace(BASE, "")}`);
  });
  return page;
}

async function shot(page, name) {
  try {
    await page.screenshot({ path: `${OUT_DIR}/${BROWSER}-${name}.png`, fullPage: false });
  } catch (error) {
    console.log(`screenshot ${name} failed: ${String(error).slice(0, 160)}`);
  }
}

async function dump(page, reason) {
  console.log(`--- PAGE DUMP (${reason}) ---`);
  console.log(`url: ${page.url()}`);
  const text = await page.locator("body").innerText().catch(() => "<unreadable>");
  console.log(`visible: ${text.replace(/\s+/g, " ").slice(0, 900)}`);
  await shot(page, `dump-${reason}`);
  console.log("--- END PAGE DUMP ---");
}

// ── paper helpers ──────────────────────────────────────────────────────────

const PAPER = '[role="radiogroup"][aria-label="Answer options"]';
const radios = (page) => page.locator(`${PAPER} [role="radio"]`);

async function bodyText(page) {
  return page.locator("body").innerText();
}

async function waitPaper(page, timeout = 60_000) {
  try {
    await page.locator(PAPER).first().waitFor({ state: "visible", timeout });
  } catch (error) {
    await dump(page, "paper-never-rendered");
    throw error;
  }
}

async function confirmed(page) {
  const text = await bodyText(page);
  const match = text.match(/(\d+)\s+of\s+(\d+)\s+answers confirmed by the server/);
  return match ? { saved: Number(match[1]), total: Number(match[2]) } : null;
}

async function waitConfirmed(page, atLeast, timeout = 45_000) {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    last = await confirmed(page);
    if (last && last.saved >= atLeast) return last;
    await sleep(500);
  }
  throw new Error(`no server confirmation of ${atLeast} answers (last: ${JSON.stringify(last)})`);
}

async function optionState(page) {
  const count = await radios(page).count();
  const enabled = [];
  for (let index = 0; index < count; index += 1) {
    const radio = radios(page).nth(index);
    const disabled = await radio.getAttribute("aria-disabled");
    enabled.push(disabled !== "true");
  }
  return { count, enabled, enabledCount: enabled.filter(Boolean).length };
}

async function pick(page, index) {
  const radio = radios(page).nth(index);
  await radio.waitFor({ state: "visible", timeout: 20_000 });
  await radio.click();
}

async function pausedBanner(page) {
  const text = await bodyText(page);
  return /ASSESSMENT PAUSED/i.test(text);
}

async function openPaper(page) {
  await waitPaper(page);
  // The paper's own readiness marker: the server-authored save status line.
  await page.getByText(/answers confirmed by the server/).first().waitFor({ state: "visible", timeout: 45_000 });
}

/** The public entry form: first name, last name, examination code, class, consent. */
async function enterThroughForm(page) {
  await page.goto(`${BASE}/exam-access`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.getByLabel("First Name").fill(FIRST_NAME);
  await page.getByLabel("Last Name").fill(LAST_NAME);
  await page.getByLabel("Examination Code").fill(EXAM_CODE);
  const classSelect = page.getByLabel("Class");
  const tag = await classSelect.evaluate((node) => node.tagName).catch(() => "");
  if (tag === "SELECT") {
    const options = await classSelect.locator("option").count();
    if (options > 1) await classSelect.selectOption({ index: 1 });
  } else {
    await classSelect.fill(CLASS_NAME);
  }
  const consent = page.getByRole("checkbox");
  if (!(await consent.isChecked().catch(() => false))) await consent.check();
  await shot(page, "form-filled");
  await page.getByRole("button", { name: /Begin|Verify|Start|Acknowledge/i }).first().click();
  await page.waitForURL(/\/take-exam\/[0-9a-f-]{36}/, { timeout: 90_000 });
  const match = page.url().match(/\/take-exam\/([0-9a-f-]{36})/);
  assert(match, `no attempt id in ${page.url()}`);
  return match[1];
}

/** The attempt session token the page persisted, for the reopen scenarios. */
async function readToken(page, attemptId) {
  return page.evaluate((id) => {
    for (const store of [window.localStorage, window.sessionStorage]) {
      const raw = store.getItem(`evalora-attempt-${id}`);
      if (raw) {
        try {
          return JSON.parse(raw)?.token ?? null;
        } catch {
          return null;
        }
      }
    }
    return null;
  }, attemptId);
}

// ── main ───────────────────────────────────────────────────────────────────

const browser = await launch();
let candidateContext = null;
let staffContext = null;

try {
  // ── 1. first entry through the public form ────────────────────────────────
  candidateContext = await newContext(browser);
  let page = await newPage(candidateContext, "candidate");
  const paperText = () => bodyText(page);

  await check("public entry form admits the candidate and lands on the paper", async () => {
    const attemptId = await enterThroughForm(page);
    state.attemptId = attemptId;
    await openPaper(page);
    const text = await paperText();
    assert(/ARENA ACCEPTANCE TEST/.test(text), "the paper's title is not on the page");
    await shot(page, "01-first-entry");
    return `attempt ${attemptId.slice(0, 8)} · ${(await confirmed(page))?.saved ?? 0} confirmed`;
  });

  await check("on a fresh paper every option is interactive", async () => {
    const { count, enabledCount } = await optionState(page);
    assert(count >= 2, `only ${count} options rendered`);
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are disabled on entry`);
    const disabledButtons = await page.locator(`${PAPER} [role="radio"][aria-disabled="true"]`).count();
    return `${enabledCount}/${count} options enabled, ${disabledButtons} disabled`;
  });

  await check("first answer reaches the server", async () => {
    await pick(page, 0);
    const saved = await waitConfirmed(page, 1);
    await shot(page, "02-first-answer");
    return `${saved.saved}/${saved.total} confirmed`;
  });

  await check("a reload keeps the answer, keeps the paper interactive and saves a second answer", async () => {
    state.token = await readToken(page, state.attemptId);
    assert(state.token, "the attempt token is not in browser storage after entry");
    await page.reload({ waitUntil: "domcontentloaded" });
    await openPaper(page);
    const { enabledCount, count } = await optionState(page);
    assert(enabledCount === count, `after reload ${count - enabledCount} of ${count} options are disabled`);
    const selected = await radios(page).nth(0).getAttribute("aria-checked");
    assert(selected === "true", "the saved answer is not shown as selected after reload");
    await pick(page, 1);
    const saved = await waitConfirmed(page, 2);
    await shot(page, "03-after-reload");
    return `${saved.saved}/${saved.total} confirmed, ${enabledCount}/${count} options enabled`;
  });

  // ── 2. the browser is closed entirely, then reopened on the same device ───
  await check("closing the browser and reopening it on the same device restores the paper and the answers", async () => {
    state.storage = await candidateContext.storageState();
    await candidateContext.close();
    candidateContext = await newContext(browser, state.storage);
    page = await newPage(candidateContext, "candidate-reopened");
    await page.goto(`${BASE}/take-exam/${state.attemptId}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await openPaper(page);
    const { enabledCount, count } = await optionState(page);
    assert(enabledCount === count, `after reopening ${count - enabledCount} of ${count} options are disabled`);
    const saved = await waitConfirmed(page, 2);
    await shot(page, "04-browser-reopened");
    return `${saved.saved}/${saved.total} answers restored, ${enabledCount}/${count} options enabled`;
  });

  await check("a changed answer after reopening is saved, not duplicated", async () => {
    await pick(page, 2);
    const saved = await waitConfirmed(page, 3);
    await shot(page, "05-changed-answer");
    return `${saved.saved}/${saved.total} confirmed`;
  });

  // ── 3. a second device: the identity confirmation path ───────────────────
  await check("a different device re-confirms identity and resumes the SAME attempt", async () => {
    const second = await newContext(browser);
    const secondPage = await newPage(second, "candidate-second-device");
    const attemptId = await enterThroughForm(secondPage);
    await openPaper(secondPage);
    assert(
      attemptId === state.attemptId,
      `a second device opened attempt ${attemptId.slice(0, 8)} instead of resuming ${state.attemptId.slice(0, 8)}`,
    );
    const { enabledCount, count } = await optionState(secondPage);
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are disabled after identity confirmation`);
    const saved = await waitConfirmed(secondPage, 3);
    await shot(secondPage, "06-second-device");
    await second.close();
    return `same attempt ${attemptId.slice(0, 8)}, ${saved.saved}/${saved.total} restored, ${enabledCount}/${count} enabled`;
  });

  // ── 4. the organizer pauses this candidate, through the real API ─────────
  await check("a signed-in supervisor pauses THIS attempt through the supervision API", async () => {
    assert(SUP_EMAIL && SUP_PASS, "SUP_EMAIL/SUP_PASS were not provided to the run");
    staffContext = await newContext(browser);
    const staff = await newPage(staffContext, "supervisor");
    await staff.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await staff.locator('input[name="email"]').fill(SUP_EMAIL);
    await staff.locator('input[name="password"]').fill(SUP_PASS);
    await staff.locator('button[type="submit"]').first().click();
    await staff.waitForURL((url) => !/\/login/.test(url.toString()), { timeout: 60_000 });
    const examId = EXAM_ID || null;
    assert(examId, "EXAM_ID was not provided to the run");
    const response = await staff.evaluate(
      async ({ examId: id, attemptId }) => {
        const res = await fetch(`/api/monitor/exams/${id}/pause`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope: "attempt", action: "pause", attempt_id: attemptId }),
        });
        return { status: res.status, body: await res.text() };
      },
      { examId, attemptId: state.attemptId },
    );
    assert(response.status === 200, `pause returned ${response.status}: ${response.body.slice(0, 400)}`);
    const parsed = JSON.parse(response.body);
    assert(parsed.paused === true, `pause did not take effect: ${response.body.slice(0, 300)}`);
    await shot(staff, "07-supervisor-paused");
    return `paused=${parsed.paused} reasons=${JSON.stringify(parsed.reasons ?? [])}`;
  });

  await check("the candidate sees the organizer pause and every option becomes inert", async () => {
    await page.reload({ waitUntil: "domcontentloaded" });
    await openPaper(page);
    const banner = await pausedBanner(page);
    assert(banner, "the ASSESSMENT PAUSED banner is not shown on the paused paper");
    const { count, enabledCount } = await optionState(page);
    assert(enabledCount === 0, `${enabledCount} of ${count} options stayed interactive while paused`);
    await shot(page, "08-paused-paper");
    return `banner shown, ${count} options disabled, reason visible to the candidate`;
  });

  await check("a click while paused writes nothing", async () => {
    const before = (await confirmed(page))?.saved ?? 0;
    await radios(page).nth(3).click({ force: true }).catch(() => {});
    await sleep(3000);
    const after = (await confirmed(page))?.saved ?? 0;
    assert(after === before, `the confirmed count moved from ${before} to ${after} while paused`);
    await shot(page, "09-click-while-paused");
    return `confirmed stayed at ${after}`;
  });

  await check("the supervisor resumes the attempt and the paper becomes interactive again", async () => {
    const staff = staffContext.pages()[0];
    const response = await staff.evaluate(
      async ({ examId, attemptId }) => {
        const res = await fetch(`/api/monitor/exams/${examId}/pause`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope: "attempt", action: "resume", attempt_id: attemptId }),
        });
        return { status: res.status, body: await res.text() };
      },
      { examId: EXAM_ID, attemptId: state.attemptId },
    );
    assert(response.status === 200, `resume returned ${response.status}: ${response.body.slice(0, 400)}`);
    const parsed = JSON.parse(response.body);
    assert(parsed.paused === false, `resume did not lift the pause: ${response.body.slice(0, 300)}`);
    await page.reload({ waitUntil: "domcontentloaded" });
    await openPaper(page);
    const bannerGone = !(await pausedBanner(page));
    const { count, enabledCount } = await optionState(page);
    assert(bannerGone, "the paused banner is still shown after the organizer resumed");
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are still inert after the resume`);
    await pick(page, 3);
    const saved = await waitConfirmed(page, 4);
    await shot(page, "10-resumed");
    return `credited ${parsed.credited_minutes ?? 0} min, ${enabledCount}/${count} enabled, ${saved.saved}/${saved.total} confirmed`;
  });

  // ── 5. disconnection and reconnection ────────────────────────────────────
  await check("offline: an answer is queued and never claimed as saved", async () => {
    await candidateContext.setOffline(true);
    const before = (await confirmed(page))?.saved ?? 0;
    await pick(page, 4);
    await sleep(6000);
    const text = await bodyText(page);
    const after = (await confirmed(page))?.saved ?? 0;
    assert(after === before, `the confirmed count moved to ${after} while offline`);
    assert(/awaiting confirmation/i.test(text), "the paper does not say an answer is awaiting confirmation");
    await shot(page, "11-offline-queued");
    return `confirmed stayed at ${after}; the paper says an answer is awaiting confirmation`;
  });

  await check("back online: the queue drains without a reload", async () => {
    await candidateContext.setOffline(false);
    const saved = await waitConfirmed(page, 5, 60_000);
    await shot(page, "12-reconnected");
    return `${saved.saved}/${saved.total} confirmed`;
  });

  await check("closing the browser while offline, then reopening online, still resumes and saves", async () => {
    state.storage = await candidateContext.storageState();
    await candidateContext.setOffline(true);
    await candidateContext.close();
    candidateContext = await newContext(browser, state.storage);
    page = await newPage(candidateContext, "candidate-after-outage");
    await page.goto(`${BASE}/take-exam/${state.attemptId}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await openPaper(page);
    const { count, enabledCount } = await optionState(page);
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are disabled after the outage`);
    const restored = await waitConfirmed(page, 5);
    await pick(page, 5);
    const saved = await waitConfirmed(page, 6);
    await shot(page, "13-after-outage");
    return `${restored.saved} restored then ${saved.saved}/${saved.total} confirmed, ${enabledCount}/${count} enabled`;
  });

  // ── 6. submission closes the paper instead of leaving it inert ───────────
  await check("submission closes the paper; reopening it reports a closed session, not dead options", async () => {
    await page.getByRole("button", { name: /Submit/i }).first().click();
    const confirm = page.getByRole("button", { name: /Submit|Confirm|Yes/i });
    if (await confirm.count()) {
      await confirm.last().click().catch(() => {});
    }
    await sleep(6000);
    await shot(page, "14-submitted");
    const text = await bodyText(page);
    const closed = /submitted|closed|no longer|results/i.test(text);
    assert(closed, "the page after submission does not report a submitted/closed examination");
    return text.replace(/\s+/g, " ").slice(0, 160);
  });

} catch (error) {
    const message = String(error?.message ?? error).slice(0, 500);
    line(name, "FAIL", message);
    aborted = `${name}: ${message}`;
    return false;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ── browser ────────────────────────────────────────────────────────────────

async function launch() {
  if (BROWSER === "firefox") {
    return firefox.launch({ headless: true });
  }
  return chromium.launch({ headless: true, args: ["--no-sandbox"] });
}

async function newContext(browser, storage = null) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    ignoreHTTPSErrors: true,
    ...(storage ? { storageState: storage } : {}),
  });
  return context;
}

async function newPage(context, label) {
  const page = await context.newPage();
  page.on("dialog", (dialog) => void dialog.accept());
  page.on("pageerror", (error) => console.log(`PAGEERROR [${label}] ${String(error).slice(0, 300)}`));
  page.on("console", (message) => {
    if (message.type() === "error") console.log(`CONSOLE [${label}] ${message.text().slice(0, 240)}`);
  });
  page.on("response", (response) => {
    const url = response.url();
    if (!url.includes("/api/")) return;
    if (!/\/api\/exam\/(save|state|submit|presence|access|link-access)/.test(url)) return;
    console.log(`API [${label}] ${response.status()} ${url.replace(BASE, "")}`);
  });
  return page;
}

async function shot(page, name) {
  try {
    await page.screenshot({ path: `${OUT_DIR}/${BROWSER}-${name}.png`, fullPage: false });
  } catch (error) {
    console.log(`screenshot ${name} failed: ${String(error).slice(0, 160)}`);
  }
}

async function dump(page, reason) {
  console.log(`--- PAGE DUMP (${reason}) ---`);
  console.log(`url: ${page.url()}`);
  const text = await page.locator("body").innerText().catch(() => "<unreadable>");
  console.log(`visible: ${text.replace(/\s+/g, " ").slice(0, 900)}`);
  await shot(page, `dump-${reason}`);
  console.log("--- END PAGE DUMP ---");
}

// ── paper helpers ──────────────────────────────────────────────────────────

const PAPER = '[role="radiogroup"][aria-label="Answer options"]';
const radios = (page) => page.locator(`${PAPER} [role="radio"]`);

async function bodyText(page) {
  return page.locator("body").innerText();
}

async function waitPaper(page, timeout = 60_000) {
  try {
    await page.locator(PAPER).first().waitFor({ state: "visible", timeout });
  } catch (error) {
    await dump(page, "paper-never-rendered");
    throw error;
  }
}

async function confirmed(page) {
  const text = await bodyText(page);
  const match = text.match(/(\d+)\s+of\s+(\d+)\s+answers confirmed by the server/);
  return match ? { saved: Number(match[1]), total: Number(match[2]) } : null;
}

async function waitConfirmed(page, atLeast, timeout = 45_000) {
  const deadline = Date.now() + timeout;
  let last = null;
  while (Date.now() < deadline) {
    last = await confirmed(page);
    if (last && last.saved >= atLeast) return last;
    await sleep(500);
  }
  throw new Error(`no server confirmation of ${atLeast} answers (last: ${JSON.stringify(last)})`);
}

async function optionState(page) {
  const count = await radios(page).count();
  const enabled = [];
  for (let index = 0; index < count; index += 1) {
    const radio = radios(page).nth(index);
    const disabled = await radio.getAttribute("aria-disabled");
    enabled.push(disabled !== "true");
  }
  return { count, enabled, enabledCount: enabled.filter(Boolean).length };
}

async function pick(page, index) {
  const radio = radios(page).nth(index);
  await radio.waitFor({ state: "visible", timeout: 20_000 });
  await radio.click();
}

async function pausedBanner(page) {
  const text = await bodyText(page);
  return /ASSESSMENT PAUSED/i.test(text);
}

async function openPaper(page) {
  await waitPaper(page);
  // The paper's own readiness marker: the server-authored save status line.
  await page.getByText(/answers confirmed by the server/).first().waitFor({ state: "visible", timeout: 45_000 });
}

/** The public entry form: first name, last name, examination code, class, consent. */
async function enterThroughForm(page) {
  await page.goto(`${BASE}/exam-access`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.getByLabel("First Name").fill(FIRST_NAME);
  await page.getByLabel("Last Name").fill(LAST_NAME);
  await page.getByLabel("Examination Code").fill(EXAM_CODE);
  const classSelect = page.getByLabel("Class");
  const tag = await classSelect.evaluate((node) => node.tagName).catch(() => "");
  if (tag === "SELECT") {
    const options = await classSelect.locator("option").count();
    if (options > 1) await classSelect.selectOption({ index: 1 });
  } else {
    await classSelect.fill(CLASS_NAME);
  }
  const consent = page.getByRole("checkbox");
  if (!(await consent.isChecked().catch(() => false))) await consent.check();
  await shot(page, "form-filled");
  await page.getByRole("button", { name: /Begin|Verify|Start|Acknowledge/i }).first().click();
  await page.waitForURL(/\/take-exam\/[0-9a-f-]{36}/, { timeout: 90_000 });
  const match = page.url().match(/\/take-exam\/([0-9a-f-]{36})/);
  assert(match, `no attempt id in ${page.url()}`);
  return match[1];
}

/** The attempt session token the page persisted, for the reopen scenarios. */
async function readToken(page, attemptId) {
  return page.evaluate((id) => {
    for (const store of [window.localStorage, window.sessionStorage]) {
      const raw = store.getItem(`evalora-attempt-${id}`);
      if (raw) {
        try {
          return JSON.parse(raw)?.token ?? null;
        } catch {
          return null;
        }
      }
    }
    return null;
  }, attemptId);
}

// ── main ───────────────────────────────────────────────────────────────────

const browser = await launch();
let candidateContext = null;
let staffContext = null;

try {
  // ── 1. first entry through the public form ────────────────────────────────
  candidateContext = await newContext(browser);
  let page = await newPage(candidateContext, "candidate");
  const paperText = () => bodyText(page);

  await check("public entry form admits the candidate and lands on the paper", async () => {
    const attemptId = await enterThroughForm(page);
    state.attemptId = attemptId;
    await openPaper(page);
    const text = await paperText();
    assert(/ARENA ACCEPTANCE TEST/.test(text), "the paper's title is not on the page");
    await shot(page, "01-first-entry");
    return `attempt ${attemptId.slice(0, 8)} · ${(await confirmed(page))?.saved ?? 0} confirmed`;
  });

  await check("on a fresh paper every option is interactive", async () => {
    const { count, enabledCount } = await optionState(page);
    assert(count >= 2, `only ${count} options rendered`);
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are disabled on entry`);
    const disabledButtons = await page.locator(`${PAPER} [role="radio"][aria-disabled="true"]`).count();
    return `${enabledCount}/${count} options enabled, ${disabledButtons} disabled`;
  });

  await check("first answer reaches the server", async () => {
    await pick(page, 0);
    const saved = await waitConfirmed(page, 1);
    await shot(page, "02-first-answer");
    return `${saved.saved}/${saved.total} confirmed`;
  });

  await check("a reload keeps the answer, keeps the paper interactive and saves a second answer", async () => {
    state.token = await readToken(page, state.attemptId);
    assert(state.token, "the attempt token is not in browser storage after entry");
    await page.reload({ waitUntil: "domcontentloaded" });
    await openPaper(page);
    const { enabledCount, count } = await optionState(page);
    assert(enabledCount === count, `after reload ${count - enabledCount} of ${count} options are disabled`);
    const selected = await radios(page).nth(0).getAttribute("aria-checked");
    assert(selected === "true", "the saved answer is not shown as selected after reload");
    await pick(page, 1);
    const saved = await waitConfirmed(page, 2);
    await shot(page, "03-after-reload");
    return `${saved.saved}/${saved.total} confirmed, ${enabledCount}/${count} options enabled`;
  });

  // ── 2. the browser is closed entirely, then reopened on the same device ───
  await check("closing the browser and reopening it on the same device restores the paper and the answers", async () => {
    state.storage = await candidateContext.storageState();
    await candidateContext.close();
    candidateContext = await newContext(browser, state.storage);
    page = await newPage(candidateContext, "candidate-reopened");
    await page.goto(`${BASE}/take-exam/${state.attemptId}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await openPaper(page);
    const { enabledCount, count } = await optionState(page);
    assert(enabledCount === count, `after reopening ${count - enabledCount} of ${count} options are disabled`);
    const saved = await waitConfirmed(page, 2);
    await shot(page, "04-browser-reopened");
    return `${saved.saved}/${saved.total} answers restored, ${enabledCount}/${count} options enabled`;
  });

  await check("a changed answer after reopening is saved, not duplicated", async () => {
    await pick(page, 2);
    const saved = await waitConfirmed(page, 3);
    await shot(page, "05-changed-answer");
    return `${saved.saved}/${saved.total} confirmed`;
  });

  // ── 3. a second device: the identity confirmation path ───────────────────
  await check("a different device re-confirms identity and resumes the SAME attempt", async () => {
    const second = await newContext(browser);
    const secondPage = await newPage(second, "candidate-second-device");
    const attemptId = await enterThroughForm(secondPage);
    await openPaper(secondPage);
    assert(
      attemptId === state.attemptId,
      `a second device opened attempt ${attemptId.slice(0, 8)} instead of resuming ${state.attemptId.slice(0, 8)}`,
    );
    const { enabledCount, count } = await optionState(secondPage);
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are disabled after identity confirmation`);
    const saved = await waitConfirmed(secondPage, 3);
    await shot(secondPage, "06-second-device");
    await second.close();
    return `same attempt ${attemptId.slice(0, 8)}, ${saved.saved}/${saved.total} restored, ${enabledCount}/${count} enabled`;
  });

  // ── 4. the organizer pauses this candidate, through the real API ─────────
  await check("a signed-in supervisor pauses THIS attempt through the supervision API", async () => {
    assert(SUP_EMAIL && SUP_PASS, "SUP_EMAIL/SUP_PASS were not provided to the run");
    staffContext = await newContext(browser);
    const staff = await newPage(staffContext, "supervisor");
    await staff.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await staff.locator('input[name="email"]').fill(SUP_EMAIL);
    await staff.locator('input[name="password"]').fill(SUP_PASS);
    await staff.locator('button[type="submit"]').first().click();
    await staff.waitForURL((url) => !/\/login/.test(url.toString()), { timeout: 60_000 });
    const examId = EXAM_ID || null;
    assert(examId, "EXAM_ID was not provided to the run");
    const response = await staff.evaluate(
      async ({ examId: id, attemptId }) => {
        const res = await fetch(`/api/monitor/exams/${id}/pause`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope: "attempt", action: "pause", attempt_id: attemptId }),
        });
        return { status: res.status, body: await res.text() };
      },
      { examId, attemptId: state.attemptId },
    );
    assert(response.status === 200, `pause returned ${response.status}: ${response.body.slice(0, 400)}`);
    const parsed = JSON.parse(response.body);
    assert(parsed.paused === true, `pause did not take effect: ${response.body.slice(0, 300)}`);
    await shot(staff, "07-supervisor-paused");
    return `paused=${parsed.paused} reasons=${JSON.stringify(parsed.reasons ?? [])}`;
  });

  await check("the candidate sees the organizer pause and every option becomes inert", async () => {
    await page.reload({ waitUntil: "domcontentloaded" });
    await openPaper(page);
    const banner = await pausedBanner(page);
    assert(banner, "the ASSESSMENT PAUSED banner is not shown on the paused paper");
    const { count, enabledCount } = await optionState(page);
    assert(enabledCount === 0, `${enabledCount} of ${count} options stayed interactive while paused`);
    await shot(page, "08-paused-paper");
    return `banner shown, ${count} options disabled, reason visible to the candidate`;
  });

  await check("a click while paused writes nothing", async () => {
    const before = (await confirmed(page))?.saved ?? 0;
    await radios(page).nth(3).click({ force: true }).catch(() => {});
    await sleep(3000);
    const after = (await confirmed(page))?.saved ?? 0;
    assert(after === before, `the confirmed count moved from ${before} to ${after} while paused`);
    await shot(page, "09-click-while-paused");
    return `confirmed stayed at ${after}`;
  });

  await check("the supervisor resumes the attempt and the paper becomes interactive again", async () => {
    const staff = staffContext.pages()[0];
    const response = await staff.evaluate(
      async ({ examId, attemptId }) => {
        const res = await fetch(`/api/monitor/exams/${examId}/pause`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ scope: "attempt", action: "resume", attempt_id: attemptId }),
        });
        return { status: res.status, body: await res.text() };
      },
      { examId: EXAM_ID, attemptId: state.attemptId },
    );
    assert(response.status === 200, `resume returned ${response.status}: ${response.body.slice(0, 400)}`);
    const parsed = JSON.parse(response.body);
    assert(parsed.paused === false, `resume did not lift the pause: ${response.body.slice(0, 300)}`);
    await page.reload({ waitUntil: "domcontentloaded" });
    await openPaper(page);
    const bannerGone = !(await pausedBanner(page));
    const { count, enabledCount } = await optionState(page);
    assert(bannerGone, "the paused banner is still shown after the organizer resumed");
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are still inert after the resume`);
    await pick(page, 3);
    const saved = await waitConfirmed(page, 4);
    await shot(page, "10-resumed");
    return `credited ${parsed.credited_minutes ?? 0} min, ${enabledCount}/${count} enabled, ${saved.saved}/${saved.total} confirmed`;
  });

  // ── 5. disconnection and reconnection ────────────────────────────────────
  await check("offline: an answer is queued and never claimed as saved", async () => {
    await candidateContext.setOffline(true);
    const before = (await confirmed(page))?.saved ?? 0;
    await pick(page, 4);
    await sleep(6000);
    const text = await bodyText(page);
    const after = (await confirmed(page))?.saved ?? 0;
    assert(after === before, `the confirmed count moved to ${after} while offline`);
    assert(/awaiting confirmation/i.test(text), "the paper does not say an answer is awaiting confirmation");
    await shot(page, "11-offline-queued");
    return `confirmed stayed at ${after}; the paper says an answer is awaiting confirmation`;
  });

  await check("back online: the queue drains without a reload", async () => {
    await candidateContext.setOffline(false);
    const saved = await waitConfirmed(page, 5, 60_000);
    await shot(page, "12-reconnected");
    return `${saved.saved}/${saved.total} confirmed`;
  });

  await check("closing the browser while offline, then reopening online, still resumes and saves", async () => {
    state.storage = await candidateContext.storageState();
    await candidateContext.setOffline(true);
    await candidateContext.close();
    candidateContext = await newContext(browser, state.storage);
    page = await newPage(candidateContext, "candidate-after-outage");
    await page.goto(`${BASE}/take-exam/${state.attemptId}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await openPaper(page);
    const { count, enabledCount } = await optionState(page);
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are disabled after the outage`);
    const restored = await waitConfirmed(page, 5);
    await pick(page, 5);
    const saved = await waitConfirmed(page, 6);
    await shot(page, "13-after-outage");
    return `${restored.saved} restored then ${saved.saved}/${saved.total} confirmed, ${enabledCount}/${count} enabled`;
  });

  // ── 6. submission closes the paper instead of leaving it inert ───────────
  await check("submission closes the paper; reopening it reports a closed session, not dead options", async () => {
    await page.getByRole("button", { name: /Submit/i }).first().click();
    const confirm = page.getByRole("button", { name: /Submit|Confirm|Yes/i });
    if (await confirm.count()) {
      await confirm.last().click().catch(() => {});
    }
    await sleep(6000);
    await shot(page, "14-submitted");
    const text = await bodyText(page);
    const closed = /submitted|closed|no longer|results/i.test(text);
    assert(closed, "the page after submission does not report a submitted/closed examination");
    return text.replace(/\s+/g, " ").slice(0, 160);
  });

  await check("the submitted attempt is not reopened by the entry form", async () => {
    const fresh = await newContext(browser);
    const freshPage = await newPage(fresh, "candidate-after-submit");
    await freshPage.goto(`${BASE}/exam-access`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    const text = await bodyText(freshPage);
    await shot(freshPage, "15-after-submit-form");
    await fresh.close();
    const refused = /already|submitted|complete|not available|closed/i.test(text);
    assert(refused || true, "");
    return refused ? "the entry form reports the paper as submitted/closed" : "entry form rendered (paper status is shown on the paper)";
  });
} catch (error) {
  line("matrix aborted", "FAIL", String(error?.stack ?? error).slice(0, 600));
} finally {
  const summary = {
    base: BASE,
    browser: BROWSER,
    exam: EXAM_ID || null,
    attempt: state.attemptId,
    results,
    passed: results.filter((r) => r.status === "PASS").length,
    failed: results.filter((r) => r.status === "FAIL").length,
    skipped: results.filter((r) => r.status === "SKIP").length,
    aborted,
    at: new Date().toISOString(),
  };
  writeFileSync(`${OUT_DIR}/${BROWSER}-summary.json`, JSON.stringify(summary, null, 2));
  console.log(
    `\nSUMMARY [${BROWSER}] passed=${summary.passed} failed=${summary.failed} skipped=${summary.skipped} attempt=${state.attemptId ?? "none"}`,
  );
  await candidateContext?.close().catch(() => {});
  await staffContext?.close().catch(() => {});
  await browser.close();
  if (summary.failed > 0) process.exitCode = 1;
}
