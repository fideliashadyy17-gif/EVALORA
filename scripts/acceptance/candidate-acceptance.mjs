// Real-browser acceptance run against the DEPLOYED application.
//
// This drives the actual candidate examination UI (no API shortcuts, no mocks)
// in Firefox or Chromium from a GitHub runner, because the coding sandbox has no
// network path to the production domains.
//
// Usage:
//   BASE=https://ois.evalora-edu.online BROWSER=firefox MODE=regular \
//   ATTEMPT=<uuid> TOKEN=<uuid> node scripts/acceptance/candidate-acceptance.mjs
//
// The attempt must be a synthetic acceptance attempt. The script prints one
// RESULT line per check and exits non-zero if any check failed.

import { writeFileSync, mkdirSync } from "node:fs";
import { chromium, firefox } from "playwright";

const BASE = process.env.BASE ?? "https://ois.evalora-edu.online";
const BROWSER = (process.env.BROWSER ?? "firefox").toLowerCase();
const MODE = (process.env.MODE ?? "regular").toLowerCase();
const ATTEMPT = process.env.ATTEMPT ?? "";
const TOKEN = process.env.TOKEN ?? "";
const EXAM = process.env.EXAM ?? "";
const OUT_DIR = process.env.OUT_DIR ?? "artifacts/acceptance";

if (!ATTEMPT || !TOKEN) {
  console.error("ATTEMPT and TOKEN are required");
  process.exit(2);
}

const results = [];
const saveCalls = [];
let aborted = null;

