import { LOCKDOWN_POLICY } from "./lockdownPolicy";

export type LockdownPlatform = "windows" | "android" | "ipad" | "other";

/** Client-side device detection for the adaptive lockdown download/launch UI. */
export function detectLockdownPlatform(): LockdownPlatform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent || "";
  const platform = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform
    || navigator.platform || "";
  if (/iPad|iPhone|iPod/i.test(ua) || (platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ipad";
  if (/Android/i.test(ua)) return "android";
  if (/Win/i.test(ua) || /Win/i.test(platform)) return "windows";
  return "other";
}

export function lockdownPlatformHint(platform: LockdownPlatform): string {
  if (platform === "android") return `Android · APK signée v${LOCKDOWN_POLICY.platforms.android.current_version}`;
  if (platform === "ipad") return LOCKDOWN_POLICY.platforms.ipad.message;
  if (platform === "windows") return `Windows · Version ${LOCKDOWN_POLICY.platforms.windows.current_version}`;
  return "Choisissez votre appareil sur la page de téléchargement.";
}
