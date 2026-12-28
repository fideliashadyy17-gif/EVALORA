const { app, BrowserWindow, globalShortcut, screen, ipcMain, dialog, safeStorage, session } = require("electron");
const { classifyWindowInterruption, createSecurityOutbox } = require("./securityMonitor");
const { POLICY, isPolicyAllowedHost, isAllowedMediaFrame, isMediaFrameOrigin, isAllowedMediaAsset } = require("./policy");
const { loadDeviceKeyPair: loadProfileDeviceKeyPair } = require("./deviceIdentity");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const APP_VERSION = app.getVersion();
const DEFAULT_EVALORA_HOST = (process.env.EVALORA_HOST || "https://evalora-edu.online").replace(/\/$/, "");
const shutdownDiagnosticsEnabled = process.env.EVALORA_TEST_SHUTDOWN_DIAGNOSTICS === "1";
function reportShutdownStage(stage) {
  if (shutdownDiagnosticsEnabled) console.log(`electron_shutdown_stage=${stage}`);
}
// Host allow-list comes from the single policy, plus the configured EVALORA_HOST.
const ALLOWED_HOSTS = new Set([
  new URL(DEFAULT_EVALORA_HOST).host,
  ...POLICY.window.allowed_hosts,
]);
const PROFILE_KEY_PATH = path.join(app.getPath("userData"), "device-key.dpapi");
let mainWindow = null;
let launchTargetUrl = null;
let keyPairCache = null;

// ── Native security interruption state ─────────────────────────────────
// Windows does not expose a supported three-finger gesture API to Electron.
// We observe the resulting top-level window interruption instead. The queue
// is keyed by event id and persisted with Windows DPAPI so a temporary network
// outage cannot lose the event; connectivity itself is never an input.
const SECURITY_OUTBOX_PATH = path.join(app.getPath("userData"), "security-outbox.dpapi");
const securityOutbox = createSecurityOutbox();
let securityArmed = false;
let securitySession = null;
let securityFlushTimer = null;
let appExiting = false;
let securitySuppressed = 0;
let lastSecuritySignal = null;

// Ensure single instance across Windows
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
} else {
  app.on("second-instance", (_event, commandLine) => {
    parseCommandLineArgs(commandLine);
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      if (launchTargetUrl) {
        mainWindow.loadURL(launchTargetUrl).catch((err) => console.error("Secure Browser loadURL error:", err));
      }
    } else {
      createWindow();
    }
  });
}

// Register protocol handler for evalora-lockdown://
try {
  if (process.defaultApp && process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(POLICY.protocol, process.execPath, [path.resolve(process.argv[1])]);
  } else {
    app.setAsDefaultProtocolClient(POLICY.protocol);
  }
} catch (e) {
  console.warn("Could not register default protocol client:", e);
}

function isTrustedEVALORAPage(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (ALLOWED_HOSTS.has(parsed.host.toLowerCase())) return true;
    return isPolicyAllowedHost(url);
  } catch {
    return false;
  }
}

