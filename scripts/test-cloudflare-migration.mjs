#!/usr/bin/env node
/**
 * Guards for the Cloudflare Workers hosting path (OpenNext) and the promises
 * that keep Vercel working as the fallback. Pure checks: no network, no secrets.
 *
 * Run: node --test scripts/test-cloudflare-migration.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const stripJsonComments = (s) => s.replace(/^\s*\/\/.*$/gm, "");

test("wrangler.jsonc targets the OpenNext worker and stays under the 64 MiB limit", () => {
  const cfg = JSON.parse(stripJsonComments(read("wrangler.jsonc")));
  assert.equal(cfg.main, ".open-next/worker.js");
  assert.ok(cfg.compatibility_flags.includes("nodejs_compat"));
  assert.equal(cfg.minify, true, "minification keeps the upload well under the 64 MiB uncompressed limit");
  assert.equal(cfg.assets.binding, "ASSETS", "static files are served by the assets binding");
});

test("the Cloudflare side defines no cron trigger (single scheduler: Vercel cron)", () => {
  const cfg = JSON.parse(stripJsonComments(read("wrangler.jsonc")));
  assert.equal(cfg.triggers, undefined, "a Workers cron would run the sweep a second time");
  const vercel = JSON.parse(read("vercel.json"));
  assert.ok(vercel.crons.some((c) => c.path === "/api/cron/close-expired-attempts"),
    "the Vercel cron that owns the sweep is kept unchanged");
});

test("Vercel build path is unchanged", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.match(pkg.scripts.build, /next build/);
  assert.equal(JSON.parse(read("vercel.json")).regions[0], "cdg1");
});

test("Cloudflare-only tooling is pinned as dev dependencies", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.ok(pkg.devDependencies["@opennextjs/cloudflare"]);
  assert.ok(pkg.devDependencies.wrangler);
  assert.equal(pkg.dependencies.next, "15.5.29", "Next.js is not upgraded by the hosting migration");
});

test("the production security policy also applies on Cloudflare builds", () => {
  const src = read("next.config.ts");
  assert.match(src, /process\.env\.EVALORA_DEPLOY_ENV === "production"/);
  assert.match(src, /process\.env\.VERCEL_ENV === "production"/);
});

test("workers.dev hosts are platform hosts, never organisation subdomains", () => {
  assert.match(read("src/lib/tenant.ts"), /EXCLUDED_HOST_SUFFIXES = \[[^\]]*"\.workers\.dev"/);
  assert.match(read("src/lib/sso.ts"), /PLATFORM_SUFFIXES = \[[^\]]*"\.workers\.dev"/);
});

test("public font copies are byte-identical to the vendored sources", () => {
  const hash = (p) => createHash("sha256").update(readFileSync(new URL(`../${p}`, import.meta.url))).digest("hex");
  const names = readdirSync(new URL("../src/lib/pdf-fonts", import.meta.url)).filter((n) => n.endsWith(".ttf"));
  assert.ok(names.length >= 5);
  for (const name of names) {
    assert.equal(hash(`public/pdf-fonts/${name}`), hash(`src/lib/pdf-fonts/${name}`), `${name} differs`);
  }
});

test("font loaders fall back to the static assets binding and guard __dirname", () => {
  for (const file of ["src/lib/pdfFonts.ts", "src/lib/certificates/fonts.ts"]) {
    const src = read(file);
    assert.match(src, /readPublicAsset\(`\$\{FONT_DIR\}\/\$\{name\}`\)/, file);
  }
  assert.match(read("src/lib/pdfFonts.ts"), /typeof __dirname === "string"/);
});

test("the lockdown launcher is read through the runtime-neutral helper", () => {
  const route = read("src/app/api/lockdown/install/route.ts");
  assert.match(route, /readPublicAsset\("downloads\/EVALORA-Lockdown-Launcher\.ps1"\)/);
  assert.doesNotMatch(route, /from "node:fs"/);
  assert.match(route, /Fallback inline script/, "the fallback path is kept");
});

test("runtime asset paths cannot escape public/", async () => {
  const { safePublicPath } = await import("../src/lib/runtimeAssets.ts");
  assert.equal(safePublicPath("pdf-fonts/DejaVuSans.ttf"), "pdf-fonts/DejaVuSans.ttf");
  assert.equal(safePublicPath("/downloads/x.ps1"), "downloads/x.ps1");
  assert.equal(safePublicPath("../secrets.env"), null);
  assert.equal(safePublicPath("a/../../b"), null);
  assert.equal(safePublicPath("a\0b"), null);
  assert.equal(safePublicPath(""), null);
  assert.equal(safePublicPath("a//b"), null);
});

test("the Cloudflare workflow reads secrets by name and never prints them", () => {
  const wf = read(".github/workflows/cloudflare-deploy.yml");
  assert.match(wf, /secrets\.CLOUDFLARE_API_TOKEN/);
  assert.match(wf, /secrets\.CLOUDFLARE_ACCOUNT_ID/);
  assert.match(wf, /workflow_dispatch:/, "deploys are manual; the domain switch is never automatic");
  assert.doesNotMatch(wf, /echo[^\n]*\$\{\{\s*secrets\./, "no secret is echoed");
  assert.doesNotMatch(wf, /echo[^\n]*\$CF_TOKEN/, "the token is never echoed");
  assert.doesNotMatch(wf, /--keep-vars=false|secret delete/, "deploy never clears runtime secrets");
});

test("the health endpoint reports which host answered", () => {
  const src = read("src/app/api/health/route.ts");
  assert.match(src, /host: process\.env\.EVALORA_HOSTING \?\? null/);
  assert.equal(existsSync(new URL("../src/app/api/health/route.ts", import.meta.url)), true);
});
