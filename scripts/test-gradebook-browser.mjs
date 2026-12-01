// ══════════════════════════════════════════════════════════════════════
// Academic workspace — real Chromium, six viewports.
//
// Mounts the SHIPPING components (GradebookTable, StudentRecordView,
// ClassOverview) through /dev/* with synthetic props, and measures what breaks a
// teacher's screen rather than what the unit tests already prove about the maths:
//
//   * horizontal overflow of a wide grid at 360px, and a student column that
//     stays reachable while the marks scroll;
//   * a missing mark rendering as 0 — the single most damaging gradebook bug;
//   * a draft leaking into a student's average;
//   * a record-only mark inflating a result;
//   * a comment or feedback line that is unreachable on a phone;
//   * contrast below WCAG 1.4.3 on the figures themselves.
//
//   node scripts/test-gradebook-browser.mjs
//
// Requires a production build on :3101 built with EVALORA_DEV_HARNESS=1.
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/gradebook";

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

const overflowX = async () =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

mkdirSync(SHOTS, { recursive: true });

const executablePath = await chromium.executablePath();
const browser = await playwright.launch({ headless: true, executablePath, args: chromium.args });
// `@sparticuz/chromium` is single-process: a second newPage() kills the browser.
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

console.log("\n▸ Gradebook grid");
for (const vp of VIEWPORTS) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.goto(`${BASE}/dev/gradebook`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-harness=gradebook] table");

  // The grid scrolls inside its own container; the page itself must never
  // scroll sideways, or the teacher loses the class name and the term.
  ok(`no page-level horizontal overflow at ${vp.width}`, (await overflowX()) <= 1, `${await overflowX()}px`);

  // The first cell of each row is a `<th scope="row">` (the sticky student
  // column), so the row must be read across both `th` and `td`.
  const rows = await page.$$eval("[data-harness=gradebook] tbody tr", (trs) =>
    trs.map((tr) => [...tr.querySelectorAll("th,td")].map((cell) => cell.textContent.trim())),
  );
  ok(`every student has a row at ${vp.width}`, rows.length === 3, `${rows.length} rows`);

  // The missing-mark rule, checked on the rendered DOM rather than the model:
  // Kwame has no Class Test and Fatou has nothing at all.
  const flat = rows.map((r) => r.join("|"));
  ok(
    `a missing mark renders as an em dash, never a zero at ${vp.width}`,
    flat.some((r) => r.includes("Kwame Mensah") && /—/.test(r)) && !flat.some((r) => r.includes("Kwame Mensah") && /\b0\s*\/\s*20\b/.test(r)),
    flat.find((r) => r.includes("Kwame")),
  );
  ok(
    `an unassessed student shows no average at ${vp.width}`,
    flat.some((r) => r.includes("Fatou Ndiaye") && r.includes("—")),
    flat.find((r) => r.includes("Fatou")),
  );

  // The draft must not be counted, so Awa's average is 80 % (18/20 and 14/20),
  // not 86.7 % which a leak of the 20/20 draft would produce.
  const awa = flat.find((r) => r.includes("Awa Diallo")) ?? "";
  ok(`a draft never enters the average at ${vp.width}`, awa.includes("80") && !awa.includes("86"), awa);
  // The participation column is a record-only mark: its score is visible in the
  // grid (Fatou's "2") but it must produce no average for her, because a
  // record-only assessment never enters a consolidated result.
  const headers = await page.$$eval("[data-harness=gradebook] thead th", (ths) => ths.map((t) => t.textContent));
  ok(
    `a record-only assessment is shown at ${vp.width}`,
    headers.some((h) => h.includes("Participation")),
    headers.filter((h) => h.trim()).slice(-4).join(" / "),
  );
  ok(
    `a record-only mark yields no average at ${vp.width}`,
    flat.find((r) => r.includes("Fatou"))?.includes("2") && flat.find((r) => r.includes("Fatou"))?.includes("—"),
    flat.find((r) => r.includes("Fatou")),
  );

  // The student column is sticky: on a phone the marks scroll but the name does not.
  const sticky = await page.$eval("[data-harness=gradebook] tbody tr th, [data-harness=gradebook] tbody tr td", (el) => {
    const cs = getComputedStyle(el);
    return { position: cs.position, left: cs.left };
  });
  ok(`student column is pinned at ${vp.width}`, sticky.position === "sticky", JSON.stringify(sticky));

  const contrast = await page.evaluate((sel) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const parse = (css) => {
      if (!css || css === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = "#000";
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
    };
    const lum = ({ r, g, b }) => {
      const f = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const el = document.querySelector(sel);
    if (!el) return null;
    const fg = parse(getComputedStyle(el).color);
    let n = el;
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    while (n && n !== document.documentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c.a > 0.6) { bg = c; break; }
      n = n.parentElement;
    }
    const a = lum(fg);
    const b = lum(bg);
    return { ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), color: getComputedStyle(el).color, bg: getComputedStyle(n).backgroundColor };
  }, "[data-harness=gradebook] tbody td span");
  const hint = await page.$("[data-scroll-hint=gradebook]");
  const hintVisible = hint ? await hint.isVisible() : false;
  ok(
    `the sideways-scroll hint is ${vp.width < 640 ? "shown" : "hidden"} at ${vp.width}`,
    vp.width < 640 ? hintVisible : !hintVisible,
    `visible=${hintVisible}`,
  );
  if (vp.width < 640) {
    const scrollable = await page.$eval(
      "[data-scroll-region=gradebook]",
      (el) => el.scrollWidth > el.clientWidth,
    );
    ok(`the grid really does scroll inside its region at ${vp.width}`, scrollable);
  }

  ok(
    `figure contrast meets 4.5:1 at ${vp.width}`,
    !contrast || contrast.ratio >= 4.5,
    contrast ? `${contrast.ratio.toFixed(2)}:1 ${contrast.color} on ${contrast.bg}` : "no figure",
  );

  await page.screenshot({ path: `${SHOTS}/gradebook-${vp.name}.png`, fullPage: true });
}

