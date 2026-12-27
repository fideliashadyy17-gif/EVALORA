/**
 * Single source of truth for the EVALORA assessment lockdown policy.
 *
 * `lockdown/policy.json` is consumed by:
 *   - this web module (Next.js routes, attestation, security reasons),
 *   - the Windows Electron client (`desktop/src/policy.js`),
 *   - the Android APK (Gradle copies the same file into `assets/lockdown_policy.json`).
 *
 * Changing a rule in that one file applies to both Windows and Android.
 * Admission and answer persistence remain server-authoritative; the policy
 * describes client behaviour and the shared vocabulary of native events only.
 */
import rawPolicy from "../../lockdown/policy.json";

export interface LockdownPolicy {
  schema_version: number;
  policy_name: string;
  protocol: string;
  bridge: string;
  attestation: {
    version: number;
    message_tag: string;
    candidate_tag: string;
    challenge_ttl_seconds: number;
    key_type: string;
    platforms: string[];
  };
  platforms: {
    windows: {
      app_id: string;
      min_version: string;
      current_version: string;
      deep_link: string;
      download_path: string;
      installer: string;
    };
    android: {
      application_id: string;
      min_version: string;
      current_version: string;
      deep_link: string;
      download_path: string;
      apk_download_path: string;
      version_path: string;
      kiosk_mode: string;
      distribution: string;
    };
    ipad: { supported: boolean; message: string };
  };
  interruption: {
    auto_submit_reasons: string[];
    harmless_reasons: string[];
    all_reasons: string[];
    restore_to_exam_on_exit: boolean;
    auto_submit_on_exit_gesture: boolean;
    new_sanctions: boolean;
    coalesce_ms: number;
    outbox_max_items: number;
    outbox_max_attempts: number;
    flush_retry_ms: number;
  };
  window: {
    kiosk: boolean;
    immersive_fullscreen: boolean;
    screen_pinning: boolean;
    flag_secure: boolean;
    block_screenshots_when_supported: boolean;
    block_popups: boolean;
    block_webviews: boolean;
    single_display_required_on_windows: boolean;
    allowed_hosts: string[];
    allowed_host_suffixes: string[];
  };
  permissions: {
    camera: boolean;
    microphone: boolean;
    calculator: boolean;
    images: boolean;
    in_page_clipboard: boolean;
    in_page_context_menu: boolean;
  };
  autosave: {
    server_endpoint: string;
    state_endpoint: string;
    local_mirror: boolean;
    flush_on_background: boolean;
    flush_on_network_restore: boolean;
    restore_last_exam_url_on_restart: boolean;
    native_snapshot_interval_ms: number;
  };
  updates: {
    windows_version_path: string;
    android_version_path: string;
    prompt_on_newer_version: boolean;
    verify_sha256_before_install: boolean;
  };
}

export const LOCKDOWN_POLICY = rawPolicy as LockdownPolicy;

export const LOCKDOWN_AUTO_SUBMIT_REASONS = LOCKDOWN_POLICY.interruption.auto_submit_reasons;
export const LOCKDOWN_HARMLESS_REASONS = LOCKDOWN_POLICY.interruption.harmless_reasons;
export const LOCKDOWN_SUPPORTED_PLATFORMS = LOCKDOWN_POLICY.attestation.platforms;

/** The one host used to normalize every native deep link on Windows and Android. */
export const LOCKDOWN_DEFAULT_HOST = "https://evalora-edu.online";

/**
 * Pure check used by both the web link builder and native launchers.
 * Accepts only the policy's exact host allow-list and host suffixes.
 */
export function isPolicyAllowedHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.host.toLowerCase();
    if (LOCKDOWN_POLICY.window.allowed_hosts.includes(host)) return true;
    if (LOCKDOWN_POLICY.window.allowed_host_suffixes.some((suffix) => host.endsWith(suffix))) return true;
    return host === "localhost" || host.startsWith("localhost:") ||
      host === "127.0.0.1" || host.startsWith("127.0.0.1:");
  } catch {
    return false;
  }
}

/** Resolve a custom-scheme deep link into the exact HTTPS exam URL to open. */
export function resolvePolicyDeepLink(raw: string, defaultHost = LOCKDOWN_DEFAULT_HOST): string | null {
  try {
    const clean = raw.replace(/^"|"$/g, "").trim();
    let normalized = clean;
    if (/^evalora-lockdown:\/\//i.test(normalized)) {
      normalized = normalized.replace(/^evalora-lockdown:\/\//i, "https://evalora.local/");
    } else if (/^evalora-lockdown:/i.test(normalized)) {
      normalized = normalized.replace(/^evalora-lockdown:/i, "https://evalora.local/");
    }
    const parsed = new URL(normalized);
    const sp = parsed.searchParams;
    let token = sp.get("token") || sp.get("invite") || "";
    if (!token) {
      const match = parsed.pathname.match(/\/(?:exam\/)?(?:join\/)?([A-Za-z0-9_-]{8,})/i);
      if (match && !/^enter$/i.test(match[1])) token = match[1];
    }
    const code = (sp.get("code") || sp.get("exam") || "").trim().toUpperCase();
    const candidate = (sp.get("candidate") || "").trim().toUpperCase();
    const pathValue = sp.get("path");
    const query = new URLSearchParams({ lockdown: "1", secure_browser: "1" });
    if (code) query.set("code", code);
    if (candidate) query.set("candidate", candidate);

    if (token) {
      return `${defaultHost}/exam/join/${encodeURIComponent(token)}?${query.toString()}`;
    }
    if (pathValue && pathValue.startsWith("/") && !pathValue.startsWith("//")) {
      const target = new URL(pathValue, defaultHost);
      if (!isPolicyAllowedHost(target.toString())) return null;
      query.forEach((value, key) => target.searchParams.set(key, value));
      return target.toString();
    }
    return `${defaultHost}/exam-access?${query.toString()}`;
  } catch {
    return null;
  }
}

/** Compare dotted numeric versions (win32 / AndroidversionName). */
export function compareLockdownVersions(a: string, b: string): number {
  const parse = (v: string) => String(v).split(".").map((part) => Number(part) || 0);
  const left = parse(a);
  const right = parse(b);
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}
