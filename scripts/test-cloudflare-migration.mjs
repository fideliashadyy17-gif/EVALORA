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

test("Vercel build path is unchanged", async () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.scripts.build, "node scripts/build.mjs", "npm run build is the single entry point");
  const { plan } = await import("./build.mjs");
  assert.deepEqual(plan({}), {
    target: "vercel",
    steps: [
      ["node", ["scripts/verify-arena-build.mjs"]],
      ["next", ["build", "--turbopack"]],
    ],
  }, "without WORKERS_CI the two original steps run, in the same order");
  assert.equal(JSON.parse(read("vercel.json")).regions[0], "cdg1");
});

test("Cloudflare Workers Builds is detected by WORKERS_CI only, never by CI", async () => {
  const { plan } = await import("./build.mjs");
  assert.equal(plan({ WORKERS_CI: "1" }).target, "cloudflare");
  assert.equal(plan({ CI: "true" }).target, "vercel", "CI=true is also set by Vercel and GitHub Actions");
  assert.equal(plan({ VERCEL: "1", CI: "1" }).target, "vercel");
});

test("the Cloudflare build never calls npm run build (no recursion)", async () => {
  const { plan } = await import("./build.mjs");
  const steps = plan({ WORKERS_CI: "1" }).steps.flat(2).join(" ");
  assert.match(steps, /opennextjs-cloudflare build/);
  assert.doesNotMatch(steps, /npm|build\.mjs|verify-arena/);
  const cfg = read("open-next.config.ts");
  assert.match(cfg, /buildCommand: "npx next build --turbopack"/, "OpenNext builds Next directly");
  assert.doesNotMatch(cfg, /buildCommand:\s*"[^"]*npm/);
});

test("the Cloudflare public defaults are public values only (anon key, no secret)", async () => {
  const { CLOUDFLARE_PUBLIC_DEFAULTS } = await import("./build.mjs");
  assert.deepEqual(Object.keys(CLOUDFLARE_PUBLIC_DEFAULTS).sort(), [
    "NEXT_PUBLIC_APP_URL",
    "NEXT_PUBLIC_LIVEKIT_URL",
    "NEXT_PUBLIC_ROOT_DOMAIN",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "NEXT_PUBLIC_SUPABASE_URL",
  ]);
  const payload = JSON.parse(Buffer.from(CLOUDFLARE_PUBLIC_DEFAULTS.NEXT_PUBLIC_SUPABASE_ANON_KEY.split(".")[1], "base64url").toString());
  assert.equal(payload.role, "anon", "the embedded key must be the anon role, never service_role");
  assert.doesNotMatch(JSON.stringify(CLOUDFLARE_PUBLIC_DEFAULTS), /service_role|SECRET|PRIVATE/i);
});

test("the Cloudflare environment fills only missing values and keeps the heap limit", async () => {
  const { cloudflareEnv, CLOUDFLARE_PUBLIC_DEFAULTS } = await import("./build.mjs");
  const env = cloudflareEnv({ WORKERS_CI: "1", WORKERS_CI_BRANCH: "main", WORKERS_CI_COMMIT_SHA: "abc", NEXT_PUBLIC_ROOT_DOMAIN: "example.test", NODE_OPTIONS: "--use-openssl-ca" });
  assert.equal(env.NEXT_PUBLIC_ROOT_DOMAIN, "example.test", "a value defined in the Workers Builds project wins");
  assert.equal(env.NEXT_PUBLIC_SUPABASE_URL, CLOUDFLARE_PUBLIC_DEFAULTS.NEXT_PUBLIC_SUPABASE_URL);
  assert.equal(env.EVALORA_DEPLOY_ENV, "production");
  assert.equal(env.EVALORA_BUILD_COMMIT, "abc");
  assert.match(env.NODE_OPTIONS, /--use-openssl-ca .*--max-old-space-size=/);
  assert.equal(cloudflareEnv({ WORKERS_CI: "1", WORKERS_CI_BRANCH: "feature" }).EVALORA_DEPLOY_ENV, "preview");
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

test("source maps are not uploaded to Cloudflare (60 MiB limit, error 10021)", () => {
  const cfg = JSON.parse(stripJsonComments(read("wrangler.jsonc")));
  assert.equal(cfg.upload_source_maps, false, "explicit false: observability would otherwise upload ~96 MiB of maps");
  assert.equal(cfg.workers_dev, true, "the workers.dev address stays enabled by the deploy");
});

test("non-secret Worker variables are in wrangler.jsonc and no secret name is", () => {
  const cfg = JSON.parse(stripJsonComments(read("wrangler.jsonc")));
  const names = Object.keys(cfg.vars ?? {});
  for (const n of ["LIVEKIT_EGRESS_S3_ENDPOINT", "LIVEKIT_EGRESS_S3_BUCKET", "LIVEKIT_EGRESS_S3_REGION"]) {
    assert.ok(names.includes(n), `${n} is a non-secret variable in wrangler.jsonc`);
  }
  for (const n of names) {
    assert.doesNotMatch(n, /SECRET|KEY|TOKEN|PASSWORD/, `${n} must be a Worker secret, not a vars entry`);
  }
});

test("LiveKit env checks never read NEXT_PUBLIC_* dynamically (inlining would miss them)", () => {
  const lk = read("src/lib/livekit.ts");
  assert.doesNotMatch(lk, /process\.env\s*[,;)]/, "livekit.ts never passes the whole process.env (dynamic reads miss inlined NEXT_PUBLIC_*)");
  const snap = read("src/lib/runtimeEnv.ts");
  assert.match(snap, /NEXT_PUBLIC_LIVEKIT_URL: process\.env\.NEXT_PUBLIC_LIVEKIT_URL/, "public value read literally");
});
