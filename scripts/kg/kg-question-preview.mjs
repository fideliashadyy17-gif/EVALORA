/**
 * KG Abacus question-rendering proof: drives the LIVE production question
 * bank UI as the super-admin owner and captures the rendered diagrams —
 * the same RichContent → assessDiagramBlock → AssessDiagram SVG pipeline
 * the exam/competition delivery uses.
 *
 * Captures:
 *   01-kg-question-bank.png          list filtered to class KG (draft rows)
 *   02..04-question-*.png            full question preview: one English grid
 *                                    count, one French Venn/tape, one English
 *                                    shape-pattern — each must show a real
 *                                    <svg> diagram inside <figure>.
 *
 * Requires: BASE_URL (default https://evalora-edu.online), OWNER_EMAIL,
 * OWNER_PASSWORD (fixture owner — super admin).
 * No database writes; read-only UI navigation.
 */
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/$/, "");
const OWNER_EMAIL = process.env.OWNER_EMAIL || "cert-e2e-owner@evalora.test";
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "CertE2E-Owner!2026";
const KG_CLASS = "0a400000-0000-4000-8000-000000000100";
const OUT = process.env.EVIDENCE_DIR || path.join(process.cwd(), "evidence/kg-questions");

const { chromium } = await import("playwright");

const bank = JSON.parse(await readFile(path.join(process.cwd(), "scripts/kg/kg-abacus-bank.json"), "utf8"));
const diagramKind = (q) => {
  const node = (q.prompt_doc.content || []).find((n) => n.type === "assessDiagramBlock");
  return node ? node.attrs.spec.kind : null;
};
const pick = (lang, kinds) =>
  bank.questions.find((q) => q.generation_meta.language === lang && kinds.includes(diagramKind(q)));
const targets = [
  { label: "en-grid-count", q: pick("English", ["grid_pattern"]) },
  { label: "fr-diagram", q: pick("Français", ["venn2", "tape", "grid_pattern"]) },
  { label: "en-shape-pattern", q: pick("English", ["shape_pattern"]) },
];
for (const t of targets) {
  if (!t.q) {
    console.error(`::error::could not find a target question for ${t.label}`);
    process.exit(1);
  }
  console.log(`target ${t.label}: ${t.q.id} (${diagramKind(t.q)}) — ${t.q.prompt.slice(0, 70)}…`);
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
let failures = 0;
const pass = (m) => console.log(`PASS  ${m}`);
const fail = (m) => {
  failures += 1;
  console.log(`FAIL  ${m}`);
};

try {
  // ── login as the super-admin owner ──────────────────────────────────────
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.locator('input[name="email"]').fill(OWNER_EMAIL);
  await page.locator('input[name="password"]').fill(OWNER_PASSWORD);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 }),
    page.locator('button[type="submit"]').first().click(),
  ]);
  if (page.url().includes("/login")) {
    console.error(`::error::login did not leave /login (url=${page.url()})`);
    process.exit(1);
  }
  pass(`login as ${OWNER_EMAIL}`);

  // ── 01: question bank filtered to the KG class ──────────────────────────
  await page.goto(`${BASE}/admin/questions?class=${KG_CLASS}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const rows = await page.locator("table tbody tr").count();
  if (rows < 10) fail(`KG question list shows only ${rows} rows (expected ≥10)`);
  else pass(`KG question list shows ${rows} rows (page 1 of the 100-question bank)`);
  const bodyText = await page.locator("body").innerText();
  if (!bodyText.includes("How many tiles are there in the grid?")) {
    fail("expected English grid question prompt in the KG list");
  } else pass("English grid question visible in the KG list");
  if (!bodyText.includes("Combien")) fail("expected French prompts in the KG list");
  else pass("French prompts visible in the KG list");
  await page.screenshot({ path: path.join(OUT, "01-kg-question-bank.png"), fullPage: true });

  // ── 02..04: full question previews with rendered SVG diagrams ───────────
  let idx = 2;
  for (const t of targets) {
    await page.goto(`${BASE}/admin/questions/${t.q.id}`, { waitUntil: "networkidle" });
    const figure = page.locator("figure").filter({ has: page.locator("svg") }).first();
    try {
      await figure.waitFor({ state: "visible", timeout: 20_000 });
    } catch {
      fail(`${t.label}: no <figure><svg> diagram rendered on the question page`);
      await page.screenshot({ path: path.join(OUT, `${String(idx).padStart(2, "0")}-${t.label}-MISSING.png`), fullPage: true });
      idx += 1;
      continue;
    }
    const svgCount = await page.locator("figure svg").count();
    const aria = await figure.getAttribute("aria-label");
    if (svgCount < 1) fail(`${t.label}: zero SVGs`);
    else pass(`${t.label}: diagram SVG rendered (aria-label="${aria}")`);
    await page.screenshot({ path: path.join(OUT, `${String(idx).padStart(2, "0")}-${t.label}.png`), fullPage: true });
    idx += 1;
  }
} finally {
  await browser.close();
}

if (failures) {
  console.error(`::error::${failures} KG question preview check(s) failed`);
  process.exit(1);
}
console.log(`KG question rendering evidence written to ${OUT}`);