function parseCommandLineArgs(argv) {
  if (!Array.isArray(argv)) return;
  const arg = argv.find((value) => {
    if (typeof value !== "string") return false;
    const clean = value.replace(/^"|"$/g, "").trim().toLowerCase();
    return clean.startsWith("evalora-lockdown:") || clean.startsWith("evalora-lockdown://");
  });
  if (!arg) return;

  try {
    const raw = arg.replace(/^"|"$/g, "").trim();
    let normalized = raw;
    if (/^evalora-lockdown:\/\/\//i.test(normalized)) {
      normalized = normalized.replace(/^evalora-lockdown:\/\/\//i, "https://evalora.local/");
    } else if (/^evalora-lockdown:\/\//i.test(normalized)) {
      normalized = normalized.replace(/^evalora-lockdown:\/\//i, "https://evalora.local/");
    } else if (/^evalora-lockdown:/i.test(normalized)) {
      normalized = normalized.replace(/^evalora-lockdown:/i, "https://evalora.local/");
    }

    const parsed = new URL(normalized);
    const sp = parsed.searchParams;

    let token = sp.get("token") || sp.get("invite") || "";
    if (!token) {
      const match = parsed.pathname.match(/\/(?:exam\/)?(?:join\/)?([a-f0-9-]{8,})/i);
      if (match) token = match[1];
    }

    const code = (sp.get("code") || sp.get("exam") || "").trim().toUpperCase();
    const candidate = (sp.get("candidate") || "").trim().toUpperCase();
    const pathValue = sp.get("path");

    if (token) {
      const query = new URLSearchParams({ lockdown: "1", secure_browser: "1" });
      if (code) query.set("code", code);
      if (candidate) query.set("candidate", candidate);
      launchTargetUrl = `${DEFAULT_EVALORA_HOST}/exam/join/${encodeURIComponent(token)}?${query.toString()}`;
    } else if (pathValue && pathValue.startsWith("/") && !pathValue.startsWith("//")) {
      const target = new URL(pathValue, DEFAULT_EVALORA_HOST);
      if (isTrustedEVALORAPage(target.toString())) {
        target.searchParams.set("lockdown", "1");
        target.searchParams.set("secure_browser", "1");
        if (code) target.searchParams.set("code", code);
        if (candidate) target.searchParams.set("candidate", candidate);
        launchTargetUrl = target.toString();
      }
    } else {
      const query = new URLSearchParams({ lockdown: "1", secure_browser: "1" });
      if (code) query.set("code", code);
      if (candidate) query.set("candidate", candidate);
      launchTargetUrl = `${DEFAULT_EVALORA_HOST}/exam-access?${query.toString()}`;
    }
  } catch (error) {
    console.error("Rejected malformed EVALORA lockdown link:", error);
  }
}

function loadDeviceKeyPair() {
  if (keyPairCache) return keyPairCache;
  try {
    keyPairCache = loadProfileDeviceKeyPair({ keyPath: PROFILE_KEY_PATH, safeStorage });
    return keyPairCache;
  } catch (error) {
    // Never rotate an existing device identity on decrypt or parse failure.
    // Keep diagnostics free of ciphertext, private material, or profile paths.
    console.error("device_identity_load=failed; existing profile was not modified.");
    throw error;
  }
}

function candidateBinding(context = {}) {
  const norm = (value) => typeof value === "string" ? value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase() : "";
  const identity = Object.fromEntries(Object.entries(context.identity || {})
    .filter(([key]) => key !== "lockdown_attestation")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => [key, norm(value)]));
  const canonical = JSON.stringify(["EVALORA-CANDIDATE-V2", norm(context.first_name), norm(context.last_name), norm(context.class_id), norm(context.class_name), norm(context.guest_key), norm(context.candidate_code), identity]);
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

function challengeMessage(challenge) {
  return JSON.stringify(["EVALORA-LOCKDOWN-ATTESTATION-V2", challenge.challenge_id, challenge.nonce,
    challenge.expires_at, challenge.exam_code.trim().toUpperCase(), challenge.candidate_binding,
    challenge.session_id, challenge.platform, challenge.app_version]);
}

async function createAttestation(examCode, context) {
  if (typeof examCode !== "string" || !context || typeof context !== "object") throw new Error("Candidate and exam context are required.");
  const sessionId = String(context.guest_key || context.candidate_code || "").trim();
  if (sessionId.length < 4) throw new Error("Secure candidate session is missing. Return to the examination entry form.");
  const binding = candidateBinding(context);
  if (context.candidate_binding && context.candidate_binding !== binding) throw new Error("Candidate context changed while Secure Browser verification was being prepared.");
  const keys = loadDeviceKeyPair();
  const publicPem = keys.publicPem || keys.publicKey.export({ type: "spki", format: "pem" }).toString();
  const challengeResponse = await fetch(`${DEFAULT_EVALORA_HOST}/api/exam/lockdown/challenge`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ exam_code: examCode.trim().toUpperCase(), candidate_binding: binding,
      session_id: sessionId, public_key_pem: publicPem, platform: process.platform, app_version: APP_VERSION }),
    signal: AbortSignal.timeout(15000),
  });
  const challengeBody = await challengeResponse.json().catch(() => null);
  if (!challengeResponse.ok || !challengeBody?.challenge_id) throw new Error(challengeBody?.error || "Secure Browser challenge could not be obtained.");
  const unsigned = { ...challengeBody };
  const signature = crypto.sign(null, Buffer.from(challengeMessage(unsigned), "utf8"), keys.privateKey).toString("base64url");
  return { ...unsigned, signature };
}

function persistSecurityOutbox() {
  try {
    if (!safeStorage.isEncryptionAvailable()) return;
    const payload = JSON.stringify(securityOutbox.toJSON());
    fs.writeFileSync(SECURITY_OUTBOX_PATH, safeStorage.encryptString(payload), { mode: 0o600 });
  } catch (error) {
    console.warn("Could not persist security event queue:", error?.message || error);
  }
}

