/**
 * KG Abacus question-rendering proof: drives the LIVE production question
 * bank UI as the super-admin owner and captures the rendered diagrams —
 * the same RichContent → assessDiagramBlock → AssessDiagram SVG pipeline
 * the exam/competition delivery uses.
 *
 * The fixture owner is an ORG account (the /admin tree requires
 * requireSuperAdmin and redirects it), so the org question bank at
 * /dashboard/questions — the surface teachers actually use — is exercised:
 *
 * Captures:
 *   01-kg-question-bank.png          list filtered to class KG; asserts the
 *                                    "Showing … of 100 items" total, both
 *                                    languages' prompts and rendered
 *                                    <figure><svg> diagrams in the rows
 *   02..04-question-*.png            full question editor preview: one
 *                                    English grid count, one French diagram,
 *                                    one English shape-pattern — each must
 *                                    show a real <svg> inside <figure>.
 *
 * Requires: BASE_URL (default https://evalora-edu.online), OWNER_EMAIL,
 * OWNER_PASSWORD (fixture owner — super admin).
 * No database writes; read-only UI navigation.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/$/, "");
const OWNER_EMAIL = process.env.OWNER_EMAIL || "cert-e2e-owner@evalora.test";
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "CertE2E-Owner!2026";
const KG_CLASS = "0a400000-0000-4000-8000-000000000100";
const OUT = process.env.EVIDENCE_DIR || path.join(process.cwd(), "evidence/kg-questions");

// Surface any failure as a GitHub ::error:: annotation (logs are not
// retrievable from the sandbox).
const annotate = (kind) => (err) => {
  const msg = String(err?.stack || err || err).replace(/\s*\n\s*/g, " | ");
  console.error(`::error::KG question preview failed (${kind}): ${msg}`);
  process.exit(1);
};
process.on("uncaughtException", annotate("exception"));
process.on("unhandledRejection", annotate("rejection"));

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
const failedChecks = [];
const pass = (m) => console.log(`PASS  ${m}`);
const fail = (m) => {
  failures += 1;
  failedChecks.push(m);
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

  // ── 01: org question bank filtered to the KG class ──────────────────────
  await page.goto(`${BASE}/dashboard/questions?class=${KG_CLASS}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  const bodyText = await page.locator("body").innerText();
  const totalMatch = bodyText.match(/Showing\s+\d+\s+of\s+(\d+)\s+items/);
  // The KG class already held pre-existing Oak content: total = 76 old + 100
  // new Abacus questions = 176. Require at least the 100 we created.
  if (!totalMatch) fail("no 'Showing … of N items' header on the KG question list");
  else if (Number(totalMatch[1]) < 100) fail(`KG class list total is ${totalMatch[1]}, expected ≥100 (100 new + pre-existing)`);
  else pass(`KG class question list shows ${totalMatch[1]} items (≥ the 100 new Abacus questions)`);
  const rows = await page.locator("ul li").count();
  if (rows < 10) fail(`only ${rows} list rows rendered (expected ≥10)`);
  else pass(`${rows} question rows rendered on page 1`);
  await writeFile(path.join(OUT, "01-url.txt"), `checked at ${page.url()}\n`);
  pass(`list URL at check time: ${page.url()}`);
  // Language checks run as deterministic prompt searches (list order is
  // created_at DESC, so page 1 does not guarantee a given question).
  const enPrompt = targets[0].q.prompt;
  await page.goto(`${BASE}/dashboard/questions?class=${KG_CLASS}&q=${encodeURIComponent(enPrompt.slice(0, 40))}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const enText = await page.locator("body").innerText();
  if (!enText.includes(enPrompt.slice(0, 30))) fail(`English search did not return the grid prompt (url=${page.url()})`);
  else pass(`English prompt search matched (url=${page.url()})`);
  const frPrompt = targets[1].q.prompt;
  await page.goto(`${BASE}/dashboard/questions?class=${KG_CLASS}&q=${encodeURIComponent(frPrompt.slice(0, 30))}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  const frText = await page.locator("body").innerText();
  if (!frText.includes(frPrompt.slice(0, 20))) fail(`French search did not return its prompt (url=${page.url()})`);
  else pass(`French prompt search matched (url=${page.url()})`);
  await page.goto(`${BASE}/dashboard/questions?class=${KG_CLASS}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const listDiagrams = await page.locator("figure svg").count();
  if (listDiagrams < 1) fail("no rendered <figure><svg> diagram in the list rows");
  else pass(`${listDiagrams} rendered diagram(s) visible in the list rows`);
  await writeFile(path.join(OUT, "01-url.txt"), `list checks done at ${page.url()}\n`, { flag: "a" });
  await page.screenshot({ path: path.join(OUT, "01-kg-question-bank.png"), fullPage: true });

  // ── 02..04: full question previews with rendered SVG diagrams ───────────
  let idx = 2;
  for (const t of targets) {
    await page.goto(`${BASE}/dashboard/questions/${t.q.id}`, { waitUntil: "networkidle" });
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
  console.error(`::error::${failures} KG question preview check(s) failed: ${failedChecks.join(" ;; ")}`);
  process.exit(1);
}
console.log(`KG question rendering evidence written to ${OUT}`);
