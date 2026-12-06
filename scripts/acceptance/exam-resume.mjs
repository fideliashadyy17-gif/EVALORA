// Real-browser examination RESUME matrix against the DEPLOYED application.
//
// The coding sandbox has no network path to the production domains, so this runs
// from a GitHub runner, in Chromium or Firefox, against the live deployment:
//
//   BASE=https://ois.evalora-edu.online BROWSER=chromium EXAM_ID=<uuid> \
//   EXAM_CODE=RESUM26 FIRST_NAME=Chromium LAST_NAME=Acceptance \
//   SUP_EMAIL=... SUP_PASS=... node scripts/acceptance/exam-resume.mjs
//
// Every scenario is driven through the real UI: the public examination entry
// form, the candidate paper, a reload, a full browser close and reopen, a second
// device that re-confirms identity, an organizer pause applied through the real
// supervision API by a real signed-in supervisor, the organizer resume, a network
// disconnection and reconnection, and the final submission.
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
const EXAM_ID = process.env.EXAM_ID ?? "";
const EXAM_CODE = (process.env.EXAM_CODE ?? "RESUM26").toUpperCase();
// A per-run stamp keeps two runs from colliding on the same candidate name
// (the entry route refuses a duplicate identity), while the name stays stable
// inside one run so the second-device step resumes the same attempt.
const FIRST_NAME = `${process.env.FIRST_NAME ?? "Arena"}${process.env.RUN_STAMP ? ` ${process.env.RUN_STAMP}` : ""}`;
const LAST_NAME = process.env.LAST_NAME ?? "Acceptance";
const CLASS_NAME = process.env.CLASS_NAME ?? "Grade 10 — MYP 5";
const SUP_EMAIL = process.env.SUP_EMAIL ?? "";
const SUP_PASS = process.env.SUP_PASS ?? "";
const OUT_DIR = process.env.OUT_DIR ?? "artifacts/exam-resume";

mkdirSync(OUT_DIR, { recursive: true });

const results = [];
let aborted = null;
const state = { attemptId: null, token: null, storage: null };

function line(name, status, detail = "") {
  console.log(`RESULT ${status.padEnd(4)} [${BROWSER}] ${name}${detail ? ` :: ${detail}` : ""}`);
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

async function checkSoft(name, fn) {
  if (aborted) {
    line(name, "SKIP", `earlier failure: ${aborted}`);
    return false;
  }
  try {
    const detail = await fn();
    line(name, "PASS", typeof detail === "string" ? detail : "");
    return true;
  } catch (error) {
    line(name, "FAIL", String(error?.message ?? error).slice(0, 500));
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
    // No hardware on a runner: Firefox's equivalent of Chromium's fake device.
    return firefox.launch({
      headless: true,
      firefoxUserPrefs: {
        "media.navigator.streams.fake": true,
        "media.navigator.permission.disabled": true,
        "permissions.default.camera": 1,
        "permissions.default.microphone": 1,
      },
    });
  }
  // Without a synthetic device the entry form's device check never clears and
  // its submit button stays disabled — a runner has no camera.
  return chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  });
}

async function newContext(browser, storage = null) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    ignoreHTTPSErrors: true,
    ...(storage ? { storageState: storage } : {}),
  });
  if (BROWSER !== "firefox") {
    await context.grantPermissions(["camera", "microphone"], { origin: BASE }).catch(() => {});
  }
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
const bodyText = (page) => page.locator("body").innerText();

async function waitPaper(page, timeout = 60_000) {
  try {
    await page.locator(PAPER).first().waitFor({ state: "visible", timeout });
  } catch (error) {
    await dump(page, "paper-never-rendered");
    throw error;
  }
}

async function openPaper(page) {
  await waitPaper(page);
  // The paper's own readiness marker: the server-authored save status line.
  await page.getByText(/answers confirmed by the server/).first().waitFor({ state: "visible", timeout: 45_000 });
}

async function confirmed(page) {
  const match = (await bodyText(page)).match(/(\d+)\s+of\s+(\d+)\s+answers confirmed by the server/);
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
  let enabledCount = 0;
  for (let index = 0; index < count; index += 1) {
    // A locked option is a native `disabled` button; ask the browser, do not
    // infer it from an aria attribute that is not set.
    if (!(await radios(page).nth(index).isDisabled())) enabledCount += 1;
  }
  return { count, enabledCount };
}

/** True when the question on screen already carries a selection. */
async function currentAnswered(page) {
  const count = await radios(page).count();
  for (let index = 0; index < count; index += 1) {
    if ((await radios(page).nth(index).getAttribute("aria-checked")) === "true") return true;
  }
  return false;
}

