// ══════════════════════════════════════════════════════════════════════
// Assistant workspace v2 — real Chromium, BOTH surfaces, desktop and mobile.
//
// Screenshots the SHIPPING premium assistant (AssistantWorkspace mounted by
// /dev/ai-assistant with the same components the dashboards render):
//
//   ORG  (/dev/ai-assistant)          — welcome, chips, quick actions,
//        conversation thread, composer with mic/image/doc + mode toggle;
//   SaaS (/dev/ai-assistant?surface=saas) — platform welcome, platform
//        conversation, read-only composer;
//   responsive: no horizontal overflow at 1440 / 1024 / 768 / 390 / 360.
//
//   node scripts/screenshot-assistant-ui-v2.mjs
//
// Requires a dev server on :3101 with EVALORA_DEV_HARNESS=1.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/ai-assistant";
const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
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
// SwiftShader GPU raster drops tiles in scrolled panes (blank bands in
// screenshots); software raster paints every tile.
const browser = await playwright.launch({ headless: true, executablePath, args: [...chromium.args, "--disable-gpu-rasterization"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const overflowX = async () =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/* ── ORG surface ─────────────────────────────────────────────────────── */
console.log("\n▸ Organization workspace (org surface)");

for (const vp of VIEWPORTS) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.goto(`${BASE}/dev/ai-assistant`, { waitUntil: "networkidle" });
  const body = await page.evaluate(() => document.body.textContent ?? "");
  ok(`org welcome renders at ${vp.width}`, /get done today|EVALORA AI/i.test(body));
  ok(`org quick actions offered at ${vp.width}`, /Create an Examination/i.test(body));
  ok(`no horizontal overflow at ${vp.width}`, (await overflowX()) <= 1, `${await overflowX()}px`);
  await page.screenshot({ timeout: 45000, path: `${SHOTS}/org-welcome-${vp.name}.png`, fullPage: true });
}

await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/dev/ai-assistant?state=limited`, { waitUntil: "networkidle" });
const limitedBody = await page.evaluate(() => document.body.textContent ?? "");
ok("a restricted role sees only permitted actions", /Create an Examination/i.test(limitedBody) && !/Create a Competition/i.test(limitedBody));
await page.screenshot({ timeout: 45000, path: `${SHOTS}/org-welcome-permission-filtered.png`, fullPage: true });

// Conversation thread (seeded, reopened through the Recent list).
await page.goto(`${BASE}/dev/ai-assistant`, { waitUntil: "networkidle" });
await page.getByText("Recent", { exact: true }).first().click();
await page.waitForTimeout(200);
await page.getByText("Examen de mathématiques").first().click();
await page.waitForTimeout(500);
const thread = await page.evaluate(() => document.body.textContent ?? "");
ok("the reopened conversation shows the teacher's instruction", thread.includes("Crée un examen de mathématiques"));
ok("the result summary is presented", thread.includes("created and ready to use"));
ok("the clarification is presented as a question", thread.includes("What would you like to call the competition"));
ok("the error state is presented honestly", thread.includes("could not be read from the database"));
ok(
  "the error turn carries its category chip",
  thread.includes("Operation failed"),
  "errorKind=operation renders the labelled chip",
);
ok("the reopened conversation shows the instruction that carried files", thread.includes("Read my attached lesson brief"));
ok("the document card shows the file name", thread.includes("lesson-brief.pdf"));
ok("the document card shows the server's extraction note", thread.includes("document, 78 characters extracted"));
ok("the document card previews what was read", thread.includes("Fractions warm-up: four exercises"));
ok("the document card offers Open", (await page.getByRole("link", { name: "Open", exact: true }).count()) > 0);
const thumbCount = await page.locator('img[alt="class-photo.png"]').count();
ok("the image card renders its thumbnail", thumbCount > 0, `${thumbCount} thumbnail(s)`);
const thumbSrc = thumbCount > 0 ? await page.locator('img[alt="class-photo.png"]').first().getAttribute("src") : "";
ok("the thumbnail is the real sent bytes", Boolean(thumbSrc?.startsWith("data:image/png")), String(thumbSrc).slice(0, 32));
await page.screenshot({ timeout: 45000, path: `${SHOTS}/org-conversation-desktop.png`, fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ timeout: 45000, path: `${SHOTS}/org-conversation-phone.png`, fullPage: true });
ok("no overflow in conversation view on phone", (await overflowX()) <= 1, `${await overflowX()}px`);

// Attachment cards survive a reload: the thread (with its cards) is restored
// from storage on the next page load — name, note, preview, bytes and all.
await page.setViewportSize({ width: 1440, height: 900 });
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(500);
const afterReload = await page.evaluate(() => document.body.textContent ?? "");
ok("the conversation with its cards is restored after a reload", afterReload.includes("Read my attached lesson brief"));
ok("the document card is restored after a reload", afterReload.includes("lesson-brief.pdf"));
ok(
  "the thumbnail is restored after a reload",
  (await page.locator('img[alt="class-photo.png"]').count()) > 0,
);
ok(
  "the Open link is restored after a reload",
  (await page.getByRole("link", { name: "Open", exact: true }).count()) > 0,
);

// C2 — markdown replies render as REAL elements, and the reply is untrusted:
// the seeded reply carries <img onerror> and \href{javascript:…}; neither may
// ever become an element, while staying visible as text.
ok(
  "markdown headings render as headings",
  (await page.getByRole("heading", { name: "Fractions recap" }).count()) > 0,
);
ok(
  "bold renders as bold",
  (await page.locator("strong", { hasText: "Numerator" }).count()) > 0,
);
ok(
  "lists render as list items",
  (await page.locator("li", { hasText: "Denominator" }).count()) > 0,
);
ok(
  "tables render as tables",
  (await page.locator("table", { hasText: "Simplify" }).count()) > 0,
);
ok("inline code renders as code", (await page.locator("code").count()) > 0);
ok("LaTeX renders through KaTeX", (await page.locator(".katex").count()) > 0);
ok(
  "an <img onerror> in a reply never becomes an element",
  (await page.locator("img[onerror]").count()) === 0,
);
ok(
  "a javascript: href never becomes an anchor",
  (await page.locator('a[href^="javascript:"]').count()) === 0,
);
const hazardText = await page.evaluate(() => document.body.textContent ?? "");
ok(
  "the injection attempt stays visible as plain text",
  hazardText.includes("<img src=x onerror=alert(1)>"),
);
// The thread scrolls inside its own pane, so a full-page shot only shows its
// bottom: bring each subject into view first — the restored file cards, then
// the reply's Markdown table and formulas.
// Only the thread's own scroll pane moves (scrollIntoView would also move
// every scrollable ancestor and shift the page under the screenshot).
const centerInThread = (tag, pattern) =>
  page.evaluate(
    ([tag, pattern]) => {
      const el = [...document.querySelectorAll(tag)].find((e) => new RegExp(pattern).test(e.textContent ?? ""));
      if (!el) return false;
      let pane = el.parentElement;
      while (pane && !(/(auto|scroll)/.test(getComputedStyle(pane).overflowY) && pane.scrollHeight > pane.clientHeight)) pane = pane.parentElement;
      if (pane) pane.scrollTop += el.getBoundingClientRect().top - pane.getBoundingClientRect().top - (pane.clientHeight - el.clientHeight) / 2;
      return true;
    },
    [tag, pattern],
  );
ok("after the reload the file cards are in the thread", await centerInThread("figure", "lesson-brief\\.pdf|class-photo\\.png"));
// Viewport captures: a full-page capture resizes the viewport after the pane
// scrolled, and headless Chromium then leaves the newly exposed area unpainted.
const settle = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
await page.waitForTimeout(400);
await settle();
await page.screenshot({ path: `${SHOTS}/org-attachment-cards-reload.png` });
await centerInThread("table", "Simplify");
await page.waitForTimeout(400);
await settle();
await page.screenshot({ path: `${SHOTS}/org-markdown-reply.png` });

// C4: the chat's approval queue. The seeded pending step must offer the real
// approve button (the harness passes canApproveSensitive, so approveAction is
// wired). Asserted, never clicked — a click would run the server action, which
// redirects out of the harness to /login.
ok(
  "the approval step offers the approve button",
  (await page.getByRole("button", { name: "Approve and run for real" }).count()) === 1,
);
await page.screenshot({ path: `${SHOTS}/org-approval-step.png`, fullPage: true });

// Composer: multimodal controls + mode toggle.
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/dev/ai-assistant`, { waitUntil: "networkidle" });
const composer = page.locator("textarea");
ok("the composer is visible", (await composer.count()) > 0);
await composer.click();
await composer.fill("Analyse the results of the latest examination.");
ok("the composer accepts an instruction", (await composer.inputValue()).includes("latest examination"));
ok("the mic control is present", (await page.getByLabel(/speak|speech input/i).count()) > 0);
ok("the image attach control is present", (await page.getByLabel(/Attach an image/).count()) > 0);
ok("the document attach control is present", (await page.getByLabel(/Attach a document/).count()) > 0);
ok("the preview / run-for-real toggle is present", (await page.getByRole("button", { name: "Run for real" }).count()) > 0);
await page.screenshot({ timeout: 45000, path: `${SHOTS}/org-composer-typed.png` });

// Mic honesty: headless Chromium has no microphone — the UI must say so or
// report the browser's own failure, never fake a transcript.
await page.getByLabel(/speak|speech input/i).click();
await page.waitForTimeout(900);
const afterMic = await page.evaluate(() => document.body.textContent ?? "");
ok(
  "voice input is honest without a microphone",
  /does not support speech input|Listening — speak now|microphone did not respond/i.test(afterMic),
  "honest note or live listening state shown",
);
await page.screenshot({ timeout: 45000, path: `${SHOTS}/org-voice-state.png` });

// Attach a real document through the real file input — the chip must appear.
const tmpDoc = path.join("/tmp", "evalora-harness-note.txt");
writeFileSync(tmpDoc, "Photosynthesis practice notes for CE2.");
await page.locator('input[type="file"][accept*="pdf"]').setInputFiles(tmpDoc);
await page.waitForTimeout(600);
const chips = await page.evaluate(() => document.body.textContent ?? "");
ok("a real attached document shows as a removable chip", chips.includes("evalora-harness-note.txt"));
await page.screenshot({ timeout: 45000, path: `${SHOTS}/org-attachment-chip.png` });

// C3 — a send that never reaches the server: abort the action POST, then the
// turn must be an honest error (message + "Connection lost" chip) and the
// composer must keep the text and the file for retry. An aborted fetch never
// reaches the server, so no dev overlay can mask this path.
await page.route("**/dev/ai-assistant*", async (route) => {
  if (route.request().method() === "POST") {
    await route.abort("failed");
    return;
  }
  await route.continue();
});
await composer.click();
await page.keyboard.press("Control+Enter");
await page.waitForTimeout(1500);
const transmission = await page.evaluate(() => document.body.textContent ?? "");
ok(
  "a send that never reaches the server says so",
  transmission.includes("could not reach the assistant"),
);
ok(
  "…and is labelled as a transmission failure",
  transmission.includes("Connection lost"),
);
ok(
  "the composer keeps the text for retry after a transmission failure",
  (await composer.inputValue()).includes("latest examination"),
);
await page.screenshot({ timeout: 45000, path: `${SHOTS}/org-transmission-error.png` });
await page.unroute("**/dev/ai-assistant*");

// Processing feedback runs LAST: the harness has no Supabase session in this
// environment, so the server action's failure trips the dev error overlay and
// unmounts the page. The busy state must be observed before that (and on a
// real dashboard the action resolves instead).
// Processing feedback: delay the server action POST so the busy state is
// observed for real (not asserted from a class name).
await page.route("**/dev/ai-assistant*", async (route) => {
  if (route.request().method() === "POST") {
    await new Promise((r) => setTimeout(r, 2500));
  }
  await route.continue();
});
await composer.click();
await page.keyboard.press("Control+Enter");
await page.waitForTimeout(700);
const busy = await page.evaluate(() => document.body.textContent ?? "");
ok("processing feedback appears while the instruction runs", /Working…/i.test(busy));
// Best-effort evidence shot: taken while the action POST is still pending, so
// the font-settle wait can hang in headless Chromium. The CHECK above is the
// contract; the screenshot is supporting evidence.
await page.screenshot({ timeout: 12000, path: `${SHOTS}/org-composer-processing.png` }).catch(() => {});
await page.waitForTimeout(2600);
await page.unroute("**/dev/ai-assistant*");


/* ── SaaS surface ────────────────────────────────────────────────────── */
console.log("\n▸ SaaS Super Admin console (saas surface)");

for (const vp of VIEWPORTS) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.goto(`${BASE}/dev/ai-assistant?surface=saas`, { waitUntil: "networkidle" });
  const body = await page.evaluate(() => document.body.textContent ?? "");
  ok(`saas welcome renders at ${vp.width}`, /run the platform today|SaaS Super Admin/i.test(body));
  ok(`saas platform prompts offered at ${vp.width}`, /Platform health check/i.test(body));
  // C4 parity: the read-only badge lived where the mode toggle now sits —
  // with showModeToggle on it must be gone, replaced by Preview / Run for
  // real (asserted below) and the page-level approval-queue copy.
  ok(`saas composer no longer claims read-only at ${vp.width}`, !/Read-only platform view/i.test(body));
  ok(`no horizontal overflow at ${vp.width}`, (await overflowX()) <= 1, `${await overflowX()}px`);
  await page.screenshot({ timeout: 45000, path: `${SHOTS}/saas-welcome-${vp.name}.png`, fullPage: true });
}