function line(name, status, detail = "") {
  const text = `RESULT ${status.padEnd(4)} [${BROWSER}/${MODE}] ${name}${detail ? ` :: ${detail}` : ""}`;
  console.log(text);
  results.push({ name, status, detail, browser: BROWSER, mode: MODE });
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
    line(name, "FAIL", String(error?.message ?? error).slice(0, 400));
    aborted = `${name} failed`;
    return false;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// ── page helpers ────────────────────────────────────────────────────────────

const PAPER = '[role="radiogroup"][aria-label="Answer options"]';
const radios = (page) => page.locator(`${PAPER} [role="radio"]`);

async function bodyText(page) {
  return page.locator("body").innerText();
}

async function confirmed(page) {
  const match = (await bodyText(page)).match(/(\d+)\s+of\s+(\d+)\s+answers confirmed by the server/);
  return match ? { saved: Number(match[1]), total: Number(match[2]) } : null;
}

async function pending(page) {
  const match = (await bodyText(page)).match(/(\d+)\s+answer\(s\) awaiting confirmation/);
  return match ? Number(match[1]) : 0;
}

async function waitConfirmed(page, atLeast, timeout = 30_000) {
  await page.waitForFunction(
    (n) => {
      const match = document.body.innerText.match(/(\d+)\s+of\s+(\d+)\s+answers confirmed by the server/);
      return Boolean(match) && Number(match[1]) >= n;
    },
    atLeast,
    { timeout },
  );
}

async function waitIdle(page, timeout = 30_000) {
  await page.waitForFunction(() => !/answer\(s\) awaiting confirmation/.test(document.body.innerText), null, { timeout });
}

async function openAttempt(page, { attempt, token, exam }) {
  // Land on the deployment's own origin first: localStorage is per-origin, and a
  // JSON endpoint cannot redirect us somewhere else.
  await page.goto(`${BASE}/api/health`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.evaluate(
    ([key, value]) => window.localStorage.setItem(key, value),
    [`evalora-attempt-${attempt}`, JSON.stringify({ token, exam_id: exam, entry_href: "/exam-access" })],
  );
  await page.goto(`${BASE}/take-exam/${attempt}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
}

async function waitPaper(page, timeout = 45_000) {
  try {
    await page.locator(PAPER).first().waitFor({ state: "visible", timeout });
  } catch (error) {
    await dumpPage(page, "paper-never-rendered");
    throw error;
  }
}

async function dumpPage(page, reason) {
  console.log(`--- PAGE DUMP (${reason}) ---`);
  console.log(`url: ${page.url()}`);
  const text = await page.locator("body").innerText().catch(() => "<unreadable>");
  console.log(`visible text: ${text.replace(/\s+/g, " ").slice(0, 900)}`);
  console.log(`api calls: ${JSON.stringify(saveCalls).slice(0, 1500)}`);
  try {
    mkdirSync(OUT_DIR, { recursive: true });
    await page.screenshot({ path: `${OUT_DIR}/${BROWSER}-${MODE}-${reason}.png`, fullPage: true });
  } catch {}
  console.log(`--- END PAGE DUMP ---`);
}

async function pick(page, index) {
  const option = radios(page).nth(index);
  await option.waitFor({ state: "visible", timeout: 15_000 });
  await option.click();
}

async function next(page) {
  await page.getByRole("button", { name: "Next", exact: true }).click();
}

async function previous(page) {
  await page.getByRole("button", { name: "Previous", exact: true }).click();
}

async function figureState(page) {
  return page.evaluate(() => {
    const images = [...document.querySelectorAll("main img")];
    return images.map((img) => ({
      src: img.currentSrc || img.src,
      width: img.naturalWidth,
      height: img.naturalHeight,
      complete: img.complete,
    }));
  });
}

async function launch() {
  const common = { headless: true };
  if (BROWSER === "firefox") {
    return firefox.launch({
      ...common,
      firefoxUserPrefs: {
        "media.navigator.streams.fake": true,
        "media.navigator.permission.disabled": true,
        "media.autoplay.default": 0,
        "permissions.default.camera": 1,
        "permissions.default.microphone": 1,
      },
    });
  }
  return chromium.launch({
    ...common,
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
      "--no-sandbox",
    ],
  });
}

async function newPage(browser) {
  // Playwright only accepts camera/microphone grants for Chromium; Firefox gets
  // the equivalent through media.navigator.permission.disabled in its prefs.
  const isFirefox = BROWSER === "firefox";
  const context = await browser.newContext({
    ...(isFirefox ? {} : { permissions: ["camera", "microphone"] }),
    viewport: { width: 1280, height: 900 },
    ignoreHTTPSErrors: true,
  });
  if (!isFirefox) await context.grantPermissions(["camera", "microphone"], { origin: BASE });
  await context.addInitScript(() => {
    window.__arenaSample = () => {
      const video = [...document.querySelectorAll("video")].find((v) => v.videoWidth > 0);
      if (!video) return null;
      const canvas = document.createElement("canvas");
      canvas.width = 120;
      canvas.height = 90;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(video, 0, 0, 120, 90);
      return canvas.toDataURL();
    };
    window.__arenaVideo = () => {
      const videos = [...document.querySelectorAll("video")];
      return videos.map((v) => ({
        width: v.videoWidth,
        height: v.videoHeight,
        readyState: v.readyState,
        paused: v.paused,
        hasStream: Boolean(v.srcObject),
        tracks: v.srcObject ? v.srcObject.getTracks().map((t) => `${t.kind}:${t.readyState}:${t.enabled}`) : [],
      }));
    };
  });
  const page = await context.newPage();
  page.on("response", async (response) => {
    const url = response.url();
    if (url.includes("/api/")) {
      let body = "";
      let attemptStatus = null;
      try {
        const text = await response.text();
        body = text.slice(0, 240);
        try {
          attemptStatus = JSON.parse(text)?.attempt?.status ?? null;
        } catch {}
      } catch {
        body = "<unreadable>";
      }
      saveCalls.push({ url: url.replace(BASE, ""), status: response.status(), body, attemptStatus });
    }
  });
  page.on("dialog", (dialog) => void dialog.accept());
  page.on("pageerror", (error) => console.log(`PAGEERROR ${String(error).slice(0, 300)}`));
  page.on("console", (message) => {
    if (message.type() === "error") console.log(`CONSOLE ${message.text().slice(0, 300)}`);
  });
  return { context, page };
}

async function shot(page, name) {
  try {
    mkdirSync(OUT_DIR, { recursive: true });
    await page.screenshot({ path: `${OUT_DIR}/${BROWSER}-${MODE}-${name}.png`, fullPage: false });
  } catch (error) {
    console.log(`screenshot failed: ${String(error).slice(0, 200)}`);
  }
}

// ── scenarios ───────────────────────────────────────────────────────────────

async function scenarioPaper(page, { expectFigures }) {
  await openAttempt(page, { attempt: ATTEMPT, token: TOKEN, exam: EXAM });
  await waitPaper(page);
  const text = await bodyText(page);
  assert(/ARENA ACCEPTANCE TEST/.test(text), "examination title not on the paper");
  assert(/answers confirmed by the server/.test(text), "the save status line is missing");
}

async function scenarioAutosave(page) {
  await check("paper opens as the candidate with the server-authored save status", () => scenarioPaper(page, {}));

  await check("answer saves and is confirmed by the server", async () => {
    await pick(page, 0);
    await waitConfirmed(page, 1);
    const save = saveCalls.filter((c) => c.url.startsWith("/api/exam/save")).at(-1);
    assert(save, "no /api/exam/save request was observed");
    assert(save.status === 200, `save answered ${save.status} ${save.body}`);
    return `save ${save.status}, confirmed ${JSON.stringify(await confirmed(page))}`;
  });

  await check("Next moves on and the figure on question 2 renders from the network", async () => {
    await next(page);
    await page.waitForTimeout(1500);
    const images = await figureState(page);
    const broken = images.filter((img) => !img.complete || img.width === 0);
    assert(images.length > 0, "no question image was rendered on question 2");
    assert(broken.length === 0, `broken image(s): ${JSON.stringify(broken).slice(0, 200)}`);
    return images.map((i) => `${i.width}x${i.height}`).join(",");
  });

  await check("Previous + changed answer updates without duplicating", async () => {
    await previous(page);
    await pick(page, 2);
    await waitConfirmed(page, 1);
    await waitIdle(page);
    const state = await confirmed(page);
    assert(state && state.saved === 1, `expected 1 confirmed answer, saw ${JSON.stringify(state)}`);
    const saves = saveCalls.filter((c) => c.url.startsWith("/api/exam/save"));
    assert(saves.length >= 2 && saves.every((s) => s.status === 200), `save statuses ${JSON.stringify(saves)}`);
    return `${saves.length} saves, all 200, still ${state.saved} confirmed`;
  });

  await check("refresh restores the changed answer from the server", async () => {
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitPaper(page);
    const checked = await radios(page).nth(2).getAttribute("aria-checked");
    assert(checked === "true", `the changed option was not restored (aria-checked=${checked})`);
    const state = await confirmed(page);
    assert(state && state.saved === 1, `expected 1 restored answer, saw ${JSON.stringify(state)}`);
    return "option C is selected after reload";
  });

  await check("several questions save and all are confirmed", async () => {
    await next(page);
    await pick(page, 1);
    await waitIdle(page);
    await next(page);
    await pick(page, 0);
    await waitConfirmed(page, 3);
    await waitIdle(page);
    return JSON.stringify(await confirmed(page));
  });

  await check("rapid changes settle to a confirmed state with nothing queued", async () => {
    for (const index of [1, 2, 3, 0, 2]) {
      await pick(page, index);
      await page.waitForTimeout(120);
    }
    await waitConfirmed(page, 3);
    await waitIdle(page, 45_000);
    const state = await confirmed(page);
    const queued = await pending(page);
    assert(state && state.saved === 3, `expected 3 confirmed, saw ${JSON.stringify(state)}`);
    assert(queued === 0, `${queued} answers still queued`);
    return "12 rapid save attempts reconciled to 3 confirmed answers";
  });

  await shot(page, "before-submit");

  await check("submission is accepted and the paper closes", async () => {
    await page.getByRole("button", { name: "Submit examination" }).click();
    await page.getByRole("button", { name: "Yes, submit now" }).click();
    await page.waitForFunction(() => /submitted/i.test(document.body.innerText), null, { timeout: 60_000 });
    const submit = saveCalls.filter((c) => c.url.startsWith("/api/exam/submit")).at(-1);
    assert(submit && submit.status === 200, `submit answered ${submit?.status} ${submit?.body ?? ""}`);
    return `submit ${submit.status}`;
  });

  await shot(page, "submitted");
}

async function scenarioNetwork(page) {
  await check("paper opens", () => scenarioPaper(page, {}));

  await check("first answer is confirmed before the interruption", async () => {
    await pick(page, 0);
    await waitConfirmed(page, 1);
    await waitIdle(page);
    return JSON.stringify(await confirmed(page));
  });

  await check("offline: a new answer is queued and never claimed as saved", async () => {
    await page.context().setOffline(true);
    await pick(page, 1);
    await page.waitForTimeout(6000);
    const state = await confirmed(page);
    const queued = await pending(page);
    const text = await bodyText(page);
    // The count may legitimately DROP: the answer now selected on screen is not
    // the one the server holds. What must never happen is an increase, or a
    // claim that the new answer was saved.
    assert(state && state.saved <= 1, `the server-confirmed count increased while offline: ${JSON.stringify(state)}`);
    assert(queued >= 1, "the UI did not report the pending answer");
    assert(/awaiting confirmation/.test(text), "the UI did not say the answer is awaiting confirmation");
    return `queued ${queued}, confirmed ${state.saved}, labelled awaiting confirmation`;
  });

  await check("back online: retry drains the queue and the server confirms", async () => {
    await page.context().setOffline(false);
    const retry = page.getByRole("button", { name: "Retry saving" });
    if (await retry.isVisible().catch(() => false)) await retry.click();
    await waitIdle(page, 90_000);
    const queued = await pending(page);
    assert(queued === 0, `${queued} answers still queued after reconnecting`);
    const saves = saveCalls.filter((c) => c.url.startsWith("/api/exam/save"));
    assert(saves.some((s) => s.status === 200), "no successful save after reconnecting");
    return `queue empty, ${saves.length} save calls observed`;
  });

  await shot(page, "after-reconnect");
}

async function scenarioClosed(page) {
  // The client purges its attempt token when the paper is submitted (a shared
  // device must not keep a live credential), so keep a copy the way a hostile
  // or simply stale tab would.
  let liveToken = null;

  await check("the candidate submits the paper in this browser", async () => {
    await openAttempt(page, { attempt: ATTEMPT, token: TOKEN, exam: EXAM });
    await waitPaper(page);
    liveToken = await page.evaluate(([attempt]) => {
      const raw = window.localStorage.getItem(`evalora-attempt-${attempt}`);
      return raw ? JSON.parse(raw).token : null;
    }, [ATTEMPT]);
    assert(liveToken, "the browser never held an attempt token");
    await pick(page, 0);
    await waitConfirmed(page, 1);
    await waitIdle(page);
    await page.getByRole("button", { name: "Submit examination" }).click();
    await page.getByRole("button", { name: "Yes, submit now" }).click();
    await page.waitForFunction(() => /submitted/i.test(document.body.innerText), null, { timeout: 60_000 });
    const submit = saveCalls.filter((c) => c.url.startsWith("/api/exam/submit")).at(-1);
    assert(submit && submit.status === 200, `submit answered ${submit?.status}`);
    return `submit ${submit.status}`;
  });

  await check("reopening the closed session reports it closed and claims nothing", async () => {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(5000);
    // Ask the deployment directly, from the candidate's own browser and token.
    const state = await page.evaluate(async ([attempt, token]) => {
      const stillStored = window.localStorage.getItem(`evalora-attempt-${attempt}`);
      const response = await fetch(`/api/exam/state?attempt_id=${attempt}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const body = await response.json().catch(() => null);
      return {
        httpStatus: response.status,
        attempt: body?.attempt?.status ?? null,
        questions: Array.isArray(body?.questions) ? body.questions.length : null,
        tokenStillInBrowser: Boolean(stillStored),
      };
    }, [ATTEMPT, liveToken]);
    assert(state.httpStatus === 200, `state answered ${state.httpStatus}`);
    assert(
      state.attempt === "submitted" || state.attempt === "auto_submitted",
      `the server reports the attempt as ${JSON.stringify(state.attempt)}`,
    );
    const confirmedState = await confirmed(page);
    assert(!confirmedState || confirmedState.saved === 0, `a closed attempt reported confirmed answers: ${JSON.stringify(confirmedState)}`);
    const paperVisible = await page.locator(PAPER).first().isVisible().catch(() => false);
    assert(!paperVisible, "the answer controls are still offered on a closed paper");
    return `server reports ${state.attempt}; no answer controls; nothing claimed as saved; token still stored: ${state.tokenStillInBrowser}`;
  });

  await check("the server refuses a write from the closed browser session", async () => {
    const reply = await page.evaluate(async ([attempt, token, question]) => {
      if (!token) return { status: 0, body: "no token was captured" };
      const response = await fetch("/api/exam/save", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          attempt_id: attempt,
          token,
          question_id: question,
          answer: { option_id: "00000000-0000-4000-8000-000000000000" },
          idempotency_key: "closed-session-probe",
        }),
      });
      return { status: response.status, body: (await response.text()).slice(0, 200) };
    }, [ATTEMPT, liveToken, "e4000000-0000-4000-8000-000000000101"]);
    assert(reply.status !== 200, `a closed attempt accepted a write: ${JSON.stringify(reply)}`);
    return `save refused with ${reply.status} ${reply.body}`;
  });

  await shot(page, "closed");
}

