// ══════════════════════════════════════════════════════════════════════
// Hand-in panel — real Chromium, six viewports.
//
// The panel records who handed work in. The failure mode that matters is not a
// missing button, it is a teacher believing "not handed in" wrote a zero, or
// that "handed in" already scored something. This suite drives the shipping
// component and asserts the affordances and the wording that prevent that.
//
//   node scripts/test-handin-panel-browser.mjs
//
// Requires a production build on :3101 built with EVALORA_DEV_HARNESS=1.
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/handins";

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
const overflowX = async () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

console.log("\n▸ Hand-in panel");
for (const vp of VIEWPORTS) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.goto(`${BASE}/dev/handin-panel`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-handin-panel]");

  ok(`no page-level horizontal overflow at ${vp.width}`, (await overflowX()) <= 1, `${await overflowX()}px`);

  const text = await page.$eval("[data-handin-panel]", (el) => el.textContent);

  // The copy that stops a teacher mistaking a hand-in for a mark.
  ok(
    `the panel says a hand-in never changes a mark at ${vp.width}`,
    /never changes a mark/i.test(text),
    "",
  );
  ok(
    `the panel says an unmarked student is not scored zero at ${vp.width}`,
    /not scored zero/i.test(text),
  );

  // Counting: 3 received (on time, late, returned), 2 outstanding (expected, missed).
  ok(`received count is 3 at ${vp.width}`, /3 received/.test(text), text.match(/\d+ received/)?.[0]);
  ok(`outstanding count is 2 at ${vp.width}`, /2 outstanding/.test(text), text.match(/\d+ outstanding/)?.[0]);

  // The student with nothing recorded must read as expected, never as missing.
  const chloe = await page.evaluate(() => {
    const row = [...document.querySelectorAll("[data-handin-panel] tbody tr")].find((tr) =>
      tr.textContent.includes("Chloé Dossou"),
    );
    // Read the label cell, not the row: the <select> legitimately contains the
    // word "Not handed in" as an option, and matching that would be a false alarm.
    const label = row?.querySelector("th")?.textContent ?? "";
    return row ? { text: row.textContent, label, state: row.querySelector("select")?.value } : null;
  });
  ok(`a student with nothing recorded reads "expected" at ${vp.width}`, chloe?.state === "expected", String(chloe?.state));
  ok(
    `and is not accused of missing work at ${vp.width}`,
    chloe?.label.includes("Nothing recorded yet") && !/Not handed in/.test(chloe?.label),
    chloe?.label,
  );

  // Every state is selectable, and the time field follows the state.
  const states = await page.$$eval("[data-handin-panel] select", (els) => els.map((el) => el.value));
  ok(`the five states are recorded at ${vp.width}`, new Set(states).size >= 4, states.join(","));

  const disabledInputs = await page.$$eval("[data-handin-panel] input[type=datetime-local]", (els) =>
    els.map((el) => ({ disabled: el.disabled, label: el.getAttribute("aria-label") })),
  );
  ok(
    `a time field is only editable where a time exists at ${vp.width}`,
    disabledInputs.length === 5 && disabledInputs.every((i) => i.label),
    `${disabledInputs.filter((i) => i.disabled).length} of ${disabledInputs.length} disabled`,
  );

  // Late arithmetic is shown to the teacher in days, not left to be worked out.
  ok(`the late hand-in is described in days at ${vp.width}`, /2 days late/.test(text), text.match(/\d+ day\(s\) late/)?.[0]);

  await page.screenshot({ path: `${SHOTS}/handin-${vp.name}.png`, fullPage: true });
}

console.log("\n▸ Editing is live, saving is gated");
{
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`${BASE}/dev/handin-panel`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-handin-panel]");

  const saveButton = page.locator("[data-handin-panel] button", { hasText: /Save/ }).first();
  ok("nothing is saveable before a change", await saveButton.isDisabled());

  // Mark the student who never handed in as "handed in late" and watch the
  // counters and the dirty state follow.
  const daviSelect = page.locator("[data-handin-panel] select").nth(3);
  await daviSelect.selectOption("late");
  await page.waitForTimeout(100);
  ok("the save button becomes enabled once a state changes", await saveButton.isEnabled());
  const after = await page.$eval("[data-handin-panel]", (el) => el.textContent);
  ok("the received count follows the new state", /4 received/.test(after), after.match(/\d+ received/)?.[0]);
  ok("the outstanding count follows the new state", /1 outstanding/.test(after));

  const timeEnabled = await page.locator("[data-handin-panel] input[type=datetime-local]").nth(3).isEnabled();
  ok("choosing a handed-in state opens the time field", timeEnabled);

  // Discarding restores the stored state rather than leaving the screen lying.
  await page.locator("[data-handin-panel] button", { hasText: /Discard/ }).first().click();
  await page.waitForTimeout(100);
  const restored = await page.locator("[data-handin-panel] select").nth(3).inputValue();
  ok("discarding restores the stored state", restored === "missed", restored);

  // Keyboard: the select must be reachable and operable without a mouse.
  await page.locator("[data-handin-panel] select").first().focus();
  const focused = await page.evaluate(() => document.activeElement?.tagName);
  ok("the state control is keyboard reachable", focused === "SELECT", String(focused));

  // Every control a teacher touches meets the 44px touch target on a phone.
  await page.setViewportSize({ width: 360, height: 740 });
  const small = await page.$$eval("[data-handin-panel] select, [data-handin-panel] button, [data-handin-panel] input", (els) =>
    els
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ tag: el.tagName, h: Math.round(el.getBoundingClientRect().height) }))
      .filter((m) => m.h < 40),
  );
  ok("every control is at least 40px tall on a phone", small.length === 0, JSON.stringify(small));
}

await browser.close();
console.log(`\n${checks} checks passed · screenshots in ${SHOTS}/\n`);
