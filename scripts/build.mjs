#!/usr/bin/env node
/**
 * Single build entry point, used by `npm run build`.
 *
 * - Vercel and local builds: the same two steps as before, in the same order,
 *   with the same exit codes: `node scripts/verify-arena-build.mjs`, then
 *   `next build --turbopack`.
 * - Cloudflare Workers Builds (it sets WORKERS_CI=1): the OpenNext build, which
 *   produces `.open-next/worker.js` for `npx wrangler deploy`.
 *
 * No loop: OpenNext runs `buildCommand` from open-next.config.ts (`next build
 * --turbopack`) to build Next.js, never this script. The Cloudflare branch is
 * keyed on WORKERS_CI only, because CI=true is also set by Vercel and GitHub
 * Actions.
 *
 * Run: node scripts/build.mjs
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Public build-time values, inlined into the browser bundle, so they are NOT
 * secrets. They are used only when the Workers Builds project does not define
 * the variable itself. The anon key is public by design: row level security
 * protects the data. Service-role keys are never listed here.
 */
export const CLOUDFLARE_PUBLIC_DEFAULTS = Object.freeze({
  NEXT_PUBLIC_SUPABASE_URL: "https://nqxqisjtbfsratgztmch.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY:
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5xeHFpc2p0YmZzcmF0Z3p0bWNoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3NTg1MzAsImV4cCI6MjEwOTMzNDUzMH0.rh2iS_RCJgT4OHtkIP4a1tRR-FXCpvC0eM1AS1-rGdk",
  // Provisional address for tests. At the domain switch, change this to
  // https://evalora-edu.online (see docs/cloudflare-migration.md).
  NEXT_PUBLIC_APP_URL: "https://evalora.schoolos-prod.workers.dev",
  NEXT_PUBLIC_ROOT_DOMAIN: "evalora-edu.online",
  NEXT_PUBLIC_LIVEKIT_URL: "wss://evalora-6jsvpp9k.livekit.cloud",
});

const MAX_OLD_SPACE = "--max-old-space-size=5120";

/** Steps to run for a given environment. Pure: nothing is executed here. */
export function plan(env) {
  if (env.WORKERS_CI === "1") {
    return { target: "cloudflare", steps: [["opennextjs-cloudflare", ["build"]]] };
  }
  return {
    target: "vercel",
    steps: [
      ["node", ["scripts/verify-arena-build.mjs"]],
      ["next", ["build", "--turbopack"]],
    ],
  };
}

/** Environment for the Cloudflare build: public defaults, then build metadata. */
export function cloudflareEnv(env) {
  const out = { ...env };
  for (const [name, value] of Object.entries(CLOUDFLARE_PUBLIC_DEFAULTS)) {
    if (!out[name]) out[name] = value;
  }
  out.EVALORA_HOSTING ||= "cloudflare";
  out.EVALORA_BUILD_COMMIT ||= env.WORKERS_CI_COMMIT_SHA ?? "";
  out.EVALORA_BUILD_REF ||= env.WORKERS_CI_BRANCH ?? "";
  // Same production security policy (CSP, HSTS) as Vercel, only for main.
  out.EVALORA_DEPLOY_ENV ||= env.WORKERS_CI_BRANCH === "main" ? "production" : "preview";
  if (!/max-old-space-size/.test(out.NODE_OPTIONS ?? "")) {
    out.NODE_OPTIONS = `${out.NODE_OPTIONS ?? ""} ${MAX_OLD_SPACE}`.trim();
  }
  return out;
}

function localBin(name) {
  return path.join(ROOT, "node_modules", ".bin", name);
}

function run(command, args, env) {
  const exe = command === "node" ? process.execPath : localBin(command);
  const result = spawnSync(exe, args, { cwd: ROOT, stdio: "inherit", env });
  if (result.error) {
    console.error(`[build] cannot start ${command}: ${result.error.message}`);
    return 1;
  }
  return result.status ?? 1;
}

function main() {
  const { target, steps } = plan(process.env);
  const env = target === "cloudflare" ? cloudflareEnv(process.env) : process.env;
  console.log(`[build] target: ${target}`);
  for (const [command, args] of steps) {
    const status = run(command, args, env);
    if (status !== 0) return status;
  }
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exit(main());
}