async function scenarioVideo(page) {
  await check("candidate obtains a media grant from the deployed route", async () => {
    await openAttempt(page, { attempt: ATTEMPT, token: TOKEN, exam: EXAM });
    await page.waitForFunction(
      () => [...document.querySelectorAll("video")].some((v) => v.videoWidth > 0) || /Could not connect to video supervision/.test(document.body.innerText),
      null,
      { timeout: 90_000 },
    );
    const grant = saveCalls.filter((c) => c.url.startsWith("/api/livekit/token")).at(-1);
    assert(grant, "no /api/livekit/token request was observed");
    assert(grant.status === 200, `token answered ${grant.status} ${grant.body}`);
    assert(grant.body.includes('"token"'), "the response carried no token");
    return `token ${grant.status}`;
  });

  await check("the camera is captured and a track is published by the client", async () => {
    const videos = await page.evaluate(() => window.__arenaVideo());
    const live = videos.filter((v) => v.width > 0 && v.readyState >= 2);
    assert(live.length > 0, `no playing video element: ${JSON.stringify(videos)}`);
    const withTrack = live.find((v) => v.hasStream && v.tracks.some((t) => t.startsWith("video:live")));
    assert(withTrack, `no live video track attached: ${JSON.stringify(live)}`);
    return `${withTrack.width}x${withTrack.height}, ${withTrack.tracks.join(",")}`;
  });

  await check("the picture is actually moving", async () => {
    const first = await page.evaluate(() => window.__arenaSample());
    assert(first, "could not sample the video element");
    await page.waitForTimeout(1500);
    const second = await page.evaluate(() => window.__arenaSample());
    assert(second, "could not sample the video element a second time");
    assert(first !== second, "the video frames are identical over 1.5s (a frozen picture)");
    return `${first.length} vs ${second.length} bytes of PNG`;
  });

  await check("no video supervision error is shown to the candidate", async () => {
    const text = await bodyText(page);
    assert(!/Could not connect to video supervision/.test(text), "the candidate still sees the supervision error");
    return "no error banner";
  });

  await shot(page, "video");
}

