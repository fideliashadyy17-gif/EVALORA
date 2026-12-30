import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// OpenNext adapter for Cloudflare Workers. Defaults are used on purpose:
// no R2/D1 incremental cache is configured yet (see docs/cloudflare-migration.md),
// so ISR-style caching falls back to per-request rendering on Workers.
const config = defineCloudflareConfig({});

export default {
  ...config,
  // OpenNext builds Next.js with `npm run build` by default, and `npm run build`
  // is also OpenNext's caller (scripts/build.mjs). Run Next directly here so the
  // two never call each other. Same compiler as the Vercel build (Turbopack).
  buildCommand: "npx next build --turbopack",
};
