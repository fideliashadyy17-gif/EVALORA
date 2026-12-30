import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// OpenNext adapter for Cloudflare Workers. Defaults are used on purpose:
// no R2/D1 incremental cache is configured yet (see docs/cloudflare-migration.md),
// so ISR-style caching falls back to per-request rendering on Workers.
export default defineCloudflareConfig({});
