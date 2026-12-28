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

const YOUTUBE_EMBED_PARAMS = new Set([
  "rel", "modestbranding", "playsinline", "iv_load_policy", "disablekb",
  "start", "end", "origin", "hl", "cc_lang_pref",
]);

/**
 * Narrow subframe-only allowance for in-exam video players.
 *
 * These URLs may load ONLY inside an <iframe> subframe of the examination
 * page. They are never allowed as a top-level navigation, popup, new window or
 * webview — `isPolicyAllowedHost` deliberately does not include them, so a
 * candidate cannot open YouTube or any other site from the Lockdown Browser.
 */
function isAllowedMediaFrame(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return false;
    const host = parsed.host.toLowerCase();
    const prefixes = POLICY.window.media_frame_path_prefixes || [];
    if (!POLICY.window.media_frame_hosts?.includes(host)) return false;
    if (host === "www.youtube-nocookie.com") {
      if (!parsed.pathname.startsWith("/embed/")) return false;
      if (!/^[A-Za-z0-9_-]{11}$/.test(parsed.pathname.slice("/embed/".length).split("/")[0] || "")) return false;
      for (const key of parsed.searchParams.keys()) {
        if (!YOUTUBE_EMBED_PARAMS.has(key)) return false;
      }
    } else if (host === "player.vimeo.com") {
      if (!parsed.pathname.startsWith("/video/")) return false;
      if (!/^\d{6,12}$/.test(parsed.pathname.slice("/video/".length).split("/")[0] || "")) return false;
    } else {
      return prefixes.some((prefix) => parsed.pathname.startsWith(prefix));
    }
    return true;
  } catch {
    return false;
  }
}

const MEDIA_FRAME_HOSTS = POLICY.window.media_frame_hosts || [];
const MEDIA_ASSET_HOSTS = POLICY.window.media_asset_hosts || [];
const MEDIA_ASSET_SUFFIXES = POLICY.window.media_asset_host_suffixes || [];

function isMediaFrameOrigin(url) {
  try { return MEDIA_FRAME_HOSTS.includes(new URL(url).host.toLowerCase()); }
  catch { return false; }
}

/** Hosts required to stream an allowlisted player inside its iframe. */
function isAllowedMediaAsset(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return false;
    const host = parsed.host.toLowerCase();
    return MEDIA_ASSET_HOSTS.includes(host) || MEDIA_ASSET_SUFFIXES.some((s) => host.endsWith(s));
  } catch {
    return false;
  }
}

module.exports = {
  POLICY, loadLockdownPolicy, isPolicyAllowedHost, isAllowedMediaFrame,
  isMediaFrameOrigin, isAllowedMediaAsset,
};
