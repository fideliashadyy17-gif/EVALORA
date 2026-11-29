#!/usr/bin/env node
/**
 * Release gate for `npm run build`.
 *
 * The live external-provider proofs used to run unconditionally inside every
 * build — preview deploys, forks, local developer builds, all of them. Two
 * things went wrong with that:
 *
 *   1. A transient provider blip (Gemini answering 5311 ms earlier in the same
 *      build, then refusing with 503s minutes later) failed the *entire* build,
 *      including preview deployments of changes that never touch AI code.
 *   2. Conflating "the app compiles" with "the provider is healthy right now"
 *      made build failures uninformative.
 *
 * Neither problem is solved by deleting the proofs: shipping a deployment
 * whose AI is silently dead is worse than a red build. So the proofs are now
 * separated from the compile, and this script decides where they run:
 *
 *   - Production builds (VERCEL_ENV=production / VERCEL_TARGET_ENV=production)
 *     or an explicit opt-in (AI_CORE_LIVE_PROOF=1) run all three proofs, and a
 *     missing Gemini or Groq key is a hard failure. Production never ships on
 *     the strength of an unverified provider.
 *   - Every other build (preview, development, local, forks) skips the proofs
 *     with a clear notice. The compile is never hostage to provider weather,
 *     and preview verification is whatever the preview actually needs.
 *   - AI_CORE_SKIP_LIVE_PROOF=1 is the emergency override for a provider
 *     outage the operator already knows about. It prints a loud warning and
 *     is recorded in the log; it is never silent.
 *
 * Run the proofs anywhere, any time:  npm run verify:providers
 */

const VERCEL_ENV = process.env.VERCEL_ENV ?? "";
const VERCEL_TARGET_ENV = process.env.VERCEL_TARGET_ENV ?? "";
const isProduction = VERCEL_ENV === "production" || VERCEL_TARGET_ENV === "production";
const optedIn = process.env.AI_CORE_LIVE_PROOF === "1";
const emergencySkip = process.env.AI_CORE_SKIP_LIVE_PROOF === "1";

if (emergencySkip) {
  console.warn(
    "\n⚠️  WARNING: AI_CORE_SKIP_LIVE_PROOF=1 — the live AI-provider proofs are skipped.\n" +
      "    The deployed build's AI integration is UNVERIFIED. This override is recorded\n" +
      "    in the build log and must be justified in the release notes.\n",
  );
  process.exit(0);
}

if (!isProduction && !optedIn) {
  console.log(
    `⏭  Live AI-provider proofs skipped (VERCEL_ENV=${VERCEL_ENV || "unset"}).\n` +
      "    They run on production builds and on request (AI_CORE_LIVE_PROOF=1, or\n" +
      "    `npm run verify:providers`). The compile is not gated on provider weather.",
  );
  process.exit(0);
}

if (isProduction && !optedIn) {
  // Presence check first, so a production deploy without keys fails with a
  // clear message instead of a green build that proved nothing. The alias
  // lists mirror src/lib/ai/providers.ts exactly. OpenRouter is not required:
  // it is the second fallback, and its proof honestly reports "unavailable"
  // when no key is configured.
  const ALIASES = {
    gemini: ["AI_CORE_GEMINI_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"],
    groq: ["AI_CORE_GROQ_API_KEY", "GROQ_API_KEY"],
  };
  const missing = Object.entries(ALIASES)
    .filter(([, names]) => !names.some((n) => (process.env[n] ?? "").trim().length > 0))
    .map(([name, names]) => `${name} (${names.join(" | ")})`);
  if (missing.length) {
    console.error(
      `\n✗ Production build refused: no key present for: ${missing.join(", ")}\n` +
        "  A production deployment may not ship with an unverified AI integration.\n" +
        "  Set the key(s), or set AI_CORE_SKIP_LIVE_PROOF=1 to record an emergency override.\n",
    );
    process.exit(1);
  }
}

const { spawnSync } = await import("node:child_process");
const proofs = [
  ["node", ["scripts/verify-gemini-build.mjs"]],
  ["node", ["scripts/verify-groq-build.mjs"]],
  ["node", ["scripts/verify-openrouter-build.mjs"]],
];
for (const [cmd, args] of proofs) {
  const run = spawnSync(cmd, args, { stdio: "inherit", env: process.env });
  if (run.status !== 0) {
    console.error(`\n✗ Live provider proof failed: ${args[0]} (exit ${run.status ?? "signal " + run.signal}).`);
    process.exit(run.status ?? 1);
  }
}
console.log("\n✓ Live provider proofs passed. Proceeding with the compile.");