await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/dev/ai-assistant?surface=saas`, { waitUntil: "networkidle" });
await page.getByText("Recent", { exact: true }).first().click();
await page.waitForTimeout(200);
await page.getByText("Platform health check").first().click();
await page.waitForTimeout(500);
const saasThread = await page.evaluate(() => document.body.textContent ?? "");
ok("the saas conversation shows the platform question", saasThread.includes("Give me a platform health check"));
ok("the saas answer reflects platform data", /3 registered institutions/i.test(saasThread));
ok("the saas preview card shows platform statistics", /Platform-wide statistics/i.test(saasThread));
// C4: the SaaS console offers the same approve button for its queued step —
// super admin is the platform's only approver, so approveAction is always on.
ok(
  "the saas approval step offers the approve button",
  (await page.getByRole("button", { name: "Approve and run for real" }).count()) === 1,
);
await page.screenshot({ timeout: 45000, path: `${SHOTS}/saas-conversation-desktop.png`, fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.screenshot({ timeout: 45000, path: `${SHOTS}/saas-conversation-phone.png`, fullPage: true });
ok("no overflow in saas conversation on phone", (await overflowX()) <= 1, `${await overflowX()}px`);

// C4 parity: the SaaS composer now carries the same preview / run-for-real
// toggle as the organization workspace — writes happen only through the
// approval queue, never silently. (Previously asserted absent.)
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/dev/ai-assistant?surface=saas`, { waitUntil: "networkidle" });
ok(
  "the saas composer has the run-for-real toggle (parity)",
  (await page.getByRole("button", { name: "Run for real" }).count()) > 0,
);
await page.locator("textarea").fill("Which subscriptions need attention?");
await page.screenshot({ timeout: 45000, path: `${SHOTS}/saas-composer-typed.png` });

await browser.close();
console.log(`\nAssistant UI v2: ${checks} checks passed. Screenshots in ${SHOTS}/`);
