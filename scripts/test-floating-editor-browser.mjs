/**
 * Real-Chromium verification for the floating diagram editor, post-warning
 * recovery and numeric input tolerance on desktop, tablet and phone.
 *
 *   node scripts/setup-browser.mjs
 *   EVALORA_DEV_HARNESS=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npm run build
 *   EVALORA_DEV_HARNESS=1 NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 npx next start -p 3101
 *   LD_LIBRARY_PATH=/tmp/al2023/lib:$LD_LIBRARY_PATH node scripts/test-floating-editor-browser.mjs
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/correction-browser";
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
const payloadOf = async (page) =>
  JSON.parse(await page.getAttribute('[data-harness="floating-editor"]', "data-harness-payload"));

const VIEWPORTS = [
  { label: "desktop", width: 1280, height: 900, touch: false },
  { label: "tablet", width: 768, height: 1024, touch: true },
  { label: "phone", width: 360, height: 740, touch: true },
];

for (const vp of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    hasTouch: vp.touch,
    isMobile: vp.width < 640,
  });
  const page = await context.newPage();
  await page.goto(`${BASE}/dev/floating-editor`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-testid="diagram-editor-window"]', { timeout: 30_000 });
  const win = page.locator('[data-testid="diagram-editor-window"]');
  ok(`${vp.label}: floating editor uses a non-modal dialog`, (await win.getAttribute("aria-modal")) === "false");
  const box = await win.boundingBox();
  ok(`${vp.label}: editor is small, never full-screen`,
    vp.width < 640
      ? box.height <= vp.height * 0.75 && box.y > 0
      : box.width <= vp.width * 0.8 && box.height <= vp.height * 0.85,
    `window ${Math.round(box.width)}×${Math.round(box.height)} at y=${Math.round(box.y)}, viewport ${vp.width}×${vp.height}`);
  ok(`${vp.label}: question space is reserved while a tool is open`,
    await page.evaluate(() => document.body.classList.contains("exam-tools-open")));

  const numeric = page.getByRole("textbox", { name: "Numeric answer" });
  await numeric.scrollIntoViewIfNeeded();
  ok(`${vp.label}: question input visible while editor is open`, await numeric.isVisible());
  ok(`${vp.label}: no full-screen backdrop blocking the question`,
    (await page.locator(".diagram-dialog, [role='dialog'][aria-modal='true']").count()) === 0);

  if (vp.width >= 640) {
    ok(`${vp.label}: editor is a desktop movable window`, (await win.getAttribute("data-compact")) === "false");
  } else {
    ok(`${vp.label}: editor is a collapsible bottom sheet`, (await win.getAttribute("data-compact")) === "true");
  }

  // Add a function to the graph, then minimize / restore: graph stays.
  await page.getByRole("button", { name: "ƒ(x) Function" }).click();
  ok(`${vp.label}: graph function added`, (await page.getByRole("button", { name: /Remove function/ }).count()) > 0);

  const launcher = page.locator('[data-testid="diagram-editor-window-launcher"]');
  await page.locator('[data-testid="diagram-editor-window-minimize"]').click();
  ok(`${vp.label}: minimize collapses the window`, !(await win.isVisible()));
  ok(`${vp.label}: launcher appears after minimize`, await launcher.isVisible());
  await launcher.click();
  ok(`${vp.label}: restore brings the graph back with its content`,
    (await page.getByRole("button", { name: /Remove function/ }).count()) > 0);

  await page.locator('[data-testid="diagram-editor-window-close"]').click();
  ok(`${vp.label}: close hides the window but keeps the launcher`, await launcher.isVisible());
  await launcher.click();
  ok(`${vp.label}: reopening after close preserves the graph`,
    (await page.getByRole("button", { name: /Remove function/ }).count()) > 0);

  // Integrity warning recovery + numeric input tolerance while the editor is open.
  await page.locator('[data-testid="harness-show-warning"]').click();
  ok(`${vp.label}: integrity warning appears`, await page.locator('[data-testid="integrity-warning"]').isVisible());
  await page.locator('[data-testid="integrity-warning-continue"]').click();
  ok(`${vp.label}: warning dismissal does not lock the question`,
    (await page.locator('[data-testid="integrity-warning"]').count()) === 0 && !(await numeric.isDisabled()));

  await numeric.fill(" 3,5 ");
  await numeric.press("Enter");
  await page.waitForTimeout(200);
  let p = await payloadOf(page);
  ok(`${vp.label}: numeric " 3,5 " commits as 3.5`, p.answer?.value === 3.5, JSON.stringify(p.answer));

  await numeric.fill("−7");
  await page.getByRole("button", { name: "Save answer" }).click();
  await page.waitForTimeout(200);
  p = await payloadOf(page);
  ok(`${vp.label}: Unicode minus saves as -7`, p.answer?.value === -7, JSON.stringify(p.answer));
  ok(`${vp.label}: answer saves counted`, p.savedCount >= 2, JSON.stringify(p.savedCount));

  await page.locator('[data-testid="harness-show-warning"]').click();
  await page.locator('[data-testid="integrity-warning-continue"]').click();
  p = await payloadOf(page);
  ok(`${vp.label}: saved answer survives another warning`, p.answer?.value === -7, JSON.stringify(p.answer));

  // Drag & resize on desktop (after answering, so the moved window cannot
  // interfere with the answer button).
  if (vp.width >= 1024) {
    const before = await win.boundingBox();
    const handle = page.locator('[data-testid="diagram-editor-window-handle"]');
    const hb = await handle.boundingBox();
    await page.mouse.move(hb.x + 24, hb.y + hb.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb.x + 24, hb.y + hb.height / 2 - 80, { steps: 6 });
    await page.mouse.up();
    const after = await win.boundingBox();
    ok(`${vp.label}: editor is draggable by its header`,
      Math.abs(after.y - before.y) > 40,
      `y ${Math.round(before.y)} -> ${Math.round(after.y)}`);

    const resize = page.locator('[data-testid="diagram-editor-window-resize-se"]');
    const rb = await resize.boundingBox();
    await page.mouse.move(rb.x + 4, rb.y + 4);
    await page.mouse.down();
    await page.mouse.move(rb.x + 40, rb.y + 60, { steps: 6 });
    await page.mouse.up();
    const resized = await win.boundingBox();
    ok(`${vp.label}: editor is resizable`, resized.height > after.height + 30,
      `h ${Math.round(after.height)} -> ${Math.round(resized.height)}`);
  }

  await page.screenshot({ path: `${SHOTS}/${vp.label}-floating-editor.png`, fullPage: false });
  await context.close();
}

// Author-side mount: the real RichContentEditor opens the same non-modal
// DiagramEditorDialog, and saved diagram data survives an edit round-trip.
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${BASE}/dev/question-editor`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.getByRole("button", { name: "Insert", exact: true }).click();
  await page.getByRole("menuitem", { name: "Graph" }).click();
  const win = page.locator('[data-testid="diagram-editor-window"]');
  await win.waitFor({ timeout: 30_000 });
  ok("author: RichContentEditor opens the non-modal floating builder", (await win.getAttribute("aria-modal")) === "false");
  await page.getByRole("button", { name: "ƒ(x) Function" }).click();
  await page.locator('[data-testid="diagram-editor-save"]').click();
  ok("author: inserted graph closes the builder", (await win.count()) === 0);
  ok("author: graph block appears in the question", (await page.getByRole("button", { name: "Edit graph" }).count()) === 1);
  await page.getByRole("button", { name: "Edit graph" }).click();
  await win.waitFor({ timeout: 30_000 });
  ok("author: reopening the saved graph preserves the function",
    (await page.getByRole("button", { name: /Remove function/ }).count()) > 0);
  await page.screenshot({ path: `${SHOTS}/author-rich-editor.png`, fullPage: false });
  await context.close();
}

await browser.close();
console.log(`\n${checks} floating-editor browser checks passed.`);
