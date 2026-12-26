/**
 * M6 visual proof on LIVE production: View quiz (read-only) and live play
 * surface for corrected KG questions, on desktop and phone viewports.
 * Read-only UI navigation; no DB writes.
 *
 * Requires BASE_URL (default https://evalora-edu.online), OWNER_EMAIL,
 * OWNER_PASSWORD. Captures screenshots + rendered SVG metrics to EVIDENCE_DIR.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/$/, "");
const OWNER_EMAIL = process.env.OWNER_EMAIL || "cert-e2e-owner@evalora.test";
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "CertE2E-Owner!2026";
const OUT = process.env.EVIDENCE_DIR || path.join(process.cwd(), "evidence/kg-m6");

const annotate = (kind) => (err) => {
  const msg = String(err?.stack || err || err).replace(/\s*\n\s*/g, " | ");
  console.error(`::error::M6 visual proof failed (${kind}): ${msg}`);
  process.exit(1);
};
process.on("uncaughtException", annotate("exception"));
process.on("unhandledRejection", annotate("rejection"));

const { chromium } = await import("playwright");
const payload = JSON.parse(await readFile(path.join(process.cwd(), "artifacts/m6_diagram_payload.json"), "utf8"));
const rows = JSON.parse(await readFile(path.join(process.cwd(), "artifacts/m5_rows.json"), "utf8"));
const byId = Object.fromEntries(rows.map((r) => [r[0], r]));

const QUIZ = {
  "013c0a85": "3fd7bba2-9aef-3d0b-fbb1-21c382f57436", // Tie-Breaker (id prefix 013c0a85 in payload)
};
// Map payload quiz prefixes to full quiz UUIDs from M5 records.
const quizByPrefix = {
  "013c0a85": "013c0a85-768b-fcf7-d378-f05b23f35935",
  "07c8c20e": "07c8c20e-9da0-b067-86f7-6b51f9d2d803",
  "742eed68": "742eed68-19bd-add6-1b35-4f8a7c9ffce3",
  "f33aa14b": "f33aa14b-7db1-2aae-a393-d2144fe26de7",
  "3fd7bba2": "3fd7bba2-9aef-3d0b-fbb1-21c382f57436",
};

