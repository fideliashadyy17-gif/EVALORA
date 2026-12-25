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

// @sparticuz/chromium runs --single-process: a fresh browser per phase avoids
// the renderer teardown that otherwise hits after several navigations.
const executablePath = await chromium.executablePath();
const launch = () =>
  playwright.launch({
    args: [...chromium.args, "--no-sandbox", "--disable-dev-shm-usage"],
    executablePath,
    headless: true,
  });

let browser = await launch();
let page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const restart = async (width, height) => {
  await browser.close();
  browser = await launch();
  page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
};

try {

  // ── The list view, every viewport ────────────────────────────────────
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    // NOT `networkidle`: the app keeps a long-lived request open (session
    // refresh / live polling), so "no network activity for 500ms" never becomes
    // true and the navigation times out with the page fully rendered. Wait for
    // the DOM we are about to assert on instead — deterministic and faster.
    await page.goto(`${BASE}/dev/exam-browser`, { waitUntil: "domcontentloaded", timeout: 90_000 });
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
    // The date range must be reachable and legible at every width, and it must
    // not push the page into horizontal scroll on a phone.
    {
      const dateInputs = page.locator('input[type="date"]');
      ok(`${vp.name}: both date bounds are present`, (await dateInputs.count()) === 2);
      ok(`${vp.name}: the date controls are visible`, await dateInputs.first().isVisible());
      const box = await dateInputs.first().boundingBox();
      ok(`${vp.name}: the date input has a usable width`, Boolean(box) && box.width >= 100, `${box ? Math.round(box.width) : 0}px`);
    }

    ok(
      `${vp.name}: the footer states a real range`,
      /21.*40.*1[,\u202f\u00a0]?284/.test(footer),
      footer,
    );

    await page.screenshot({ path: `${SHOTS}/list-${vp.name}.png`, fullPage: true });
  }

  // ── The competition view: the structure must be legible ──────────────
  {
    await restart(1440, 1000);
    // NOT `networkidle`: the app keeps a long-lived request open (session
    // refresh / live polling), so "no network activity for 500ms" never becomes
    // true and the navigation times out with the page fully rendered. Wait for
    // the DOM we are about to assert on instead — deterministic and faster.
    await page.goto(`${BASE}/dev/exam-browser`, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.getByRole("button", { name: "Competitions" }).click();
    await page.waitForSelector("text=Elimination Round", { timeout: 30_000 });

    const body = await page.locator("body").innerText();
    ok("competitions: both events are shown", body.includes("ABACUS MENTAL MATH COMPETITION") && body.includes("Oak International School Mental Math Competition"));
    ok("competitions: the academic year is shown", body.includes("2026/2027"));
    ok("competitions: phases are ordered and labelled", ["Elimination Round", "Quarter-Final", "Semi-Final", "Final"].every((p) => body.includes(p)));
    ok("competitions: phase paper counts are shown", /1 paper|2 papers|4 papers|7 papers/.test(body));

    // ── Phase attribution, checked in the rendered DOM ──────────────────
    // The fixture has two grades in ABACUS across four rounds, plus one
    // unstaged paper and one contradictory link. A wrong implementation files
    // the quarter-final, semi-final and final papers under Elimination; these
    // assertions are what make that visible in the rendered page.
    {
      // Read every bucket header from the rendered text. A phased bucket reads
      // "<Round>\n<Grade>\n<N> paper(s)"; the two special buckets read
      // "<Label>\n<N> paper(s)" and carry their explanation afterwards. Anchor
      // on the count line, which every bucket has, and take the nearest label
      // above it — that tolerates both shapes without inventing a position.
      const LABELS = ["Elimination Round", "Quarter-Final", "Semi-Final", "Final", "Unstaged", "Needs attention"];
      const lines = body.split("\n").map((l) => l.trim());
      const buckets = [];
      for (let i = 0; i < lines.length; i += 1) {
        const m = /^(\d+) papers?$/.exec(lines[i]);
        if (!m) continue;
        // Walk back over the grade line, if there is one, to the label.
        let j = i - 1;
        let grade = "";
        if (j >= 0 && !LABELS.includes(lines[j])) {
          grade = lines[j];
          j -= 1;
        }
        if (j >= 0 && LABELS.includes(lines[j])) {
          buckets.push({ round: lines[j], grade, papers: Number(m[1]) });
        }
      }
      ok("attribution: phase buckets are rendered", buckets.length >= 8, `${buckets.length} buckets`);

      const sum = buckets.reduce((n, b) => n + b.papers, 0);
      ok("attribution: every paper is counted exactly once", sum === 12, `buckets sum to ${sum}, fixture has 12`);

      // The specific collapse: with the old code all eight ABACUS papers landed
      // in one Elimination bucket holding 8. Correct behaviour is 1 per grade.
      const elimination = buckets.filter((b) => b.round === "Elimination Round");
      ok("attribution: Elimination holds only its own papers",
        elimination.every((b) => b.papers === 1),
        elimination.map((b) => `${b.grade}=${b.papers}`).join(", "));

      // Ordering still follows the stored sort.
      const rounds = [...new Set(buckets.map((b) => b.round).filter((r) => r !== "Unstaged" && r !== "Needs attention"))];
      ok("attribution: rounds appear in stored sort order",
        rounds.join(",") === "Elimination Round,Quarter-Final,Semi-Final,Final", rounds.join(","));

      ok("attribution: the unstaged paper is its own bucket",
        buckets.some((b) => b.round === "Unstaged" && b.papers === 1));
      ok("attribution: the contradictory link is flagged, not filed",
        buckets.some((b) => b.round === "Needs attention" && b.papers === 1));
      // Two grades in ABACUS plus one in the Oak event = three elimination
      // buckets, all distinct. The old code produced exactly one across both
      // events. Scoped by grade name because the two events are distinct groups.
      ok("attribution: each grade gets its own bucket for the same round",
        elimination.length === 3 && new Set(elimination.map((b) => b.grade)).size === 3,
        elimination.map((b) => b.grade).join(" / "));
    }
    await page.screenshot({ path: `${SHOTS}/competitions-desktop-1440.png`, fullPage: true });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    const mOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok("competitions: no horizontal overflow at 390", mOverflow <= 1, `${mOverflow}px`);
    await page.screenshot({ path: `${SHOTS}/competitions-phone-390.png`, fullPage: true });
  }

  // ── The empty state ──────────────────────────────────────────────────
  {
    await restart(1440, 900);
    await page.goto(`${BASE}/dev/exam-browser?state=empty`, { waitUntil: "domcontentloaded", timeout: 90_000 });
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