console.log("\n▸ Student record");
for (const vp of VIEWPORTS) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.goto(`${BASE}/dev/student-record`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-harness=student-record]");

  ok(`student record fits at ${vp.width}`, (await overflowX()) <= 1, `${await overflowX()}px`);

  const text = await page.$eval("[data-harness=student-record]", (el) => el.textContent);
  // 18/20 + 13/20 → 77.5 %. The draft 20/20 would drag it to 85 %.
  ok(`the record average is 77.5% at ${vp.width}`, /77[.,]5/.test(text), text.match(/[\d.,]+%/)?.[0]);
  ok(`the draft is not part of the record at ${vp.width}`, !/85/.test(text));
  ok(`feedback is rendered at ${vp.width}`, text.includes("Show the method next time"));
  ok(
    `feedback is not clipped at ${vp.width}`,
    await page.evaluate(() =>
      [...document.querySelectorAll("[data-harness=student-record] *")]
        .filter((el) => el.children.length === 0 && el.textContent.includes("Show the method"))
        .every((el) => el.scrollHeight <= el.clientHeight + 1),
    ),
  );

  await page.screenshot({ path: `${SHOTS}/student-record-${vp.name}.png`, fullPage: true });
}

console.log("\n▸ Class overview");
for (const vp of VIEWPORTS) {
  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.goto(`${BASE}/dev/class-overview`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-harness=class-overview]");

  ok(`class overview fits at ${vp.width}`, (await overflowX()) <= 1, `${await overflowX()}px`);

  const text = await page.$eval("[data-harness=class-overview]", (el) => el.textContent);
  ok(`class average is shown at ${vp.width}`, /80/.test(text), text.match(/[\d.,]+%/)?.[0]);

  // Task D: the marking page of milestone 1 must be reachable from inside the
  // academic workspace, and the counts must come from the marking queue rather
  // than a second definition of "unmarked".
  const markingHref = await page.$eval("[data-marking-link]", (el) => el.getAttribute("href")).catch(() => null);
  ok(`the marking queue is linked at ${vp.width}`, markingHref === "/dashboard/exams/ex1/grade/at1", String(markingHref));
  ok(`the marking queue count is shown at ${vp.width}`, /12 scripts awaiting marking/.test(text));
  ok(`the marking card names the next examination at ${vp.width}`, /next: Term 1 Paper/.test(text));
  // The third assessment in the fixture has no marks at all, and Kwame has no
  // marks at all: both must be visible as "nothing yet", never as a zero.
  ok(`an assessment with no marks is flagged at ${vp.width}`, /no marks at all/i.test(text));
  ok(
    `a student with no marks shows no average at ${vp.width}`,
    await page.evaluate(() => {
      const li = [...document.querySelectorAll("[data-harness=class-overview] li")].find((el) =>
        el.textContent.includes("Kwame Mensah"),
      );
      return Boolean(li) && li.textContent.includes("—") && !li.textContent.includes("0%");
    }),
  );

  await page.screenshot({ path: `${SHOTS}/class-overview-${vp.name}.png`, fullPage: true });
}

await browser.close();
console.log(`\n${checks} checks passed · screenshots in ${SHOTS}/\n`);
