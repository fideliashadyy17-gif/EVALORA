// ══════════════════════════════════════════════════════════════════════
// AI phrasing control — real Chromium, six viewports.
//
// The guarantees a browser can hold this component to are render-time ones:
//
//   · opening the page does NOT call a model. Generation is an explicit click,
//     so a provider outage can never empty a page a teacher is reading.
//   · no generated sentence appears anywhere until it is asked for, and when it
//     does it is labelled and shown BESIDE the computed plan, never instead.
//   · without a credential the failure is reported as a sentence a teacher can
//     act on, and the computed plan is untouched.
//
//   node scripts/test-ai-phrasing-browser.mjs
//
// Requires a production build on :3101 built with EVALORA_DEV_HARNESS=1.
import { mkdirSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/ai-phrasing";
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

// Count every request the page makes, so "no provider call on render" is measured
// rather than assumed.
const requests = [];
page.on("request", (request) => requests.push(request.url()));

const overflowX = async () =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

console.log("\n▸ AI phrasing control");
for (const vp of VIEWPORTS) {
  const before = requests.length;
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.goto(`${BASE}/dev/ai-phrasing`, { waitUntil: "networkidle" });
  await page.waitForSelector("[data-harness='ai-phrasing']");

  ok(`no horizontal overflow at ${vp.width}`, (await overflowX()) <= 1, `${await overflowX()}px`);

  // ── Nothing was generated on render ───────────────────────────────────
  const body = await page.$eval("[data-harness='ai-phrasing']", (el) => el.textContent);
  ok(`no AI sentence on render at ${vp.width}`, !/AI phrasing — not a finding/.test(body));
  ok(`the control is offered, not run at ${vp.width}`, /Ask the model to re-word these plans/.test(body));

  const modelCalls = requests
    .slice(before)
    .filter((url) => /openai\.com|anthropic\.com|generativelanguage\.googleapis\.com|api\.arena\.ai/.test(url));
  ok(`no model provider contacted on render at ${vp.width}`, modelCalls.length === 0, `${modelCalls.length} call(s)`);

  // ── The computed plan is present and is not AI-labelled ───────────────
  const plan = await page.$eval("[data-testid='computed-plan']", (el) => el.textContent);
  ok(`the computed plan is shown at ${vp.width}`, /Computed from the marks/.test(plan));
  ok(`the computed plan is not labelled AI at ${vp.width}`, !/AI phrasing/.test(plan));

  await page.screenshot({ path: `${SHOTS}/${vp.name}.png`, fullPage: true });
}

// ── Activating the control requires an authenticated session ─────────────
// The dev harness runs without a session, so this is not a test of phrasing
// itself — that is covered by test-pedagogy-narrative.mjs, which drives the
// provider boundary with an injected transport. What IS testable here, and
// matters, is that the server action cannot be invoked anonymously: the click
// reaches the auth boundary and no generated text can appear.
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/dev/ai-phrasing`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: /Ask the model to re-word these plans/ }).click();
await page.waitForTimeout(4000);
ok(
  "an unauthenticated activation reaches the auth boundary",
  /\/login/.test(page.url()),
  page.url(),
);
const bodyAfter = await page.evaluate(() => document.body.innerText);
ok(
  "and no generated sentence is rendered on the way out",
  !/AI phrasing — not a finding/.test(bodyAfter),
);
await page.screenshot({ path: `${SHOTS}/after-unauthenticated-run.png`, fullPage: true });

// ── Keyboard reachability ───────────────────────────────────────────────
await page.goto(`${BASE}/dev/ai-phrasing`, { waitUntil: "networkidle" });
const focusable = await page.$eval("[data-harness='ai-phrasing'] button", (el) => {
  el.focus();
  return document.activeElement === el;
});
ok("the control is keyboard focusable", focusable);

await browser.close();
console.log(`\n${checks} AI phrasing render-time checks passed across ${VIEWPORTS.length} viewports (real Chromium).\nGeneration itself is covered by test-pedagogy-narrative.mjs.\n`);
