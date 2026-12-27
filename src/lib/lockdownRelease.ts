import { LOCKDOWN_POLICY } from "./lockdownPolicy";

export const LOCKDOWN_GITHUB_REPO = "fideliashadyy17-gif/EVALORA";

export interface LockdownReleaseInfo {
  version: string;
  assetName: string;
  downloadUrl: string;
  sha256: string | null;
  published: boolean;
}

/** Public release asset URL; APK is distributed only by EVALORA, never Play Store. */
export function androidReleaseAssetUrl(version = LOCKDOWN_POLICY.platforms.android.current_version): string {
  return `https://github.com/${LOCKDOWN_GITHUB_REPO}/releases/download/v${version}/EVALORA-Lockdown-${version}.apk`;
}

export function androidReleaseShaUrl(version = LOCKDOWN_POLICY.platforms.android.current_version): string {
  return `${androidReleaseAssetUrl(version)}.sha256`;
}

async function fetchText(url: string, timeoutMs = 10000): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "EVALORA-Lockdown-Version-Check" },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.text()).trim();
  } catch {
    return null;
  }
}

/** Parse `<hash>  <filename>` sidecar from GitHub Actions. */
export function parseSha256Sidecar(raw: string | null): string | null {
  if (!raw) return null;
  const match = raw.trim().match(/^([a-fA-F0-9]{64})\b/);
  return match ? match[1].toLowerCase() : null;
}

export async function androidReleaseInfo(): Promise<LockdownReleaseInfo> {
  const version = LOCKDOWN_POLICY.platforms.android.current_version;
  const assetName = `EVALORA-Lockdown-${version}.apk`;
  const sha256 = parseSha256Sidecar(await fetchText(androidReleaseShaUrl(version)));
  return {
    version,
    assetName,
    downloadUrl: androidReleaseAssetUrl(version),
    sha256,
    published: Boolean(sha256),
  };
}

export async function windowsReleaseInfo(): Promise<LockdownReleaseInfo> {
  const version = LOCKDOWN_POLICY.platforms.windows.current_version;
  const installer = LOCKDOWN_POLICY.platforms.windows.installer;
  const assetName = installer.split("/").pop() || `EVALORA-Secure-Browser-${version}-Setup.exe`;
  const sha256 = parseSha256Sidecar(await fetchText(`${installer}.sha256`));
  return {
    version,
    assetName,
    downloadUrl: installer,
    sha256,
    published: Boolean(sha256),
  };
}
