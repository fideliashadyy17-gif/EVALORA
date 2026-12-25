#!/usr/bin/env node
/**
 * Real Chromium proof of the unified Examination collection on BOTH dashboards
 * (Organisation + Super Admin), desktop 1440 and mobile 360, using the hydrated
 * /dev/exam-unified harness (shipped components + real Tailwind CSS).
 *
 * Requires a dev server on :3101 with EVALORA_DEV_HARNESS=1.
 *   export LD_LIBRARY_PATH=/tmp/al2023/lib:$LD_LIBRARY_PATH
 *   node scripts/screenshot-exam-unified.mjs
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");

const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = process.env.SHOTS_DIR ?? "/tmp/exam-unified-shots";
mkdirSync(SHOTS, { recursive: true });

const executablePath = await chromium.executablePath();
let checks = 0;
const failures = [];
const ok = (label, cond, detail = "") => {
  checks += 1;
  if (!cond) failures.push(`${label}${detail ? ` — ${detail}` : ""}`);
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}${detail ? `  ${detail}` : ""}`);
};

for (const scope of ["dashboard", "admin"]) {
  const scopeLabel = scope === "dashboard" ? "Organisation" : "Super Admin";
  for (const [label, width, height] of [["desktop", 1440, 900], ["mobile", 360, 780]]) {
    const browser = await playwright.launch({ executablePath, args: [...chromium.args, "--no-sandbox", "--disable-dev-shm-usage"] });
    try {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      await page.goto(`${BASE}/dev/exam-unified`, { waitUntil: "domcontentloaded", timeout: 90_000 });
      await page.waitForSelector('[role="tablist"]', { timeout: 60_000 });
      if (scope === "admin") await page.getByRole("button", { name: "Super Admin" }).click();
      await page.waitForTimeout(500);

      const body = await page.locator("body").innerText();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      ok(`${scope}/${label}: no horizontal overflow`, overflow <= 1, `${overflow}px`);
      ok(`${scope}/${label}: one search box and one tablist`,
        await page.locator('input[aria-label="Rechercher"]').count() === 1 &&
        await page.locator('[role="tablist"]').count() === 1 &&
        await page.locator('[role="tab"]').count() === 5);
      ok(`${scope}/${label}: subject, class, date-from, date-to, status, page-size filters`,
        await page.locator('select[aria-label="Filter by subject"]').count() === 1 &&
        await page.locator('select[aria-label="Filter by class"]').count() === 1 &&
        await page.locator('input[aria-label="Filter by examination date, from"]').count() === 1 &&
        await page.locator('input[aria-label="Filter by examination date, to"]').count() === 1 &&
        await page.locator('select[aria-label="Filter by status"]').count() === 1 &&
        await page.locator('select[aria-label="Examinations per page"]').count() === 1);
      ok(`${scope}/${label}: organisation filter only on Super Admin`,
        (await page.locator('select[aria-label="Filter by organisation"]').count()) === (scope === "admin" ? 1 : 0));
      ok(`${scope}/${label}: single select-all + pagination footer`,
        await page.locator('input[aria-label="Tout sélectionner"]').count() === 1 && body.includes("Showing") && body.includes("1284"));
      ok(`${scope}/${label}: table / cards toggle and trash button`,
        await page.getByRole("button", { name: "Tableau" }).count() === 1 &&
        await page.getByRole("button", { name: "Cartes" }).count() === 1 &&
        await page.getByRole("button", { name: /Corbeille/ }).count() >= 1);

      if (scope === "dashboard") {
        ok(`${scope}/${label}: every legacy row action`, ["Gérer", "Inspecter", "Monitor", "Resume", "Open", "Close", "Rapport", "Insights"].every((s) => body.includes(s)));
      } else {
        ok(`${scope}/${label}: inline Super Admin actions`, body.includes("Manage / candidates / marking") && body.includes("Results & Candidate Links") && body.includes("Apply"));
        await page.locator('button[aria-label="Plus d\'actions"]:visible').first().click();
        const expanded = await page.locator("body").innerText();
        ok(`${scope}/${label}: "…" menu reveals every legacy action`,
          ["Access link & code", "Print paper", "Download paper", "Results", "Register class as candidates"].every((s) => expanded.includes(s)));
      }

      // Competition grouping stays inside the single collection surface.
      await page.getByRole("button", { name: "Voir competitions" }).click();
      const compBody = await page.locator("body").innerText();
      ok(`${scope}/${label}: competition grouping inside the same collection`,
        compBody.includes("ABACUS MENTAL MATH COMPETITION") && compBody.includes("Elimination Round") && await page.locator('input[aria-label="Tout sélectionner"]').count() === 1);
      await page.getByRole("button", { name: "Voir liste" }).click();

      // Bulk selection + one-operation confirmation + 30-day trash drawer.
      await page.locator('input[aria-label="Tout sélectionner"]').check();
      ok(`${scope}/${label}: bulk selection activates the action bar`, (await page.locator("body").innerText()).includes("sélectionné"));
      await page.screenshot({ path: `${SHOTS}/${scope}-${label}.png`, fullPage: true });

      // Trash drawer opens with exact retention info and restore/purge buttons.
      await page.getByRole("button", { name: "Ouvrir la corbeille" }).click();
      await page.locator('[role="dialog"]').getByText("Sujet archivé 2025").waitFor({ timeout: 30_000 });
      const drawer = await page.locator('[role="dialog"]').innerText();
      ok(`${scope}/${label}: 30-day trash drawer with restore & purge`, drawer.includes("30 jours") && drawer.includes("Restaurer") && drawer.includes("Supprimer définitivement"));
    } finally {
      await browser.close();
    }
  }
}

console.log(`\n${checks - failures.length}/${checks} unified browser checks passed — screenshots in ${SHOTS}/`);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
