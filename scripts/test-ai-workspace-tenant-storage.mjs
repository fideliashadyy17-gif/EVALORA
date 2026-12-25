/**
 * Organization/user partition for browser-persisted AI conversations.
 *
 *   BASE=http://127.0.0.1:3101 node scripts/test-ai-workspace-tenant-storage.mjs
 *
 * Mounts the SHIPPING AssistantClient through the gated dev harness with two
 * different tenant/user scope keys in the SAME Chromium context, and verifies
 * that saved threads and voice preference never cross an organization boundary.
 */
import assert from "node:assert/strict";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
const BASE = process.env.BASE ?? "http://127.0.0.1:3101";

let checks = 0;
const ok = (name, condition, detail = "") => {
  assert.ok(condition, `FAIL: ${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
};

const browser = await playwright.launch({
  headless: true,
  executablePath: await chromium.executablePath(),
  args: chromium.args,
});
// One browser context = one shared localStorage, as when a user switches orgs.
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const ORG_A = "orgA.user1";
const ORG_B = "orgB.user2";
const KEY_A = `evalora.assistant.conversations.v2.${ORG_A}`;
const KEY_B = `evalora.assistant.conversations.v2.${ORG_B}`;

try {
  console.log("\n▸ Organization A (first visit)");
  await page.goto(`${BASE}/dev/ai-assistant?scope=${ORG_A}`, { waitUntil: "networkidle", timeout: 60000 });
  const aKeys = await page.evaluate(() => Object.keys(localStorage));
  ok("org A uses its own partitioned storage key", aKeys.includes(KEY_A));
  ok("org A does not touch the legacy shared key", !aKeys.includes("evalora.assistant.conversations.v2"));
  await page.getByRole("button", { name: "FR", exact: true }).click();
  ok("org A voice choice is scoped to org A", await page.evaluate((k) => localStorage.getItem(`${k}.voice`) === "fr-FR", KEY_A));

  console.log("\n▸ Organization B in the same browser context");
  await page.goto(`${BASE}/dev/ai-assistant?scope=${ORG_B}`, { waitUntil: "networkidle", timeout: 60000 });
  const bKeys = await page.evaluate(() => Object.keys(localStorage));
  ok("org B uses its own partitioned storage key", bKeys.includes(KEY_B));
  ok("org A's key is still intact", bKeys.includes(KEY_A));
  const recentB = page.locator("summary", { hasText: "Recent" });
  if (await recentB.count()) await recentB.first().click();
  ok("org B never reads org A's saved conversation", !(await page.evaluate(() => document.body.innerText)).includes(`Tenant ${ORG_A} — Examen de mathématiques et compétition`));
  await page.getByRole("button", { name: "EN", exact: true }).click();
  ok("org B voice choice is independent", await page.evaluate((k) => localStorage.getItem(`${k}.voice`) === "en-US", KEY_B));

  console.log("\n▸ Back to organization A");
  await page.goto(`${BASE}/dev/ai-assistant?scope=${ORG_A}`, { waitUntil: "networkidle", timeout: 60000 });
  await page.locator("summary", { hasText: "Recent" }).first().click();
  ok("org A's saved conversation is listed again", (await page.evaluate(() => document.body.innerText)).includes(`Tenant ${ORG_A} — Examen de mathématiques et compétition`));
  ok("org A's FR voice choice is restored", await page.getByRole("button", { name: "FR", exact: true }).getAttribute("aria-pressed") !== "false");

  console.log("\n▸ SaaS Super Admin console with the same browser context");
  await page.goto(`${BASE}/dev/ai-assistant?surface=saas`, { waitUntil: "networkidle", timeout: 60000 });
  const saasText = await page.evaluate(() => document.body.innerText);
  const saasKeys = await page.evaluate(() => Object.keys(localStorage));
  ok("SaaS console uses its own storage key", saasKeys.includes("evalora.assistant.saas.v1"));
  ok("SaaS console shows platform conversation", saasText.includes("platform"));
  const recentSaas = page.locator("summary", { hasText: "Recent" });
  if (await recentSaas.count()) await recentSaas.first().click();
  ok("SaaS console never shows org A's saved conversation", !(await page.evaluate(() => document.body.innerText)).includes(`Tenant ${ORG_A} — Examen de mathématiques et compétition`));

  console.log(`\nAI Workspace tenant storage: ${checks} checks passed.`);
} finally {
  await browser.close();
}