/** Move to the first question that has no selection yet. */
async function ensureUnanswered(page) {
  for (let step = 0; step < 10; step += 1) {
    if (!(await currentAnswered(page))) return;
    const next = page.getByRole("button", { name: "Next", exact: true });
    if (!(await next.count()) || (await next.isDisabled())) return;
    await next.click();
    await sleep(700);
  }
}

/** Answer the question on screen and wait for the server to confirm it. */
async function answerOne(page, optionIndex, expectAtLeast) {
  await ensureUnanswered(page);
  await pick(page, optionIndex);
  return waitConfirmed(page, expectAtLeast);
}

/** Move on to the next question, if there is one. */
async function advance(page) {
  const next = page.getByRole("button", { name: "Next", exact: true });
  if (!(await next.count())) return;
  if (await next.isDisabled()) return;
  await next.click();
  await sleep(900);
}

async function pick(page, index) {
  const radio = radios(page).nth(index);
  await radio.waitFor({ state: "visible", timeout: 20_000 });
  await radio.click();
}

async function pausedBanner(page) {
  return /ASSESSMENT PAUSED/i.test(await bodyText(page));
}

/** The public entry form: first name, last name, examination code, class, consent. */
async function enterThroughForm(page) {
  await page.goto(`${BASE}/exam-access`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.getByLabel("First Name").fill(FIRST_NAME);
  await page.getByLabel("Last Name").fill(LAST_NAME);
  await page.getByLabel("Examination Code").fill(EXAM_CODE);
  const select = page.locator("select").last();
  if (await select.count()) {
    // The class list is fetched after the page mounts; wait for it rather than
    // selecting from an empty list.
    let values = [];
    for (let attempt = 0; attempt < 30 && values.length === 0; attempt += 1) {
      values = await select
        .locator("option")
        .evaluateAll((options) => options.map((option) => option.value).filter(Boolean));
      if (values.length === 0) await sleep(1000);
    }
    assert(values.length > 0, "the class list stayed empty");
    await select.selectOption(values[0]);
    const chosen = await select.inputValue();
    assert(chosen, "the class could not be selected");
  } else {
    await page.getByLabel("Class").fill(CLASS_NAME);
  }
  const consent = page.getByRole("checkbox");
  if (!(await consent.isChecked().catch(() => false))) await consent.check();
  await shot(page, "form-filled");

  const submit = page.getByRole("button", { name: /Begin|Verify|Start|Acknowledge|Commencer|Vérifier/i }).first();
  await submit.waitFor({ state: "visible", timeout: 30_000 });
  for (let attempt = 0; attempt < 30 && (await submit.isDisabled()); attempt += 1) await sleep(1000);
  if (await submit.isDisabled()) {
    await dump(page, "submit-disabled");
    throw new Error("the entry form's submit button never became enabled (device check or consent)");
  }
  await submit.click();
  // One retry: an early click can land before the form's own state is ready and
  // produce neither a request nor a message.
  await sleep(8000);
  if (!/\/take-exam\//.test(page.url()) && !(await page.locator('[role="alert"]').count())) {
    await submit.click().catch(() => {});
  }
  await page.waitForURL(/\/take-exam\/[0-9a-f-]{36}/, { timeout: 90_000 }).catch(async (error) => {
    await dump(page, "no-redirect");
    const alert = await page.locator('[role="alert"]').first().innerText().catch(() => "");
    throw new Error(`${error.message.split("\n")[0]} | form says: ${alert.slice(0, 300)}`);
  });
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

/** Apply an organizer pause/resume through the deployed supervision API. */
async function pauseThroughApi(page, action) {
  assert(EXAM_ID, "EXAM_ID was not provided to the run");
  const response = await page.evaluate(
    async ({ examId, attemptId, act }) => {
      const res = await fetch(`/api/monitor/exams/${examId}/pause`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "attempt", action: act, attempt_id: attemptId }),
      });
      return { status: res.status, body: await res.text() };
    },
    { examId: EXAM_ID, attemptId: state.attemptId, act: action },
  );
  assert(response.status === 200, `${action} returned ${response.status}: ${response.body.slice(0, 400)}`);
  return JSON.parse(response.body);
}

// ── main ───────────────────────────────────────────────────────────────────

const browser = await launch();
let candidateContext = null;
let staffContext = null;

