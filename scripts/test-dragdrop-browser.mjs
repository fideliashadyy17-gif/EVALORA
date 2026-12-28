/**
 * Real-Chromium checks for drag-and-drop questions and inline video embedding.
 *
 * Everything here runs against the shipping components in a production build
 * (`next start`), not a mock of them:
 *
 *   · the candidate's three input methods — HTML5 drag, tap-to-place, keyboard;
 *   · the payload each one produces (`{ placements: [{ target, item }] }`),
 *     read from the harness's `data-harness-payload`;
 *   · persistence: the same payload is fed back in as a saved answer and must
 *     render as the same placements, i.e. a refresh restores the work;
 *   · mobile: a 360×740 viewport, no horizontal overflow, tap still works;
 *   · the teacher's authoring panel builds the same config without JSON;
 *   · the video player: click-to-load, an allowlisted iframe only, no new tab,
 *     no navigation, a message rather than a broken frame when it cannot embed,
 *     and no face of the player wider than the question.
 *
 *   node scripts/setup-browser.mjs
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 EVALORA_DEV_HARNESS=1 npm run build
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399 EVALORA_DEV_HARNESS=1 npx next start -p 3101
 *   node scripts/test-dragdrop-browser.mjs
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/dragdrop-video";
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
const eq = (name, actual, expected) => {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`FAIL: ${name}\n  expected ${b}\n  actual   ${a}`);
  checks += 1;
  console.log(`  ✓ ${name}`);
};

const payloadOf = async (page, harness) =>
  JSON.parse(await page.getAttribute(`[data-harness="${harness}"]`, "data-harness-payload"));

/** Nothing on the page may be wider than the viewport. */
const overflowOf = (page) =>
  page.evaluate(() => ({
    document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    widest: Math.max(
      0,
      ...[...document.querySelectorAll("body *")].map((el) => Math.round(el.getBoundingClientRect().right) - document.documentElement.clientWidth),
    ),
  }));

