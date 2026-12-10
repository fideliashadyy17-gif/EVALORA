// ══════════════════════════════════════════════════════════════════════
// Examination browser — real Chromium, desktop and mobile.
//
// Screenshots the shipping browser components (mounted by /dev/exam-browser with
// the same props the pages pass) and measures the things that actually break:
//
//   * horizontal page overflow at 1440 / 1280 / 1024 / 768 / 390 / 360;
//   * the category tabs reporting real counts rather than placeholders;
//   * the pagination footer stating a real range;
//   * competition grouping showing event, edition and phase;
//   * the empty state saying something useful.
//
//   node scripts/screenshot-exam-browser.mjs
//
// Requires a dev server on :3101 with EVALORA_DEV_HARNESS=1.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/exam-browser";
mkdirSync(SHOTS, { recursive: true });

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "laptop-1280", width: 1280, height: 800 },
  { name: "tablet-1024", width: 1024, height: 768 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "phone-390", width: 390, height: 844 },
  { name: "phone-360", width: 360, height: 740 },
];

let checks = 0;
let failures = 0;

function ok(label, condition, detail = "") {
  checks += 1;
  if (condition) {
    console.log(`PASS  ${label}${detail ? `  ${detail}` : ""}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${label}${detail ? `  ${detail}` : ""}`);
  }
}

const browser = await playwright.launch({
  args: [...chromium.args, "--no-sandbox", "--disable-dev-shm-usage"],
  executablePath: await chromium.executablePath(),
  headless: true,
});

try {
  // One page, resized per viewport: @sparticuz/chromium runs --single-process,
  // and opening a second page in that mode tears the browser down.
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

  // ── The list view, every viewport ────────────────────────────────────
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto(`${BASE}/dev/exam-browser`, { waitUntil: "networkidle", timeout: 90_000 });
    await page.waitForSelector("text=All examinations", { timeout: 60_000 });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    ok(`${vp.name}: no horizontal overflow`, overflow <= 1, `${overflow}px`);

    const tabs = await page.locator('[role="tab"]').allInnerTexts();
    ok(`${vp.name}: five category tabs are present`, tabs.length === 5, tabs.map((t) => t.replace(/\s+/g, " ")).join(" | "));
    // Counts are formatted for the viewer's locale, so accept either grouping.
    const flat = tabs.join(" ").replace(/\s+/g, " ");
    ok(
      `${vp.name}: tabs show real counts, not zero placeholders`,
      /1[,\u202f\u00a0]?284/.test(flat) && /\b148\b/.test(flat) && /\b104\b/.test(flat),
      flat,
    );

    const footer = (await page.locator("text=/Showing/").first().innerText()).replace(/\s+/g, " ");
    ok(
      `${vp.name}: the footer states a real range`,
      /21.*40.*1[,\u202f\u00a0]?284/.test(footer),
      footer,
    );

    await page.screenshot({ path: `${SHOTS}/list-${vp.name}.png`, fullPage: true });
  }

  // ── The competition view: the structure must be legible ──────────────
  {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${BASE}/dev/exam-browser`, { waitUntil: "networkidle", timeout: 90_000 });
    await page.getByRole("button", { name: "Competitions" }).click();
    await page.waitForSelector("text=Elimination Round", { timeout: 30_000 });

    const body = await page.locator("body").innerText();
    ok("competitions: both events are shown", body.includes("ABACUS MENTAL MATH COMPETITION") && body.includes("Oak International School Mental Math Competition"));
    ok("competitions: the academic year is shown", body.includes("2026/2027"));
    ok("competitions: phases are ordered and labelled", ["Elimination Round", "Quarter-Final", "Semi-Final", "Final"].every((p) => body.includes(p)));
    ok("competitions: phase paper counts are shown", /1 paper|2 papers|4 papers|7 papers/.test(body));

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok("competitions: no horizontal overflow at 1440", overflow <= 1, `${overflow}px`);

    await page.screenshot({ path: `${SHOTS}/competitions-desktop-1440.png`, fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    const mOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok("competitions: no horizontal overflow at 390", mOverflow <= 1, `${mOverflow}px`);
    await page.screenshot({ path: `${SHOTS}/competitions-phone-390.png`, fullPage: true });
  }

  // ── The empty state ──────────────────────────────────────────────────
  {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/dev/exam-browser?state=empty`, { waitUntil: "networkidle", timeout: 90_000 });
    const body = await page.locator("body").innerText();
    ok("empty state: names the situation", body.includes("No examinations match these filters"));
    ok("empty state: tells the reader what to do", body.includes("clear the filters"));
    await page.screenshot({ path: `${SHOTS}/empty-desktop-1440.png`, fullPage: true });
  }
} finally {
  await browser.close();
}

console.log(`\n${checks - failures} checks passed of ${checks} — screenshots in ${SHOTS}/`);
process.exit(failures === 0 ? 0 : 1);
