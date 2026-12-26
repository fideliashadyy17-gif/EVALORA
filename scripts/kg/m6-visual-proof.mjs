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
// Map payload quiz prefixes to full quiz UUIDs from M5 records.
const quizByPrefix = {
  "013c0a85": "013c0a85-768b-fcf7-d378-f05b23f35935",
  "07c8c20e": "07c8c20e-9da0-b067-86f7-6b51f9d2d803",
  "742eed68": "742eed68-19bd-add6-1b35-4f8a7c9ffce3",
  "f33aa14b": "f33aa14b-7db1-2aae-a393-d2144fe26de7",
  "3fd7bba2": "3fd7bba2-9aef-3d0b-fbb1-21c382f57436",
};

const targets = [
  // SF Q19 — the exact question the user reported (circle = C).
  { label: "shape-choices-sf-q19", item: payload.find((p) => p.qid === "bf96ca90-9c91-4d49-b96a-a36bf5c5506b"), marker: "Which shape has no straight sides and no corners?" },
  // TB Q17 — English square = A.
  { label: "shape-choices-tb-q17", item: payload.find((p) => p.qid === "289d6f7d-d4f7-4449-8d5e-1d6be3d1f169"), marker: "Which shape has 4 equal straight sides?" },
  { label: "table-ages", item: payload.find((p) => p.spec.kind === "table"), marker: "Ana" },
  { label: "greatest-number-line", item: payload.find((p) => p.category === "greatest_number_line"), marker: null },
  { label: "count-dots", item: payload.find((p) => p.spec.kind === "shape_pattern"), marker: null },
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
  // QuizPreviewClient shows one question at a time; select by sidebar button
  // "Question N" where N is the quiz_questions.position of the target Q.
  for (const [device, viewport] of [["desktop", { width: 1440, height: 1000 }], ["phone", { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport);
    for (const t of targets) {
      const quizId = quizByPrefix[t.item.quiz];
      await page.goto(`${BASE}/dashboard/quizzes/${quizId}/preview`, { waitUntil: "networkidle" });
      const idx = await page.evaluate((pos) => {
        const btns = [...document.querySelectorAll("button")];
        return btns.findIndex((b) => {
          const label = b.innerText || b.querySelector("span")?.textContent || "";
          const m = label.match(/^\s*Question\s*(\d+)/i);
          return m && Number(m[1]) === pos;
        });
      }, t.item.pos);
      if (idx < 0) {
        const buttons = JSON.stringify((await page.locator("button").allInnerTexts()).slice(0, 30));
        throw new Error(`Cannot find Question ${t.item.pos} button on ${page.url()} | buttons=${buttons}`);
      }
      await page.locator("button").nth(idx).click();
      await page.waitForTimeout(500);
      // Scroll the rendered question diagram into view so phone captures show it.
      await page.locator("figure").first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      const svgCount = await page.locator("figure svg, svg[role='img']").count();
      const tableCount = await page.locator("figure table").count();
      const diagramCount = svgCount + tableCount;
      if (diagramCount < 1) fail(`${device}/${t.label}: no diagram rendered in View quiz`);
      else pass(`${device}/${t.label}: ${diagramCount} diagram(s) rendered in View quiz (${svgCount} SVG, ${tableCount} table)`);

      const btnText = await page.locator("button").allInnerTexts();
      if (btnText.some((s) => /start quiz|launch|publish|submit answer/i.test(s))) {
        fail(`${device}/${t.label}: interactive quiz button found in View quiz`);
      } else pass(`${device}/${t.label}: View quiz is read-only`);

      const body = await page.locator("body").innerText();
      if (t.marker && !body.includes(t.marker)) fail(`${device}/${t.label}: marker "${t.marker}" missing`);
      else if (t.marker) pass(`${device}/${t.label}: target prompt visible`);

      const file = path.join(OUT, `preview-${device}-${t.label}.png`);
      await page.screenshot({ path: file, fullPage: false });
      const detail = await page.evaluate(() => {
        const shapeSvgs = [...document.querySelectorAll("svg[role='img'][aria-label*=': ']")];
        const shapes = shapeSvgs.map((s) => s.firstElementChild);
        return {
          shapeCount: shapes.length,
          fills: [...new Set(shapes.map((s) => s?.getAttribute("fill")))],
          strokes: [...new Set(shapes.map((s) => s?.getAttribute("stroke")))],
          ariaLabels: shapeSvgs.map((s) => s.getAttribute("aria-label")),
          texts: [...document.querySelectorAll("p, svg text")].map((el) => el.textContent?.trim()).filter(Boolean),
        };
      });
      report.push({ device, surface: "view-quiz", label: t.label, quiz: quizId, qid: t.item.qid, pos: t.item.pos, svgCount, tableCount, ...detail, file });

      if (t.label.startsWith("shape-choices")) {
        const okLabels = ["A", "B", "C", "D"].every((l) => detail.texts.includes(l));
        const uniform = detail.shapeCount === 4 && detail.fills.length === 1
          && detail.strokes.length === 1 && detail.strokes[0] === "#0a5c36";
        if (okLabels && uniform) pass(`${device}/${t.label}: 4 uniform shapes + A–D labels`);
        else fail(`${device}/${t.label}: labels/style unexpected ${JSON.stringify(detail)}`);
      }
    }
  }

  // ── Live play surface: real /api/live/state question rendering ─────────
  // Temporary isolated session M6PROOF1 on SF quiz at index 18 (= Q19), no
  // competition link, with one proof participant. Nothing is written by the UI.
  const identity = {
    participant_id: process.env.PROOF_PARTICIPANT_ID || "a6b60000-0000-4000-8000-000000000119",
    access_token: process.env.PROOF_ACCESS_TOKEN || "a6b60000-0000-4000-8000-000000000219",
    session_id: process.env.PROOF_SESSION_ID || "a6b60000-0000-4000-8000-000000000019",
  };
  for (const [device, viewport] of [["desktop", { width: 1440, height: 1000 }], ["phone", { width: 390, height: 844 }]]) {
    await page.setViewportSize(viewport);
    await page.goto(`${BASE}/play/M6PROOF1`, { waitUntil: "networkidle" });
    await page.evaluate((id) => localStorage.setItem("evalora-play-M6PROOF1", JSON.stringify(id)), identity);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    const body = await page.locator("body").innerText();
    if (!body.includes("Which shape has no straight sides and no corners?")) {
      fail(`${device}/live-play M6PROOF1: Q19 prompt missing`);
    } else pass(`${device}/live-play M6PROOF1: Q19 prompt live`);
    const liveShapes = await page.evaluate(() => {
      const shapeSvgs = [...document.querySelectorAll("svg[role='img'][aria-label*=': ']")];
      const shapes = shapeSvgs.map((s) => s.firstElementChild);
      return {
        shapeCount: shapes.length,
        fills: [...new Set(shapes.map((s) => s?.getAttribute("fill")))],
        strokes: [...new Set(shapes.map((s) => s?.getAttribute("stroke")))],
        ariaLabels: shapeSvgs.map((s) => s.getAttribute("aria-label")),
      };
    });
    const liveOk = liveShapes.shapeCount === 4 && liveShapes.fills.length === 1
      && liveShapes.strokes.length === 1 && liveShapes.strokes[0] === "#0a5c36";
    if (liveOk) pass(`${device}/live-play M6PROOF1: 4 uniform shapes rendered live`);
    else fail(`${device}/live-play M6PROOF1: unexpected shapes ${JSON.stringify(liveShapes)}`);
    await page.locator("figure").first().scrollIntoViewIfNeeded().catch(() => {});
    const file = path.join(OUT, `live-${device}-M6PROOF1-Q19.png`);
    await page.screenshot({ path: file, fullPage: false });
    report.push({ device, surface: "live-play", code: "M6PROOF1", ...liveShapes, file });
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