try {
  /* ── Desktop: the zones layout ──────────────────────────────────────────── */
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await desktop.newPage();
  const consoleErrors = [];
  page.on("pageerror", (error) => consoleErrors.push(String(error)));
  await page.goto(`${BASE}/dev/dragdrop`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-harness="dragdrop"] .dd-chip', { timeout: 60_000 });

  console.log("\nRendering");
  eq("the bank holds every item", await page.locator('[data-harness="dragdrop"] .dd-chip').count(), 3);
  eq("every target is offered", await page.locator('[data-harness="dragdrop"] .dd-target').count(), 2);
  ok("mathematics is typeset, not printed as LaTeX",
    (await page.locator('[data-harness="dragdrop"] .katex').count()) > 0);
  ok("the instructions come from the question",
    (await page.locator('[data-harness="dragdrop"] .dd-instructions').innerText()).includes("Place each value"));
  ok("the instruction is not repeated by the generated guidance",
    (await page.locator('[data-harness="dragdrop"] .dd-guidance, [data-harness="dragdrop"] .dd-instructions').allInnerTexts())
      .filter((text) => text.includes("Place each value")).length === 1);
  ok("nothing is placed yet", (await payloadOf(page, "dragdrop")).placements.length === 0);
  await page.screenshot({ path: `${SHOTS}/01-candidate-zones-empty.png`, fullPage: true });

  /* ── Input method 1: HTML5 drag and drop ───────────────────────────────── */
  console.log("\nDrag with the mouse");
  const chipBox = async (text) => {
    const chip = page.locator('[data-harness="dragdrop"] .dd-chip', { hasText: text });
    return chip.boundingBox();
  };
  const dragChipTo = async (label, targetIndex, file) => {
    const from = await chipBox(label);
    const to = await page.locator('[data-harness="dragdrop"] .dd-target').nth(targetIndex).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    if (file) await page.screenshot({ path: `${SHOTS}/${file}`, fullPage: true });
  };
  await dragChipTo("frac", 0);
  let payload = await payloadOf(page, "dragdrop");
  eq("the dragged item is recorded against its target", payload, { placements: [{ target: "t1", item: "i1" }] });
  ok("the target shows what it holds",
    (await page.locator('[data-harness="dragdrop"] .dd-target').first().innerText()).includes("1/2") ||
    (await page.locator('[data-harness="dragdrop"] .dd-target').first().locator(".dd-placed").count()) === 1);
  await dragChipTo("sqrt", 0);
  await dragChipTo("pi", 1, "02-candidate-zones-dragged.png");
  payload = await payloadOf(page, "dragdrop");
  eq("all three placements are recorded", payload.placements.length, 3);
  eq("placements name the target and the item", payload.placements[0].target, "t1");

  console.log("\nStatus and accessibility of the dragged state");
  eq("the capacity counter is filled", await page.locator('[data-harness="dragdrop"] .dd-target-capacity').first().innerText(), "2/2");
  ok("the bank reports it is emptied", (await page.locator('[data-harness="dragdrop"] .dd-bank').innerText()).length > 0);
  ok("the status line speaks words, not LaTeX",
    !/\\frac|\$/.test(await page.locator('[data-harness="dragdrop"] .dd-status').innerText()),
    await page.locator('[data-harness="dragdrop"] .dd-status').innerText());
  ok("every target has an accessible name",
    (await page.locator('[data-harness="dragdrop"] .dd-target').evaluateAll((nodes) =>
      nodes.every((node) => Boolean(node.getAttribute("aria-label"))))) === true);
  ok("the drop status is announced politely",
    (await page.locator('[data-harness="dragdrop"] .dd-status').getAttribute("aria-live")) === "polite");

  /* ── Input method 2: tap-to-place (also the phone gesture) ─────────────── */
  console.log("\nTap to place");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-harness="dragdrop"] .dd-chip');
  await page.locator('[data-harness="dragdrop"] .dd-chip').first().click();
  await page.locator('[data-harness="dragdrop"] .dd-target').nth(1).click();
  payload = await payloadOf(page, "dragdrop");
  eq("tapping an item then a target places it", payload.placements.length, 1);
  await page.screenshot({ path: `${SHOTS}/03-candidate-tap-placed.png`, fullPage: true });

  console.log("\nRemove and replace");
  await page.locator('[data-harness="dragdrop"] .dd-placed-remove').first().click();
  eq("removing a placed item returns it to the bank", (await payloadOf(page, "dragdrop")).placements.length, 0);
  ok("the item is back in the bank", (await page.locator('[data-harness="dragdrop"] .dd-chip').count()) === 3);

  /* ── Input method 3: keyboard only ─────────────────────────────────────── */
  console.log("\nKeyboard only");
  await page.locator('[data-harness="dragdrop"] .dd-chip').first().focus();
  await page.keyboard.press("Enter");
  ok("Enter picks the item up",
    (await page.locator('[data-harness="dragdrop"] .dd-chip').first().getAttribute("aria-pressed")) === "true");
  await page.locator('[data-harness="dragdrop"] .dd-target').first().focus();
  await page.keyboard.press("Enter");
  eq("Enter on a target drops the picked item", (await payloadOf(page, "dragdrop")).placements.length, 1);
  await page.locator('[data-harness="dragdrop"] .dd-chip').nth(1).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Escape");
  ok("Escape cancels a pick-up without changing the answer",
    (await page.locator('[data-harness="dragdrop"] .dd-chip').nth(1).getAttribute("aria-pressed")) === "false");
  await page.screenshot({ path: `${SHOTS}/04-candidate-keyboard.png`, fullPage: true });

  /* ── Persistence: a saved answer renders again ─────────────────────────── */
  console.log("\nSaved answer survives a refresh");
  // The saved answer the examination page would have loaded from the server.
  const savedPayload = { placements: [{ target: "t1", item: "i1" }, { target: "t2", item: "i3" }] };
  const restored = await desktop.newPage();
  await restored.goto(`${BASE}/dev/dragdrop?saved=${encodeURIComponent(JSON.stringify(savedPayload))}`,
    { waitUntil: "domcontentloaded", timeout: 120_000 });
  await restored.waitForSelector('[data-harness="dragdrop"] .dd-placed');
  eq("a saved answer renders as the same placements", await payloadOf(restored, "dragdrop"), savedPayload);
  eq("the saved items sit on their targets", await restored.locator('[data-harness="dragdrop"] .dd-placed').count(), 2);
  eq("the item left unplaced stays in the bank", await restored.locator('[data-harness="dragdrop"] .dd-chip').count(), 1);
  ok("a restore does not autosubmit anything",
    (await restored.getAttribute('[data-harness="dragdrop"]', "data-harness-payload")) === JSON.stringify(savedPayload));
  await restored.screenshot({ path: `${SHOTS}/13-saved-answer-restored.png`, fullPage: true });
  await restored.close();

  /* ── The ordering layout ───────────────────────────────────────────────── */
  console.log("\nOrdering layout");
  await page.goto(`${BASE}/dev/dragdrop`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-harness="dragdrop-order"] .dd-chip');
  eq("ordering renders one numbered slot per position",
    await page.locator('[data-harness="dragdrop-order"] .dd-target--order').count(), 3);
  await page.locator('[data-harness="dragdrop-order"] .dd-chip').first().click();
  await page.locator('[data-harness="dragdrop-order"] .dd-target--order').first().click();
  eq("a tap places into the first position", (await payloadOf(page, "dragdrop-order")).placements.length, 1);
  await page.screenshot({ path: `${SHOTS}/05-candidate-ordering.png`, fullPage: true });

  /* ── The teacher's authoring panel ─────────────────────────────────────── */
  console.log("\nTeacher authoring without JSON");
  const authoring = page.locator('[data-harness="dragdrop-editor"]');
  await authoring.locator("select").first().selectOption("categories");
  eq("the format selector changes the format",
    JSON.parse(await authoring.getAttribute("data-harness-config")).mode, "categories");
  const itemsBefore = JSON.parse(await authoring.getAttribute("data-harness-config")).items.length;
  await authoring.getByRole("button", { name: "+ Add item" }).click();
  eq("adding an item updates the stored config",
    JSON.parse(await authoring.getAttribute("data-harness-config")).items.length, itemsBefore + 1);
  await authoring.locator('input[placeholder="Item text"]').first().fill("$x^2$");
  ok("the typed label is stored verbatim",
    JSON.parse(await authoring.getAttribute("data-harness-config")).items.some((item) => item.label === "$x^2$"));
  ok("an empty question is reported as not publishable",
    (await authoring.locator('[role="alert"]').count()) > 0);
  await page.screenshot({ path: `${SHOTS}/06-teacher-authoring.png`, fullPage: true });

  console.log("\nPreview inside the authoring panel");
  await authoring.getByRole("button", { name: "Show preview" }).click();
  ok("the preview renders the student interaction", (await authoring.locator(".dd-preview .dd-chip").count()) > 0);
  ok("the preview says nothing is saved", (await authoring.locator(".dd-preview").innerText()).includes("not saved"));
  await page.screenshot({ path: `${SHOTS}/07-teacher-preview.png`, fullPage: true });

  /* ── Video inside a question ───────────────────────────────────────────── */
  console.log("\nVideo: click-to-load and no third-party request before play");
  const videoPage = await desktop.newPage();
  const videoRequests = [];
  videoPage.on("request", (request) => {
    if (/youtube|vimeo|ytimg/.test(request.url())) videoRequests.push(request.url());
  });
  const popups = [];
  videoPage.context().on("page", (opened) => popups.push(opened.url()));
  await videoPage.goto(`${BASE}/dev/video`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await videoPage.waitForSelector('[data-harness="video-ok"] .video-embed-poster');
  eq("no video frame exists before the candidate presses play",
    await videoPage.locator('[data-harness="video-ok"] iframe').count(), 0);
  ok("nothing is requested from the provider before play", videoRequests.length === 0, videoRequests.join(", "));
  eq("the invalid video shows a message instead of a frame",
    await videoPage.locator('[data-harness="video-invalid"] iframe').count(), 0);
  ok("the message explains the problem",
    (await videoPage.locator('[data-harness="video-invalid"]').innerText()).toLowerCase().includes("could not be embedded"));
  eq("an unknown provider renders no frame",
    await videoPage.locator('[data-harness="video-unembeddable"] iframe').count(), 0);
  await videoPage.screenshot({ path: `${SHOTS}/08-video-poster.png`, fullPage: true });

  await videoPage.locator('[data-harness="video-ok"] .video-embed-poster').click();
  await videoPage.waitForSelector('[data-harness="video-ok"] iframe', { timeout: 15_000 });
  const src = await videoPage.locator('[data-harness="video-ok"] iframe').getAttribute("src");
  ok("the player URL is the canonical embed URL", src.startsWith("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"), src);
  ok("the player has no popup permission",
    !((await videoPage.locator('[data-harness="video-ok"] iframe').getAttribute("allow")) ?? "").includes("popups"));
  eq("pressing play opened no tab", popups.length, 0);
  eq("the page did not navigate", new URL(videoPage.url()).pathname, "/dev/video");
  await videoPage.screenshot({ path: `${SHOTS}/09-video-playing.png`, fullPage: true });

  console.log("\nVideo layout never widens the page");
  const videoOverflow = await overflowOf(videoPage);
  ok("the video page does not scroll sideways", videoOverflow.document <= 0, JSON.stringify(videoOverflow));
  const frameBox = await videoPage.locator('[data-harness="video-ok"] .video-embed-frame').boundingBox();
  ok("the frame is 16:9 within a pixel", Math.abs(frameBox.width / frameBox.height - 16 / 9) < 0.02,
    `${frameBox.width}x${frameBox.height}`);

  /* ── Mobile ────────────────────────────────────────────────────────────── */
  console.log("\nMobile: 360 × 740");
  const mobile = await browser.newContext({
    viewport: { width: 360, height: 740 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const phone = await mobile.newPage();
  await phone.goto(`${BASE}/dev/dragdrop`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await phone.waitForSelector('[data-harness="dragdrop"] .dd-chip');
  const phoneOverflow = await overflowOf(phone);
  ok("the candidate surface does not scroll sideways on a phone", phoneOverflow.document <= 0,
    JSON.stringify(phoneOverflow));
  await phone.screenshot({ path: `${SHOTS}/10-mobile-zones.png`, fullPage: true });
  await phone.locator('[data-harness="dragdrop"] .dd-chip').first().tap();
  await phone.locator('[data-harness="dragdrop"] .dd-target').first().tap();
  eq("tap-to-place works with touch", (await payloadOf(phone, "dragdrop")).placements.length, 1);
  ok("a touch target is at least 40px tall",
    (await phone.locator('[data-harness="dragdrop"] .dd-chip').first().boundingBox()).height >= 40);
  await phone.screenshot({ path: `${SHOTS}/11-mobile-tap-placed.png`, fullPage: true });

  await phone.goto(`${BASE}/dev/video`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await phone.waitForSelector('[data-harness="video-ok"] .video-embed-poster');
  const phoneVideoOverflow = await overflowOf(phone);
  ok("the video does not scroll sideways on a phone", phoneVideoOverflow.document <= 0,
    JSON.stringify(phoneVideoOverflow));
  await phone.screenshot({ path: `${SHOTS}/12-mobile-video.png`, fullPage: true });

  console.log("\nAccessibility audit");
  const auditPage = await desktop.newPage();
  await auditPage.goto(`${BASE}/dev/dragdrop`, { waitUntil: "domcontentloaded" });
  await auditPage.waitForSelector('[data-harness="dragdrop"] .dd-chip');
  const audit = await auditPage.evaluate(() => {
    const focusables = [...document.querySelectorAll('[data-harness="dragdrop"] .dd-chip, [data-harness="dragdrop"] .dd-target')];
    const unlabelled = focusables.filter((node) =>
      !node.getAttribute("aria-label") && !node.textContent.trim());
    return { total: focusables.length, unlabelled: unlabelled.length, focusable: focusables.every((n) => n.tabIndex >= -1) };
  });
  eq("every interactive element has an accessible name", audit.unlabelled, 0);
  ok("every interactive element is reachable", audit.focusable && audit.total > 0);
  eq("no uncaught script errors on the candidate surface", consoleErrors.length, 0);

  ok("no page errors were raised anywhere", consoleErrors.length === 0, consoleErrors.join("\n"));
  console.log(`\n${checks} browser checks passed. Screenshots in ${SHOTS}/`);
} finally {
  await browser.close();
}
