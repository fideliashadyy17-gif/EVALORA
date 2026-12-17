#!/usr/bin/env node
// The assistant UI suite moved to `screenshot-assistant-ui-v2.mjs` (both
// surfaces — the organization workspace and the SaaS Super Admin console —
// with the premium composer, voice and attachment controls). This wrapper
// keeps the documented command working and running REAL checks, never stale
// ones.
import { spawnSync } from "node:child_process";

const result = spawnSync(process.execPath, ["scripts/screenshot-assistant-ui-v2.mjs"], {
  stdio: "inherit",
  env: process.env,
});
process.exit(result.status ?? 1);