function restoreSecurityOutbox() {
  try {
    if (!safeStorage.isEncryptionAvailable() || !fs.existsSync(SECURITY_OUTBOX_PATH)) return;
    const parsed = JSON.parse(safeStorage.decryptString(fs.readFileSync(SECURITY_OUTBOX_PATH)));
    securityOutbox.restore(parsed);
    if (!securityOutbox.size()) {
      try { fs.unlinkSync(SECURITY_OUTBOX_PATH); } catch {}
    }
  } catch (error) {
    console.warn("Could not restore security event queue:", error?.message || error);
  }
}

function emitSecurityEventToPage(payload) {
  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("lockdown:security-event", payload);
    }
  } catch {}
}

async function flushSecurityOutbox() {
  const pending = securityOutbox.pending();
  if (!pending.length) {
    persistSecurityOutbox();
    return;
  }
  for (const item of pending) {
    try {
      const origin = typeof item.origin === "string" ? item.origin : DEFAULT_EVALORA_HOST;
      const response = await fetch(`${origin}/api/exam/security/interruption`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attempt_id: item.attemptId,
          token: item.token,
          event_id: item.id,
          reason: item.reason,
          source: "lockdown_native",
          occurred_at: item.occurredAt,
          detail: item.detail || undefined,
        }),
        signal: AbortSignal.timeout(15000),
      });
      // Any definitive HTTP answer means the server has evaluated (or refused)
      // the event. Only transient 408/429/5xx responses are retried.
      if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429)) {
        securityOutbox.ack(item.id);
      } else {
        securityOutbox.markAttempt(item.id);
      }
    } catch {
      securityOutbox.markAttempt(item.id);
    }
  }
  persistSecurityOutbox();
}

function scheduleSecurityFlush(delayMs = 0) {
  if (securityFlushTimer) clearTimeout(securityFlushTimer);
  securityFlushTimer = setTimeout(() => {
    securityFlushTimer = null;
    void flushSecurityOutbox();
    if (securityOutbox.size()) scheduleSecurityFlush(POLICY.interruption.flush_retry_ms);
  }, delayMs);
}

async function withSecuritySuppressed(operation) {
  securitySuppressed += 1;
  try {
    return await operation();
  } finally {
    securitySuppressed = Math.max(0, securitySuppressed - 1);
  }
}

function recordNativeSecurityInterruption(kind) {
  if (!securityArmed || !securitySession || appExiting || securitySuppressed > 0) return;
  let state;
  try {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    state = {
      armed: securityArmed,
      exiting: appExiting,
      minimized: mainWindow.isMinimized(),
      visible: mainWindow.isVisible(),
      focused: mainWindow.isFocused(),
      fullscreenExit: kind === "fullscreen",
    };
  } catch {
    return;
  }
  const reason = classifyWindowInterruption(state);
  if (!reason) return;
  const at = Date.now();
  if (lastSecuritySignal && lastSecuritySignal.reason === reason && at - lastSecuritySignal.at < POLICY.interruption.coalesce_ms) return;
  lastSecuritySignal = { reason, at };
  const event = {
    id: crypto.randomUUID(),
    attemptId: securitySession.attemptId,
    token: securitySession.token,
    origin: securitySession.origin,
    reason,
    occurredAt: new Date(at).toISOString(),
    detail: {
      native_event: kind,
      minimized: state.minimized,
      visible: state.visible,
      focused: state.focused,
      platform: process.platform,
      app_version: APP_VERSION,
    },
  };
  if (!securityOutbox.add(event)) return;
  persistSecurityOutbox();
  emitSecurityEventToPage({ event_id: event.id, attempt_id: event.attemptId, reason, occurred_at: event.occurredAt });
  void flushSecurityOutbox();
}

function registerGlobalShortcuts() {
  // ── CRITICAL: Windows key alone must NEVER trigger auto-submission ──────
  // The Windows key (Super/Meta) showing the Start menu is not cheating, not
  // proof of bypass, and not a security violation. Suppress it at the OS
  // level so the Start overlay never appears. Even if suppression fails,
  // classifyWindowObservation treats blur/Start-menu as REVIEW, not SECURITY,
  // so the paper and answers are preserved and the student can return.
  // Verified external app access (non-Windows path or known interactive tool)
  // and actual window exit (minimized/hidden) remain SECURITY.
  [
    "Super",
    "Meta",
    "Alt+Tab",
    "Alt+Escape",
    "Ctrl+Escape",
    "Super+Tab",
    "Alt+F4",
    "F11",
    "F12",
    "CommandOrControl+Shift+I",
    "CommandOrControl+Shift+J",
    "CommandOrControl+R",
    "F5",
  ].forEach((accelerator) => {
    try {
      globalShortcut.register(accelerator, () => {});
    } catch {}
  });
}

