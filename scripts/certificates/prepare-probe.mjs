/**
 * Prepare-probe: performs the exact Option A prepare call the acceptance UI
 * makes (POST /api/certificates/batches, 1 position, fixture competition
 * source, approved template) through a real owner browser session, and
 * reports the API response verbatim as a GitHub annotation — the acceptance
 * run only sees an expired toast, this probe keeps the message.
 *
 * On success it prints the created batch id (disposable test row, prepared
 * status only — no student data; swept by the next acceptance run).
 * On failure it exits 1 with the response body in ::error::.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/$/, "");
const OWNER_EMAIL = process.env.OWNER_EMAIL || "cert-e2e-owner@evalora.test";
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "CertE2E-Owner!2026";
const SOURCE_ID = "c:e2000000-0000-4000-8000-000000000010"; // fixture link (acceptance report)
const TEMPLATE_ID = "f5003ad5-5c23-4680-9c61-b8361db3b6bb"; // approved Oak template
const OUT = process.env.EVIDENCE_DIR || path.join(process.cwd(), "evidence/prepare-probe");

const annotate = (kind) => (err) => {
  const msg = String(err?.stack || err || err).replace(/\s*\n\s*/g, " | ");
  console.error(`::error::prepare probe failed (${kind}): ${msg}`);
  process.exit(1);
};
process.on("uncaughtException", annotate("exception"));
process.on("unhandledRejection", annotate("rejection"));

const { chromium } = await import("playwright");
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await page.locator('input[name="email"]').fill(OWNER_EMAIL);
  await page.locator('input[name="password"]').fill(OWNER_PASSWORD);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 }),
    page.locator('button[type="submit"]').first().click(),
  ]);
  if (page.url().includes("/login")) throw new Error(`login failed (url=${page.url()})`);
  console.log(`PASS  login ${OWNER_EMAIL}`);

  const sources = await page.request.get(`${BASE}/api/certificates/sources`);
  const sourcesBody = await sources.json();
  const source = (sourcesBody.sources ?? []).find((s) => s.id === SOURCE_ID);
  if (!source) {
    throw new Error(`fixture source ${SOURCE_ID} not in /api/certificates/sources (got ${(sourcesBody.sources ?? []).map((s) => s.id).join(", ")})`);
  }
  console.log(`PASS  source present: ${source.label} (finalized=${source.finalized}, season=${JSON.stringify(source.season)})`);

  const resp = await page.request.post(`${BASE}/api/certificates/batches`, {
    data: { template_id: TEMPLATE_ID, source_id: SOURCE_ID, positions: 1 },
  });
  const text = await resp.text();
  console.log(`prepare POST → HTTP ${resp.status()}`);
  console.log(text);
  await writeFile(path.join(OUT, "prepare-response.txt"), `HTTP ${resp.status()}\n${text}\n`);

  if (!resp.ok()) {
    console.error(`::error::prepare POST failed: HTTP ${resp.status()} — ${text.slice(0, 600)}`);
    process.exitCode = 1;
  } else {
    console.log(`PASS  prepare succeeded: ${text.slice(0, 300)}`);
  }

  await page.screenshot({ path: path.join(OUT, "preprint-page-after-prepare.png"), fullPage: true });
} finally {
  await browser.close();
}
