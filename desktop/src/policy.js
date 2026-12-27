"use strict";

/**
 * Windows reader for the single EVALORA lockdown policy.
 *
 * Resolution order:
 *   1. EVALORA_LOCKDOWN_POLICY (explicit override for tests/enterprise installs)
 *   2. <resourcesPath>/lockdown/policy.json (packaged electron-builder extraResources)
 *   3. <repo>/lockdown/policy.json (development checkout)
 *
 * Never embeds a second copy of the rules: the same JSON drives the Windows
 * client, the Android APK and the EVALORA web routes.
 */
const fs = require("node:fs");
const path = require("node:path");

function candidatePaths() {
  return [
    process.env.EVALORA_LOCKDOWN_POLICY,
    process.resourcesPath ? path.join(process.resourcesPath, "lockdown", "policy.json") : null,
    path.join(__dirname, "..", "..", "lockdown", "policy.json"),
    path.join(__dirname, "policy.json"),
  ].filter(Boolean);
}

function loadLockdownPolicy() {
  for (const candidate of candidatePaths()) {
    try {
      if (fs.existsSync(candidate)) {
        const parsed = JSON.parse(fs.readFileSync(candidate, "utf8"));
        if (parsed && parsed.schema_version === 1 && parsed.interruption && parsed.window) return parsed;
      }
    } catch (error) {
      console.warn("Could not load lockdown policy candidate:", candidate, error?.message || error);
    }
  }
  throw new Error("EVALORA lockdown policy (lockdown/policy.json) is missing or invalid.");
}

const POLICY = loadLockdownPolicy();

function isPolicyAllowedHost(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.host.toLowerCase();
    if (POLICY.window.allowed_hosts.includes(host)) return true;
    if (POLICY.window.allowed_host_suffixes.some((suffix) => host.endsWith(suffix))) return true;
    return host === "localhost" || host.startsWith("localhost:") ||
      host === "127.0.0.1" || host.startsWith("127.0.0.1:");
  } catch {
    return false;
  }
}

module.exports = { POLICY, loadLockdownPolicy, isPolicyAllowedHost };