function createWindow() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
    if (launchTargetUrl) mainWindow.loadURL(launchTargetUrl).catch(() => {});
    return;
  }

  let width = 1280;
  let height = 800;
  try {
    const primary = screen.getPrimaryDisplay();
    if (primary && primary.workAreaSize) {
      width = primary.workAreaSize.width;
      height = primary.workAreaSize.height;
    }
  } catch (e) {
    console.warn("Could not determine primary display size:", e);
  }

  mainWindow = new BrowserWindow({
    width,
    height,
    show: false,
    kiosk: true,
    alwaysOnTop: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    backgroundColor: "#061A14",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      devTools: false,
      sandbox: true,
    },
  });

  if (typeof mainWindow.setContentProtection === "function") {
    try { mainWindow.setContentProtection(true); } catch {}
  }
  // In-exam videos live in an iframe subframe on a narrow, player-only
  // allowlist. Top-level navigation, popups and webviews stay strictly limited
  // to EVALORA hosts, so no candidate can open YouTube or any other site.
  session.defaultSession.webRequest.onBeforeRequest({ urls: ["*://*/*"] }, (details, callback) => {
    const url = details.url || "";
    const fromMediaFrame = isMediaFrameOrigin(details.initiator || "") || isMediaFrameOrigin(details.frameUrl || "");
    const isFrameLoad = details.resourceType === "sub_frame" || details.resourceType === "iframe";
    if (isFrameLoad) {
      if (isTrustedEVALORAPage(url) || isAllowedMediaFrame(url)) return callback({ cancel: false });
      console.warn("Blocked subframe to untrusted origin:", url);
      return callback({ cancel: true });
    }
    if (fromMediaFrame) {
      // Contain every script, image, font and media request made by the
      // embedded player to the explicit media asset allowlist.
      if (isTrustedEVALORAPage(url) || isAllowedMediaFrame(url) || isAllowedMediaAsset(url)) {
        return callback({ cancel: false });
      }
      console.warn("Blocked media frame subresource:", url);
      return callback({ cancel: true });
    }
    return callback({ cancel: false });
  });
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    // A third-party video player must never receive camera, microphone,
    // clipboard, notifications or persistent storage permissions.
    const requestingUrl = details?.requestingUrl || "";
    const fromMediaFrame = !isTrustedEVALORAPage(requestingUrl);
    if (fromMediaFrame && !["fullscreen", "autoplay", "mediaPlayback"].includes(permission)) {
      return callback(false);
    }
    if (permission === "clipboardReadWrite" || permission === "clipboardSanitizedWrite"
      || permission === "notifications" || permission === "backgroundSync") {
      return callback(false);
    }
    return callback(["camera", "microphone"].includes(permission));
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!isTrustedEVALORAPage(url)) {
      event.preventDefault();
      console.warn("Blocked navigation to untrusted URL:", url);
    }
  });
  mainWindow.webContents.on("will-attach-webview", (event) => event.preventDefault());
  mainWindow.webContents.on("did-fail-load", (_event, code, description, url) => {
    console.error("Secure Browser navigation failed", code, description, url);
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  });

  mainWindow.once("ready-to-show", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  // Ensure window is shown even if network response is slow
  setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
      mainWindow.focus();
    }
  }, 2000);

  const target = launchTargetUrl || `${DEFAULT_EVALORA_HOST}/exam-access?lockdown=1&secure_browser=1`;
  mainWindow.loadURL(target).catch((err) => {
    console.error("Initial loadURL failed:", err);
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  });

  registerGlobalShortcuts();

  try {
    screen.on("display-added", () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        // A native modal is an intentional EVALORA surface, not a candidate
        // leaving the examination. Suppress the focus signal while it is open.
        void withSecuritySuppressed(() => dialog.showMessageBox(mainWindow, {
          type: "warning",
          title: "Display policy",
          message: "A second display was detected. Disconnect it before continuing.",
        }));
      }
    });
  } catch {}

  // Window-event wiring: only minimized/hidden prove the secure window is
  // gone and may become SECURITY. Blur (including Windows-key → Start menu,
  // and Ctrl+Alt+Delete → Winlogon secure desktop) and leave-full-screen are
  // REVIEW — a key press is not proof, a system interface is not proof. The
  // candidate can return and continue with answers preserved. Confirmed
  // unauthorized foreground apps remain SECURITY.
  //
  // Ctrl+Alt+Delete (Secure Attention Sequence): Windows handles this at the
  // kernel/Winlogon layer. No ordinary Electron/Win32 app can intercept or
  // block SAS, even with kiosk:true / alwaysOnTop:true. The resulting blur is
  // REVIEW-only (never auto-submit). The window stays intact and answers are
  // preserved. Restoration is attempted below so dismissing the SAS overlay
  // (Esc) returns the candidate to the active examination page.
  mainWindow.on("blur", () => {
    recordNativeSecurityInterruption("blur");
    // Restore focus after transient loss (Windows-key Start overlay, and
    // Ctrl+Alt+Delete secure desktop dismissed via Esc). A single 500 ms
    // retry is insufficient for SAS — Winlogon holds the secure desktop
    // until the candidate dismisses it, so retry at 500 ms, 1500 ms, and
    // 3000 ms. Each attempt is guarded: still visible, not minimized, not
    // already focused. This never creates an incident; genuine Task Manager
    // access remains SECURITY via foreground probing when available.
    const restoreDelays = [500, 1500, 3000];
    for (const delay of restoreDelays) {
      setTimeout(() => {
        try {
          if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && !mainWindow.isMinimized() && !mainWindow.isFocused()) {
            mainWindow.show();
            mainWindow.focus();
          }
        } catch {}
      }, delay);
    }
  });
  mainWindow.on("minimize", () => recordNativeSecurityInterruption("minimize"));
  mainWindow.on("hide", () => recordNativeSecurityInterruption("hide"));
  mainWindow.on("leave-full-screen", () => recordNativeSecurityInterruption("leave-full-screen"));

  mainWindow.on("close", () => {
    reportShutdownStage("window-close");
    // Intentional window closure is not an examination interruption.
    appExiting = true;
    securityArmed = false;
  });
  mainWindow.on("closed", () => {
    reportShutdownStage("window-closed");
    mainWindow = null;
    securityArmed = false;
    securitySession = null;
  });
}