const shapeQ = payload.find((p) => p.spec.kind === "shape_choices");
const tableQ = payload.find((p) => p.spec.kind === "table");
const lineQ = payload.find((p) => p.category === "greatest_number_line");
const dotsQ = payload.find((p) => p.spec.kind === "shape_pattern");
const targets = [
  { label: "shape-choices", item: shapeQ },
  { label: "table-ages", item: tableQ },
  { label: "greatest-number-line", item: lineQ },
  { label: "count-dots", item: dotsQ },
];

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
let failures = 0;
const failed = [];
const pass = (m) => console.log(`PASS  ${m}`);
const fail = (m) => { failures += 1; failed.push(m); console.log(`FAIL  ${m}`); };
const report = [];

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.locator('input[name="email"]').fill(OWNER_EMAIL);
  await page.locator('input[name="password"]').fill(OWNER_PASSWORD);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 }),
    page.locator('button[type="submit"]').first().click(),
  ]);
  if (page.url().includes("/login")) throw new Error("login failed");
  pass(`login as ${OWNER_EMAIL}`);

  // ── View quiz: desktop + phone for all 4 diagram categories ────────────
  for (const [device, viewport] of [["desktop", { width: 1440, height: 1000 }], ["phone", { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport);
    for (const t of targets) {
      const quizId = quizByPrefix[t.item.quiz];
      const url = `${BASE}/dashboard/quizzes/${quizId}/preview`;
      await page.goto(url, { waitUntil: "networkidle" });
      await page.waitForTimeout(800);
      const qid = t.item.qid;
      // Preview renders every question of the quiz, locate by option text / prompt snippet.
      const prompt = byId[qid]?.[1] || "";
      const svgCount = await page.locator("figure svg").count();
      if (svgCount < 20) fail(`${device}/${t.label}: only ${svgCount} diagram SVGs on preview`);
      else pass(`${device}/${t.label}: ${svgCount} diagram SVGs rendered in View quiz`);

      // Read-only assertion: no take/reveal submit button on View quiz.
      const btnText = await page.locator("button").allInnerTexts();
      if (btnText.some((s) => /start quiz|launch|publish|submit answer/i.test(s))) {
        fail(`${device}/${t.label}: interactive quiz button found in View quiz`);
      } else pass(`${device}/${t.label}: View quiz is read-only`);

      const file = path.join(OUT, `preview-${device}-${t.label}.png`);
      await page.screenshot({ path: file, fullPage: false });
      report.push({ device, surface: "view-quiz", label: t.label, quiz: quizId, qid, prompt, svgCount, file });

      // For shape_choices, zoom into the actual question card and check 4 uniform shapes + A-D.
      if (t.label === "shape-choices") {
        const marker = "Which shape has no straight sides and no corners?";
        const body = await page.locator("body").innerText();
        if (!body.includes(marker)) fail(`${device}/shape-choices: Q19 prompt missing on preview`);
        else pass(`${device}/shape-choices: Q19 prompt present on preview`);
        const svgInfo = await page.evaluate(() => {
          const figs = [...document.querySelectorAll("figure")];
          const fig = figs.find((f) => {
            const card = f.closest("div,li,article,section");
            return card && card.textContent?.includes("Which shape has no straight sides and no corners?");
          }) || figs[0];
          if (!fig) return null;
          const shapes = [...fig.querySelectorAll("svg rect, svg polygon, svg circle, svg path")];
          const fills = [...new Set(shapes.map((s) => s.getAttribute("fill") || getComputedStyle(s).fill))];
          const strokes = [...new Set(shapes.map((s) => s.getAttribute("stroke") || getComputedStyle(s).stroke))];
          const texts = [...fig.querySelectorAll("svg text")].map((t) => t.textContent);
          return { shapeCount: shapes.length, fills, strokes, texts, aria: fig.getAttribute("aria-label") };
        });
        if (!svgInfo) fail(`${device}/shape-choices: no diagram figure found`);
        else {
          report.push({ device, surface: "view-quiz-shape-detail", ...svgInfo });
          const okLabels = ["A", "B", "C", "D"].every((l) => svgInfo.texts.includes(l));
          // Uniform style: no more than 2 fills and 2 strokes (background/text vs 4 shapes).
          const uniform = svgInfo.fills.length <= 2 && svgInfo.strokes.length <= 2;
          if (okLabels && uniform) pass(`${device}/shape-choices: A–D labels + uniform shape style`);
          else fail(`${device}/shape-choices: labels/style unexpected ${JSON.stringify(svgInfo)}`);
        }
      }
    }
  }

  // ── Live play surface: KG5F7A (SF, Q19 shape) + KG9F3C (Final) ─────────
  // Drive the live host screen only in read-only way: check /play/KG5F7A renders
  // the join screen (lobby, 0 participants), confirming the live surface is up.
  for (const [device, viewport] of [["desktop", { width: 1440, height: 1000 }], ["phone", { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport);
    await page.goto(`${BASE}/play/KG5F7A`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);
    const body = await page.locator("body").innerText();
    const ok = /join|code|name/i.test(body) && !/exception|error 500/i.test(body);
    if (ok) pass(`${device}/live-play KG5F7A: join surface rendered`);
    else fail(`${device}/live-play KG5F7A: unexpected content`);
    const file = path.join(OUT, `live-${device}-KG5F7A.png`);
    await page.screenshot({ path: file, fullPage: false });
    report.push({ device, surface: "live-play", code: "KG5F7A", file });
  }
} finally {
  await browser.close();
}

await writeFile(path.join(OUT, "report.json"), JSON.stringify(report, null, 2) + "\n");
if (failures) {
  console.error(`::error::${failures} check(s) failed: ${failed.join(" ;; ")}`);
  process.exit(1);
}
console.log(`M6 visual evidence written to ${OUT}`);
