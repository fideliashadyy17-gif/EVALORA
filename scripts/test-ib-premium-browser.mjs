/**
 * Real-Chromium verification for the additive Premium IB MYP layer.
 *
 * Drives the shipping components through the EVALORA_DEV_HARNESS pages against
 * a local production build (no database, no real candidate):
 *   · inline blanks and tap-to-place tiles with undo/reset and no key leakage;
 *   · desktop (1280×900), tablet (768×1024, touch) and phone (360×740, touch);
 *   · clipped YouTube embed (start/end) with click-to-load, no popups;
 *   · movable/resizable/collapsible calculator and formula panels.
 *
 *   node scripts/setup-browser.mjs
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 EVALORA_DEV_HARNESS=1 npm run build
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 EVALORA_DEV_HARNESS=1 npx next start -p 3101
 *   LD_LIBRARY_PATH=/tmp/al2023/lib:$LD_LIBRARY_PATH node scripts/test-ib-premium-browser.mjs
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/ib-premium";
mkdirSync(SHOTS, { recursive: true });

const executablePath = await chromium.executablePath();
process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
const browser = await playwright.launch({ headless: true, executablePath, args: chromium.args });

let checks = 0;
const ok = (name, condition, detail) => {
  if (!condition) throw new Error(`FAIL: ${name}${detail ? `\n  ${detail}` : ""}`);
  checks += 1;
  console.log(`  ✓ ${name}`);
};
const eq = (name, actual, expected) =>
  ok(name, JSON.stringify(actual) === JSON.stringify(expected), `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
const payloadOf = async (page, harness) =>
  JSON.parse(await page.getAttribute(`[data-harness="${harness}"]`, "data-harness-payload"));
const overflow = (page) => page.evaluate(() => ({
  doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  body: document.body.scrollWidth - document.body.clientWidth,
}));

async function driveIb(page, label) {
  await page.goto(`${BASE}/dev/ib-premium`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-ib-slot="b1"]', { timeout: 30_000 });
  ok(`${label}: interactive layer reports MYP criterion A`,
    (await page.getAttribute('[data-ib-interactive="true"]', "data-ib-criterion")) === "A");
  const html = await page.content();
  ok(`${label}: no answer key field in rendered HTML`, !html.includes('"answer"') && !html.includes('"token"'),
    html.match(/.{0,60}"(answer|token)".{0,60}/)?.[0]);

  const blank = page.locator('[data-ib-slot="b1"]');
  await blank.fill("5");
  const tile = page.getByRole("button", { name: "Tile 5" });
  const drop = page.locator('[data-ib-slot="d1"]');
  await tile.click();
  await drop.click();
  const p = await payloadOf(page, "ib-premium");
  eq(`${label}: blank saved in the IB answer`, p.ib.blanks.b1, "5");
  eq(`${label}: tile placement saved in the IB answer`, p.ib.placements, [{ target: "d1", item: "t1" }]);
  ok(`${label}: answer envelope carries the IB layer`, "ib" in p);
  await page.screenshot({ path: `${SHOTS}/${label}-filled.png`, fullPage: true });

  await page.getByRole("button", { name: "↶ Undo" }).click();
  const undone = await payloadOf(page, "ib-premium");
  ok(`${label}: Undo restores the previous IB answer`,
    undone.ib?.blanks?.b1 === "5" && (undone.ib?.placements ?? []).length === 0, JSON.stringify(undone));
  await tile.click();
  await drop.click();
  await page.getByRole("button", { name: "⟲ Reset" }).click();
  const reset = await payloadOf(page, "ib-premium");
  ok(`${label}: Reset clears the IB answer`, !reset.ib || Object.keys(reset.ib).length === 0, JSON.stringify(reset));
  const o = await overflow(page);
  ok(`${label}: no horizontal overflow`, o.doc <= 0 && o.body <= 0, JSON.stringify(o));
  const box = await drop.boundingBox();
  ok(`${label}: drop target is at least 48px tall`, box.height >= 48, `${box.height}px`);
}

const errors = [];
try {
  console.log("Desktop 1280 × 900");
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await desktop.newPage();
  page.on("pageerror", (e) => errors.push(`desktop: ${e.message}`));
  await driveIb(page, "desktop");

  console.log("\nTablet 768 × 1024 (touch)");
  const tablet = await browser.newContext({ viewport: { width: 768, height: 1024 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const tabPage = await tablet.newPage();
  tabPage.on("pageerror", (e) => errors.push(`tablet: ${e.message}`));
  await driveIb(tabPage, "tablet");
  // Touch-specific path: tap the tile and the box (no mouse events).
  await tabPage.getByRole("button", { name: "Tile 3" }).tap();
  await tabPage.locator('[data-ib-slot="d1"]').tap();
  const tapped = await payloadOf(tabPage, "ib-premium");
  eq("tablet: tap-to-place works with touch", tapped.ib.placements, [{ target: "d1", item: "t2" }]);
  await tabPage.getByRole("button", { name: "Tile 3" }).tap();
  await tabPage.locator('[data-ib-slot="d2"]').tap();
  const reused = await payloadOf(tabPage, "ib-premium");
  eq("tablet: tiles are reusable across boxes when enabled", reused.ib.placements, [
    { target: "d1", item: "t2" },
    { target: "d2", item: "t2" },
  ]);

  console.log("\nPhone 360 × 740 (touch)");
  const phone = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const phonePage = await phone.newPage();
  phonePage.on("pageerror", (e) => errors.push(`phone: ${e.message}`));
  await phonePage.goto(`${BASE}/dev/ib-premium`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await phonePage.waitForSelector('[data-ib-slot="b1"]');
  const po = await overflow(phonePage);
  ok("phone: no horizontal overflow", po.doc <= 0 && po.body <= 0, JSON.stringify(po));
  await phonePage.screenshot({ path: `${SHOTS}/phone.png`, fullPage: true });

  console.log("\nClipped video inside the candidate view");
  const popups = [];
  page.on("popup", (p) => popups.push(p.url()));
  await page.goto(`${BASE}/dev/video`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-harness="video-clip"] .video-embed-poster');
  eq("no iframe before click-to-load", await page.locator('[data-harness="video-clip"] iframe').count(), 0);
  await page.locator('[data-harness="video-clip"] .video-embed-poster').click();
  await page.waitForSelector('[data-harness="video-clip"] iframe', { timeout: 15_000 });
  const src = await page.locator('[data-harness="video-clip"] iframe').getAttribute("src");
  ok("clip uses the privacy-enhanced canonical player with start and end",
    src.startsWith("https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ") && src.includes("start=30") && src.includes("end=90"), src);
  ok("clip iframe has no popup permission",
    !((await page.locator('[data-harness="video-clip"] iframe').getAttribute("allow")) ?? "").includes("popups"));
  eq("clip opened no tab", popups.length, 0);
  eq("clip did not navigate away", new URL(page.url()).pathname, "/dev/video");
  await page.screenshot({ path: `${SHOTS}/video-clip.png`, fullPage: true });

  console.log("\nFloating calculator and formula panels");
  await page.goto(`${BASE}/dev/floating-tools`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.getByRole("button", { name: /Formulas/i }).click();
  await page.waitForSelector('[data-testid="formula-panel"]');
  const before = await page.locator('[data-testid="formula-panel"]').boundingBox();
  const handle = await page.locator('[data-testid="formula-drag-handle"]').boundingBox();
  await page.mouse.move(handle.x + 40, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x - 120, handle.y - 100, { steps: 8 });
  await page.mouse.up();
  const after = await page.locator('[data-testid="formula-panel"]').boundingBox();
  ok("formula panel can be dragged", Math.abs(after.x - before.x) > 40 && Math.abs(after.y - before.y) > 30,
    `${JSON.stringify(before)} -> ${JSON.stringify(after)}`);
  const fp = await page.getAttribute('[data-testid="formula-panel"]', "aria-modal");
  eq("formula panel is non-modal", fp, "false");
  await page.getByRole("button", { name: "Collapse the formulas" }).click();
  eq("formula panel collapses", await page.locator('[data-testid="formula-panel"]').count(), 0);
  await page.getByRole("button", { name: "Restore formulas" }).click();
  await page.waitForSelector('[data-testid="formula-panel"]');
  ok("formula panel restores", await page.locator('[data-testid="formula-panel"]').isVisible());
  ok("question card reserves space while formulas are open",
    await page.locator(".exam-tools-open .exam-question-card").count() === 1);
  await page.getByRole("button", { name: "Close the formulas" }).click();

  await page.getByTestId("calculator-launcher").click();
  await page.waitForSelector('[data-testid="calculator-panel"]');
  const calcBefore = await page.locator('[data-testid="calculator-panel"]').boundingBox();
  const calcHandle = await page.locator('[data-testid="calculator-drag-handle"]').boundingBox();
  await page.mouse.move(calcHandle.x + 40, calcHandle.y + calcHandle.height / 2);
  await page.mouse.down();
  await page.mouse.move(calcHandle.x - 100, calcHandle.y - 60, { steps: 8 });
  await page.mouse.up();
  const calcAfter = await page.locator('[data-testid="calculator-panel"]').boundingBox();
  ok("calculator panel can be dragged", Math.abs(calcAfter.x - calcBefore.x) > 30,
    `${JSON.stringify(calcBefore)} -> ${JSON.stringify(calcAfter)}`);
  ok("question card reserves space while calculator is open",
    await page.locator(".exam-tools-open .exam-question-card").count() === 1);
  await page.screenshot({ path: `${SHOTS}/floating-tools.png`, fullPage: false });
  eq("no uncaught page errors", errors.length, 0, errors.join("; "));

  console.log(`\nPremium IB browser suite: ${checks} checks passed. Screenshots in ${SHOTS}/`);
} finally {
  await browser.close();
}