ipcMain.handle("lockdown:get-attestation", async (event, { examCode, candidateContext }) => {
  if (!mainWindow || event.sender !== mainWindow.webContents || !isTrustedEVALORAPage(event.senderFrame?.url || ""))
    throw new Error("Attestation is available only to the active EVALORA exam page.");
  return createAttestation(examCode, candidateContext);
});

ipcMain.handle("lockdown:arm-security", async (event, payload) => {
  if (!mainWindow || event.sender !== mainWindow.webContents || !isTrustedEVALORAPage(event.senderFrame?.url || ""))
    throw new Error("Security monitoring is available only to the active EVALORA exam page.");
  const attemptId = String(payload?.attemptId ?? "");
  const token = String(payload?.token ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(attemptId) || !/^[0-9a-f-]{36}$/i.test(token)) {
    throw new Error("Valid attempt credentials are required to arm security monitoring.");
  }
  const origin = new URL(event.senderFrame.url).origin;
  securitySession = { attemptId, token, origin };
  securityArmed = true;
  scheduleSecurityFlush(0);
  return { armed: true };
});

ipcMain.handle("lockdown:disarm-security", async (event) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error("Not authorized.");
  securityArmed = false;
  securitySession = null;
  return { armed: false };
});

// Version metadata has one source of truth: Electron's packaged app metadata.
// The sandboxed preload cannot require package.json, so answer a synchronous,
// non-sensitive version query before any BrowserWindow is created.
ipcMain.on("lockdown:get-app-version", (event) => {
  event.returnValue = APP_VERSION;
});

ipcMain.handle("lockdown:check-integrity", async () => ({
  secure: screen.getAllDisplays().length === 1,
  display_count: screen.getAllDisplays().length,
  platform: process.platform,
  version: APP_VERSION,
  key_protection: safeStorage.isEncryptionAvailable() ? "os-protected-at-rest" : "unavailable",
}));

process.on("uncaughtException", (err) => {
  console.error("Uncaught exception in Secure Browser:", err);
  try {
    securitySuppressed += 1;
    dialog.showErrorBox("EVALORA Secure Browser Error", err?.message || String(err));
  } catch {
  } finally {
    securitySuppressed = Math.max(0, securitySuppressed - 1);
  }
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection in Secure Browser:", reason);
});

app.whenReady().then(() => {
  parseCommandLineArgs(process.argv);
  restoreSecurityOutbox();
  createWindow();
  if (securityOutbox.size()) scheduleSecurityFlush(2000);
});

app.on("before-quit", () => reportShutdownStage("before-quit"));

app.on("will-quit", () => {
  reportShutdownStage("will-quit");
  appExiting = true;
  securityArmed = false;
  persistSecurityOutbox();
  try { globalShortcut.unregisterAll(); } catch {}
});

app.on("window-all-closed", () => {
  reportShutdownStage("window-all-closed");
  app.quit();
});
