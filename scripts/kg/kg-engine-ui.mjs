/**
 * KG phase-conversion engine proof: drives the LIVE production Examinations
 * engine surface (/dashboard/examinations — the list backed by the `exams`
 * table, with the competition-phase join) as the fixture owner and captures
 * the three converted KG phases as genuine examinations.
 *
 * After scripts/kg/convert_phase_exams.py runs, the three EXAMINATION phases
 * (Elimination, Quarter-Final, Tie-Breaker) must appear here — access code,
 * 60-minute duration, draft status — while Semi-Final and Final (live
 * competition phases) must NOT appear: they remain quiz-only, exactly like
 * the Abacus Grade 1/2/3 competitions.
 *
 * Captures (evidence/kg-phase-exams/):
 *   01-dashboard-examinations.png   list searched to the KG event: 3 exams
 *   02..04-exam-*.png               one detail page per converted examination
 *
 * Requires: BASE_URL (default https://evalora-edu.online), OWNER_EMAIL,
 * OWNER_PASSWORD. Read-only UI navigation; no database writes.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/$/, "");
const OWNER_EMAIL = process.env.OWNER_EMAIL || "cert-e2e-owner@evalora.test";
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "CertE2E-Owner!2026";
const OUT = process.env.EVIDENCE_DIR || path.join(process.cwd(), "evidence/kg-phase-exams");
const EVENT_TITLE = "Abacus Mental Math Competition KG";

const annotate = (kind) => (err) => {
  const msg = String(err?.stack || err || err).replace(/\s*\n\s*/g, " | ");
  console.error(`::error::KG engine UI proof failed (${kind}): ${msg}`);
  process.exit(1);
};
process.on("uncaughtException", annotate("exception"));
process.on("unhandledRejection", annotate("rejection"));

const { chromium } = await import("playwright");

const bank = JSON.parse(await readFile(path.join(process.cwd(), "scripts/kg/kg-abacus-bank.json"), "utf8"));

// Deterministic examination ids — md5('evalora:kg:exam:' || slot_id)::uuid,
// the same derivation convert_phase_exams.py writes.
const md5Uuid = (text) => {
  const h = createHash("md5").update(text, "utf8").digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
};
const slotByPhase = Object.fromEntries(bank.phaseClasses.map((c) => [c.phase_id, c]));
const phaseByKey = Object.fromEntries(bank.phases.map((p) => [p.phase_key, p]));
const targets = ["elimination", "quarter_final", "tie_breaker"].map((key) => {
  const phase = phaseByKey[key];
  const slot = slotByPhase[phase.id];
  return { key, phaseKey: key, title: phase.title, examId: md5Uuid(`evalora:kg:exam:${slot.id}`) };
});
const untouched = ["semi_final", "final"].map((key) => {
  const phase = phaseByKey[key];
  return { key, title: phase.title };
});
const CODE_PREFIX = { elimination: "KGELIM-", quarter_final: "KGQFIN-", tie_breaker: "KGTIEB-" };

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
  // ── login as the fixture owner ──────────────────────────────────────────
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

  // ── 01: the examinations engine list, searched to the KG event ─────────
  await page.goto(`${BASE}/dashboard/exams?q=${encodeURIComponent(EVENT_TITLE)}`, {
    waitUntil: "networkidle",
  });
  await page.waitForTimeout(2500);
  const listText = await page.locator("body").innerText();

  for (const t of targets) {
    if (listText.includes(t.title)) pass(`list shows examination "${t.title}"`);
    else fail(`list missing examination "${t.title}" (url=${page.url()})`);
    if (listText.includes(CODE_PREFIX[t.key])) pass(`list shows access code ${CODE_PREFIX[t.key]}*`);
    else fail(`list missing access code ${CODE_PREFIX[t.key]}*`);
  }
  for (const u of untouched) {
    if (listText.includes(u.title)) {
      fail(`live-competition quiz "${u.title}" must NOT appear in the examinations engine`);
    } else {
      pass(`live-competition quiz "${u.title}" absent from the examinations engine`);
    }
  }
  const rows = await page.locator("table tbody tr").count();
  console.log(`info  examinations list rows rendered: ${rows} (expected 3)`);
  if (rows !== 3 && rows > 0) fail(`expected exactly 3 examination rows, found ${rows}`);
  await page.screenshot({ path: path.join(OUT, "01-dashboard-examinations.png"), fullPage: true });
  await writeFile(path.join(OUT, "00-urls.txt"), `list: ${page.url()}\n`);

  // ── 02..04: one detail page per converted examination ───────────────────
  const slug = { elimination: "elimination", quarter_final: "quarter-final", tie_breaker: "tie-breaker" };
  for (const t of targets) {
    await page.goto(`${BASE}/dashboard/exams/${t.examId}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2000);
    const text = await page.locator("body").innerText();
    if (text.includes(t.title)) pass(`detail ${t.key}: title rendered`);
    else fail(`detail ${t.key}: title missing (url=${page.url()})`);
    if (text.includes(CODE_PREFIX[t.key])) pass(`detail ${t.key}: access code rendered`);
    else fail(`detail ${t.key}: access code missing`);
    if (/draft/i.test(text)) pass(`detail ${t.key}: draft status rendered`);
    else fail(`detail ${t.key}: draft status missing`);
    if (/\b60\b/.test(text)) pass(`detail ${t.key}: 60-minute duration rendered`);
    else fail(`detail ${t.key}: 60-minute duration missing`);
    await page.screenshot({
      path: path.join(OUT, `02-exam-${slug[t.key]}.png`),
      fullPage: true,
    });
    await writeFile(path.join(OUT, "00-urls.txt"), `detail ${t.key}: ${page.url()}\n`, {
      flag: "a",
    });
  }

  if (failures > 0) {
    console.error(`::error::KG engine UI proof: ${failures} failed check(s): ${failedChecks.join(" | ")}`);
    process.exit(1);
  }
  console.log("KG ENGINE UI PROOF — ALL CHECKS PASSED");
} finally {
  await browser.close();
}
