/**
 * Organization dashboard redesign — real Chromium verification.
 *
 * Requires a server on :3101 built with EVALORA_DEV_HARNESS=1:
 *   EVALORA_DEV_HARNESS=1 npx next start -p 3101
 *   LD_LIBRARY_PATH=/tmp/al2023/lib node scripts/test-org-dashboard-redesign-browser.mjs
 *
 * Captures before/after desktop + mobile screenshots for two distinct tenant
 * fixtures (Oak International School, EVALORA DEMO ACADEMY) and checks tenant
 * branding, navigation parity, KPI parity, overflow and visual unification.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
const BASE = process.env.BASE ?? "http://127.0.0.1:3101";
const SHOTS = "artifacts/mission2-screenshots";
fs.mkdirSync(SHOTS, { recursive: true });

let checks = 0;
const ok = (name, condition, detail = "") => {
  assert.ok(condition, `FAIL: ${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
};

const ORGS = {
  oak: { name: "Oak International School", role: "organizer" },
  demo: { name: "EVALORA DEMO ACADEMY", role: "teacher" },
};
const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

const browser = await playwright.launch({
  headless: true,
  executablePath: await chromium.executablePath(),
  args: chromium.args,
});

try {
  const page = await browser.newPage({ viewport: VIEWPORTS[0] });
  const navBefore = {};

  for (const [orgKey, org] of Object.entries(ORGS)) {
    for (const state of ["before", "after"]) {
      for (const vp of VIEWPORTS) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(`${BASE}/dev/org-dashboard?org=${orgKey}&state=${state}`, {
          waitUntil: "domcontentloaded",
          timeout: 60000,
        });
        await page.locator('[data-testid="org-dashboard-preview"]').waitFor({ timeout: 30000 });
        await page.waitForTimeout(300);

        const shot = `${SHOTS}/${orgKey}-${state}-${vp.name}.png`;
        await page.screenshot({ path: shot, fullPage: false });

        const info = await page.evaluate(() => {
          const hero = document.querySelector('[data-testid="org-dashboard-hero"]');
          const aside = document.querySelector('aside[aria-label="Organization workspace navigation"]');
          const nav = aside?.querySelector('nav[aria-label="Organization workspace"]');
          const stats = document.querySelector('[data-testid="org-dashboard-stats"]');
          const logos = [...document.querySelectorAll("img")].map((img) => ({
            ok: img.complete && img.naturalWidth > 0,
            w: img.naturalWidth,
          }));
          return {
            hero: Boolean(hero),
            heroText: hero?.textContent ?? "",
            navLinks: nav ? [...nav.querySelectorAll("a")].map((a) => a.getAttribute("href")) : [],
            navGroups: aside ? aside.querySelectorAll(".dashboard-nav-group-btn").length : 0,
            statCount: stats ? stats.querySelectorAll("dt").length : 0,
            bodyText: document.body.innerText,
            logos,
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            gradientHeroes: [...document.querySelectorAll("section")].filter((s) =>
              s.className.includes("bg-gradient-to-br"),
            ).length,
            heroBox: hero ? hero.getBoundingClientRect().toJSON() : null,
          };
        });

        const tag = `${orgKey}/${state}/${vp.name}`;
        ok(`${tag}: no horizontal overflow`, info.overflow <= 1, `${info.overflow}px`);
        ok(`${tag}: org name visible`, info.bodyText.includes(org.name));
        ok(`${tag}: org logo image loaded`, info.logos.length > 0 && info.logos.every((l) => l.ok));
        ok(`${tag}: KPI strip has 4 metrics`, info.statCount === 4, `got ${info.statCount}`);
        ok(`${tag}: nav parity (${info.navLinks.length} links, ${info.navGroups} groups)`,
          info.navLinks.length >= 16 && info.navGroups === 7);
        if (state === "after") {
          ok(`${tag}: unified hero present`, info.hero && !info.gradientHeroes);
          ok(`${tag}: hero shows org name + eyebrow + plan`,
            info.heroText.includes(org.name) && info.heroText.includes("plan") && info.heroText.includes("Workspace") === (orgKey === "demo"));
          ok(`${tag}: hero fits viewport`, info.heroBox.width <= vp.width - 16);
        } else {
          ok(`${tag}: legacy hero present`, !info.hero && info.gradientHeroes === 1);
        }
        if (vp.name === "desktop" && state === "before") navBefore[orgKey] = info.navLinks;
        if (vp.name === "desktop" && state === "after") {
          assert.deepEqual(info.navLinks, navBefore[orgKey], "Navigation links changed between before and after");
          checks += 1;
          console.log(`  ✓ ${orgKey}: navigation links identical before/after (no rights added)`);
        }
      }
    }
  }

  console.log(`\nOrganization dashboard redesign: ${checks} checks passed; screenshots in ${SHOTS}`);
} finally {
  await browser.close();
}