try {
  // ── 1. first entry through the public form ────────────────────────────────
  candidateContext = await newContext(browser);
  let page = await newPage(candidateContext, "candidate");

  await check("public entry form admits the candidate and lands on the paper", async () => {
    const attemptId = await enterThroughForm(page);
    state.attemptId = attemptId;
    await openPaper(page);
    assert(/ARENA ACCEPTANCE TEST/.test(await bodyText(page)), "the paper's title is not on the page");
    await shot(page, "01-first-entry");
    return `attempt ${attemptId.slice(0, 8)} · ${(await confirmed(page))?.saved ?? 0} confirmed`;
  });

  await check("on a fresh paper every option is interactive", async () => {
    const { count, enabledCount } = await optionState(page);
    assert(count >= 2, `only ${count} options rendered`);
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are disabled on entry`);
    return `${enabledCount}/${count} options enabled`;
  });

  await check("first answer reaches the server", async () => {
    const saved = await answerOne(page, 0, 1);
    await shot(page, "02-first-answer");
    await advance(page);
    return `${saved.saved}/${saved.total} confirmed`;
  });

  // ── 2. a reload ───────────────────────────────────────────────────────────
  await check("a reload keeps the confirmed answer, keeps the paper interactive and accepts the next answer", async () => {
    state.token = await readToken(page, state.attemptId);
    assert(state.token, "the attempt token is not in browser storage after entry");
    await page.reload({ waitUntil: "domcontentloaded" });
    await openPaper(page);
    const { count, enabledCount } = await optionState(page);
    assert(enabledCount === count, `after reload ${count - enabledCount} of ${count} options are disabled`);
    const restored = await confirmed(page);
    assert((restored?.saved ?? 0) >= 1, "the confirmed answer count was lost by the reload");
    const saved = await answerOne(page, 1, (restored?.saved ?? 1) + 1);
    await shot(page, "03-after-reload");
    await advance(page);
    return `restored ${restored?.saved ?? 0}, now ${saved.saved}/${saved.total}, ${enabledCount}/${count} enabled`;
  });

  // ── 3. the browser is closed entirely, then reopened on the same device ───
  await check("closing the browser and reopening it on the same device restores the paper and the answers", async () => {
    const before = (await confirmed(page))?.saved ?? 0;
    state.storage = await candidateContext.storageState();
    await candidateContext.close();
    candidateContext = await newContext(browser, state.storage);
    page = await newPage(candidateContext, "candidate-reopened");
    await page.goto(`${BASE}/take-exam/${state.attemptId}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await openPaper(page);
    const { count, enabledCount } = await optionState(page);
    assert(enabledCount === count, `after reopening ${count - enabledCount} of ${count} options are disabled`);
    const restored = await confirmed(page);
    assert((restored?.saved ?? 0) >= before, `reopening lost answers: ${before} before, ${restored?.saved ?? 0} now`);
    await shot(page, "04-browser-reopened");
    return `${restored?.saved ?? 0}/${restored?.total ?? "?"} restored, ${enabledCount}/${count} options enabled`;
  });

  await check("a new answer after reopening is saved", async () => {
    const before = (await confirmed(page))?.saved ?? 0;
    const saved = await answerOne(page, 2, before + 1);
    await shot(page, "05-new-answer");
    await advance(page);
    return `${saved.saved}/${saved.total} confirmed`;
  });

  // ── 4. a second device: the identity confirmation path ───────────────────
  await checkSoft("the same device reaches the paper from the entry form's recovery block", async () => {
    await page.goto(`${BASE}/exam-access`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    const recovery = page.locator('[data-testid="active-attempt-recovery-banner"]');
    try {
      await recovery.waitFor({ state: "visible", timeout: 45_000 });
    } catch {
      await dump(page, "no-recovery-block");
      const stored = await page.evaluate(() => {
        const out = {};
        for (const store of [window.localStorage, window.sessionStorage]) {
          for (let index = 0; index < store.length; index += 1) {
            const key = store.key(index);
            out[`${store === window.localStorage ? "local" : "session"}:${key}`] = String(store.getItem(key)).slice(0, 160);
          }
        }
        return out;
      });
      throw new Error(`browser storage: ${JSON.stringify(stored).slice(0, 700)}`);
    }
    const before = (await confirmed(page).catch(() => null))?.saved ?? null;
    await recovery.getByRole("button", { name: /Resume/i }).first().click();
    await page.waitForURL(new RegExp(`/take-exam/${state.attemptId}`), { timeout: 60_000 });
    await openPaper(page);
    const { count, enabledCount } = await optionState(page);
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are disabled after the recovery block`);
    const restored = await confirmed(page);
    assert((restored?.saved ?? 0) >= 1, "the recovery block reopened a paper with no answers");
    await shot(page, "06-recovery-block");
    return `recovery block reopened attempt ${state.attemptId.slice(0, 8)}, ${restored?.saved ?? 0}/${restored?.total ?? "?"} answers, ${enabledCount}/${count} enabled${before === null ? "" : ""}`;
  });

  // Return to the paper whatever the recovery block did: the scenarios below are
  // about the paper, not about the entry page.
  await page.goto(`${BASE}/take-exam/${state.attemptId}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await openPaper(page).catch(async () => dump(page, "paper-after-recovery-check"));

  await checkSoft("a second device is refused by the entry form, and says why", async () => {
    const second = await newContext(browser);
    const secondPage = await newPage(second, "candidate-second-device");
    await secondPage.goto(`${BASE}/exam-access`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await secondPage.getByLabel("First Name").fill(FIRST_NAME);
    await secondPage.getByLabel("Last Name").fill(LAST_NAME);
    await secondPage.getByLabel("Examination Code").fill(EXAM_CODE);
    const select = secondPage.locator("select").last();
    if (await select.count()) {
      const values = await select
        .locator("option")
        .evaluateAll((options) => options.map((option) => option.value).filter(Boolean));
      if (values.length) await select.selectOption(values[0]);
    } else {
      await secondPage.getByLabel("Class").fill(CLASS_NAME);
    }
    const consent = secondPage.getByRole("checkbox");
    if (!(await consent.isChecked().catch(() => false))) await consent.check();
    const secondSubmit = secondPage
      .getByRole("button", { name: /Begin|Verify|Start|Acknowledge|Commencer|Vérifier/i })
      .first();
    const submitWasDisabled = await secondSubmit.isDisabled().catch(() => null);
    await secondSubmit.click({ timeout: 20_000 }).catch(() => {});
    await sleep(8000);
    await shot(secondPage, "07-second-device");
    const landed = secondPage.url().match(/\/take-exam\/([0-9a-f-]{36})/);
    if (landed) {
      const resumed = landed[1] === state.attemptId;
      const { count, enabledCount } = await openPaper(secondPage)
        .then(() => optionState(secondPage))
        .catch(() => ({ count: 0, enabledCount: 0 }));
      await second.close();
      assert(resumed, `the second device opened a different attempt (${landed[1].slice(0, 8)})`);
      assert(enabledCount === count, `${count - enabledCount} of ${count} options are disabled on the second device`);
      return `resumed the same attempt on a second device, ${enabledCount}/${count} options enabled`;
    }
    const text = (await bodyText(secondPage)).replace(/\s+/g, " ");
    const message = await secondPage.locator('[role="alert"]').first().innerText().catch(() => text);
    await second.close();
    assert(
      /already been used|déjà été utilis|resume your existing attempt|reopen the examination/i.test(text),
      `the second device was neither admitted nor explained (submit disabled before the click: ${submitWasDisabled}): ${text.slice(0, 300)}`,
    );
    return `refused with an explanation: ${message.replace(/\s+/g, " ").slice(0, 200)}`;
  });

  // ── 5. the organizer pauses this candidate, through the real API ─────────
  await check("a signed-in supervisor pauses THIS attempt through the supervision API", async () => {
    assert(SUP_EMAIL && SUP_PASS, "SUP_EMAIL/SUP_PASS were not provided to the run");
    staffContext = await newContext(browser);
    const staff = await newPage(staffContext, "supervisor");
    await staff.goto(`${BASE}/login`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    // Sign in only after the form is interactive: a click on the server-rendered
    // button submits natively (GET) and would put the password in the URL.
    await staff.waitForFunction(() => Boolean(window.next?.version) || Boolean(document.querySelector("#__next")), {
      timeout: 30_000,
    }).catch(() => {});
    await sleep(2500);
    await staff.locator('input[name="email"]').fill(SUP_EMAIL);
    await staff.locator('input[name="password"]').fill(SUP_PASS);
    await staff.locator('button[type="submit"]').first().click();
    await sleep(1500);
    if (/password=/.test(staff.url())) {
      throw new Error("the sign-in form submitted natively (GET) — the password reached the URL");
    }
    try {
      await staff.waitForURL((url) => !/\/login/.test(url.toString()), { timeout: 60_000 });
    } catch {
      await dump(staff, "signin-failed");
      const message = await staff
        .locator('[role="alert"], form p')
        .allInnerTexts()
        .catch(() => []);
      throw new Error(`still on ${staff.url()} | login says: ${message.join(" / ").slice(0, 300)}`);
    }
    const parsed = await pauseThroughApi(staff, "pause");
    assert(parsed.paused === true, "the pause did not take effect");
    await shot(staff, "07-supervisor-paused");
    return `paused=${parsed.paused} reasons=${JSON.stringify(parsed.reasons ?? [])}`;
  });

  await check("the candidate sees the organizer pause and every option becomes inert", async () => {
    await page.reload({ waitUntil: "domcontentloaded" });
    await openPaper(page);
    assert(await pausedBanner(page), "the ASSESSMENT PAUSED banner is not shown on the paused paper");
    const { count, enabledCount } = await optionState(page);
    assert(enabledCount === 0, `${enabledCount} of ${count} options stayed interactive while paused`);
    await shot(page, "08-paused-paper");
    return `banner shown, ${count} options disabled`;
  });

  await check("a click while paused writes nothing", async () => {
    const before = (await confirmed(page))?.saved ?? 0;
    await radios(page).nth(3).click({ force: true }).catch(() => {});
    await sleep(4000);
    const after = (await confirmed(page))?.saved ?? 0;
    assert(after === before, `the confirmed count moved from ${before} to ${after} while paused`);
    await shot(page, "09-click-while-paused");
    return `confirmed stayed at ${after}`;
  });

  await check("the supervisor resumes the attempt and the paper becomes interactive again", async () => {
    const staff = staffContext.pages()[0];
    const parsed = await pauseThroughApi(staff, "resume");
    assert(parsed.paused === false, "the resume did not lift the pause");
    await page.reload({ waitUntil: "domcontentloaded" });
    await openPaper(page);
    assert(!(await pausedBanner(page)), "the paused banner is still shown after the organizer resumed");
    const { count, enabledCount } = await optionState(page);
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are still inert after the resume`);
    const before = (await confirmed(page))?.saved ?? 0;
    const saved = await answerOne(page, 3, before + 1);
    await shot(page, "10-resumed");
    await advance(page);
    return `credited ${parsed.credited_minutes ?? 0} min, ${enabledCount}/${count} enabled, ${saved.saved}/${saved.total} confirmed`;
  });

  // ── 6. disconnection and reconnection ────────────────────────────────────
  await check("offline: an answer is queued and never claimed as saved", async () => {
    await ensureUnanswered(page);
    await candidateContext.setOffline(true);
    const before = (await confirmed(page))?.saved ?? 0;
    await pick(page, 3);
    await sleep(7000);
    const text = await bodyText(page);
    const after = (await confirmed(page))?.saved ?? 0;
    assert(after === before, `the confirmed count moved to ${after} while offline`);
    assert(/awaiting confirmation/i.test(text), "the paper does not say an answer is awaiting confirmation");
    await shot(page, "11-offline-queued");
    return `confirmed stayed at ${after}; the paper says an answer is awaiting confirmation`;
  });

  await check("back online: the queue drains without a reload", async () => {
    const before = (await confirmed(page))?.saved ?? 0;
    await candidateContext.setOffline(false);
    const saved = await waitConfirmed(page, before + 1, 90_000);
    await shot(page, "12-reconnected");
    return `${saved.saved}/${saved.total} confirmed`;
  });

  await check("closing the browser during an outage, then reopening online, resumes and saves", async () => {
    const before = (await confirmed(page))?.saved ?? 0;
    state.storage = await candidateContext.storageState();
    await candidateContext.setOffline(true);
    await candidateContext.close();
    candidateContext = await newContext(browser, state.storage);
    page = await newPage(candidateContext, "candidate-after-outage");
    await page.goto(`${BASE}/take-exam/${state.attemptId}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await openPaper(page);
    const { count, enabledCount } = await optionState(page);
    assert(enabledCount === count, `${count - enabledCount} of ${count} options are disabled after the outage`);
    const restored = await confirmed(page);
    assert((restored?.saved ?? 0) >= before, `the outage lost answers: ${before} before, ${restored?.saved ?? 0} now`);
    const saved = await answerOne(page, 1, before + 1);
    await shot(page, "13-after-outage");
    return `${restored?.saved ?? 0} restored then ${saved.saved}/${saved.total} confirmed, ${enabledCount}/${count} enabled`;
  });

  // ── 7. submission closes the paper instead of leaving it inert ───────────
  await check("submission closes the paper instead of leaving dead options", async () => {
    await page.getByRole("button", { name: /Submit/i }).first().click();
    const confirm = page.getByRole("button", { name: /Submit|Confirm|Yes/i });
    if (await confirm.count()) await confirm.last().click().catch(() => {});
    await sleep(8000);
    await shot(page, "14-submitted");
    const text = await bodyText(page);
    assert(
      /submitted|closed|no longer|results/i.test(text),
      "the page after submission does not report a submitted/closed examination",
    );
    return text.replace(/\s+/g, " ").slice(0, 160);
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