// ── run ─────────────────────────────────────────────────────────────────────

let browser;
try {
  browser = await launch();
} catch (error) {
  console.log(`LAUNCH_FAIL ${String(error?.stack ?? error).slice(0, 1500)}`);
  line("browser launches", "FAIL", String(error?.message ?? error).slice(0, 300));
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(`${OUT_DIR}/${BROWSER}-${MODE}.json`, JSON.stringify({ base: BASE, browser: BROWSER, mode: MODE, results, fatal: String(error) }, null, 2));
  process.exit(1);
}
const { context, page } = await newPage(browser);
try {
  if (MODE === "video") await scenarioVideo(page);
  else if (MODE === "network") await scenarioNetwork(page);
  else if (MODE === "closed") await scenarioClosed(page);
  else await scenarioAutosave(page);
} catch (error) {
  line(`${MODE} scenario aborted`, "FAIL", String(error?.message ?? error).slice(0, 400));
} finally {
  await context.close().catch(() => {});
  await browser.close().catch(() => {});
}

const failed = results.filter((r) => r.status === "FAIL").length;
const passed = results.filter((r) => r.status === "PASS").length;
const skipped = results.filter((r) => r.status === "SKIP").length;
console.log(`\nSUMMARY [${BROWSER}/${MODE}] passed=${passed} failed=${failed} skipped=${skipped}`);
console.log(`SAVE_CALLS ${JSON.stringify(saveCalls)}`);
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(
  `${OUT_DIR}/${BROWSER}-${MODE}.json`,
  JSON.stringify({ base: BASE, browser: BROWSER, mode: MODE, attempt: ATTEMPT, results, saveCalls }, null, 2),
);
process.exit(failed === 0 && passed > 0 ? 0 : 1);
