// ══════════════════════════════════════════════════════════════════════
// Assistant workspace — real Chromium, desktop and mobile.
//
// Screenshots the SHIPPING AssistantClient (mounted by /dev/ai-assistant with
// the same props the page passes) and measures the things the mandate's Test 7
// asks for:
//
//   * welcome screen: AI identity, capability introduction, starting area;
//   * quick-action cards: real capabilities, permission-adapted (a restricted
//     role must NOT see cards it cannot use);
//   * conversation view: polished messages, a result card with its confirmation,
//     a clarification in progress, and an error state;
//   * composer: visible, typed into, keyboard submit with processing feedback;
//   * responsive: no horizontal overflow at 1440 / 1280 / 1024 / 768 / 390 / 360.
//
//   node scripts/screenshot-assistant-ui.mjs
//
// Requires a dev server on :3101 with EVALORA_DEV_HARNESS=1.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/ai-assistant";
const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "tablet-1024", width: 1024, height: 768 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "phone-390", width: 390, height: 844 },
  { name: "phone-360", width: 360, height: 740 },
];

let checks = 0;
const ok = (name, condition, detail = "") => {
  if (!condition) throw new Error(`FAIL: ${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
};

mkdirSync(SHOTS, { recursive: true });
const executablePath = await chromium.executablePath();
const browser = await playwright.launch({ headless: true, executablePath, args: chromium.args });
// `@sparticuz/chromium` is single-process: a second newPage() kills the browser.
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const overflowX = async () =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

console.log("\n▸ Assistant workspace");

// ── 1. Welcome screen across viewports ─────────────────────────────────
for (const vp of VIEWPORTS) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.goto(`${BASE}/dev/ai-assistant`, { waitUntil: "networkidle" });
  ok(`welcome renders at ${vp.width}`, (await page.locator("text=Ask EVALORA").count()) > 0);
  ok(`no horizontal overflow at ${vp.width}`, (await overflowX()) <= 1, `${await overflowX()}px`);

  const body = await page.evaluate(() => document.body.textContent ?? "");
  ok(`capability introduction is visible at ${vp.width}`, /I draft examinations/i.test(body));
  ok(`quick-action cards are offered at ${vp.width}`, /Create an Examination/i.test(body));

  await page.screenshot({ path: `${SHOTS}/welcome-${vp.name}.png`, fullPage: true });
}

// ── 2. Permission-adapted cards ────────────────────────────────────────
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/dev/ai-assistant?state=limited`, { waitUntil: "networkidle" });
const limitedBody = await page.evaluate(() => document.body.textContent ?? "");
ok("a restricted role sees only permitted actions", /Create an Examination/i.test(limitedBody) && !/Create a Competition/i.test(limitedBody));
await page.screenshot({ path: `${SHOTS}/welcome-permission-filtered.png`, fullPage: true });

// ── 3. Conversation view (reopen a real saved thread) ──────────────────
await page.goto(`${BASE}/dev/ai-assistant`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: /Examen de mathématiques/ }).first().click();
await page.waitForTimeout(600);
const thread = await page.evaluate(() => document.body.textContent ?? "");
ok("the reopened conversation shows the teacher's instruction", thread.includes("Crée un examen de mathématiques"));
ok("the result summary is presented", thread.includes("created and ready to use") || thread.includes("What will be created"));
ok("the clarification is presented as a question", thread.includes("What would you like to call the competition"));
ok("the error state is presented honestly", thread.includes("could not be read from the database"));
await page.screenshot({ path: `${SHOTS}/conversation-desktop.png`, fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ path: `${SHOTS}/conversation-phone.png`, fullPage: true });
ok("no overflow in conversation view on phone", (await overflowX()) <= 1, `${await overflowX()}px`);

// ── 4. Composer: typing + keyboard submit with processing feedback ─────
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/dev/ai-assistant`, { waitUntil: "networkidle" });
const composer = page.locator("textarea");
ok("the composer is visible", (await composer.count()) > 0);
await composer.click();
await composer.fill("Create a quiz about photosynthesis.");
ok("the composer accepts an instruction", (await composer.inputValue()).includes("photosynthesis"));
await page.screenshot({ path: `${SHOTS}/composer-typed.png` });

// Delay the server action so the processing state can be observed for real.
await page.route("**/dev/ai-assistant*", async (route) => {
  if (route.request().method() === "POST") {
    await new Promise((r) => setTimeout(r, 2500));
  }
  await route.continue();
});
await page.keyboard.press("Enter");
await page.waitForTimeout(700);
const busy = await page.evaluate(() => document.body.textContent ?? "");
ok("processing feedback appears while the instruction runs", /Running|Preview|thinking|Thinking|préparation|…/.test(busy));
await page.screenshot({ path: `${SHOTS}/composer-processing.png` });
await page.waitForTimeout(2500);
await page.unroute("**/dev/ai-assistant*");

console.log(`\nAssistant UI: ${checks} checks passed. Screenshots in ${SHOTS}/`);
await browser.close();
